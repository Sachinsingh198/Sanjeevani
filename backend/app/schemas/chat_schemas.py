from pydantic import BaseModel, Field
from typing import Any, Dict, List, Optional

class PatientContext(BaseModel):
    member_id: Optional[str] = Field(None, min_length=1, max_length=100)
    member_name: Optional[str] = Field(None, max_length=255)
    age: Optional[int] = Field(None, ge=0, le=125)
    gender: Optional[str] = Field(None, max_length=20)
    pregnancy: Optional[bool] = None
    known_conditions: List[str] = Field(default_factory=list)
    allergies: List[str] = Field(default_factory=list)
    comorbidities: Optional[str] = Field(None, max_length=500)
    blood_group: Optional[str] = Field(None, max_length=16)
    village: Optional[str] = Field(None, max_length=120)

class ChatRequest(BaseModel):
    message_id: Optional[str] = Field(None, min_length=8, max_length=128)
    voice_mode: bool = False
    conversation_id: str = Field(..., min_length=1, max_length=128)
    message: str = Field(..., min_length=1, max_length=2000)
    language_hint: str = Field("auto", max_length=30)
    patient_context: PatientContext = Field(default_factory=PatientContext)
    include_audio: bool = False
    voice_gender: str = Field("female", max_length=20)

class RemedyItem(BaseModel):
    remedy_name: str
    remedy_text: str
    ayurvedic_note: Optional[str] = None
    source: str
    review_date: Optional[str] = None
    safety_check: str

class ConsultationSummary(BaseModel):
    condition: Optional[str] = None
    possible_cause: Optional[str] = None
    remedy_name: Optional[str] = None
    preparation_steps: List[str] = Field(default_factory=list)
    dosage: List[str] = Field(default_factory=list)
    precautions: List[str] = Field(default_factory=list)
    pathya: List[str] = Field(default_factory=list)      # Favorable diet & lifestyle
    apathya: List[str] = Field(default_factory=list)    # Contraindicated / To avoid
    ayurvedic_note: Optional[str] = None

class MedicalVisionResponse(BaseModel):
    conversation_id: str
    scan_type: str  # 'auto' | 'prescription_medicine' | 'symptom_skin' | 'body_part_injury'
    detected_category: str = "medicine_strip"  # 'medicine_strip' | 'prescription' | 'skin_condition' | 'body_part_injury' | 'eye_oral_exam' | 'unclear'
    classification_label: Optional[str] = None
    confidence_level: str = "moderate"  # 'high' | 'moderate' | 'low'
    confidence_score: Optional[float] = None
    body_part_or_form: Optional[str] = None
    title: str
    identified_items: List[str] = Field(default_factory=list)
    active_salts: List[str] = Field(default_factory=list)
    visual_observations: List[str] = Field(default_factory=list)
    differential_possibilities: List[str] = Field(default_factory=list)
    key_findings: str
    dosage_instructions: Optional[str] = None
    safety_warnings: List[str] = Field(default_factory=list)
    ayurvedic_interaction_note: Optional[str] = None
    recommended_tier: str = "Green"
    plain_language_summary: str
    follow_up_questions: List[str] = Field(default_factory=list)
    vision_provider: Optional[str] = None
    mcp_tools_used: List[str] = Field(default_factory=list)
    verified_drug_facts: Optional[Dict[str, Any]] = None
    image_url: Optional[str] = None
    annotated_image_url: Optional[str] = None
    phase: str = "CONSULTATION"
    detected_language: Optional[str] = None
    reply_text: Optional[str] = None
    remedies: List[RemedyItem] = Field(default_factory=list)
    consultation_summary: Optional[ConsultationSummary] = None
    context_preserved: bool = False
    quick_replies: List[str] = Field(default_factory=list)

class ChatResponse(BaseModel):
    conversation_mode: str = "GENERAL"
    consultation_status: str = "NOT_STARTED"
    safety_assessment: str = "clear"
    primary_intent: Optional[str] = None
    secondary_intents: List[str] = Field(default_factory=list)
    clinical_turn: bool = False
    conversation_id: str
    reply_text: str
    spoken_reply_text: Optional[str] = None
    tier: str
    flags: List[str]
    remedies: List[RemedyItem] = Field(default_factory=list)
    escalation_triggered: bool
    requires_immediate_doctor: bool
    # Dialogue phase exposed so the frontend PhaseProgress stepper is accurate
    phase: str = "GREETING"
    detected_language: str = "hindi"
    disclaimer: Optional[str] = None
    audio_base64: Optional[str] = None
    audio_format: Optional[str] = None
    consultation_summary: Optional[ConsultationSummary] = None
    blocked_remedies: List[dict] = Field(default_factory=list)
    detected_conditions: List[str] = Field(default_factory=list)
    symptom_profile: Optional[dict] = None
    request_image_upload: bool = False
    suggested_scan_type: Optional[str] = None
    quick_replies: List[str] = Field(default_factory=list)

class TTSRequest(BaseModel):
    text: str
    language: str = "hi"
    gender: str = "female"