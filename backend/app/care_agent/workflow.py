"""
Isolated LangGraph StateGraph Workflow for Sanjeevani AI Care Agent.

Architecture strictly independent from app/agents/graph.py (clinical chatbot):
  understand_goal -> safety_check -> [emergency_halt_node | gather_context -> generate_plan]

Notice execution of tools happens ONLY after explicit human approval in service.py,
implementing genuine human-in-the-loop planning -> approval -> execution -> validation.
"""
import re
from typing import Any, Dict, List, Optional, TypedDict
from langgraph.graph import StateGraph, END

from app.care_agent.llm import assist_goal_understanding, get_care_agent_llm_status
from app.care_agent.safety import evaluate_goal_safety
from app.care_agent.tools import tool_care_task_planner


class CareAgentGraphState(TypedDict, total=False):
    session_id: str
    goal: str
    language: str
    user_context: Dict[str, Any]
    preferred_reminder_date: Optional[str]
    preferred_reminder_time: Optional[str]

    # Workflow outputs
    goal_category: str
    goal_keywords: List[str]
    goal_summary: str
    llm_metadata: Dict[str, Any]
    safety_evaluation: Dict[str, Any]
    gathered_context: Dict[str, Any]
    planned_tasks_spec: List[Dict[str, Any]]
    workflow_stage: str
    trace_events: List[Dict[str, str]]


def _deterministic_classify_goal(goal: str) -> Dict[str, Any]:
    text = (goal or "").lower()
    if any(k in text for k in ("appointment", "doctor", "visit", "clinic", "hospital", "phc", "डॉक्टर", "अस्पताल", "अपॉइंटमेंट")):
        return {
            "category": "appointment_prep",
            "keywords": ["doctor appointment", "symptom timeline", "medication list"],
            "summary": "Prepare symptom notes, medication list, questions, and reminder for an upcoming clinical visit.",
        }
    if any(k in text for k in ("sleep", "insomnia", "bedtime", "awake", "night", "नींद", "अनिद्रा", "सोने")):
        return {
            "category": "sleep",
            "keywords": ["sleep hygiene", "evening wind-down", "breathing"],
            "summary": "Organize gentle evening wind-down habits, NHS/WHO sleep guidance, and Wellness Studio breathing support.",
        }
    if any(k in text for k in ("unwell", "sick", "fever", "cough", "cold", "weak", "pain", "headache", "बीमार", "तबीयत", "बुखार", "जुकाम", "कमजोरी")):
        return {
            "category": "symptom_steps",
            "keywords": ["symptom monitoring", "hydration", "clinic visit triggers"],
            "summary": "Create non-diagnostic tracking steps, safe hydration info, and clinic follow-up thresholds while feeling unwell.",
        }
    if any(k in text for k in ("stress", "anxious", "calm", "yoga", "breathing", "bp", "pressure", "wellness", "योग", "प्राणायाम", "तनाव")):
        return {
            "category": "wellness_routine",
            "keywords": ["breathing", "wellness routine", "gentle movement"],
            "summary": "Combine public-health wellness fundamentals with curated Sanjeevani Wellness Studio activities.",
        }
    return {
        "category": "task_organization",
        "keywords": ["health checklist", "daily routine", "medication organization"],
        "summary": "Organize health-related routines, daily reminders, and verified educational references into trackable tasks.",
    }


def understand_goal_node(state: CareAgentGraphState) -> Dict[str, Any]:
    goal = state.get("goal", "")
    lang = state.get("language", "en")

    det = _deterministic_classify_goal(goal)
    llm_info = assist_goal_understanding(goal, language=lang)

    category = llm_info.get("category") if llm_info.get("llm_used") else det["category"]
    keywords = llm_info.get("keywords") or det["keywords"]
    summary = llm_info.get("summary") or det["summary"]

    events = list(state.get("trace_events") or [])
    mode_note = (
        f"Assisted by {llm_info.get('provider')} ({llm_info.get('model')})"
        if llm_info.get("llm_used")
        else "Deterministic structured goal parser (zero-dependency offline-ready)"
    )
    events.append({
        "stage": "understanding_goal",
        "status": "completed",
        "summary": f"Classified goal into '{category}' workflow. {mode_note}.",
    })

    return {
        "goal_category": category,
        "goal_keywords": keywords,
        "goal_summary": summary,
        "llm_metadata": llm_info if llm_info.get("llm_used") else get_care_agent_llm_status(),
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
            "summary": "Urgent red-flag symptoms detected; paused routine task planning and prioritized 108/emergency guidance.",
        })
    else:
        notices = safety_eval.get("boundary_notices") or []
        note = notices[0] if notices else "Passed deterministic non-diagnostic healthcare safety guardrails."
        events.append({
            "stage": "safety_check",
            "status": "completed",
            "summary": note,
        })

    return {
        "safety_evaluation": safety_eval,
        "trace_events": events,
    }


def _route_after_safety(state: CareAgentGraphState) -> str:
    safety_eval = state.get("safety_evaluation") or {}
    if safety_eval.get("emergency_halt"):
        return "emergency"
    return "proceed"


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
        "health_knowledge_retrieval",
        "task_management",
        "wellness_recommendation",
        "reminder_preparation",
    ]
    gathered = {
        "goal_summary": state.get("goal_summary"),
        "keywords": state.get("goal_keywords") or [],
        "user_supplied_conditions": conditions,
        "preferred_time_of_day": user_ctx.get("preferred_time") or "flexible",
        "candidate_tools": available_tools,
        "privacy_scope": "Minimum non-PII goal context only; does not modify medical or chat records.",
        "llm_mode": state.get("llm_metadata") or get_care_agent_llm_status(),
    }

    events = list(state.get("trace_events") or [])
    events.append({
        "stage": "gathering_context",
        "status": "completed",
        "summary": f"Gathered minimum context for '{category}' and selected bounded tools: {', '.join(available_tools)}.",
    })

    return {
        "gathered_context": gathered,
        "workflow_stage": "gathering_context",
        "trace_events": events,
    }


def generate_plan_node(state: CareAgentGraphState) -> Dict[str, Any]:
    goal = state.get("goal", "")
    category = state.get("goal_category", "task_organization")
    gathered = state.get("gathered_context") or {}
    ctx_payload = {"conditions": gathered.get("user_supplied_conditions") or []}

    plan_res = tool_care_task_planner(
        goal=goal,
        category=category,
        context=ctx_payload,
        preferred_reminder_date=state.get("preferred_reminder_date"),
        preferred_reminder_time=state.get("preferred_reminder_time"),
    )
    tasks_spec = plan_res.get("tasks") or []

    events = list(state.get("trace_events") or [])
    events.append({
        "stage": "creating_plan",
        "tool_name": "care_task_planner",
        "status": "completed",
        "summary": f"Generated {len(tasks_spec)} structured preparation/care tasks requiring user approval.",
    })
    events.append({
        "stage": "waiting_for_approval",
        "status": "pending",
        "summary": "Waiting for explicit user approval before running tools or creating reminders.",
    })

    return {
        "planned_tasks_spec": tasks_spec,
        "workflow_stage": "waiting_for_approval",
        "trace_events": events,
    }


def build_care_agent_planning_graph():
    graph = StateGraph(CareAgentGraphState)
    graph.add_node("understand_goal", understand_goal_node)
    graph.add_node("safety_check", safety_check_node)
    graph.add_node("emergency_halt", emergency_halt_node)
    graph.add_node("gather_context", gather_context_node)
    graph.add_node("generate_plan", generate_plan_node)

    graph.set_entry_point("understand_goal")
    graph.add_edge("understand_goal", "safety_check")
    graph.add_conditional_edges(
        "safety_check",
        _route_after_safety,
        {"emergency": "emergency_halt", "proceed": "gather_context"},
    )
    graph.add_edge("emergency_halt", END)
    graph.add_edge("gather_context", "generate_plan")
    graph.add_edge("generate_plan", END)
    return graph.compile()


care_agent_planning_graph = build_care_agent_planning_graph()
