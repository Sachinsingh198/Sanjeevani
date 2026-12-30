from typing import TypedDict, List, Dict, Any, Optional


class SymptomProfile(TypedDict, total=False):
    """Optional structured symptom intake extracted during consultation."""
    chief_complaint: str
    chief_complaint_english: str
    duration: str
    duration_days: Optional[int]
    severity: str
    associated_symptoms: List[str]
    comorbidities_asked: bool
    symptom_characteristics: List[str]
    aggravating_relieving_factors: str
    agni_koshtha_notes: str
    inferred_dosha: str
    clinical_impression: str
    rag_search_query: str
    comorbidities_checked: bool


class _AgentStateRequired(TypedDict):
    """Fields that MUST be present on every state object."""
    conversation_id: str
    raw_user_message: str
    # Clinical Safety outputs (always written by triage_node)
    detected_tier: str
    clinical_flags: List[str]
    retrieved_remedies: List[Dict[str, Any]]
    final_reply_text: str
    spoken_reply_text: str
    escalation_triggered: bool


class AgentState(_AgentStateRequired, total=False):
    """
    Full LangGraph state. Required fields are in _AgentStateRequired.
    Optional fields (total=False) are safely absent on first invocation.
    """
    # Dialect-normalized text (written by triage_node)
    normalized_message: str

    # Language detected from user message
    detected_language: str

    # Context retrieved from Garhwali language documents
    garhwali_context: List[str]

    # Patient comorbidities passed from API
    patient_conditions: List[str]
    patient_age: Optional[int]
    patient_gender: Optional[str]
    patient_pregnancy: Optional[bool]
    disclaimer: Optional[str]

    # Clinical Dialog Management — evolve across turns
    dialogue_phase: str   # "GREETING" | "CONSULTATION" | "CONCLUDED" | "EMERGENCY" | "GUARDRAIL_BLOCKED"
    prev_dialogue_phase: str  # phase snapshot BEFORE this turn's transition (used by graph router)
    turn_count: int
    symptom_profile: SymptomProfile
    structured_symptoms: Optional[Dict[str, Any]]
    yellow_clarification_turn: Optional[int]

    # Multi-turn transcript tracking: stores [{"role": "user"|"assistant", "content": "..."}]
    dialogue_history: List[Dict[str, str]]

    # Blocked remedies rejected by Safety Knowledge Graph
    blocked_remedies: List[Dict[str, str]]

    # Accumulated patient information across turns — passed to LLM as context each turn.
    # The responder_node appends to this as new symptoms/answers are shared.
    consultation_notes: str

    # Voice session mode flag (e.g. Sanjeevani Live active)
    voice_mode: bool

    # Structured prescription / home remedy summary card
    consultation_summary: Optional[Dict[str, Any]]

    # Multimodal clinical vision analysis
    vision_analysis: Optional[Dict[str, Any]]

    # Proactive prompt asking the user for a visual photo during consultation
    request_image_upload: Optional[bool]
    suggested_scan_type: Optional[str]

    # Dynamic quick-reply chips tailored to the chatbot's current question
    quick_replies: List[str]

    # Retrieval guardrail flag to prevent cycle between retriever_node and doctor_consultation_node
    retrieval_attempted: Optional[bool]
    # Mode is per turn. Clinical phase, notes and subject belong to one consultation.
    language_hint: str
    preferred_language: str
    conversation_mode: str
    consultation_status: str
    clinical_subject: str
    pending_question: str
    general_history: List[Dict[str, str]]
    classification: Dict[str, Any]
    safety_assessment: str
    clinical_diagnosis_summary: Optional[str]
    consultation_cache: Dict[str, Any]
    owner_id: Optional[int]
    member_id: Optional[str]
    patient_input: Dict[str, Any]
    routing_source: str
