"""FastAPI service for Epizota document parsing & optional quota-saving Gemini helpers."""
from __future__ import annotations

import hashlib
import os
from pathlib import Path
from typing import Optional

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

# Load repo root .env if present
_REPO_ROOT = Path(__file__).resolve().parents[3]
_ENV_FILE = _REPO_ROOT / ".env"
if _ENV_FILE.exists():
    load_dotenv(_ENV_FILE)

from .gemini_repair import ocr_image_to_latex, repair_question_text
from .model_resolver import resolve_models
from .ooxml_extractor import DocxExtractor
from .pdf_extractor import extract_pdf_blocks
from .rule_parser import parse_blocks_to_result
from .schemas import ParseResult, PrecheckIssue

app = FastAPI(title="Epizota Parser Service", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class RepairRequest(BaseModel):
    raw_text: str


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "service": "epizota-parser"}


@app.get("/ai/models")
def get_ai_models(refresh: bool = False) -> dict:
    return resolve_models(force_refresh=refresh)


@app.post("/parse", response_model=ParseResult)
async def parse_exam_file(
    file: UploadFile = File(...),
    media_out_dir: Optional[str] = Form(default=None),
    media_url_prefix: Optional[str] = Form(default=None),
    embed_small_png_data_url: bool = Form(default=False),
) -> ParseResult:
    filename = file.filename or "exam.docx"
    ext = os.path.splitext(filename)[1].lower()
    if ext not in (".docx", ".pdf"):
        raise HTTPException(
            status_code=400,
            detail=f"Định dạng {ext or 'không rõ'} chưa hỗ trợ. Hiện hỗ trợ .docx và .pdf.",
        )

    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="File rỗng.")
    file_hash = hashlib.sha256(raw).hexdigest()

    if ext == ".docx":
        try:
            extractor = DocxExtractor(
                file_bytes=raw,
                media_out_dir=media_out_dir,
                media_url_prefix=media_url_prefix,
                embed_small_png_data_url=embed_small_png_data_url,
            )
            blocks, media, ole_summary = extractor.extract()
        except Exception as exc:
            raise HTTPException(status_code=422, detail=f"Không đọc được file .docx: {exc}") from exc

        return parse_blocks_to_result(
            blocks=blocks,
            filename=filename,
            file_hash=file_hash,
            file_type="docx",
            media=media,
            ole_summary=ole_summary,
        )

    # PDF path
    try:
        blocks, media, is_scanned = extract_pdf_blocks(
            file_bytes=raw,
            media_out_dir=media_out_dir,
            media_url_prefix=media_url_prefix,
        )
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"Không đọc được file .pdf: {exc}") from exc

    result = parse_blocks_to_result(
        blocks=blocks,
        filename=filename,
        file_hash=file_hash,
        file_type="pdf",
        media=media,
        ole_summary={},
    )
    if is_scanned:
        result.precheck_issues.insert(
            0,
            PrecheckIssue(
                severity="error",
                code="PDF_SCANNED_DETECTED",
                message="File PDF này có vẻ là bản scan/ảnh (rất ít văn bản selectable).",
                suggestion="Bạn nên dùng file Word (.docx) gốc nếu có, hoặc chuyển từng trang/câu quan trọng bằng AI OCR.",
            ),
        )
        result.guidance.insert(0, "PDF scan không có lớp text chuẩn — cần OCR hoặc dùng bản .docx gốc.")
    return result


@app.post("/ai/repair-block")
def ai_repair_block(req: RepairRequest) -> dict:
    if not req.raw_text.strip():
        raise HTTPException(status_code=400, detail="raw_text trống.")
    if len(req.raw_text) > 6000:
        raise HTTPException(status_code=400, detail="Mỗi lần chỉ gửi tối đa 6000 ký tự để tiết kiệm quota.")
    try:
        return repair_question_text(req.raw_text)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/ai/ocr-image")
async def ai_ocr_image(file: UploadFile = File(...)) -> dict:
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Ảnh rỗng.")
    if len(raw) > 5 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Ảnh quá lớn (tối đa 5MB).")
    mime = file.content_type or "image/png"
    try:
        return ocr_image_to_latex(raw, mime_type=mime)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
