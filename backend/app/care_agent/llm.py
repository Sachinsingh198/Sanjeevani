"""
Isolated optional LLM adapter for Sanjeevani AI Care Agent.

Reads API configuration from app.config.settings in read-only mode WITHOUT
importing, wrapping, or altering the existing chatbot's responder_node or graph.
Falls back deterministically when keys/packages/connectivity are unavailable.
"""
import json
import re
from typing import Any, Dict, Optional
from app.config import settings
from app.core.logger import logger


def get_care_agent_llm_status() -> Dict[str, Any]:
    """Reports read-only LLM configuration status for Care Agent transparency."""
    if getattr(settings, "GROQ_API_KEY", "").strip():
        return {"configured": True, "provider": "groq", "model": settings.GROQ_MODEL}
    if getattr(settings, "GEMINI_API_KEY", "").strip():
        return {"configured": True, "provider": "gemini", "model": settings.GEMINI_MODEL}
    if getattr(settings, "SARVAM_API_KEY", "") and settings.SARVAM_API_KEY.strip():
        return {"configured": True, "provider": "sarvam", "model": settings.SARVAM_CHAT_MODEL}
    return {"configured": False, "provider": "deterministic", "model": "rule-based-planner-v1"}


def assist_goal_understanding(goal: str, language: str = "en") -> Dict[str, Any]:
    """
    Optionally structures goal intent & non-diagnostic search keywords using configured LLM.
    Strict JSON output with fast fallback to deterministic goal parsing — never blocks or crashes.
    """
    status = get_care_agent_llm_status()
    if not status["configured"]:
        return {"llm_used": False, **status}

    prompt = (
        "Classify this wellness/care-organization goal strictly into JSON (no prose, no diagnosis):\n"
        f"Goal: {goal[:500]}\n"
        'Schema: {"category": "sleep|appointment_prep|symptom_steps|task_organization|wellness_routine", '
        '"keywords": ["3 short search terms"], "summary": "one calm neutral sentence"}'
    )

    try:
        from langchain_core.messages import SystemMessage, HumanMessage

        client = None
        if status["provider"] == "groq":
            from langchain_groq import ChatGroq
            client = ChatGroq(
                api_key=settings.GROQ_API_KEY,
                model=settings.GROQ_MODEL,
                temperature=0.1,
                max_tokens=220,
                timeout=8,
            )
        elif status["provider"] == "gemini":
            from langchain_google_genai import ChatGoogleGenerativeAI
            client = ChatGoogleGenerativeAI(
                google_api_key=settings.GEMINI_API_KEY,
                model=settings.GEMINI_MODEL,
                temperature=0.1,
            )

        if client is None:
            return {"llm_used": False, "provider": "deterministic", "model": "rule-based-planner-v1"}

        resp = client.invoke([
            SystemMessage(content="You organize non-diagnostic health preparation tasks. Never diagnose or prescribe. Return valid JSON only."),
            HumanMessage(content=prompt),
        ])
        raw = str(getattr(resp, "content", "")).strip()
        match = re.search(r"\{.*\}", raw, flags=re.DOTALL)
        if not match:
            return {"llm_used": False, "provider": "deterministic", "reason": "non_json_llm_output"}
        parsed = json.loads(match.group(0))
        valid_categories = {"sleep", "appointment_prep", "symptom_steps", "task_organization", "wellness_routine"}
        cat = parsed.get("category")
        if cat not in valid_categories:
            cat = "task_organization"
        return {
            "llm_used": True,
            "provider": status["provider"],
            "model": status["model"],
            "category": cat,
            "keywords": [str(k)[:40] for k in (parsed.get("keywords") or [])[:4]],
            "summary": str(parsed.get("summary") or "")[:240],
        }
    except Exception as exc:
        logger.info(f"[CareAgent LLM] Falling back cleanly to deterministic planner: {type(exc).__name__}")
        return {"llm_used": False, "provider": "deterministic", "model": "rule-based-planner-v1", "fallback_reason": type(exc).__name__}
