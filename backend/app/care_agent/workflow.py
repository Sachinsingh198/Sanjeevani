"""
Isolated LangGraph StateGraph Workflow for Sanjeevani AI Care Orchestrator.

Architecture strictly independent from app/agents/graph.py (clinical chatbot):
  understand_goal -> safety_check -> [emergency_halt_node | gather_context -> generate_plan]

Execution of tools happens ONLY after explicit human approval in service.py,
with multi-goal decomposition, document-context checks, clarification prompts,
and task dependencies mapped cleanly.
"""
import re
from typing import Any, Dict, List, Optional, TypedDict
from langgraph.graph import StateGraph, END

from app.care_agent.llm import assist_goal_understanding, get_care_agent_llm_status
from app.care_agent.safety import evaluate_goal_safety
from app.care_agent.storage import CareAgentStorage
from app.care_agent.tools import tool_care_task_planner


class CareAgentGraphState(TypedDict, total=False):
    session_id: str
    goal: str
    language: str
    user_context: Dict[str, Any]
    preferred_reminder_date: Optional[str]
    preferred_reminder_time: Optional[str]

    goal_category: str
    detected_goals: List[str]
    goal_keywords: List[str]
    goal_summary: str
    clarification_questions: List[str]
    llm_metadata: Dict[str, Any]
    safety_evaluation: Dict[str, Any]
    gathered_context: Dict[str, Any]
    planned_tasks_spec: List[Dict[str, Any]]
    workflow_stage: str
    trace_events: List[Dict[str, str]]


def _extract_multiple_goals_deterministic(goal: str) -> List[str]:
    text = (goal or "").strip()
    goals: List[str] = []
    lowered = text.lower()
    if any(k in lowered for k in ("appointment", "doctor", "visit", "clinic", "phc", "डॉक्टर", "अपॉइंटमेंट")):
        goals.append("Prepare for upcoming doctor/clinic appointment")
    if any(k in lowered for k in ("report", "uploaded", "document", "lab", "prescription", "pdf", "रिपोर्ट", "पर्चा")):
        goals.append("Review uploaded medical document & extract verified findings")
    if any(k in lowered for k in ("question", "checklist", "ask", "सवाल", "चेकलिस्ट")):
        goals.append("Generate clinician questions & visit checklist")
    if any(k in lowered for k in ("remind", "tomorrow", "evening", "morning", "schedule", "याद", "रिमाइंडर")):
        goals.append("Prepare validated reminder schedule")
    if any(k in lowered for k in ("sleep", "insomnia", "bedtime", "नींद")):
        goals.append("Build calming evening wind-down & sleep routine")
    if any(k in lowered for k in ("yoga", "breathing", "pranayama", "stress", "wellness", "योग", "प्राणायाम")):
        goals.append("Select safe Wellness Studio practices")

    if not goals:
        clauses = [c.strip(" .") for c in re.split(r"[.;\n]+|\band then\b", text, flags=re.IGNORECASE) if len(c.strip()) > 6]
        goals = clauses[:4] if len(clauses) > 1 else [text[:160]]
    return goals[:5]


def _deterministic_classify_goal(goal: str) -> Dict[str, Any]:
    text = (goal or "").lower()
    goals = _extract_multiple_goals_deterministic(goal)
    if any(k in text for k in ("report", "document", "prescription", "lab", "pdf", "रिपोर्ट")) and not any(k in text for k in ("appointment", "doctor")):
        return {
            "category": "document_review",
            "goals": goals,
            "keywords": ["document review", "checklist", "follow-up reminder"],
            "summary": "Review uploaded document, organize questions cleanly, and prepare approved follow-up reminders.",
        }
    if any(k in text for k in ("appointment", "doctor", "visit", "clinic", "hospital", "phc", "डॉक्टर", "अस्पताल", "अपॉइंटमेंट")):
        return {
            "category": "appointment_prep",
            "goals": goals,
            "keywords": ["doctor appointment", "symptom timeline", "medication list"],
            "summary": "Prepare symptom notes, report questions, medication list, and reminder for an upcoming clinical visit.",
        }
    if any(k in text for k in ("sleep", "insomnia", "bedtime", "awake", "night", "नींद", "अनिद्रा", "सोने")):
        return {
            "category": "sleep",
            "goals": goals,
            "keywords": ["sleep hygiene", "evening wind-down", "breathing"],
            "summary": "Organize gentle evening wind-down habits, NHS/WHO sleep guidance, and Wellness Studio breathing support.",
        }
    if any(k in text for k in ("unwell", "sick", "fever", "cough", "cold", "weak", "pain", "headache", "बीमार", "तबीयत", "बुखार", "जुकाम", "कमजोरी")):
        return {
            "category": "symptom_steps",
            "goals": goals,
            "keywords": ["symptom monitoring", "hydration", "clinic visit triggers"],
            "summary": "Create non-diagnostic tracking steps, safe hydration info, and clinic follow-up thresholds while feeling unwell.",
        }
    if any(k in text for k in ("stress", "anxious", "calm", "yoga", "breathing", "bp", "pressure", "wellness", "योग", "प्राणायाम", "तनाव")):
        return {
            "category": "wellness_routine",
            "goals": goals,
            "keywords": ["breathing", "wellness routine", "gentle movement"],
            "summary": "Combine public-health wellness fundamentals with curated Sanjeevani Wellness Studio activities.",
        }
    return {
        "category": "task_organization",
        "goals": goals,
        "keywords": ["health checklist", "daily routine", "medication organization"],
        "summary": "Organize health-related routines, daily reminders, and verified educational references into trackable tasks.",
    }


def understand_goal_node(state: CareAgentGraphState) -> Dict[str, Any]:
    goal = state.get("goal", "")
    lang = state.get("language", "en")
    ctx = state.get("user_context") or {}

    det = _deterministic_classify_goal(goal)
    db_path = ctx.get("_storage_db_path")
    st_obj = CareAgentStorage(db_path=db_path) if db_path else None
    # Use OpenRouter exclusively only if configured cleanly
    llm_info = assist_goal_understanding(goal, language=lang, storage=st_obj)

    category = llm_info.get("category") if llm_info.get("llm_used") else det["category"]
    detected_goals = llm_info.get("goals") if (llm_info.get("llm_used") and llm_info.get("goals")) else det["goals"]
    keywords = llm_info.get("keywords") or det["keywords"]
    summary = llm_info.get("summary") or det["summary"]

    clarifications = list(llm_info.get("clarification_questions") or [])
    lower_g = (goal or "").lower()
    if any(k in lower_g for k in ("report", "uploaded", "document", "pdf")) and not ctx.get("has_uploaded_document"):
        clarifications.append("No document is currently attached to this session — upload your PDF/image in Document Intelligence first or run Demo A.")
    if any(k in lower_g for k in ("remind", "evening", "tomorrow")) and not state.get("preferred_reminder_date"):
        clarifications.append("Reminder timing defaulted to tomorrow — adjust exact date and time in the Approval Panel before confirming.")

    events = list(state.get("trace_events") or [])
    mode_note = (
        f"Reasoned via OpenRouter ({llm_info.get('model')})"
        if llm_info.get("llm_used")
        else "Deterministic multi-goal parser (OpenRouter unconfigured/offline)"
    )
    events.append({
        "stage": "understanding_goal",
        "status": "completed",
        "summary": f"Extracted {len(detected_goals)} goal(s) under '{category}' workflow. {mode_note}.",
    })

    return {
        "goal_category": category,
        "detected_goals": detected_goals,
        "goal_keywords": keywords,
        "goal_summary": summary,
        "clarification_questions": clarifications[:3],
        "llm_metadata": llm_info if llm_info.get("llm_used") else get_care_agent_llm_status(st_obj),
        "workflow_stage": "understanding_goal",
        "trace_events": events,
    }


def safety_check_node(state: CareAgentGraphState) -> Dict[str, Any]:
    goal = state.get("goal", "")
    user_ctx = state.get("user_context") or {}
    safety_eval = evaluate_goal_safety(goal, user_ctx)

    events = list(state.get("trace_events") or [])
    if safety_eval.get("emergency_halt"):
        events.append({
            "stage": "safety_check",
            "status": "emergency_halt",
            "summary": "Urgent red-flag symptoms detected; paused routine planning and surfaced 108/emergency helplines.",
        })
    else:
        notices = safety_eval.get("boundary_notices") or []
        note = notices[0] if notices else "Passed deterministic healthcare safety & non-prescribing checks."
        events.append({"stage": "safety_check", "status": "completed", "summary": note})

    return {"safety_evaluation": safety_eval, "trace_events": events}


def _route_after_safety(state: CareAgentGraphState) -> str:
    safety_eval = state.get("safety_evaluation") or {}
    return "emergency" if safety_eval.get("emergency_halt") else "proceed"


def emergency_halt_node(state: CareAgentGraphState) -> Dict[str, Any]:
    events = list(state.get("trace_events") or [])
    events.append({
        "stage": "emergency_alert",
        "status": "completed",
        "summary": "Provided urgent emergency helpline guidance (108 / 112 / 104 / 14416) immediately without routine tool execution.",
    })
    return {
        "workflow_stage": "emergency_alert",
        "planned_tasks_spec": [],
        "gathered_context": {
            "emergency_bypassed_planning": True,
            "reason": "Safety protocol prevents delaying urgent care behind multi-step planning.",
        },
        "trace_events": events,
    }


def gather_context_node(state: CareAgentGraphState) -> Dict[str, Any]:
    user_ctx = state.get("user_context") or {}
    category = state.get("goal_category", "task_organization")
    conditions = [str(c).strip() for c in (user_ctx.get("conditions") or []) if str(c).strip()]

    available_tools = [
        "document_retrieval",
        "checklist_generation",
        "health_knowledge_retrieval",
        "task_management",
        "wellness_recommendation",
        "reminder_preparation",
    ]
    gathered = {
        "goal_summary": state.get("goal_summary"),
        "detected_goals": state.get("detected_goals") or [],
        "clarification_questions": state.get("clarification_questions") or [],
        "keywords": state.get("goal_keywords") or [],
        "user_supplied_conditions": conditions,
        "has_uploaded_document": bool(user_ctx.get("has_uploaded_document")),
        "latest_doc_id": user_ctx.get("latest_doc_id"),
        "preferred_time_of_day": user_ctx.get("preferred_time") or "flexible",
        "candidate_tools": available_tools,
        "privacy_scope": "Minimum non-PII goal & AI Care session document refs only; existing medical chat stays untouched.",
        "llm_mode": state.get("llm_metadata") or get_care_agent_llm_status(
            CareAgentStorage(db_path=user_ctx.get("_storage_db_path")) if user_ctx.get("_storage_db_path") else None
        ),
    }

    events = list(state.get("trace_events") or [])
    events.append({
        "stage": "gathering_context",
        "status": "completed",
        "summary": f"Gathered minimum context for '{category}' and matched bounded tools cleanly.",
    })

    return {"gathered_context": gathered, "workflow_stage": "gathering_context", "trace_events": events}


def generate_plan_node(state: CareAgentGraphState) -> Dict[str, Any]:
    goal = state.get("goal", "")
    category = state.get("goal_category", "task_organization")
    gathered = state.get("gathered_context") or {}
    user_ctx = state.get("user_context") or {}
    ctx_payload = {
        "conditions": gathered.get("user_supplied_conditions") or [],
        "has_uploaded_document": gathered.get("has_uploaded_document"),
        "latest_doc_id": gathered.get("latest_doc_id"),
        "source": user_ctx.get("source") or "care_coordinator",
    }

    plan_res = tool_care_task_planner(
        goal=goal,
        category=category,
        context=ctx_payload,
        preferred_reminder_date=state.get("preferred_reminder_date"),
        preferred_reminder_time=state.get("preferred_reminder_time"),
        detected_goals=state.get("detected_goals"),
    )
    tasks_spec = plan_res.get("tasks") or []

    events = list(state.get("trace_events") or [])
    events.append({
        "stage": "creating_plan",
        "tool_name": "care_task_planner",
        "status": "completed",
        "summary": f"Prepared {len(tasks_spec)} dependent action step(s) awaiting explicit user approval.",
    })
    events.append({
        "stage": "waiting_for_approval",
        "status": "pending",
        "summary": "Waiting for user review and approval — zero tools executed autonomously.",
    })

    return {
        "planned_tasks_spec": tasks_spec,
        "workflow_stage": "waiting_for_approval",
        "trace_events": events,
    }


def build_care_agent_graph():
    builder = StateGraph(CareAgentGraphState)
    builder.add_node("understand_goal", understand_goal_node)
    builder.add_node("safety_check", safety_check_node)
    builder.add_node("emergency_halt", emergency_halt_node)
    builder.add_node("gather_context", gather_context_node)
    builder.add_node("generate_plan", generate_plan_node)

    builder.set_entry_point("understand_goal")
    builder.add_edge("understand_goal", "safety_check")
    builder.add_conditional_edges(
        "safety_check",
        _route_after_safety,
        {"emergency": "emergency_halt", "proceed": "gather_context"},
    )
    builder.add_edge("emergency_halt", END)
    builder.add_edge("gather_context", "generate_plan")
    builder.add_edge("generate_plan", END)
    return builder.compile()


care_agent_planning_graph = build_care_agent_graph()
