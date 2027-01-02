"""Tests for per-user Gemini API key scanner and strict BYOK repair."""
from __future__ import annotations

from unittest.mock import MagicMock, patch

import httpx
import pytest

from app.ai.gemini_repair import explain_question_text, repair_question_text
from app.ai.model_resolver import scan_api_key


def _mock_response(status_code: int, payload: dict) -> MagicMock:
    req = httpx.Request("GET", "https://generativelanguage.googleapis.com/v1beta/models")
    resp = MagicMock(spec=httpx.Response)
    resp.status_code = status_code
    resp.json.return_value = payload
    if status_code >= 400:
        resp.raise_for_status.side_effect = httpx.HTTPStatusError(
            f"HTTP {status_code} for url https://generativelanguage.googleapis.com/v1beta/models?key=SECRET_KEY_123",
            request=req,
            response=httpx.Response(status_code, request=req),
        )
    else:
        resp.raise_for_status.return_value = None
    return resp


def test_scan_api_key_empty():
    res = scan_api_key("   ")
    assert res["valid"] is False
    assert res["available"] == []
    assert res["default_model"] is None


def test_scan_api_key_orders_lowest_model_first():
    fake_payload = {
        "models": [
            {
                "name": "models/gemini-2.5-pro",
                "displayName": "Gemini 2.5 Pro",
                "supportedGenerationMethods": ["generateContent"],
                "inputTokenLimit": 1000000,
                "outputTokenLimit": 65536,
            },
            {
                "name": "models/gemini-2.5-flash",
                "displayName": "Gemini 2.5 Flash",
                "supportedGenerationMethods": ["generateContent"],
                "inputTokenLimit": 1000000,
                "outputTokenLimit": 65536,
            },
            {
                "name": "models/gemini-2.5-flash-lite",
                "displayName": "Gemini 2.5 Flash-Lite",
                "supportedGenerationMethods": ["generateContent"],
                "inputTokenLimit": 1000000,
                "outputTokenLimit": 65536,
            },
            {
                "name": "models/text-embedding-004",
                "displayName": "Embedding",
                "supportedGenerationMethods": ["embedContent"],
            },
            {
                "name": "models/gemini-2.5-flash-tts",
                "displayName": "TTS",
                "supportedGenerationMethods": ["generateContent"],
            },
        ]
    }
    with patch("app.ai.model_resolver.httpx.get", return_value=_mock_response(200, fake_payload)):
        res = scan_api_key("AIzaFAKEKEY1234567890")
    assert res["valid"] is True
    assert res["default_model"] == "gemini-2.5-flash-lite"
    ids = [m["id"] for m in res["available"]]
    assert ids == ["gemini-2.5-flash-lite", "gemini-2.5-flash", "gemini-2.5-pro"]
    assert res["available"][0]["is_lowest"] is True
    assert res["available"][0]["tier"] == "lowest"
    assert res["available"][1]["is_lowest"] is False
    assert res["available"][2]["tier"] == "pro"


def test_scan_api_key_invalid_does_not_leak_secret():
    secret = "AIzaSECRET_SHOULD_NOT_LEAK_99999"
    with patch("app.ai.model_resolver.httpx.get", return_value=_mock_response(403, {})):
        res = scan_api_key(secret)
    assert res["valid"] is False
    assert secret not in (res["error"] or "")
    assert "key=" not in (res["error"] or "").lower()


def test_repair_requires_user_key_even_if_env_set(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "ENV_KEY_SHOULD_NOT_BE_USED")
    with pytest.raises(ValueError, match="Gemini API Key"):
        repair_question_text("Cau 1: 1+1=?", api_key=None, require_user_key=True)


def test_explain_requires_user_key_even_if_env_set(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "ENV_KEY_SHOULD_NOT_BE_USED")
    with pytest.raises(ValueError, match="Gemini API Key"):
        explain_question_text("Cau 1: 1+1=?", api_key=None, require_user_key=True)
