"""Dynamic Gemini model resolver: scans available models for the configured API key
and automatically selects the lowest/cheapest capable model to maximize quota savings.
"""
from __future__ import annotations

import os
import re
import time
from typing import Optional

import httpx

_EXCLUDED_TOKENS = (
    "tts",
    "image",
    "transcribe",
    "robotics",
    "computer-use",
    "lyria",
    "nano-banana",
    "antigravity",
    "audio",
    "embedding",
)

_CACHE: dict = {"ts": 0.0, "models": [], "text_model": None, "vision_model": None}
_CACHE_TTL_SECONDS = 12 * 3600


def _score_low_cost_model(model_id: str, require_vision: bool = False) -> tuple[int, str]:
    """Lower tuple = preferred (cheapest/lowest tier that still parses reliably)."""
    m = model_id.lower()
    # Strong preference for flash-lite variants (lowest quota & cost while strong at JSON extraction)
    if "flash-lite" in m:
        # Prefer stable non-preview, lowest generation first (e.g. 2.5-flash-lite before 3.x-flash-lite)
        is_preview = 1 if "preview" in m else 0
        is_latest = 2 if "latest" in m else 0
        ver_match = re.search(r"gemini-(\d+(?:\.\d+)?)", m)
        ver = float(ver_match.group(1)) if ver_match else 99.0
        return (10 + is_preview + is_latest, f"{ver:05.2f}-{m}")

    if not require_vision and m.startswith("gemma-"):
        # Gemma instruction-tuned models are great ultra-low-cost text fallbacks
        return (30, m)

    if "flash" in m and "omni" not in m:
        is_preview = 1 if "preview" in m else 0
        is_latest = 2 if "latest" in m else 0
        ver_match = re.search(r"gemini-(\d+(?:\.\d+)?)", m)
        ver = float(ver_match.group(1)) if ver_match else 99.0
        return (40 + is_preview + is_latest, f"{ver:05.2f}-{m}")

    if "pro" in m:
        return (90, m)

    return (100, m)


def _is_usable_model(model_id: str, methods: list[str]) -> bool:
    if "generateContent" not in methods:
        return False
    low = model_id.lower()
    if any(tok in low for tok in _EXCLUDED_TOKENS):
        return False
    return low.startswith("gemini-") or low.startswith("gemma-")


def resolve_models(api_key: Optional[str] = None, force_refresh: bool = False) -> dict:
    """Return dict: { available, text_model, vision_model, override_text, override_vision, error }."""
    key = (api_key or os.getenv("GEMINI_API_KEY") or "").strip()
    override_text = (os.getenv("GEMINI_TEXT_MODEL") or "").strip() or None
    override_vision = (os.getenv("GEMINI_VISION_MODEL") or "").strip() or None

    if not key:
        return {
            "available": [],
            "text_model": override_text,
            "vision_model": override_vision,
            "error": "GEMINI_API_KEY is not configured",
        }

    now = time.time()
    if not force_refresh and _CACHE["models"] and (now - _CACHE["ts"]) < _CACHE_TTL_SECONDS:
        return {
            "available": _CACHE["models"],
            "text_model": override_text or _CACHE["text_model"],
            "vision_model": override_vision or _CACHE["vision_model"],
            "error": None,
        }

    url = "https://generativelanguage.googleapis.com/v1beta/models"
    try:
        resp = httpx.get(url, params={"key": key}, timeout=15.0)
        resp.raise_for_status()
        data = resp.json()
    except Exception as exc:
        return {
            "available": _CACHE["models"],
            "text_model": override_text or _CACHE["text_model"],
            "vision_model": override_vision or _CACHE["vision_model"],
            "error": f"Failed to list models: {type(exc).__name__}",
        }

    usable: list[dict] = []
    for item in data.get("models", []):
        raw_name = item.get("name", "")
        mid = raw_name.split("/", 1)[-1] if "/" in raw_name else raw_name
        methods = item.get("supportedGenerationMethods", [])
        if _is_usable_model(mid, methods):
            usable.append({
                "id": mid,
                "display_name": item.get("displayName", mid),
                "input_token_limit": item.get("inputTokenLimit"),
                "output_token_limit": item.get("outputTokenLimit"),
            })

    text_candidates = sorted(usable, key=lambda x: _score_low_cost_model(x["id"], require_vision=False))
    vision_candidates = sorted(
        [x for x in usable if x["id"].lower().startswith("gemini-")],
        key=lambda x: _score_low_cost_model(x["id"], require_vision=True),
    )

    best_text = text_candidates[0]["id"] if text_candidates else None
    best_vision = vision_candidates[0]["id"] if vision_candidates else best_text

    _CACHE["ts"] = now
    _CACHE["models"] = usable
    _CACHE["text_model"] = best_text
    _CACHE["vision_model"] = best_vision

    return {
        "available": usable,
        "text_model": override_text or best_text,
        "vision_model": override_vision or best_vision,
        "error": None,
    }
