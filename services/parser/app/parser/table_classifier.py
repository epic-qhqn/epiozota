"""Classifies OOXML tables into semantic exam table roles."""
from __future__ import annotations

import re

from ..schemas import TableIR

_OPT_CELL_RE = re.compile(r"^\*?\s*([A-Ha-h])[\.\)]\s*(.*)$", re.DOTALL)
_QUESTION_START_RE = re.compile(r"^(Câu|Bài|Question)\s*\d+", re.IGNORECASE)
_TF_HEADER_RE = re.compile(r"(phát\s*biểu|mệnh\s*đề|nội\s*dung|ý\s*kiến)", re.IGNORECASE)
_TF_DS_RE = re.compile(r"^(đúng|sai|đ|s|true|false)$", re.IGNORECASE)
_TF_SUBITEM_RE = re.compile(r"^[a-h]\)\s*", re.IGNORECASE)
_ANS_HEADER_RE = re.compile(r"^(?:câu\s*(?:hỏi|\d*)|stt|question)\s*$", re.IGNORECASE)
_MATRIX_HEADER_RE = re.compile(r"(cấp\s*độ\s*tư\s*duy|yêu\s*cầu\s*cần\s*đạt|mức\s*độ\s*nhận\s*thức|nội\s*dung\s*/\s*đơn\s*vị)", re.IGNORECASE)


def classify_table(table: TableIR, after_het: bool = False) -> str:
    """Return one of:
    OPTION_TABLE | TF_TABLE | STEM_LAYOUT_TABLE | ANSWER_TABLE | IGNORED_MATRIX | DATA_TABLE
    """
    rows = table.rows
    if not rows:
        return "IGNORED_MATRIX"

    non_empty_cells = [c for r in rows for c in r if c.text.strip() or c.has_image]
    if not non_empty_cells:
        return "IGNORED_MATRIX"

    # 1. Check banner / exam-code header FIRST so a multi-exam file's next exam banner
    #    after HẾT is never mistaken for an ANSWER_TABLE.
    first_row_txt = [c.text.strip() for c in rows[0]]
    first_col_txt = [r[0].text.strip() for r in rows if r]
    if len(rows) == 1 and table.num_cols == 1:
        t = rows[0][0].text.strip()
        if any(k in t.upper() for k in ("SỞ GIÁO DỤC", "TRƯỜNG THPT", "ĐỀ MINH HỌA", "KIỂM TRA CUỐI", "NĂM HỌC")):
            return "IGNORED_MATRIX"

    if len(rows) == 1 and table.num_cols == 2:
        t0, t1 = rows[0][0].text.strip(), rows[0][1].text.strip()
        joined = (t0 + " " + t1).upper()
        if not _QUESTION_START_RE.match(t0) and not _QUESTION_START_RE.match(t1):
            if any(k in joined for k in ("ĐỀ KIỂM TRA", "SỞ GIÁO DỤC", "MÃ ĐỀ", "THỜI GIAN LÀM BÀI", "TRƯỜNG THPT")):
                return "IGNORED_MATRIX"

    # 2. Side-by-side stem + image layout table (e.g. Physics 1x2: Câu 1. ... | [IMG] Hình 1)
    if len(rows) == 1 and table.num_cols == 2:
        c0, c1 = rows[0][0], rows[0][1]
        if (_QUESTION_START_RE.match(c0.text.strip()) and c1.has_image) or (
            _QUESTION_START_RE.match(c1.text.strip()) and c0.has_image
        ):
            return "STEM_LAYOUT_TABLE"

    # 3. Answer table after HẾT (or explicit 2-row Câu / Chọn layout)
    if after_het:
        if (
            (len(rows) >= 2 and any(_ANS_HEADER_RE.match(t) for t in first_col_txt[:2]))
            or (len(first_row_txt) >= 2 and any(_ANS_HEADER_RE.match(t) for t in first_row_txt[:2]))
            or (any(t.lower() in ("đáp án", "chọn", "đ/a", "da") for t in first_col_txt + first_row_txt))
        ):
            return "ANSWER_TABLE"

    # Also detect horizontal MCQ answer key even if HẾT was omitted
    if len(rows) == 2 and table.num_cols >= 4:
        c00 = rows[0][0].text.strip().lower()
        c10 = rows[1][0].text.strip().lower()
        if c00 in ("câu", "stt") and c10 in ("đáp án", "chọn", "đ/a", "da"):
            return "ANSWER_TABLE"

    # 3. Review matrix / blueprint table (e.g., Chemistry 28x5 table)
    header_joined = " | ".join(first_row_txt)
    if _MATRIX_HEADER_RE.search(header_joined) and len(rows) >= 5:
        return "IGNORED_MATRIX"

    # 5. True/False statement grid (e.g. Physics 5x3: Phát biểu | Đúng | Sai)
    if table.num_cols >= 3 and len(rows) >= 2:
        if any(_TF_DS_RE.match(t) for t in first_row_txt[1:]) or (
            _TF_HEADER_RE.search(first_row_txt[0]) and len(first_row_txt) >= 3
        ):
            sub_hits = sum(1 for r in rows[1:] if r and _TF_SUBITEM_RE.match(r[0].text.strip()))
            if sub_hits >= 2 or any(_TF_DS_RE.match(t) for t in first_row_txt[1:]):
                return "TF_TABLE"

    # 6. Option table (1x4, 2x2, 4x1, 1x2, etc.) with >=2 cells starting with A./B./C./D.
    opt_hits = 0
    for c in non_empty_cells:
        t = c.text.strip()
        m = _OPT_CELL_RE.match(t)
        if m and m.group(1).isupper():
            opt_hits += 1
    if opt_hits >= 2 and table.num_rows <= 4 and table.num_cols <= 4:
        return "OPTION_TABLE"

    # 7. Side-by-side stem + image layout table (e.g. Physics 1x2: Câu 1. ... | [IMG] Hình 1)
    if len(rows) == 1 and table.num_cols == 2:
        c0, c1 = rows[0][0], rows[0][1]
        if (_QUESTION_START_RE.match(c0.text.strip()) and c1.has_image) or (
            _QUESTION_START_RE.match(c1.text.strip()) and c0.has_image
        ):
            return "STEM_LAYOUT_TABLE"

    # 8. Short answer box table (e.g. Physics end-of-part answer box: Câu | 1 | 2 | ... / Đáp số | empty...)
    if len(rows) == 2 and all(
        re.match(r"^(câu\s*\d*|\d+|stt)$", c.text.strip(), re.I) or not c.text.strip() for c in rows[0]
    ):
        filled_bottom = sum(1 for c in rows[1][1:] if c.text.strip()) if len(rows[1]) > 1 else 0
        if filled_bottom == 0:
            return "IGNORED_MATRIX"

    return "DATA_TABLE"
