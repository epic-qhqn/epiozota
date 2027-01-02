"""Hard edge-case tests for Phase 2:
1. All 3 difficult PDFs in fixtures/de_chuan_azota/pdf/ (50/50, 50/50, 7/7).
2. Synthetic 2-column PDF + vector underline/highlight/red-text answer markers.
3. Synthetic DOCX with all 4 question types, TF != 4 items (3 & 5), reading passage,
   DATA_TABLE containing an image, OMML math fraction, and OLE ChemDraw preview.
4. Synthetic multi-code DOCX separated by HẾT with mixed answer markers.
"""
from __future__ import annotations

import base64
import io
import zipfile
from pathlib import Path

import pymupdf as fitz

from app.extractors.ooxml_extractor import DocxExtractor
from app.extractors.pdf_extractor import extract_pdf_blocks
from app.parser.rule_parser import parse_blocks_to_result

FIXTURES_DIR = Path(__file__).resolve().parents[3] / "fixtures"
PDF_DIR = FIXTURES_DIR / "de_chuan_azota" / "pdf"

# 1x1 valid PNG bytes
_TINY_PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
)


def _parse_pdf(path: Path):
    data = path.read_bytes()
    blocks, media, is_scanned = extract_pdf_blocks(data)
    return parse_blocks_to_result(blocks, path.name, "testhash", "pdf", media, {}), is_scanned


def _get_answer_map(res) -> dict[str, list[str]]:
    out: dict[str, list[str]] = {}
    for ex in res.exams:
        for g in ex.groups:
            for q in g.questions:
                if q.type == "mcq":
                    out[q.display_number] = [o.key for o in q.options if o.is_correct]
    return out


def test_pdf_toan_thpt_50_of_50():
    res, is_scanned = _parse_pdf(PDF_DIR / "de_mau_azota Toan THPT.pdf")
    assert is_scanned is False
    assert len(res.exams) == 1
    assert res.total_questions == 50
    assert res.total_answered == 50
    assert res.detected_answer_mode == "answer_table"
    assert len(res.media) >= 5

    all_qs = [q for ex in res.exams for g in ex.groups for q in g.questions]
    assert all(q.type == "mcq" and len(q.options) == 4 for q in all_qs)

    ans_map = _get_answer_map(res)
    for qnum, expected_key in [("1", "D"), ("2", "C"), ("7", "B"), ("19", "D"), ("50", "A")]:
        assert ans_map[qnum] == [expected_key], f"Q{qnum} expected {expected_key}, got {ans_map.get(qnum)}"

    # Zero leaked SymbolMT/MT Extra PUA glyphs
    pua = [ch for ch in res.exams[0].dsl_text if 0xF000 <= ord(ch) <= 0xF0FF]
    assert len(pua) == 0, f"Found {len(pua)} leaked PUA chars"


def test_pdf_english_thpt_50_of_50():
    res, is_scanned = _parse_pdf(PDF_DIR / "Đề mẫu Tiếng Anh THPT Quốc Gia.pdf")
    assert is_scanned is False
    assert len(res.exams) == 1
    assert res.total_questions == 50
    assert res.total_answered == 50
    assert res.detected_answer_mode == "answer_table"

    all_qs = [q for ex in res.exams for g in ex.groups for q in g.questions]
    assert all(q.type == "mcq" and len(q.options) == 4 for q in all_qs)

    ans_map = _get_answer_map(res)
    for qnum, expected_key in [
        ("1", "D"), ("2", "C"), ("3", "A"), ("4", "A"), ("5", "A"),
        ("6", "C"), ("7", "B"), ("19", "B"), ("46", "C"), ("50", "A"),
    ]:
        assert ans_map[qnum] == [expected_key], f"Q{qnum} expected {expected_key}, got {ans_map.get(qnum)}"

    # Ensure pronunciation questions Q4/Q5 did not keep false-positive multiple underlines
    for qnum in ("4", "5"):
        q = next(x for x in all_qs if x.display_number == qnum)
        assert sum(1 for o in q.options if o.is_correct) == 1

    # Ensure group headers and passages exist
    assert len(res.exams[0].groups) >= 3
    assert any("Mark the letter" in g.title or "Read the following" in g.title for g in res.exams[0].groups)


def test_pdf_toan_8_tn_tl():
    res, is_scanned = _parse_pdf(PDF_DIR / "Đề kiểm tra Toán 8 TN + TL.pdf")
    assert is_scanned is False
    assert res.total_questions == 7
    assert res.total_answered == 7

    all_qs = [q for ex in res.exams for g in ex.groups for q in g.questions]
    mcqs = [q for q in all_qs if q.type == "mcq"]
    essays = [q for q in all_qs if q.type == "essay"]
    assert len(mcqs) == 4
    assert len(essays) == 3

    ans_map = _get_answer_map(res)
    assert ans_map["1"] == ["C"]
    assert ans_map["2"] == ["B"]
    assert ans_map["3"] == ["D"]
    assert ans_map["4"] == ["B"]

    pts_map = {q.display_number: q.points for q in essays}
    assert pts_map["5"] == 4.0
    assert pts_map["6"] == 3.0
    assert pts_map["7"] == 1.0

    pua = [ch for ch in res.exams[0].dsl_text if 0xF000 <= ord(ch) <= 0xF0FF]
    assert len(pua) == 0


def test_synthetic_pdf_two_column_and_markers():
    # 1. Two-column PDF: Q1..Q4 on left column, Q5..Q8 on right column
    doc = fitz.open()
    page = doc.new_page(width=612, height=792)

    left_lines = [
        "Câu 1: Value of one plus one?",
        "A. 1", "B. 2", "C. 3", "D. 4",
        "Câu 2: Capital city of Vietnam?",
        "A. Hue", "B. Hanoi", "C. Danang", "D. Cantho",
        "Câu 3: Largest ocean on Earth?",
        "A. Atlantic", "B. Indian", "C. Pacific", "D. Arctic",
        "Câu 4: Chemical formula of water?",
        "A. CO2", "B. O2", "C. N2", "D. H2O",
    ]
    right_lines = [
        "Câu 5: First prime number above 1?",
        "A. 2", "B. 3", "C. 4", "D. 5",
        "Câu 6: Days in a leap year count?",
        "A. 364", "B. 365", "C. 366", "D. 367",
        "Câu 7: Planet closest to the Sun?",
        "A. Venus", "B. Mercury", "C. Earth", "D. Mars",
        "Câu 8: Square root of eighty one?",
        "A. 7", "B. 8", "C. 9", "D. 10",
    ]

    for i, text in enumerate(left_lines):
        y = 70 + i * 24
        page.insert_text((45, y), text, fontsize=11)
        # Mark B. 2 (Q1) with red text
        if text == "B. 2":
            page.draw_rect(fitz.Rect(43, y - 11, 100, y + 3), color=None, fill=(1.0, 1.0, 0.2))
        if text == "B. Hanoi":
            page.draw_line(fitz.Point(45, y + 2), fitz.Point(100, y + 2), color=(0, 0, 0), width=1.0)
        if text == "C. Pacific":
            page.draw_rect(fitz.Rect(43, y - 11, 110, y + 3), color=None, fill=(1.0, 1.0, 0.2))
        if text == "D. H2O":
            page.draw_line(fitz.Point(45, y + 2), fitz.Point(95, y + 2), color=(0, 0, 0), width=1.0)

    for i, text in enumerate(right_lines):
        y = 70 + i * 24
        col = (0.9, 0.05, 0.05) if text in ("A. 2", "C. 366", "B. Mercury", "C. 9") else (0, 0, 0)
        page.insert_text((330, y), text, fontsize=11, color=col)

    pdf_bytes = doc.tobytes()
    doc.close()

    blocks, media, is_scanned = extract_pdf_blocks(pdf_bytes)
    res = parse_blocks_to_result(blocks, "two_col.pdf", "h2", "pdf", media, {})
    assert is_scanned is False
    assert res.total_questions == 8
    assert res.total_answered == 8

    all_qs = [q for ex in res.exams for g in ex.groups for q in g.questions]
    assert [q.display_number for q in all_qs] == ["1", "2", "3", "4", "5", "6", "7", "8"]
    ans_map = _get_answer_map(res)
    assert ans_map == {
        "1": ["B"], "2": ["B"], "3": ["C"], "4": ["D"],
        "5": ["A"], "6": ["C"], "7": ["B"], "8": ["C"],
    }


def _build_minimal_docx(document_body_xml: str, include_png: bool = False) -> bytes:
    content_types = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>"""
    root_rels = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>"""
    doc_rels = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  {extra}
</Relationships>""".format(
        extra=(
            '<Relationship Id="rImg1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/>'
            if include_png
            else ""
        )
    )
    doc_xml = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document
  xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
  xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"
  xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
  xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
  xmlns:v="urn:schemas-microsoft-com:vml"
  xmlns:o="urn:schemas-microsoft-com:office:office">
  <w:body>
    {document_body_xml}
  </w:body>
</w:document>"""

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", content_types)
        z.writestr("_rels/.rels", root_rels)
        z.writestr("word/_rels/document.xml.rels", doc_rels)
        z.writestr("word/document.xml", doc_xml)
        if include_png:
            z.writestr("word/media/image1.png", _TINY_PNG)
    return buf.getvalue()


def _p(runs_xml: str) -> str:
    return f"<w:p>{runs_xml}</w:p>"


def _r(text: str, *, hl: str | None = None, u: bool = False, color: str | None = None) -> str:
    rpr = ""
    if hl or u or color:
        parts = []
        if hl:
            parts.append(f'<w:highlight w:val="{hl}"/>')
        if u:
            parts.append('<w:u w:val="single"/>')
        if color:
            parts.append(f'<w:color w:val="{color}"/>')
        rpr = f"<w:rPr>{''.join(parts)}</w:rPr>"
    return f'<w:r>{rpr}<w:t xml:space="preserve">{text}</w:t></w:r>'


def test_synthetic_docx_all_4_types_tables_omml_ole():
    long_passage = (
        "This is a long reading comprehension passage describing chemical kinetics and reaction rates. "
        "Students must carefully read the table data, mathematical fractions, and molecular structure preview "
        "before answering all four question types below."
    )
    body = "".join([
        _p(_r("PHẦN I. TRẮC NGHIỆM NHIỀU PHƯƠNG ÁN")),
        _p(_r(long_passage)),
        _p(
            _r("Câu 1: Giá trị biểu thức ")
            + "<m:oMath><m:f><m:num><m:r><m:t>1</m:t></m:r></m:num><m:den><m:r><m:t>2</m:t></m:r></m:den></m:f></m:oMath>"
            + _r(" kèm cấu trúc ")
            + '<w:r><w:object><v:shape><v:imagedata r:id="rImg1"/></v:shape><o:OLEObject ProgID="ChemDraw.Document.6.0"/></w:object></w:r>'
        ),
        # DATA_TABLE containing an embedded image + text
        """<w:tbl>
          <w:tr>
            <w:tc><w:p><w:r><w:t>Mẫu</w:t></w:r></w:p></w:tc>
            <w:tc><w:p><w:r><w:t>Hình minh họa</w:t></w:r></w:p></w:tc>
          </w:tr>
          <w:tr>
            <w:tc><w:p><w:r><w:t>M1</w:t></w:r></w:p></w:tc>
            <w:tc><w:p><w:r><w:drawing><a:blip r:embed="rImg1"/></w:drawing></w:r></w:p></w:tc>
          </w:tr>
        </w:tbl>""",
        _p(_r("A. 0,25")),
        _p(_r("B. 0,5", hl="yellow")),
        _p(_r("C. 1,0")),
        _p(_r("D. 2,0")),
        _p(_r("PHẦN II. TRẮC NGHIỆM ĐÚNG SAI")),
        _p(_r("Câu 2: Xét 3 phát biểu:")),
        _p(_r("a) Nước sôi ở 100C.", hl="yellow")),
        _p(_r("b) Nước đông đặc ở 20C.")),
        _p(_r("c) Nước có công thức H2O.", hl="yellow")),
        _p(_r("Câu 3: Xét 5 phát biểu:")),
        _p(_r("a) Ý 1 đúng.", hl="yellow")),
        _p(_r("b) Ý 2 sai.")),
        _p(_r("c) Ý 3 đúng.", hl="yellow")),
        _p(_r("d) Ý 4 đúng.", hl="yellow")),
        _p(_r("e) Ý 5 sai.")),
        _p(_r("PHẦN III. TRẢ LỜI NGẮN")),
        _p(_r("Câu 4: Tính 2 + 3 = ?")),
        _p(_r("Đáp án: 5; 5,0")),
        _p(_r("PHẦN IV. TỰ LUẬN")),
        _p(_r("Câu 5 (2đ): Trình bày phương pháp cân bằng phản ứng.")),
    ])

    docx_bytes = _build_minimal_docx(body, include_png=True)
    ext = DocxExtractor(docx_bytes)
    blocks, media, ole = ext.extract()
    res = parse_blocks_to_result(blocks, "hard_all4.docx", ext.file_hash, "docx", media, ole)

    assert res.total_questions == 5
    assert res.ole_summary.get("ChemDraw.Document.6.0") == 1
    assert len(media) >= 1

    all_qs = [q for ex in res.exams for g in ex.groups for q in g.questions]
    types = [q.type for q in all_qs]
    assert types == ["mcq", "true_false", "true_false", "short_answer", "essay"]

    q1 = all_qs[0]
    assert any(s.kind == "math" and "frac" in s.latex for s in q1.stem_segments)
    assert len(q1.stem_tables) == 1
    assert "[tbl:$tbl_001$]" in res.exams[0].dsl_text
    # Embedded image inside the DATA_TABLE cell should be preserved in tables_manifest
    tbl_imgs = [
        s.get("image_id")
        for row in res.exams[0].tables_manifest["tbl_001"].rows
        for cell in row
        for s in cell.get("segments", [])
        if s.get("kind") == "image"
    ]
    assert "img_001" in tbl_imgs
    assert res.exams[0].groups[0].passage_text.startswith("This is a long reading")

    q2, q3 = all_qs[1], all_qs[2]
    assert len(q2.sub_items) == 3
    assert len(q3.sub_items) == 5
    assert [s.key for s in q3.sub_items] == ["a", "b", "c", "d", "e"]

    q4 = all_qs[3]
    assert q4.accepted_answers == ["5", "5,0"]

    q5 = all_qs[4]
    assert q5.points == 2.0


def test_synthetic_docx_multi_code_het_mixed_markers():
    body = "".join([
        _p(_r("Mã đề 101")),
        _p(_r("PHẦN I. TRẮC NGHIỆM")),
        _p(_r("Câu 1: Thủ đô của Pháp là?")),
        _p(_r("A. Berlin")),
        _p(_r("B. Paris", hl="yellow")),
        _p(_r("C. Madrid")),
        _p(_r("D. Rome")),
        _p(_r("Câu 2: Thủ đô của Nhật Bản là?")),
        _p(_r("A. Seoul")),
        _p(_r("B. Beijing")),
        _p(_r("C. Tokyo", u=True)),
        _p(_r("D. Bangkok")),
        _p(_r("HẾT")),
        _p(_r("Mã đề 102")),
        _p(_r("PHẦN I. TRẮC NGHIỆM")),
        _p(_r("Câu 1: Số nguyên tố chẵn duy nhất?")),
        _p(_r("A. 1")),
        _p(_r("B. 2", color="FF0000")),
        _p(_r("C. 4")),
        _p(_r("D. 6")),
        _p(_r("Câu 2: Hành tinh đỏ là?")),
        _p(_r("A. Sao Kim")),
        _p(_r("B. Sao Hỏa", hl="yellow")),
        _p(_r("C. Sao Thủy")),
        _p(_r("D. Sao Mộc")),
        _p(_r("HẾT")),
    ])

    docx_bytes = _build_minimal_docx(body, include_png=False)
    ext = DocxExtractor(docx_bytes)
    blocks, media, ole = ext.extract()
    res = parse_blocks_to_result(blocks, "multi_code.docx", ext.file_hash, "docx", media, ole)

    assert len(res.exams) == 2
    assert res.exams[0].exam_code == "101"
    assert res.exams[1].exam_code == "102"
    assert res.total_questions == 4
    assert res.total_answered == 4
    assert res.detected_answer_mode == "mixed"
