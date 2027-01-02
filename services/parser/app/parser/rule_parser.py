"""Tier 1 deterministic + heuristic Vietnamese exam parser.

Handles standard Azota conventions AND real-world messy Vietnamese exams:
- Multiple exam codes in one file (e.g. Mã đề 201..205)
- Preamble study notes / review matrix tables
- PHẦN NHÁP scratch regions
- OPTION_TABLE (1x4, 2x2), TF_TABLE (5x3), STEM_LAYOUT_TABLE (1x2), DATA_TABLE
- Inline tab/image options ([IMG]\\tA.\\tB.)
- Zero-space concatenated options (A. foo.B. bar.) and T/F sub-items (...:a) ...b) ...c) ...d) ...)
- Highlight / underline / red-color / asterisk / bold answer detection (ignoring decorative blue)
- Full HẾT + answer key section (MCQ, True/False, Short Answer)
- Rich pre-check issues & Vietnamese guidance for the UI
"""
from __future__ import annotations

import re
import unicodedata
from collections import Counter
from typing import Any, Optional

from ..schemas import (
    BlockIR,
    ContentSegment,
    MediaAsset,
    ParsedExamSection,
    ParsedGroup,
    ParsedOption,
    ParsedQuestion,
    ParsedRichTable,
    ParsedSubItem,
    ParseResult,
    PrecheckIssue,
    TableCellIR,
    TableIR,
)
from .dsl_serializer import serialize_exam_to_dsl
from .table_classifier import classify_table

# --- Regex patterns ---
_HET_RE = re.compile(r"^[\s\-\u2013\u2014_=*·.]*HẾT[\s\-\u2013\u2014_=*·.]*$", re.IGNORECASE)
_ANSWER_SECTION_START_RE = re.compile(r"^(ĐÁP\s*ÁN|HƯỚNG\s*DẪN\s*CHẤM|BẢNG\s*ĐÁP\s*ÁN)\b", re.IGNORECASE)
_SCRATCH_RE = re.compile(r"^PHẦN\s+NHÁP\b", re.IGNORECASE)
_EXAM_CODE_RE = re.compile(r"Mã\s*đề(?:\s*thi)?\s*[:\s]\s*([A-Za-z0-9\-]+)", re.IGNORECASE)
_NEW_EXAM_BANNER_RE = re.compile(r"^(ĐỀ\s+MINH\s+HỌA|ĐỀ\s+KIỂM\s+TRA|ĐỀ\s+THI|BÀI\s+TẬP\s+ÔN\s+TẬP)\b", re.IGNORECASE)

_GROUP_HEADER_RE = re.compile(
    r"^(?:"
    r"(?:I{1,3}|IV|V|VI)\.?\s*PHẦN\s+(?:TRẮC\s*NGHIỆM|TỰ\s*LUẬN|ĐÚNG\s*[-\u2013]?\s*SAI|TRẢ\s*LỜI\s*NGẮN)\b.*"
    r"|PHẦN\s+(?:[IVX\d]+|TRẮC\s*NGHIỆM|TỰ\s*LUẬN|ĐÚNG|TRẢ\s*LỜI)[\.:\s].*"
    r"|PHẦN\s+(?:[IVX\d]+|TRẮC\s*NGHIỆM|TỰ\s*LUẬN)\s*$"
    r"|PART\s+\d+[\.:\s].*"
    r"|Read\s+the\s+following\s+(?:passage|leaflet|advertisement|announcement|text|article)\b.*"
    r"|Mark\s+the\s+letter\s+A,\s*B,\s*C,?\s*(?:or\s+D\b).*"
    r"|Câu\s+hỏi\s+chùm\b.*"
    r")$",
    re.IGNORECASE,
)

# Matches Câu 1., Câu42:, Câu 7 (VD)., Câu 19 (0,25 điểm), Question 1:, Bài 2.
_QUESTION_START_RE = re.compile(
    r"^(?:\[(?:\d+|[A-Za-z,\s]+)\]\s*)?"
    r"(Câu|Bài|Question)\s*(\d+)"
    r"(?:\s*\(([^)]{1,25})\))?"
    r"\s*([:\.])"
    r"\s*(.*)$",
    re.IGNORECASE | re.DOTALL,
)

# Also handles "Câu 1 (VD) ..." without : or . if followed immediately by space
_QUESTION_START_ALT_RE = re.compile(
    r"^(Câu|Bài|Question)\s*(\d+)\s*\((NB|TH|VD|VDC)\)\s+(.+)$",
    re.IGNORECASE | re.DOTALL,
)

_EXPLANATION_RE = re.compile(r"^(Lời\s*giải|Hướng\s*dẫn\s*giải|Giải\s*thích)\s*[:\.]?\s*(.*)$", re.IGNORECASE | re.DOTALL)
_INLINE_ANS_MCQ_RE = re.compile(r"^(?:Đáp\s*án(?:\s*đúng)?\s*[:\.]?\s*|Chọn\s+(?:đáp\s*án\s*)?)([A-H])(?:\b|\.)", re.IGNORECASE)
_INLINE_ANS_SHORT_RE = re.compile(r"^(?:Đáp\s*án|Đáp\s*số|Kết\s*quả)\s*[:\.]\s*(.+)$", re.IGNORECASE)
_INLINE_OPT_SPLIT_RE = re.compile(r"(?:^|(?<=[\s\t\.\?\!,;:])|(?<=[a-zà-ỹ0-9\)]))\s*(\*?)\s*([A-H])([\.\)])\s*", re.DOTALL)
_INLINE_TF_SPLIT_RE = re.compile(r"(?:^|(?<=[\s\t\.\?\!,;:])|(?<=[a-zà-ỹ0-9\)]))\s*(\*?)\s*([a-h])\)\s*", re.DOTALL)
_COG_LEVEL_RE = re.compile(r"\b(NB|TH|VD|VDC)\b", re.IGNORECASE)
_POINTS_RE = re.compile(r"(\d+(?:[.,]\d+)?)\s*(?:điểm|đ)\b", re.IGNORECASE)
_INSTRUCTION_LINE_RE = re.compile(
    r"^(?:Học\s*sinh\s+trả\s*lời|Thí\s*sinh\s+trả\s*lời|Mỗi\s+câu\s+(?:\d+(?:[.,]\d+)?\s+điểm|hỏi)|Họ\s+và\s+tên\s*:|Chọn\s+đáp\s+án|Trong\s+mỗi\s+ý|Mark\s+the\s+letter|Listen\s+to)",
    re.IGNORECASE,
)


def _is_red(hex_color: Optional[str]) -> bool:
    if not hex_color or len(hex_color) != 6:
        return False
    try:
        r, g, b = int(hex_color[0:2], 16), int(hex_color[2:4], 16), int(hex_color[4:6], 16)
        return r >= 150 and g <= 100 and b <= 100 and (r - max(g, b)) >= 60
    except ValueError:
        return False


def _segs_text(segs: list[ContentSegment]) -> str:
    out = []
    for s in segs:
        if s.kind == "text":
            out.append(s.text)
        elif s.kind == "tab":
            out.append("\t")
        elif s.kind == "br":
            out.append("\n")
        elif s.kind == "math":
            out.append(f"${s.latex}$")
    return "".join(out)


def _trim_segments(segs: list[ContentSegment]) -> list[ContentSegment]:
    segs = [s.model_copy() for s in segs]
    while segs and segs[0].kind in ("text", "tab", "br") and not segs[0].text.strip():
        segs.pop(0)
    while segs and segs[-1].kind in ("text", "tab", "br") and not segs[-1].text.strip():
        segs.pop()
    if segs and segs[0].kind == "text":
        segs[0].text = segs[0].text.lstrip()
    if segs and segs[-1].kind == "text":
        segs[-1].text = segs[-1].text.rstrip()
    return segs


def _infer_type_hint(header: str) -> Optional[str]:
    h = header.lower()
    if "đúng" in h and "sai" in h:
        return "true_false"
    if "trả lời ngắn" in h or "điền khuyết" in h or "điền từ" in h:
        return "short_answer"
    if "tự luận" in h:
        return "essay"
    if "nhiều phương án" in h or "nhiều lựa chọn" in h or "khách quan" in h or "mark the letter" in h or "choose the correct" in h:
        return "mcq"
    return None


def _is_group_wrapper_only(header: str) -> bool:
    """True for top-level wrapper like 'I. PHẦN TRẮC NGHIỆM (7 ĐIỂM)' that immediately precedes 'PHẦN I.'."""
    h = header.strip().upper()
    return bool(re.match(r"^I{1,2}\.\s*PHẦN\s+TRẮC\s*NGHIỆM\b", h))


def _rich_table_from_ir(tbl: TableIR) -> ParsedRichTable:
    rows = []
    for r in tbl.rows:
        row_out = []
        for c in r:
            row_out.append({
                "text": c.text,
                "segments": [s.model_dump() for s in c.segments],
                "colspan": c.colspan,
                "rowspan": c.rowspan,
            })
        rows.append(row_out)
    return ParsedRichTable(rows=rows)


def _cell_answer_marker(cell: TableCellIR) -> Optional[str]:
    if cell.highlight:
        return f"highlight:{cell.highlight}"
    if cell.shading and cell.shading not in ("F2F2F2", "D9D9D9", "EEEEEE", "F5F5F5", "E7E6E6"):
        return f"shading:{cell.shading}"
    if cell.has_underline:
        return "underline"
    if cell.has_red_color:
        return "color:red"
    t = cell.text.strip()
    if t.startswith("*"):
        return "asterisk"
    return None


def _segs_answer_marker(segs: list[ContentSegment]) -> Optional[str]:
    non_ws = [s for s in segs if s.kind in ("math", "image") or (s.kind == "text" and s.text.strip())]
    if not non_ws:
        return None
    hl = [s.highlight for s in non_ws if s.highlight]
    if hl:
        return f"highlight:{hl[0]}"
    shd = [s.shading for s in non_ws if s.shading and s.shading not in ("F2F2F2", "D9D9D9", "EEEEEE")]
    if shd:
        return f"shading:{shd[0]}"
    if any(s.underline for s in non_ws if s.kind == "text" and s.text.strip()):
        # Ensure it's not just a tiny punctuation underline? Any text underline counts for options
        return "underline"
    if any(_is_red(s.color) for s in non_ws if s.kind == "text" and s.text.strip()):
        return "color:red"
    return None


def _slice_segments_by_char_range(
    segs: list[ContentSegment],
    start: int,
    end: int,
    include_trailing_end: bool = False,
) -> list[ContentSegment]:
    """Slice inline ContentSegment list by plain-text character offset [start, end), keeping adjacent images."""
    out: list[ContentSegment] = []
    pos = 0
    for s in segs:
        if s.kind == "image":
            # Include images whose anchor falls inside [start, end) (or <= end for trailing segment)
            if (start <= pos <= end) if include_trailing_end else (start <= pos < end):
                out.append(s.model_copy())
            continue
        piece = s.text if s.kind in ("text", "tab", "br") else f"${s.latex}$"
        slen = len(piece)
        s_end = pos + slen
        if s_end > start and pos < end:
            if s.kind == "math":
                out.append(s.model_copy())
            else:
                ov_l = max(start, pos) - pos
                ov_r = min(end, s_end) - pos
                sub = piece[ov_l:ov_r]
                if sub:
                    c = s.model_copy()
                    c.text = sub
                    out.append(c)
        pos = s_end
    return _trim_segments(out)


def _char_index_of_segments(segs: list[ContentSegment]) -> list[tuple[int, int, ContentSegment]]:
    """Build (start, end, segment) list over concatenated text."""
    pos = 0
    out = []
    for s in segs:
        piece = s.text if s.kind in ("text", "tab", "br") else (f"${s.latex}$" if s.kind == "math" else "")
        out.append((pos, pos + len(piece), s))
        pos += len(piece)
    return out


def _extract_inline_options(segs: list[ContentSegment], expected_next: str = "A") -> Optional[list[ParsedOption]]:
    """Try splitting a single paragraph into 1..8 MCQ options.
    Handles:
    - 'A. foo   B. bar'
    - 'A. methyl propionate.B. ethyl propionate.' (no space!)
    - '[IMG]\\tA.\\t[HL:yellow]B.' (image-only options with tab!)
    """
    text = _segs_text(segs)
    if not text.strip():
        return None

    # Special case: image-only option row like "[IMG]\tA.\t[IMG]\tB." or "[IMG]\tA.\tB."
    has_img = any(s.kind == "image" for s in segs)
    matches = []
    for m in _INLINE_OPT_SPLIT_RE.finditer(text):
        key = m.group(2)
        if not key.isupper():
            continue
        # Only skip true compact acronyms like "A.D." or "B.C." (NO whitespace after '.')
        raw_after_delim = text[m.end(3) :]
        if m.group(3) == "." and raw_after_delim[:1].isupper() and raw_after_delim[1:2] == ".":
            continue
        matches.append(m)

    if not matches:
        return None

    # Build ordered sequence starting from expected_next (or 'A' if at start)
    ordered: list[re.Match[str]] = []
    cur_ord = ord(expected_next)
    for m in matches:
        k = m.group(2)
        if ord(k) == cur_ord:
            ordered.append(m)
            cur_ord += 1
        elif not ordered and expected_next == "A" and k == "A" and m.start() <= 60:
            # Allow image before "A." on the same paragraph (e.g. IT Q1/Q5)
            if has_img or text[:m.start()].strip() == "" or text[:m.start()].strip() == "*":
                ordered.append(m)
                cur_ord = ord("B")

    if not ordered:
        return None

    # Guard against matching a single stray "A." mid-sentence
    if len(ordered) == 1:
        m0 = ordered[0]
        prefix = text[:m0.start()].strip()
        if prefix and not (has_img and prefix in ("", "*")):
            return None

    # Detect if images precede each label (pattern: [IMG]\tA.\t[IMG]\tB.)
    # Collect label positions
    options: list[ParsedOption] = []
    prefix_has_img = any(s.kind == "image" for s in _slice_segments_by_char_range(segs, 0, ordered[0].start()))
    for idx, m in enumerate(ordered):
        key = m.group(2)
        has_star = bool(m.group(1))
        # Use m.end(3) (right after '.' or ')') so images sitting between 'A. ' and '\tB.'
        # aren't swallowed by trailing \s* of the regex!
        val_start = m.end(3)
        is_last = idx + 1 == len(ordered)
        val_end = len(text) if is_last else ordered[idx + 1].start()
        body_segs = _slice_segments_by_char_range(segs, val_start, val_end, include_trailing_end=is_last)
        lbl_start = m.start(1) if has_star else m.start(2)
        label_segs = _slice_segments_by_char_range(segs, lbl_start, m.end(3))
        marker = _segs_answer_marker(label_segs) or _segs_answer_marker(body_segs)
        if has_star and not marker:
            marker = "asterisk"

        # If body is empty and there is an image right before label (IT Q1 style), grab leading image(s)
        if not body_segs and prefix_has_img:
            prev_end = ordered[idx - 1].end(3) if idx > 0 else 0
            lead_segs = [s for s in _slice_segments_by_char_range(segs, prev_end, lbl_start) if s.kind == "image"]
            body_segs = lead_segs

        options.append(
            ParsedOption(
                key=key,
                text=_segs_text(body_segs).strip(),
                segments=body_segs,
                is_correct=bool(marker),
                marker_reason=marker,
            )
        )
    return options


def _extract_inline_subitems(segs: list[ContentSegment], expected_next: str = "a") -> tuple[Optional[list[ContentSegment]], Optional[list[ParsedSubItem]]]:
    """Split True/False sub-items a) b) c) d), even if concatenated inline right after stem!
    Returns (leading_stem_segs, sub_items) or (None, None).
    """
    text = _segs_text(segs)
    if not text.strip():
        return None, None

    matches = list(_INLINE_TF_SPLIT_RE.finditer(text))
    if not matches:
        return None, None

    ordered: list[re.Match[str]] = []
    cur_ord = ord(expected_next)
    for m in matches:
        k = m.group(2).lower()
        if ord(k) == cur_ord:
            ordered.append(m)
            cur_ord += 1
        elif not ordered and expected_next == "a" and k == "a":
            ordered.append(m)
            cur_ord = ord("b")

    if not ordered:
        return None, None

    lead_text = text[:ordered[0].start()].strip()
    # If there is non-empty stem before "a)", require at least 2 sub-items (e.g. a) ... b) ...)
    # to avoid false positives like "... (a) ..."
    if lead_text and len(ordered) < 2:
        return None, None

    lead_segs = _slice_segments_by_char_range(segs, 0, ordered[0].start()) if lead_text else None
    sub_items: list[ParsedSubItem] = []
    for idx, m in enumerate(ordered):
        key = m.group(2).lower()
        val_start = m.end()
        val_end = ordered[idx + 1].start() if idx + 1 < len(ordered) else len(text)
        body_segs = _slice_segments_by_char_range(segs, val_start, val_end)
        label_segs = _slice_segments_by_char_range(segs, m.start(), m.end())
        marker = _segs_answer_marker(label_segs) or _segs_answer_marker(body_segs)
        sub_items.append(
            ParsedSubItem(
                key=key,
                text=_segs_text(body_segs).strip(),
                segments=body_segs,
                answer=True if marker else None,
                marker_reason=marker,
            )
        )
    return lead_segs, sub_items


def _parse_options_from_table(tbl: TableIR) -> list[ParsedOption]:
    opts: list[ParsedOption] = []
    pat = re.compile(r"^\s*(\*?)\s*([A-H])[\.\)]\s*(.*)$", re.DOTALL)
    for row in tbl.rows:
        for cell in row:
            t = cell.text.strip()
            if not t:
                continue
            m = pat.match(t)
            if not m:
                continue
            key = m.group(2)
            has_star = bool(m.group(1))
            # Strip leading "A." label from segments
            prefix_len = m.end(2) + 1
            # Advance past whitespace after delimiter
            raw_joined = _segs_text(cell.segments)
            rm = pat.match(raw_joined)
            val_start = rm.start(3) if rm else prefix_len
            body_segs = _slice_segments_by_char_range(cell.segments, val_start, len(raw_joined))
            marker = _cell_answer_marker(cell)
            if has_star and not marker:
                marker = "asterisk"
            opts.append(
                ParsedOption(
                    key=key,
                    text=_segs_text(body_segs).strip() or m.group(3).strip(),
                    segments=body_segs,
                    is_correct=bool(marker),
                    marker_reason=marker,
                )
            )
    opts.sort(key=lambda o: o.key)
    return opts


def _parse_tf_from_table(tbl: TableIR) -> list[ParsedSubItem]:
    items: list[ParsedSubItem] = []
    pat = re.compile(r"^\s*([a-h])\)\s*(.*)$", re.DOTALL | re.IGNORECASE)
    for r_idx, row in enumerate(tbl.rows):
        if r_idx == 0 and any(w in row[0].text.lower() for w in ("phát biểu", "mệnh đề", "nội dung")):
            continue
        if not row:
            continue
        c0 = row[0]
        t0 = c0.text.strip()
        if not t0:
            continue
        m = pat.match(t0)
        if m:
            key = m.group(1).lower()
            raw_joined = _segs_text(c0.segments)
            rm = pat.match(raw_joined)
            val_start = rm.start(2) if rm else m.start(2)
            body_segs = _slice_segments_by_char_range(c0.segments, val_start, len(raw_joined))
        else:
            key = chr(ord("a") + len(items))
            body_segs = c0.segments

        # Check if Đúng / Sai columns are pre-marked with X / ✓ / ×
        ans: Optional[bool] = None
        if len(row) >= 3:
            c1 = row[1].text.strip().lower()
            c2 = row[2].text.strip().lower()
            if c1 in ("x", "×", "✓", "v", "đ", "đúng"):
                ans = True
            elif c2 in ("x", "×", "✓", "v", "s", "sai"):
                ans = False
        if ans is None:
            marker = _cell_answer_marker(c0)
            if marker:
                ans = True

        items.append(
            ParsedSubItem(
                key=key,
                text=_segs_text(body_segs).strip(),
                segments=body_segs,
                answer=ans,
                marker_reason="table_mark" if ans is not None else None,
            )
        )
    return items


def _parse_answer_section(blocks: list[BlockIR]) -> dict[str, dict[str, Any]]:
    """Parse answer keys located after HẾT.
    Returns dict keyed by section type ('mcq', 'true_false', 'short_answer', 'essay') -> {q_num: answer}.
    """
    out: dict[str, dict[str, Any]] = {
        "mcq": {},
        "true_false": {},
        "short_answer": {},
        "essay": {},
    }
    cur_sec = "mcq"
    in_answer_expl = False
    cur_expl_q: Optional[str] = None
    for b in blocks:
        if b.kind == "paragraph":
            t = b.text.strip()
            if not t:
                continue
            hint = _infer_type_hint(t)
            if not hint:
                m_part = re.match(r"^PHẦN\s+(I{1,3}|IV|[1-3])\s*$", t, re.IGNORECASE)
                if m_part:
                    tok = m_part.group(1).upper()
                    if tok in ("I", "1"):
                        hint = "mcq"
                    elif tok in ("II", "2"):
                        hint = "true_false"
                    elif tok in ("III", "3"):
                        hint = "short_answer"
            if hint:
                cur_sec = hint
                in_answer_expl = False
                cur_expl_q = None
                continue
            if _EXPLANATION_RE.match(t) or re.match(r"^HƯỚNG\s*DẪN\s*GIẢI\b", t, re.IGNORECASE):
                in_answer_expl = True
                cur_expl_q = None
                continue
            if in_answer_expl:
                mq = re.match(r"^(?:Câu\s*)?(\d+)\s*[:\.]", t, re.IGNORECASE)
                if mq:
                    cur_expl_q = mq.group(1)
                if cur_expl_q:
                    mc = re.search(r"(?:\u2192|=>)?\s*Chọn(?:\s+đáp\s+án)?\s+([A-H])\b", t, re.IGNORECASE)
                    if mc:
                        out["mcq"].setdefault(cur_expl_q, mc.group(1).upper())
                continue
            if cur_sec == "mcq":
                for m in re.finditer(r"(?:Câu\s*)?(\d+)\s*[-:\.\)]\s*([A-H])\b", t, re.IGNORECASE):
                    out["mcq"][m.group(1)] = m.group(2).upper()
            elif cur_sec == "short_answer":
                # Matches "Câu 1: 150", "1. 3,14", "1 - 2,5"
                m = re.match(r"^(?:Câu\s*)?(\d+)\s*[-:\.]\s*(.+)$", t, re.IGNORECASE)
                if m:
                    out["short_answer"][m.group(1)] = m.group(2).strip()
            elif cur_sec == "true_false":
                # Matches "Câu 1: a-Đ, b-S, c-Đ, d-S" or "1: Đ S Đ S"
                m = re.match(r"^(?:Câu\s*)?(\d+)\s*[:\.\-]\s*(.+)$", t, re.IGNORECASE)
                if m:
                    qn, rest = m.group(1), m.group(2)
                    tf_map: dict[str, bool] = {}
                    for sm in re.finditer(r"([a-h])[\)\-\:\s]+(đúng|sai|đ|s|d)\b", rest, re.IGNORECASE):
                        tf_map[sm.group(1).lower()] = sm.group(2).lower() in ("đúng", "đ", "d")
                    if tf_map:
                        out["true_false"][qn] = tf_map
        elif b.kind == "table" and b.table:
            in_answer_expl = False
            tbl = b.table
            if not tbl.rows:
                continue
            rows = [[c.text.strip() for c in r] for r in tbl.rows]
            # Pattern 0: Grid answer table where cells are like "1-D", "2-C", "50-A"
            grid_pairs: list[tuple[str, str]] = []
            for r in rows:
                for cell_t in r:
                    gm = re.match(r"^(?:Câu\s*)?(\d+)\s*[-:\.\)]\s*([A-H])$", cell_t.strip(), re.I)
                    if gm:
                        grid_pairs.append((gm.group(1), gm.group(2).upper()))
            if len(grid_pairs) >= 3:
                for qn, val in grid_pairs:
                    out["mcq"][qn] = val
                continue
            # Pattern 1: Paired horizontal MCQ / Short-answer rows (supports 2 rows OR 4, 6, ... rows!)
            if len(rows) >= 2 and len(rows) % 2 == 0 and cur_sec == "mcq":
                all_pair_rows = True
                temp_pairs: list[tuple[str, str]] = []
                for r_idx in range(0, len(rows), 2):
                    r_q, r_a = rows[r_idx], rows[r_idx + 1]
                    q_hits = sum(1 for x in r_q if re.match(r"^(?:câu\s*)?\d+$", x, re.I))
                    a_hits = sum(1 for x in r_a if re.match(r"^[A-H]$", x, re.I))
                    if q_hits >= 2 and a_hits >= 2:
                        start_col = 1 if r_q and r_q[0].lower() in ("câu", "stt", "") else 0
                        for col in range(start_col, min(len(r_q), len(r_a))):
                            qn = re.sub(r"\D+", "", r_q[col])
                            val = r_a[col].strip()
                            if qn and re.match(r"^[A-H]$", val, re.I):
                                temp_pairs.append((qn, val.upper()))
                    else:
                        all_pair_rows = False
                        break
                if all_pair_rows and temp_pairs:
                    for qn, val in temp_pairs:
                        out["mcq"][qn] = val
                    continue
            # Pattern 2: Horizontal single 2-row table (MCQ or Short-answer: Câu | 1 | 2 | ... / Chọn | 10 | 31 | ...)
            if len(rows) == 2 and rows[0] and rows[1]:
                h0, h1 = rows[0][0].lower(), rows[1][0].lower()
                if h0 in ("câu", "stt", "") and (h1 in ("đáp án", "chọn", "đ/a", "da", "") or cur_sec in ("mcq", "short_answer")):
                    start_col = 1 if h0 in ("câu", "stt") or not rows[0][0].isdigit() else 0
                    matched_any = False
                    for col in range(start_col, min(len(rows[0]), len(rows[1]))):
                        qn = re.sub(r"\D+", "", rows[0][col])
                        val = rows[1][col].strip()
                        if qn and val:
                            if cur_sec == "mcq" and re.match(r"^[A-H]$", val, re.I):
                                out["mcq"][qn] = val.upper()
                                matched_any = True
                            elif cur_sec == "short_answer":
                                out["short_answer"][qn] = val
                                matched_any = True
                    if matched_any:
                        continue
            # Pattern 3: Short-answer vertical table (Câu | Đáp án | Giải thích ngắn gọn)
            if cur_sec == "short_answer" and len(rows) >= 2 and len(rows[0]) >= 2:
                h0, h1 = rows[0][0].lower(), rows[0][1].lower()
                if "câu" in h0 or "đáp án" in h1:
                    for r in rows[1:]:
                        if len(r) < 2:
                            continue
                        qn = re.sub(r"\D+", "", r[0])
                        val = r[1].strip()
                        if qn and val:
                            out["short_answer"][qn] = val
                    continue
            # Pattern 2: True/False answer table
            if cur_sec == "true_false" or (len(rows[0]) >= 2 and any("ý" in x.lower() or "câu" in x.lower() for x in rows[0])):
                # Column layout: Câu | a) | b) | c) | d) OR Câu 1 | Câu 2 | ...
                header = rows[0]
                # Azota official format: row 0 = ['Câu 1.', 'Câu 2.', ...] and cells = 'a) Đ' / 'b) S'
                if all(re.match(r"^câu\s*\d+\.?$", h, re.I) for h in header if h):
                    for col in range(len(header)):
                        qn = re.sub(r"\D+", "", header[col])
                        if not qn:
                            continue
                        tf_map = {}
                        for r in rows[1:]:
                            if col >= len(r):
                                continue
                            cm = re.match(r"^([a-h])[\)\.\-:\s]+(đúng|sai|đ|s|d)\b", r[col].strip(), re.I)
                            if cm:
                                tf_map[cm.group(1).lower()] = cm.group(2).lower() in ("đúng", "đ", "d")
                        if tf_map:
                            out["true_false"][qn] = tf_map
                    continue
                if len(header) >= 2 and re.match(r"^câu\s*\d+\.?$", header[1], re.I):
                    # Columns are questions, rows are a, b, c, d...
                    for col in range(1, len(header)):
                        qn = re.sub(r"\D+", "", header[col])
                        if not qn:
                            continue
                        tf_map = {}
                        for r in rows[1:]:
                            if col >= len(r) or not r:
                                continue
                            mk = re.match(r"^([a-h])", r[0].strip(), re.I)
                            val = r[col].strip().lower()
                            if mk and val in ("đúng", "sai", "đ", "s", "d"):
                                tf_map[mk.group(1).lower()] = val in ("đúng", "đ", "d")
                        if tf_map:
                            out["true_false"][qn] = tf_map
                else:
                    for r in rows[1:]:
                        if not r:
                            continue
                        qn = re.sub(r"\D+", "", r[0])
                        if not qn:
                            continue
                        tf_map = {}
                        for col in range(1, len(r)):
                            h_lbl = header[col].strip().lower() if col < len(header) else ""
                            mk = re.match(r"^([a-h])", h_lbl) or None
                            key = mk.group(1) if mk else chr(ord("a") + col - 1)
                            val = r[col].strip().lower()
                            if val in ("đúng", "sai", "đ", "s", "d"):
                                tf_map[key] = val in ("đúng", "đ", "d")
                        if tf_map:
                            out["true_false"][qn] = tf_map
                continue
            # Pattern 3: Vertical pairs (Câu | Đáp án) repeated or stacked
            for r in rows:
                for col in range(0, len(r) - 1, 2):
                    qn = re.sub(r"\D+", "", r[col])
                    val = r[col + 1].strip()
                    if qn and val:
                        if cur_sec == "mcq" and re.match(r"^[A-H]$", val, re.I):
                            out["mcq"][qn] = val.upper()
                        elif cur_sec == "short_answer":
                            out["short_answer"][qn] = val
    return out


def _norm_nfc(s: str) -> str:
    return unicodedata.normalize("NFC", s) if s else ""


def parse_blocks_to_result(
    blocks: list[BlockIR],
    filename: str,
    file_hash: str,
    file_type: str,
    media: list[MediaAsset],
    ole_summary: dict[str, int],
) -> ParseResult:
    # Ensure NFC normalization across all block texts and text segments (handles combining Vietnamese Unicode)
    for _blk in blocks:
        if _blk.text:
            _blk.text = _norm_nfc(_blk.text)
        for _seg in _blk.segments:
            if _seg.kind == "text" and _seg.text:
                _seg.text = _norm_nfc(_seg.text)
        if _blk.table:
            for _row in _blk.table.rows:
                for _cell in _row:
                    if _cell.text:
                        _cell.text = _norm_nfc(_cell.text)
                    for _seg in _cell.segments:
                        if _seg.kind == "text" and _seg.text:
                            _seg.text = _norm_nfc(_seg.text)

    table_stats: Counter[str] = Counter()
    all_marker_reasons: Counter[str] = Counter()

    # Pre-scan to detect HẾT & answer key section vs multi-exam splits
    het_indices = [i for i, b in enumerate(blocks) if b.kind == "paragraph" and _HET_RE.match(b.text.strip())]
    has_het = bool(het_indices)
    answer_section_start: Optional[int] = None
    for idx in het_indices:
        # Look ahead a few blocks for "ĐÁP ÁN" / answer table
        look = blocks[idx + 1 : idx + 6]
        has_ans = any(
            (lb.kind == "paragraph" and _ANSWER_SECTION_START_RE.match(lb.text.strip()))
            or (lb.kind == "table" and lb.table and classify_table(lb.table, after_het=True) == "ANSWER_TABLE")
            for lb in look
        )
        if has_ans:
            answer_section_start = idx + 1
            break

    # Fallback: detect standalone answer section header (ĐÁP ÁN / BẢNG ĐÁP ÁN) without HẾT marker
    if answer_section_start is None:
        saw_q_before = False
        for idx, b in enumerate(blocks):
            if b.kind != "paragraph":
                continue
            bt = b.text.strip()
            if _QUESTION_START_RE.match(bt) or _QUESTION_START_ALT_RE.match(bt):
                saw_q_before = True
                continue
            if saw_q_before and len(bt) <= 80 and _ANSWER_SECTION_START_RE.match(bt):
                look = blocks[idx + 1 : idx + 9]
                ans_hits = 0
                for lb in look:
                    if lb.kind == "table" and lb.table:
                        cell_hits = sum(
                            1
                            for r in lb.table.rows
                            for c in r
                            if re.match(r"^(?:Câu\s*)?\d+\s*[-:\.\)]\s*[A-H]$", c.text.strip(), re.I)
                        )
                        if cell_hits >= 3 or classify_table(lb.table, after_het=True) == "ANSWER_TABLE":
                            ans_hits = 3
                            break
                    elif lb.kind == "paragraph":
                        ans_hits += len(re.findall(r"(?:Câu\s*)?\d+\s*[-:\.\)]\s*[A-H]\b", lb.text, re.I))
                if ans_hits >= 3:
                    answer_section_start = idx
                    break

    content_blocks = blocks[: answer_section_start] if answer_section_start is not None else blocks
    answer_blocks = blocks[answer_section_start:] if answer_section_start is not None else []
    parsed_answers = _parse_answer_section(answer_blocks) if answer_blocks else {"mcq": {}, "true_false": {}, "short_answer": {}, "essay": {}}
    has_answer_section = any(bool(v) for v in parsed_answers.values())

    # Check if document has explicit table classifications
    exam_sections: list[ParsedExamSection] = []
    cur_exam: Optional[ParsedExamSection] = None
    cur_group: Optional[ParsedGroup] = None
    cur_q: Optional[ParsedQuestion] = None
    in_explanation = False
    in_scratch = False
    saw_first_exam_content = False
    skipped_preamble = 0
    pending_exam_code: Optional[str] = None
    pending_exam_title: Optional[str] = None
    global_q_counter = 0

    def ensure_exam(title: Optional[str] = None, code: Optional[str] = None) -> ParsedExamSection:
        nonlocal cur_exam, pending_exam_code, pending_exam_title
        if cur_exam is None:
            eid = f"exam_{len(exam_sections) + 1}"
            cur_exam = ParsedExamSection(
                id=eid,
                title=title or pending_exam_title or filename.rsplit(".", 1)[0],
                exam_code=code or pending_exam_code,
            )
            exam_sections.append(cur_exam)
            pending_exam_code = None
            pending_exam_title = None
        return cur_exam

    def ensure_group(title: str = "Nhóm 1", subtitle: str = "", hint: Optional[str] = None) -> ParsedGroup:
        nonlocal cur_group
        ex = ensure_exam()
        if cur_group is None:
            gid = f"{ex.id}_g{len(ex.groups) + 1}"
            cur_group = ParsedGroup(id=gid, title=title, subtitle=subtitle, question_type_hint=hint)
            ex.groups.append(cur_group)
        return cur_group

    def flush_question() -> None:
        nonlocal cur_q, in_explanation
        if cur_q is None:
            return
        cur_q.stem_segments = _trim_segments(cur_q.stem_segments)
        cur_q.stem_text = _segs_text(cur_q.stem_segments).strip()
        cur_q.explanation_segments = _trim_segments(cur_q.explanation_segments)
        cur_q.explanation_text = _segs_text(cur_q.explanation_segments).strip()

        # Infer/refine final question type
        if cur_q.sub_items:
            cur_q.type = "true_false"
        elif cur_q.options:
            cur_q.type = "mcq"
        elif cur_group and cur_group.question_type_hint in ("short_answer", "essay"):
            cur_q.type = cur_group.question_type_hint  # type: ignore[assignment]
        elif cur_q.type not in ("short_answer", "essay", "true_false", "mcq"):
            cur_q.type = "essay"

        # If type changed relative to previous question in same group, keep clean
        g = ensure_group()
        # Clean warnings & score confidence
        conf = 1.0
        if cur_q.type == "mcq":
            if len(cur_q.options) < 2:
                cur_q.warnings.append("Thiếu phương án trả lời (cần ít nhất 2 lựa chọn).")
                conf -= 0.35
            elif len(cur_q.options) not in (4,):
                cur_q.warnings.append(f"Số phương án bất thường: {len(cur_q.options)}.")
                conf -= 0.1

            # Guard against English pronunciation questions where every option has an underlined word letter
            ul_opts = [o for o in cur_q.options if o.marker_reason == "underline"]
            if len(ul_opts) >= 2:
                letter_ul_opts = []
                for o in ul_opts:
                    # Option marker underline is valid only if the key letter itself is underlined in a unique option
                    if o.marker_reason == "underline" and any(
                        s.kind == "text" and s.underline and re.search(rf"\b{o.key}[\.\)]", s.text)
                        for s in o.segments
                    ):
                        letter_ul_opts.append(o)
                if len(letter_ul_opts) == 1:
                    for o in ul_opts:
                        if o is not letter_ul_opts[0]:
                            o.is_correct = False
                            o.marker_reason = None
                else:
                    for o in ul_opts:
                        o.is_correct = False
                        o.marker_reason = None

            correct_opts = [o for o in cur_q.options if o.is_correct]
            # Conservative unique-bold fallback when no other marker or answer section exists
            if not correct_opts and not has_answer_section and len(cur_q.options) >= 2:
                bold_opts = []
                for o in cur_q.options:
                    body_segs = [s for s in o.segments if s.kind == "text" and s.text.strip()]
                    if body_segs and all(s.bold for s in body_segs):
                        bold_opts.append(o)
                if len(bold_opts) == 1:
                    bold_opts[0].is_correct = True
                    bold_opts[0].marker_reason = "bold"
                    correct_opts = bold_opts

            for o in correct_opts:
                if o.marker_reason:
                    all_marker_reasons[o.marker_reason] += 1
            if len(correct_opts) > 1:
                cur_q.warnings.append(f"Phát hiện {len(correct_opts)} đáp án được đánh dấu.")
                conf -= 0.15
        elif cur_q.type == "true_false":
            if len(cur_q.sub_items) < 2:
                cur_q.warnings.append("Câu Đúng/Sai có ít hơn 2 ý.")
                conf -= 0.3
            for si in cur_q.sub_items:
                if si.marker_reason:
                    all_marker_reasons[si.marker_reason] += 1
        elif not cur_q.stem_text and not any(s.kind == "image" for s in cur_q.stem_segments):
            cur_q.warnings.append("Nội dung câu hỏi trống.")
            conf -= 0.4

        cur_q.confidence = round(max(0.1, min(1.0, conf)), 2)
        g.questions.append(cur_q)
        cur_q = None
        in_explanation = False

    def start_new_question(
        display_num: str,
        raw_meta: Optional[str],
        rest_segs: list[ContentSegment],
        block_id: str,
    ) -> None:
        nonlocal cur_q, in_explanation, saw_first_exam_content, global_q_counter
        flush_question()
        saw_first_exam_content = True
        in_explanation = False
        global_q_counter += 1

        cog_level = None
        points = None
        if raw_meta:
            cm = _COG_LEVEL_RE.search(raw_meta)
            if cm:
                cog_level = cm.group(1).upper()
            pm = _POINTS_RE.search(raw_meta)
            if pm:
                points = float(pm.group(1).replace(",", "."))

        g = ensure_group()
        qtype = g.question_type_hint or "mcq"
        cur_q = ParsedQuestion(
            id=f"q_{global_q_counter:03d}",
            global_index=global_q_counter,
            display_number=display_num,
            cognitive_level=cog_level,
            points=points,
            type=qtype,  # type: ignore[arg-type]
            stem_segments=[],
            source_block_ids=[block_id],
        )

        # Check if rest_segs itself contains inline True/False sub-items (e.g. IT Q42-44!)
        if rest_segs:
            lead_segs, sub_items = _extract_inline_subitems(rest_segs, "a")
            if sub_items:
                if lead_segs:
                    cur_q.stem_segments.extend(lead_segs)
                cur_q.sub_items.extend(sub_items)
                cur_q.type = "true_false"
            else:
                # Check if rest_segs has inline MCQ options (including single leading "A. foo" on Question N line)
                opts = _extract_inline_options(rest_segs, "A")
                rest_trimmed = _segs_text(rest_segs).lstrip()
                starts_with_opt_a = bool(re.match(r"^\*?A[\.\)]\s*", rest_trimmed))
                if opts and (len(opts) >= 2 or (len(opts) == 1 and opts[0].key == "A" and starts_with_opt_a)):
                    cur_q.options.extend(opts)
                    cur_q.type = "mcq"
                else:
                    # Also strip leading "(0,25 điểm)" / "(4đ)" inside stem if present
                    rt = _segs_text(rest_segs).strip()
                    pm2 = re.match(r"^\((\d+(?:[.,]\d+)?)\s*(?:điểm|đ)\)\s*", rt, re.IGNORECASE)
                    if pm2 and cur_q.points is None:
                        cur_q.points = float(pm2.group(1).replace(",", "."))
                        rest_segs = _slice_segments_by_char_range(rest_segs, pm2.end(), len(_segs_text(rest_segs)))
                    cur_q.stem_segments.extend(rest_segs)

    # Walk content blocks
    for b in content_blocks:
        if b.kind == "paragraph":
            text = b.text.strip()

            # Check scratch region end/start
            if _SCRATCH_RE.match(text):
                flush_question()
                in_scratch = True
                continue
            if _HET_RE.match(text):
                flush_question()
                in_scratch = False
                # Split next exam section if more content follows (e.g. Physics 5 exam codes!)
                cur_exam = None
                cur_group = None
                continue
            if in_scratch:
                skipped_preamble += 1
                continue

            # Detect exam code metadata
            cm_code = _EXAM_CODE_RE.search(text)
            if cm_code and len(text) < 160 and ("họ và tên" in text.lower() or text.lower().startswith("mã đề")):
                pending_exam_code = cm_code.group(1)
                if cur_exam and not cur_exam.exam_code and sum(len(g.questions) for g in cur_exam.groups) == 0:
                    cur_exam.exam_code = pending_exam_code
                continue

            # Exam banner before questions start (e.g. ĐỀ MINH HỌA, BÀI TẬP ÔN TẬP)
            if _NEW_EXAM_BANNER_RE.match(text) and len(text) < 140 and (cur_exam is None or not any(g.questions for g in cur_exam.groups)):
                pending_exam_title = text
                if cur_exam and not any(g.questions for g in cur_exam.groups):
                    cur_exam.title = text
                continue

            # Group / Part header
            if _GROUP_HEADER_RE.match(text) and not _QUESTION_START_RE.match(text):
                if _is_group_wrapper_only(text):
                    saw_first_exam_content = True
                    continue
                flush_question()
                saw_first_exam_content = True
                ex = ensure_exam()
                hint = _infer_type_hint(text)
                gid = f"{ex.id}_g{len(ex.groups) + 1}"
                cur_group = ParsedGroup(
                    id=gid,
                    title=text,
                    question_type_hint=hint,
                )
                ex.groups.append(cur_group)
                continue

            # Question start (ignore auto-numbered list paragraphs inside a stem!)
            qm = _QUESTION_START_RE.match(text)
            qm_alt = None if qm else _QUESTION_START_ALT_RE.match(text)
            if (qm or qm_alt) and not (b.has_numpr and cur_q is not None):
                raw_full = _segs_text(b.segments)
                m_seg = _QUESTION_START_RE.match(raw_full.lstrip()) or _QUESTION_START_ALT_RE.match(raw_full.lstrip())
                lead_ws = len(raw_full) - len(raw_full.lstrip())
                if qm and m_seg:
                    dnum = qm.group(2)
                    meta = qm.group(3)
                    rest_start = lead_ws + m_seg.start(5)
                elif qm_alt and m_seg:
                    dnum = qm_alt.group(2)
                    meta = qm_alt.group(3)
                    rest_start = lead_ws + m_seg.start(4)
                else:
                    dnum, meta, rest_start = (qm.group(2) if qm else qm_alt.group(2)), None, len(raw_full)  # type: ignore[union-attr]
                rest_segs = _slice_segments_by_char_range(b.segments, rest_start, len(raw_full))
                start_new_question(dnum, meta, rest_segs, b.block_id)
                continue

            # Skip preamble / theory notes before first PHẦN/PART/Question
            if not saw_first_exam_content:
                skipped_preamble += 1
                continue

            # Inline answer line directly below a question (e.g. "Đáp án: B", "Chọn C", "Đáp số: 3,14")
            if cur_q is not None and not in_explanation:
                am_mcq = _INLINE_ANS_MCQ_RE.match(text)
                if am_mcq and cur_q.options and len(text) < 40:
                    chosen = am_mcq.group(1).upper()
                    for o in cur_q.options:
                        if o.key == chosen:
                            o.is_correct = True
                            o.marker_reason = "inline_answer"
                    cur_q.source_block_ids.append(b.block_id)
                    continue
                am_short = _INLINE_ANS_SHORT_RE.match(text)
                if am_short and not cur_q.options and not cur_q.sub_items:
                    ans_val = am_short.group(1).strip()
                    if ans_val:
                        cur_q.accepted_answers = [x.strip() for x in ans_val.split(";") if x.strip()]
                        cur_q.type = "short_answer"
                        cur_q.source_block_ids.append(b.block_id)
                        continue

            # Explanation marker
            exm = _EXPLANATION_RE.match(text)
            if exm and cur_q is not None:
                in_explanation = True
                rest_txt = exm.group(2).strip()
                if rest_txt:
                    cur_q.explanation_segments.append(ContentSegment(kind="text", text=rest_txt))
                cur_q.source_block_ids.append(b.block_id)
                continue

            if cur_q is not None:
                if in_explanation:
                    am_mcq = _INLINE_ANS_MCQ_RE.match(text)
                    if am_mcq and cur_q.options and not any(o.is_correct for o in cur_q.options) and len(text) < 40:
                        chosen = am_mcq.group(1).upper()
                        for o in cur_q.options:
                            if o.key == chosen:
                                o.is_correct = True
                                o.marker_reason = "inline_answer"
                    am_short = _INLINE_ANS_SHORT_RE.match(text)
                    if am_short and not cur_q.options and not cur_q.sub_items and not cur_q.accepted_answers:
                        ans_val = am_short.group(1).strip()
                        if ans_val:
                            cur_q.accepted_answers = [x.strip() for x in ans_val.split(";") if x.strip()]
                            cur_q.type = "short_answer"
                    if cur_q.explanation_segments:
                        cur_q.explanation_segments.append(ContentSegment(kind="br", text="\n"))
                    cur_q.explanation_segments.extend(b.segments)
                    cur_q.source_block_ids.append(b.block_id)
                    continue

                # Check True/False sub-items (a) b) c) d))
                expected_tf = chr(ord("a") + len(cur_q.sub_items)) if cur_q.sub_items else "a"
                lead_tf, tf_items = _extract_inline_subitems(b.segments, expected_tf)
                if tf_items and (
                    (cur_group and cur_group.question_type_hint == "true_false")
                    or len(tf_items) >= 2
                    or (cur_q.sub_items and tf_items[0].key == expected_tf)
                    or not cur_q.options
                ):
                    # Guard: only accept single "a)" if in TF group or continuing a TF question
                    if len(tf_items) >= 2 or (cur_group and cur_group.question_type_hint == "true_false") or cur_q.sub_items:
                        if lead_tf:
                            if cur_q.stem_segments:
                                cur_q.stem_segments.append(ContentSegment(kind="br", text="\n"))
                            cur_q.stem_segments.extend(lead_tf)
                        cur_q.sub_items.extend(tf_items)
                        cur_q.type = "true_false"
                        cur_q.source_block_ids.append(b.block_id)
                        continue

                # Check MCQ inline options (including tab/image rows)
                expected_opt = chr(ord("A") + len(cur_q.options)) if cur_q.options else "A"
                inline_opts = _extract_inline_options(b.segments, expected_opt)
                if inline_opts and (not cur_q.sub_items):
                    cur_q.options.extend(inline_opts)
                    cur_q.type = "mcq"
                    cur_q.source_block_ids.append(b.block_id)
                    continue

                # Continuation of last option? (rare wrapped line) or continuation of stem
                if not cur_q.options and not cur_q.sub_items:
                    if cur_q.stem_segments:
                        cur_q.stem_segments.append(ContentSegment(kind="text", text=" "))
                    cur_q.stem_segments.extend(b.segments)
                    cur_q.source_block_ids.append(b.block_id)
                elif cur_q.options and not cur_q.sub_items:
                    # Append to last option text (wrapped option line)
                    cur_q.options[-1].segments.append(ContentSegment(kind="text", text=" "))
                    cur_q.options[-1].segments.extend(b.segments)
                    cur_q.options[-1].text = _segs_text(cur_q.options[-1].segments).strip()
                    cur_q.source_block_ids.append(b.block_id)
                elif cur_q.sub_items:
                    cur_q.sub_items[-1].segments.append(ContentSegment(kind="text", text=" "))
                    cur_q.sub_items[-1].segments.extend(b.segments)
                    cur_q.sub_items[-1].text = _segs_text(cur_q.sub_items[-1].segments).strip()
                    cur_q.source_block_ids.append(b.block_id)
            else:
                # Paragraph inside a group BEFORE any question -> subtitle or shared reading passage!
                if cur_group is not None:
                    if _INSTRUCTION_LINE_RE.match(text) and not cur_group.subtitle:
                        cur_group.subtitle = text
                    else:
                        if cur_group.passage_segments:
                            cur_group.passage_segments.append(ContentSegment(kind="br", text="\n"))
                        cur_group.passage_segments.extend(b.segments)

        elif b.kind == "table" and b.table is not None:
            if in_scratch:
                skipped_preamble += 1
                continue
            cls = classify_table(b.table, after_het=False)
            b.table.classification = cls
            table_stats[cls] += 1

            if cls == "IGNORED_MATRIX":
                # Check if header banner contains exam code
                full_t = " ".join(c.text for r in b.table.rows for c in r)
                cm_code = _EXAM_CODE_RE.search(full_t)
                if cm_code:
                    pending_exam_code = cm_code.group(1)
                    if cur_exam and not cur_exam.exam_code:
                        cur_exam.exam_code = pending_exam_code
                skipped_preamble += 1
                continue

            if not saw_first_exam_content:
                skipped_preamble += 1
                continue

            if cls == "OPTION_TABLE" and cur_q is not None:
                opts = _parse_options_from_table(b.table)
                if opts:
                    cur_q.options.extend(opts)
                    cur_q.type = "mcq"
                    cur_q.source_block_ids.append(b.block_id)
                continue

            if cls == "TF_TABLE" and cur_q is not None:
                subs = _parse_tf_from_table(b.table)
                if subs:
                    cur_q.sub_items.extend(subs)
                    cur_q.type = "true_false"
                    cur_q.source_block_ids.append(b.block_id)
                continue

            if cls == "STEM_LAYOUT_TABLE":
                # Flatten 1x2 stem+image cell into a new question
                row = b.table.rows[0]
                c_stem, c_img = (row[0], row[1]) if _QUESTION_START_RE.match(row[0].text.strip()) else (row[1], row[0])
                raw_s = _segs_text(c_stem.segments)
                ms = _QUESTION_START_RE.match(raw_s.lstrip())
                lead_ws = len(raw_s) - len(raw_s.lstrip())
                if ms:
                    rest_segs = _slice_segments_by_char_range(c_stem.segments, lead_ws + ms.start(5), len(raw_s))
                    start_new_question(ms.group(2), ms.group(3), rest_segs, b.block_id)
                    if cur_q is not None:
                        cur_q.stem_segments.append(ContentSegment(kind="br", text="\n"))
                        cur_q.stem_segments.extend(c_img.segments)
                continue

            if cls == "DATA_TABLE":
                rt = _rich_table_from_ir(b.table)
                if cur_q is not None:
                    cur_q.stem_tables.append(rt)
                    cur_q.source_block_ids.append(b.block_id)
                elif cur_group is not None:
                    cur_group.passage_tables.append(rt)

    flush_question()

    # Finalize passage texts & apply answer keys from after HẾT
    total_q = 0
    total_ans = 0
    confs: list[float] = []
    unanswered_q_ids: list[str] = []
    low_conf_q_ids: list[str] = []

    for ex in exam_sections:
        ex_q = 0
        ex_ans = 0
        # Drop completely empty groups
        ex.groups = [g for g in ex.groups if g.questions]
        for g in ex.groups:
            g.passage_text = _segs_text(_trim_segments(g.passage_segments)).strip()
            for q in g.questions:
                # Apply HẾT answer key if question has no inline answer yet
                if q.type == "mcq" and not any(o.is_correct for o in q.options):
                    ak = parsed_answers["mcq"].get(q.display_number)
                    if ak:
                        for o in q.options:
                            if o.key == ak:
                                o.is_correct = True
                                o.marker_reason = "answer_table"
                                all_marker_reasons["answer_table"] += 1
                elif q.type == "true_false" and not any(si.answer is not None for si in q.sub_items):
                    ak_map = parsed_answers["true_false"].get(q.display_number)
                    if ak_map:
                        for si in q.sub_items:
                            if si.key in ak_map:
                                si.answer = ak_map[si.key]
                                si.marker_reason = "answer_table"
                                all_marker_reasons["answer_table"] += 1
                elif q.type == "short_answer" and not q.accepted_answers:
                    ak_sa = parsed_answers["short_answer"].get(q.display_number)
                    if ak_sa:
                        q.accepted_answers = [ak_sa]
                        all_marker_reasons["answer_table"] += 1

                # Track stats
                ex_q += 1
                has_ans = (
                    (q.type == "mcq" and any(o.is_correct for o in q.options))
                    or (q.type == "true_false" and any(si.answer is not None for si in q.sub_items))
                    or (q.type == "short_answer" and bool(q.accepted_answers))
                    or (q.type == "essay")
                )
                if has_ans:
                    ex_ans += 1
                else:
                    unanswered_q_ids.append(q.id)
                confs.append(q.confidence)
                if q.confidence < 0.85:
                    low_conf_q_ids.append(q.id)
        ex.question_count = ex_q
        ex.answered_count = ex_ans
        ex.dsl_text, ex.tables_manifest = serialize_exam_to_dsl(ex)
        total_q += ex_q
        total_ans += ex_ans

    # Drop empty exam sections
    exam_sections = [ex for ex in exam_sections if ex.question_count > 0]

    # Determine dominant answer detection mode
    if not all_marker_reasons:
        detected_mode = "none"
    else:
        top_reason, top_cnt = all_marker_reasons.most_common(1)[0]
        detected_mode = top_reason if len(all_marker_reasons) == 1 or top_cnt >= 0.7 * sum(all_marker_reasons.values()) else "mixed"

    # Build Pre-check issues & Vietnamese guidance
    issues: list[PrecheckIssue] = []
    guidance: list[str] = []

    if len(exam_sections) > 1:
        issues.append(PrecheckIssue(
            severity="info",
            code="MULTI_EXAM_DETECTED",
            message=f"Phát hiện {len(exam_sections)} đề / mã đề nối tiếp trong cùng 1 file.",
            suggestion="Bạn có thể chọn tách thành từng đề riêng hoặc gộp làm 1 đề ở bước kiểm tra.",
        ))
        guidance.append("File chứa nhiều đề nối tiếp (ví dụ nhiều mã đề) - hãy chọn đề muốn xuất bản hoặc tách riêng từng đề.")

    if detected_mode.startswith("highlight:"):
        color = detected_mode.split(":", 1)[1]
        issues.append(PrecheckIssue(
            severity="info",
            code="HIGHLIGHT_ANSWER_DETECTED",
            message=f"Phát hiện đáp án được đánh dấu bằng tô sáng ({color}).",
            suggestion="Vui lòng xác nhận dùng màu tô sáng này làm đáp án đúng.",
        ))

    if unanswered_q_ids:
        if total_ans == 0:
            issues.append(PrecheckIssue(
                severity="warning",
                code="NO_ANSWERS_DETECTED",
                message=f"Chưa phát hiện đáp án trong file ({total_q} câu).",
                suggestion="Không sao - bạn có thể chọn đáp án trực tiếp trong Editor trước khi xuất bản, hoặc bổ sung bảng đáp án sau chữ HẾT.",
                question_ids=unanswered_q_ids[:20],
            ))
            guidance.append("File chưa có đáp án - bạn vẫn có thể vào Editor để tick đáp án thủ công rồi xuất bản.")
        else:
            issues.append(PrecheckIssue(
                severity="warning",
                code="PARTIAL_ANSWERS_MISSING",
                message=f"Có {len(unanswered_q_ids)}/{total_q} câu chưa nhận diện được đáp án.",
                suggestion="Kiểm tra các câu được đánh dấu cam trong Editor.",
                question_ids=unanswered_q_ids[:30],
            ))

    legacy_imgs = [m for m in media if m.is_vector_legacy]
    if legacy_imgs:
        issues.append(PrecheckIssue(
            severity="warning",
            code="LEGACY_WMF_EMF_MEDIA",
            message=f"Phát hiện {len(legacy_imgs)} ảnh công thức/hình cũ (.wmf/.emf) mà trình duyệt không hiển thị trực tiếp được.",
            suggestion="Cài LibreOffice để tự convert sang PNG, hoặc bấm 'Nhờ AI chuyển sang LaTeX' cho từng công thức cần thiết.",
        ))
        guidance.append("Đề có công thức/hình .wmf/.emf (MathType/ChemDraw) - hãy kiểm tra hiển thị trong Editor.")

    if ole_summary:
        desc = ", ".join(f"{k}: {v}" for k, v in ole_summary.items())
        issues.append(PrecheckIssue(
            severity="info",
            code="OLE_OBJECTS_DETECTED",
            message=f"Phát hiện đối tượng nhúng ({desc}).",
            suggestion="Hệ thống giữ nguyên ảnh preview; bạn có thể chuyển sang LaTeX khi cần.",
        ))

    if low_conf_q_ids:
        issues.append(PrecheckIssue(
            severity="warning",
            code="LOW_CONFIDENCE_QUESTIONS",
            message=f"Có {len(low_conf_q_ids)} câu cấu trúc bất thường cần kiểm tra lại.",
            suggestion="Xem nhanh trong Editor hoặc bấm 'Nhờ AI sửa riêng các câu lỗi' để tiết kiệm quota.",
            question_ids=low_conf_q_ids[:30],
        ))

    if total_q == 0:
        joined_upper = " ".join(b.text for b in blocks if b.kind == "paragraph" and b.text).upper()
        omr_keywords = ("PHIẾU TRẢ LỜI", "PHIẾU TÔ", "SỐ BÁO DANH", "MÃ ĐỀ THI")
        if any(kw in joined_upper for kw in omr_keywords) or "phiếu" in filename.lower() or "phieu" in filename.lower():
            issues.append(PrecheckIssue(
                severity="warning",
                code="OMR_BUBBLE_SHEET_DETECTED",
                message="File này là phiếu tô trắc nghiệm (OMR), không chứa nội dung câu hỏi.",
                suggestion="Hãy tải lên file đề thi (.docx/.pdf) hoặc bảng đáp án Excel (.xlsx).",
            ))
            guidance.append("File này giống phiếu tô đáp án OMR - hãy dùng file đề thi hoặc bảng đáp án Excel.")
        else:
            issues.append(PrecheckIssue(
                severity="warning",
                code="NO_QUESTIONS_DETECTED",
                message="Không tìm thấy câu hỏi nào trong file.",
                suggestion="Kiểm tra định dạng Câu 1:, Câu 2: hoặc thử file gốc khác.",
            ))
            guidance.append("Không tìm thấy câu hỏi theo chuẩn Câu 1:, Câu 2: - hãy kiểm tra nội dung file.")

    overall_conf = round(sum(confs) / len(confs), 2) if confs else 0.0

    return ParseResult(
        filename=filename,
        file_hash=file_hash,
        file_type="docx" if file_type == "docx" else "pdf",
        detected_answer_mode=detected_mode,
        has_het_marker=has_het,
        has_answer_section=has_answer_section,
        skipped_preamble_blocks=skipped_preamble,
        total_tables=sum(table_stats.values()),
        table_stats=dict(table_stats),
        media=media,
        ole_summary=ole_summary,
        exams=exam_sections,
        precheck_issues=issues,
        guidance=guidance,
        total_questions=total_q,
        total_answered=total_ans,
        overall_confidence=overall_conf,
    )
