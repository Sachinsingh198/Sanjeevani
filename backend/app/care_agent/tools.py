"""
Bounded, Verified Tools for Sanjeevani AI Care.

Strictly scoped, validated, observable, and permission-controlled tools:
- health_knowledge_retrieval — Curated public-health knowledge retrieval (WHO, NHS, MedlinePlus, MoHFW)
- care_task_planner — Multi-goal task & dependency decomposition
- task_management / task_creation / checklist_generation — Structured deliverable organizer & persistent tasks
- task_update — Validated task status/priority updates
- reminder_preparation — Strictly validated in-app pending reminder scheduler (+ .ics export)
- wellness_recommendation / wellness_activity_lookup — Read-only adapter to Wellness Studio practices
- document_retrieval / document_summarization — Scoped lookup over user's session documents in care_agent.db
- summary_generation — Grounded preparation brief generator (zero fabricated clinical claims)
"""
import json
import os
import re
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional

from app.care_agent.safety import validate_tool_call_safety
from app.care_agent.storage import CareAgentStorage

_CURATED_KB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "knowledge_corpus.json")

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


def tool_document_retrieval(storage: CareAgentStorage, session_id: str, doc_id: Optional[str] = None) -> Dict[str, Any]:
    """Retrieves verified uploaded/analyzed documents strictly scoped to the user's current session."""
    docs = storage.list_documents_for_session(session_id)
    if doc_id:
        docs = [d for d in docs if d["doc_id"] == doc_id]
    if not docs:
        return {
            "ok": False,
            "tool": "document_retrieval",
            "documents": [],
            "error": "No uploaded or analyzed medical document was found in this AI Care session. Upload a document in Document Intelligence first (or load Demo A).",
        }
    summaries = []
    for d in docs[:3]:
        summaries.append({
            "doc_id": d["doc_id"],
            "filename": d["filename"],
            "document_type": d["document_type"],
            "page_count": d["page_count"],
            "extracted_fields_count": len(d.get("extracted_fields") or []),
            "extracted_fields": (d.get("extracted_fields") or [])[:12],
            "uncertainties": d.get("uncertainties") or [],
            "summary": d.get("summary") or {},
            "is_demo": d.get("is_demo", False),
        })
    return {
        "ok": True,
        "tool": "document_retrieval",
        "document_count": len(summaries),
        "documents": summaries,
        "latest_document": summaries[0],
        "simulated": bool(summaries[0].get("is_demo", False)),
    }


def tool_document_summarization(storage: CareAgentStorage, session_id: str, doc_id: Optional[str] = None) -> Dict[str, Any]:
    ret = tool_document_retrieval(storage, session_id, doc_id=doc_id)
    if not ret.get("ok"):
        return {**ret, "tool": "document_summarization"}
    doc = ret["latest_document"]
    summary = doc.get("summary") or {}
    return {
        "ok": True,
        "tool": "document_summarization",
        "doc_id": doc["doc_id"],
        "filename": doc["filename"],
        "document_type": doc["document_type"],
        "facts_verified": summary.get("facts_verified") or [],
        "simple_explanation": summary.get("simple_explanation") or "Document processed; inspect extracted fields for verified values.",
        "questions_for_doctor": summary.get("questions_for_doctor") or [],
        "uncertainties": doc.get("uncertainties") or [],
        "safety_notice": summary.get("safety_notice") or "Informational summary only; not a clinical diagnosis.",
        "simulated": bool(doc.get("is_demo", False)),
    }


def tool_care_task_planner(
    goal: str,
    category: str,
    context: Optional[Dict[str, Any]] = None,
    preferred_reminder_date: Optional[str] = None,
    preferred_reminder_time: Optional[str] = None,
    detected_goals: Optional[List[str]] = None,
) -> Dict[str, Any]:
    ctx = context or {}
    clean_goal = (goal or "").strip()
    now_dt = datetime.now()
    default_date = preferred_reminder_date or (now_dt + timedelta(days=1)).strftime("%Y-%m-%d")
    has_doc = bool(ctx.get("has_uploaded_document"))
    source = ctx.get("source") or "care_coordinator"

    text_l = clean_goal.lower()
    mentions_report = any(k in text_l for k in ("report", "document", "prescription", "lab", "pdf", "रिपोर्ट", "पर्चा"))
    mentions_questions = any(k in text_l for k in ("question", "checklist", "prepare", "appointment", "doctor", "सवाल", "डॉक्टर"))
    mentions_remind = any(k in text_l for k in ("remind", "evening", "morning", "tomorrow", "schedule", "याद", "रिमाइंडर"))

    # Multi-goal orchestration when user combines goals (e.g., review report + prepare questions + remind tomorrow)
    if (detected_goals and len(detected_goals) >= 2) or (mentions_report and (mentions_questions or mentions_remind)):
        tasks = [
            {
                "step_key": "step_doc_review",
                "title": "Retrieve & review verified document summary" if has_doc else "Check session for uploaded medical document",
                "description": "Retrieve extracted facts, page references, and flagged uncertainties from your uploaded document.",
                "tool_name": "document_retrieval",
                "tool_args": {"doc_id": ctx.get("latest_doc_id")},
                "requires_approval": True,
                "source": source,
                "priority": "high",
                "depends_on_keys": [],
            },
            {
                "step_key": "step_checklist",
                "title": "Generate personalized doctor-visit question checklist",
                "description": "Prepare plain-language clinician questions grounded in your verified document & symptom goals.",
                "tool_name": "checklist_generation",
                "tool_args": {
                    "template": "document_appointment_questions" if has_doc else "symptom_summary",
                    "goal": clean_goal,
                    "doc_id": ctx.get("latest_doc_id"),
                    "existing_conditions": ctx.get("conditions", []),
                },
                "requires_approval": True,
                "source": source,
                "priority": "high",
                "depends_on_keys": ["step_doc_review"],
            },
            {
                "step_key": "step_knowledge",
                "title": "Retrieve WHO / MedlinePlus doctor visit preparation guide",
                "description": "Fetch verified non-diagnostic clinic preparation & medication safety steps.",
                "tool_name": "health_knowledge_retrieval",
                "tool_args": {"query": f"doctor appointment prepare {clean_goal}", "category": "appointment_prep"},
                "requires_approval": True,
                "source": source,
                "priority": "medium",
                "depends_on_keys": [],
            },
            {
                "step_key": "step_reminder",
                "title": "Prepare evening follow-up & appointment review reminder",
                "description": "Validate date/time and save an in-app pending reminder (+ downloadable calendar .ics).",
                "tool_name": "reminder_preparation",
                "tool_args": {
                    "title": "Review Doctor Questions & Uploaded Report",
                    "remind_date": default_date,
                    "remind_time": preferred_reminder_time or "18:30",
                    "notes": "Bring checklist questions, uploaded reports, and current medicine list.",
                },
                "requires_approval": True,
                "source": source,
                "priority": "medium",
                "due_at": f"{default_date}T{preferred_reminder_time or '18:30'}:00",
                "depends_on_keys": ["step_checklist"],
            },
        ]
        return {"ok": True, "tool": "care_task_planner", "category": category, "tasks": tasks, "simulated": False}

    if category == "appointment_prep":
        tasks = [
            {
                "step_key": "step_appt_summary",
                "title": "Summarize top symptoms & concerns for your clinician",
                "description": "Record primary concerns cleanly without self-diagnosing so your doctor can prioritize them immediately.",
                "tool_name": "task_management",
                "tool_args": {
                    "template": "symptom_summary",
                    "goal": clean_goal,
                    "sections": ["Main concern(s)", "Start date & pattern", "What makes it better or worse", "Questions for doctor"],
                },
                "requires_approval": True,
                "source": source,
                "priority": "high",
                "depends_on_keys": [],
            },
            {
                "step_key": "step_med_checklist",
                "title": "Organize duration timeline & current medication checklist",
                "description": "Build a structured list for current medicines, supplements, allergies, and home readings to take along.",
                "tool_name": "task_management",
                "tool_args": {
                    "template": "medication_visit_checklist",
                    "existing_conditions": ctx.get("conditions", []),
                    "sections": ["Current medicines & timings", "Allergies / herbals", "Recent BP / temperature / sugar notes"],
                },
                "requires_approval": True,
                "source": source,
                "priority": "medium",
                "depends_on_keys": ["step_appt_summary"],
            },
            {
                "step_key": "step_kb",
                "title": "Retrieve verified doctor visit preparation guide (MedlinePlus & NHS)",
                "description": "Fetch non-diagnostic public-health visit preparation questions and checklist guidance.",
                "tool_name": "health_knowledge_retrieval",
                "tool_args": {"query": f"doctor appointment prepare questions {clean_goal}", "category": "appointment_prep"},
                "requires_approval": True,
                "source": source,
                "priority": "medium",
                "depends_on_keys": [],
            },
            {
                "step_key": "step_wellness",
                "title": "Set pre-visit calming breathing exercise from Wellness Studio",
                "description": "Recommend a gentle 5-minute breathing exercise (Box Breathing / Bhramari) to ease clinic anxiety.",
                "tool_name": "wellness_recommendation",
                "tool_args": {"goal": clean_goal, "category": "appointment_prep", "conditions": ctx.get("conditions", [])},
                "requires_approval": True,
                "source": source,
                "priority": "low",
                "depends_on_keys": [],
            },
            {
                "step_key": "step_rem",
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
                "source": source,
                "priority": "medium",
                "due_at": f"{default_date}T{preferred_reminder_time or '08:30'}:00",
                "depends_on_keys": ["step_med_checklist"],
            },
        ]
    elif category == "sleep":
        tasks = [
            {
                "step_key": "step_sleep_kb",
                "title": "Retrieve evidence-informed sleep hygiene guide (NHS & WHO)",
                "description": "Pull practical evening wind-down, light-dimming, and wake-schedule education.",
                "tool_name": "health_knowledge_retrieval",
                "tool_args": {"query": f"sleep hygiene bedtime routine {clean_goal}", "category": "sleep"},
                "requires_approval": True,
                "source": source,
                "priority": "medium",
                "depends_on_keys": [],
            },
            {
                "step_key": "step_sleep_well",
                "title": "Suggest gentle sleep wellness practices from Wellness Studio",
                "description": "Match safe Pranayama (4-7-8 / Bhramari) or Sahaj Dhyan relaxation activities to your evening goal.",
                "tool_name": "wellness_recommendation",
                "tool_args": {"goal": clean_goal, "category": "sleep", "conditions": ctx.get("conditions", [])},
                "requires_approval": True,
                "source": source,
                "priority": "medium",
                "depends_on_keys": [],
            },
            {
                "step_key": "step_sleep_list",
                "title": "Create a 3-anchor evening wind-down checklist",
                "description": "Organize caffeine cutoff, screen-off cue, and consistent lights-out check-in.",
                "tool_name": "task_management",
                "tool_args": {
                    "template": "sleep_wind_down_checklist",
                    "goal": clean_goal,
                    "sections": ["Afternoon caffeine cutoff", "60-min dim lights & calm breath", "7-day wake time log"],
                },
                "requires_approval": True,
                "source": source,
                "priority": "medium",
                "depends_on_keys": ["step_sleep_kb"],
            },
            {
                "step_key": "step_sleep_rem",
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
                "source": source,
                "priority": "medium",
                "due_at": f"{default_date}T{preferred_reminder_time or '21:30'}:00",
                "depends_on_keys": ["step_sleep_list"],
            },
        ]
    elif category == "symptom_steps":
        tasks = [
            {
                "step_key": "step_sym_kb",
                "title": "Retrieve safe symptom monitoring & hydration guidance (WHO & MoHFW)",
                "description": "Fetch verified general self-monitoring, rest, hydration, and PHC clinic-visit triggers.",
                "tool_name": "health_knowledge_retrieval",
                "tool_args": {"query": f"unwell monitor fever hydration {clean_goal}", "category": "symptom_steps"},
                "requires_approval": True,
                "source": source,
                "priority": "high",
                "depends_on_keys": [],
            },
            {
                "step_key": "step_sym_log",
                "title": "Build structured symptom & hydration log for clinician review",
                "description": "Create an organized tracker covering onset, temperature/readings, fluids, and warning signs.",
                "tool_name": "task_management",
                "tool_args": {
                    "template": "symptom_observation_log",
                    "goal": clean_goal,
                    "sections": ["Symptom timeline & temperature check", "Fluids / ORS log", "48-hour PHC escalation threshold"],
                },
                "requires_approval": True,
                "source": source,
                "priority": "high",
                "depends_on_keys": ["step_sym_kb"],
            },
            {
                "step_key": "step_sym_well",
                "title": "Suggest low-exertion gentle recovery rest practice",
                "description": "Select zero-strain resting awareness practices compatible with recovery.",
                "tool_name": "wellness_recommendation",
                "tool_args": {"goal": clean_goal, "category": "symptom_steps", "conditions": ctx.get("conditions", [])},
                "requires_approval": True,
                "source": source,
                "priority": "low",
                "depends_on_keys": [],
            },
            {
                "step_key": "step_sym_rem",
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
                "source": source,
                "priority": "high",
                "due_at": f"{default_date}T{preferred_reminder_time or '10:00'}:00",
                "depends_on_keys": ["step_sym_log"],
            },
        ]
    elif category == "wellness_routine":
        tasks = [
            {
                "step_key": "step_well_kb",
                "title": "Retrieve calm lifestyle & cardiovascular self-care guidance (WHO / NHS)",
                "description": "Gather public-health educational guidance on gentle activity, breathing, and balanced nutrition.",
                "tool_name": "health_knowledge_retrieval",
                "tool_args": {"query": f"wellness stress breathing lifestyle {clean_goal}", "category": "wellness_routine"},
                "requires_approval": True,
                "source": source,
                "priority": "medium",
                "depends_on_keys": [],
            },
            {
                "step_key": "step_well_rec",
                "title": "Match breathing & posture practices from Wellness Studio",
                "description": "Suggest curated Pranayama, Dhyan, or beginner Yoga activities aligned with your goal.",
                "tool_name": "wellness_recommendation",
                "tool_args": {"goal": clean_goal, "category": "wellness_routine", "conditions": ctx.get("conditions", [])},
                "requires_approval": True,
                "source": source,
                "priority": "medium",
                "depends_on_keys": [],
            },
            {
                "step_key": "step_well_list",
                "title": "Create morning & afternoon daily wellness structure",
                "description": "Turn goals into manageable short daily anchors.",
                "tool_name": "task_management",
                "tool_args": {
                    "template": "daily_wellness_routine",
                    "goal": clean_goal,
                    "sections": ["Morning hydration & 5-min stretch", "Midday posture/breath pause", "Evening device wind-down"],
                },
                "requires_approval": True,
                "source": source,
                "priority": "medium",
                "depends_on_keys": ["step_well_rec"],
            },
            {
                "step_key": "step_well_rem",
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
                "source": source,
                "priority": "low",
                "due_at": f"{default_date}T{preferred_reminder_time or '07:00'}:00",
                "depends_on_keys": ["step_well_list"],
            },
        ]
    else:
        tasks = [
            {
                "step_key": "step_org_kb",
                "title": "Retrieve health organization & medication-list checklist guide (WHO)",
                "description": "Pull WHO Medication Without Harm list-building recommendations and daily routine structure.",
                "tool_name": "health_knowledge_retrieval",
                "tool_args": {"query": f"organize health tasks medication checklist {clean_goal}", "category": "task_organization"},
                "requires_approval": True,
                "source": source,
                "priority": "medium",
                "depends_on_keys": [],
            },
            {
                "step_key": "step_org_list",
                "title": "Structure morning, midday & clinic-prep checklist",
                "description": "Organize scattered health reminders, hydration, and appointment items into clear slots.",
                "tool_name": "task_management",
                "tool_args": {
                    "template": "daily_care_organizer",
                    "goal": clean_goal,
                    "sections": ["Morning care check", "Prescribed medicine list check", "Upcoming follow-ups & documents"],
                },
                "requires_approval": True,
                "source": source,
                "priority": "medium",
                "depends_on_keys": ["step_org_kb"],
            },
            {
                "step_key": "step_org_well",
                "title": "Add balanced stress-relief break from Wellness Studio",
                "description": "Include one gentle breathing reset so daily routines remain calming rather than overwhelming.",
                "tool_name": "wellness_recommendation",
                "tool_args": {"goal": clean_goal, "category": "task_organization", "conditions": ctx.get("conditions", [])},
                "requires_approval": True,
                "source": source,
                "priority": "low",
                "depends_on_keys": [],
            },
            {
                "step_key": "step_org_rem",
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
                "source": source,
                "priority": "medium",
                "due_at": f"{default_date}T{preferred_reminder_time or '09:00'}:00",
                "depends_on_keys": ["step_org_list"],
            },
        ]

    return {
        "ok": True,
        "tool": "care_task_planner",
        "category": category,
        "tasks": tasks,
        "simulated": False,
    }


def tool_task_management(tool_args: Dict[str, Any], storage: Optional[CareAgentStorage] = None, session_id: Optional[str] = None) -> Dict[str, Any]:
    template = tool_args.get("template", "daily_care_organizer")
    sections = tool_args.get("sections") or ["Primary goal step", "Tracking cue", "Clinician review question"]
    goal = tool_args.get("goal", "")
    existing_conditions = tool_args.get("existing_conditions") or []

    if template == "document_appointment_questions" and storage and session_id:
        doc_ret = tool_document_retrieval(storage, session_id, doc_id=tool_args.get("doc_id"))
        doc = doc_ret.get("latest_document") if doc_ret.get("ok") else None
        qs = (doc.get("summary") or {}).get("questions_for_doctor") if doc else []
        uncert = doc.get("uncertainties") if doc else []
        checklist_items = [
            {"label": q, "prompt": f"Grounded in uploaded document: {doc['filename']}" if doc else "Verify with doctor.", "done": False}
            for q in (qs or ["Review test values or prescription timings directly with clinician.", "Ask which warning signs need earlier return."])
        ]
        if uncert:
            checklist_items.append({
                "label": f"Verify unclear fields on printed sheet ({len(uncert)} flagged)",
                "prompt": str(uncert[0])[:180],
                "done": False,
            })
        return {
            "ok": True,
            "tool": tool_args.get("_tool_alias", "checklist_generation"),
            "template": template,
            "structured_checklist": checklist_items,
            "item_count": len(checklist_items),
            "note": f"Doctor-visit question checklist generated{' from ' + doc['filename'] if doc else ''}.",
            "simulated": bool(doc.get("is_demo", False)) if doc else False,
        }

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
        "tool": tool_args.get("_tool_alias", "task_management"),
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
    clean_title = (title or "").strip()
    if len(clean_title) < 2:
        return {"ok": False, "tool": "reminder_preparation", "error": "Reminder title is required (at least 2 characters)."}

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
            "error": f"Reminder date/time ({raw_dt_str}) is in the past. Please choose today or an upcoming date/time.",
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
            "Saved as an in-app pending reminder in Sanjeevani AI Care. "
            "No external SMS, WhatsApp, email, or OS push notification was sent; "
            "download the .ics calendar file from this task if you want device alerts."
        ),
        "simulated": False,
    }


def tool_wellness_recommendation(
    goal: str,
    category: str,
    conditions: Optional[List[str]] = None,
) -> Dict[str, Any]:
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


def tool_summary_generation(storage: CareAgentStorage, session_id: str, title: str = "Care Coordination Summary") -> Dict[str, Any]:
    plan = storage.get_latest_plan_for_session(session_id)
    docs = storage.list_documents_for_session(session_id)
    reminders = storage.list_reminders(session_id)
    completed = [t["title"] for t in (plan.get("tasks") if plan else []) if t["status"] == "completed"]
    pending = [t["title"] for t in (plan.get("tasks") if plan else []) if t["status"] in ("pending", "approved")]
    return {
        "ok": True,
        "tool": "summary_generation",
        "title": title,
        "goal": plan.get("goal") if plan else "Active session summary",
        "documents_reviewed": [d["filename"] for d in docs[:5]],
        "completed_steps": completed,
        "remaining_steps": pending,
        "pending_reminders_count": len(reminders),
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
        elif tool_name in ("task_management", "checklist_generation", "task_creation"):
            args = dict(tool_args or {})
            args["_tool_alias"] = tool_name
            res = tool_task_management(args, storage=storage, session_id=session_id)
        elif tool_name == "task_update":
            target_id = str(tool_args.get("task_id") or "")
            if not target_id:
                res = {"ok": False, "tool": "task_update", "error": "Target task_id missing for task_update tool."}
            else:
                updated = storage.update_task(target_id, status=tool_args.get("status"), title=tool_args.get("title"))
                res = (
                    {"ok": True, "tool": "task_update", "updated_task": updated}
                    if updated
                    else {"ok": False, "tool": "task_update", "error": f"Task '{target_id}' not found."}
                )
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
        elif tool_name in ("wellness_recommendation", "wellness_activity_lookup"):
            res = tool_wellness_recommendation(
                goal=str(tool_args.get("goal", "")),
                category=str(tool_args.get("category", "wellness_routine")),
                conditions=tool_args.get("conditions"),
            )
            res["tool"] = tool_name
        elif tool_name == "document_retrieval":
            res = tool_document_retrieval(storage=storage, session_id=session_id, doc_id=tool_args.get("doc_id"))
        elif tool_name == "document_summarization":
            res = tool_document_summarization(storage=storage, session_id=session_id, doc_id=tool_args.get("doc_id"))
        elif tool_name == "summary_generation":
            res = tool_summary_generation(storage=storage, session_id=session_id, title=str(tool_args.get("title") or "Care Coordination Summary"))
        else:
            return {"ok": False, "tool": tool_name, "error": f"Unknown tool: {tool_name}"}

        if not isinstance(res, dict) or "ok" not in res:
            return {"ok": False, "tool": tool_name, "error": "Tool validation failed: malformed tool response."}
        return res
    except Exception as exc:
        return {"ok": False, "tool": tool_name, "error": f"Tool execution error: {type(exc).__name__}: {exc}"}
