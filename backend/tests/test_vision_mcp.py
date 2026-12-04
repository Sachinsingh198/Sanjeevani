"""
Tests for Sanjeevani's Multimodal Vision AI Classifier & Medical Vision MCP Server:
- MCP JSON-RPC 2.0 HTTP endpoints (/mcp, /mcp/tools) & all 5 clinical tools
- Indian pharmaceutical brand -> generic salt resolution + RxNav / openFDA grounding
- Skin & body-part morphology triage + herb-drug comorbidity cautions
- Resilient Gemini -> Groq Llama-4 -> OpenRouter multimodal Vision failover
- /chat/scan-medical-image (auto mode + user_question + patient_context_json) & /screen/skin
"""
import io
import json
import os
from unittest.mock import AsyncMock, patch

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image

os.environ.setdefault("APP_ENV", "development")

from app.main import app  # noqa: E402
from app.core.vision_service import MedicalVisionService  # noqa: E402


client = TestClient(app)


def _sample_jpeg_bytes(color=(180, 90, 90)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (240, 240), color).save(buf, format="JPEG")
    return buf.getvalue()


def test_mcp_discovery_and_jsonrpc_lifecycle():
    disc = client.get("/mcp/tools")
    assert disc.status_code == 200
    tool_names = {t["name"] for t in disc.json()["tools"]}
    assert {
        "lookup_medicine_rxnav",
        "lookup_openfda_drug_label",
        "check_ayurvedic_herb_drug_interactions",
        "triage_skin_and_body_part",
        "classify_medical_image",
    }.issubset(tool_names)

    init_res = client.post("/mcp", json={"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}})
    assert init_res.status_code == 200
    assert init_res.json()["result"]["serverInfo"]["name"] == "sanjeevani-medical-vision-mcp"

    list_res = client.post("/mcp", json={"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}})
    assert list_res.status_code == 200
    assert len(list_res.json()["result"]["tools"]) >= 5


def test_mcp_herb_drug_interactions_and_body_part_triage():
    # Steroid cream misuse on ringworm + liver/pregnancy cautions
    res_med = client.post(
        "/mcp",
        json={
            "jsonrpc": "2.0",
            "id": 10,
            "method": "tools/call",
            "params": {
                "name": "check_ayurvedic_herb_drug_interactions",
                "arguments": {
                    "drug_names": ["Dolo 650 (Paracetamol)", "Fourderm Cream"],
                    "known_conditions": ["liver disease"],
                    "pregnancy": False,
                },
            },
        },
    )
    assert res_med.status_code == 200
    structured = res_med.json()["result"]["structuredContent"]
    warnings_joined = " ".join(structured["safety_warnings"]).lower()
    assert "steroid" in warnings_joined
    assert "liver" in warnings_joined

    # Ankle sprain body-part triage
    res_sprain = client.post(
        "/mcp",
        json={
            "jsonrpc": "2.0",
            "id": 11,
            "method": "tools/call",
            "params": {
                "name": "triage_skin_and_body_part",
                "arguments": {
                    "visual_condition": "acute swollen ankle contusion after twist",
                    "body_part": "left ankle joint",
                    "erythema_index": 0.21,
                },
            },
        },
    )
    assert res_sprain.status_code == 200
    triage_out = res_sprain.json()["result"]["structuredContent"]
    assert triage_out["recommended_tier"] == "Amber"
    assert any("Sprain" in d or "Fracture" in d for d in triage_out["differential_possibilities"])

    # Facial lip swelling anaphylaxis escalation -> Red tier
    res_red = client.post(
        "/mcp",
        json={
            "jsonrpc": "2.0",
            "id": 12,
            "method": "tools/call",
            "params": {
                "name": "triage_skin_and_body_part",
                "arguments": {
                    "visual_condition": "sudden severe facial and lip swelling hives",
                    "body_part": "face",
                },
            },
        },
    )
    assert res_red.status_code == 200
    assert res_red.json()["result"]["structuredContent"]["recommended_tier"] == "Red"


@pytest.mark.asyncio
async def test_mcp_indian_brand_normalization_rxnav_openfda():
    from app.mcp.medical_vision_mcp import call_mcp_tool

    with patch("app.mcp.medical_vision_mcp.httpx.AsyncClient") as mock_client_cls:
        mock_client = AsyncMock()
        mock_client.__aenter__.return_value = mock_client
        mock_client.__aexit__.return_value = False

        rx_resp = AsyncMock()
        rx_resp.status_code = 200
        rx_resp.json = lambda: {
            "approximateGroup": {"candidate": [{"rxcui": "161", "name": "acetaminophen"}]}
        }

        fda_resp = AsyncMock()
        fda_resp.status_code = 200
        fda_resp.json = lambda: {
            "results": [
                {
                    "openfda": {
                        "generic_name": ["ACETAMINOPHEN"],
                        "brand_name": ["TYLENOL"],
                        "pharm_class_epc": ["Analgesic"],
                    },
                    "indications_and_usage": ["Temporarily relieves minor aches and fever."],
                    "warnings": ["Liver warning: severe liver damage may occur if >4000mg/24h."],
                }
            ]
        }
        mock_client.get.side_effect = [rx_resp, fda_resp]
        mock_client_cls.return_value = mock_client

        rx_out = await call_mcp_tool("lookup_medicine_rxnav", {"drug_name": "Dolo 650mg Tablet"})
        assert "Paracetamol" in rx_out["normalized_generic"]
        assert rx_out["rxcui"] == "161"

        fda_out = await call_mcp_tool("lookup_openfda_drug_label", {"drug_name": "Dolo 650"})
        assert fda_out["found"] is True
        assert "ACETAMINOPHEN" in fda_out["generic_names"]


@pytest.mark.asyncio
async def test_multimodal_cascade_skin_and_medicine_with_mcp_grounding():
    skin_payload = {
        "detected_category": "skin_condition",
        "classification_label": "Tinea Corporis (Circular Fungal Ringworm)",
        "title": "दाद / फंगल संक्रमण संकेत",
        "confidence_level": "high",
        "confidence_score": 0.91,
        "body_part_or_form": "Right Forearm",
        "visual_observations": ["Circular erythematous plaque with raised scaly active border"],
        "identified_items": ["Annular scaly plaque", "Central clearing"],
        "active_salts": [],
        "differential_possibilities": ["1. Tinea Corporis (Ringworm)", "2. Nummular Eczema"],
        "key_findings": "Circular itchy patch typical of superficial fungal infection.",
        "dosage_instructions": "Keep dry and clean; apply doctor-recommended topical antifungal.",
        "safety_warnings": ["Avoid steroid combination creams like Fourderm/Panderm"],
        "recommended_tier": "Amber",
        "follow_up_questions": ["How many days has this rash been spreading?", "Are family members also itchy?"],
        "plain_language_summary": "This circular scaly patch strongly resembles Tinea (Dadru / ringworm).",
    }

    with patch.object(
        MedicalVisionService,
        "_run_multimodal_cascade",
        new=AsyncMock(return_value=(skin_payload, "gemini/gemini-2.5-flash")),
    ):
        res = await MedicalVisionService.analyze_medical_image(
            image_bytes=_sample_jpeg_bytes((150, 90, 90)),
            scan_type="auto",
            language_hint="en",
            conversation_id="conv-vision-1",
            user_question="Itchy ring-shaped spot on forearm",
            patient_context={"known_conditions": ["diabetes"]},
        )

    assert res.detected_category == "skin_condition"
    assert res.classification_label == "Tinea Corporis (Circular Fungal Ringworm)"
    assert res.confidence_level == "high"
    assert res.confidence_score == 0.91
    assert res.vision_provider == "gemini/gemini-2.5-flash"
    assert "triage_skin_and_body_part" in res.mcp_tools_used
    assert len(res.follow_up_questions) == 2

    # Medicine strip with Groq Llama-4 Vision provider + MCP RxNav/openFDA grounding
    med_payload = {
        "detected_category": "medicine_strip",
        "classification_label": "Azithral 500 Tablet Strip (Azithromycin 500mg)",
        "title": "Azithral 500 (Azithromycin)",
        "confidence_level": "high",
        "confidence_score": 0.95,
        "body_part_or_form": "5-Tablet Blister Strip",
        "visual_observations": ["Printed 'AZITHRAL-500'", "Composition: Azithromycin IP 500 mg"],
        "identified_items": ["Azithral 500", "Azithromycin 500mg"],
        "active_salts": ["Azithromycin 500mg"],
        "differential_possibilities": ["Macrolide Antibiotic"],
        "key_findings": "Antibiotic used for bacterial respiratory, throat, and skin infections.",
        "dosage_instructions": "Only take as prescribed (typically once daily for 3-5 days).",
        "safety_warnings": ["Complete full course; do not self-medicate antibiotics for viral colds"],
        "recommended_tier": "Amber",
        "follow_up_questions": ["Did a doctor prescribe this for fever or throat pain?"],
        "plain_language_summary": "This strip contains Azithromycin 500mg, a prescription antibiotic.",
    }

    with (
        patch.object(
            MedicalVisionService,
            "_run_multimodal_cascade",
            new=AsyncMock(return_value=(med_payload, "groq/meta-llama/llama-4-maverick-17b-128e-instruct")),
        ),
        patch("app.core.vision_service.call_mcp_tool", wraps=__import__("app.mcp.medical_vision_mcp", fromlist=["call_mcp_tool"]).call_mcp_tool),
    ):
        res_med = await MedicalVisionService.analyze_medical_image(
            image_bytes=_sample_jpeg_bytes((220, 220, 220)),
            scan_type="auto",
            language_hint="en",
            conversation_id="conv-vision-2",
        )

    assert res_med.detected_category == "medicine_strip"
    assert res_med.scan_type == "prescription_medicine"
    assert "Azithromycin 500mg" in res_med.active_salts
    assert "check_ayurvedic_herb_drug_interactions" in res_med.mcp_tools_used
    assert "lookup_medicine_rxnav" in res_med.mcp_tools_used
    assert res_med.verified_drug_facts is not None
    assert "Azithromycin" in res_med.verified_drug_facts.get("normalized_generic", "")


def test_chat_scan_endpoint_and_screen_skin_with_vision_enrichment():
    img_bytes = _sample_jpeg_bytes((190, 95, 95))
    body_payload = {
        "detected_category": "body_part_injury",
        "classification_label": "Soft-Tissue Ankle Swelling / Contusion",
        "title": "Ankle Soft-Tissue Swelling",
        "confidence_level": "moderate",
        "confidence_score": 0.82,
        "body_part_or_form": "Left Ankle",
        "visual_observations": ["Localized swelling over lateral malleolus"],
        "identified_items": ["Lateral ankle edema"],
        "active_salts": [],
        "differential_possibilities": ["Ankle Sprain", "Minor Contusion"],
        "key_findings": "Swelling around ankle joint consistent with sprain or contusion.",
        "dosage_instructions": "Rest, wrapped ice 15 min, elevate leg.",
        "safety_warnings": ["Get an X-ray if unable to take 4 steps cleanly"],
        "recommended_tier": "Amber",
        "follow_up_questions": ["Can you put body weight on the foot?"],
        "plain_language_summary": "Shows localized ankle swelling; apply RICE and verify weight-bearing.",
    }

    with patch.object(
        MedicalVisionService,
        "_run_multimodal_cascade",
        new=AsyncMock(return_value=(body_payload, "openrouter/openai/gpt-4o-mini")),
    ):
        resp = client.post(
            "/chat/scan-medical-image",
            files={"file": ("ankle.jpg", img_bytes, "image/jpeg")},
            data={
                "scan_type": "auto",
                "language_hint": "en",
                "conversation_id": "conv-endpoint-1",
                "user_question": "Twisted my ankle walking down stairs",
                "patient_context_json": json.dumps({"age": 34, "known_conditions": []}),
            },
        )
        assert resp.status_code == 200, resp.text
        data = resp.json()
        assert data["detected_category"] == "body_part_injury"
        assert data["vision_provider"] == "openrouter/openai/gpt-4o-mini"

        # Also check /screen/skin includes visual classification + differential possibilities
        screen_resp = client.post(
            "/screen/skin?language_hint=en",
            files={"file": ("skin.jpg", img_bytes, "image/jpeg")},
        )
        assert screen_resp.status_code == 200, screen_resp.text
        sdata = screen_resp.json()
        assert sdata["visual_classification"] == "Soft-Tissue Ankle Swelling / Contusion"
        assert sdata["vision_provider"] == "openrouter/openai/gpt-4o-mini"
