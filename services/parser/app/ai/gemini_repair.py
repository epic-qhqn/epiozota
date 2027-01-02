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

from .model_resolver import resolve_models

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

    resp = httpx.post(url, params={"key": api_key}, json=body, timeout=30.0)
    resp.raise_for_status()
    data = resp.json()

    text = ""
    candidates = data.get("candidates", [])
    if candidates:
        c_parts = candidates[0].get("content", {}).get("parts", [])
        text = "".join(p.get("text", "") for p in c_parts)

    usage = data.get("usageMetadata", {})
    prompt_tokens = int(usage.get("promptTokenCount", 0))
    output_tokens = int(usage.get("candidatesTokenCount", 0))
    return text.strip(), prompt_tokens, output_tokens


def repair_question_text(raw_text: str) -> dict[str, Any]:
    """Repair a single messy/low-confidence question block into structured JSON."""
    api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if not api_key:
        raise ValueError("GEMINI_API_KEY chưa được cấu hình trong .env")

    resolved = resolve_models(api_key)
    model = resolved["text_model"]
    if not model:
        raise ValueError(resolved["error"] or "Không tìm thấy model Gemini phù hợp")

    ck = _cache_key("repair_q", raw_text, model)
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
        model=model,
        api_key=api_key,
        parts=[{"text": prompt}],
        response_mime_type="application/json",
    )
    parsed = json.loads(out_text)
    result = {
        "model": model,
        "data": parsed,
        "prompt_tokens": in_tok,
        "output_tokens": out_tok,
        "total_tokens": in_tok + out_tok,
        "cached": False,
    }
    _RESPONSE_CACHE[ck] = result
    return result


def ocr_image_to_latex(image_bytes: bytes, mime_type: str = "image/png") -> dict[str, Any]:
    """Convert a single formula/diagram snippet image to clean LaTeX/text."""
    api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if not api_key:
        raise ValueError("GEMINI_API_KEY chưa được cấu hình trong .env")

    resolved = resolve_models(api_key)
    model = resolved["vision_model"]
    if not model:
        raise ValueError(resolved["error"] or "Không tìm thấy model Gemini Vision phù hợp")

    b64 = base64.b64encode(image_bytes).decode("ascii")
    ck = _cache_key("ocr_img", b64[:128] + str(len(image_bytes)), model)
    if ck in _RESPONSE_CACHE:
        return {**_RESPONSE_CACHE[ck], "cached": True}

    prompt = (
        "Hãy chuyển công thức hoặc nội dung ngắn trong ảnh này sang LaTeX (nếu là công thức Toán/Lý/Hóa) "
        "hoặc văn bản thuần. CHỈ trả về kết quả trực tiếp, không giải thích dài dòng."
    )
    out_text, in_tok, out_tok = _call_generate_content(
        model=model,
        api_key=api_key,
        parts=[
            {"text": prompt},
            {"inline_data": {"mime_type": mime_type, "data": b64}},
        ],
    )
    result = {
        "model": model,
        "latex": out_text.strip(),
        "prompt_tokens": in_tok,
        "output_tokens": out_tok,
        "total_tokens": in_tok + out_tok,
        "cached": False,
    }
    _RESPONSE_CACHE[ck] = result
    return result
