"""FastAPI service for Epiozota document parsing & optional quota-saving Gemini helpers."""
from __future__ import annotations

import hashlib
import os
from pathlib import Path
from typing import Optional

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

# Load repo root .env if present
_REPO_ROOT = Path(__file__).resolve().parents[3]
_ENV_FILE = _REPO_ROOT / ".env"
if _ENV_FILE.exists():
    load_dotenv(_ENV_FILE)

from .ai.gemini_repair import explain_question_text, ocr_image_to_latex, repair_question_text
from .ai.model_resolver import resolve_models, scan_api_key
from .exporters.docx_exporter import ExportDocxRequest, export_shuffled_papers
from .extractors.ooxml_extractor import DocxExtractor
from .extractors.pdf_extractor import extract_pdf_blocks
from .extractors.xlsx_extractor import parse_xlsx_exam, PrecheckIssue
from .parser.rule_parser import parse_blocks_to_result
from .schemas import ParseResult

app = FastAPI(title="Epiozota Parser Service", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class RepairRequest(BaseModel):
    raw_text: str
    api_key: Optional[str] = None
    model: Optional[str] = None
    mode: Optional[str] = "repair"


class ScanKeyRequest(BaseModel):
    api_key: str


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "service": "epiozota-parser"}


@app.get("/ai/models")
def get_ai_models(refresh: bool = False) -> dict:
    return resolve_models(force_refresh=refresh)


@app.post("/ai/scan-key")
def post_ai_scan_key(req: ScanKeyRequest) -> dict:
    return scan_api_key(req.api_key)


@app.post("/parse", response_model=ParseResult)
async def parse_exam_file(
    file: UploadFile = File(...),
    media_out_dir: Optional[str] = Form(default=None),
    media_url_prefix: Optional[str] = Form(default=None),
    embed_small_png_data_url: bool = Form(default=False),
) -> ParseResult:
    filename = file.filename or "exam.docx"
    ext = os.path.splitext(filename)[1].lower()
    if ext not in (".docx", ".pdf", ".xlsx"):
        raise HTTPException(
            status_code=400,
            detail=f"Định dạng {ext or 'không rõ'} chưa hỗ trợ. Hiện hỗ trợ .docx, .pdf và .xlsx.",
        )

    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="File rỗng.")
    file_hash = hashlib.sha256(raw).hexdigest()

    if ext == ".xlsx":
        try:
            return parse_xlsx_exam(raw, filename)
        except Exception as exc:
            raise HTTPException(status_code=422, detail=f"Không đọc được file .xlsx: {exc}") from exc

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
        result.guidance.insert(0, "PDF scan không có lớp text chuẩn - cần OCR hoặc dùng bản .docx gốc.")
    return result


@app.post("/ai/repair-block")
def ai_repair_block(req: RepairRequest) -> dict:
    if not req.raw_text.strip():
        raise HTTPException(status_code=400, detail="raw_text trống.")
    if len(req.raw_text) > 6000:
        raise HTTPException(status_code=400, detail="Mỗi lần chỉ gửi tối đa 6000 ký tự để tiết kiệm quota.")
    if not (req.api_key or "").strip():
        raise HTTPException(status_code=400, detail="Thiếu Gemini API Key cá nhân.")
    try:
        if req.mode == "explain":
            return explain_question_text(
                req.raw_text,
                api_key=req.api_key,
                model=req.model,
                require_user_key=True,
            )
        return repair_question_text(
            req.raw_text,
            api_key=req.api_key,
            model=req.model,
            require_user_key=True,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from None
    except Exception:
        raise HTTPException(status_code=500, detail="AI chuẩn hóa câu hỏi thất bại.") from None


@app.post("/ai/ocr-image")
async def ai_ocr_image(
    file: UploadFile = File(...),
    api_key: Optional[str] = Form(default=None),
    model: Optional[str] = Form(default=None),
) -> dict:
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Ảnh rỗng.")
    if len(raw) > 5 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Ảnh quá lớn (tối đa 5MB).")
    if not (api_key or "").strip():
        raise HTTPException(status_code=400, detail="Thiếu Gemini API Key cá nhân.")
    mime = file.content_type or "image/png"
    try:
        return ocr_image_to_latex(
            raw,
            mime_type=mime,
            api_key=api_key,
            model=model,
            require_user_key=True,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from None
    except Exception:
        raise HTTPException(status_code=500, detail="AI OCR ảnh thất bại.") from None


@app.post("/export-docx")
def export_docx_endpoint(req: ExportDocxRequest) -> Response:
    if not req.papers:
        raise HTTPException(status_code=400, detail="Danh sách mã đề trống.")
    if len(req.papers) > 30:
        raise HTTPException(status_code=400, detail="Tối đa 30 mã đề mỗi lần xuất.")
    try:
        data, media_type, filename = export_shuffled_papers(req)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Không thể xuất file Word: {exc}") from exc
    return Response(
        content=data,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
