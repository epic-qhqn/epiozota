from __future__ import annotations

from typing import Any, Literal, Optional
from pydantic import BaseModel, Field


class ContentSegment(BaseModel):
    """Inline piece of content inside a paragraph, stem, option, or table cell."""
    kind: Literal["text", "math", "image", "tab", "br"]
    text: str = ""
    latex: str = ""
    image_id: Optional[str] = None
    image_url: Optional[str] = None
    is_ole: bool = False
    ole_prog_id: Optional[str] = None
    bold: bool = False
    italic: bool = False
    underline: bool = False
    highlight: Optional[str] = None
    color: Optional[str] = None
    shading: Optional[str] = None
    superscript: bool = False
    subscript: bool = False


class TableCellIR(BaseModel):
    text: str = ""
    segments: list[ContentSegment] = Field(default_factory=list)
    paragraphs: list[list[ContentSegment]] = Field(default_factory=list)
    colspan: int = 1
    rowspan: int = 1
    highlight: Optional[str] = None
    shading: Optional[str] = None
    has_underline: bool = False
    has_red_color: bool = False
    has_image: bool = False


class TableIR(BaseModel):
    block_id: str
    rows: list[list[TableCellIR]] = Field(default_factory=list)
    num_rows: int = 0
    num_cols: int = 0
    classification: Optional[str] = None  # OPTION_TABLE | TF_TABLE | STEM_LAYOUT_TABLE | DATA_TABLE | IGNORED_MATRIX | ANSWER_TABLE


class BlockIR(BaseModel):
    block_id: str
    kind: Literal["paragraph", "table"]
    text: str = ""
    segments: list[ContentSegment] = Field(default_factory=list)
    table: Optional[TableIR] = None
    has_numpr: bool = False
    num_id: Optional[str] = None
    ilvl: Optional[str] = None
    para_shading: Optional[str] = None
    page: Optional[int] = None


class MediaAsset(BaseModel):
    image_id: str
    filename: str
    ext: str
    mime_type: str
    rel_path: str  # relative to output media dir
    width: Optional[int] = None
    height: Optional[int] = None
    is_vector_legacy: bool = False  # wmf/emf
    ole_prog_id: Optional[str] = None
    needs_conversion: bool = False
    data_url: Optional[str] = None  # optional for direct preview in dev/tests


class ParsedRichTable(BaseModel):
    table_id: Optional[str] = None
    rows: list[list[dict[str, Any]]]  # { text, segments, colspan, rowspan }


class ParsedOption(BaseModel):
    key: str  # A, B, C, D...
    text: str = ""
    segments: list[ContentSegment] = Field(default_factory=list)
    is_correct: bool = False
    marker_reason: Optional[str] = None  # highlight:yellow | underline | color:FF0000 | asterisk | bold | answer_table


class ParsedSubItem(BaseModel):
    key: str  # a, b, c, d...
    text: str = ""
    segments: list[ContentSegment] = Field(default_factory=list)
    answer: Optional[bool] = None  # True=Đúng, False=Sai, None=chưa có
    marker_reason: Optional[str] = None


class ParsedQuestion(BaseModel):
    id: str
    global_index: int
    display_number: str
    cognitive_level: Optional[str] = None  # NB, TH, VD, VDC
    points: Optional[float] = None
    type: Literal["mcq", "true_false", "short_answer", "essay"]
    stem_text: str = ""
    stem_segments: list[ContentSegment] = Field(default_factory=list)
    stem_tables: list[ParsedRichTable] = Field(default_factory=list)
    options: list[ParsedOption] = Field(default_factory=list)
    sub_items: list[ParsedSubItem] = Field(default_factory=list)
    accepted_answers: list[str] = Field(default_factory=list)
    explanation_text: str = ""
    explanation_segments: list[ContentSegment] = Field(default_factory=list)
    source_block_ids: list[str] = Field(default_factory=list)
    confidence: float = 1.0
    warnings: list[str] = Field(default_factory=list)


class ParsedGroup(BaseModel):
    id: str
    title: str
    subtitle: str = ""
    passage_text: str = ""
    passage_segments: list[ContentSegment] = Field(default_factory=list)
    passage_tables: list[ParsedRichTable] = Field(default_factory=list)
    question_type_hint: Optional[str] = None
    questions: list[ParsedQuestion] = Field(default_factory=list)


class ParsedExamSection(BaseModel):
    """Represents a single logical exam inside a file (some files hold multiple exam codes)."""
    id: str
    title: str
    exam_code: Optional[str] = None
    groups: list[ParsedGroup] = Field(default_factory=list)
    question_count: int = 0
    answered_count: int = 0
    dsl_text: str = ""
    tables_manifest: dict[str, ParsedRichTable] = Field(default_factory=dict)


class PrecheckIssue(BaseModel):
    severity: Literal["info", "warning", "error"]
    code: str
    message: str
    suggestion: str = ""
    question_ids: list[str] = Field(default_factory=list)


class ParseResult(BaseModel):
    filename: str
    file_hash: str
    file_type: Literal["docx", "pdf", "xlsx"]
    detected_answer_mode: str = "none"  # highlight:yellow | underline | color | asterisk | answer_table | mixed | none
    has_het_marker: bool = False
    has_answer_section: bool = False
    skipped_preamble_blocks: int = 0
    total_tables: int = 0
    table_stats: dict[str, int] = Field(default_factory=dict)
    media: list[MediaAsset] = Field(default_factory=list)
    ole_summary: dict[str, int] = Field(default_factory=dict)
    exams: list[ParsedExamSection] = Field(default_factory=list)
    precheck_issues: list[PrecheckIssue] = Field(default_factory=list)
    guidance: list[str] = Field(default_factory=list)
    total_questions: int = 0
    total_answered: int = 0
    overall_confidence: float = 1.0
    used_ai: bool = False
    ai_tokens_used: int = 0
