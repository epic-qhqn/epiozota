"""Layout-aware PyMuPDF (.pdf) extractor into Canonical IR with scan detection.

Supports:
- Word/MathType SymbolMT / MT Extra PUA glyph normalization
- Vector drawing analysis for underlines, highlight rectangles, and fraction bars
- Table extraction via PyMuPDF find_tables() with bbox deduplication
- 2-column page layout detection and page-number header/footer filtering
- Horizontal MCQ option row reconstruction (including fraction math expressions)
- Visual line clustering with superscript/subscript preservation
- SHA-256 deduplicated image extraction
"""
from __future__ import annotations

import hashlib
import os
import re
import unicodedata
from dataclasses import dataclass
from typing import Optional

import pymupdf as fitz  # PyMuPDF

from ..schemas import BlockIR, ContentSegment, MediaAsset, TableCellIR, TableIR

# Common Word/MathType SymbolMT / Symbol / MT Extra Private Use Area mappings
_SYMBOL_PUA_MAP: dict[int, str] = {
    0xF020: " ",
    0xF028: "(",
    0xF029: ")",
    0xF02B: "+",
    0xF02D: "-",
    0xF03C: "<",
    0xF03D: "=",
    0xF03E: ">",
    0xF044: "\u0394",  # Delta
    0xF057: "\u03A9",  # Omega
    0xF05B: "[",
    0xF05D: "]",
    0xF061: "\u03B1",  # alpha
    0xF062: "\u03B2",  # beta
    0xF064: "\u03B4",  # delta
    0xF06C: "\u03BB",  # lambda
    0xF06D: "\u03BC",  # mu
    0xF070: "\u03C0",  # pi
    0xF077: "\u03C9",  # omega
    0xF07B: "{",
    0xF07C: "|",
    0xF07D: "}",
    0xF0A3: "\u2264",  # <=
    0xF0A5: "\u221E",  # infinity
    0xF0AC: "\u2190",  # <-
    0xF0AE: "\u2192",  # ->
    0xF0B0: "\u00B0",  # degree
    0xF0B1: "\u00B1",  # +-
    0xF0B3: "\u2265",  # >=
    0xF0B4: "\u00D7",  # multiply
    0xF0B8: "\u00F7",  # divide
    0xF0B9: "\u2260",  # !=
    0xF0C6: "\u2205",  # empty set
    0xF0C7: "\u2229",  # intersection
    0xF0C8: "\u222A",  # union
    0xF0CC: "\u2282",  # subset
    0xF0CD: "\u2286",  # subseteq
    0xF0CE: "\u2208",  # element of
    0xF0CF: "\u2209",  # not element of
    0xF0D6: "\u221A",  # sqrt
    0xF0DB: "\u21D4",  # <=>
    0xF0DE: "\u21D2",  # =>
    0xF0E5: "\u2211",  # sum
    0xF0E6: "(",
    0xF0E7: "(",
    0xF0E8: "(",
    0xF0EC: "{",
    0xF0ED: "{",
    0xF0EE: "{",
    0xF0F2: "\u222B",  # integral
    0xF0F6: ")",
    0xF0F7: ")",
    0xF0F8: ")",
    0xF0FC: "}",
    0xF0FD: "}",
    0xF0FE: "}",
}

_PAGE_NUM_RE = re.compile(r"^(?:\d{1,3}|(?:Trang|Page)\s*\d+(?:\s*/\s*\d+)?)$", re.IGNORECASE)
_OPT_ANCHOR_RE = re.compile(r"^(\*?)\s*([A-D])([\.\)])\s*(.*)$")
_OPT_BARE_LETTER_RE = re.compile(r"^(\*?)\s*([A-D])$")
_Q_START_PREFIX_RE = re.compile(r"^(?:Câu|Bài|Question)\s*\d+", re.IGNORECASE)
_PROSE_LEAD_RE = re.compile(
    r"^(?:Câu|Bài|Question|PHẦN|PART|Mark\s+the\s+letter|Read\s+the\s+following)\b",
    re.IGNORECASE,
)


def _normalize_pdf_text(text: str) -> str:
    if not text:
        return ""
    out_chars: list[str] = []
    for ch in text:
        code = ord(ch)
        if code in _SYMBOL_PUA_MAP:
            out_chars.append(_SYMBOL_PUA_MAP[code])
        elif 0xF000 <= code <= 0xF0FF:
            # Drop unmapped SymbolMT/MT Extra PUA glyphs cleanly
            continue
        elif code == 0x2212:  # Unicode minus
            out_chars.append("-")
        elif code == 0x00A0:  # NBSP
            out_chars.append(" ")
        else:
            out_chars.append(ch)
    return unicodedata.normalize("NFC", "".join(out_chars))


def _rgb_to_highlight_name(fill: tuple[float, ...]) -> Optional[str]:
    if not fill or len(fill) < 3:
        return None
    r, g, b = float(fill[0]), float(fill[1]), float(fill[2])
    if r > 0.95 and g > 0.95 and b > 0.95:
        return None
    if r < 0.1 and g < 0.1 and b < 0.1:
        return None
    if max(r, g, b) - min(r, g, b) < 0.08:
        return None
    if r > 0.8 and g > 0.75 and b < 0.55:
        return "yellow"
    if r < 0.45 and g > 0.7 and b > 0.7:
        return "cyan"
    if r < 0.55 and g > 0.7 and b < 0.55:
        return "green"
    if r > 0.8 and g < 0.65 and b > 0.6:
        return "pink"
    if r > 0.85 and 0.4 <= g <= 0.8 and b < 0.45:
        return "orange"
    return f"#{int(r * 255):02X}{int(g * 255):02X}{int(b * 255):02X}"


def _rect_intersects(a: tuple[float, float, float, float], b: tuple[float, float, float, float], pad: float = 0.0) -> bool:
    return not (a[2] < b[0] - pad or a[0] > b[2] + pad or a[3] < b[1] - pad or a[1] > b[3] + pad)


def _point_in_rect(x: float, y: float, r: tuple[float, float, float, float], pad: float = 1.0) -> bool:
    return (r[0] - pad) <= x <= (r[2] + pad) and (r[1] - pad) <= y <= (r[3] + pad)


@dataclass
class _PdfSpan:
    idx: int
    x0: float
    y0: float
    x1: float
    y1: float
    text: str
    bold: bool = False
    italic: bool = False
    underline: bool = False
    highlight: Optional[str] = None
    color: Optional[str] = None
    size: float = 12.0
    font: str = ""
    superscript: bool = False
    subscript: bool = False

    @property
    def y_mid(self) -> float:
        return (self.y0 + self.y1) / 2.0

    @property
    def x_mid(self) -> float:
        return (self.x0 + self.x1) / 2.0

    @property
    def width(self) -> float:
        return max(0.0, self.x1 - self.x0)

    @property
    def height(self) -> float:
        return max(0.0, self.y1 - self.y0)


@dataclass
class _DrawingPrimitives:
    underlines: list[tuple[float, float, float, float]]
    highlights: list[tuple[tuple[float, float, float, float], str]]
    frac_bars: list[tuple[float, float, float, float]]


def _extract_drawings(
    page: fitz.Page,
    table_bboxes: list[tuple[float, float, float, float]],
) -> _DrawingPrimitives:
    underlines: list[tuple[float, float, float, float]] = []
    highlights: list[tuple[tuple[float, float, float, float], str]] = []
    frac_bars: list[tuple[float, float, float, float]] = []
    page_w = float(page.rect.width)

    try:
        drawings = page.get_drawings()
    except Exception:
        return _DrawingPrimitives(underlines, highlights, frac_bars)

    for dr in drawings:
        rect = dr.get("rect")
        if rect is None:
            continue
        r = (float(rect.x0), float(rect.y0), float(rect.x1), float(rect.y1))
        w = r[2] - r[0]
        h = r[3] - r[1]
        if w <= 0.5 and h <= 0.5:
            continue

        # Ignore lines that lie strictly inside a detected table
        in_table = any(_rect_intersects(r, tb, pad=2.0) for tb in table_bboxes)
        fill = dr.get("fill")
        has_stroke = dr.get("color") is not None

        if fill is not None and w >= 6.0 and h >= 6.0 and not in_table:
            hl_name = _rgb_to_highlight_name(fill)
            if hl_name:
                highlights.append((r, hl_name))
            continue

        if h <= 2.8 and 4.0 <= w <= page_w * 0.65 and not in_table:
            if has_stroke or fill is not None:
                underlines.append(r)
                if h <= 2.2 and 6.0 <= w <= 160.0:
                    frac_bars.append(r)

    return _DrawingPrimitives(underlines, highlights, frac_bars)


def _extract_tables(page: fitz.Page, next_block_id) -> list[tuple[float, BlockIR, tuple[float, float, float, float]]]:
    out: list[tuple[float, BlockIR, tuple[float, float, float, float]]] = []
    try:
        tabs = page.find_tables()
    except Exception:
        return out

    table_list = getattr(tabs, "tables", None) or []
    for tbl in table_list:
        try:
            raw_rows = tbl.extract()
        except Exception:
            continue
        if not raw_rows or len(raw_rows) < 2:
            continue
        max_cols = max((len(r) for r in raw_rows if r), default=0)
        if max_cols < 2:
            continue

        rows_ir: list[list[TableCellIR]] = []
        non_empty = 0
        for r in raw_rows:
            row_cells: list[TableCellIR] = []
            for cell_txt in r:
                cleaned = _normalize_pdf_text(cell_txt or "").replace("\n", " ").strip()
                if cleaned:
                    non_empty += 1
                segs = [ContentSegment(kind="text", text=cleaned)] if cleaned else []
                row_cells.append(TableCellIR(text=cleaned, segments=segs))
            rows_ir.append(row_cells)

        if non_empty < 2:
            continue

        bbox = tuple(float(v) for v in tbl.bbox)
        bid = next_block_id()
        table_ir = TableIR(
            block_id=bid,
            rows=rows_ir,
            num_rows=len(rows_ir),
            num_cols=max_cols,
        )
        out.append((
            bbox[1],
            BlockIR(block_id=bid, kind="table", text="", table=table_ir, page=page.number + 1),
            bbox,
        ))
    return out


def _annotate_spans_with_drawings(spans: list[_PdfSpan], primitives: _DrawingPrimitives) -> None:
    if not spans:
        return

    # Identify fraction bars that have spans both directly above and directly below
    real_frac_bars: list[tuple[float, float, float, float]] = []
    for fb in primitives.frac_bars:
        fb_x0, fb_y0, fb_x1, fb_y1 = fb
        fb_ym = (fb_y0 + fb_y1) / 2.0
        has_above = False
        has_below = False
        for s in spans:
            if not s.text.strip():
                continue
            ov_x = min(s.x1, fb_x1) - max(s.x0, fb_x0)
            if ov_x <= 0.5:
                continue
            if 0.0 <= (fb_ym - s.y_mid) <= 11.5 and not _OPT_ANCHOR_RE.match(s.text.strip()):
                has_above = True
            elif 0.0 <= (s.y_mid - fb_ym) <= 11.5 and not _OPT_ANCHOR_RE.match(s.text.strip()):
                has_below = True
            if has_above and has_below:
                real_frac_bars.append(fb)
                break

    for sp in spans:
        if not sp.text.strip():
            continue
        # Highlight detection (center of span inside highlight rect)
        for hr, hl_name in primitives.highlights:
            if _point_in_rect(sp.x_mid, sp.y_mid, hr, pad=1.0):
                sp.highlight = hl_name
                break

        # Underline detection (thin horizontal line near span baseline, excluding fraction bars)
        sw = sp.width
        if sw <= 0.5:
            continue
        for ul in primitives.underlines:
            if ul in real_frac_bars:
                continue
            ul_x0, ul_y0, ul_x1, _ul_y1 = ul
            if not (sp.y1 - 3.0 <= ul_y0 <= sp.y1 + 4.5):
                continue
            ov_x = min(sp.x1, ul_x1) - max(sp.x0, ul_x0)
            uw = max(0.0, ul_x1 - ul_x0)
            if ov_x >= 0.45 * min(sw, uw):
                sp.underline = True
                break


def _assemble_line_segments(line_spans: list[_PdfSpan]) -> tuple[str, list[ContentSegment]]:
    if not line_spans:
        return "", []
    ordered = sorted(line_spans, key=lambda s: (s.x0, s.y0))
    segs: list[ContentSegment] = []
    prev_x1: Optional[float] = None
    prev_text = ""

    for sp in ordered:
        txt = sp.text
        if not txt:
            continue
        if prev_x1 is not None:
            gap = sp.x0 - prev_x1
            need_space = (
                gap > 1.8
                and prev_text
                and not prev_text[-1].isspace()
                and not txt[0].isspace()
                and txt[0] not in ",.;:)!?]"
                and prev_text[-1] not in "([-"
            )
            if need_space:
                segs.append(ContentSegment(kind="text", text=" "))
                prev_text += " "

        segs.append(
            ContentSegment(
                kind="text",
                text=txt,
                bold=sp.bold,
                italic=sp.italic,
                underline=sp.underline,
                highlight=sp.highlight,
                color=sp.color,
                superscript=sp.superscript,
                subscript=sp.subscript,
            )
        )
        prev_x1 = max(prev_x1, sp.x1) if prev_x1 is not None else sp.x1
        prev_text = txt

    full = "".join(s.text for s in segs).strip()
    return full, segs


def _join_math_spans(spans: list[_PdfSpan]) -> str:
    if not spans:
        return ""
    ordered = sorted(spans, key=lambda s: (s.x0, s.y0))
    sizes = [s.size for s in ordered if s.text.strip() and s.size > 0]
    base_size = sorted(sizes)[len(sizes) // 2] if sizes else 12.0
    base_ym = sorted(s.y_mid for s in ordered if s.text.strip())[len(sizes) // 2] if sizes else ordered[0].y_mid

    parts: list[str] = []
    prev_x1: Optional[float] = None
    for s in ordered:
        t = s.text.strip()
        if not t:
            continue
        is_sup = s.size <= 0.78 * base_size and s.y_mid < base_ym - 2.5
        if is_sup and parts:
            parts.append(f"^{t}")
            prev_x1 = max(prev_x1, s.x1) if prev_x1 is not None else s.x1
            continue
        if prev_x1 is not None and (s.x0 - prev_x1) > 2.2:
            if parts and not parts[-1].endswith(("(", "[", "+", "-", "=", "/", "^")) and not t.startswith((")", "]", ".", ",")):
                parts.append(" ")
        parts.append(t)
        prev_x1 = max(prev_x1, s.x1) if prev_x1 is not None else s.x1
    return "".join(parts).strip()


def _format_option_column_spans(
    col_spans: list[_PdfSpan],
    anchor: _PdfSpan,
    label_key: str,
    label_star: str,
    body_prefix: str,
    baseline_mid: float,
    col_frac_bars: list[tuple[float, float, float, float]],
) -> tuple[str, list[ContentSegment]]:
    """Build clean single-option text and segments from spans inside one MCQ option column."""
    # Remove the anchor span itself from body assembly
    body_spans = [s for s in col_spans if s.idx != anchor.idx and s.text.strip()]
    if body_prefix:
        # Include any prefix text that came on the same anchor span after "A."
        pass

    # Detect fraction bar inside this column
    best_bar = None
    for fb in col_frac_bars:
        fb_x0, fb_y0, fb_x1, fb_y1 = fb
        fb_ym = (fb_y0 + fb_y1) / 2.0
        above = [s for s in body_spans if s.y_mid < fb_ym - 1.5 and min(s.x1, fb_x1 + 3) > max(s.x0, fb_x0 - 3)]
        below = [s for s in body_spans if s.y_mid > fb_ym + 1.5 and min(s.x1, fb_x1 + 3) > max(s.x0, fb_x0 - 3)]
        if above and below:
            best_bar = (fb, above, below)
            break

    label_str = f"{label_star}{label_key}."
    has_underline = anchor.underline
    has_hl = anchor.highlight
    has_color = anchor.color
    is_bold = anchor.bold

    if best_bar is not None:
        fb, above, below = best_bar
        fb_x0, _fb_y0, fb_x1, _fb_y1 = fb
        above_ids = {s.idx for s in above}
        below_ids = {s.idx for s in below}
        left_spans = [s for s in body_spans if s.idx not in above_ids and s.idx not in below_ids and s.x1 <= fb_x0 + 3]
        right_spans = [s for s in body_spans if s.idx not in above_ids and s.idx not in below_ids and s.x0 >= fb_x1 - 3]
        num_txt = _join_math_spans(above)
        den_txt = _join_math_spans(below)
        left_txt = _join_math_spans(left_spans)
        right_txt = _join_math_spans(right_spans)
        pieces = []
        if body_prefix:
            pieces.append(body_prefix)
        if left_txt:
            pieces.append(left_txt)
        if num_txt or den_txt:
            pieces.append(f"({num_txt})/({den_txt})")
        if right_txt:
            pieces.append(right_txt)
        body_text = " ".join(p for p in pieces if p).strip()
        full_text = f"{label_str} {body_text}".strip()
        any_ul = has_underline or any(s.underline for s in body_spans)
        any_hl = has_hl or next((s.highlight for s in body_spans if s.highlight), None)
        any_col = has_color or next((s.color for s in body_spans if s.color), None)
        segs = [
            ContentSegment(
                kind="text",
                text=label_str + (" " if body_text else ""),
                bold=is_bold,
                underline=has_underline,
                highlight=has_hl,
                color=has_color,
            )
        ]
        if body_text:
            segs.append(
                ContentSegment(
                    kind="text",
                    text=body_text,
                    underline=any_ul and not has_underline,
                    highlight=any_hl if not has_hl else has_hl,
                    color=any_col,
                )
            )
        return full_text, segs

    # Non-fraction option: cluster by baseline, keeping superscripts inline
    non_empty = sorted(body_spans, key=lambda s: (s.x0, s.y0))
    sizes = [s.size for s in non_empty if s.size > 0]
    base_size = sorted(sizes)[len(sizes) // 2] if sizes else 12.0

    # Check if spans cleanly split into above/below without a detected bar (e.g. thin vector line missed)
    above_no_bar = [s for s in non_empty if s.y_mid < baseline_mid - 5.5 and s.size > 0.78 * base_size]
    below_no_bar = [s for s in non_empty if s.y_mid > baseline_mid + 5.5 and s.size > 0.78 * base_size]
    if above_no_bar and below_no_bar:
        above_ids = {s.idx for s in above_no_bar}
        below_ids = {s.idx for s in below_no_bar}
        left_s = [s for s in non_empty if s.idx not in above_ids and s.idx not in below_ids and s.x_mid < min(x.x0 for x in above_no_bar)]
        right_s = [s for s in non_empty if s.idx not in above_ids and s.idx not in below_ids and s.x_mid > max(x.x1 for x in above_no_bar)]
        num_txt = _join_math_spans(above_no_bar)
        den_txt = _join_math_spans(below_no_bar)
        pieces = []
        if body_prefix:
            pieces.append(body_prefix)
        if left_s:
            pieces.append(_join_math_spans(left_s))
        pieces.append(f"({num_txt})/({den_txt})")
        if right_s:
            pieces.append(_join_math_spans(right_s))
        body_text = " ".join(p for p in pieces if p).strip()
        full_text = f"{label_str} {body_text}".strip()
        return full_text, [
            ContentSegment(kind="text", text=label_str + " ", bold=is_bold, underline=has_underline, highlight=has_hl, color=has_color),
            ContentSegment(kind="text", text=body_text, underline=any(s.underline for s in body_spans), highlight=has_hl or next((s.highlight for s in body_spans if s.highlight), None), color=has_color or next((s.color for s in body_spans if s.color), None)),
        ]

    # Regular horizontal line assembly for this option
    prefix_segs: list[ContentSegment] = [
        ContentSegment(
            kind="text",
            text=label_str + (" " if (body_prefix or non_empty) else ""),
            bold=is_bold,
            underline=has_underline,
            highlight=has_hl,
            color=has_color,
        )
    ]
    if body_prefix:
        prefix_segs.append(
            ContentSegment(
                kind="text",
                text=body_prefix + (" " if non_empty else ""),
                bold=is_bold,
                underline=has_underline,
                highlight=has_hl,
                color=has_color,
            )
        )
    _bt, body_segs = _assemble_line_segments(non_empty)
    segs = prefix_segs + body_segs
    full_text = "".join(s.text for s in segs).strip()
    return full_text, segs


def _parse_option_anchor(sp: _PdfSpan, all_spans: list[_PdfSpan]) -> Optional[tuple[str, str, str]]:
    """Return (star, letter, remainder_after_delim) if span starts an MCQ option label."""
    t = sp.text.strip()
    if not t:
        return None
    m = _OPT_ANCHOR_RE.match(t)
    if m:
        return m.group(1), m.group(2), m.group(4).strip()
    mb = _OPT_BARE_LETTER_RE.match(t)
    if mb:
        # Only accept bare "D" if immediately followed by "." on the same baseline
        for other in all_spans:
            if other.idx == sp.idx:
                continue
            if abs(other.y_mid - sp.y_mid) <= 4.0 and 0 <= (other.x0 - sp.x1) <= 4.0:
                if other.text.strip().startswith((".", ")")):
                    return mb.group(1), mb.group(2), ""
    return None


def _reconstruct_region_blocks(
    spans: list[_PdfSpan],
    col_right: float,
    primitives: _DrawingPrimitives,
    page_num: int,
    next_block_id,
) -> list[tuple[float, BlockIR]]:
    """Reconstruct horizontal MCQ option rows + regular visual lines for a single region/column."""
    if not spans:
        return []

    non_ws_spans = [s for s in spans if s.text.strip()]
    if not non_ws_spans:
        return []

    # 1. Detect MCQ option anchor spans
    anchor_candidates: list[tuple[_PdfSpan, str, str, str]] = []
    for sp in non_ws_spans:
        # Require reasonable option label position (skip mid-sentence single letters in prose)
        parsed = _parse_option_anchor(sp, non_ws_spans)
        if parsed and (sp.bold or sp.x0 <= 520):
            # Guard: skip "A." when it's bold inside a question stem only if no sibling B/C/D exists
            anchor_candidates.append((sp, parsed[0], parsed[1], parsed[2]))

    # Group anchor candidates by baseline (|y_mid_i - y_mid_j| <= 8.0)
    anchor_candidates.sort(key=lambda t: (t[0].y_mid, t[0].x0))
    anchor_rows: list[list[tuple[_PdfSpan, str, str, str]]] = []
    for cand in anchor_candidates:
        placed = False
        for row in anchor_rows:
            if abs(cand[0].y_mid - row[0][0].y_mid) <= 8.0:
                row.append(cand)
                placed = True
                break
        if not placed:
            anchor_rows.append([cand])

    # Keep only valid horizontal MCQ option rows (>= 2 consecutive letters with x0 gap >= 45pt)
    # Require either A+B or C+D (or >= 3 consecutive letters) to avoid false matches on prose.
    # Also reject if the anchor span itself is part of a "Question N: A. ..." line (let rule_parser handle it).
    valid_opt_rows: list[list[tuple[_PdfSpan, str, str, str]]] = []
    for row in anchor_rows:
        row.sort(key=lambda t: t[0].x0)
        # Skip row if a Question/Câu/Bài start lies on the same baseline to the left of the first anchor
        row_ym0 = row[0][0].y_mid
        if any(
            abs(s.y_mid - row_ym0) <= 6.0 and s.x0 < row[0][0].x0 - 4.0 and _Q_START_PREFIX_RE.match(s.text.strip())
            for s in non_ws_spans
        ):
            continue
        dedup: list[tuple[_PdfSpan, str, str, str]] = []
        for item in row:
            if not dedup:
                dedup.append(item)
            elif ord(item[2]) == ord(dedup[-1][2]) + 1 and (item[0].x0 - dedup[-1][0].x0) >= 45.0:
                dedup.append(item)
        if len(dedup) >= 2 and (
            (dedup[0][2] == "A" and dedup[1][2] == "B")
            or (dedup[0][2] == "C" and dedup[1][2] == "D")
            or len(dedup) >= 3
        ):
            valid_opt_rows.append(dedup)

    # Identify prose / question-start y positions to clamp vertical math bands cleanly
    prose_y_bounds = []
    for sp in non_ws_spans:
        t = sp.text.strip()
        if _Q_START_PREFIX_RE.match(t) or _PROSE_LEAD_RE.match(t):
            prose_y_bounds.append((sp.y0, sp.y1))

    consumed_ids: set[int] = set()
    emitted: list[tuple[float, BlockIR]] = []

    # Sort valid option rows top-to-bottom
    valid_opt_rows.sort(key=lambda r: r[0][0].y_mid)
    for r_idx, row in enumerate(valid_opt_rows):
        row_y0 = min(t[0].y0 for t in row)
        row_y1 = max(t[0].y1 for t in row)
        row_ym = (row_y0 + row_y1) / 2.0

        # Only expand vertical band for fraction/math rows that actually have a fraction bar
        # or elevated/lowered small math spans near this option baseline.
        has_nearby_frac = any(
            row_y0 - 14.0 <= (fb[1] + fb[3]) / 2.0 <= row_y1 + 14.0
            for fb in primitives.frac_bars
        )
        has_nearby_math_script = any(
            s.idx not in {t[0].idx for t in row}
            and s.size <= 9.2
            and row_y0 - 12.0 <= s.y_mid <= row_y1 + 12.0
            and not _Q_START_PREFIX_RE.match(s.text.strip())
            for s in non_ws_spans
        )
        if has_nearby_frac or has_nearby_math_script:
            band_top = row_y0 - 18.0
            band_bot = row_y1 + 18.0
        else:
            band_top = row_y0 - 4.5
            band_bot = row_y1 + 4.5

        # Do not cross any Câu/Question/prose line above or below
        for py0, py1 in prose_y_bounds:
            if py1 <= row_y0 + 1.0:
                band_top = max(band_top, py1 + 0.5)
            elif py0 >= row_y1 - 1.0:
                band_bot = min(band_bot, py0 - 0.5)

        # Do not cross adjacent horizontal option rows
        if r_idx > 0:
            prev_row_ym = valid_opt_rows[r_idx - 1][0][0].y_mid
            band_top = max(band_top, (prev_row_ym + row_ym) / 2.0)
        if r_idx + 1 < len(valid_opt_rows):
            next_row_ym = valid_opt_rows[r_idx + 1][0][0].y_mid
            band_bot = min(band_bot, (row_ym + next_row_ym) / 2.0)

        # Collect spans inside this vertical band that haven't been consumed yet
        band_spans = [
            s for s in non_ws_spans
            if s.idx not in consumed_ids and band_top <= s.y_mid <= band_bot
        ]
        if not band_spans:
            continue

        # Also avoid swallowing plain prose lines far above/below the option row if they have > 45 chars
        # Check line clusters inside band_spans
        for oi, (anc_sp, star, letter, rem) in enumerate(row):
            x_left = anc_sp.x0 - 6.0 if oi > 0 else 0.0
            x_right = row[oi + 1][0].x0 - 6.0 if oi + 1 < len(row) else col_right + 10.0
            col_spans = [
                s for s in band_spans
                if x_left <= s.x_mid < x_right
            ]
            # Strip trailing bare "." span immediately right of bare "D" anchor
            if rem == "" and not anc_sp.text.strip().endswith((".", ")")):
                for s in list(col_spans):
                    if s.idx != anc_sp.idx and abs(s.y_mid - anc_sp.y_mid) <= 4.0 and 0 <= (s.x0 - anc_sp.x1) <= 4.0 and s.text.strip() in (".", ")"):
                        col_spans.remove(s)
                        consumed_ids.add(s.idx)
            col_frac_bars = [
                fb for fb in primitives.frac_bars
                if x_left <= (fb[0] + fb[2]) / 2.0 < x_right and band_top <= (fb[1] + fb[3]) / 2.0 <= band_bot
            ]
            full_txt, segs = _format_option_column_spans(
                col_spans, anc_sp, letter, star, rem, row_ym, col_frac_bars
            )
            for s in col_spans:
                consumed_ids.add(s.idx)
            consumed_ids.add(anc_sp.idx)
            if full_txt:
                bid = next_block_id()
                emitted.append((
                    row_ym + oi * 0.001,
                    BlockIR(
                        block_id=bid,
                        kind="paragraph",
                        text=full_txt,
                        segments=segs,
                        page=page_num,
                    ),
                ))

    # 2. Cluster remaining spans into visual lines
    remaining = [s for s in non_ws_spans if s.idx not in consumed_ids]
    remaining.sort(key=lambda s: (s.y_mid, s.x0))

    lines: list[tuple[float, list[_PdfSpan]]] = []
    for sp in remaining:
        best_idx = -1
        best_dist = 999.0
        for li, (lym, lspans) in enumerate(lines):
            dist = abs(sp.y_mid - lym)
            # Base tolerance 6.5 pt; allow slightly wider 9.0 pt for small superscript/subscript spans near an existing span
            tol = 6.5
            if sp.size <= 9.0 and dist <= 9.0:
                if any(min(sp.x1 + 5.0, ls.x1 + 5.0) > max(sp.x0 - 5.0, ls.x0 - 5.0) for ls in lspans):
                    tol = 9.0
            if dist <= tol and dist < best_dist:
                best_dist = dist
                best_idx = li
        if best_idx >= 0:
            lym, lspans = lines[best_idx]
            lspans.append(sp)
            # Update weighted line center using normal-sized spans
            normal_yms = [s.y_mid for s in lspans if s.size >= 9.5]
            new_ym = sum(normal_yms) / len(normal_yms) if normal_yms else sum(s.y_mid for s in lspans) / len(lspans)
            lines[best_idx] = (new_ym, lspans)
        else:
            lines.append((sp.y_mid, [sp]))

    lines.sort(key=lambda item: item[0])
    for lym, lspans in lines:
        full_txt, segs = _assemble_line_segments(lspans)
        if full_txt:
            bid = next_block_id()
            emitted.append((
                lym,
                BlockIR(
                    block_id=bid,
                    kind="paragraph",
                    text=full_txt,
                    segments=segs,
                    page=page_num,
                ),
            ))

    emitted.sort(key=lambda item: item[0])
    return emitted


def _split_into_columns(spans: list[_PdfSpan], page_width: float) -> tuple[bool, list[_PdfSpan], list[_PdfSpan], list[_PdfSpan], list[_PdfSpan]]:
    """Detect whether spans form a 2-column layout.
    Returns (is_two_col, top_spans, left_spans, right_spans, bottom_spans).
    """
    if not spans:
        return False, spans, [], [], []

    mid_x = page_width / 2.0
    # Group spans into horizontal lines, splitting across mid_x when there is a real column gutter gap (>= 24pt)
    by_y: list[list[_PdfSpan]] = []
    for s in sorted(spans, key=lambda x: (x.y_mid, x.x0)):
        if by_y and abs(s.y_mid - by_y[-1][0].y_mid) <= 5.0:
            by_y[-1].append(s)
        else:
            by_y.append([s])

    left_lines: list[tuple[float, list[_PdfSpan]]] = []
    right_lines: list[tuple[float, list[_PdfSpan]]] = []
    spanning_lines: list[tuple[float, list[_PdfSpan]]] = []

    for line in by_y:
        ordered = sorted(line, key=lambda x: x.x0)
        lym = ordered[0].y_mid
        # Check if line has a clear gutter crossing mid_x
        split_idx = -1
        for i in range(len(ordered) - 1):
            gap = ordered[i + 1].x0 - ordered[i].x1
            if gap >= 24.0 and ordered[i].x1 <= mid_x + 12.0 and ordered[i + 1].x0 >= mid_x - 12.0:
                split_idx = i
                break
        if split_idx >= 0:
            left_lines.append((lym, ordered[: split_idx + 1]))
            right_lines.append((lym, ordered[split_idx + 1 :]))
            continue
        lx0 = min(s.x0 for s in ordered)
        lx1 = max(s.x1 for s in ordered)
        if lx1 <= mid_x + 12.0:
            left_lines.append((lym, ordered))
        elif lx0 >= mid_x - 12.0:
            right_lines.append((lym, ordered))
        else:
            spanning_lines.append((lym, ordered))

    total = len(left_lines) + len(right_lines) + len(spanning_lines)
    if total == 0 or len(left_lines) < 6 or len(right_lines) < 6:
        return False, spans, [], [], []
    if len(spanning_lines) / total >= 0.20:
        return False, spans, [], [], []

    # Guard against 2-column / 4-column MCQ option rows (e.g. A./B. on left, C./D. on right)
    # and math equation pages falsely triggering 2-column splitting.
    def _side_text(side_lines: list[tuple[float, list[_PdfSpan]]]) -> list[str]:
        return [
            " ".join(s.text.strip() for s in sorted(lsp, key=lambda x: x.x0)).strip()
            for _, lsp in side_lines
        ]

    left_txts = _side_text(left_lines)
    right_txts = _side_text(right_lines)

    left_has_q = any(_Q_START_PREFIX_RE.match(t) for t in left_txts)
    right_has_q = any(_Q_START_PREFIX_RE.match(t) for t in right_txts)
    if not (left_has_q and right_has_q):
        # Without question headers on both sides, reject 2x2 / 1x4 MCQ option grids
        # (A./C. on left vs B./D. on right, or A./B. on left vs C./D. on right).
        if any(re.match(r"^[BCD][\.\)]", t) for t in right_txts) and not any(re.match(r"^A[\.\)]", t) for t in right_txts):
            return False, spans, [], [], []

    def _has_non_option_prose(txts: list[str]) -> bool:
        hits = 0
        for txt in txts:
            if _Q_START_PREFIX_RE.match(txt):
                hits += 1
            elif len(txt) >= 22 and not _OPT_ANCHOR_RE.match(txt):
                hits += 1
        return hits >= 2

    if not ((left_has_q and right_has_q) or (_has_non_option_prose(left_txts) and _has_non_option_prose(right_txts))):
        return False, spans, [], [], []

    # Partition into top header / left / right / bottom footer around spanning lines
    col_min_y = min(min(y for y, _ in left_lines), min(y for y, _ in right_lines))
    col_max_y = max(max(y for y, _ in left_lines), max(y for y, _ in right_lines))

    top_spans: list[_PdfSpan] = []
    bottom_spans: list[_PdfSpan] = []
    left_spans: list[_PdfSpan] = []
    right_spans: list[_PdfSpan] = []

    for y, lsp in spanning_lines:
        if y < col_min_y:
            top_spans.extend(lsp)
        elif y > col_max_y:
            bottom_spans.extend(lsp)
        else:
            # Assign spanning line sitting mid-page into left/right by individual span center
            for s in lsp:
                if s.x_mid < mid_x:
                    left_spans.append(s)
                else:
                    right_spans.append(s)

    for _, lsp in left_lines:
        left_spans.extend(lsp)
    for _, lsp in right_lines:
        right_spans.extend(lsp)

    return True, top_spans, left_spans, right_spans, bottom_spans


def extract_pdf_blocks(
    file_bytes: bytes,
    media_out_dir: Optional[str] = None,
    media_url_prefix: Optional[str] = None,
) -> tuple[list[BlockIR], list[MediaAsset], bool]:
    """Return (blocks, media_assets, is_probably_scanned)."""
    doc = fitz.open(stream=file_bytes, filetype="pdf")
    blocks: list[BlockIR] = []
    media: list[MediaAsset] = []
    media_by_hash: dict[str, MediaAsset] = {}
    b_idx = 0
    img_idx = 0
    span_idx = 0
    total_chars = 0

    def next_block_id() -> str:
        nonlocal b_idx
        b_idx += 1
        return f"b_{b_idx:04d}"

    for page_num in range(len(doc)):
        page = doc[page_num]
        page_w = float(page.rect.width)
        page_h = float(page.rect.height)

        # 1. Extract tables first and record their bboxes so spans inside are not duplicated
        table_entries = _extract_tables(page, next_block_id)
        table_bboxes = [tb for _, _, tb in table_entries]

        # 2. Extract vector drawings (underlines, highlights, fraction bars)
        primitives = _extract_drawings(page, table_bboxes)

        # 3. Extract text spans & images from page dict
        page_dict = page.get_text("dict")
        raw_blocks = page_dict.get("blocks", [])
        spans: list[_PdfSpan] = []
        image_entries: list[tuple[float, BlockIR]] = []

        for rb in raw_blocks:
            btype = rb.get("type", 0)
            if btype == 0:
                for line in rb.get("lines", []):
                    for sp in line.get("spans", []):
                        raw_txt = sp.get("text", "")
                        txt = _normalize_pdf_text(raw_txt)
                        if not txt:
                            continue
                        bbox = sp.get("bbox", (0, 0, 0, 0))
                        x0, y0, x1, y1 = float(bbox[0]), float(bbox[1]), float(bbox[2]), float(bbox[3])
                        stripped = txt.strip()
                        if not stripped:
                            continue
                        # Filter isolated header/footer page numbers
                        if (y0 < 45.0 or y1 > page_h - 45.0) and _PAGE_NUM_RE.match(stripped):
                            continue
                        # Skip spans inside detected table bboxes
                        xm, ym = (x0 + x1) / 2.0, (y0 + y1) / 2.0
                        if any(_point_in_rect(xm, ym, tb, pad=1.5) for tb in table_bboxes):
                            continue

                        total_chars += len(stripped)
                        flags = int(sp.get("flags", 0))
                        font_name = str(sp.get("font", ""))
                        bold = bool(flags & 16) or ("Bold" in font_name)
                        italic = bool(flags & 2) or ("Italic" in font_name)
                        is_super = bool(flags & 1)
                        color_int = int(sp.get("color", 0))
                        color_hex = f"{color_int:06X}" if color_int else None
                        if color_hex in ("000000", "FFFFFF"):
                            color_hex = None
                        span_idx += 1
                        spans.append(
                            _PdfSpan(
                                idx=span_idx,
                                x0=x0,
                                y0=y0,
                                x1=x1,
                                y1=y1,
                                text=txt,
                                bold=bold,
                                italic=italic,
                                color=color_hex,
                                size=float(sp.get("size", 12.0)),
                                font=font_name,
                                superscript=is_super,
                            )
                        )
            elif btype == 1:
                bbox = rb.get("bbox", (0, 0, 0, 0))
                iw = float(bbox[2]) - float(bbox[0])
                ih = float(bbox[3]) - float(bbox[1])
                if iw < 12.0 or ih < 12.0:
                    continue
                img_bytes = rb.get("image")
                if not img_bytes:
                    continue
                ext = "." + (rb.get("ext") or "png").lower()
                img_hash = hashlib.sha256(img_bytes).hexdigest()
                if img_hash in media_by_hash:
                    asset = media_by_hash[img_hash]
                else:
                    img_idx += 1
                    image_id = f"img_{img_idx:03d}"
                    filename = f"{image_id}{ext}"
                    if media_out_dir:
                        os.makedirs(media_out_dir, exist_ok=True)
                        with open(os.path.join(media_out_dir, filename), "wb") as f:
                            f.write(img_bytes)
                    mime = "image/jpeg" if ext in (".jpg", ".jpeg") else f"image/{ext.lstrip('.')}"
                    asset = MediaAsset(
                        image_id=image_id,
                        filename=filename,
                        ext=ext,
                        mime_type=mime,
                        rel_path=filename,
                        width=int(round(iw)),
                        height=int(round(ih)),
                    )
                    media_by_hash[img_hash] = asset
                    media.append(asset)
                url = f"{media_url_prefix.rstrip('/')}/{asset.filename}" if media_url_prefix else None
                bid = next_block_id()
                image_entries.append((
                    float(bbox[1]),
                    BlockIR(
                        block_id=bid,
                        kind="paragraph",
                        text="",
                        segments=[ContentSegment(kind="image", image_id=asset.image_id, image_url=url)],
                        page=page_num + 1,
                    ),
                ))

        # 4. Annotate spans with vector underlines & highlight rectangles
        _annotate_spans_with_drawings(spans, primitives)

        # 5. Reconstruct blocks respecting 2-column layout when present
        is_two_col, top_s, left_s, right_s, bot_s = _split_into_columns(spans, page_w)
        page_items: list[tuple[float, BlockIR]] = []
        if is_two_col:
            mid_x = page_w / 2.0
            top_blocks = _reconstruct_region_blocks(top_s, page_w, primitives, page_num + 1, next_block_id)
            left_blocks = _reconstruct_region_blocks(left_s, mid_x + 12.0, primitives, page_num + 1, next_block_id)
            right_blocks = _reconstruct_region_blocks(right_s, page_w, primitives, page_num + 1, next_block_id)
            bot_blocks = _reconstruct_region_blocks(bot_s, page_w, primitives, page_num + 1, next_block_id)

            # Interleave images/tables strictly in reading order (top -> left -> right -> bottom)
            top_max_y = max((y for y, _ in top_blocks), default=-1.0)
            bot_min_y = min((y for y, _ in bot_blocks), default=page_h + 1.0)

            for y, blk in sorted(top_blocks, key=lambda x: x[0]):
                blocks.append(blk)
            for y, blk, _tb in sorted(table_entries, key=lambda x: x[0]):
                if y <= top_max_y:
                    blocks.append(blk)
            for y, blk in sorted(image_entries, key=lambda x: x[0]):
                if y <= top_max_y:
                    blocks.append(blk)

            for _y, blk in sorted(left_blocks, key=lambda x: x[0]):
                blocks.append(blk)
            for _y, blk in sorted(right_blocks, key=lambda x: x[0]):
                blocks.append(blk)

            for y, blk, _tb in sorted(table_entries, key=lambda x: x[0]):
                if y > top_max_y and y < bot_min_y:
                    blocks.append(blk)
            for y, blk in sorted(image_entries, key=lambda x: x[0]):
                if y > top_max_y and y < bot_min_y:
                    blocks.append(blk)

            for y, blk in sorted(bot_blocks, key=lambda x: x[0]):
                blocks.append(blk)
            for y, blk, _tb in sorted(table_entries, key=lambda x: x[0]):
                if y >= bot_min_y:
                    blocks.append(blk)
            for y, blk in sorted(image_entries, key=lambda x: x[0]):
                if y >= bot_min_y:
                    blocks.append(blk)
        else:
            page_items.extend(_reconstruct_region_blocks(spans, page_w, primitives, page_num + 1, next_block_id))
            for y, blk, _tb in table_entries:
                page_items.append((y, blk))
            page_items.extend(image_entries)
            page_items.sort(key=lambda item: item[0])
            blocks.extend(blk for _, blk in page_items)

    avg_chars_per_page = total_chars / max(1, len(doc))
    is_scanned = avg_chars_per_page < 80
    return blocks, media, is_scanned
