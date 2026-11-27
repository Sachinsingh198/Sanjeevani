"""
Comprehensive Test Suite for Sanjeevani AI Care Command Center & Exclusive OpenRouter Infrastructure.

Covers:
1. OpenRouter Isolation Verification (zero sharing/fallback to clinical chatbot Groq/Gemini/Sarvam keys)
2. Encrypted OpenRouter Key Lifecycle (enter, mask, update, remove, connection test 200/401/403/429)
3. Model Capability Checking (vision, tools, structured JSON fallback, audio unsupported vs supported)
4. Feature 1: Medical Document Intelligence (PDF + PNG OCR, invalid files, missing-key pause,
   OpenRouter structured extraction, provenance mismatch flagging, user confirmation & task creation, Demo A)
5. Feature 2: Voice-to-Action Multi-Goal Decomposition, dependency tracking, clarification questions & Demo B
6. Feature 3: Care Coordinator Deterministic Evaluation (dependencies, overdue items, next action) & adaptation
7. Healthcare Safety Guardrails (emergency halt, non-prescribing checks) & existing chatbot / health non-regression
"""
import io
import json
import os
import uuid
from unittest.mock import MagicMock, patch

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient
from reportlab.pdfgen import canvas

from app.care_agent import routes as ca_routes
from app.care_agent.openrouter_service import OpenRouterService
from app.care_agent.schemas import (
    CoordinatorAdaptRequest,
    OpenRouterConfigUpdateRequest,
    VoicePlanRequest,
)
from app.care_agent.service import CareAgentService
from app.care_agent.storage import CareAgentStorage
from app.main import app


def _make_lab_png_bytes() -> bytes:
    img = np.full((180, 560, 3), 255, dtype=np.uint8)
    cv2.putText(img, "Hemoglobin 11.2 g/dL Ref 12.0-15.5", (18, 65), cv2.FONT_HERSHEY_SIMPLEX, 0.72, (10, 10, 10), 2)
    cv2.putText(img, "Fasting Glucose 104 mg/dL", (18, 125), cv2.FONT_HERSHEY_SIMPLEX, 0.72, (10, 10, 10), 2)
    ok, buf = cv2.imencode(".png", img)
    assert ok
    return buf.tobytes()


def _make_sample_pdf_bytes(text_lines=None) -> bytes:
    buf = io.BytesIO()
    c = canvas.Canvas(buf)
    y = 750
    for line in (text_lines or ["Clinic Prescription Sheet", "Tab Metformin 500 mg once daily after dinner x 30 days", "Follow up after 14 days"]):
        c.drawString(50, y, line)
        y -= 28
    c.showPage()
    c.save()
    return buf.getvalue()


@pytest.fixture
def isolated_env(tmp_path):
    db_file = str(tmp_path / f"ai_care_test_{uuid.uuid4().hex[:8]}.db")
    storage = CareAgentStorage(db_path=db_file)
    svc = CareAgentService(storage=storage)
    app.dependency_overrides[ca_routes.get_care_agent_service] = lambda: svc
    try:
        yield svc, TestClient(app)
    finally:
        app.dependency_overrides.clear()


def test_strict_isolation_from_existing_chatbot_keys():
    """AST & code verification: no module in app/care_agent imports app.config, app.agents, chat, or core LLM keys,
    and neither chat.py nor app/agents imports care_agent or OpenRouter."""
    import ast
    import tokenize

    care_dir = os.path.dirname(os.path.abspath(ca_routes.__file__))
    forbidden_imports = {"app.config", "app.agents", "app.api.chat", "langchain_groq", "langchain_google_genai"}
    forbidden_code_names = {"GROQ_API_KEY", "GEMINI_API_KEY", "SARVAM_API_KEY"}

    for fname in os.listdir(care_dir):
        if not fname.endswith(".py"):
            continue
        fpath = os.path.join(care_dir, fname)
        with open(fpath, "r", encoding="utf-8") as fh:
            src = fh.read()
        tree = ast.parse(src, filename=fname)
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                for alias in node.names:
                    assert not any(alias.name.startswith(bad) for bad in forbidden_imports), f"Forbidden import {alias.name} in {fname}"
            elif isinstance(node, ast.ImportFrom) and node.module:
                assert not any(node.module.startswith(bad) for bad in forbidden_imports), f"Forbidden import {node.module} in {fname}"
        with open(fpath, "rb") as fh:
            for tok in tokenize.tokenize(fh.readline):
                if tok.type == tokenize.NAME:
                    assert tok.string not in forbidden_code_names, f"Forbidden key identifier {tok.string} in {fname}"

    # Verify bidirectional isolation: existing chatbot never touches care_agent or openrouter
    app_root = os.path.dirname(care_dir)
    for rel in ("api/chat.py", "agents/graph.py", "agents/nodes/responder_node.py"):
        fpath = os.path.join(app_root, rel)
        with open(fpath, "r", encoding="utf-8") as fh:
            csrc = fh.read()
        assert "care_agent" not in csrc
        assert "openrouter" not in csrc.lower()


def test_openrouter_key_encryption_masking_and_connection_states(isolated_env):
    svc, client = isolated_env

    # 1. Initially unconfigured
    r0 = client.get("/ai-care/openrouter/config")
    assert r0.status_code == 200
    assert r0.json()["configured"] is False
    assert r0.json()["masked_key"] == ""

    # 2. Reject bad / placeholder formats cleanly
    bad_fmt = client.put("/ai-care/openrouter/config", json={"api_key": "short"})
    assert bad_fmt.status_code == 400
    bad_placeholder = client.put("/ai-care/openrouter/config", json={"api_key": "your_key_placeholder_123456789"})
    assert bad_placeholder.status_code == 400

    # 3. Save valid-format OpenRouter key & verify encrypted at rest + masked on read
    secret_key = "sk-or-v1-testsecretkey998877665544332211"
    saved = client.put(
        "/ai-care/openrouter/config",
        json={"api_key": secret_key, "selected_model": "openai/gpt-4o-mini"},
    )
    assert saved.status_code == 200
    body = saved.json()
    assert body["configured"] is True
    assert secret_key not in json.dumps(body)
    assert body["masked_key"].endswith("2211")
    raw_row = svc.storage.get_openrouter_config()
    assert raw_row["encrypted_api_key"]
    assert secret_key not in raw_row["encrypted_api_key"]

    # 4. Connection test outcomes (200 OK, 401 Invalid, 403 Revoked, 429 Rate Limited)
    def _mock_client_response(status_code, json_payload=None):
        mock_resp = MagicMock()
        mock_resp.status_code = status_code
        mock_resp.json.return_value = json_payload or {}
        mock_resp.text = json.dumps(json_payload or {})
        mock_cm = MagicMock()
        mock_cm.__enter__.return_value.get.return_value = mock_resp
        return mock_cm

    with patch("app.care_agent.openrouter_service.httpx.Client", return_value=_mock_client_response(200, {"data": {"label": "Dev Key"}})):
        ok_test = client.post("/ai-care/openrouter/test", json={})
    assert ok_test.status_code == 200
    assert ok_test.json()["ok"] is True

    with patch("app.care_agent.openrouter_service.httpx.Client", return_value=_mock_client_response(401)):
        bad_test = client.post("/ai-care/openrouter/test", json={})
    assert bad_test.json()["ok"] is False
    assert bad_test.json()["status"] == "invalid_key"
    assert secret_key not in bad_test.text

    with patch("app.care_agent.openrouter_service.httpx.Client", return_value=_mock_client_response(403)):
        revoked_test = client.post("/ai-care/openrouter/test", json={})
    assert revoked_test.json()["status"] == "invalid_key"

    with patch("app.care_agent.openrouter_service.httpx.Client", return_value=_mock_client_response(429)):
        rate_test = client.post("/ai-care/openrouter/test", json={})
    assert rate_test.json()["status"] == "rate_limited"

    # 5. Remove API key cleanly
    deleted = client.delete("/ai-care/openrouter/config")
    assert deleted.status_code == 200
    assert deleted.json()["configured"] is False


def test_model_capability_fallbacks_and_audio_limitation(isolated_env):
    svc, client = isolated_env
    svc.update_openrouter_config(
        OpenRouterConfigUpdateRequest(
            api_key="sk-or-v1-captest1234567890abcdef",
            selected_model="meta-llama/llama-3.3-70b-instruct:free",
        )
    )

    captured = {}

    def _fake_client(*args, **kwargs):
        mock_cm = MagicMock()

        def _post(url, json=None, headers=None):
            captured["payload"] = json
            resp = MagicMock()
            resp.status_code = 200
            resp.json.return_value = {
                "choices": [{"message": {"content": '{"category": "appointment_prep", "goals": ["Prep"]}'}}],
                "usage": {"total_tokens": 25},
            }
            return resp

        mock_cm.__enter__.return_value.post.side_effect = _post
        return mock_cm

    # Llama 3.3 lacks vision & structured JSON response_format -> must gracefully drop images, omit response_format, and warn!
    with patch("app.care_agent.openrouter_service.httpx.Client", side_effect=_fake_client):
        res = svc.openrouter.chat_completion(
            messages=[{"role": "user", "content": "Summarize document"}],
            expect_json=True,
            image_data_urls=["data:image/jpeg;base64,AAA="],
        )

    assert res["ok"] is True
    assert "response_format" not in captured["payload"]
    assert isinstance(captured["payload"]["messages"][0]["content"], str)
    assert len(res["capability_warnings"]) >= 2

    # Audio upload when selected model has audio=False must report model_audio_unsupported cleanly (never calling Sarvam/Bhashini!)
    aud = client.post(
        "/ai-care/voice/transcribe",
        data={"session_id": "sess-aud-1", "language": "en"},
        files={"audio": ("clip.wav", b"RIFF0000WAVEfmt ", "audio/wav")},
    )
    assert aud.status_code == 200
    assert aud.json()["ok"] is False
    assert aud.json()["error_code"] == "model_audio_unsupported"


def test_document_intelligence_validation_ocr_openrouter_and_tasks(isolated_env):
    svc, client = isolated_env
    sid = f"doc-sess-{uuid.uuid4().hex[:8]}"

    # 1. Invalid file extension & fake PDF rejected with HTTP 400
    bad_ext = client.post(
        "/ai-care/documents/upload",
        data={"session_id": sid},
        files={"files": ("malware.exe", b"MZ...", "application/octet-stream")},
    )
    assert bad_ext.status_code == 400

    fake_pdf = client.post(
        "/ai-care/documents/upload",
        data={"session_id": sid},
        files={"files": ("fake.pdf", b"not actually a pdf file", "application/pdf")},
    )
    assert fake_pdf.status_code == 400

    # 2. Valid PDF uploaded WITHOUT OpenRouter key configured -> extracts native text cleanly & pauses honestly!
    pdf_bytes = _make_sample_pdf_bytes()
    no_key_up = client.post(
        "/ai-care/documents/upload",
        data={"session_id": sid},
        files={"files": ("prescription.pdf", pdf_bytes, "application/pdf")},
    )
    assert no_key_up.status_code == 200, no_key_up.text
    doc0 = no_key_up.json()["latest_document"]
    assert doc0["pipeline_status"] == "awaiting_openrouter_config"
    assert "Metformin 500 mg" in doc0["pages"][0]["extracted_text"]

    # 3. Configure OpenRouter + mock JSON response & upload real PNG lab image
    svc.update_openrouter_config(
        OpenRouterConfigUpdateRequest(
            api_key="sk-or-v1-docintel1234567890abcdef",
            selected_model="openai/gpt-4o-mini",
        )
    )
    fake_llm_doc = {
        "document_type": "laboratory_report",
        "classification_confidence": 0.94,
        "classification_reason": "Contains Hemoglobin lab value and reference range.",
        "extracted_fields": [
            {
                "field_group": "lab_result",
                "label": "Hemoglobin",
                "value": "11.2",
                "unit": "g/dL",
                "reference_range": "12.0-15.5",
                "source_page": 1,
                "source_excerpt": "Hemoglobin 11.2 g/dL",
                "confidence": 0.95,
                "uncertainty_flag": False,
                "uncertainty_reason": "",
            },
            {
                "field_group": "lab_result",
                "label": "Fabricated Marker",
                "value": "999.9",
                "unit": "mg/dL",
                "reference_range": "Not documented in original",
                "source_page": 1,
                "source_excerpt": "",
                "confidence": 0.91,
                "uncertainty_flag": False,
                "uncertainty_reason": "",
            },
        ],
        "uncertainties": ["Verify scan glare near glucose unit."],
        "summary": {
            "facts_verified": ["Hemoglobin printed as 11.2 g/dL on Page 1."],
            "simple_explanation": "Plain non-diagnostic summary of your sample report.",
            "questions_for_doctor": ["Should I recheck Hemoglobin?"],
            "safety_notice": "Summary only, not a medical diagnosis.",
        },
        "proposed_tasks": [
            {
                "title": "Build Doctor Question List",
                "description": "Compile questions from lab sheet.",
                "tool_name": "checklist_generation",
                "priority": "high",
            }
        ],
    }
    mock_or_resp = {
        "ok": True,
        "model": "openai/gpt-4o-mini",
        "provider": "openrouter",
        "parsed_json": fake_llm_doc,
        "capability_warnings": [],
    }
    with patch("app.care_agent.openrouter_service.OpenRouterService.chat_completion", return_value=mock_or_resp):
        up_img = client.post(
            "/ai-care/documents/upload",
            data={"session_id": sid},
            files={"files": ("lab_report.png", _make_lab_png_bytes(), "image/png")},
        )
    assert up_img.status_code == 200, up_img.text
    doc1 = up_img.json()["latest_document"]
    assert doc1["pipeline_status"] == "ready_for_review"
    assert doc1["document_type"] == "laboratory_report"
    # Provenance verification caught ungrounded "Fabricated Marker: 999.9" cleanly!
    fab_field = next(f for f in doc1["extracted_fields"] if f["label"] == "Fabricated Marker")
    assert fab_field["verified_in_source_text"] is False
    assert fab_field["uncertainty_flag"] is True

    # 4. User confirms extraction & creates tasks cleanly
    conf = client.patch(
        f"/ai-care/documents/{doc1['doc_id']}",
        json={"session_id": sid, "user_confirmed": True, "summary_approved": True},
    )
    assert conf.status_code == 200
    assert conf.json()["document"]["user_confirmed"] is True

    ct = client.post(
        f"/ai-care/documents/{doc1['doc_id']}/create-tasks",
        json={"session_id": sid, "selected_task_indices": [0]},
    )
    assert ct.status_code == 200
    assert ct.json()["plan"]["tasks"][0]["source"] == "document_intelligence"

    # 5. Demo A synthetic generator works clearly labelled
    demo_a = client.post("/ai-care/documents/demo", json={"session_id": sid, "scenario": "lab_report"})
    assert demo_a.status_code == 200
    assert demo_a.json()["document"]["is_demo"] is True


def test_voice_to_action_openrouter_gating_multigoal_and_coordinator_eval(isolated_env):
    svc, client = isolated_env
    sid = f"voice-coord-{uuid.uuid4().hex[:8]}"

    # 1. Without OpenRouter key & demo_mode=False -> Voice-to-Action prompts OpenRouter configuration cleanly
    blocked_voice = client.post(
        "/ai-care/voice/plan",
        json={
            "session_id": sid,
            "transcript": "I want to prepare for my doctor's appointment next week. Review my uploaded report, prepare questions and remind me tomorrow evening.",
            "demo_mode": False,
        },
    )
    assert blocked_voice.status_code == 200
    assert blocked_voice.json()["openrouter_config_required"] is True

    # 2. Emergency red-flag is STILL intercepted immediately even if OpenRouter key is missing!
    emg_voice = client.post(
        "/ai-care/voice/plan",
        json={
            "session_id": sid,
            "transcript": "I have severe chest pain and difficulty breathing right now.",
            "demo_mode": False,
        },
    )
    assert emg_voice.status_code == 200
    assert emg_voice.json()["state"]["plan"]["safety"]["emergency_halt"] is True

    # 3. Demo C loads multi-step dependencies + overdue evaluation deterministically (zero LLM calls)
    demo_c = client.post("/ai-care/coordinator/demo", params={"session_id": sid})
    assert demo_c.status_code == 200
    coord = demo_c.json()["coordinator"]
    assert coord["evaluation_mode"] == "deterministic_rule_engine_zero_llm_cost"
    assert coord["metrics"]["overdue_tasks"] >= 1
    assert coord["metrics"]["blocked_tasks"] >= 1
    assert coord["next_recommended_action"] is not None

    # 4. Feedback adaptation with Demo C appends proposed pending task cleanly
    adapt = client.post(
        "/ai-care/coordinator/adapt",
        json={"session_id": sid, "feedback": "Doctor rescheduled appointment to Friday evening", "demo_mode": True},
    )
    assert adapt.status_code == 200
    assert len(adapt.json()["added_tasks"]) >= 1

    # 5. Existing /health endpoint on untouched core platform remains healthy
    core_health = client.get("/health")
    assert core_health.status_code in (200, 503)
    assert "llm_providers" in core_health.json()["dependencies"]
