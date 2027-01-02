"""Regression tests against ALL 6 real Vietnamese exam fixtures in ../../fixtures/
plus targeted tests for inline image options, LaTeX delimiters, inline answers, and DSL output.
"""
from __future__ import annotations

from pathlib import Path

from app.extractors.ooxml_extractor import DocxExtractor
from app.parser.rule_parser import parse_blocks_to_result
from app.schemas import BlockIR, ContentSegment

FIXTURES_DIR = Path(__file__).resolve().parents[3] / "fixtures"


def _parse_fixture(name: str):
    path = FIXTURES_DIR / name
    assert path.exists(), f"Missing fixture: {path}"
    data = path.read_bytes()
    ext = DocxExtractor(data)
    blocks, media, ole = ext.extract()
    return parse_blocks_to_result(blocks, name, ext.file_hash, "docx", media, ole)


def test_history_de1():
    res = _parse_fixture("de_cua_toi/ĐỀ 1 - ĐÃ HIGHLIGHT ĐÁP ÁN.docx")
    assert res.total_questions >= 40
    assert res.detected_answer_mode == "highlight:yellow"
    assert res.table_stats.get("OPTION_TABLE", 0) >= 15
    assert res.table_stats.get("DATA_TABLE", 0) >= 1
    assert res.total_answered == res.total_questions
    assert "[tbl:$tbl_001$]" in res.exams[0].dsl_text
    assert "tbl_001" in res.exams[0].tables_manifest


def test_history_de2():
    res = _parse_fixture("de_cua_toi/ĐỀ 2 - ĐÃ HIGHLIGHT ĐÁP ÁN.docx")
    assert res.total_questions >= 40
    assert res.detected_answer_mode == "highlight:yellow"
    assert res.table_stats.get("OPTION_TABLE", 0) >= 14
    assert res.total_answered == res.total_questions


def test_english_ck1():
    res = _parse_fixture("de_cua_toi/[Ôn tập 12] Tổng hợp đề cương CK1 - SẠCH CHUẨN.docx")
    assert res.skipped_preamble_blocks > 50  # skipped vocabulary/grammar theory
    assert res.total_questions >= 80
    assert res.detected_answer_mode == "highlight:yellow"
    assert res.table_stats.get("OPTION_TABLE", 0) >= 80
    assert len(res.exams[0].dsl_text) > 500


def test_it_ck1_with_vml_images_and_inline_tf():
    res = _parse_fixture("de_cua_toi/ÔN TẬP TIN CK1 LOP 12NEW - ĐÃ HIGHLIGHT ĐÁP ÁN.docx")
    assert len(res.media) >= 20  # VML w:pict images extracted!
    assert res.total_questions == 134
    assert res.total_answered == 134, f"Expected 134/134 answered, got {res.total_answered}/134"
    assert res.detected_answer_mode == "highlight:yellow"

    all_qs = [q for ex in res.exams for g in ex.groups for q in g.questions]

    # Verify Q1 & Q43 (image-only options separated by tabs) split into 4 options with 1 image each!
    for qnum in ("1", "43"):
        q = next(x for x in all_qs if x.type == "mcq" and x.display_number == qnum)
        assert len(q.options) == 4, f"Q{qnum} expected 4 options, got {len(q.options)}"
        for o in q.options:
            imgs = [s for s in o.segments if s.kind == "image"]
            assert len(imgs) >= 1, f"Q{qnum} option {o.key} missing image!"
        assert any(o.is_correct for o in q.options), f"Q{qnum} missing correct answer!"

    # Verify Q5 deduplicated adjacent identical VML images (3 unique stem images, not 6!)
    q5 = next(x for x in all_qs if x.type == "mcq" and x.display_number == "5")
    q5_stem_imgs = [s.image_id for s in q5.stem_segments if s.kind == "image"]
    assert len(q5_stem_imgs) == 3 and len(set(q5_stem_imgs)) == 3, f"Q5 stem imgs: {q5_stem_imgs}"

    # Verify Câu 42-44 inline a) b) c) d) were split into 4 sub_items each!
    tf_tail = [q for q in all_qs if q.type == "true_false" and q.display_number in ("42", "43", "44")]
    assert len(tf_tail) == 3, f"Expected 3 tail TF questions, got {[q.display_number for q in tf_tail]}"
    for q in tf_tail:
        assert len(q.sub_items) == 4, f"Q{q.display_number} had {len(q.sub_items)} sub-items"

    # Verify DSL output is clean (no leaked HTML entities like &quot; or &lt;a&gt;)
    dsl = res.exams[0].dsl_text
    assert "[!b:$" in dsl
    assert "[img:$img_" in dsl
    assert "&quot;" not in dsl
    assert "&lt;a&gt;" not in dsl


def test_physics_multi_exam_tables():
    res = _parse_fixture("de_cua_toi/De_KTTX_Vat_li_12A5.docx")
    assert len(res.exams) == 5  # 5 exam codes separated by HẾT
    assert len(res.media) >= 15
    assert res.table_stats.get("TF_TABLE", 0) >= 15
    assert res.table_stats.get("STEM_LAYOUT_TABLE", 0) >= 10
    assert res.total_answered == 0  # student-facing file has no answers
    assert any(i.code == "NO_ANSWERS_DETECTED" for i in res.precheck_issues)
    assert all(len(ex.dsl_text) > 100 for ex in res.exams)


def test_chemistry_het_answer_section_and_ole():
    res = _parse_fixture("de_cua_toi/Hướng dẫn ôn tập Kiểm tra cuối kỳ I, Môn Hóa học lớp 12 - Năm học 2026 - 2027.docx")
    assert res.has_het_marker is True
    assert res.has_answer_section is True
    assert res.ole_summary.get("Equation.DSMT4", 0) >= 15
    assert res.ole_summary.get("ChemDraw.Document.6.0", 0) >= 1
    assert any(i.code == "LEGACY_WMF_EMF_MEDIA" for i in res.precheck_issues)
    assert res.total_questions == 21
    assert res.total_answered == 21


def test_inline_answers_and_latex_dsl():
    from app.extractors.ooxml_extractor import _split_inline_latex_segments

    latex_segs = _split_inline_latex_segments([
        ContentSegment(kind="text", text=r"Tính $x^2 + 1$ khi giá trị là \frac{1}{2} và giá $5 USD với \(\sqrt{x}\)")
    ])
    math_vals = [s.latex for s in latex_segs if s.kind == "math"]
    assert "x^2 + 1" in math_vals
    assert r"\sqrt{x}" in math_vals
    assert "5 USD" not in math_vals

    blocks = [
        BlockIR(block_id="b1", kind="paragraph", text="PHẦN I. TRẮC NGHIỆM", segments=[ContentSegment(kind="text", text="PHẦN I. TRẮC NGHIỆM")]),
        BlockIR(block_id="b2", kind="paragraph", text="Câu 1: Nghiệm của phương trình?", segments=[ContentSegment(kind="text", text="Câu 1: Nghiệm của phương trình?")]),
        BlockIR(block_id="b3", kind="paragraph", text="A. 1   B. 2   C. 3   D. 4", segments=[ContentSegment(kind="text", text="A. 1   B. 2   C. 3   D. 4")]),
        BlockIR(block_id="b4", kind="paragraph", text="Đáp án: C", segments=[ContentSegment(kind="text", text="Đáp án: C")]),
        BlockIR(block_id="b5", kind="paragraph", text="PHẦN II. TRẢ LỜI NGẮN", segments=[ContentSegment(kind="text", text="PHẦN II. TRẢ LỜI NGẮN")]),
        BlockIR(block_id="b6", kind="paragraph", text="Câu 1: Giá trị pi gần đúng?", segments=[ContentSegment(kind="text", text="Câu 1: Giá trị pi gần đúng?")]),
        BlockIR(block_id="b7", kind="paragraph", text="Đáp số: 3,14; 3.14", segments=[ContentSegment(kind="text", text="Đáp số: 3,14; 3.14")]),
    ]
    res = parse_blocks_to_result(blocks, "test.docx", "hash", "docx", [], {})
    assert res.total_questions == 2
    assert res.total_answered == 2
    dsl = res.exams[0].dsl_text
    assert "*C. 3" in dsl
    assert "Đáp án: 3,14; 3.14" in dsl


def test_azota_official_online_dung_sai():
    res = _parse_fixture("de_chuan_azota/docx/File de online dung sai Azota.docx")
    assert res.total_questions == 22
    assert res.total_answered == 22
    assert res.detected_answer_mode == "answer_table"
    all_qs = [q for ex in res.exams for g in ex.groups for q in g.questions]
    tf_qs = [q for q in all_qs if q.type == "true_false"]
    sa_qs = [q for q in all_qs if q.type == "short_answer"]
    assert len(tf_qs) == 4
    assert len(sa_qs) == 6
    assert [(s.key, s.answer) for s in tf_qs[0].sub_items] == [("a", True), ("b", False), ("c", False), ("d", True)]
    assert [q.accepted_answers[0] for q in sa_qs] == ["10", "31", "21", "50", "45", "3"]


def test_azota_official_bgd_ignores_explanation_clobber():
    res = _parse_fixture("de_chuan_azota/docx/mau_de_dung_sai_azota_bgd.docx")
    assert res.total_questions == 22
    assert res.total_answered == 22
    all_qs = [q for ex in res.exams for g in ex.groups for q in g.questions]
    sa_qs = [q for q in all_qs if q.type == "short_answer"]
    assert [q.accepted_answers[0] for q in sa_qs] == ["10", "31", "21", "50", "45", "3"]


def test_azota_official_rut_gon():
    res = _parse_fixture("de_chuan_azota/docx/mau_de_dung_sai_azota_rut_gon.docx")
    assert res.total_questions == 9
    assert res.total_answered == 9
    all_qs = [q for ex in res.exams for g in ex.groups for q in g.questions]
    sa_qs = [q for q in all_qs if q.type == "short_answer"]
    assert [q.accepted_answers[0] for q in sa_qs] == ["5", "31"]


def test_azota_excel_v2_7_and_legacy():
    from app.extractors.xlsx_extractor import parse_xlsx_exam

    p_new = FIXTURES_DIR / "de_chuan_azota/excel/de_mau_azota_excel_v2_7.xlsx"
    res_new = parse_xlsx_exam(p_new.read_bytes(), p_new.name)
    assert res_new.file_type == "xlsx"
    assert len(res_new.exams) == 9
    assert res_new.total_questions == 513
    assert res_new.total_answered == 513
    assert res_new.exams[0].exam_code == "0001"

    p_old = FIXTURES_DIR / "de_chuan_azota/excel/File mẫu bảng đáp án excel.xlsx"
    res_old = parse_xlsx_exam(p_old.read_bytes(), p_old.name)
    assert res_old.file_type == "xlsx"
    assert len(res_old.exams) == 9
    assert res_old.total_questions == 513
    assert res_old.exams[0].exam_code == "001"
