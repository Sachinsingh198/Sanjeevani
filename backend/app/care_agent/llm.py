"""
Exclusive OpenRouter LLM Adapter for Sanjeevani AI Care.

ISOLATION DIRECTIVE:
- Zero imports from app.config.settings or existing Sanjeevani LLM wrappers.
- Never falls back to GROQ_API_KEY, GEMINI_API_KEY, or SARVAM_API_KEY.
- Uses ONLY OpenRouter via OpenRouterService; when unconfigured or invalid, reports
  explicit openrouter_key_missing / error status cleanly for honest UI disclosure.
"""
from typing import Any, Dict, List, Optional

from app.care_agent.openrouter_service import OpenRouterService
from app.care_agent.storage import CareAgentStorage


def _get_openrouter(storage: Optional[CareAgentStorage] = None) -> OpenRouterService:
    return OpenRouterService(storage or CareAgentStorage())


def get_care_agent_llm_status(storage: Optional[CareAgentStorage] = None) -> Dict[str, Any]:
    """Reports exclusive OpenRouter configuration status for Sanjeevani AI Care."""
    svc = _get_openrouter(storage)
    return svc.get_public_status()


def assist_goal_understanding(
    goal: str,
    language: str = "en",
    storage: Optional[CareAgentStorage] = None,
) -> Dict[str, Any]:
    """
    Uses OpenRouter (if user configured an OpenRouter key) to classify care goals,
    extract multi-goal intents, and identify clarification needs cleanly.
    Never falls back to Groq/Gemini/Sarvam; reports status honestly if key is missing.
    """
    svc = _get_openrouter(storage)
    status = svc.get_public_status()
    if not status["configured"]:
        return {
            "llm_used": False,
            "provider": "openrouter",
            "configured": False,
            "model": status["selected_model"],
            "error_code": "openrouter_key_missing",
        }

    prompt = (
        "Analyze this non-diagnostic patient care organization request into strict JSON only (no prose, no medical diagnosis):\n"
        f"Language preference: {language}\n"
        f"Request: {goal[:1000]}\n"
        'Schema: {"category": "appointment_prep|sleep|symptom_steps|task_organization|wellness_routine|document_review", '
        '"goals": ["ordered list of concise user goals detected"], '
        '"keywords": ["3-5 short search keywords"], '
        '"summary": "one calm neutral non-diagnostic summary sentence", '
        '"clarification_questions": ["any missing details like appointment date/time or report upload, max 2"]}'
    )

    resp = svc.chat_completion(
        messages=[
            {
                "role": "system",
                "content": (
                    "You are the Sanjeevani AI Care Goal Orchestrator. Extract non-diagnostic organizational "
                    "goals and preparation steps only. Never diagnose disease, prescribe medication, or alter doses. "
                    "Return valid JSON matching the requested schema."
                ),
            },
            {"role": "user", "content": prompt},
        ],
        expect_json=True,
        temperature=0.1,
        max_tokens=450,
    )

    if not resp.get("ok") or not isinstance(resp.get("parsed_json"), dict):
        return {
            "llm_used": False,
            "provider": "openrouter",
            "configured": True,
            "model": resp.get("model"),
            "error_code": resp.get("error_code", "openrouter_error"),
            "fallback_reason": resp.get("error"),
            "capability_warnings": resp.get("capability_warnings") or [],
        }

    parsed = resp["parsed_json"]
    valid_categories = {
        "appointment_prep",
        "sleep",
        "symptom_steps",
        "task_organization",
        "wellness_routine",
        "document_review",
    }
    cat = parsed.get("category")
    if cat not in valid_categories:
        cat = "task_organization"

    goals = [str(g).strip()[:160] for g in (parsed.get("goals") or []) if str(g).strip()][:5]
    return {
        "llm_used": True,
        "provider": "openrouter",
        "configured": True,
        "model": resp["model"],
        "category": cat,
        "goals": goals,
        "keywords": [str(k)[:40] for k in (parsed.get("keywords") or [])[:5]],
        "summary": str(parsed.get("summary") or "")[:300],
        "clarification_questions": [str(q)[:200] for q in (parsed.get("clarification_questions") or [])[:2]],
        "capability_warnings": resp.get("capability_warnings") or [],
    }


def interpret_medical_document_with_openrouter(
    raw_pages: List[Dict[str, Any]],
    image_data_urls: Optional[List[str]] = None,
    filename: str = "document",
    storage: Optional[CareAgentStorage] = None,
) -> Dict[str, Any]:
    """
    Runs OpenRouter-exclusive structured classification & field extraction over verified local OCR/PDF pages.
    Strictly separates document-grounded extracted facts from plain-language patient explanations
    and flags uncertain/missing/contradictory fields cleanly.
    """
    svc = _get_openrouter(storage)
    status = svc.get_public_status()
    if not status["configured"]:
        return {
            "ok": False,
            "error_code": "openrouter_key_missing",
            "error": "Configure an OpenRouter API key in AI Care Settings to run AI Document Interpretation.",
        }

    page_snippets = []
    for p in raw_pages[:6]:
        pnum = p.get("page_number", 1)
        text = str(p.get("extracted_text") or "")[:3000]
        conf = p.get("ocr_avg_confidence")
        low_lines = p.get("low_confidence_lines") or []
        page_snippets.append(
            f"--- PAGE {pnum} (method={p.get('extraction_method')}, ocr_conf={conf}, low_conf_count={len(low_lines)}) ---\n{text}"
        )

    doc_context = "\n\n".join(page_snippets)
    prompt = (
        f"File: {filename}\n"
        "Carefully extract ONLY facts directly visible in the document pages below into strict JSON.\n"
        "RULES:\n"
        "1. NEVER diagnose a disease or invent reference ranges, doses, or results not present in the source.\n"
        "2. If category is uncertain or text is unreadable, set document_type='uncertain' and lower confidence.\n"
        "3. Every extracted field MUST include 'source_page' (integer), 'confidence' (0.0-1.0), 'uncertainty_flag' (boolean), and 'uncertainty_reason'.\n"
        "4. Distinguish VERBATIM extracted text vs simple non-diagnostic explanation.\n"
        "5. Only propose NON-MEDICAL administrative/preparation follow-up tasks (no prescribing/dosing).\n\n"
        "REQUIRED JSON SCHEMA:\n"
        "{\n"
        '  "document_type": "laboratory_report|prescription|discharge_summary|doctors_note|imaging_report|general_health_document|uncertain",\n'
        '  "classification_confidence": 0.0,\n'
        '  "classification_reason": "short factual reason",\n'
        '  "extracted_fields": [\n'
        "    {\n"
        '      "field_group": "lab_result|medication|diagnosis_documented|procedure|instruction|observation|metadata",\n'
        '      "label": "Test or Medicine or Section Name",\n'
        '      "value": "Extracted result or written medication/finding",\n'
        '      "unit": "unit if lab result else empty string",\n'
        '      "reference_range": "written range if present else Not documented in original",\n'
        '      "frequency": "if prescription else empty string",\n'
        '      "duration": "if prescription else empty string",\n'
        '      "printed_expiry": "Medication packaging only. Exact printed EXP text or empty string. Never infer a date from manufacture or batch data.",\n'
        '      "instructions": "exact written instructions if present",\n'
        '      "source_page": 1,\n'
        '      "source_excerpt": "short exact quote from source text",\n'
        '      "confidence": 0.9,\n'
        '      "uncertainty_flag": false,\n'
        '      "uncertainty_reason": ""\n'
        "    }\n"
        "  ],\n"
        '  "uncertainties": ["list of unclear values, illegible OCR spans, or missing units/reference ranges"],\n'
        '  "summary": {\n'
        '    "facts_verified": ["bullet facts quoting source document"],\n'
        '    "simple_explanation": "plain calm non-diagnostic explanation for a patient/elderly reader",\n'
        '    "questions_for_doctor": ["2-4 practical questions to ask a qualified clinician"],\n'
        '    "safety_notice": "This explanation summarizes uploaded text only and is NOT a medical diagnosis."\n'
        "  },\n"
        '  "proposed_tasks": [\n'
        "    {\n"
        '      "title": "short non-medical preparation task",\n'
        '      "description": "administrative/follow-up task description",\n'
        '      "tool_name": "checklist_generation|reminder_preparation|task_creation|summary_generation",\n'
        '      "priority": "medium|high|low"\n'
        "    }\n"
        "  ]\n"
        "}\n\n"
        f"DOCUMENT TEXT BY PAGE:\n{doc_context}"
    )

    resp = svc.chat_completion(
        messages=[
            {
                "role": "system",
                "content": (
                    "You are the Sanjeevani Medical Document Intelligence Agent. Extract verbatim document facts strictly "
                    "with page provenance and honest uncertainty markers. Never diagnose disease, prescribe medication, "
                    "modify written medication instructions, or fabricate values. Output valid JSON only."
                ),
            },
            {"role": "user", "content": prompt},
        ],
        expect_json=True,
        image_data_urls=image_data_urls,
        temperature=0.05,
        max_tokens=1800,
        timeout=35.0,
    )

    return resp


def adapt_coordinator_plan_with_openrouter(
    goal: str,
    tasks_snapshot: List[Dict[str, Any]],
    user_feedback: str,
    storage: Optional[CareAgentStorage] = None,
) -> Dict[str, Any]:
    """Optional OpenRouter plan adaptation invoked ONLY when the user explicitly requests feedback-based revision."""
    svc = _get_openrouter(storage)
    if not svc.get_public_status()["configured"]:
        return {"ok": False, "error_code": "openrouter_key_missing", "error": "OpenRouter API key required to adapt plan with AI."}

    brief_tasks = [
        {"title": t["title"], "status": t["status"], "due_at": t.get("due_at"), "priority": t.get("priority")}
        for t in tasks_snapshot[:12]
    ]
    prompt = (
        f"Current Care Goal: {goal}\n"
        f"Existing Tasks: {brief_tasks}\n"
        f"User Feedback: {user_feedback[:600]}\n"
        'Return strict JSON: {"recommendation_summary": "short helpful adaptation explanation", '
        '"proposed_tasks": [{"title": "...", "description": "...", "tool_name": "checklist_generation|reminder_preparation|wellness_activity_lookup|task_creation", "priority": "medium"}]}'
    )
    return svc.chat_completion(
        messages=[
            {"role": "system", "content": "You adapt non-diagnostic patient care coordination plans safely. Return JSON only."},
            {"role": "user", "content": prompt},
        ],
        expect_json=True,
        temperature=0.15,
        max_tokens=700,
    )
