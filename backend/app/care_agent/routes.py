"""
FastAPI Router for Sanjeevani AI Care Agent (/care-agent/*).

Mounted additively in app/main.py; completely isolated from /chat, /screen, /voice, /companion.
"""
from typing import Any, Dict, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request

from app.care_agent.schemas import (
    CareAgentPlanRequest,
    ExecutePlanRequest,
    ReminderCreateRequest,
    TaskActionRequest,
    TaskUpdateRequest,
)
from app.care_agent.service import CareAgentService, PRESENTATION_SCENARIOS
from app.core.auth import get_optional_current_user
from app.core.limiter import limiter

router = APIRouter(prefix="/care-agent", tags=["Sanjeevani AI Care Agent"])
_service = CareAgentService()


def get_care_agent_service() -> CareAgentService:
    return _service


@router.get("/health")
def care_agent_health(svc: CareAgentService = Depends(get_care_agent_service)):
    return svc.get_health()


@router.get("/demo-scenarios")
def get_demo_scenarios():
    return {"scenarios": PRESENTATION_SCENARIOS}


@router.post("/plan")
@limiter.limit("30/minute")
def create_care_plan(
    request: Request,
    payload: CareAgentPlanRequest,
    user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
    svc: CareAgentService = Depends(get_care_agent_service),
):
    user_id = user.get("id") if user else None
    return svc.create_plan(payload, user_id=user_id)


@router.post("/plans/{plan_id}/execute")
@limiter.limit("30/minute")
def execute_care_plan(
    request: Request,
    plan_id: str,
    payload: ExecutePlanRequest,
    user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
    svc: CareAgentService = Depends(get_care_agent_service),
):
    user_id = user.get("id") if user else None
    try:
        return svc.execute_approved_plan(plan_id, payload, user_id=user_id)
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err))


@router.post("/tasks/{task_id}/action")
@limiter.limit("60/minute")
def perform_task_action(
    request: Request,
    task_id: str,
    payload: TaskActionRequest,
    user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
    svc: CareAgentService = Depends(get_care_agent_service),
):
    user_id = user.get("id") if user else None
    try:
        return svc.perform_task_action(task_id, payload, user_id=user_id)
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err))


@router.patch("/tasks/{task_id}")
@limiter.limit("60/minute")
def patch_task(
    request: Request,
    task_id: str,
    payload: TaskUpdateRequest,
    svc: CareAgentService = Depends(get_care_agent_service),
):
    try:
        return svc.update_task(task_id, payload)
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err))


@router.post("/reminders")
@limiter.limit("30/minute")
def create_agent_reminder(
    request: Request,
    payload: ReminderCreateRequest,
    user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
    svc: CareAgentService = Depends(get_care_agent_service),
):
    user_id = user.get("id") if user else None
    res = svc.create_reminder(payload, user_id=user_id)
    if not res["tool_result"].get("ok"):
        raise HTTPException(status_code=400, detail=res["tool_result"].get("error", "Invalid reminder"))
    return res


@router.get("/state")
def get_care_agent_state(
    session_id: str = Query(..., min_length=1, max_length=128),
    svc: CareAgentService = Depends(get_care_agent_service),
):
    return svc.get_session_state(session_id)


@router.delete("/state")
def clear_care_agent_state(
    session_id: str = Query(..., min_length=1, max_length=128),
    svc: CareAgentService = Depends(get_care_agent_service),
):
    return svc.clear_session_state(session_id)
