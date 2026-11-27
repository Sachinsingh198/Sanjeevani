from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field

TaskStatus = Literal["pending", "approved", "in_progress", "completed", "failed", "cancelled"]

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
]


class CareAgentPlanRequest(BaseModel):
    goal: str = Field(..., min_length=2, max_length=1200)
    session_id: Optional[str] = Field(default=None, max_length=128)
    language: str = Field(default="en", max_length=32)
    context: Optional[Dict[str, Any]] = Field(default_factory=dict)
    preferred_reminder_date: Optional[str] = Field(default=None, max_length=32)
    preferred_reminder_time: Optional[str] = Field(default=None, max_length=16)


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
    result: Optional[Dict[str, Any]] = None
    error: Optional[str] = None
    updated_at: str


class ExecutePlanRequest(BaseModel):
    session_id: str = Field(..., min_length=1, max_length=128)
    approved_task_ids: List[str] = Field(default_factory=list)
    task_overrides: Dict[str, Dict[str, Any]] = Field(default_factory=dict)
    simulate_failure_task_id: Optional[str] = Field(default=None, max_length=128)


class TaskActionRequest(BaseModel):
    session_id: str = Field(..., min_length=1, max_length=128)
    action: Literal["approve", "execute", "cancel", "retry", "complete_manual"]
    tool_args_override: Optional[Dict[str, Any]] = None
    simulate_failure: bool = False


class TaskUpdateRequest(BaseModel):
    session_id: str = Field(..., min_length=1, max_length=128)
    status: Optional[TaskStatus] = None
    title: Optional[str] = Field(default=None, max_length=300)
    notes: Optional[str] = Field(default=None, max_length=800)


class ReminderCreateRequest(BaseModel):
    session_id: str = Field(..., min_length=1, max_length=128)
    title: str = Field(..., min_length=2, max_length=200)
    remind_date: str = Field(..., min_length=8, max_length=20)
    remind_time: str = Field(..., min_length=4, max_length=10)
    notes: Optional[str] = Field(default="", max_length=500)
    related_plan_id: Optional[str] = None
    related_task_id: Optional[str] = None
