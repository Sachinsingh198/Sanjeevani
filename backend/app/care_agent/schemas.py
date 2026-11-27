from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field

TaskStatus = Literal[
    "pending",
    "proposed",
    "awaiting_approval",
    "approved",
    "in_progress",
    "completed",
    "failed",
    "cancelled",
    "needs_user_input",
]

WorkflowStage = Literal[
    "understanding_goal",
    "gathering_context",
    "creating_plan",
    "waiting_for_approval",
    "executing_approved_tasks",
    "completed",
    "requires_attention",
    "emergency_alert",
]

ToolName = Literal[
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
]


class CareAgentPlanRequest(BaseModel):
    goal: str = Field(..., min_length=2, max_length=2000)
    session_id: Optional[str] = Field(default=None, max_length=128)
    language: str = Field(default="en", max_length=32)
    context: Optional[Dict[str, Any]] = Field(default_factory=dict)
    preferred_reminder_date: Optional[str] = Field(default=None, max_length=32)
    preferred_reminder_time: Optional[str] = Field(default=None, max_length=16)
    source: str = Field(default="care_coordinator", max_length=64)
    document_ids: List[str] = Field(default_factory=list)


class CareAgentTaskSchema(BaseModel):
    task_id: str
    plan_id: str
    session_id: str
    step_order: int
    title: str
    description: str
    tool_name: str
    tool_args: Dict[str, Any] = Field(default_factory=dict)
    requires_approval: bool = True
    status: TaskStatus = "pending"
    source: str = "care_coordinator"
    priority: str = "medium"
    due_at: Optional[str] = None
    dependencies: List[str] = Field(default_factory=list)
    approval_status: str = "pending"
    tool_execution_status: str = "not_started"
    result: Optional[Dict[str, Any]] = None
    error: Optional[str] = None
    completed_at: Optional[str] = None
    updated_at: str


class ExecutePlanRequest(BaseModel):
    session_id: str = Field(..., min_length=1, max_length=128)
    approved_task_ids: List[str] = Field(default_factory=list)
    task_overrides: Dict[str, Dict[str, Any]] = Field(default_factory=dict)
    simulate_failure_task_id: Optional[str] = Field(default=None, max_length=128)


class TaskActionRequest(BaseModel):
    session_id: str = Field(..., min_length=1, max_length=128)
    action: Literal["approve", "execute", "cancel", "retry", "complete_manual", "needs_input"]
    tool_args_override: Optional[Dict[str, Any]] = None
    simulate_failure: bool = False


class TaskUpdateRequest(BaseModel):
    session_id: str = Field(..., min_length=1, max_length=128)
    status: Optional[TaskStatus] = None
    title: Optional[str] = Field(default=None, max_length=300)
    priority: Optional[Literal["low", "medium", "high"]] = None
    due_at: Optional[str] = Field(default=None, max_length=64)
    notes: Optional[str] = Field(default=None, max_length=800)


class ReminderCreateRequest(BaseModel):
    session_id: str = Field(..., min_length=1, max_length=128)
    title: str = Field(..., min_length=2, max_length=200)
    remind_date: str = Field(..., min_length=8, max_length=20)
    remind_time: str = Field(..., min_length=4, max_length=10)
    notes: Optional[str] = Field(default="", max_length=500)
    related_plan_id: Optional[str] = None
    related_task_id: Optional[str] = None


# ── OpenRouter Independent Configuration Schemas ───────────────────────────────


class OpenRouterConfigUpdateRequest(BaseModel):
    api_key: Optional[str] = Field(default=None, max_length=300)
    selected_model: Optional[str] = Field(default=None, max_length=150)


class OpenRouterTestRequest(BaseModel):
    api_key: Optional[str] = Field(default=None, max_length=300)
    selected_model: Optional[str] = Field(default=None, max_length=150)


# ── Medical Document Intelligence Schemas ──────────────────────────────────────


class DocumentUpdateRequest(BaseModel):
    session_id: str = Field(..., min_length=1, max_length=128)
    extracted_fields: Optional[List[Dict[str, Any]]] = None
    uncertainties_resolved: Optional[List[str]] = None
    user_confirmed: Optional[bool] = None
    summary_approved: Optional[bool] = None
    notes: Optional[str] = Field(default=None, max_length=800)


class DocumentCreateTasksRequest(BaseModel):
    session_id: str = Field(..., min_length=1, max_length=128)
    selected_task_indices: List[int] = Field(default_factory=list)
    reminder_date: Optional[str] = None
    reminder_time: Optional[str] = None


class DocumentDemoRequest(BaseModel):
    session_id: str = Field(..., min_length=1, max_length=128)
    scenario: Literal["lab_report", "prescription"] = "lab_report"


# ── Voice-to-Action & Care Coordinator Schemas ─────────────────────────────────


class VoicePlanRequest(BaseModel):
    session_id: str = Field(..., min_length=1, max_length=128)
    transcript: str = Field(..., min_length=2, max_length=2000)
    language: str = Field(default="en", max_length=32)
    document_ids: List[str] = Field(default_factory=list)
    preferred_reminder_date: Optional[str] = None
    preferred_reminder_time: Optional[str] = None
    demo_mode: bool = False


class CoordinatorEvaluateRequest(BaseModel):
    session_id: str = Field(..., min_length=1, max_length=128)


class CoordinatorAdaptRequest(BaseModel):
    session_id: str = Field(..., min_length=1, max_length=128)
    feedback: str = Field(..., min_length=3, max_length=800)
    use_openrouter: bool = True
    demo_mode: bool = False
