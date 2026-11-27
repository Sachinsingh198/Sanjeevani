"""
100% Independent OpenRouter API Infrastructure for Sanjeevani AI Care.

STRICT ISOLATION GUARANTEES:
- NEVER imports app.config.settings or reads GROQ_API_KEY, GEMINI_API_KEY, or SARVAM_API_KEY.
- NEVER imports or wraps app.agents, app.api.chat, or any chatbot service.
- Uses ONLY user-supplied OpenRouter credentials (encrypted at rest with Fernet)
  or optional AI_CARE_OPENROUTER_API_KEY environment override.
- Masks API keys before returning state and NEVER logs/exposes raw keys in errors or URLs.
"""
import json
import os
import re
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

import httpx
from cryptography.fernet import Fernet, InvalidToken

OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1"
DEFAULT_OPENROUTER_MODEL = "openai/gpt-4o-mini"

CURATED_OPENROUTER_MODELS: List[Dict[str, Any]] = [
    {
        "id": "openai/gpt-4o-mini",
        "name": "OpenAI GPT-4o mini",
        "provider": "OpenAI via OpenRouter",
        "pricing_tier": "low-cost",
        "context_length": 128000,
        "capabilities": {
            "vision": True,
            "tools": True,
            "structured_output": True,
            "audio": False,
        },
        "recommended_for": "Best balanced model for Document Intelligence (vision + JSON), Voice-to-Action tool planning, and Care Coordination.",
    },
    {
        "id": "google/gemini-2.0-flash-001",
        "name": "Google Gemini 2.0 Flash",
        "provider": "Google via OpenRouter",
        "pricing_tier": "low-cost",
        "context_length": 1000000,
        "capabilities": {
            "vision": True,
            "tools": True,
            "structured_output": True,
            "audio": True,
        },
        "recommended_for": "Multimodal model supporting document images, structured outputs, tool calling, and uploaded audio clips.",
    },
    {
        "id": "anthropic/claude-3.5-haiku",
        "name": "Anthropic Claude 3.5 Haiku",
        "provider": "Anthropic via OpenRouter",
        "pricing_tier": "low-cost",
        "context_length": 200000,
        "capabilities": {
            "vision": False,
            "tools": True,
            "structured_output": True,
            "audio": False,
        },
        "recommended_for": "Fast text reasoning and goal decomposition; pairs with local RapidOCR/PDF text for documents.",
    },
    {
        "id": "meta-llama/llama-3.3-70b-instruct:free",
        "name": "Meta Llama 3.3 70B Instruct (Free)",
        "provider": "Meta via OpenRouter",
        "pricing_tier": "free",
        "context_length": 128000,
        "capabilities": {
            "vision": False,
            "tools": True,
            "structured_output": False,
            "audio": False,
        },
        "recommended_for": "Free tier reasoning & goal extraction using deterministic OCR/PDF text (automatic JSON extraction fallback).",
    },
    {
        "id": "google/gemma-3-27b-it:free",
        "name": "Google Gemma 3 27B IT (Free)",
        "provider": "Google via OpenRouter",
        "pricing_tier": "free",
        "context_length": 96000,
        "capabilities": {
            "vision": True,
            "tools": False,
            "structured_output": False,
            "audio": False,
        },
        "recommended_for": "Free vision-capable model for scanned documents (uses prompt JSON extraction & local tool gating).",
    },
    {
        "id": "qwen/qwen2.5-vl-72b-instruct",
        "name": "Qwen 2.5 VL 72B Instruct",
        "provider": "Qwen via OpenRouter",
        "pricing_tier": "moderate",
        "context_length": 32768,
        "capabilities": {
            "vision": True,
            "tools": False,
            "structured_output": False,
            "audio": False,
        },
        "recommended_for": "High-accuracy medical form & lab table vision interpretation.",
    },
]


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _fernet_instance(db_path: str) -> Fernet:
    """
    Loads an isolated encryption key exclusively for Sanjeevani AI Care API key storage.
    Uses AI_CARE_ENCRYPTION_KEY env var if set, otherwise an isolated key file adjacent to care_agent.db.
    """
    env_key = (os.getenv("AI_CARE_ENCRYPTION_KEY") or "").strip()
    if env_key:
        try:
            return Fernet(env_key.encode("utf-8"))
        except Exception:
            pass

    key_dir = os.path.dirname(os.path.abspath(db_path))
    key_file = os.path.join(key_dir, ".ai_care_secret.key")
    if os.path.exists(key_file):
        with open(key_file, "rb") as fh:
            raw_key = fh.read().strip()
        if raw_key:
            try:
                return Fernet(raw_key)
            except Exception:
                pass

    os.makedirs(key_dir, exist_ok=True)
    new_key = Fernet.generate_key()
    with open(key_file, "wb") as fh:
        fh.write(new_key)
    try:
        os.chmod(key_file, 0o600)
    except Exception:
        pass
    return Fernet(new_key)


def mask_openrouter_key(raw_key: Optional[str]) -> str:
    key = (raw_key or "").strip()
    if not key:
        return ""
    if len(key) <= 10:
        return "sk-or-••••"
    prefix = key[:9] if key.startswith("sk-or-") else key[:4]
    return f"{prefix}••••{key[-4:]}"


def validate_key_format(raw_key: str) -> Optional[str]:
    key = (raw_key or "").strip()
    if not key:
        return "OpenRouter API key cannot be empty."
    if any(ch.isspace() for ch in key):
        return "OpenRouter API key must not contain whitespace."
    if len(key) < 16:
        return "OpenRouter API key looks too short. Paste the full key starting with 'sk-or-v1-...'."
    lowered = key.lower()
    if any(placeholder in lowered for placeholder in ("your_key", "changeme", "example", "placeholder")):
        return "Please enter your real OpenRouter API key rather than a placeholder string."
    return None


def get_model_capabilities(model_id: str) -> Dict[str, Any]:
    clean = (model_id or DEFAULT_OPENROUTER_MODEL).strip()
    for item in CURATED_OPENROUTER_MODELS:
        if item["id"] == clean:
            return {
                "model": clean,
                "name": item["name"],
                "known_in_catalog": True,
                "pricing_tier": item["pricing_tier"],
                "context_length": item["context_length"],
                **item["capabilities"],
            }

    # Conservative defaults for user-entered custom OpenRouter model slugs
    lowered = clean.lower()
    inferred_vision = any(tok in lowered for tok in ("vl", "vision", "gpt-4o", "gemini-2", "gemini-1.5", "claude-3.5-sonnet", "claude-3.7", "gemma-3"))
    inferred_audio = "gemini-2" in lowered or "audio" in lowered
    inferred_tools = any(tok in lowered for tok in ("gpt-4", "claude-3", "gemini", "llama-3.3", "mistral"))
    inferred_json = any(tok in lowered for tok in ("gpt-4", "gemini", "claude-3"))
    return {
        "model": clean,
        "name": clean,
        "known_in_catalog": False,
        "pricing_tier": "free" if clean.endswith(":free") else "custom",
        "context_length": 64000,
        "vision": inferred_vision,
        "tools": inferred_tools,
        "structured_output": inferred_json,
        "audio": inferred_audio,
    }


def _safe_error_text(exc: Exception, raw_key: str = "") -> str:
    msg = str(exc) or type(exc).__name__
    if raw_key:
        msg = msg.replace(raw_key, "[REDACTED_KEY]")
    msg = re.sub(r"sk-or-[a-zA-Z0-9_-]+", "[REDACTED_KEY]", msg)
    return msg[:300]


class OpenRouterService:
    """
    Isolated OpenRouter gateway used exclusively by Sanjeevani AI Care.
    Stores API keys encrypted in care_agent.db and never leaks keys or falls back to existing chatbot keys.
    """

    def __init__(self, storage: Any):
        self.storage = storage
        self.base_url = OPENROUTER_BASE_URL

    def _decrypt_stored_key(self, encrypted_blob: Optional[str]) -> str:
        if not encrypted_blob:
            return ""
        try:
            f = _fernet_instance(self.storage.db_path)
            return f.decrypt(encrypted_blob.encode("utf-8")).decode("utf-8")
        except (InvalidToken, Exception):
            return ""

    def _encrypt_key(self, raw_key: str) -> str:
        f = _fernet_instance(self.storage.db_path)
        return f.encrypt(raw_key.strip().encode("utf-8")).decode("utf-8")

    def _resolve_active_credentials(self) -> Dict[str, Any]:
        stored = self.storage.get_openrouter_config()
        env_key = (os.getenv("AI_CARE_OPENROUTER_API_KEY") or "").strip()
        stored_key = self._decrypt_stored_key(stored.get("encrypted_api_key")) if stored else ""

        active_key = stored_key or env_key
        key_source = "user_encrypted_db" if stored_key else ("ai_care_env" if env_key else "none")
        selected_model = (stored.get("selected_model") if stored else None) or DEFAULT_OPENROUTER_MODEL

        return {
            "api_key": active_key,
            "key_source": key_source,
            "selected_model": selected_model,
            "stored_record": stored,
        }

    def get_public_status(self) -> Dict[str, Any]:
        creds = self._resolve_active_credentials()
        has_key = bool(creds["api_key"])
        stored = creds.get("stored_record") or {}
        caps = get_model_capabilities(creds["selected_model"])
        return {
            "provider": "openrouter",
            "exclusive_provider": True,
            "isolated_from_main_app": True,
            "configured": has_key,
            "key_source": creds["key_source"],
            "masked_key": mask_openrouter_key(creds["api_key"]) if has_key else "",
            "selected_model": creds["selected_model"],
            "model_capabilities": caps,
            "last_test_status": stored.get("last_test_status"),
            "last_test_message": stored.get("last_test_message"),
            "last_tested_at": stored.get("last_tested_at"),
            "storage_security_disclosure": (
                "Your OpenRouter key is stored server-side inside Sanjeevani AI Care's isolated database "
                "using Fernet symmetric encryption, never written to frontend URLs/logs, and never shared with the clinical chatbot."
            ),
        }

    def save_config(self, api_key: Optional[str] = None, selected_model: Optional[str] = None) -> Dict[str, Any]:
        existing = self.storage.get_openrouter_config() or {}
        next_model = (selected_model or existing.get("selected_model") or DEFAULT_OPENROUTER_MODEL).strip()
        if not next_model or len(next_model) > 120:
            raise ValueError("Invalid OpenRouter model identifier.")

        encrypted_blob = existing.get("encrypted_api_key")
        masked = existing.get("masked_key") or ""

        if api_key is not None:
            fmt_err = validate_key_format(api_key)
            if fmt_err:
                raise ValueError(fmt_err)
            clean_key = api_key.strip()
            encrypted_blob = self._encrypt_key(clean_key)
            masked = mask_openrouter_key(clean_key)

        caps = get_model_capabilities(next_model)
        self.storage.upsert_openrouter_config(
            encrypted_api_key=encrypted_blob,
            masked_key=masked,
            selected_model=next_model,
            model_caps=caps,
        )
        return self.get_public_status()

    def remove_key(self) -> Dict[str, Any]:
        existing = self.storage.get_openrouter_config() or {}
        selected_model = existing.get("selected_model") or DEFAULT_OPENROUTER_MODEL
        self.storage.upsert_openrouter_config(
            encrypted_api_key=None,
            masked_key="",
            selected_model=selected_model,
            model_caps=get_model_capabilities(selected_model),
            last_test_status="removed",
            last_test_message="OpenRouter API key removed cleanly.",
            last_tested_at=_utc_now(),
        )
        return self.get_public_status()

    def test_connection(
        self,
        api_key_override: Optional[str] = None,
        selected_model: Optional[str] = None,
    ) -> Dict[str, Any]:
        creds = self._resolve_active_credentials()
        raw_key = (api_key_override.strip() if api_key_override else creds["api_key"])
        model_id = (selected_model or creds["selected_model"] or DEFAULT_OPENROUTER_MODEL).strip()

        if not raw_key:
            return {
                "ok": False,
                "status": "missing_key",
                "message": "No OpenRouter API key is configured. Enter your OpenRouter key to enable live AI Care reasoning.",
                "model": model_id,
                "capabilities": get_model_capabilities(model_id),
            }

        fmt_err = validate_key_format(raw_key)
        if fmt_err:
            return {
                "ok": False,
                "status": "invalid_format",
                "message": fmt_err,
                "model": model_id,
                "capabilities": get_model_capabilities(model_id),
            }

        headers = {
            "Authorization": f"Bearer {raw_key}",
            "HTTP-Referer": "http://localhost:5173",
            "X-Title": "Sanjeevani AI Care",
        }

        try:
            with httpx.Client(timeout=12.0) as client:
                resp = client.get(f"{self.base_url}/auth/key", headers=headers)
                if resp.status_code in (401, 403):
                    msg = f"OpenRouter rejected the API key (HTTP {resp.status_code}). Check if the key is invalid or revoked."
                    self._record_test_outcome("invalid_key", msg)
                    return {"ok": False, "status": "invalid_key", "http_status": resp.status_code, "message": msg, "model": model_id}
                if resp.status_code == 429:
                    msg = "OpenRouter reported rate limit / quota exceeded (HTTP 429). Wait briefly or choose a free model."
                    self._record_test_outcome("rate_limited", msg)
                    return {"ok": False, "status": "rate_limited", "http_status": 429, "message": msg, "model": model_id}
                if resp.status_code >= 400:
                    msg = f"OpenRouter connection test failed (HTTP {resp.status_code})."
                    self._record_test_outcome("error", msg)
                    return {"ok": False, "status": "error", "http_status": resp.status_code, "message": msg, "model": model_id}

                key_meta = {}
                try:
                    key_meta = resp.json().get("data") or {}
                except Exception:
                    key_meta = {}

                # Optionally verify model metadata from /models endpoint
                model_found = True
                model_caps = get_model_capabilities(model_id)
                try:
                    m_resp = client.get(f"{self.base_url}/models", headers={"Authorization": f"Bearer {raw_key}"})
                    if m_resp.status_code == 200:
                        items = m_resp.json().get("data") or []
                        matched = next((m for m in items if m.get("id") == model_id), None)
                        if matched:
                            arch = matched.get("architecture") or {}
                            mods = [str(x).lower() for x in (arch.get("input_modalities") or [])]
                            supported_params = set(matched.get("supported_parameters") or [])
                            if mods:
                                model_caps["vision"] = "image" in mods
                                model_caps["audio"] = "audio" in mods
                            if supported_params:
                                model_caps["tools"] = "tools" in supported_params
                                model_caps["structured_output"] = (
                                    "response_format" in supported_params or "structured_outputs" in supported_params
                                )
                            model_caps["context_length"] = matched.get("context_length") or model_caps["context_length"]
                        elif items:
                            model_found = False
                except Exception:
                    pass

                msg = f"OpenRouter connection verified for model '{model_id}'."
                if not model_found:
                    msg += " (Note: custom model slug was not found in the public OpenRouter /models index — test carefully.)"
                self._record_test_outcome("connected", msg)
                return {
                    "ok": True,
                    "status": "connected",
                    "message": msg,
                    "model": model_id,
                    "model_found_in_catalog": model_found,
                    "capabilities": model_caps,
                    "account_label": key_meta.get("label") or ("Free/Standard Key"),
                }
        except Exception as exc:
            msg = f"Unable to reach OpenRouter API: {_safe_error_text(exc, raw_key)}"
            self._record_test_outcome("network_error", msg)
            return {"ok": False, "status": "network_error", "message": msg, "model": model_id}

    def _record_test_outcome(self, status: str, message: str) -> None:
        try:
            existing = self.storage.get_openrouter_config()
            if existing:
                self.storage.upsert_openrouter_config(
                    encrypted_api_key=existing.get("encrypted_api_key"),
                    masked_key=existing.get("masked_key") or "",
                    selected_model=existing.get("selected_model") or DEFAULT_OPENROUTER_MODEL,
                    model_caps=json.loads(existing.get("model_caps_json") or "{}"),
                    last_test_status=status,
                    last_test_message=message,
                    last_tested_at=_utc_now(),
                )
        except Exception:
            pass

    def list_models_with_status(self) -> Dict[str, Any]:
        status = self.get_public_status()
        return {
            "selected_model": status["selected_model"],
            "configured": status["configured"],
            "models": CURATED_OPENROUTER_MODELS,
            "active_capabilities": status["model_capabilities"],
        }

    def chat_completion(
        self,
        messages: List[Dict[str, Any]],
        expect_json: bool = False,
        image_data_urls: Optional[List[str]] = None,
        audio_base64: Optional[Dict[str, str]] = None,
        temperature: float = 0.1,
        max_tokens: int = 1200,
        timeout: float = 25.0,
    ) -> Dict[str, Any]:
        """
        Executes a strictly OpenRouter-only chat completion request.
        Handles model capability checks (vision, structured JSON, audio) and API errors transparently.
        Never falls back to Groq/Gemini/Sarvam.
        """
        creds = self._resolve_active_credentials()
        raw_key = creds["api_key"]
        model_id = creds["selected_model"]
        caps = get_model_capabilities(model_id)
        capability_warnings: List[str] = []

        if not raw_key:
            return {
                "ok": False,
                "error_code": "openrouter_key_missing",
                "error": "OpenRouter API key is not configured for Sanjeevani AI Care.",
                "model": model_id,
                "provider": "openrouter",
            }

        if audio_base64 and not caps.get("audio"):
            return {
                "ok": False,
                "error_code": "model_audio_unsupported",
                "error": (
                    f"Selected OpenRouter model '{model_id}' does not support direct audio input. "
                    "Switch to an audio-capable OpenRouter model (e.g., google/gemini-2.0-flash-001), "
                    "use browser Speech Recognition, or edit the transcript directly."
                ),
                "model": model_id,
                "provider": "openrouter",
                "capabilities": caps,
            }

        prepared_messages = [dict(m) for m in messages]
        if image_data_urls:
            if caps.get("vision"):
                # Attach vision image content blocks cleanly to the final user message
                for i in range(len(prepared_messages) - 1, -1, -1):
                    if prepared_messages[i].get("role") == "user":
                        orig_text = str(prepared_messages[i].get("content", ""))
                        parts: List[Dict[str, Any]] = [{"type": "text", "text": orig_text}]
                        for url in image_data_urls[:3]:
                            parts.append({"type": "image_url", "image_url": {"url": url}})
                        prepared_messages[i]["content"] = parts
                        break
            else:
                capability_warnings.append(
                    f"Selected OpenRouter model '{model_id}' does not support image inputs; using verified local OCR/PDF text instead."
                )

        if audio_base64 and caps.get("audio"):
            for i in range(len(prepared_messages) - 1, -1, -1):
                if prepared_messages[i].get("role") == "user":
                    orig_text = str(prepared_messages[i].get("content", ""))
                    prepared_messages[i]["content"] = [
                        {"type": "text", "text": orig_text},
                        {
                            "type": "input_audio",
                            "input_audio": {
                                "data": audio_base64["data"],
                                "format": audio_base64.get("format", "wav"),
                            },
                        },
                    ]
                    break

        payload: Dict[str, Any] = {
            "model": model_id,
            "messages": prepared_messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
        }

        if expect_json:
            if caps.get("structured_output"):
                payload["response_format"] = {"type": "json_object"}
            else:
                capability_warnings.append(
                    f"Model '{model_id}' lacks native structured JSON mode; applying strict JSON prompt extraction fallback."
                )

        headers = {
            "Authorization": f"Bearer {raw_key}",
            "Content-Type": "application/json",
            "HTTP-Referer": "http://localhost:5173",
            "X-Title": "Sanjeevani AI Care",
        }

        try:
            with httpx.Client(timeout=timeout) as client:
                resp = client.post(f"{self.base_url}/chat/completions", json=payload, headers=headers)
        except Exception as exc:
            return {
                "ok": False,
                "error_code": "openrouter_network_error",
                "error": f"OpenRouter request failed: {_safe_error_text(exc, raw_key)}",
                "model": model_id,
                "provider": "openrouter",
            }

        if resp.status_code in (401, 403):
            return {
                "ok": False,
                "error_code": "openrouter_key_invalid",
                "error": f"OpenRouter API key is invalid or revoked (HTTP {resp.status_code}). Reconfigure it in AI Care settings.",
                "model": model_id,
                "provider": "openrouter",
            }
        if resp.status_code == 429:
            return {
                "ok": False,
                "error_code": "openrouter_rate_limited",
                "error": "OpenRouter rate limit or quota exceeded (HTTP 429). Retry shortly or select a free model.",
                "model": model_id,
                "provider": "openrouter",
            }
        if resp.status_code >= 400:
            err_body = ""
            try:
                err_body = resp.json().get("error", {}).get("message", "")
            except Exception:
                err_body = resp.text[:180]
            return {
                "ok": False,
                "error_code": "openrouter_api_error",
                "error": f"OpenRouter API error (HTTP {resp.status_code}): {err_body[:180]}",
                "model": model_id,
                "provider": "openrouter",
            }

        try:
            data = resp.json()
            choice = (data.get("choices") or [{}])[0]
            content = str((choice.get("message") or {}).get("content") or "").strip()
        except Exception as exc:
            return {
                "ok": False,
                "error_code": "openrouter_malformed_response",
                "error": f"Malformed response from OpenRouter: {_safe_error_text(exc, raw_key)}",
                "model": model_id,
                "provider": "openrouter",
            }

        parsed_json = None
        if expect_json:
            match = re.search(r"\{.*\}", content, flags=re.DOTALL)
            if not match:
                return {
                    "ok": False,
                    "error_code": "openrouter_non_json_output",
                    "error": "OpenRouter response did not contain valid JSON output.",
                    "content": content[:400],
                    "model": model_id,
                    "provider": "openrouter",
                    "capability_warnings": capability_warnings,
                }
            try:
                parsed_json = json.loads(match.group(0))
            except json.JSONDecodeError as je:
                return {
                    "ok": False,
                    "error_code": "openrouter_invalid_json",
                    "error": f"OpenRouter returned invalid JSON: {je.msg}",
                    "content": content[:400],
                    "model": model_id,
                    "provider": "openrouter",
                    "capability_warnings": capability_warnings,
                }

        return {
            "ok": True,
            "provider": "openrouter",
            "model": model_id,
            "capabilities": caps,
            "capability_warnings": capability_warnings,
            "content": content,
            "parsed_json": parsed_json,
            "usage": data.get("usage") or {},
        }
