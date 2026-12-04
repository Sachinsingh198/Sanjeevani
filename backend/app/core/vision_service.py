import asyncio
import base64
import io
import json
import logging
import os
import re
import sys
from typing import Any, Dict, List, Optional, Tuple

import cv2
import httpx
import numpy as np
from PIL import Image

# Ensure OpenMP runtime conflict does not crash on Windows
os.environ["KMP_DUPLICATE_LIB_OK"] = "TRUE"

from app.config import Settings
from app.mcp.medical_vision_mcp import call_mcp_tool
from app.schemas.chat_schemas import MedicalVisionResponse

logger = logging.getLogger(__name__)
settings = Settings()

_PLACEHOLDER_PREFIXES = ("your_", "changeme", "example", "placeholder", "test_")
_INVALID_GEMINI_MODELS = {"gemini-3.8-flash", "gemini-1.5-flash-latest"}


def _is_usable_key(raw: Optional[str], min_len: int = 16) -> str:
    key = (raw or "").strip()
    if not key or len(key) < min_len:
        return ""
    low = key.lower()
    if any(low.startswith(p) or p in low for p in _PLACEHOLDER_PREFIXES):
        return ""
    return key


def _in_test_mode() -> bool:
    return (
        settings.APP_ENV == "testing"
        or os.getenv("APP_ENV") == "testing"
        or ("pytest" in sys.modules and os.getenv("SANJEEVANI_TEST_ALLOW_VISION_HTTP") != "1")
    )


def _language_target(language_hint: str) -> str:
    if language_hint == "hinglish":
        return "Hinglish (Hindi written clearly in Roman script)"
    if language_hint == "hi":
        return "Hindi (natural Devanagari script with simple rural-friendly medical terms)"
    return "English (clear, empathetic clinical language)"


class MedicalVisionService:
    """
    Modern Multimodal Clinical Vision Classifier for Sanjeevani 2.0.

    Architecture (Gemini / ChatGPT-grade image understanding + MCP grounding):
      1. High-clarity image encoding (up to 1536px) preserving strip typography & skin lesion texture.
      2. Parallel local auxiliary sensor extraction:
         - RapidOCR (normal + CLAHE contrast + 90-degree rotated retry) for medicine foil/print text hints
         - OpenCV CIELAB Erythema, Sobel edge roughness & lesion contour ROI overlay
      3. Multi-provider Multimodal Vision Cascade (sees actual image pixels + user question):
         - Google Gemini Multimodal (gemini-2.5-flash -> gemini-2.5-flash-lite -> gemini-2.0-flash)
         - Groq Llama-4 Vision (llama-4-maverick-17b-128e-instruct -> llama-4-scout-17b-16e-instruct)
         - OpenRouter Multimodal Vision (gpt-4o-mini -> gemini-2.5-flash -> gemma-3-27b-it:free)
      4. Medical Vision MCP Server tool verification (`backend/app/mcp/medical_vision_mcp.py`):
         - `lookup_medicine_rxnav` + `lookup_openfda_drug_label` + `check_ayurvedic_herb_drug_interactions`
         - `triage_skin_and_body_part` for skin lesions, body parts, burns, sprains, eyes, and oral mucosa
    """

    _ocr_engine: Optional[Any] = None
    _cv_screening_engine: Optional[Any] = None

    @classmethod
    def _get_ocr_engine(cls):
        if cls._ocr_engine is None:
            try:
                from rapidocr_onnxruntime import RapidOCR

                cls._ocr_engine = RapidOCR()
                logger.info("[Vision] RapidOCR engine initialized.")
            except Exception as e:
                logger.warning(f"[Vision] RapidOCR unavailable: {e}")
                cls._ocr_engine = None
        return cls._ocr_engine

    @classmethod
    def _get_cv_engine(cls):
        if cls._cv_screening_engine is None:
            try:
                from app.cv.screening import DiagnosticScreeningEngine

                cls._cv_screening_engine = DiagnosticScreeningEngine()
                logger.info("[Vision] DiagnosticScreeningEngine initialized.")
            except Exception as e:
                logger.error(f"[Vision] Could not initialize DiagnosticScreeningEngine: {e}")
                cls._cv_screening_engine = None
        return cls._cv_screening_engine

    @classmethod
    def _encode_image(cls, image_bytes: bytes, max_dim: int = 1536) -> Tuple[str, str]:
        """Normalizes image orientation/color space and encodes sharp JPEG up to 1536px."""
        image = Image.open(io.BytesIO(image_bytes))
        try:
            from PIL import ImageOps

            image = ImageOps.exif_transpose(image)
        except Exception:
            pass
        if image.mode != "RGB":
            image = image.convert("RGB")

        w, h = image.size
        if max(w, h) > max_dim:
            scale = max_dim / max(w, h)
            image = image.resize((max(1, int(w * scale)), max(1, int(h * scale))), Image.Resampling.LANCZOS)

        buffer = io.BytesIO()
        image.save(buffer, format="JPEG", quality=90)
        encoded = base64.b64encode(buffer.getvalue()).decode("utf-8")
        return encoded, "image/jpeg"

    @classmethod
    def _extract_local_telemetry(cls, image_bytes: bytes, scan_type: str) -> Dict[str, Any]:
        """
        Extracts deterministic auxiliary hints (RapidOCR strip text + OpenCV skin erythema overlay).
        Executed off the event loop via asyncio.to_thread.
        """
        telemetry: Dict[str, Any] = {
            "ocr_lines": [],
            "ocr_text": "",
            "focal_erythema": 0.0,
            "edge_roughness": 0.0,
            "lesion_pct": 0.0,
            "cv_risk_level": "NORMAL",
            "quality_notes": "Standard lighting",
            "annotated_b64": None,
        }
        nparr = np.frombuffer(image_bytes, np.uint8)
        img_bgr = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
        if img_bgr is None:
            return telemetry

        # 1. RapidOCR pass (helpful for small batch/salt strings on blister packs & prescriptions)
        if scan_type in ("auto", "prescription_medicine"):
            ocr_engine = cls._get_ocr_engine()
            extracted: List[str] = []
            if ocr_engine is not None:
                def _run_ocr(mat):
                    try:
                        res, _ = ocr_engine(mat)
                        if res:
                            for line in res:
                                txt = str(line[1]).strip() if line and len(line) > 1 else ""
                                if txt and len(txt) > 1 and txt not in extracted:
                                    extracted.append(txt)
                    except Exception:
                        pass

                img_rgb = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2RGB)
                _run_ocr(img_rgb)

                if len(extracted) < 3:
                    gray = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY)
                    clahe = cv2.createCLAHE(clipLimit=2.2, tileGridSize=(8, 8))
                    enhanced = cv2.cvtColor(clahe.apply(gray), cv2.COLOR_GRAY2RGB)
                    _run_ocr(enhanced)

                if len(extracted) < 2:
                    rotated = cv2.rotate(img_rgb, cv2.ROTATE_90_CLOCKWISE)
                    _run_ocr(rotated)

            telemetry["ocr_lines"] = extracted[:25]
            telemetry["ocr_text"] = "\n".join(extracted[:25])

        # 2. OpenCV Cutaneous Biomarkers & Overlay
        if scan_type in ("auto", "symptom_skin", "body_part_injury"):
            cv_engine = cls._get_cv_engine()
            if cv_engine is not None:
                try:
                    cv_res = cv_engine.screen_skin(img_bgr)
                    telemetry["focal_erythema"] = round(float(cv_res.get("calculated_index", 0.0)), 3)
                    telemetry["cv_risk_level"] = str(cv_res.get("risk_level", "NORMAL"))
                    telemetry["quality_notes"] = str(cv_res.get("quality_assessment", "Standard"))
                    telemetry["annotated_b64"] = cv_res.get("annotated_image_base64")
                except Exception as exc:
                    logger.warning(f"[Vision] CV screening error: {exc}")

            try:
                lab = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2LAB)
                l_chan = lab[:, :, 0].astype(np.float32)
                a_chan = lab[:, :, 1].astype(np.float32) - 128.0
                erythema_map = np.clip(a_chan / (l_chan + 1e-5), 0.0, 1.0)
                high_red = float(np.sum(erythema_map > 0.22))
                telemetry["lesion_pct"] = round(
                    (high_red / (float(img_bgr.shape[0] * img_bgr.shape[1]) + 1e-5)) * 100.0, 1
                )
                gray = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2GRAY)
                sobel_x = cv2.Sobel(gray, cv2.CV_64F, 1, 0, ksize=3)
                sobel_y = cv2.Sobel(gray, cv2.CV_64F, 0, 1, ksize=3)
                telemetry["edge_roughness"] = round(float(np.mean(np.sqrt(sobel_x**2 + sobel_y**2))) / 255.0, 3)
            except Exception:
                pass

        return telemetry

    @classmethod
    def _build_multimodal_prompt(
        cls,
        scan_type: str,
        language_hint: str,
        telemetry: Dict[str, Any],
        user_question: Optional[str] = None,
        patient_context: Optional[Dict[str, Any]] = None,
    ) -> str:
        lang_target = _language_target(language_hint)
        ocr_snippet = (telemetry.get("ocr_text") or "").strip()[:1200]
        ctx_bits = []
        if patient_context:
            if patient_context.get("age"):
                ctx_bits.append(f"Age: {patient_context['age']}")
            if patient_context.get("gender"):
                ctx_bits.append(f"Gender: {patient_context['gender']}")
            if patient_context.get("pregnancy"):
                ctx_bits.append("Pregnant: Yes (apply pregnancy drug/herb precautions)")
            if patient_context.get("known_conditions"):
                ctx_bits.append(f"Known conditions: {', '.join(map(str, patient_context['known_conditions']))}")

        mode_hint = {
            "auto": "Automatically identify whether this photo shows a medicine strip/bottle/prescription OR a skin condition OR an external body-part injury/swelling/eye/oral finding (or another clinical item).",
            "prescription_medicine": "Focus carefully on reading the medicine blister strip, tablet foil, syrup bottle, ointment tube, or doctor's handwritten prescription.",
            "symptom_skin": "Focus on dermatological skin examination (rash morphology, borders, scaling, vesicles, redness, hyper/hypo-pigmentation).",
            "body_part_injury": "Focus on external body-part examination (swelling, bruise/contusion, burn, bite, laceration, joint deformity, nail, eye, or oral patch).",
        }.get(scan_type, "Classify clearly what is visible in the photo.")

        return f"""You are Dr. Sanjeevani, a senior multimodal clinical diagnostician and clinical pharmacist in India.
Inspect the attached image directly and carefully—just like Gemini or ChatGPT Vision—before reaching conclusions.

SCAN MODE: {mode_hint}
{f'PATIENT QUESTION / NOTE: "{user_question.strip()}"' if user_question else ''}
{f'PATIENT CONTEXT: {" | ".join(ctx_bits)}' if ctx_bits else ''}

OPTIONAL AUXILIARY SENSOR HINTS (may be incomplete/noisy—trust what YOU visually read in the image first):
- OCR text tokens spotted: {ocr_snippet if ocr_snippet else 'None'}
- CV erythema index: {telemetry.get('focal_erythema', 0):.3f} | Edge roughness: {telemetry.get('edge_roughness', 0):.3f} | High-redness area: {telemetry.get('lesion_pct', 0)}%

STRICT INSTRUCTIONS:
1. Honestly inspect what is actually in the photo. If the photo is too dark/blurry/blank-foil/non-medical to identify reliably, set detected_category="unclear", confidence_level="low", and explain what specific retake is needed (e.g., flip blister strip to the printed text side).
2. For MEDICINE STRIPS / PRESCRIPTIONS: read every legible brand name, active salt composition + mg strength, dosage schedule/frequency written or standard, therapeutic use, maximum daily dose/side-effect warnings, and common interactions.
3. For SKIN / BODY PART / INJURY IMAGES: classify the visual morphology clearly (color, circular annular raised border vs diffuse eczema vs wheals vs pustules vs blisters vs bruising/swelling vs burn/wound vs eye/oral change), name the body region/structure if clear, provide the top 2–3 differential possibilities with visual reasoning, give practical first-aid & PHC escalation advice, and note safe Ayurvedic supportive options (without claiming steroid creams or unverified cures).
4. Write human-facing narrative strings in {lang_target}. Keep identified_items, active_salts, and classification_label crystal clear and medically accurate.

Return STRICT JSON matching this exact schema (no markdown fences):
{{
  "detected_category": "medicine_strip | prescription | skin_condition | body_part_injury | eye_oral_exam | unclear",
  "classification_label": "Concise clinical classification headline (e.g. 'Tinea Corporis (Fungal Ringworm) Plaque' or 'Paracetamol 650mg Tablet Strip (Dolo 650)')",
  "title": "Patient-friendly card title in {lang_target}",
  "confidence_level": "high | moderate | low",
  "confidence_score": 0.0,
  "body_part_or_form": "e.g. 'Forearm Skin', 'Left Ankle Joint', '15-Tablet Aluminium Blister Strip', or 'Handwritten Rx'",
  "visual_observations": ["3-5 concrete visual observations literally visible in the photo"],
  "identified_items": ["Key recognized medicines/salts OR visual skin/body features"],
  "active_salts": ["Exact generic chemical salts + strengths if medicine, else empty array []"],
  "differential_possibilities": ["For skin/body: top 2-3 differential causes with brief reason; for medicine: formulation & therapeutic class"],
  "key_findings": "Clear, structured clinical explanation of what this is, what it indicates/treats, and why.",
  "dosage_instructions": "For medicine: doctor/standard dose, timing (before/after food), max limit. For skin/body: safe immediate first-aid & hygiene steps.",
  "safety_warnings": ["Specific urgent red flags, overdose limits, allergy/pregnancy cautions, when to seek PHC/108"],
  "ayurvedic_interaction_note": "Herb-drug timing/interaction note for medicines OR safe CCRAS soothing care for skin/body.",
  "recommended_tier": "Green | Amber | Red",
  "follow_up_questions": ["2 helpful next questions a clinician would ask about duration, pain/itching, or allergies"],
  "plain_language_summary": "Warm, clear summary in {lang_target} directly answering the patient's upload/question."
}}"""

    @classmethod
    async def _try_gemini_vision(
        cls,
        base64_img: str,
        mime_type: str,
        prompt: str,
        api_key: str,
    ) -> Optional[Tuple[Dict[str, Any], str]]:
        """Calls Gemini Multimodal API via REST with JSON response mode and clean candidate list."""
        env_model = (settings.GEMINI_MODEL or "").strip()
        candidates: List[str] = []
        if env_model and env_model not in _INVALID_GEMINI_MODELS:
            candidates.append(env_model)
        for m in ("gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash"):
            if m not in candidates:
                candidates.append(m)

        payload = {
            "contents": [
                {
                    "parts": [
                        {"text": prompt},
                        {"inline_data": {"mime_type": mime_type, "data": base64_img}},
                    ]
                }
            ],
            "generationConfig": {
                "temperature": 0.15,
                "maxOutputTokens": 1400,
                "responseMimeType": "application/json",
            },
        }

        async with httpx.AsyncClient(timeout=20.0) as client:
            for model_name in candidates:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={api_key}"
                try:
                    resp = await client.post(url, json=payload)
                    if resp.status_code != 200:
                        logger.warning(f"[Vision Gemini] {model_name} HTTP {resp.status_code}: {resp.text[:160]}")
                        # Auth errors apply to key, skip other Gemini models immediately
                        if resp.status_code in (401, 403):
                            return None
                        continue
                    data = resp.json()
                    parts = (((data.get("candidates") or [{}])[0].get("content") or {}).get("parts")) or []
                    raw_text = "".join(str(p.get("text", "")) for p in parts)
                    parsed = cls._parse_llm_json(raw_text)
                    if parsed:
                        return parsed, f"gemini/{model_name}"
                except Exception as exc:
                    logger.warning(f"[Vision Gemini] {model_name} error: {exc}")
        return None

    @classmethod
    async def _try_openai_compatible_vision(
        cls,
        *,
        provider_label: str,
        endpoint_url: str,
        api_key: str,
        models: List[str],
        base64_img: str,
        mime_type: str,
        prompt: str,
        extra_headers: Optional[Dict[str, str]] = None,
    ) -> Optional[Tuple[Dict[str, Any], str]]:
        """Shared async Vision caller for Groq Llama-4 Vision & OpenRouter multimodal models."""
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }
        if extra_headers:
            headers.update(extra_headers)

        messages = [
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": prompt},
                    {
                        "type": "image_url",
                        "image_url": {"url": f"data:{mime_type};base64,{base64_img}"},
                    },
                ],
            }
        ]

        async with httpx.AsyncClient(timeout=22.0) as client:
            for model_id in dict.fromkeys(m for m in models if m):
                body: Dict[str, Any] = {
                    "model": model_id,
                    "messages": messages,
                    "temperature": 0.15,
                    "max_tokens": 1300,
                }
                if "gemma" not in model_id.lower():
                    body["response_format"] = {"type": "json_object"}
                try:
                    resp = await client.post(endpoint_url, headers=headers, json=body)
                    if resp.status_code == 400 and "response_format" in body:
                        body.pop("response_format", None)
                        resp = await client.post(endpoint_url, headers=headers, json=body)

                    if resp.status_code != 200:
                        logger.warning(f"[Vision {provider_label}] {model_id} HTTP {resp.status_code}: {resp.text[:160]}")
                        if resp.status_code in (401, 403):
                            return None
                        continue

                    content = (((resp.json().get("choices") or [{}])[0].get("message") or {}).get("content")) or ""
                    parsed = cls._parse_llm_json(str(content))
                    if parsed:
                        return parsed, f"{provider_label}/{model_id}"
                except Exception as exc:
                    logger.warning(f"[Vision {provider_label}] {model_id} error: {exc}")
        return None

    @classmethod
    async def _try_groq_vision(
        cls,
        base64_img: str,
        mime_type: str,
        prompt: str,
        api_key: str,
    ) -> Optional[Tuple[Dict[str, Any], str]]:
        return await cls._try_openai_compatible_vision(
            provider_label="groq",
            endpoint_url="https://api.groq.com/openai/v1/chat/completions",
            api_key=api_key,
            models=[
                settings.GROQ_VISION_MODEL,
                "meta-llama/llama-4-maverick-17b-128e-instruct",
                "meta-llama/llama-4-scout-17b-16e-instruct",
            ],
            base64_img=base64_img,
            mime_type=mime_type,
            prompt=prompt,
        )

    @classmethod
    async def _try_openrouter_vision(
        cls,
        base64_img: str,
        mime_type: str,
        prompt: str,
    ) -> Optional[Tuple[Dict[str, Any], str]]:
        keys = [
            _is_usable_key(k)
            for k in (
                settings.OPENROUTER_API_KEY or os.getenv("OPENROUTER_API_KEY"),
                settings.OPENROUTER_FALLBACK_API_KEY_1 or os.getenv("OPENROUTER_FALLBACK_API_KEY_1"),
                settings.OPENROUTER_FALLBACK_API_KEY_2 or os.getenv("OPENROUTER_FALLBACK_API_KEY_2"),
                os.getenv("AI_CARE_OPENROUTER_API_KEY"),
            )
        ]
        usable_keys = [k for k in dict.fromkeys(keys) if k]
        if not usable_keys:
            return None

        models = [
            settings.OPENROUTER_VISION_MODEL,
            "openai/gpt-4o-mini",
            "google/gemini-2.5-flash",
            "google/gemini-2.0-flash-001",
            "google/gemma-3-27b-it:free",
            "qwen/qwen2.5-vl-72b-instruct",
        ]
        headers = {"HTTP-Referer": "https://sanjeevani-weld.vercel.app", "X-Title": "Sanjeevani Medical Vision"}

        for key in usable_keys:
            res = await cls._try_openai_compatible_vision(
                provider_label="openrouter",
                endpoint_url="https://openrouter.ai/api/v1/chat/completions",
                api_key=key,
                models=models,
                base64_img=base64_img,
                mime_type=mime_type,
                prompt=prompt,
                extra_headers=headers,
            )
            if res:
                return res
        return None

    @classmethod
    async def _run_multimodal_cascade(
        cls,
        base64_img: str,
        mime_type: str,
        prompt: str,
    ) -> Optional[Tuple[Dict[str, Any], str]]:
        """Tries Gemini -> Groq Llama-4 Vision -> OpenRouter Vision in resilient cascade."""
        if _in_test_mode():
            return None

        gemini_key = _is_usable_key(settings.GEMINI_API_KEY)
        if gemini_key:
            res = await cls._try_gemini_vision(base64_img, mime_type, prompt, gemini_key)
            if res:
                return res

        groq_key = _is_usable_key(settings.GROQ_API_KEY)
        if groq_key:
            res = await cls._try_groq_vision(base64_img, mime_type, prompt, groq_key)
            if res:
                return res

        return await cls._try_openrouter_vision(base64_img, mime_type, prompt)

    @classmethod
    async def _ground_with_mcp(
        cls,
        parsed: Dict[str, Any],
        telemetry: Dict[str, Any],
        patient_context: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """Invokes Medical Vision MCP server tools to ground drug facts & clinical triage."""
        cat = str(parsed.get("detected_category") or "unclear").lower()
        tools_used: List[str] = []
        verified_drug_facts: Optional[Dict[str, Any]] = None
        extra_warnings: List[str] = []
        advisory_append = ""
        tier = str(parsed.get("recommended_tier") or "Green")

        if cat in ("medicine_strip", "prescription"):
            salts = list(parsed.get("active_salts") or [])
            items = list(parsed.get("identified_items") or [])
            primary_drug = (salts[0] if salts else (items[0] if items else parsed.get("title") or "")).strip()

            tasks = [
                call_mcp_tool(
                    "check_ayurvedic_herb_drug_interactions",
                    {
                        "drug_names": salts + items + [parsed.get("title", "")],
                        "known_conditions": (patient_context or {}).get("known_conditions") or [],
                        "pregnancy": (patient_context or {}).get("pregnancy"),
                    },
                )
            ]
            tools_used.append("check_ayurvedic_herb_drug_interactions")

            if primary_drug and len(primary_drug) >= 3:
                tasks.append(call_mcp_tool("lookup_medicine_rxnav", {"drug_name": primary_drug}))
                tasks.append(call_mcp_tool("lookup_openfda_drug_label", {"drug_name": primary_drug}))
                tools_used.extend(["lookup_medicine_rxnav", "lookup_openfda_drug_label"])

            results = await asyncio.gather(*tasks, return_exceptions=True)
            interaction_res = results[0] if not isinstance(results[0], Exception) else {}
            rxnav_res = results[1] if len(results) > 1 and not isinstance(results[1], Exception) else {}
            fda_res = results[2] if len(results) > 2 and not isinstance(results[2], Exception) else {}

            if isinstance(interaction_res, dict):
                extra_warnings.extend(interaction_res.get("safety_warnings") or [])
                advisory_append = interaction_res.get("herb_drug_advisory") or ""

            if isinstance(rxnav_res, dict) or isinstance(fda_res, dict):
                facts: Dict[str, Any] = {}
                if rxnav_res.get("normalized_generic"):
                    facts["normalized_generic"] = rxnav_res["normalized_generic"]
                if rxnav_res.get("therapeutic_class"):
                    facts["therapeutic_class"] = rxnav_res["therapeutic_class"]
                if rxnav_res.get("rxcui"):
                    facts["rxcui"] = rxnav_res["rxcui"]
                if fda_res.get("found"):
                    facts["openfda_indications"] = fda_res.get("indications")
                    facts["openfda_warnings"] = fda_res.get("warnings")
                    facts["openfda_pharm_class"] = fda_res.get("pharm_class")
                if facts:
                    verified_drug_facts = facts

        elif cat in ("skin_condition", "body_part_injury", "eye_oral_exam"):
            triage_res = await call_mcp_tool(
                "triage_skin_and_body_part",
                {
                    "visual_condition": f"{parsed.get('classification_label', '')} {parsed.get('key_findings', '')}",
                    "body_part": str(parsed.get("body_part_or_form") or cat),
                    "erythema_index": telemetry.get("focal_erythema"),
                    "lesion_pct": telemetry.get("lesion_pct"),
                    "red_flag_indicators": parsed.get("safety_warnings") or [],
                },
            )
            tools_used.append("triage_skin_and_body_part")

            tier_rank = {"Green": 1, "Amber": 2, "Red": 3}
            mcp_tier = triage_res.get("recommended_tier", "Green")
            if tier_rank.get(mcp_tier, 1) > tier_rank.get(tier, 1):
                tier = mcp_tier
            if not parsed.get("differential_possibilities") and triage_res.get("differential_possibilities"):
                parsed["differential_possibilities"] = triage_res["differential_possibilities"]
            if not parsed.get("ayurvedic_interaction_note") and triage_res.get("ayurvedic_care_note"):
                advisory_append = triage_res["ayurvedic_care_note"]

        existing_warnings = [str(w) for w in (parsed.get("safety_warnings") or []) if w]
        for w in extra_warnings:
            if w not in existing_warnings:
                existing_warnings.append(w)

        base_ayur = (parsed.get("ayurvedic_interaction_note") or "").strip()
        if advisory_append and advisory_append.lower() not in base_ayur.lower():
            base_ayur = f"{base_ayur}\n\n{advisory_append}".strip() if base_ayur else advisory_append

        return {
            "mcp_tools_used": tools_used,
            "verified_drug_facts": verified_drug_facts,
            "safety_warnings": existing_warnings,
            "ayurvedic_interaction_note": base_ayur or None,
            "recommended_tier": tier,
        }

    @classmethod
    async def analyze_medical_image(
        cls,
        image_bytes: bytes,
        scan_type: str = "auto",
        language_hint: str = "hi",
        conversation_id: str = "default_conv",
        user_question: Optional[str] = None,
        patient_context: Optional[Dict[str, Any]] = None,
    ) -> MedicalVisionResponse:
        """
        End-to-end multimodal image classification pipeline across:
          - Auto-detect (Medicine / Skin / Body part / Injury / Eye / Oral)
          - Medicine strips, blister packs, bottles & handwritten prescriptions
          - Skin conditions, rashes, fungal lesions, burns, swellings, bites & body-part injuries
        """
        norm_scan = (scan_type or "auto").strip().lower()
        if norm_scan not in ("auto", "prescription_medicine", "symptom_skin", "body_part_injury"):
            norm_scan = "auto"

        try:
            base64_img, mime_type = cls._encode_image(image_bytes)
        except Exception as e:
            logger.error(f"[Vision] Image decoding error: {e}")
            return cls._fallback_response(norm_scan, language_hint, conversation_id, error="Invalid image file")

        telemetry = await asyncio.to_thread(cls._extract_local_telemetry, image_bytes, norm_scan)
        prompt = cls._build_multimodal_prompt(
            norm_scan,
            language_hint,
            telemetry,
            user_question=user_question,
            patient_context=patient_context,
        )

        # 1. Primary Path: Modern Multimodal Vision Cascade (Gemini -> Groq Llama-4 -> OpenRouter)
        cascade_out = await cls._run_multimodal_cascade(base64_img, mime_type, prompt)
        if cascade_out:
            parsed, provider_used = cascade_out
            cat = str(parsed.get("detected_category") or "").strip().lower()
            if cat not in ("medicine_strip", "prescription", "skin_condition", "body_part_injury", "eye_oral_exam", "unclear"):
                cat = "medicine_strip" if norm_scan == "prescription_medicine" else "skin_condition"
            parsed["detected_category"] = cat

            mcp_data = await cls._ground_with_mcp(parsed, telemetry, patient_context)
            resolved_scan_type = (
                "prescription_medicine"
                if cat in ("medicine_strip", "prescription")
                else ("symptom_skin" if norm_scan == "auto" else norm_scan)
            )
            annotated = (
                telemetry.get("annotated_b64")
                if cat in ("skin_condition", "body_part_injury", "eye_oral_exam")
                else None
            )
            raw_conf = parsed.get("confidence_score")
            try:
                conf_score = max(0.0, min(1.0, float(raw_conf))) if raw_conf is not None else 0.85
            except Exception:
                conf_score = 0.85

            return MedicalVisionResponse(
                conversation_id=conversation_id,
                scan_type=resolved_scan_type,
                detected_category=cat,
                classification_label=parsed.get("classification_label") or parsed.get("title"),
                confidence_level=str(parsed.get("confidence_level") or ("high" if conf_score >= 0.78 else "moderate")).lower(),
                confidence_score=round(conf_score, 2),
                body_part_or_form=parsed.get("body_part_or_form"),
                title=parsed.get("title") or parsed.get("classification_label") or "Medical Image Analysis",
                identified_items=[str(x) for x in (parsed.get("identified_items") or []) if x],
                active_salts=[str(x) for x in (parsed.get("active_salts") or []) if x],
                visual_observations=[str(x) for x in (parsed.get("visual_observations") or []) if x],
                differential_possibilities=[str(x) for x in (parsed.get("differential_possibilities") or []) if x],
                key_findings=parsed.get("key_findings") or "",
                dosage_instructions=parsed.get("dosage_instructions"),
                safety_warnings=mcp_data["safety_warnings"] or ["Verify critical symptoms or doses with a doctor/PHC"],
                ayurvedic_interaction_note=mcp_data["ayurvedic_interaction_note"],
                recommended_tier=mcp_data["recommended_tier"],
                plain_language_summary=parsed.get("plain_language_summary") or parsed.get("key_findings") or "",
                follow_up_questions=[str(q) for q in (parsed.get("follow_up_questions") or []) if q][:3],
                vision_provider=provider_used,
                mcp_tools_used=mcp_data["mcp_tools_used"],
                verified_drug_facts=mcp_data["verified_drug_facts"],
                image_url=f"data:{mime_type};base64,{base64_img}",
                annotated_image_url=annotated,
            )

        # 2. Fallback Path (when external multimodal vision APIs are offline / testing / unconfigured)
        ocr_text = (telemetry.get("ocr_text") or "").strip()
        has_ocr_tokens = bool(ocr_text and len(re.sub(r"[^a-zA-Z0-9]", "", ocr_text)) >= 4)

        if norm_scan == "prescription_medicine" or (norm_scan == "auto" and has_ocr_tokens):
            return await cls._offline_ocr_medicine_fallback(
                telemetry=telemetry,
                language_hint=language_hint,
                conversation_id=conversation_id,
                base64_img=base64_img,
                mime_type=mime_type,
                patient_context=patient_context,
            )

        return await cls._offline_skin_cv_fallback(
            scan_type="symptom_skin" if norm_scan == "auto" else norm_scan,
            telemetry=telemetry,
            language_hint=language_hint,
            conversation_id=conversation_id,
            base64_img=base64_img,
            mime_type=mime_type,
        )

    @classmethod
    async def _offline_ocr_medicine_fallback(
        cls,
        telemetry: Dict[str, Any],
        language_hint: str,
        conversation_id: str,
        base64_img: str,
        mime_type: str,
        patient_context: Optional[Dict[str, Any]] = None,
    ) -> MedicalVisionResponse:
        extracted_lines = telemetry.get("ocr_lines") or []
        cleaned_text = telemetry.get("ocr_text") or ""
        is_hi = language_hint == "hi"
        is_hinglish = language_hint == "hinglish"
        has_meaningful_text = bool(cleaned_text and len(re.sub(r"[^a-zA-Z0-9]", "", cleaned_text)) >= 3)

        if not has_meaningful_text:
            resp = cls._fallback_response(
                "prescription_medicine",
                language_hint,
                conversation_id,
                image_url=f"data:{mime_type};base64,{base64_img}",
            )
            resp.detected_category = "unclear"
            resp.confidence_level = "low"
            resp.confidence_score = 0.25
            resp.recommended_tier = "Amber"
            resp.title = (
                "दवा की जानकारी (स्पष्ट फोटो की आवश्यकता)"
                if is_hi
                else ("Dawa Jankari (Saaf Photo Ki Zaroorat)" if is_hinglish else "Medicine Scan (Clearer Image Needed)")
            )
            resp.key_findings = (
                "तस्वीर में दवा का नाम स्पष्ट नहीं पढ़ा जा सका। कृपया स्ट्रिप की नाम व mg वाली साइड अच्छी रोशनी में दोबारा अपलोड करें या नाम टाइप करें।"
                if is_hi
                else "Could not clearly read printed medicine text offline. Capture the printed label side in bright light or type the medicine name in chat."
            )
            resp.vision_provider = "local-ocr-cv-fallback"
            return resp

        # Try Groq text reasoning + MCP drug lookup when OCR extracted real tokens
        parsed_text = await cls._invoke_groq_text_medicine(cleaned_text, language_hint)
        seed_parsed: Dict[str, Any] = parsed_text or {
            "detected_category": "medicine_strip",
            "classification_label": extracted_lines[0],
            "title": extracted_lines[0],
            "identified_items": extracted_lines[:4],
            "active_salts": extracted_lines[:2],
            "key_findings": (
                f"दवा लेबल से पढ़ा गया विवरण: {cleaned_text[:140]}"
                if is_hi
                else f"OCR extracted markings from medicine label: {cleaned_text[:140]}"
            ),
            "dosage_instructions": (
                "कृपया डॉक्टर या फार्मासिस्ट की पर्ची के अनुसार खुराक लें।"
                if is_hi
                else "Follow dosage instructions printed on the pack or prescribed by your doctor."
            ),
            "safety_warnings": ["Verify expiry date and exact strength before consumption"],
            "recommended_tier": "Green",
            "plain_language_summary": (
                f"तस्वीर से दवा ({extracted_lines[0]}) पढ़ी गई है। कृपया खुराक और एक्सपायरी की पुष्टि करें।"
                if is_hi
                else f"Identified medicine markings ({extracted_lines[0]}). Verify expiry and follow doctor guidance."
            ),
        }
        mcp_data = await cls._ground_with_mcp(seed_parsed, telemetry, patient_context)
        return MedicalVisionResponse(
            conversation_id=conversation_id,
            scan_type="prescription_medicine",
            detected_category="medicine_strip",
            classification_label=seed_parsed.get("classification_label") or seed_parsed.get("title"),
            confidence_level="moderate",
            confidence_score=0.68,
            body_part_or_form="Medicine Blister Strip / Packaging",
            title=seed_parsed.get("title") or extracted_lines[0],
            identified_items=seed_parsed.get("identified_items") or extracted_lines[:4],
            active_salts=seed_parsed.get("active_salts") or [],
            visual_observations=[f"OCR Token: {ln}" for ln in extracted_lines[:4]],
            key_findings=seed_parsed.get("key_findings", ""),
            dosage_instructions=seed_parsed.get("dosage_instructions"),
            safety_warnings=mcp_data["safety_warnings"] or ["Always verify expiry date on the strip"],
            ayurvedic_interaction_note=mcp_data["ayurvedic_interaction_note"],
            recommended_tier=mcp_data["recommended_tier"],
            plain_language_summary=seed_parsed.get("plain_language_summary", ""),
            vision_provider="local-rapidocr+groq-text" if parsed_text else "local-rapidocr+mcp",
            mcp_tools_used=mcp_data["mcp_tools_used"],
            verified_drug_facts=mcp_data["verified_drug_facts"],
            image_url=f"data:{mime_type};base64,{base64_img}",
        )

    @classmethod
    async def _offline_skin_cv_fallback(
        cls,
        scan_type: str,
        telemetry: Dict[str, Any],
        language_hint: str,
        conversation_id: str,
        base64_img: str,
        mime_type: str,
    ) -> MedicalVisionResponse:
        focal = telemetry.get("focal_erythema", 0.2)
        roughness = telemetry.get("edge_roughness", 0.15)
        pct = telemetry.get("lesion_pct", 0.0)
        is_hi = language_hint == "hi"
        annotated = telemetry.get("annotated_b64")
        final_img = annotated or f"data:{mime_type};base64,{base64_img}"

        mcp_data = await cls._ground_with_mcp(
            {
                "detected_category": "skin_condition",
                "classification_label": "Cutaneous Erythema Assessment",
                "body_part_or_form": "Skin Surface",
                "recommended_tier": "Amber" if focal > 0.22 else "Green",
            },
            telemetry,
        )

        summary = (
            f"स्थानीय कंप्यूटर विज़न जांच में लालिमा सूचकांक (Erythema Index) {focal:.2f} और प्रभावित क्षेत्र {pct}% पाया गया है। स्पष्ट चिकित्सीय निदान के लिए कृपया चैट में अपने लक्षण (खुजली, दर्द, अवधि) भी लिखें।"
            if is_hi
            else f"Local CV screening measured Erythema Index {focal:.2f} ({pct}% affected area). Because multimodal cloud vision is currently offline, please also describe itching/pain/duration in chat or consult your PHC."
        )
        return MedicalVisionResponse(
            conversation_id=conversation_id,
            scan_type=scan_type,
            detected_category="skin_condition",
            classification_label="CV Cutaneous Screening (Fallback)",
            confidence_level="low",
            confidence_score=0.45,
            body_part_or_form="Skin Region (CV Overlay)",
            title="त्वचा लालिमा व लक्षण जांच" if is_hi else "Skin Erythema & Border Check",
            identified_items=[f"Erythema Index: {focal:.2f}", f"Edge Roughness: {roughness:.2f}", f"Redness Area: {pct}%"],
            visual_observations=[f"Measured erythema {focal:.3f} (cutoff 0.25)", f"Quality: {telemetry.get('quality_notes')}"],
            differential_possibilities=["Contact Dermatitis / Eczema", "Fungal Tinea (if circular itchy border)"],
            key_findings=summary,
            dosage_instructions=(
                "गुनगुने पानी से साफ रखें, खुजलाएं नहीं, ढीले सूती कपड़े पहनें।"
                if is_hi
                else "Keep clean and dry, avoid scratching, wear breathable cotton clothing."
            ),
            safety_warnings=mcp_data["safety_warnings"] or ["Seek PHC care urgently if spreading rapidly, fever, or pus appears"],
            ayurvedic_interaction_note=mcp_data["ayurvedic_interaction_note"],
            recommended_tier=mcp_data["recommended_tier"],
            plain_language_summary=summary,
            vision_provider="local-opencv-cv-fallback",
            mcp_tools_used=mcp_data["mcp_tools_used"],
            image_url=final_img,
            annotated_image_url=annotated,
        )

    @classmethod
    async def _invoke_groq_text_medicine(cls, cleaned_text: str, language_hint: str) -> Optional[Dict[str, Any]]:
        if _in_test_mode():
            return None
        groq_key = _is_usable_key(settings.GROQ_API_KEY)
        if not groq_key:
            return None
        lang_target = _language_target(language_hint)
        prompt = f"""You are Dr. Sanjeevani, a clinical pharmacist in India. Analyze these OCR tokens from a medicine strip/Rx:
{cleaned_text[:1200]}

Respond strictly in valid JSON:
{{
  "classification_label": "Medicine name & strength",
  "title": "Exact medicine title",
  "identified_items": ["brand/salts"],
  "active_salts": ["salt strings"],
  "key_findings": "What this medicine treats and how it works in {lang_target}",
  "dosage_instructions": "Standard clinical timing & usage in {lang_target}",
  "safety_warnings": ["max daily dose, contraindications"],
  "recommended_tier": "Green | Amber | Red",
  "plain_language_summary": "Clear summary in {lang_target}"
}}"""
        try:
            from langchain_groq import ChatGroq

            llm = ChatGroq(groq_api_key=groq_key, model=settings.GROQ_MODEL or "openai/gpt-oss-120b", temperature=0.1, timeout=20)
            resp = await llm.ainvoke(prompt)
            return cls._parse_llm_json(str(resp.content if hasattr(resp, "content") else resp))
        except Exception as e:
            logger.warning(f"[Vision] Groq text fallback warning: {e}")
            return None

    @classmethod
    def _parse_llm_json(cls, raw: str) -> Optional[Dict[str, Any]]:
        text = (raw or "").strip()
        if text.startswith("```json"):
            text = text[7:]
        elif text.startswith("```"):
            text = text[3:]
        if text.endswith("```"):
            text = text[:-3]
        text = text.strip()
        try:
            data = json.loads(text)
            return data if isinstance(data, dict) else None
        except Exception:
            start = text.find("{")
            end = text.rfind("}")
            if start != -1 and end > start:
                try:
                    data = json.loads(text[start : end + 1])
                    return data if isinstance(data, dict) else None
                except Exception:
                    pass
        return None

    @classmethod
    def _fallback_response(
        cls,
        scan_type: str,
        language_hint: str,
        conversation_id: str,
        image_url: Optional[str] = None,
        error: Optional[str] = None,
    ) -> MedicalVisionResponse:
        is_hi = language_hint == "hi"
        is_hinglish = language_hint == "hinglish"
        title = "चिकित्सीय तस्वीर जांच" if is_hi else ("Medical Scan" if is_hinglish else "Medical Image Scan")
        summary = (
            "यह तस्वीर ठीक से प्रोसेस नहीं हो सकी। कृपया साफ JPG या PNG फोटो दोबारा अपलोड करें।"
            if is_hi
            else "Could not process this image file. Please upload a clear JPG, PNG, or WEBP photo."
        )
        return MedicalVisionResponse(
            conversation_id=conversation_id,
            scan_type=scan_type,
            detected_category="unclear",
            classification_label="Image Unreadable",
            confidence_level="low",
            confidence_score=0.0,
            title=title,
            identified_items=[error] if error else [],
            key_findings=summary,
            safety_warnings=["Never guess medications from an unreadable photo"],
            recommended_tier="Amber",
            plain_language_summary=summary,
            vision_provider="fallback",
            image_url=image_url,
        )
