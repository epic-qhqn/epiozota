"""Zero-dependency OOXML (.xlsx) answer-key importer for official Azota Excel templates.

Supports both:
- `de_mau_azota_excel_v2_7.xlsx` (4-digit exam codes: 0001, 0002, ...)
- `File mẫu bảng đáp án excel.xlsx` (3-digit exam codes: 001, 002, ...)
Cell value rules (per Azota template notes):
- Single letter A..H -> MCQ
- String of Đ/S/D/T/F (length 2..4, e.g. ĐSĐS / TTFF) -> True/False
- "Tự luận" / "TL" -> Essay
- Numeric / short text (e.g. -1.5, 1234, 10.5) -> Short Answer
"""
from __future__ import annotations

import hashlib
import io
import re
import unicodedata
import zipfile
import xml.etree.ElementTree as ET
from typing import Optional

from ..parser.dsl_serializer import serialize_exam_to_dsl
from ..schemas import (
    ContentSegment,
    ParsedExamSection,
    ParsedGroup,
    ParsedOption,
    ParsedQuestion,
    ParsedSubItem,
    ParseResult,
    PrecheckIssue,
)

_NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
_CELL_COL_RE = re.compile(r"^([A-Z]+)")
_TF_RE = re.compile(r"^[ĐSDTFđsdtf]{2,4}$")
_MCQ_RE = re.compile(r"^[A-Ha-h]$")


def _col_to_index(col_letters: str) -> int:
    idx = 0
    for ch in col_letters:
        idx = idx * 26 + (ord(ch) - ord("A") + 1)
    return idx - 1


def _read_xlsx_rows(data: bytes) -> list[list[str]]:
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        shared: list[str] = []
        if "xl/sharedStrings.xml" in z.namelist():
            ss_root = ET.fromstring(z.read("xl/sharedStrings.xml"))
            for si in ss_root.findall("m:si", _NS):
                shared.append("".join(t.text or "" for t in si.findall(".//m:t", _NS)))

        sheet_path = "xl/worksheets/sheet1.xml"
        if sheet_path not in z.namelist():
            candidates = sorted(n for n in z.namelist() if n.startswith("xl/worksheets/sheet") and n.endswith(".xml"))
            if not candidates:
                return []
            sheet_path = candidates[0]

        root = ET.fromstring(z.read(sheet_path))
        rows_out: list[list[str]] = []
        for row_el in root.findall(".//m:sheetData/m:row", _NS):
            cells: dict[int, str] = {}
            max_col = -1
            for c_el in row_el.findall("m:c", _NS):
                ref = c_el.attrib.get("r", "")
                m = _CELL_COL_RE.match(ref)
                col_idx = _col_to_index(m.group(1)) if m else (max_col + 1)
                if col_idx > max_col:
                    max_col = col_idx

                t = c_el.attrib.get("t", "")
                val = ""
                if t == "inlineStr":
                    is_el = c_el.find("m:is", _NS)
                    if is_el is not None:
                        val = "".join(x.text or "" for x in is_el.findall(".//m:t", _NS))
                else:
                    v_el = c_el.find("m:v", _NS)
                    if v_el is not None and v_el.text is not None:
                        if t == "s":
                            si_idx = int(v_el.text)
                            val = shared[si_idx] if 0 <= si_idx < len(shared) else v_el.text
                        else:
                            val = v_el.text
                cells[col_idx] = unicodedata.normalize("NFC", val.strip())

            if max_col >= 0:
                rows_out.append([cells.get(i, "") for i in range(max_col + 1)])
        return rows_out


def _cell_to_question(q_num: str, global_idx: int, raw_ans: str) -> Optional[ParsedQuestion]:
    ans = raw_ans.strip()
    if not ans:
        return None

    low = ans.lower()
    if "tự luận" in low or low == "tl":
        return ParsedQuestion(
            id=f"q_{global_idx}",
            global_index=global_idx,
            display_number=q_num,
            type="essay",
            stem_text=f"Câu {q_num} (Tự luận - nhập đề hoặc sửa trong Editor)",
            stem_segments=[ContentSegment(kind="text", text=f"Câu {q_num} (Tự luận - nhập đề hoặc sửa trong Editor)")],
            confidence=1.0,
        )

    if _MCQ_RE.match(ans):
        correct_key = ans.upper()
        opts = [
            ParsedOption(
                key=k,
                text="",
                segments=[],
                is_correct=(k == correct_key),
                marker_reason="answer_table" if k == correct_key else None,
            )
            for k in ("A", "B", "C", "D")
        ]
        return ParsedQuestion(
            id=f"q_{global_idx}",
            global_index=global_idx,
            display_number=q_num,
            type="mcq",
            stem_text=f"Câu {q_num}",
            stem_segments=[ContentSegment(kind="text", text=f"Câu {q_num}")],
            options=opts,
            confidence=1.0,
        )

    if _TF_RE.match(ans):
        sub_items = []
        for idx, ch in enumerate(ans.upper()):
            key = chr(ord("a") + idx)
            is_true = ch in ("Đ", "D", "T")
            sub_items.append(
                ParsedSubItem(
                    key=key,
                    text="",
                    segments=[],
                    answer=is_true,
                )
            )
        return ParsedQuestion(
            id=f"q_{global_idx}",
            global_index=global_idx,
            display_number=q_num,
            type="true_false",
            stem_text=f"Câu {q_num}",
            stem_segments=[ContentSegment(kind="text", text=f"Câu {q_num}")],
            sub_items=sub_items,
            confidence=1.0,
        )

    return ParsedQuestion(
        id=f"q_{global_idx}",
        global_index=global_idx,
        display_number=q_num,
        type="short_answer",
        stem_text=f"Câu {q_num}",
        stem_segments=[ContentSegment(kind="text", text=f"Câu {q_num}")],
        accepted_answers=[ans],
        confidence=1.0,
    )


def parse_xlsx_exam(data: bytes, filename: str) -> ParseResult:
    file_hash = hashlib.sha256(data).hexdigest()
    rows = _read_xlsx_rows(data)
    if len(rows) < 3:
        return ParseResult(
            filename=filename,
            file_hash=file_hash,
            file_type="xlsx",
            detected_answer_mode="none",
            exams=[],
            precheck_issues=[
                PrecheckIssue(
                    severity="error",
                    code="EMPTY_EXCEL",
                    message="File Excel không đủ dữ liệu (cần tối thiểu 3 dòng theo mẫu Azota).",
                )
            ],
            guidance=["Tải file mẫu bảng đáp án Excel để đúng định dạng cột Mã đề & hàng Câu hỏi."],
            overall_confidence=0.0,
        )

    # Locate the exam-code header row (row 1 or row 2 where col B+ has numeric codes)
    code_row_idx = -1
    for r_idx in range(min(5, len(rows))):
        r = rows[r_idx]
        code_hits = [
            c for c in r[1:15]
            if re.match(r"^\d{2,6}$", c.strip())
        ]
        if len(code_hits) >= 1:
            code_row_idx = r_idx
            break

    if code_row_idx == -1:
        return ParseResult(
            filename=filename,
            file_hash=file_hash,
            file_type="xlsx",
            detected_answer_mode="none",
            exams=[],
            precheck_issues=[
                PrecheckIssue(
                    severity="error",
                    code="NO_EXAM_CODES",
                    message="Không tìm thấy dòng Mã đề thi (ví dụ: 0001, 0002 hoặc 001, 002).",
                )
            ],
            guidance=["Kiểm tra dòng 2 cột B trở đi có chứa mã đề (3 hoặc 4 chữ số)."],
            overall_confidence=0.0,
        )

    code_row = rows[code_row_idx]
    exam_cols: list[tuple[int, str]] = []
    for col_idx in range(1, len(code_row)):
        val = code_row[col_idx].strip()
        if re.match(r"^\d{2,6}$", val):
            exam_cols.append((col_idx, val))
        elif val.startswith("*"):
            break

    base_title = re.sub(r"\.xlsx$", "", filename, flags=re.IGNORECASE).strip() or "Đề nhập từ Excel"
    exams: list[ParsedExamSection] = []
    total_q = 0
    total_ans = 0

    for col_idx, exam_code in exam_cols:
        qs: list[ParsedQuestion] = []
        for r in rows[code_row_idx + 1 :]:
            if not r:
                continue
            q_num_raw = r[0].strip() if len(r) > 0 else ""
            if not q_num_raw or not re.match(r"^\d+$", q_num_raw):
                continue
            ans_val = r[col_idx].strip() if col_idx < len(r) else ""
            if not ans_val:
                continue
            q = _cell_to_question(q_num_raw, len(qs) + 1, ans_val)
            if q is not None:
                qs.append(q)

        if not qs:
            continue

        sec = ParsedExamSection(
            id=f"ex_{exam_code}",
            title=base_title,
            exam_code=exam_code,
            groups=[
                ParsedGroup(
                    id="g_1",
                    title=f"Bảng đáp án Excel - Mã đề {exam_code}",
                    questions=qs,
                )
            ],
            question_count=len(qs),
            answered_count=len(qs),
        )
        sec.dsl_text, sec.tables_manifest = serialize_exam_to_dsl(sec)
        exams.append(sec)
        total_q += len(qs)
        total_ans += len(qs)

    issues: list[PrecheckIssue] = [
        PrecheckIssue(
            severity="info",
            code="EXCEL_IMPORTED",
            message=f"Đã nhập {len(exams)} mã đề từ file Excel ({total_q} dòng đáp án). Bạn có thể chọn 1 mã đề để chỉnh sửa hoặc giao bài ngay.",
        )
    ]

    return ParseResult(
        filename=filename,
        file_hash=file_hash,
        file_type="xlsx",
        detected_answer_mode="answer_table",
        has_het_marker=False,
        has_answer_section=True,
        skipped_preamble_blocks=code_row_idx + 1,
        total_tables=1,
        table_stats={"ANSWER_TABLE": 1},
        exams=exams,
        precheck_issues=issues,
        guidance=[
            "Hỗ trợ chuẩn Azota Excel (.xlsx): MCQ (A-H), Đúng/Sai (ĐSĐS / TTFF), Tự luận (Tự luận), Trả lời ngắn (số).",
            "Sau khi lưu đề, bạn có thể vào Editor để bổ sung nội dung câu hỏi hoặc dùng trực tiếp để chấm nhanh.",
        ],
        total_questions=total_q,
        total_answered=total_ans,
        overall_confidence=1.0 if exams else 0.0,
    )
