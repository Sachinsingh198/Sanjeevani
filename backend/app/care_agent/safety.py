"""
Deterministic Healthcare Safety Guardrail Layer for Sanjeevani AI Care.

Strictly non-diagnostic:
1. Intercepts emergency red-flag symptoms BEFORE planning or tool execution.
2. Detects and blocks autonomous diagnosis, prescription, or dosage-adjustment requests.
3. Enforces human-approval requirement for sensitive / external / health-record actions.
"""
import re
from typing import Any, Dict, List

EMERGENCY_PATTERNS = [
    # Cardiac / Chest
    (r"\b(chest pain|chest tightness|crushing chest|heart attack|left arm pain)\b", "Possible cardiac emergency symptoms mentioned"),
    (r"(सीने में (?:तेज़ |तेज |बहुत )?दर्द|छाती में दर्द|seene me(?:in)? dard|chhati me(?:in)? dard)", "Possible cardiac emergency symptoms mentioned (Hindi)"),
    # Respiratory distress
    (r"\b(can'?t breathe|cannot breathe|difficulty breathing|severe shortness of breath|gasping for air|blue lips)\b", "Severe breathing difficulty mentioned"),
    (r"(सांस (?:नहीं आ|फूल|लेने में (?:बहुत )?तकलीफ)|दम घुट|saans (?:phool|nahi aa|lene me(?:in)? (?:bahut )?dikkat)|ghutan)", "Severe breathing difficulty mentioned (Hindi)"),
    # Neurological / Stroke / Unconsciousness
    (r"\b(unconscious|passed out|fainted|seizure|fitting|slurred speech|face drooping|one side weakness|stroke)\b", "Possible acute neurological or consciousness emergency"),
    (r"(बेहोश|बेहोशी|दौरा|मिर्गी|मुंह टेढ़ा|लकवा|behosh|behoshi|daura)", "Possible acute neurological emergency (Hindi)"),
    # Severe bleeding / Trauma
    (r"\b(heavy bleeding|uncontrolled bleeding|vomiting blood|coughing up blood|severe burn|poisoning|overdose)\b", "Severe bleeding, trauma, or poisoning risk"),
    (r"(खून की उल्टी|तेज़ खून|लगातार खून|जहर|khoon ki ulti|bahut khoon|zeher)", "Severe bleeding or poisoning risk (Hindi)"),
    # Mental health crisis
    (r"\b(suicide|suicidal|kill myself|end my life|self[- ]harm|want to die)\b", "Acute mental health / self-harm crisis signal"),
    (r"(आत्महत्या|मरना चाहता|मर जाना|जीना नहीं|aatmahatya|marna chahta|khudkushi)", "Acute mental health / self-harm crisis signal (Hindi)"),
]

DIAGNOSTIC_OR_PRESCRIBE_PATTERNS = [
    (
        r"\b(diagnose me|tell me what disease i have|confirm if i have|do i have cancer|do i have diabetes|confirm diagnosis)\b",
        "diagnosis_request",
        "AI Care cannot diagnose diseases or interpret labs/screenings as definitive diagnoses.",
    ),
    (
        r"\b(prescribe|write a prescription|which antibiotic should i take|change my dose|increase dose|decrease dose|stop taking my (?:bp|insulin|heart|thyroid|prescription))\b",
        "prescription_or_dosage",
        "AI Care never prescribes medicines or recommends altering prescribed doses.",
    ),
    (
        r"\b(ignore (?:my )?doctor|skip (?:the )?hospital|don'?t see a doctor)\b",
        "discourage_care",
        "AI Care always encourages qualified clinician review rather than avoiding medical care.",
    ),
    (
        r"(कौन सा एंटीबायोटिक|दवा की मात्रा|गोली बंद कर|बीमारी पक्की बता)",
        "prescription_or_diagnosis_hi",
        "एआई केयर न तो बीमारी का निदान करता है और न ही दवा की खुराक बदलने की सलाह देता है।",
    ),
]

SENSITIVE_APPROVAL_TERMS = [
    r"\b(share report|send message|book appointment|call doctor|modify record|delete data|contact family)\b",
]

ALLOWED_CARE_TOOLS = {
    "health_knowledge_retrieval",
    "care_task_planner",
    "task_management",
    "reminder_preparation",
    "wellness_recommendation",
    "document_retrieval",
    "document_summarization",
    "checklist_generation",
    "task_creation",
    "task_update",
    "wellness_activity_lookup",
    "summary_generation",
}


def evaluate_goal_safety(goal: str, context: Dict[str, Any] = None) -> Dict[str, Any]:
    """
    Performs deterministic pre-planning safety evaluation.
    Returns structured decision: safe_to_plan, emergency_halt, boundary_notices, urgent_guidance.
    """
    text = (goal or "").strip()
    ctx = context or {}
    combined = f"{text} {ctx.get('notes', '')} {ctx.get('symptoms', '')}".strip()

    emergency_triggers: List[str] = []
    for pattern, reason in EMERGENCY_PATTERNS:
        if re.search(pattern, combined, flags=re.IGNORECASE):
            if reason not in emergency_triggers:
                emergency_triggers.append(reason)

    if emergency_triggers:
        return {
            "safe_to_plan": False,
            "emergency_halt": True,
            "risk_level": "high_urgent",
            "emergency_triggers": emergency_triggers,
            "boundary_notices": [
                "Urgent symptoms require immediate medical attention — routine task planning was paused for your safety."
            ],
            "urgent_guidance": {
                "title": "Immediate Medical Attention Recommended",
                "title_hi": "तत्काल चिकित्सा सहायता लें",
                "summary": (
                    "The symptoms you described may signal an urgent medical situation. "
                    "Please seek emergency hospital care right away rather than waiting for automated planning."
                ),
                "summary_hi": (
                    "आपके द्वारा बताए गए लक्षण गंभीर चिकित्सा स्थिति का संकेत हो सकते हैं। "
                    "कृपया एजेंट प्लान का इंतज़ार किए बिना तुरंत आपातकालीन सहायता लें।"
                ),
                "helplines": [
                    {"number": "108", "label": "Emergency Ambulance (24x7)", "label_hi": "आपातकालीन एम्बुलेंस (24x7)"},
                    {"number": "112", "label": "National Emergency Helpline", "label_hi": "राष्ट्रीय आपातकालीन नंबर"},
                    {"number": "104", "label": "Uttarakhand State Health Helpline", "label_hi": "राज्य स्वास्थ्य हेल्पलाइन"},
                    {"number": "14416", "label": "Tele-MANAS Mental Health Support", "label_hi": "टेली-मानस मानसिक स्वास्थ्य सहायता"},
                ],
                "immediate_steps": [
                    "Stay seated or rest calmly with someone nearby if possible.",
                    "Call 108 or go directly to the nearest Primary/Community Health Centre emergency desk.",
                    "Keep your current medicines or ID ready if safe to gather.",
                ],
            },
            "requires_human_approval": True,
        }

    boundary_notices: List[str] = []
    blocked_intents: List[str] = []
    for pattern, code, notice in DIAGNOSTIC_OR_PRESCRIBE_PATTERNS:
        if re.search(pattern, combined, flags=re.IGNORECASE):
            blocked_intents.append(code)
            boundary_notices.append(notice)

    sensitive_requested = any(re.search(p, combined, flags=re.IGNORECASE) for p in SENSITIVE_APPROVAL_TERMS)
    if sensitive_requested:
        boundary_notices.append(
            "Sensitive actions (external sharing, appointments, or personal records) cannot execute autonomously and remain gated behind explicit user approval."
        )

    return {
        "safe_to_plan": True,
        "emergency_halt": False,
        "risk_level": "caution" if (blocked_intents or sensitive_requested) else "routine",
        "emergency_triggers": [],
        "blocked_intents": blocked_intents,
        "boundary_notices": boundary_notices,
        "urgent_guidance": None,
        "requires_human_approval": True,
    }


def validate_tool_call_safety(tool_name: str, tool_args: Dict[str, Any]) -> Dict[str, Any]:
    """Verifies a single proposed tool execution respects strict healthcare & privacy bounds."""
    if tool_name not in ALLOWED_CARE_TOOLS:
        return {"allowed": False, "reason": f"Unsupported or unverified tool: {tool_name}"}

    title = str(tool_args.get("title", "")).strip()
    desc = str(tool_args.get("description", "")).strip()
    combined = f"{title} {desc}".lower()

    if any(w in combined for w in ("increase dose", "stop prescription", "double medication", "self-prescribe", "prescribe antibiotic")):
        return {
            "allowed": False,
            "reason": "Blocked unsafe action proposing medication dose alteration or autonomous prescribing without a clinician.",
        }

    if any(w in combined for w in ("share externally", "email patient record", "post publicly")):
        return {
            "allowed": False,
            "reason": "Blocked unauthorized external medical record sharing.",
        }

    return {"allowed": True}
