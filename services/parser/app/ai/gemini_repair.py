"""Minimal, quota-saving Gemini API client for targeted repairs & single-image OCR.

Strict quota guardrails:
- Never called automatically during normal Tier 1 parsing.
- Only operates on a single flagged question snippet or single image.
- Caches responses by SHA-256 hash so identical requests cost zero extra quota.
- Returns exact token usage so the web app can log consumption per user.
"""
from __future__ import annotations

import base64
import hashlib
import json
import os
from typing import Any, Optional

import httpx

from .model_resolver import resolve_models, scan_api_key

_RESPONSE_CACHE: dict[str, dict[str, Any]] = {}


def _cache_key(kind: str, payload: str, model: str) -> str:
    return hashlib.sha256(f"{kind}:{model}:{payload}".encode("utf-8")).hexdigest()


def _call_generate_content(
    model: str,
    api_key: str,
    parts: list[dict[str, Any]],
    response_mime_type: Optional[str] = None,
) -> tuple[str, int, int]:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    body: dict[str, Any] = {
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": {
            "temperature": 0.1,
            "maxOutputTokens": 1024,
        },
    }
    if response_mime_type:
        body["generationConfig"]["responseMimeType"] = response_mime_type

    try:
        resp = httpx.post(url, params={"key": api_key}, json=body, timeout=30.0)
        resp.raise_for_status()
        data = resp.json()
    except httpx.HTTPStatusError as exc:
        code = exc.response.status_code
        if code in (400, 401, 403):
            raise ValueError("Gemini API Key không hợp lệ hoặc bị từ chối quyền truy cập.") from None
        if code == 404:
            raise ValueError(f"Model '{model}' không khả dụng với API key này.") from None
        if code == 429:
            raise ValueError("API key đã vượt hạn mức (429). Vui lòng thử lại sau.") from None
        raise ValueError(f"Máy chủ Google Gemini trả về lỗi HTTP {code}.") from None
    except httpx.RequestError:
        raise ValueError("Không kết nối được máy chủ Google Gemini.") from None

    text = ""
    candidates = data.get("candidates", [])
    if candidates:
        c_parts = candidates[0].get("content", {}).get("parts", [])
        text = "".join(p.get("text", "") for p in c_parts)

    usage = data.get("usageMetadata", {})
    prompt_tokens = int(usage.get("promptTokenCount", 0))
    output_tokens = int(usage.get("candidatesTokenCount", 0))
    return text.strip(), prompt_tokens, output_tokens


def repair_question_text(
    raw_text: str,
    api_key: Optional[str] = None,
    model: Optional[str] = None,
    require_user_key: bool = True,
) -> dict[str, Any]:
    """Repair a single messy/low-confidence question block into structured JSON."""
    key = (api_key or ("" if require_user_key else (os.getenv("GEMINI_API_KEY") or ""))).strip()
    if not key:
        raise ValueError("Vui lòng cấu hình Gemini API Key cá nhân trong phần Tài khoản.")

    chosen_model = (model or "").strip()
    if not chosen_model:
        scanned = scan_api_key(key) if require_user_key else resolve_models(key)
        chosen_model = scanned.get("default_model") or scanned.get("text_model") or ""
        if not chosen_model:
            raise ValueError(scanned.get("error") or "Không tìm thấy model Gemini phù hợp.")

    ck = _cache_key("repair_q", raw_text, chosen_model)
    if ck in _RESPONSE_CACHE:
        return {**_RESPONSE_CACHE[ck], "cached": True}

    prompt = (
        "Bạn là bộ chuẩn hóa 1 câu hỏi đề thi Việt Nam sang JSON. Chỉ tách từ văn bản đầu vào, KHÔNG bịa thêm nội dung.\n"
        "Trả đúng JSON object với schema:\n"
        '{"type":"mcq|true_false|short_answer|essay","stem":"...","options":[{"key":"A","text":"...","is_correct":false}],'
        '"sub_items":[{"key":"a","text":"...","answer":null}],"accepted_answers":[],"explanation":""}\n'
        "Văn bản câu hỏi:\n"
        f"{raw_text}"
    )

    out_text, in_tok, out_tok = _call_generate_content(
        model=chosen_model,
        api_key=key,
        parts=[{"text": prompt}],
        response_mime_type="application/json",
    )
    parsed = json.loads(out_text)
    result = {
        "model": chosen_model,
        "data": parsed,
        "prompt_tokens": in_tok,
        "output_tokens": out_tok,
        "total_tokens": in_tok + out_tok,
        "cached": False,
    }
    _RESPONSE_CACHE[ck] = result
    return result


def explain_question_text(
    raw_text: str,
    api_key: Optional[str] = None,
    model: Optional[str] = None,
    require_user_key: bool = True,
) -> dict[str, Any]:
    """Generate a concise Vietnamese explanation for a single exam question."""
    key = (api_key or ("" if require_user_key else (os.getenv("GEMINI_API_KEY") or ""))).strip()
    if not key:
        raise ValueError("Vui lòng cấu hình Gemini API Key cá nhân trong phần Tài khoản.")

    chosen_model = (model or "").strip()
    if not chosen_model:
        scanned = scan_api_key(key) if require_user_key else resolve_models(key)
        chosen_model = scanned.get("default_model") or scanned.get("text_model") or ""
        if not chosen_model:
            raise ValueError(scanned.get("error") or "Không tìm thấy model Gemini phù hợp.")

    ck = _cache_key("explain_q", raw_text, chosen_model)
    if ck in _RESPONSE_CACHE:
        return {**_RESPONSE_CACHE[ck], "cached": True}

    prompt = (
        "Hãy viết lời giải ngắn gọn, rõ ràng (tối đa 4 câu) bằng tiếng Việt cho câu hỏi sau. "
        "CHỈ trả về nội dung lời giải, không lặp lại đề bài.\n\n"
        f"{raw_text}"
    )

    out_text, in_tok, out_tok = _call_generate_content(
        model=chosen_model,
        api_key=key,
        parts=[{"text": prompt}],
    )
    result = {
        "model": chosen_model,
        "explanation": out_text.strip(),
        "prompt_tokens": in_tok,
        "output_tokens": out_tok,
        "total_tokens": in_tok + out_tok,
        "cached": False,
    }
    _RESPONSE_CACHE[ck] = result
    return result


def ocr_image_to_latex(
    image_bytes: bytes,
    mime_type: str = "image/png",
    api_key: Optional[str] = None,
    model: Optional[str] = None,
    require_user_key: bool = True,
) -> dict[str, Any]:
    """Convert a single formula/diagram snippet image to clean LaTeX/text."""
    key = (api_key or ("" if require_user_key else (os.getenv("GEMINI_API_KEY") or ""))).strip()
    if not key:
        raise ValueError("Vui lòng cấu hình Gemini API Key cá nhân trong phần Tài khoản.")

    chosen_model = (model or "").strip()
    if not chosen_model:
        scanned = scan_api_key(key) if require_user_key else resolve_models(key)
        chosen_model = scanned.get("vision_model") or scanned.get("default_model") or ""
        if not chosen_model:
            raise ValueError(scanned.get("error") or "Không tìm thấy model Gemini Vision phù hợp.")

    b64 = base64.b64encode(image_bytes).decode("ascii")
    ck = _cache_key("ocr_img", b64[:128] + str(len(image_bytes)), chosen_model)
    if ck in _RESPONSE_CACHE:
        return {**_RESPONSE_CACHE[ck], "cached": True}

    prompt = (
        "Hãy chuyển công thức hoặc nội dung ngắn trong ảnh này sang LaTeX (nếu là công thức Toán/Lý/Hóa) "
        "hoặc văn bản thuần. CHỈ trả về kết quả trực tiếp, không giải thích dài dòng."
    )
    out_text, in_tok, out_tok = _call_generate_content(
        model=chosen_model,
        api_key=key,
        parts=[
            {"text": prompt},
            {"inline_data": {"mime_type": mime_type, "data": b64}},
        ],
    )
    result = {
        "model": chosen_model,
        "latex": out_text.strip(),
        "prompt_tokens": in_tok,
        "output_tokens": out_tok,
        "total_tokens": in_tok + out_tok,
        "cached": False,
    }
    _RESPONSE_CACHE[ck] = result
    return result
