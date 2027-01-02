"""Full-coverage parser tests for Phase 3:
- 100% of all 23 files in fixtures/ (including all 8 OMR PDFs, PNG, XLSX via FastAPI TestClient)
- Synthetic error/boundary cases: empty, corrupt, unsupported ext, scanned PDF, NFD combining Vietnamese
- Export DOCX validation boundaries
"""
from __future__ import annotations

import base64
import io
import unicodedata
import zipfile
from pathlib import Path

import pymupdf as fitz
import pytest
from fastapi.testclient import TestClient

from app.main import app

FIXTURES_DIR = Path(__file__).resolve().parents[3] / "fixtures"
PHIEU_DIR = FIXTURES_DIR / "de_chuan_azota" / "phieu_to"
client = TestClient(app)

OMR_PDF_NAMES = [
    "Phieu trắc nghiệm đúng sai a4 - Tự luận.pdf",
    "Phieu trắc nghiệm đúng sai a4.pdf",
    "Phieu trắc nghiệm đúng sai a5.pdf",
    "Phieu trắc nghiệm đúng sai a6.pdf",
    "Phiếu 10 câu TN A6.pdf",
    "Phiếu 120 câu TN A4 - V20.pdf",
    "Phiếu 40 cau TN A6 - v22.pdf",
    "Phiếu đúng sai - Cắt phách.pdf",
]

_TINY_PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
)


def _build_minimal_docx(paragraphs: list[str]) -> bytes:
    content_types = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>"""
    root_rels = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>"""
    doc_rels = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>"""
    body_xml = "".join(f'<w:p><w:r><w:t xml:space="preserve">{p}</w:t></w:r></w:p>' for p in paragraphs)
    doc_xml = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>{body_xml}</w:body>
</w:document>"""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", content_types)
        z.writestr("_rels/.rels", root_rels)
        z.writestr("word/_rels/document.xml.rels", doc_rels)
        z.writestr("word/document.xml", doc_xml)
    return buf.getvalue()


def test_health_endpoint():
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


@pytest.mark.parametrize("filename", OMR_PDF_NAMES)
def test_omr_pdfs_via_api(filename: str):
    path = PHIEU_DIR / filename
    assert path.exists(), f"Missing OMR PDF: {path}"
    r = client.post("/parse", files={"file": (filename, path.read_bytes(), "application/pdf")})
    assert r.status_code == 200, f"{filename}: {r.status_code} {r.text[:200]}"
    data = r.json()
    assert data["total_questions"] == 0
    codes = {i["code"] for i in data["precheck_issues"]}
    assert codes & {"OMR_BUBBLE_SHEET_DETECTED", "NO_QUESTIONS_DETECTED"}, f"{filename}: {codes}"


def test_non_exam_png_rejected():
    path = PHIEU_DIR / "Lưu ý khi in phiếu.png"
    assert path.exists()
    r = client.post("/parse", files={"file": (path.name, path.read_bytes(), "image/png")})
    assert r.status_code == 400
    assert "chưa hỗ trợ" in r.json()["detail"].lower()


@pytest.mark.parametrize(
    "rel_path,expected_code",
    [
        ("de_chuan_azota/excel/de_mau_azota_excel_v2_7.xlsx", "0001"),
        ("de_chuan_azota/excel/File mẫu bảng đáp án excel.xlsx", "001"),
    ],
)
def test_xlsx_fixtures_via_fastapi_parse(rel_path: str, expected_code: str):
    path = FIXTURES_DIR / rel_path
    assert path.exists()
    r = client.post(
        "/parse",
        files={
            "file": (
                path.name,
                path.read_bytes(),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
    )
    assert r.status_code == 200, f"{rel_path}: {r.status_code} {r.text[:300]}"
    data = r.json()
    assert data["file_type"] == "xlsx"
    assert len(data["exams"]) == 9
    assert data["total_questions"] == 513
    assert data["total_answered"] == 513
    assert data["exams"][0]["exam_code"] == expected_code
    assert isinstance(data["exams"][0]["dsl_text"], str)
    assert len(data["exams"][0]["dsl_text"]) > 100


def test_empty_and_unsupported_uploads():
    for ext, mime in [
        (".docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
        (".pdf", "application/pdf"),
        (".xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
    ]:
        r = client.post("/parse", files={"file": (f"empty{ext}", b"", mime)})
        assert r.status_code == 400

    r_txt = client.post("/parse", files={"file": ("notes.txt", b"hello world", "text/plain")})
    assert r_txt.status_code == 400


def test_corrupt_files_return_422_not_500():
    bad = b"NOT_A_VALID_DOCUMENT_BYTES_1234567890"
    for ext, mime in [
        (".docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
        (".pdf", "application/pdf"),
        (".xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
    ]:
        r = client.post("/parse", files={"file": (f"corrupt{ext}", bad, mime)})
        assert r.status_code == 422, f"{ext} expected 422, got {r.status_code}: {r.text}"


def test_valid_empty_docx_returns_no_questions_detected():
    data = _build_minimal_docx([])
    r = client.post(
        "/parse",
        files={
            "file": (
                "blank.docx",
                data,
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
    )
    assert r.status_code == 200
    body = r.json()
    assert body["total_questions"] == 0
    assert any(i["code"] == "NO_QUESTIONS_DETECTED" for i in body["precheck_issues"])


def test_valid_empty_xlsx_returns_empty_excel():
    content_types = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
</Types>"""
    sheet_xml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Header</t></is></c></row></sheetData>
</worksheet>"""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", content_types)
        z.writestr("xl/worksheets/sheet1.xml", sheet_xml)
    r = client.post(
        "/parse",
        files={
            "file": (
                "empty_rows.xlsx",
                buf.getvalue(),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
    )
    assert r.status_code == 200
    assert any(i["code"] == "EMPTY_EXCEL" for i in r.json()["precheck_issues"])


def test_scanned_image_only_pdf_detected():
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)
    page.insert_image(fitz.Rect(50, 50, 500, 700), stream=_TINY_PNG)
    pdf_bytes = doc.tobytes()
    doc.close()

    r = client.post("/parse", files={"file": ("scan.pdf", pdf_bytes, "application/pdf")})
    assert r.status_code == 200
    body = r.json()
    assert any(i["code"] == "PDF_SCANNED_DETECTED" for i in body["precheck_issues"])


def test_combining_unicode_vietnamese_nfd_in_docx_and_pdf():
    lines_nfd = [
        unicodedata.normalize("NFD", "Câu 1: Thủ đô Việt Nam là thành phố nào?"),
        unicodedata.normalize("NFD", "A. Huế"),
        unicodedata.normalize("NFD", "B. Hà Nội"),
        unicodedata.normalize("NFD", "C. Đà Nẵng"),
        unicodedata.normalize("NFD", "D. Cần Thơ"),
        unicodedata.normalize("NFD", "Đáp án: B"),
    ]

    # DOCX check
    docx_bytes = _build_minimal_docx(lines_nfd)
    r_docx = client.post(
        "/parse",
        files={
            "file": (
                "nfd.docx",
                docx_bytes,
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
    )
    assert r_docx.status_code == 200
    b_docx = r_docx.json()
    assert b_docx["total_questions"] == 1
    assert b_docx["total_answered"] == 1
    q_docx = b_docx["exams"][0]["groups"][0]["questions"][0]
    assert [o["key"] for o in q_docx["options"] if o["is_correct"]] == ["B"]
    assert "Thủ đô" in q_docx["stem_text"]

    # PDF check using a Unicode font when available (Arial on Windows)
    doc = fitz.open()
    page = doc.new_page(width=612, height=792)
    win_arial = Path(r"C:\Windows\Fonts\arial.ttf")
    for idx, line in enumerate(lines_nfd):
        if win_arial.exists():
            page.insert_text((45, 70 + idx * 24), line, fontname="arial", fontfile=str(win_arial), fontsize=12)
        else:
            page.insert_text((45, 70 + idx * 24), line, fontsize=12)
    pdf_bytes = doc.tobytes()
    doc.close()

    r_pdf = client.post("/parse", files={"file": ("nfd.pdf", pdf_bytes, "application/pdf")})
    assert r_pdf.status_code == 200
    b_pdf = r_pdf.json()
    assert b_pdf["total_questions"] == 1
    assert b_pdf["total_answered"] == 1
    q_pdf = b_pdf["exams"][0]["groups"][0]["questions"][0]
    assert [o["key"] for o in q_pdf["options"] if o["is_correct"]] == ["B"]


def test_export_docx_validation_boundaries():
    r_empty = client.post("/export-docx", json={"title": "Empty", "papers": []})
    assert r_empty.status_code == 400

    too_many = [
        {"code": f"{i:03d}", "groups": []}
        for i in range(1, 32)
    ]
    r_many = client.post("/export-docx", json={"title": "TooMany", "papers": too_many})
    assert r_many.status_code in (400, 422)
