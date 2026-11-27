"""
Bounded, Verified Tools for Sanjeevani AI Care Agent.

Tools:
1. health_knowledge_retrieval — Curated public health knowledge retrieval (WHO, NHS, MedlinePlus, MoHFW).
2. care_task_planner — Structured non-diagnostic care preparation task generator.
3. task_management — Structured deliverable organizer & persistent task updater.
4. reminder_preparation — Strictly validated in-app pending reminder scheduler.
5. wellness_recommendation — Read-only adapter surfacing existing Sanjeevani Wellness Studio practices.
"""
import json
import os
import re
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from app.care_agent.safety import validate_tool_call_safety
from app.care_agent.storage import CareAgentStorage

_CURATED_KB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "knowledge_corpus.json")

# Accurate static mirror of practices already present in frontend/src/pages/WellnessStudio.jsx
# and frontend/src/lib/poseDetection.js (read-only reference without touching WellnessStudio).
EXISTING_WELLNESS_CATALOG: List[Dict[str, Any]] = [
    {
        "id": "relax-478",
        "type": "Pranayama",
        "title": "4-7-8 Deep Sleep Breathing",
        "title_hi": "4-7-8 सुखद निद्रा श्वास",
        "route": "/mitra/wellness",
        "duration": "5–8 mins",
        "goals": ["sleep", "wellness_routine", "symptom_steps"],
        "benefit": "Sedative rhythmic breathing pattern to settle racing thoughts before bedtime.",
        "caution_conditions": ["severe asthma", "copd"],
        "caution_note": "Keep holds gentle and stop if lightheaded.",
    },
    {
        "id": "bhramari",
        "type": "Pranayama",
        "title": "Bhramari (Humming Bee Breath)",
        "title_hi": "भ्रामरी प्राणायाम",
        "route": "/mitra/wellness",
        "duration": "5 mins",
        "goals": ["sleep", "wellness_routine", "appointment_prep", "task_organization"],
        "benefit": "Soothes nervous tension, eases headache pressure, and calms elevated stress before appointments.",
        "caution_conditions": ["ear infection"],
        "caution_note": "Avoid pressing ears forcefully during active ear infection.",
    },
    {
        "id": "box-breathing",
        "type": "Pranayama",
        "title": "Box Breathing (Samavritti Pranayama)",
        "title_hi": "समवृत्ति प्राणायाम",
        "route": "/mitra/wellness",
        "duration": "4–6 mins",
        "goals": ["appointment_prep", "wellness_routine", "task_organization"],
        "benefit": "Steadies pulse and relieves clinic-visit anxiety or stressful workdays.",
        "caution_conditions": [],
        "caution_note": "Comfortably rhythmic; pause anytime.",
    },
    {
        "id": "anulom-vilom",
        "type": "Pranayama",
        "title": "Anulom Vilom (Alternate Nostril Breathing)",
        "title_hi": "अनुलोम-विलोम प्राणायाम",
        "route": "/mitra/wellness",
        "duration": "6–10 mins",
        "goals": ["sleep", "wellness_routine", "symptom_steps"],
        "benefit": "Gentle nervous-system balancing and breathing ease.",
        "caution_conditions": [],
        "caution_note": "Do not force breath through a blocked nostril during heavy cold.",
    },
    {
        "id": "sahaj",
        "type": "Meditation",
        "title": "Sahaj Dhyan (Gentle Natural Breath Awareness)",
        "title_hi": "सहज ध्यान",
        "route": "/mitra/wellness/dhyan",
        "duration": "5–10 mins",
        "goals": ["sleep", "symptom_steps", "task_organization", "wellness_routine"],
        "benefit": "Effortless relaxation with zero breath-holding strain, ideal for elders and recovery rest.",
        "caution_conditions": [],
        "caution_note": "Safe seated or lying down rest practice.",
    },
    {
        "id": "tadasana",
        "type": "Yoga Asana",
        "title": "Tadasana (Mountain Pose)",
        "title_hi": "ताड़ासन (पर्वतासन)",
        "route": "/mitra/wellness/yoga",
        "duration": "3–5 mins",
        "goals": ["wellness_routine", "task_organization"],
        "benefit": "Gentle postural reset and calm breathing for long sitting days.",
        "caution_conditions": ["dizziness"],
        "caution_note": "Practice near a sturdy wall if feeling dizzy.",
    },
    {
        "id": "adhipati",
        "type": "Marma Point",
        "title": "Adhipati Marma (Crown Gentle Pressure)",
        "title_hi": "अधिपति मर्म",
        "route": "/mitra/wellness",
        "duration": "30–60 sec",
        "goals": ["sleep", "wellness_routine"],
        "benefit": "Soft circular scalp relaxation aiding evening wind-down.",
        "caution_conditions": [],
        "caution_note": "Gentle fingertip touch only.",
    },
]


def _load_knowledge_corpus() -> List[Dict[str, Any]]:
    if not os.path.exists(_CURATED_KB_PATH):
        return []
    with open(_CURATED_KB_PATH, "r", encoding="utf-8") as fh:
        data = json.load(fh)
    return data if isinstance(data, list) else []


def tool_health_knowledge_retrieval(query: str, category: Optional[str] = None) -> Dict[str, Any]:
    """
    Tool 1: Retrieves grounded educational articles strictly from curated local public-health KB.
    Honestly reports if KB file is missing or no match passes relevance threshold.
    """
    corpus = _load_knowledge_corpus()
    if not corpus:
        return {
            "ok": False,
            "tool": "health_knowledge_retrieval",
            "available": False,
            "articles": [],
            "error": "Curated health knowledge file is unavailable on disk; refusing to invent citations.",
        }

    tokens = [t for t in re.findall(r"[a-zA-Z0-9\u0900-\u097F]+", (query or "").lower()) if len(t) > 2]
    scored = []
    for entry in corpus:
        score = 0
        if category and entry.get("category") == category:
            score += 4
        haystack = " ".join([
            entry.get("title", ""),
            entry.get("summary", ""),
            " ".join(entry.get("topics") or []),
            " ".join(entry.get("practical_points") or []),
        ]).lower()
        for tok in tokens:
            if tok in haystack:
                score += 2
        if score > 0:
            scored.append((score, entry))

    scored.sort(key=lambda x: x[0], reverse=True)
    top_articles = [item[1] for item in scored[:2]]

    if not top_articles:
        return {
            "ok": False,
            "tool": "health_knowledge_retrieval",
            "available": True,
            "articles": [],
            "error": (
                f"No verified public-health document matched '{query}'. "
                "Care Agent will not fabricate external medical sources."
            ),
        }

    return {
        "ok": True,
        "tool": "health_knowledge_retrieval",
        "available": True,
        "source_scope": "Local Curated Public-Health Corpus (WHO / NHS / MedlinePlus / MoHFW)",
        "articles": top_articles,
        "simulated": False,
    }


def tool_care_task_planner(
    goal: str,
    category: str,
    context: Optional[Dict[str, Any]] = None,
    preferred_reminder_date: Optional[str] = None,
    preferred_reminder_time: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Tool 2: Converts a user goal into a bounded, structured preparation/care plan.
    Never creates autonomous medical diagnoses or prescriptions.
    """
    ctx = context or {}
    clean_goal = (goal or "").strip()
    now_dt = datetime.now()
    default_date = preferred_reminder_date or (now_dt + timedelta(days=1)).strftime("%Y-%m-%d")

    if category == "appointment_prep":
        tasks = [
            {
                "title": "Summarize top symptoms & concerns for your clinician",
                "description": "Record primary concerns cleanly without self-diagnosing so your doctor can prioritize them immediately.",
                "tool_name": "task_management",
                "tool_args": {
                    "template": "symptom_summary",
                    "goal": clean_goal,
                    "sections": ["Main concern(s)", "Start date & pattern", "What makes it better or worse", "Questions for doctor"],
                },
                "requires_approval": True,
            },
            {
                "title": "Organize duration timeline & current medication checklist",
                "description": "Build a structured list for current medicines, supplements, allergies, and home readings to take along.",
                "tool_name": "task_management",
                "tool_args": {
                    "template": "medication_visit_checklist",
                    "existing_conditions": ctx.get("conditions", []),
                    "sections": ["Current medicines & timings", "Allergies / herbals", "Recent BP / temperature / sugar notes"],
                },
                "requires_approval": True,
            },
            {
                "title": "Retrieve verified doctor visit preparation guide (MedlinePlus & NHS)",
                "description": "Fetch non-diagnostic public-health visit preparation questions and checklist guidance.",
                "tool_name": "health_knowledge_retrieval",
                "tool_args": {"query": f"doctor appointment prepare questions {clean_goal}", "category": "appointment_prep"},
                "requires_approval": True,
            },
            {
                "title": "Set pre-visit calming breathing exercise from Wellness Studio",
                "description": "Recommend a gentle 5-minute breathing exercise (Box Breathing / Bhramari) to ease clinic anxiety.",
                "tool_name": "wellness_recommendation",
                "tool_args": {"goal": clean_goal, "category": "appointment_prep", "conditions": ctx.get("conditions", [])},
                "requires_approval": True,
            },
            {
                "title": "Prepare pre-appointment review reminder",
                "description": "Validate and save an in-app pending reminder to review your papers and medicine bag before leaving.",
                "tool_name": "reminder_preparation",
                "tool_args": {
                    "title": "Review Doctor Appointment Checklist & Medicines",
                    "remind_date": default_date,
                    "remind_time": preferred_reminder_time or "08:30",
                    "notes": "Bring symptom timeline, written questions, current medicines, and ID.",
                },
                "requires_approval": True,
            },
        ]
    elif category == "sleep":
        tasks = [
            {
                "title": "Retrieve evidence-informed sleep hygiene guide (NHS & WHO)",
                "description": "Pull practical evening wind-down, light-dimming, and wake-schedule education.",
                "tool_name": "health_knowledge_retrieval",
                "tool_args": {"query": f"sleep hygiene bedtime routine {clean_goal}", "category": "sleep"},
                "requires_approval": True,
            },
            {
                "title": "Suggest gentle sleep wellness practices from Wellness Studio",
                "description": "Match safe Pranayama (4-7-8 / Bhramari) or Sahaj Dhyan relaxation activities to your evening goal.",
                "tool_name": "wellness_recommendation",
                "tool_args": {"goal": clean_goal, "category": "sleep", "conditions": ctx.get("conditions", [])},
                "requires_approval": True,
            },
            {
                "title": "Create a 3-anchor evening wind-down checklist",
                "description": "Organize caffeine cutoff, screen-off cue, and consistent lights-out check-in.",
                "tool_name": "task_management",
                "tool_args": {
                    "template": "sleep_wind_down_checklist",
                    "goal": clean_goal,
                    "sections": ["Afternoon caffeine cutoff", "60-min dim lights & calm breath", "7-day wake time log"],
                },
                "requires_approval": True,
            },
            {
                "title": "Prepare nightly wind-down in-app reminder",
                "description": "Validate time and create an in-app pending evening reminder (plus downloadable calendar .ics).",
                "tool_name": "reminder_preparation",
                "tool_args": {
                    "title": "Begin Evening Sleep Wind-Down Routine",
                    "remind_date": default_date,
                    "remind_time": preferred_reminder_time or "21:30",
                    "notes": "Dim bright screens, sip warm water if helpful, try 5 mins of 4-7-8 or Sahaj breathing.",
                },
                "requires_approval": True,
            },
        ]
    elif category == "symptom_steps":
        tasks = [
            {
                "title": "Retrieve safe symptom monitoring & hydration guidance (WHO & MoHFW)",
                "description": "Fetch verified general self-monitoring, rest, hydration, and PHC clinic-visit triggers.",
                "tool_name": "health_knowledge_retrieval",
                "tool_args": {"query": f"unwell monitor fever hydration {clean_goal}", "category": "symptom_steps"},
                "requires_approval": True,
            },
            {
                "title": "Build structured symptom & hydration log for clinician review",
                "description": "Create an organized tracker covering onset, temperature/readings, fluids, and warning signs.",
                "tool_name": "task_management",
                "tool_args": {
                    "template": "symptom_observation_log",
                    "goal": clean_goal,
                    "sections": ["Symptom timeline & temperature check", "Fluids / ORS log", "48-hour PHC escalation threshold"],
                },
                "requires_approval": True,
            },
            {
                "title": "Suggest low-exertion gentle recovery rest practice",
                "description": "Select zero-strain resting awareness practices compatible with recovery.",
                "tool_name": "wellness_recommendation",
                "tool_args": {"goal": clean_goal, "category": "symptom_steps", "conditions": ctx.get("conditions", [])},
                "requires_approval": True,
            },
            {
                "title": "Schedule symptom check-in reminder (PHC decision checkpoint)",
                "description": "Prepare a validated in-app pending reminder to reassess recovery and contact PHC/ASHA if unimproved.",
                "tool_name": "reminder_preparation",
                "tool_args": {
                    "title": "Check Recovery Progress / Contact PHC if Unwell",
                    "remind_date": default_date,
                    "remind_time": preferred_reminder_time or "10:00",
                    "notes": "Review temperature, hydration, and reach out to ASHA or PHC if symptoms worsen or persist >48h.",
                },
                "requires_approval": True,
            },
        ]
    elif category == "wellness_routine":
        tasks = [
            {
                "title": "Retrieve calm lifestyle & cardiovascular self-care guidance (WHO / NHS)",
                "description": "Gather public-health educational guidance on gentle activity, breathing, and balanced nutrition.",
                "tool_name": "health_knowledge_retrieval",
                "tool_args": {"query": f"wellness stress breathing lifestyle {clean_goal}", "category": "wellness_routine"},
                "requires_approval": True,
            },
            {
                "title": "Match breathing & posture practices from Wellness Studio",
                "description": "Suggest curated Pranayama, Dhyan, or beginner Yoga activities aligned with your goal.",
                "tool_name": "wellness_recommendation",
                "tool_args": {"goal": clean_goal, "category": "wellness_routine", "conditions": ctx.get("conditions", [])},
                "requires_approval": True,
            },
            {
                "title": "Create morning & afternoon daily wellness structure",
                "description": "Turn goals into manageable short daily anchors.",
                "tool_name": "task_management",
                "tool_args": {
                    "template": "daily_wellness_routine",
                    "goal": clean_goal,
                    "sections": ["Morning hydration & 5-min stretch", "Midday posture/breath pause", "Evening device wind-down"],
                },
                "requires_approval": True,
            },
            {
                "title": "Prepare daily practice in-app reminder",
                "description": "Save a validated morning wellness prompt with calendar export.",
                "tool_name": "reminder_preparation",
                "tool_args": {
                    "title": "Morning Sanjeevani Breathing & Stretch Session",
                    "remind_date": default_date,
                    "remind_time": preferred_reminder_time or "07:00",
                    "notes": "Start with 5 mins of Anulom Vilom or Tadasana inside Wellness Studio.",
                },
                "requires_approval": True,
            },
        ]
    else:  # task_organization (default)
        tasks = [
            {
                "title": "Retrieve health organization & medication-list checklist guide (WHO)",
                "description": "Pull WHO Medication Without Harm list-building recommendations and daily routine structure.",
                "tool_name": "health_knowledge_retrieval",
                "tool_args": {"query": f"organize health tasks medication checklist {clean_goal}", "category": "task_organization"},
                "requires_approval": True,
            },
            {
                "title": "Structure morning, midday & clinic-prep checklist",
                "description": "Organize scattered health reminders, hydration, and appointment items into clear slots.",
                "tool_name": "task_management",
                "tool_args": {
                    "template": "daily_care_organizer",
                    "goal": clean_goal,
                    "sections": ["Morning care check", "Prescribed medicine list check", "Upcoming follow-ups & documents"],
                },
                "requires_approval": True,
            },
            {
                "title": "Add balanced stress-relief break from Wellness Studio",
                "description": "Include one gentle breathing reset so daily routines remain calming rather than overwhelming.",
                "tool_name": "wellness_recommendation",
                "tool_args": {"goal": clean_goal, "category": "task_organization", "conditions": ctx.get("conditions", [])},
                "requires_approval": True,
            },
            {
                "title": "Prepare daily routine check-in reminder",
                "description": "Validate date/time and create a pending in-app review reminder.",
                "tool_name": "reminder_preparation",
                "tool_args": {
                    "title": "Daily Health Care Checklist Review",
                    "remind_date": default_date,
                    "remind_time": preferred_reminder_time or "09:00",
                    "notes": "Review today's care items, hydration, and upcoming clinic dates.",
                },
                "requires_approval": True,
            },
        ]

    return {
        "ok": True,
        "tool": "care_task_planner",
        "category": category,
        "tasks": tasks,
        "simulated": False,
    }


def tool_task_management(tool_args: Dict[str, Any]) -> Dict[str, Any]:
    """
    Tool 3: Generates structured, actionable checklist deliverables for a care organization step.
    """
    template = tool_args.get("template", "daily_care_organizer")
    sections = tool_args.get("sections") or ["Primary goal step", "Tracking cue", "Clinician review question"]
    goal = tool_args.get("goal", "")
    existing_conditions = tool_args.get("existing_conditions") or []

    checklist_items = []
    if template == "symptom_summary":
        checklist_items = [
            {"label": "Primary symptom / reason for visit", "prompt": "Write 1–2 plain sentences describing what bothers you most.", "done": False},
            {"label": "Onset & duration", "prompt": "Note exact date/days started and whether intermittent or constant.", "done": False},
            {"label": "Triggers & relief factors", "prompt": "Note what worsens or eases it (food, weather, exertion, rest).", "done": False},
            {"label": "Top 3 questions for the doctor", "prompt": "Example: 'What warning signs mean I should return promptly?'", "done": False},
        ]
    elif template == "medication_visit_checklist":
        checklist_items = [
            {"label": "Current prescription tablets / syrups", "prompt": "Carry strips/bottles or photo labels with strength & timing.", "done": False},
            {"label": "Herbal / over-the-counter items", "prompt": "Include any kadha, pain relievers, or supplements.", "done": False},
            {"label": "Known allergies & conditions", "prompt": f"Documented conditions to mention: {', '.join(existing_conditions) if existing_conditions else 'None entered yet'}", "done": False},
            {"label": "Recent measurements", "prompt": "Temperature, BP, blood sugar, or weight logs if measured.", "done": False},
        ]
    elif template == "sleep_wind_down_checklist":
        checklist_items = [
            {"label": "Tea / caffeine cutoff (~4 hrs before bed)", "prompt": "Switch to plain warm water after late afternoon.", "done": False},
            {"label": "Screen-off & dim lights (45–60 mins pre-bed)", "prompt": "Reduce bright phone glare before sleep.", "done": False},
            {"label": "5-minute calm breathing practice", "prompt": "Try 4-7-8 Deep Sleep Breathing or Sahaj Dhyan in Wellness Studio.", "done": False},
            {"label": "Fixed morning wake anchor", "prompt": "Keep wake-up within 30 mins daily and get morning daylight.", "done": False},
        ]
    elif template == "symptom_observation_log":
        checklist_items = [
            {"label": "Morning & evening temperature/comfort note", "prompt": "Track fever or discomfort twice daily without guessing diagnoses.", "done": False},
            {"label": "Oral hydration tally", "prompt": "Track steady small sips of safe clean water, soups, or ORS.", "done": False},
            {"label": "Rest & light nutrition", "prompt": "Prioritize quiet rest and freshly cooked light meals.", "done": False},
            {"label": "48–72 hour clinic checkpoint", "prompt": "Plan PHC / ASHA consultation if unimproved or new signs appear.", "done": False},
        ]
    else:
        checklist_items = [
            {"label": sec, "prompt": f"Organized action item aligned with: {goal[:90] or 'Daily care routine'}", "done": False}
            for sec in sections
        ]

    return {
        "ok": True,
        "tool": "task_management",
        "template": template,
        "structured_checklist": checklist_items,
        "item_count": len(checklist_items),
        "note": "Structured preparation checklist created and stored in task state.",
        "simulated": False,
    }


def tool_reminder_preparation(
    storage: CareAgentStorage,
    session_id: str,
    user_id: Optional[int],
    title: str,
    remind_date: str,
    remind_time: str,
    notes: str = "",
    plan_id: Optional[str] = None,
    task_id: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Tool 4: Strictly validates date/time inputs and saves an explicit IN-APP PENDING REMINDER.
    Never claims external SMS, WhatsApp, or OS push notification was sent.
    """
    clean_title = (title or "").strip()
    if len(clean_title) < 2:
        return {
            "ok": False,
            "tool": "reminder_preparation",
            "error": "Reminder title is required (at least 2 characters).",
        }

    raw_dt_str = f"{(remind_date or '').strip()} {(remind_time or '').strip()}"
    try:
        parsed_dt = datetime.strptime(raw_dt_str, "%Y-%m-%d %H:%M")
    except ValueError:
        return {
            "ok": False,
            "tool": "reminder_preparation",
            "error": (
                f"Invalid reminder date or time ('{raw_dt_str}'). "
                "Please provide a valid calendar date (YYYY-MM-DD) and 24-hour time (HH:MM)."
            ),
        }

    now_local = datetime.now()
    if parsed_dt < now_local - timedelta(hours=24):
        return {
            "ok": False,
            "tool": "reminder_preparation",
            "error": (
                f"Reminder date/time ({raw_dt_str}) is in the past. "
                "Please choose today or an upcoming date/time."
            ),
        }

    remind_at_iso = parsed_dt.strftime("%Y-%m-%dT%H:%M:00")
    record = storage.create_reminder(
        session_id=session_id,
        user_id=user_id,
        title=clean_title,
        remind_at_iso=remind_at_iso,
        notes=(notes or "").strip(),
        plan_id=plan_id,
        task_id=task_id,
    )

    return {
        "ok": True,
        "tool": "reminder_preparation",
        "reminder": record,
        "delivery_mode": "in_app_pending_reminder",
        "disclosure": (
            "Saved as an in-app pending reminder in Sanjeevani AI Care Agent. "
            "No external SMS, WhatsApp, email, or OS push notification was sent; "
            "you can also download an .ics calendar file from this task."
        ),
        "simulated": False,
    }


def tool_wellness_recommendation(
    goal: str,
    category: str,
    conditions: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """
    Tool 5: Suggests real activities already present in Sanjeevani Wellness Studio,
    applying safety filtering based on user-supplied conditions.
    """
    conds_lower = {str(c).strip().lower() for c in (conditions or []) if c}
    matched = []
    skipped_for_safety = []

    for item in EXISTING_WELLNESS_CATALOG:
        cautions = {c.lower() for c in item.get("caution_conditions") or []}
        conflict = conds_lower & cautions
        if conflict:
            skipped_for_safety.append({
                "title": item["title"],
                "reason": f"Excluded due to noted context ({', '.join(sorted(conflict))}): {item.get('caution_note')}",
            })
            continue

        score = 2 if category in item["goals"] else 0
        if any(w in item["benefit"].lower() or w in item["title"].lower() for w in re.findall(r"[a-z]{4,}", (goal or "").lower())):
            score += 2
        if score > 0:
            matched.append((score, item))

    matched.sort(key=lambda x: x[0], reverse=True)
    recommendations = [m[1] for m in matched[:3]]

    if not recommendations:
        recommendations = [item for item in EXISTING_WELLNESS_CATALOG if item["id"] in {"sahaj", "box-breathing"}]

    return {
        "ok": True,
        "tool": "wellness_recommendation",
        "catalog_source": "Sanjeevani Wellness Studio (/mitra/wellness)",
        "recommendations": recommendations,
        "filtered_out_notes": skipped_for_safety,
        "simulated": False,
    }


def execute_care_tool(
    tool_name: str,
    tool_args: Dict[str, Any],
    storage: CareAgentStorage,
    session_id: str,
    user_id: Optional[int] = None,
    plan_id: Optional[str] = None,
    task_id: Optional[str] = None,
    simulate_failure: bool = False,
) -> Dict[str, Any]:
    """
    Central validated tool dispatcher.
    1. Checks tool safety gate first.
    2. Handles explicit simulated failure cleanly (for failure-handling demos/tests).
    3. Executes real local tool and validates result structure.
    """
    safety_gate = validate_tool_call_safety(tool_name, tool_args or {})
    if not safety_gate["allowed"]:
        return {"ok": False, "tool": tool_name, "error": safety_gate["reason"], "safety_blocked": True}

    if simulate_failure:
        return {
            "ok": False,
            "tool": tool_name,
            "error": f"Simulated tool execution failure triggered cleanly for '{tool_name}'. You can retry or cancel this task.",
            "simulated_failure": True,
        }

    try:
        if tool_name == "health_knowledge_retrieval":
            res = tool_health_knowledge_retrieval(
                query=str(tool_args.get("query", "")),
                category=tool_args.get("category"),
            )
        elif tool_name == "care_task_planner":
            res = tool_care_task_planner(
                goal=str(tool_args.get("goal", "")),
                category=str(tool_args.get("category", "task_organization")),
                context=tool_args.get("context"),
            )
        elif tool_name == "task_management":
            res = tool_task_management(tool_args or {})
        elif tool_name == "reminder_preparation":
            res = tool_reminder_preparation(
                storage=storage,
                session_id=session_id,
                user_id=user_id,
                title=str(tool_args.get("title", "")),
                remind_date=str(tool_args.get("remind_date", "")),
                remind_time=str(tool_args.get("remind_time", "")),
                notes=str(tool_args.get("notes", "")),
                plan_id=plan_id,
                task_id=task_id,
            )
        elif tool_name == "wellness_recommendation":
            res = tool_wellness_recommendation(
                goal=str(tool_args.get("goal", "")),
                category=str(tool_args.get("category", "wellness_routine")),
                conditions=tool_args.get("conditions"),
            )
        else:
            return {"ok": False, "tool": tool_name, "error": f"Unknown tool: {tool_name}"}

        # Result Integrity Check: every tool must return explicit boolean `ok`
        if not isinstance(res, dict) or "ok" not in res:
            return {"ok": False, "tool": tool_name, "error": "Tool validation failed: malformed tool response."}
        return res
    except Exception as exc:
        return {"ok": False, "tool": tool_name, "error": f"Tool execution error: {type(exc).__name__}: {exc}"}
