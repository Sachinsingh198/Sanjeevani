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


def _sanitize_clinical_text(text: Optional[str]) -> str:
    """Normalizes LLM clinical text: clean newlines, structured bullet labels, and safe Hindi terms."""
    if not text:
        return ""
    out = str(text).replace("\\n", "\n")
    out = re.sub(r"त्रिफला[\s-]+जलेबी", "त्रिफला क्वाथ (हल्का काढ़ा)", out)
    out = re.sub(r"\bवर्जिन\b", "शुद्ध", out)
    cleaned_lines = []
    for raw_ln in out.splitlines():
        ln = raw_ln.strip()
        m = re.match(r"^(?:[-*•]\s+)?\*\*([^*]+?)\*\*\s*(?:[:]|[-–—]{1,2})\s*(.+)$", ln)
        if m:
            lbl = m.group(1).strip().rstrip(":")
            body = m.group(2).strip()
            cleaned_lines.append(f"- **{lbl}:** {body}")
        else:
            cleaned_lines.append(raw_ln)
    out = "\n".join(cleaned_lines)
    out = re.sub(r"(?<!\*)\*([^\s*][^*\n]*?[^\s*]|[^\s*])\*(?!\*)", r"\1", out)
    return out.strip()


def _in_test_mode() -> bool:
    return (
        settings.APP_ENV == "testing"
        or os.getenv("APP_ENV") == "testing"
        or ("pytest" in sys.modules and os.getenv("SANJEEVANI_TEST_ALLOW_VISION_HTTP") != "1")
    )


def _resolve_effective_language(
    language_hint: Optional[str],
    user_question: Optional[str] = None,
    patient_context: Optional[Dict[str, Any]] = None,
) -> str:
    raw = str(language_hint or "hi").strip().lower()
    if raw in ("hi", "hindi", "devanagari"):
        base = "hi"
    elif raw in ("hinglish", "hi-en", "roman"):
        base = "hinglish"
    elif raw in ("garhwali", "garh", "pahadi"):
        base = "garhwali"
    else:
        base = "en"

    conv_lang_raw = str((patient_context or {}).get("conversation_language") or "").strip().lower()
    conv_lang = ""
    if conv_lang_raw in ("hi", "hindi", "devanagari"):
        conv_lang = "hi"
    elif conv_lang_raw in ("hinglish", "hi-en", "roman"):
        conv_lang = "hinglish"
    elif conv_lang_raw in ("garhwali", "garh", "pahadi"):
        conv_lang = "garhwali"
    elif conv_lang_raw in ("en", "english"):
        conv_lang = "en"

    q = (user_question or "").strip()
    q_low = q.lower()

    # Respect explicit language request in user_question
    if re.search(r"\b(?:in\s+english|english\s+(?:mein|me)|angrezi)\b", q_low):
        return "en"
    if re.search(r"\b(?:garhwali|pahadi|गढ़वाली)\b", q_low):
        return "garhwali"
    if re.search(r"\b(?:hinglish)\b", q_low):
        return "hinglish"
    if re.search(r"\b(?:hindi\s+(?:mein|me)|in\s+hindi|हिंदी\s+में)\b", q_low) or any("\u0900" <= ch <= "\u097f" for ch in q):
        return "garhwali" if conv_lang == "garhwali" else "hi"

    # Preserve active ongoing consultation language over stale UI navbar language toggle
    if conv_lang and conv_lang != "en":
        return conv_lang

    # Detect Romanized Hindi / Hinglish notes even when navbar UI toggle is 'en'
    if base == "en" and q_low:
        hinglish_hits = len(
            re.findall(
                r"\b(?:ye|yeh|daane|dane|hai|hain|kya|mere|mera|meri|chehre|hath|haath|ungli|dawai|dawa|goli|kharoch|khujli|sujan|dard|ghav|chot|lag|gaya|gayi|chhota|batao|bataiye|dekho|dekh|pe|par|mein|me|ho|rahe|raha|rahi|rakhe)\b",
                q_low,
            )
        )
        if hinglish_hits >= 2:
            return "hi"

    return base


def _pick_vis_lang(
    lang: str,
    *,
    en: str,
    hi: str,
    hinglish: Optional[str] = None,
    garhwali: Optional[str] = None,
) -> str:
    code = _resolve_effective_language(lang)
    if code == "hi":
        return hi
    if code == "hinglish":
        return hinglish or hi
    if code == "garhwali":
        return garhwali or hi
    return en


def _language_target(language_hint: str) -> str:
    code = _resolve_effective_language(language_hint)
    if code == "hinglish":
        return "Hinglish (natural conversational Hindi written in Roman Latin script, avoiding pure English paragraphs)"
    if code == "hi":
        return "Hindi (natural pure Devanagari script with simple rural-friendly clinical terms; do NOT reply in English)"
    if code == "garhwali":
        return "Garhwali (respectful Uttarakhand Pahadi-Garhwali blended with clear Hindi Devanagari; do NOT reply in English)"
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
        lang_target = _language_target(_resolve_effective_language(language_hint, user_question, patient_context))
        ocr_snippet = (telemetry.get("ocr_text") or "").strip()[:1200]
        ctx_bits = []
        prior_summary = ""
        if patient_context:
            if patient_context.get("age"):
                ctx_bits.append(f"Age: {patient_context['age']}")
            if patient_context.get("gender"):
                ctx_bits.append(f"Gender: {patient_context['gender']}")
            if patient_context.get("pregnancy"):
                ctx_bits.append("Pregnant: Yes (apply pregnancy drug/herb precautions)")
            if patient_context.get("known_conditions"):
                ctx_bits.append(f"Known conditions: {', '.join(map(str, patient_context['known_conditions']))}")
            prior_summary = str(patient_context.get("prior_consultation_summary") or "").strip()

        prior_block = (
            f"\nONGOING CONSULTATION CONTEXT (The patient ALREADY shared these symptoms in earlier messages before uploading this photo):\n"
            f"\"{prior_summary}\"\n"
            "CRITICAL CLINICAL SYNTHESIS RULES WHEN CONTINUING AN ONGOING CONSULTATION:\n"
            "- NEVER ignore the patient's earlier verbal symptoms and NEVER restart the consultation from scratch.\n"
            "- In `key_findings` and `plain_language_summary`, EXPLICITLY combine BOTH what they told you earlier AND what you visibly see in the image (e.g., connect their reported warmth/pain/pus/itching with visible erythema/pustules/margins).\n"
            "- In `follow_up_questions`, do NOT repeat questions they already answered above! Ask the NEXT 1-2 missing diagnostic questions needed before finalizing treatment (such as duration, spread, prior creams/medicines applied, triggers, or medical conditions).\n"
            if prior_summary
            else ""
        )

        style_instruction = (
            "6. ONGOING DIAGNOSTIC STEP (DO NOT CONCLUDE TO FINAL REMEDY YET): Synthesize the earlier reported symptoms + photo findings in `plain_language_summary` in {lang_target}, state your preliminary clinical impression, and ask 1-2 targeted diagnostic follow-up questions (`follow_up_questions`) to narrow down diagnosis rather than jumping straight to a final prescription."
            if prior_summary
            else "6. CONVERSATIONAL OBSERVATION STYLE: Share clear visual observations and ask 1-2 short clarifying questions (`follow_up_questions`) naturally rather than acting like a closed final prescription."
        )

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
{prior_block}
OPTIONAL AUXILIARY SENSOR HINTS (may be incomplete/noisy—trust what YOU visually read in the image first):
- OCR text tokens spotted: {ocr_snippet if ocr_snippet else 'None'}
- CV erythema index: {telemetry.get('focal_erythema', 0):.3f} | Edge roughness: {telemetry.get('edge_roughness', 0):.3f} | High-redness area: {telemetry.get('lesion_pct', 0)}%

STRICT INSTRUCTIONS:
1. Honestly inspect what is actually in the photo. If the photo is too dark/blurry/blank-foil/non-medical to identify reliably, set detected_category="unclear", confidence_level="low", and explain in {lang_target} what specific retake is needed (e.g., flip blister strip to the printed text side).
2. For MEDICINE STRIPS / PRESCRIPTIONS: read every legible brand name, active salt composition + mg strength, standard usage, max daily dose/warnings, and interactions.
3. For SKIN / BODY PART / INJURY IMAGES: calmly describe what is visibly present (size, edges, redness, swelling, circular border vs dry eczema vs wheals vs superficial cut vs burn), name the body region if clear, give 2-3 visual possibilities with brief reasoning, and give practical first-aid or next steps.
4. CRITICAL WOUND / CUT TRIAGE CALIBRATION (DO NOT OVER-ESCALATE):
   - Small, shallow, superficial, or localized cuts/scrapes on a finger, hand, or skin with a small/moderate amount of localized blood are NORMAL MINOR INJURIES -> set recommended_tier = "Green" (simple home first-aid: wash with clean water, gentle pressure, clean dressing), OR "Amber" ONLY if dirty/rusted/gaping/infected or needing a tetanus/clinic check.
   - Reserve recommended_tier = "Red" STRICTLY for genuine life-threatening emergencies: spurting/arterial/uncontrolled heavy bleeding, deep gaping wounds with exposed tendon/bone, severe major burns, suspected bone fracture/deformity, or anaphylaxis/lip-throat swelling.
   - Do NOT declare an emergency over a small finger cut or localized blood smear.
5. STRICT LANGUAGE COMPLIANCE:
   - Write ALL human-readable fields — `classification_label`, `title`, `body_part_or_form`, `visual_observations`, `identified_items`, `differential_possibilities`, `key_findings`, `dosage_instructions`, `safety_warnings`, `ayurvedic_interaction_note`, `follow_up_questions`, and `plain_language_summary` — strictly in **{lang_target}**!
   - Only enum keys (`detected_category`, `confidence_level`, `recommended_tier`) stay exact English enum tokens, and chemical drug salts in `active_salts` keep standard generic salt names.
   - Never use the word "virgin" (always say "pure coconut oil" / "शुद्ध नारियल तेल"), and never produce weird literal mistranslations like "त्रिफला-जलेबी" (say "त्रिफला क्वाथ").
   - FORMAT CLEANLY: Do NOT use single-asterisk italics (*word*). When giving multi-step guidance in `dosage_instructions` or `plain_language_summary`, format each item cleanly on its own line as `- **शीर्षक:** विवरण`.
{style_instruction}

Return STRICT JSON matching this exact schema (no markdown fences):
{{
  "detected_category": "medicine_strip | prescription | skin_condition | body_part_injury | eye_oral_exam | unclear",
  "classification_label": "Concise visual classification headline written in {lang_target}",
  "title": "Patient-friendly short headline written in {lang_target}",
  "confidence_level": "high | moderate | low",
  "confidence_score": 0.0,
  "body_part_or_form": "Body region or medicine strip form written in {lang_target}",
  "visual_observations": ["3-4 concrete visual observations seen in the photo, written in {lang_target}"],
  "identified_items": ["Key recognized medicines/features written in {lang_target}"],
  "active_salts": ["Exact generic chemical salts + strengths if medicine, else empty array []"],
  "differential_possibilities": ["2-3 calm visual possibilities with brief reasoning, written in {lang_target}"],
  "key_findings": "Clear, calm visual explanation of what is observed, written strictly in {lang_target}",
  "dosage_instructions": "Simple immediate care/first-aid (for minor injury/skin) OR medicine usage note (for strip/Rx), written in {lang_target}",
  "safety_warnings": ["Calm conditional precautions (when to see a clinic/doctor), written in {lang_target}"],
  "ayurvedic_interaction_note": "Safe Ayurvedic/natural supportive tip or herb-drug spacing note written in {lang_target}",
  "recommended_tier": "Green | Amber | Red",
  "follow_up_questions": ["1-2 short follow-up questions in {lang_target} (e.g., pain/duration/how it happened)"],
  "plain_language_summary": "Warm, direct conversational visual observation in {lang_target} telling the patient what you see."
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
        language_hint: str = "hi",
    ) -> Dict[str, Any]:
        """Invokes Medical Vision MCP server tools to ground drug facts & clinical triage."""
        from app.mcp.medical_vision_mcp import (
            _has_severe_hemorrhage_or_red_cue,
            _is_minor_or_superficial_cut_text,
        )

        eff_lang = _resolve_effective_language(language_hint)
        cat = str(parsed.get("detected_category") or "unclear").lower()
        tools_used: List[str] = []
        verified_drug_facts: Optional[Dict[str, Any]] = None
        extra_warnings: List[str] = []
        advisory_append = ""
        tier = str(parsed.get("recommended_tier") or "Green")
        if tier not in ("Green", "Amber", "Red"):
            tier = "Green"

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
                        "language_hint": eff_lang,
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
            visual_desc = " ".join(
                [
                    str(parsed.get("classification_label") or ""),
                    str(parsed.get("key_findings") or ""),
                    " ".join(str(v) for v in (parsed.get("visual_observations") or [])),
                ]
            ).strip()
            triage_res = await call_mcp_tool(
                "triage_skin_and_body_part",
                {
                    "visual_condition": visual_desc,
                    "body_part": str(parsed.get("body_part_or_form") or cat),
                    "erythema_index": telemetry.get("focal_erythema"),
                    "lesion_pct": telemetry.get("lesion_pct"),
                    # Pass actual observed cues instead of conditional safety warnings
                    "red_flag_indicators": parsed.get("visual_observations") or [],
                    "language_hint": eff_lang,
                },
            )
            tools_used.append("triage_skin_and_body_part")

            tier_rank = {"Green": 1, "Amber": 2, "Red": 3}
            mcp_tier = triage_res.get("recommended_tier", "Green")
            visual_lower = f"{visual_desc} {parsed.get('body_part_or_form', '')}".lower()
            is_minor_cut = _is_minor_or_superficial_cut_text(visual_lower)
            has_severe = _has_severe_hemorrhage_or_red_cue(visual_lower)

            # Prevent minor superficial finger/hand cuts from sticking at "Red" even if LLM flagged it nervously
            if is_minor_cut and not has_severe:
                tier = mcp_tier if mcp_tier in ("Green", "Amber") else "Green"
            elif tier_rank.get(mcp_tier, 1) > tier_rank.get(tier, 1):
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

        eff_lang = _resolve_effective_language(language_hint, user_question, patient_context)

        try:
            base64_img, mime_type = cls._encode_image(image_bytes)
        except Exception as e:
            logger.error(f"[Vision] Image decoding error: {e}")
            return cls._fallback_response(norm_scan, eff_lang, conversation_id, error="Invalid image file")

        telemetry = await asyncio.to_thread(cls._extract_local_telemetry, image_bytes, norm_scan)
        prompt = cls._build_multimodal_prompt(
            norm_scan,
            eff_lang,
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

            mcp_data = await cls._ground_with_mcp(parsed, telemetry, patient_context, language_hint=eff_lang)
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
            conf_level = str(parsed.get("confidence_level") or "moderate").strip().lower()
            if conf_level not in ("high", "moderate", "low"):
                conf_level = "moderate"
            try:
                conf_score = max(0.0, min(1.0, float(raw_conf))) if raw_conf is not None else 0.0
            except Exception:
                conf_score = 0.0
            if conf_score <= 0.0 and cat != "unclear":
                conf_score = 0.90 if conf_level == "high" else (0.74 if conf_level == "moderate" else 0.45)

            default_title = _pick_vis_lang(
                eff_lang,
                en="Medical Image Observation",
                hi="तस्वीर का दृश्य अवलोकन",
                hinglish="Photo Visual Observation",
                garhwali="तस्वीर की जांच",
            )
            default_warning = _pick_vis_lang(
                eff_lang,
                en="Monitor closely and consult a doctor if symptoms worsen.",
                hi="यदि सूजन, मवाद या दर्द बढ़े तो नजदीकी डॉक्टर से जांच कराएं।",
                hinglish="Agar sujan, mawad ya dard badhe to doctor ko dikhayein.",
                garhwali="अगर सूजन या दर्द बढ़ो त डॉक्टर थैं दिखौण।",
            )

            return MedicalVisionResponse(
                conversation_id=conversation_id,
                scan_type=resolved_scan_type,
                detected_category=cat,
                classification_label=parsed.get("classification_label") or parsed.get("title") or default_title,
                confidence_level=conf_level,
                confidence_score=round(conf_score, 2),
                body_part_or_form=parsed.get("body_part_or_form"),
                title=parsed.get("title") or parsed.get("classification_label") or default_title,
                identified_items=[_sanitize_clinical_text(str(x)) for x in (parsed.get("identified_items") or []) if x],
                active_salts=[str(x) for x in (parsed.get("active_salts") or []) if x],
                visual_observations=[_sanitize_clinical_text(str(x)) for x in (parsed.get("visual_observations") or []) if x],
                differential_possibilities=[_sanitize_clinical_text(str(x)) for x in (parsed.get("differential_possibilities") or []) if x],
                key_findings=_sanitize_clinical_text(parsed.get("key_findings") or ""),
                dosage_instructions=_sanitize_clinical_text(parsed.get("dosage_instructions")),
                safety_warnings=[_sanitize_clinical_text(w) for w in (mcp_data["safety_warnings"] or [default_warning])],
                ayurvedic_interaction_note=_sanitize_clinical_text(mcp_data["ayurvedic_interaction_note"]),
                recommended_tier=mcp_data["recommended_tier"],
                plain_language_summary=_sanitize_clinical_text(parsed.get("plain_language_summary") or parsed.get("key_findings") or ""),
                follow_up_questions=[_sanitize_clinical_text(str(q)) for q in (parsed.get("follow_up_questions") or []) if q][:3],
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
                language_hint=eff_lang,
                conversation_id=conversation_id,
                base64_img=base64_img,
                mime_type=mime_type,
                patient_context=patient_context,
            )

        return await cls._offline_skin_cv_fallback(
            scan_type="symptom_skin" if norm_scan == "auto" else norm_scan,
            telemetry=telemetry,
            language_hint=eff_lang,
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
        eff_lang = _resolve_effective_language(language_hint)
        has_meaningful_text = bool(cleaned_text and len(re.sub(r"[^a-zA-Z0-9]", "", cleaned_text)) >= 3)

        if not has_meaningful_text:
            resp = cls._fallback_response(
                "prescription_medicine",
                eff_lang,
                conversation_id,
                image_url=f"data:{mime_type};base64,{base64_img}",
            )
            resp.detected_category = "unclear"
            resp.confidence_level = "low"
            resp.confidence_score = 0.25
            resp.recommended_tier = "Amber"
            resp.title = _pick_vis_lang(
                eff_lang,
                en="Medicine Scan (Clearer Image Needed)",
                hi="दवा की जांच (स्पष्ट फोटो की आवश्यकता)",
                hinglish="Dawa Jankari (Saaf Photo Ki Zaroorat)",
                garhwali="दवाई की फोटो साफ नी छ",
            )
            resp.classification_label = resp.title
            resp.key_findings = _pick_vis_lang(
                eff_lang,
                en="Could not clearly read printed medicine text offline. Capture the printed label side in bright light or type the medicine name in chat.",
                hi="तस्वीर में दवा का नाम स्पष्ट नहीं पढ़ा जा सका। कृपया स्ट्रिप की नाम व मात्रा (mg) वाली साइड अच्छी रोशनी में दोबारा अपलोड करें या नाम टाइप करें।",
                hinglish="Photo me dawai ka naam saaf nahi padha ja saka. Strip ki naam aur mg wali side roshni me dobara upload karein ya chat me naam likhein.",
                garhwali="फोटो मा दवाई को नौं साफ नि पढ़ी सक्या। साफ उजाला मा दुबारा फोटो खिंची भेजां या नौं लिखां।",
            )
            resp.plain_language_summary = resp.key_findings
            resp.vision_provider = "local-ocr-cv-fallback"
            return resp

        # Try Groq text reasoning + MCP drug lookup when OCR extracted real tokens
        parsed_text = await cls._invoke_groq_text_medicine(cleaned_text, eff_lang)
        seed_parsed: Dict[str, Any] = parsed_text or {
            "detected_category": "medicine_strip",
            "classification_label": extracted_lines[0],
            "title": extracted_lines[0],
            "identified_items": extracted_lines[:4],
            "active_salts": extracted_lines[:2],
            "key_findings": _pick_vis_lang(
                eff_lang,
                en=f"OCR extracted markings from medicine label: {cleaned_text[:140]}",
                hi=f"दवा की पट्टी/लेबल पर यह नाम पढ़ा गया है: {cleaned_text[:140]}",
                hinglish=f"Dawai ke patte par yeh naam dikha hai: {cleaned_text[:140]}",
                garhwali=f"दवाई का पत्ता मा यु नौं पढ़ी ग्या: {cleaned_text[:140]}",
            ),
            "dosage_instructions": _pick_vis_lang(
                eff_lang,
                en="Follow dosage instructions printed on the pack or prescribed by your doctor.",
                hi="कृपया डॉक्टर की पर्ची या पैकेट पर लिखे निर्देश के अनुसार ही खुराक लें।",
                hinglish="Doctor ki parchi ya strip par likhe niyam ke hisab se hi dawai lein.",
                garhwali="डॉक्टर की पर्ची का हिसाब से ही दवाई खायी।",
            ),
            "safety_warnings": [
                _pick_vis_lang(
                    eff_lang,
                    en="Verify expiry date and exact strength before consumption",
                    hi="सेवन से पहले स्ट्रिप पर समाप्ति तिथि (एक्सपायरी) और मात्रा अवश्य जांच लें।",
                    hinglish="Lene se pehle strip ki expiry date aur mg zaroor check karein.",
                    garhwali="खाण से पैली दवाई की एक्सपायरी तारीख देख ल्येण।",
                )
            ],
            "recommended_tier": "Green",
            "plain_language_summary": _pick_vis_lang(
                eff_lang,
                en=f"Identified medicine markings ({extracted_lines[0]}). Verify expiry and follow doctor guidance.",
                hi=f"तस्वीर में दवा ({extracted_lines[0]}) दिखाई दे रही है। कृपया एक्सपायरी की पुष्टि करें और यदि कोई प्रश्न हो तो पूछें।",
                hinglish=f"Photo me dawai ({extracted_lines[0]}) dikh rahi hai. Expiry check karein aur agar koi sawal ho to batayein.",
                garhwali=f"फोटो मा दवाई ({extracted_lines[0]}) दिखणी छ। एक्सपायरी देखी ल्येण।",
            ),
        }
        mcp_data = await cls._ground_with_mcp(seed_parsed, telemetry, patient_context, language_hint=eff_lang)
        return MedicalVisionResponse(
            conversation_id=conversation_id,
            scan_type="prescription_medicine",
            detected_category="medicine_strip",
            classification_label=seed_parsed.get("classification_label") or seed_parsed.get("title"),
            confidence_level="moderate",
            confidence_score=0.68,
            body_part_or_form=_pick_vis_lang(
                eff_lang,
                en="Medicine Blister Strip / Packaging",
                hi="दवा का पत्ता / पैकेजिंग",
                hinglish="Dawai ki Strip / Packaging",
                garhwali="दवाई को पत्तो / पैकेट",
            ),
            title=seed_parsed.get("title") or extracted_lines[0],
            identified_items=seed_parsed.get("identified_items") or extracted_lines[:4],
            active_salts=seed_parsed.get("active_salts") or [],
            visual_observations=[
                _pick_vis_lang(
                    eff_lang,
                    en=f"Label text spotted: {ln}",
                    hi=f"लेबल पर पढ़ा गया शब्द: {ln}",
                    hinglish=f"Label par dikha shabd: {ln}",
                    garhwali=f"लेबल पर दिख्यो: {ln}",
                )
                for ln in extracted_lines[:4]
            ],
            key_findings=seed_parsed.get("key_findings", ""),
            dosage_instructions=seed_parsed.get("dosage_instructions"),
            safety_warnings=mcp_data["safety_warnings"] or [
                _pick_vis_lang(
                    eff_lang,
                    en="Always verify expiry date on the strip",
                    hi="पट्टी पर एक्सपायरी तारीख हमेशा जांचें।",
                    hinglish="Strip par expiry date zaroor check karein.",
                    garhwali="पत्ता पर एक्सपायरी तारीख जरूर देखण।",
                )
            ],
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
        eff_lang = _resolve_effective_language(language_hint)
        annotated = telemetry.get("annotated_b64")
        final_img = annotated or f"data:{mime_type};base64,{base64_img}"

        mcp_data = await cls._ground_with_mcp(
            {
                "detected_category": "skin_condition",
                "classification_label": _pick_vis_lang(
                    eff_lang,
                    en="Localized Skin / Redness Observation",
                    hi="त्वचा पर लालिमा व सतही जांच",
                    hinglish="Skin par Lalima / Nishan ki Jaanch",
                    garhwali="खाल मा लालिमा की जांच",
                ),
                "body_part_or_form": _pick_vis_lang(
                    eff_lang,
                    en="Skin Surface",
                    hi="त्वचा की सतह",
                    hinglish="Twacha / Skin Surface",
                    garhwali="खाल को हिस्सो",
                ),
                "recommended_tier": "Amber" if focal > 0.34 else "Green",
            },
            telemetry,
            language_hint=eff_lang,
        )

        summary = _pick_vis_lang(
            eff_lang,
            en=f"Localized skin redness index measured {focal:.2f} ({pct}% highlighted region). Because cloud multimodal vision is currently unavailable, please tell me if there is itching, pain, a minor cut, or how long it has been there.",
            hi=f"तस्वीर की प्राथमिक जांच में प्रभावित हिस्से में लालिमा सूचकांक {focal:.2f} ({pct}% क्षेत्र) दिखाई दे रहा है। कृपया बताएं कि यहाँ खुजली, जलन, कोई छोटा कट है या यह कब से है?",
            hinglish=f"Photo ki prathmik jaanch me prabhavit hisse me lalima {focal:.2f} ({pct}% area) dikh rahi hai. Kripya batayein ki yahan khujli, jalan ya chhota cut hai aur yeh kab se hai?",
            garhwali=f"फोटो मा लालिमा {focal:.2f} ({pct}% हिस्सो) दिखणी छ। बतावां कि खुजली, जलन या छोटु कट छ और कब से छ?",
        )
        return MedicalVisionResponse(
            conversation_id=conversation_id,
            scan_type=scan_type,
            detected_category="skin_condition",
            classification_label=_pick_vis_lang(
                eff_lang,
                en="Visual Skin / Redness Assessment",
                hi="त्वचा लालिमा व निशान अवलोकन",
                hinglish="Skin Lalima / Nishan Observation",
                garhwali="खाल मा लालिमा की जांच",
            ),
            confidence_level="low",
            confidence_score=0.45,
            body_part_or_form=_pick_vis_lang(
                eff_lang,
                en="Skin Surface",
                hi="त्वचा की सतह",
                hinglish="Twacha ki Satah",
                garhwali="खाल की सतह",
            ),
            title=_pick_vis_lang(
                eff_lang,
                en="Skin / Visible Mark Observation",
                hi="त्वचा / निशान का दृश्य अवलोकन",
                hinglish="Skin / Nishan Observation",
                garhwali="खाल को दृश्य अवलोकन",
            ),
            identified_items=[
                _pick_vis_lang(eff_lang, en=f"Redness Index: {focal:.2f}", hi=f"लालिमा स्तर: {focal:.2f}", hinglish=f"Lalima Star: {focal:.2f}"),
                _pick_vis_lang(eff_lang, en=f"Border Texture: {roughness:.2f}", hi=f"किनारे की बनावट: {roughness:.2f}", hinglish=f"Kinare ki texture: {roughness:.2f}"),
                _pick_vis_lang(eff_lang, en=f"Highlighted Area: {pct}%", hi=f"प्रभावित क्षेत्र: {pct}%", hinglish=f"Prabhavit hissa: {pct}%"),
            ],
            visual_observations=[
                _pick_vis_lang(
                    eff_lang,
                    en=f"Measured localized redness {focal:.3f} across {pct}% of ROI",
                    hi=f"तस्वीर के मुख्य हिस्से में {pct}% क्षेत्र पर लालिमा/रंग बदलाव देखा गया (सूचकांक {focal:.2f})",
                    hinglish=f"Photo ke hisse me {pct}% area par lalima/nishan dekha gaya",
                    garhwali=f"फोटो मा {pct}% हिस्सा पर लालिमा दिखणी छ",
                )
            ],
            differential_possibilities=[
                _pick_vis_lang(eff_lang, en="Minor superficial irritation or small scratch/cut", hi="हल्की त्वचा जलन, खरोंच या छोटा सतही कट", hinglish="Halki skin jalan, kharonch ya chhota cut", garhwali="हल्की खाल की जलन या छोटु कट"),
                _pick_vis_lang(eff_lang, en="Localized dermatitis or mild rash", hi="स्थानीय एलर्जी या सामान्य रैश", hinglish="Sthaniya allergy ya halka rash", garhwali="स्थानीय एलर्जी या रैश"),
            ],
            key_findings=summary,
            dosage_instructions=_pick_vis_lang(
                eff_lang,
                en="Keep clean and dry with plain cool water; avoid scratching or harsh chemicals.",
                hi="हिस्से को साफ ठंडे पानी से धोकर सूखा व हवादार रखें; खुजलाएं या दबाएं नहीं।",
                hinglish="Saaf thande paani se dhokar dry rakhein; khujlayein nahi.",
                garhwali="साफ ठंडा पाणि से धोई सूखो रखण; खुजाण नि।",
            ),
            safety_warnings=mcp_data["safety_warnings"] or [
                _pick_vis_lang(
                    eff_lang,
                    en="Consult a doctor if redness spreads rapidly, swells severely, or develops pus.",
                    hi="यदि लालिमा तेजी से फैले, तेज सूजन या मवाद बने तो डॉक्टर को दिखाएं।",
                    hinglish="Agar lalima tezi se faile, sujan ya mawad bane to doctor ko dikhayein.",
                    garhwali="अगर लालिमा या सूजन बढ़े त डॉक्टर दिखौण।",
                )
            ],
            ayurvedic_interaction_note=mcp_data["ayurvedic_interaction_note"],
            recommended_tier=mcp_data["recommended_tier"],
            follow_up_questions=[
                _pick_vis_lang(
                    eff_lang,
                    en="Is there pain, itching, or minor bleeding, and when did it start?",
                    hi="क्या इसमें दर्द, खुजली या हल्का खून है, और यह कब शुरू हुआ?",
                    hinglish="Kya isme dard, khujli ya halka khoon hai, aur yeh kab shuru hua?",
                    garhwali="क्या यख मा दर्द या खुजली छ और कब से छ?",
                )
            ],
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
        eff_lang = _resolve_effective_language(language_hint)
        title = _pick_vis_lang(
            eff_lang,
            en="Medical Image Scan",
            hi="चिकित्सीय तस्वीर जांच",
            hinglish="Medical Photo Jaanch",
            garhwali="तस्वीर की जांच",
        )
        summary = _pick_vis_lang(
            eff_lang,
            en="Could not process this image file. Please upload a clear JPG, PNG, or WEBP photo.",
            hi="यह तस्वीर ठीक से प्रोसेस नहीं हो सकी। कृपया साफ JPG, PNG या WEBP फोटो दोबारा अपलोड करें।",
            hinglish="Yeh photo theek se process nahi ho saki. Kripya saaf JPG ya PNG photo dobara upload karein.",
            garhwali="फोटो ठीक से प्रोसेस नी ह्वे सकी। दुबारा साफ फोटो भेजां।",
        )
        return MedicalVisionResponse(
            conversation_id=conversation_id,
            scan_type=scan_type,
            detected_category="unclear",
            classification_label=title,
            confidence_level="low",
            confidence_score=0.0,
            title=title,
            identified_items=[error] if error else [],
            key_findings=summary,
            safety_warnings=[
                _pick_vis_lang(
                    eff_lang,
                    en="Do not guess medicines from an unclear photo.",
                    hi="अस्पष्ट फोटो देखकर दवा का अंदाजा न लगाएं।",
                    hinglish="Dhundhli photo dekhkar dawai ka andaza na lagayein.",
                    garhwali="धुंधली फोटो से दवाई को अंदाजो नि लगौण।",
                )
            ],
            recommended_tier="Amber",
            plain_language_summary=summary,
            vision_provider="fallback",
            image_url=image_url,
        )
