"""Export shuffled exam papers to formatted Vietnamese .docx (or .zip per exam code)."""
from __future__ import annotations

import io
import re
import zipfile
from pathlib import Path
from typing import Literal, Optional

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_COLOR_INDEX
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Inches, Mm, Pt, RGBColor
from pydantic import BaseModel, Field

from ..schemas import ContentSegment, ParsedRichTable

_MEDIA_URL_RE = re.compile(r"^/api/media/([a-zA-Z0-9_-]+)/([a-zA-Z0-9_.-]+)$")
_SUPPORTED_IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".gif", ".bmp"}

_LATEX_REPLACEMENTS: list[tuple[str, str]] = [
    (r"\Leftrightarrow", "⇔"),
    (r"\leftrightarrow", "↔"),
    (r"\Rightarrow", "⇒"),
    (r"\rightarrow", "→"),
    (r"\to", "→"),
    (r"\le", "≤"),
    (r"\leq", "≤"),
    (r"\ge", "≥"),
    (r"\geq", "≥"),
    (r"\ne", "≠"),
    (r"\neq", "≠"),
    (r"\pm", "±"),
    (r"\mp", "∓"),
    (r"\times", "×"),
    (r"\cdot", "·"),
    (r"\div", "÷"),
    (r"\infty", "∞"),
    (r"\approx", "≈"),
    (r"\alpha", "α"),
    (r"\beta", "β"),
    (r"\gamma", "γ"),
    (r"\delta", "δ"),
    (r"\Delta", "Δ"),
    (r"\theta", "θ"),
    (r"\lambda", "λ"),
    (r"\mu", "μ"),
    (r"\pi", "π"),
    (r"\sigma", "σ"),
    (r"\omega", "ω"),
    (r"\Omega", "Ω"),
    (r"\sum", "Σ"),
    (r"\int", "∫"),
    (r"\in", "∈"),
    (r"\notin", "∉"),
    (r"\subset", "⊂"),
    (r"\cup", "∪"),
    (r"\cap", "∩"),
    (r"\emptyset", "∅"),
    (r"^\circ", "°"),
    (r"\circ", "°"),
    (r"\,", " "),
    (r"\;", " "),
]

_FRAC_RE = re.compile(r"\\frac\{([^{}]+)\}\{([^{}]+)\}")
_SQRT_RE = re.compile(r"\\sqrt\{([^{}]+)\}")
_MATHRM_RE = re.compile(r"\\(?:mathrm|text|mathbf)\{([^{}]+)\}")


class ExportPaperOption(BaseModel):
    key: str
    text: str = ""
    segments: list[ContentSegment] = Field(default_factory=list)
    is_correct: bool = False


class ExportPaperSubItem(BaseModel):
    key: str
    text: str = ""
    segments: list[ContentSegment] = Field(default_factory=list)
    answer: Optional[bool] = None


class ExportPaperQuestion(BaseModel):
    id: str = ""
    display_number: str
    type: Literal["mcq", "true_false", "short_answer", "essay"] = "mcq"
    points: Optional[float] = None
    stem_text: str = ""
    stem_segments: list[ContentSegment] = Field(default_factory=list)
    stem_tables: list[ParsedRichTable] = Field(default_factory=list)
    options: list[ExportPaperOption] = Field(default_factory=list)
    sub_items: list[ExportPaperSubItem] = Field(default_factory=list)
    accepted_answers: list[str] = Field(default_factory=list)
    explanation_text: str = ""


class ExportPaperGroup(BaseModel):
    id: str = ""
    title: str = ""
    subtitle: str = ""
    passage_text: str = ""
    passage_segments: list[ContentSegment] = Field(default_factory=list)
    passage_tables: list[ParsedRichTable] = Field(default_factory=list)
    questions: list[ExportPaperQuestion] = Field(default_factory=list)


class ExportAnswerKeyItem(BaseModel):
    section: str = ""
    number: int
    type: str = "MCQ"
    answer: str = ""


class ExportShuffledPaper(BaseModel):
    code: str
    groups: list[ExportPaperGroup] = Field(default_factory=list)
    answer_key: list[ExportAnswerKeyItem] = Field(default_factory=list)


class ExportDocxRequest(BaseModel):
    exam_title: str = "ĐỀ KIỂM TRA"
    subject: str = "Tổng hợp"
    duration_min: int = 50
    school_name: str = ""
    header_note: str = ""
    include_answer_key: bool = True
    highlight_answers: bool = False
    output_mode: Literal["single_docx", "zip_per_code"] = "single_docx"
    uploads_root: Optional[str] = None
    papers: list[ExportShuffledPaper] = Field(default_factory=list)


def _latex_to_readable(latex: str) -> str:
    s = (latex or "").strip()
    if not s:
        return ""
    for _ in range(3):
        next_s = _MATHRM_RE.sub(r"\1", s)
        next_s = _FRAC_RE.sub(r"(\1)/(\2)", next_s)
        next_s = _SQRT_RE.sub(r"√(\1)", next_s)
        if next_s == s:
            break
        s = next_s
    for src, dst in _LATEX_REPLACEMENTS:
        s = s.replace(src, dst)
    s = re.sub(r"\\left|\\right", "", s)
    return s


def _resolve_safe_media_path(image_url: Optional[str], uploads_root: Optional[str]) -> Optional[Path]:
    if not image_url or not uploads_root:
        return None
    m = _MEDIA_URL_RE.match(image_url.strip())
    if not m:
        return None
    token, filename = m.group(1), m.group(2)
    if ".." in filename or "/" in filename or "\\" in filename:
        return None
    ext = Path(filename).suffix.lower()
    if ext not in _SUPPORTED_IMAGE_EXTS:
        return None
    try:
        root = Path(uploads_root).resolve()
        candidate = (root / token / "media" / filename).resolve()
        if not candidate.is_relative_to(root):
            return None
        if not candidate.is_file():
            return None
        return candidate
    except Exception:
        return None


def _remove_table_borders(table) -> None:
    tbl_pr = table._tbl.tblPr
    borders = OxmlElement("w:tblBorders")
    for side in ("top", "left", "bottom", "right", "insideH", "insideV"):
        el = OxmlElement(f"w:{side}")
        el.set(qn("w:val"), "none")
        borders.append(el)
    old = tbl_pr.find(qn("w:tblBorders"))
    if old is not None:
        tbl_pr.remove(old)
    tbl_pr.append(borders)


def _set_run_font(run, name: str = "Times New Roman", size_pt: int = 12) -> None:
    run.font.name = name
    run.font.size = Pt(size_pt)
    r_pr = run._r.get_or_add_rPr()
    r_fonts = r_pr.find(qn("w:rFonts"))
    if r_fonts is None:
        r_fonts = OxmlElement("w:rFonts")
        r_pr.insert(0, r_fonts)
    r_fonts.set(qn("w:ascii"), name)
    r_fonts.set(qn("w:hAnsi"), name)
    r_fonts.set(qn("w:eastAsia"), name)
    r_fonts.set(qn("w:cs"), name)


def _configure_document(doc: Document) -> None:
    section = doc.sections[0]
    section.page_width = Mm(210)
    section.page_height = Mm(297)
    section.top_margin = Cm(1.8)
    section.bottom_margin = Cm(1.8)
    section.left_margin = Cm(2.0)
    section.right_margin = Cm(2.0)

    normal = doc.styles["Normal"]
    normal.font.name = "Times New Roman"
    normal.font.size = Pt(12)
    r_pr = normal.element.get_or_add_rPr()
    r_fonts = r_pr.find(qn("w:rFonts"))
    if r_fonts is None:
        r_fonts = OxmlElement("w:rFonts")
        r_pr.insert(0, r_fonts)
    r_fonts.set(qn("w:ascii"), "Times New Roman")
    r_fonts.set(qn("w:hAnsi"), "Times New Roman")
    r_fonts.set(qn("w:eastAsia"), "Times New Roman")
    r_fonts.set(qn("w:cs"), "Times New Roman")


def _apply_correct_highlight(run) -> None:
    run.bold = True
    run.underline = True
    run.font.color.rgb = RGBColor(0xC0, 0x00, 0x00)
    run.font.highlight_color = WD_COLOR_INDEX.YELLOW


def _add_segments(
    paragraph,
    segments: list[ContentSegment],
    fallback_text: str,
    uploads_root: Optional[str],
    highlight_correct: bool = False,
) -> None:
    if not segments:
        if fallback_text:
            r = paragraph.add_run(fallback_text)
            _set_run_font(r)
            if highlight_correct:
                _apply_correct_highlight(r)
        return

    for seg in segments:
        if seg.kind == "text":
            if not seg.text:
                continue
            r = paragraph.add_run(seg.text)
            _set_run_font(r)
            r.bold = bool(seg.bold) or highlight_correct
            r.italic = bool(seg.italic)
            r.underline = bool(seg.underline) or highlight_correct
            if seg.superscript:
                r.font.superscript = True
            if seg.subscript:
                r.font.subscript = True
            if highlight_correct:
                _apply_correct_highlight(r)
        elif seg.kind == "math":
            rendered = _latex_to_readable(seg.latex or seg.text)
            if rendered:
                r = paragraph.add_run(rendered)
                _set_run_font(r)
                r.italic = True
                if highlight_correct:
                    _apply_correct_highlight(r)
        elif seg.kind == "image":
            img_path = _resolve_safe_media_path(seg.image_url, uploads_root)
            if img_path is not None:
                try:
                    r = paragraph.add_run()
                    r.add_picture(str(img_path), width=Inches(3.0))
                except Exception:
                    r = paragraph.add_run("[Hình ảnh]")
                    _set_run_font(r)
                    r.italic = True
            else:
                r = paragraph.add_run("[Hình ảnh]")
                _set_run_font(r)
                r.italic = True
        elif seg.kind == "br":
            paragraph.add_run().add_break()
        elif seg.kind == "tab":
            paragraph.add_run().add_tab()


def _add_rich_table(doc: Document, table_data: ParsedRichTable, uploads_root: Optional[str]) -> None:
    if not table_data.rows:
        return
    num_rows = len(table_data.rows)
    num_cols = max((len(r) for r in table_data.rows), default=0)
    if num_cols <= 0:
        return

    tbl = doc.add_table(rows=num_rows, cols=num_cols)
    tbl.style = "Table Grid"
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER

    for ri, row in enumerate(table_data.rows):
        for ci, cell_data in enumerate(row):
            if ci >= num_cols:
                break
            cell = tbl.cell(ri, ci)
            p = cell.paragraphs[0]
            p.paragraph_format.space_before = Pt(2)
            p.paragraph_format.space_after = Pt(2)
            raw_segs = cell_data.get("segments") or []
            parsed_segs: list[ContentSegment] = []
            for s in raw_segs:
                if isinstance(s, ContentSegment):
                    parsed_segs.append(s)
                elif isinstance(s, dict):
                    try:
                        parsed_segs.append(ContentSegment(**s))
                    except Exception:
                        pass
            _add_segments(p, parsed_segs, str(cell_data.get("text") or ""), uploads_root)


def _append_paper_to_doc(
    doc: Document,
    req: ExportDocxRequest,
    paper: ExportShuffledPaper,
    is_first_paper: bool,
) -> None:
    if not is_first_paper:
        doc.add_page_break()

    # Borderless 2-column Vietnamese exam header
    hdr = doc.add_table(rows=1, cols=2)
    hdr.alignment = WD_TABLE_ALIGNMENT.CENTER
    _remove_table_borders(hdr)

    left_p = hdr.cell(0, 0).paragraphs[0]
    left_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    left_p.paragraph_format.space_after = Pt(2)
    r_school = left_p.add_run(req.school_name.strip() or "SỞ GIÁO DỤC VÀ ĐÀO TẠO")
    _set_run_font(r_school, size_pt=11)
    r_school.bold = True
    left_p.add_run().add_break()
    r_subj = left_p.add_run(f"Môn: {req.subject}")
    _set_run_font(r_subj, size_pt=11)

    right_p = hdr.cell(0, 1).paragraphs[0]
    right_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    right_p.paragraph_format.space_after = Pt(2)
    r_title = right_p.add_run((req.exam_title or "ĐỀ KIỂM TRA").upper())
    _set_run_font(r_title, size_pt=12)
    r_title.bold = True
    right_p.add_run().add_break()
    r_dur = right_p.add_run(f"Thời gian làm bài: {req.duration_min} phút")
    _set_run_font(r_dur, size_pt=11)
    r_dur.italic = True
    right_p.add_run().add_break()
    r_code = right_p.add_run(f"MÃ ĐỀ: {paper.code}")
    _set_run_font(r_code, size_pt=11)
    r_code.bold = True

    info_p = doc.add_paragraph()
    info_p.paragraph_format.space_before = Pt(8)
    info_p.paragraph_format.space_after = Pt(6)
    r_info = info_p.add_run(
        "Họ và tên thí sinh: .........................................................  SBD: ........................"
    )
    _set_run_font(r_info, size_pt=11)

    if req.header_note.strip():
        note_p = doc.add_paragraph()
        note_p.paragraph_format.space_after = Pt(6)
        r_note = note_p.add_run(req.header_note.strip())
        _set_run_font(r_note, size_pt=11)
        r_note.italic = True

    for grp in paper.groups:
        if grp.title:
            gp = doc.add_paragraph()
            gp.paragraph_format.space_before = Pt(8)
            gp.paragraph_format.space_after = Pt(2)
            r_gt = gp.add_run(grp.title)
            _set_run_font(r_gt, size_pt=12)
            r_gt.bold = True
        if grp.subtitle:
            sp = doc.add_paragraph()
            sp.paragraph_format.space_after = Pt(4)
            r_st = sp.add_run(grp.subtitle)
            _set_run_font(r_st, size_pt=11)
            r_st.italic = True
        if grp.passage_segments or grp.passage_text:
            pp = doc.add_paragraph()
            pp.paragraph_format.space_after = Pt(4)
            _add_segments(pp, grp.passage_segments, grp.passage_text, req.uploads_root)
        for ptbl in grp.passage_tables:
            _add_rich_table(doc, ptbl, req.uploads_root)

        for q in grp.questions:
            qp = doc.add_paragraph()
            qp.paragraph_format.space_before = Pt(6)
            qp.paragraph_format.space_after = Pt(2)
            r_qnum = qp.add_run(f"Câu {q.display_number}. ")
            _set_run_font(r_qnum, size_pt=12)
            r_qnum.bold = True
            _add_segments(qp, q.stem_segments, q.stem_text, req.uploads_root)

            for stbl in q.stem_tables:
                _add_rich_table(doc, stbl, req.uploads_root)

            if q.type == "mcq" and q.options:
                has_img = any(
                    seg.kind == "image" for opt in q.options for seg in opt.segments
                )
                max_len = max((len(opt.text or "") for opt in q.options), default=0)
                use_grid = 2 <= len(q.options) <= 4 and not has_img and max_len <= 28

                if use_grid:
                    num_rows = (len(q.options) + 1) // 2
                    otbl = doc.add_table(rows=num_rows, cols=2)
                    _remove_table_borders(otbl)
                    for idx, opt in enumerate(q.options):
                        cell = otbl.cell(idx // 2, idx % 2)
                        op = cell.paragraphs[0]
                        op.paragraph_format.space_before = Pt(1)
                        op.paragraph_format.space_after = Pt(1)
                        op.paragraph_format.left_indent = Cm(0.3)
                        is_hl = bool(req.highlight_answers and opt.is_correct)
                        r_key = op.add_run(f"{opt.key}. ")
                        _set_run_font(r_key, size_pt=12)
                        r_key.bold = True
                        if is_hl:
                            _apply_correct_highlight(r_key)
                        _add_segments(op, opt.segments, opt.text, req.uploads_root, highlight_correct=is_hl)
                else:
                    for opt in q.options:
                        op = doc.add_paragraph()
                        op.paragraph_format.left_indent = Cm(0.5)
                        op.paragraph_format.space_before = Pt(1)
                        op.paragraph_format.space_after = Pt(1)
                        is_hl = bool(req.highlight_answers and opt.is_correct)
                        r_key = op.add_run(f"{opt.key}. ")
                        _set_run_font(r_key, size_pt=12)
                        r_key.bold = True
                        if is_hl:
                            _apply_correct_highlight(r_key)
                        _add_segments(op, opt.segments, opt.text, req.uploads_root, highlight_correct=is_hl)

            elif q.type == "true_false" and q.sub_items:
                for sub in q.sub_items:
                    sp = doc.add_paragraph()
                    sp.paragraph_format.left_indent = Cm(0.5)
                    sp.paragraph_format.space_before = Pt(1)
                    sp.paragraph_format.space_after = Pt(1)
                    r_key = sp.add_run(f"{sub.key}) ")
                    _set_run_font(r_key, size_pt=12)
                    r_key.bold = True
                    _add_segments(sp, sub.segments, sub.text, req.uploads_root)
                    if req.highlight_answers and sub.answer is not None:
                        tag = " [Đúng]" if sub.answer else " [Sai]"
                        r_tag = sp.add_run(tag)
                        _set_run_font(r_tag, size_pt=11)
                        r_tag.bold = True
                        r_tag.font.color.rgb = (
                            RGBColor(0x00, 0x80, 0x00) if sub.answer else RGBColor(0xC0, 0x00, 0x00)
                        )

            elif q.type in ("short_answer", "essay"):
                if req.highlight_answers and q.accepted_answers:
                    ap = doc.add_paragraph()
                    ap.paragraph_format.left_indent = Cm(0.5)
                    ap.paragraph_format.space_before = Pt(1)
                    ap.paragraph_format.space_after = Pt(2)
                    r_ans = ap.add_run(f"Đáp án: {'; '.join(q.accepted_answers)}")
                    _set_run_font(r_ans, size_pt=11)
                    r_ans.italic = True
                    r_ans.font.color.rgb = RGBColor(0x00, 0x70, 0x3C)

            if req.highlight_answers and q.explanation_text.strip():
                ep = doc.add_paragraph()
                ep.paragraph_format.left_indent = Cm(0.5)
                ep.paragraph_format.space_before = Pt(1)
                ep.paragraph_format.space_after = Pt(3)
                r_exp = ep.add_run(f"Lời giải: {q.explanation_text.strip()}")
                _set_run_font(r_exp, size_pt=11)
                r_exp.italic = True
                r_exp.font.color.rgb = RGBColor(0x1F, 0x4E, 0x79)

    end_p = doc.add_paragraph()
    end_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    end_p.paragraph_format.space_before = Pt(14)
    r_end = end_p.add_run("-------------------- HẾT --------------------")
    _set_run_font(r_end, size_pt=11)
    r_end.bold = True


def _append_answer_key_section(
    doc: Document,
    req: ExportDocxRequest,
    papers: list[ExportShuffledPaper],
    add_leading_page_break: bool = True,
) -> None:
    if add_leading_page_break:
        doc.add_page_break()

    hp = doc.add_paragraph()
    hp.alignment = WD_ALIGN_PARAGRAPH.CENTER
    hp.paragraph_format.space_after = Pt(10)
    r_h = hp.add_run(f"BẢNG ĐÁP ÁN TỔNG HỢP - {(req.exam_title or 'ĐỀ KIỂM TRA').upper()}")
    _set_run_font(r_h, size_pt=13)
    r_h.bold = True

    for paper in papers:
        mp = doc.add_paragraph()
        mp.paragraph_format.space_before = Pt(8)
        mp.paragraph_format.space_after = Pt(4)
        r_m = mp.add_run(f"Mã đề {paper.code}")
        _set_run_font(r_m, size_pt=12)
        r_m.bold = True

        mcq_items = [k for k in paper.answer_key if k.type == "MCQ"]
        other_items = [k for k in paper.answer_key if k.type != "MCQ"]

        if mcq_items:
            chunk_size = 10
            num_blocks = (len(mcq_items) + chunk_size - 1) // chunk_size
            tbl = doc.add_table(rows=num_blocks * 2, cols=chunk_size)
            tbl.style = "Table Grid"
            tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
            for bi in range(num_blocks):
                chunk = mcq_items[bi * chunk_size : (bi + 1) * chunk_size]
                for ci, item in enumerate(chunk):
                    cp = tbl.cell(bi * 2, ci).paragraphs[0]
                    cp.alignment = WD_ALIGN_PARAGRAPH.CENTER
                    rc = cp.add_run(f"Câu {item.number}")
                    _set_run_font(rc, size_pt=10)
                    rc.bold = True

                    vp = tbl.cell(bi * 2 + 1, ci).paragraphs[0]
                    vp.alignment = WD_ALIGN_PARAGRAPH.CENTER
                    rv = vp.add_run(item.answer or "-")
                    _set_run_font(rv, size_pt=10)

        if other_items:
            otbl = doc.add_table(rows=len(other_items) + 1, cols=3)
            otbl.style = "Table Grid"
            otbl.alignment = WD_TABLE_ALIGNMENT.CENTER
            for ci, label in enumerate(("Câu", "Loại", "Đáp án")):
                p = otbl.cell(0, ci).paragraphs[0]
                p.alignment = WD_ALIGN_PARAGRAPH.CENTER
                r = p.add_run(label)
                _set_run_font(r, size_pt=10)
                r.bold = True
            for ri, item in enumerate(other_items, start=1):
                for ci, val in enumerate((f"Câu {item.number}", item.type, item.answer or "-")):
                    p = otbl.cell(ri, ci).paragraphs[0]
                    if ci < 2:
                        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
                    r = p.add_run(val)
                    _set_run_font(r, size_pt=10)


def _doc_to_bytes(doc: Document) -> bytes:
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


def export_shuffled_papers(req: ExportDocxRequest) -> tuple[bytes, str, str]:
    if not (1 <= len(req.papers) <= 30):
        raise ValueError("Số lượng mã đề phải từ 1 đến 30.")

    if req.output_mode == "single_docx":
        doc = Document()
        _configure_document(doc)
        for idx, paper in enumerate(req.papers):
            _append_paper_to_doc(doc, req, paper, is_first_paper=(idx == 0))
        if req.include_answer_key:
            _append_answer_key_section(doc, req, req.papers, add_leading_page_break=True)
        return (
            _doc_to_bytes(doc),
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "de-tron.docx",
        )

    zip_buf = io.BytesIO()
    with zipfile.ZipFile(zip_buf, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        for paper in req.papers:
            safe_code = re.sub(r"[^a-zA-Z0-9_-]", "_", paper.code or "code")
            doc = Document()
            _configure_document(doc)
            _append_paper_to_doc(doc, req, paper, is_first_paper=True)
            zf.writestr(f"De_Ma_{safe_code}.docx", _doc_to_bytes(doc))

        if req.include_answer_key:
            ans_doc = Document()
            _configure_document(ans_doc)
            _append_answer_key_section(ans_doc, req, req.papers, add_leading_page_break=False)
            zf.writestr("Bang_Dap_An_Tong_Hop.docx", _doc_to_bytes(ans_doc))

    return (zip_buf.getvalue(), "application/zip", "de-tron.zip")
