"""Unit tests for shuffled exam .docx and .zip export."""
from __future__ import annotations

import base64
import io
import zipfile
from pathlib import Path

from docx import Document
from docx.enum.text import WD_COLOR_INDEX

from app.exporters.docx_exporter import (
    ExportAnswerKeyItem,
    ExportDocxRequest,
    ExportPaperGroup,
    ExportPaperOption,
    ExportPaperQuestion,
    ExportPaperSubItem,
    ExportShuffledPaper,
    export_shuffled_papers,
)
from app.schemas import ContentSegment, ParsedRichTable

# Minimal valid 1x1 PNG
_ONE_PX_PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
)


def _sample_request(output_mode: str = "single_docx", highlight: bool = False, uploads_root: str | None = None) -> ExportDocxRequest:
    paper_101 = ExportShuffledPaper(
        code="101",
        groups=[
            ExportPaperGroup(
                id="g1",
                title="PHẦN I. TRẮC NGHIỆM",
                subtitle="Chọn 1 đáp án đúng",
                questions=[
                    ExportPaperQuestion(
                        id="q1",
                        display_number="1",
                        type="mcq",
                        stem_text="Giá trị của biểu thức là gì?",
                        stem_segments=[
                            ContentSegment(kind="text", text="Giá trị của "),
                            ContentSegment(kind="math", latex=r"\frac{1}{2}"),
                            ContentSegment(kind="text", text=" là gì?"),
                        ],
                        stem_tables=[
                            ParsedRichTable(
                                table_id="t1",
                                rows=[
                                    [{"text": "x", "segments": []}, {"text": "1", "segments": []}],
                                    [{"text": "y", "segments": []}, {"text": "2", "segments": []}],
                                ],
                            )
                        ],
                        options=[
                            ExportPaperOption(key="A", text="0.5", is_correct=True),
                            ExportPaperOption(key="B", text="1.0", is_correct=False),
                            ExportPaperOption(key="C", text="2.0", is_correct=False),
                            ExportPaperOption(key="D", text="4.0", is_correct=False),
                        ],
                    ),
                    ExportPaperQuestion(
                        id="q2",
                        display_number="2",
                        type="true_false",
                        stem_text="Xét tính đúng sai:",
                        sub_items=[
                            ExportPaperSubItem(key="a", text="2 + 2 = 4", answer=True),
                            ExportPaperSubItem(key="b", text="2 + 2 = 5", answer=False),
                        ],
                    ),
                    ExportPaperQuestion(
                        id="q3",
                        display_number="3",
                        type="short_answer",
                        stem_text="Căn bậc hai của 9?",
                        accepted_answers=["3"],
                        explanation_text="Vì 3 * 3 = 9",
                    ),
                ],
            )
        ],
        answer_key=[
            ExportAnswerKeyItem(section="PHẦN I", number=1, type="MCQ", answer="A"),
            ExportAnswerKeyItem(section="PHẦN I", number=2, type="Đ/S", answer="a:Đ b:S"),
            ExportAnswerKeyItem(section="PHẦN I", number=3, type="TLN", answer="3"),
        ],
    )
    paper_102 = paper_101.model_copy(update={"code": "102"})
    return ExportDocxRequest(
        exam_title="Đề kiểm tra giữa kỳ",
        subject="Toán học",
        duration_min=45,
        school_name="THPT Test",
        include_answer_key=True,
        highlight_answers=highlight,
        output_mode=output_mode,  # type: ignore[arg-type]
        uploads_root=uploads_root,
        papers=[paper_101, paper_102],
    )


def test_single_docx_export_contents():
    data, media_type, filename = export_shuffled_papers(_sample_request("single_docx"))
    assert media_type == "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    assert filename == "de-tron.docx"

    doc = Document(io.BytesIO(data))
    full_text = "\n".join(p.text for p in doc.paragraphs)
    for t in doc.tables:
        for r in t.rows:
            for c in r.cells:
                full_text += "\n" + c.text

    assert "ĐỀ KIỂM TRA GIỮA KỲ" in full_text
    assert "MÃ ĐỀ: 101" in full_text
    assert "MÃ ĐỀ: 102" in full_text
    assert "(1)/(2)" in full_text
    assert "2 + 2 = 4" in full_text
    assert "BẢNG ĐÁP ÁN TỔNG HỢP" in full_text
    assert "HẾT" in full_text


def test_zip_per_code_export():
    data, media_type, filename = export_shuffled_papers(_sample_request("zip_per_code"))
    assert media_type == "application/zip"
    assert filename == "de-tron.zip"

    with zipfile.ZipFile(io.BytesIO(data), "r") as zf:
        names = set(zf.namelist())
        assert "De_Ma_101.docx" in names
        assert "De_Ma_102.docx" in names
        assert "Bang_Dap_An_Tong_Hop.docx" in names
        for name in names:
            doc = Document(io.BytesIO(zf.read(name)))
            assert len(doc.paragraphs) > 0


def test_highlight_answers_mode():
    data, _, _ = export_shuffled_papers(_sample_request("single_docx", highlight=True))
    doc = Document(io.BytesIO(data))
    full_text = "\n".join(p.text for p in doc.paragraphs)
    assert "[Đúng]" in full_text
    assert "[Sai]" in full_text
    assert "Đáp án: 3" in full_text
    assert "Lời giải: Vì 3 * 3 = 9" in full_text

    has_yellow = False
    for t in doc.tables:
        for r in t.rows:
            for c in r.cells:
                for p in c.paragraphs:
                    for run in p.runs:
                        if run.font.highlight_color == WD_COLOR_INDEX.YELLOW:
                            has_yellow = True
    assert has_yellow, "Expected yellow highlight on correct MCQ option"


def test_image_embedding_and_traversal_guard(tmp_path: Path):
    media_dir = tmp_path / "tok1" / "media"
    media_dir.mkdir(parents=True)
    (media_dir / "img1.png").write_bytes(_ONE_PX_PNG)

    req = ExportDocxRequest(
        exam_title="Image test",
        output_mode="single_docx",
        include_answer_key=False,
        uploads_root=str(tmp_path),
        papers=[
            ExportShuffledPaper(
                code="101",
                groups=[
                    ExportPaperGroup(
                        title="G1",
                        questions=[
                            ExportPaperQuestion(
                                display_number="1",
                                type="mcq",
                                stem_segments=[
                                    ContentSegment(kind="image", image_url="/api/media/tok1/img1.png"),
                                    ContentSegment(kind="image", image_url="/api/media/tok1/../../etc/passwd"),
                                ],
                                options=[ExportPaperOption(key="A", text="Ok", is_correct=True)],
                            )
                        ],
                    )
                ],
            )
        ],
    )
    data, _, _ = export_shuffled_papers(req)
    doc = Document(io.BytesIO(data))
    assert len(doc.inline_shapes) == 1
    assert any("[Hình ảnh]" in p.text for p in doc.paragraphs)
