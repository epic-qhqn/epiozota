"""Serializes ParsedExamSection into clean Epiozota DSL (inspired by Azota Editor DSL,
without Azota's HTML-entity leakage or broken auto-numbering glyphs).

DSL format:
  [!b:$TIÊU ĐỀ NHÓM:$]
  Câu 1: (0.25đ) Nội dung câu hỏi $x^2 + 1 = 0$
  [img:$img_001$]
  [tbl:$tbl_001$]
  A. Phương án A
  *B. Phương án đúng B
  C. [img:$img_002$]
  D. Phương án D
  Lời giải: Giải thích...

For True/False:
  Câu 1: Mệnh đề chung
  *a) Phát biểu đúng (có dấu * ở đầu)
  b) Phát biểu sai

For Short Answer:
  Câu 1: Tính giá trị...
  Đáp án: 3,14; 3.14
"""
from __future__ import annotations

from ..schemas import ContentSegment, ParsedExamSection, ParsedRichTable


def _render_segments_to_dsl(segs: list[ContentSegment], fallback_text: str = "") -> str:
    if not segs:
        return fallback_text.strip()
    out: list[str] = []
    for s in segs:
        if s.kind == "text":
            out.append(s.text)
        elif s.kind == "tab":
            out.append("  ")
        elif s.kind == "br":
            out.append("\n")
        elif s.kind == "math":
            tex = (s.latex or s.text).strip()
            if tex:
                out.append(f"${tex}$")
        elif s.kind == "image":
            if s.image_id:
                out.append(f"[img:${s.image_id}$]")
            elif s.text:
                out.append(s.text)
    return "".join(out).strip()


def serialize_exam_to_dsl(exam: ParsedExamSection) -> tuple[str, dict[str, ParsedRichTable]]:
    """Return (dsl_text, tables_manifest) for a single exam section."""
    lines: list[str] = []
    tables_manifest: dict[str, ParsedRichTable] = {}
    tbl_counter = 0

    def register_table(tbl: ParsedRichTable) -> str:
        nonlocal tbl_counter
        if tbl.table_id:
            tid = tbl.table_id
        else:
            tbl_counter += 1
            tid = f"tbl_{tbl_counter:03d}"
            tbl.table_id = tid
        tables_manifest[tid] = tbl
        return f"[tbl:${tid}$]"

    for g_idx, g in enumerate(exam.groups):
        if g_idx > 0:
            lines.append("")

        title = (g.title or f"Nhóm {g_idx + 1}").strip()
        lines.append(f"[!b:${title}$]")
        if g.subtitle:
            lines.append(f"[!sub:${g.subtitle.strip()}$]")
        if g.passage_segments or g.passage_text:
            pt = _render_segments_to_dsl(g.passage_segments, g.passage_text)
            if pt:
                lines.append(pt)
        for ptbl in g.passage_tables:
            lines.append(register_table(ptbl))

        for q in g.questions:
            pts_tag = f" ({q.points:g}đ)" if q.points is not None else ""
            cog_tag = f" [{q.cognitive_level}]" if q.cognitive_level else ""
            stem_dsl = _render_segments_to_dsl(q.stem_segments, q.stem_text)
            # Keep stem neatly formatted (multiline allowed when stem has line breaks/images)
            header = f"Câu {q.display_number}:{pts_tag}{cog_tag}"
            if stem_dsl:
                first_nl = stem_dsl.find("\n")
                if first_nl == -1 or (stem_dsl.startswith("[img:") is False and first_nl > 0):
                    lines.append(f"{header} {stem_dsl}")
                else:
                    lines.append(header)
                    lines.append(stem_dsl)
            else:
                lines.append(header)

            for stbl in q.stem_tables:
                lines.append(register_table(stbl))

            if q.type == "mcq":
                # If all options are pure images or super short, group 2 per line cleanly
                all_img_or_short = bool(q.options) and all(
                    (len(o.text) <= 18 and not any(s.kind == "br" for s in o.segments))
                    for o in q.options
                )
                if all_img_or_short and len(q.options) == 4 and any(s.kind == "image" for o in q.options for s in o.segments):
                    rendered = []
                    for o in q.options:
                        star = "*" if o.is_correct else ""
                        body = _render_segments_to_dsl(o.segments, o.text)
                        rendered.append(f"{star}{o.key}. {body}".rstrip())
                    lines.append(f"  {rendered[0]}    {rendered[1]}")
                    lines.append(f"  {rendered[2]}    {rendered[3]}")
                else:
                    for o in q.options:
                        star = "*" if o.is_correct else ""
                        body = _render_segments_to_dsl(o.segments, o.text)
                        lines.append(f"  {star}{o.key}. {body}".rstrip())

            elif q.type == "true_false":
                for si in q.sub_items:
                    star = "*" if si.answer is True else ("!" if si.answer is False else "")
                    body = _render_segments_to_dsl(si.segments, si.text)
                    lines.append(f"  {star}{si.key}) {body}".rstrip())

            elif q.type == "short_answer":
                if q.accepted_answers:
                    lines.append(f"  Đáp án: {'; '.join(q.accepted_answers)}")
                else:
                    lines.append("  Đáp án: ")

            elif q.type == "essay":
                lines.append("  [Tự luận]")

            if q.explanation_text.strip():
                lines.append(f"  Lời giải: {q.explanation_text.strip()}")

            lines.append("")

    # Trim trailing blank lines
    while lines and not lines[-1].strip():
        lines.pop()
    return "\n".join(lines), tables_manifest
