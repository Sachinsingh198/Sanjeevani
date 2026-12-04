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


@pytest.mark.asyncio
async def test_minor_cuts_do_not_escalate_to_red_emergency():
    from app.mcp.medical_vision_mcp import tool_triage_skin_and_body_part
    from app.core.triage_engine import ClinicalTriageEngine, SeverityTier

    # 1. Small cut on back of hand with minor localized blood (even with conditional warning or overly nervous LLM tier)
    hand_cut_payload = {
        "detected_category": "body_part_injury",
        "classification_label": "हाथ की ऊपरी सतह पर छोटा सतही कट (Minor Superficial Cut)",
        "title": "हाथ पर मामूली कट का अवलोकन",
        "confidence_level": "high",
        "confidence_score": 0.92,
        "body_part_or_form": "दाएं हाथ के पीछे की त्वचा (Dorsal Hand)",
        "visual_observations": [
            "लगभग 1-2 सेमी लंबा छोटा सतही कट दिख रहा है",
            "किनारों पर हल्का स्थानीय खून है (तेज रक्तस्राव नहीं)",
        ],
        "identified_items": ["छोटा सतही कट", "मामूली स्थानीय रक्त"],
        "active_salts": [],
        "differential_possibilities": ["छोटा सतही कट / खरोंच (Minor Superficial Laceration)"],
        "key_findings": "हाथ की ऊपरी त्वचा पर एक छोटा और सतही कट दिखाई दे रहा है जिसमें सीमित खून है।",
        "dosage_instructions": "साफ ठंडे पानी व हल्के साबुन से धोकर साफ कपड़े से 3-5 मिनट हल्का दबाएं और साफ पट्टी लगाएं।",
        "safety_warnings": ["Seek urgent care if bleeding does not stop after 15 minutes or pus develops"],
        "recommended_tier": "Red",  # Simulate over-sensitive LLM flagging blood
        "follow_up_questions": ["यह कट किस चीज़ से और कब लगा?"],
        "plain_language_summary": "हाथ पर हल्का छोटा कट दिख रहा है, इसे साफ पानी से धोकर साफ पट्टी बांध लें।",
    }

    with patch.object(
        MedicalVisionService,
        "_run_multimodal_cascade",
        new=AsyncMock(return_value=(hand_cut_payload, "gemini/gemini-2.5-flash")),
    ):
        res_hand = await MedicalVisionService.analyze_medical_image(
            image_bytes=_sample_jpeg_bytes((190, 120, 110)),
            scan_type="auto",
            language_hint="hi",
            conversation_id="conv-hand-cut",
        )
    assert res_hand.recommended_tier in ("Green", "Amber")
    assert res_hand.recommended_tier != "Red"

    # 2. Small superficial index finger cut direct MCP test
    mcp_finger = tool_triage_skin_and_body_part(
        visual_condition="Small superficial cut on index finger with slight localized bleeding",
        body_part="Left index finger pad",
        erythema_index=0.22,
        lesion_pct=2.1,
        red_flag_indicators=["If swelling or pus appears after 48 hours, consult clinic"],
        language_hint="hi",
    )
    assert mcp_finger["recommended_tier"] == "Green"
    assert any("कट" in d or "खरोंच" in d for d in mcp_finger["differential_possibilities"])
    assert "वर्जिन" not in mcp_finger["ayurvedic_care_note"]

    # 3. True severe hemorrhage MUST still escalate to Red
    mcp_severe = tool_triage_skin_and_body_part(
        visual_condition="Deep gaping forearm laceration with active arterial spurting uncontrolled heavy bleeding",
        body_part="wrist",
        language_hint="en",
    )
    assert mcp_severe["recommended_tier"] == "Red"

    # 4. Text triage engine handles minor cut with small blood calmly, keeps vomiting blood Red
    engine = ClinicalTriageEngine()
    tier_minor, _ = engine.evaluate("mere hath me chhota sa cut lag gaya, thoda taaza khoon nikal raha hai")
    assert tier_minor == SeverityTier.GREEN
    tier_severe, _ = engine.evaluate("patient ko khoon ki ulti ho rahi hai")
    assert tier_severe == SeverityTier.RED


@pytest.mark.asyncio
async def test_vision_and_mcp_strictly_follow_preferred_language():
    from app.mcp.medical_vision_mcp import (
        tool_check_ayurvedic_herb_drug_interactions,
        tool_triage_skin_and_body_part,
    )

    # Offline CV fallback in Hindi must return Devanagari across all user-facing text
    with patch.object(MedicalVisionService, "_run_multimodal_cascade", new=AsyncMock(return_value=None)):
        res_hi = await MedicalVisionService.analyze_medical_image(
            image_bytes=_sample_jpeg_bytes((195, 110, 110)),
            scan_type="symptom_skin",
            language_hint="hi",
            conversation_id="conv-lang-hi",
        )
    assert res_hi.recommended_tier != "Red"
    assert any("\u0900" <= c <= "\u097f" for c in res_hi.title)
    assert any("\u0900" <= c <= "\u097f" for c in (res_hi.classification_label or ""))
    assert any("\u0900" <= c <= "\u097f" for c in " ".join(res_hi.differential_possibilities))
    assert any("\u0900" <= c <= "\u097f" for c in " ".join(res_hi.safety_warnings))
    assert "वर्जिन" not in (res_hi.ayurvedic_interaction_note or "")
    assert "virgin" not in (res_hi.ayurvedic_interaction_note or "").lower()

    # Garhwali fallback also avoids pure English leak
    with patch.object(MedicalVisionService, "_run_multimodal_cascade", new=AsyncMock(return_value=None)):
        res_garh = await MedicalVisionService.analyze_medical_image(
            image_bytes=_sample_jpeg_bytes((195, 110, 110)),
            scan_type="symptom_skin",
            language_hint="garhwali",
            conversation_id="conv-lang-garh",
        )
    assert any("\u0900" <= c <= "\u097f" for c in res_garh.plain_language_summary)

    # Localized MCP herb-drug check in Hinglish
    mcp_hing = tool_check_ayurvedic_herb_drug_interactions(
        drug_names=["Dolo 650 (Paracetamol)", "Combiflam"],
        known_conditions=["liver disease"],
        language_hint="hinglish",
    )
    assert "dawai" in mcp_hing["herb_drug_advisory"].lower() or "kadhe" in mcp_hing["herb_drug_advisory"].lower()
    assert any("liver" in w.lower() for w in mcp_hing["safety_warnings"])

    mcp_skin_hi = tool_triage_skin_and_body_part(
        visual_condition="minor ringworm patch on arm",
        body_part="arm",
        language_hint="hi",
    )
    assert any("\u0900" <= c <= "\u097f" for c in " ".join(mcp_skin_hi["differential_possibilities"]))


def test_scan_endpoint_stays_in_consultation_without_final_remedy_card():
    conv_id = "conv-obs-only-1"
    img_bytes = _sample_jpeg_bytes((175, 115, 115))
    cut_payload = {
        "detected_category": "body_part_injury",
        "classification_label": "उंगली पर हल्का सतही कट",
        "title": "उंगली के छोटे कट का दृश्य अवलोकन",
        "confidence_level": "high",
        "confidence_score": 0.90,
        "body_part_or_form": "बाएं हाथ की तर्जनी उंगली",
        "visual_observations": ["उंगली के ऊपरी हिस्से पर छोटा सतही कट दिख रहा है"],
        "identified_items": ["छोटा सतही कट"],
        "active_salts": [],
        "differential_possibilities": ["मामूली सतही कट (Minor Finger Cut)"],
        "key_findings": "उंगली पर छोटा सा कट है, गंभीर या गहरा घाव नहीं दिख रहा।",
        "dosage_instructions": "साफ पानी से धोकर हल्का दबाव दें और साफ पट्टी लगाएं।",
        "safety_warnings": ["यदि सूजन या मवाद बने तो डॉक्टर को दिखाएं।"],
        "ayurvedic_interaction_note": "घाव भरने के बाद आसपास शुद्ध नारियल तेल या नीम पानी उपयोग करें।",
        "recommended_tier": "Green",
        "follow_up_questions": ["यह कट कब लगा और क्या अभी दर्द है?"],
        "plain_language_summary": "उंगली पर एक हल्का सतही कट दिख रहा है। इसे साफ पानी से धोकर साफ पट्टी बांध लें।",
    }

    with patch.object(
        MedicalVisionService,
        "_run_multimodal_cascade",
        new=AsyncMock(return_value=(cut_payload, "gemini/gemini-2.5-flash")),
    ):
        resp = client.post(
            "/chat/scan-medical-image",
            files={"file": ("finger.jpg", img_bytes, "image/jpeg")},
            data={
                "scan_type": "auto",
                "language_hint": "hi",
                "conversation_id": conv_id,
            },
        )
    assert resp.status_code == 200, resp.text
    scan_data = resp.json()
    assert scan_data["recommended_tier"] == "Green"

    # Session state persisted as CONSULTATION with NO forced concluded remedy card
    sess_resp = client.get(f"/chat/history/{conv_id}")
    assert sess_resp.status_code == 200, sess_resp.text
    sess_data = sess_resp.json()
    assert sess_data["phase"] == "CONSULTATION"
    assert sess_data["remedies"] == []


def test_consultation_asks_for_photo_when_visual_symptoms_described():
    # Describe a fungal skin rash without having uploaded a photo yet
    resp_skin = client.post(
        "/chat/message",
        json={
            "conversation_id": "conv-ask-photo-skin-1",
            "message": "Mere haath par gol lal daad aur khujli ho rahi hai",
            "language_hint": "hinglish",
        },
    )
    assert resp_skin.status_code == 200, resp_skin.text
    data_skin = resp_skin.json()
    assert data_skin["tier"] != "Red"
    assert data_skin["request_image_upload"] is True
    assert data_skin["suggested_scan_type"] == "symptom_skin"
    assert any(w in data_skin["reply_text"].lower() for w in ("photo", "camera", "फोटो", "तस्वीर"))

    # Describe a minor finger cut -> NOT Red emergency, still offers photo CTA
    resp_cut = client.post(
        "/chat/message",
        json={
            "conversation_id": "conv-ask-photo-cut-1",
            "message": "Meri ungli par chhota sa cut lag gaya hai aur halka khoon nikal raha hai",
            "language_hint": "hinglish",
        },
    )
    assert resp_cut.status_code == 200, resp_cut.text
    data_cut = resp_cut.json()
    assert data_cut["tier"] != "Red"
    assert data_cut["request_image_upload"] is True
    assert data_cut["suggested_scan_type"] == "symptom_skin"

    # Describe an unknown medicine strip -> asks for prescription_medicine photo
    resp_med = client.post(
        "/chat/message",
        json={
            "conversation_id": "conv-ask-photo-med-1",
            "message": "Yeh dawai ka patta kaunsi goli hai mujhe samajh nahi aa raha",
            "language_hint": "hinglish",
        },
    )
    assert resp_med.status_code == 200, resp_med.text
    data_med = resp_med.json()
    assert data_med["request_image_upload"] is True
    assert data_med["suggested_scan_type"] == "prescription_medicine"
