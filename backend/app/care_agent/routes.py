"""
FastAPI Routers for Sanjeevani AI Care:
- Primary Command Center Router: /ai-care/*
- Backward-Compatible Legacy Router: /care-agent/*

Mounted additively in app/main.py; completely isolated from /chat, /screen, /voice, /companion.
"""
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile

from app.care_agent.schemas import (
    CareAgentPlanRequest,
    CoordinatorAdaptRequest,
    DocumentCreateTasksRequest,
    DocumentDemoRequest,
    DocumentUpdateRequest,
    ExecutePlanRequest,
    OpenRouterConfigUpdateRequest,
    OpenRouterTestRequest,
    ReminderCreateRequest,
    TaskActionRequest,
    TaskUpdateRequest,
    VoicePlanRequest,
)
from app.care_agent.service import CareAgentService, DEMO_VOICE_COMMANDS, PRESENTATION_SCENARIOS
from app.core.auth import get_optional_current_user
from app.core.limiter import limiter

router = APIRouter(prefix="/care-agent", tags=["Sanjeevani AI Care Agent (Legacy Prefix)"])
ai_care_router = APIRouter(prefix="/ai-care", tags=["Sanjeevani AI Care Command Center"])

_service = CareAgentService()


def get_care_agent_service() -> CareAgentService:
    return _service


# ── Legacy /care-agent/* Compatibility Routes ────────────────────────────────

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
    return svc.create_plan(payload, user_id=user.get("id") if user else None)


@router.post("/plans/{plan_id}/execute")
@limiter.limit("30/minute")
def execute_care_plan(
    request: Request,
    plan_id: str,
    payload: ExecutePlanRequest,
    user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
    svc: CareAgentService = Depends(get_care_agent_service),
):
    try:
        return svc.execute_approved_plan(plan_id, payload, user_id=user.get("id") if user else None)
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
    try:
        return svc.perform_task_action(task_id, payload, user_id=user.get("id") if user else None)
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
    res = svc.create_reminder(payload, user_id=user.get("id") if user else None)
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


# ── New /ai-care/* Multimodal Command Center Endpoints ───────────────────────

@ai_care_router.get("/health")
def ai_care_health(svc: CareAgentService = Depends(get_care_agent_service)):
    return svc.get_health()


@ai_care_router.get("/overview")
def ai_care_overview(
    session_id: str = Query(..., min_length=1, max_length=128),
    svc: CareAgentService = Depends(get_care_agent_service),
):
    return svc.get_command_center_state(session_id)


@ai_care_router.delete("/state")
def ai_care_clear_state(
    session_id: str = Query(..., min_length=1, max_length=128),
    svc: CareAgentService = Depends(get_care_agent_service),
):
    return svc.clear_session_state(session_id)


# OpenRouter Independent Settings & Model Catalog
@ai_care_router.get("/openrouter/config")
def get_openrouter_config(svc: CareAgentService = Depends(get_care_agent_service)):
    return svc.get_openrouter_config()


@ai_care_router.put("/openrouter/config")
@limiter.limit("30/minute")
def update_openrouter_config(
    request: Request,
    payload: OpenRouterConfigUpdateRequest,
    svc: CareAgentService = Depends(get_care_agent_service),
):
    try:
        return svc.update_openrouter_config(payload)
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err))


@ai_care_router.delete("/openrouter/config")
def remove_openrouter_config(svc: CareAgentService = Depends(get_care_agent_service)):
    return svc.remove_openrouter_key()


@ai_care_router.post("/openrouter/test")
@limiter.limit("20/minute")
def test_openrouter_config(
    request: Request,
    payload: OpenRouterTestRequest,
    svc: CareAgentService = Depends(get_care_agent_service),
):
    return svc.test_openrouter_connection(payload)


@ai_care_router.get("/openrouter/models")
def list_openrouter_models(svc: CareAgentService = Depends(get_care_agent_service)):
    return svc.list_openrouter_models()


# Feature 1: Medical Document Intelligence
@ai_care_router.post("/documents/upload")
@limiter.limit("20/minute")
async def upload_medical_documents(
    request: Request,
    session_id: str = Form(..., min_length=1, max_length=128),
    files: List[UploadFile] = File(...),
    user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
    svc: CareAgentService = Depends(get_care_agent_service),
):
    loaded = []
    for f in files[:5]:
        raw = await f.read()
        loaded.append((f.filename or "upload", raw))
    try:
        return svc.upload_documents(session_id, loaded, user_id=user.get("id") if user else None)
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err))


@ai_care_router.post("/documents/demo")
@limiter.limit("30/minute")
def create_demo_medical_document(
    request: Request,
    payload: DocumentDemoRequest,
    user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
    svc: CareAgentService = Depends(get_care_agent_service),
):
    return svc.create_demo_document(
        payload.session_id,
        scenario=payload.scenario,
        user_id=user.get("id") if user else None,
    )


@ai_care_router.get("/documents")
def list_session_documents(
    session_id: str = Query(..., min_length=1, max_length=128),
    svc: CareAgentService = Depends(get_care_agent_service),
):
    return {"documents": svc.storage.list_documents_for_session(session_id)}


@ai_care_router.get("/documents/{doc_id}")
def get_medical_document(
    doc_id: str,
    session_id: str = Query(..., min_length=1, max_length=128),
    svc: CareAgentService = Depends(get_care_agent_service),
):
    doc = svc.storage.get_document(doc_id)
    if not doc or doc["session_id"] != session_id:
        raise HTTPException(status_code=404, detail="Document not found in session")
    return {"document": doc}


@ai_care_router.patch("/documents/{doc_id}")
@limiter.limit("60/minute")
def update_medical_document_review(
    request: Request,
    doc_id: str,
    payload: DocumentUpdateRequest,
    svc: CareAgentService = Depends(get_care_agent_service),
):
    try:
        return svc.update_document_review(doc_id, payload)
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err))


@ai_care_router.post("/documents/{doc_id}/create-tasks")
@limiter.limit("30/minute")
def create_tasks_from_medical_document(
    request: Request,
    doc_id: str,
    payload: DocumentCreateTasksRequest,
    user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
    svc: CareAgentService = Depends(get_care_agent_service),
):
    try:
        return svc.create_tasks_from_document(doc_id, payload, user_id=user.get("id") if user else None)
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err))


# Feature 2: Voice-to-Action Agent
@ai_care_router.get("/voice/demo")
def get_voice_demo_commands():
    return {"commands": DEMO_VOICE_COMMANDS}


@ai_care_router.post("/voice/transcribe")
@limiter.limit("20/minute")
async def transcribe_voice_to_action_audio(
    request: Request,
    session_id: str = Form(..., min_length=1, max_length=128),
    language: str = Form(default="auto"),
    audio: UploadFile = File(...),
    svc: CareAgentService = Depends(get_care_agent_service),
):
    raw = await audio.read()
    try:
        return svc.transcribe_voice_audio(session_id, audio.filename or "recording.wav", raw, language=language)
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err))


@ai_care_router.post("/voice/plan")
@limiter.limit("30/minute")
def create_voice_to_action_plan(
    request: Request,
    payload: VoicePlanRequest,
    user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
    svc: CareAgentService = Depends(get_care_agent_service),
):
    return svc.create_voice_action_plan(payload, user_id=user.get("id") if user else None)


# Feature 3: Autonomous Care Coordinator & Action Execution
@ai_care_router.post("/plan")
@limiter.limit("30/minute")
def ai_care_create_plan(
    request: Request,
    payload: CareAgentPlanRequest,
    user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
    svc: CareAgentService = Depends(get_care_agent_service),
):
    svc.create_plan(payload, user_id=user.get("id") if user else None)
    return svc.get_command_center_state(payload.session_id or "")


@ai_care_router.post("/plans/{plan_id}/execute")
@limiter.limit("30/minute")
def ai_care_execute_plan(
    request: Request,
    plan_id: str,
    payload: ExecutePlanRequest,
    user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
    svc: CareAgentService = Depends(get_care_agent_service),
):
    try:
        svc.execute_approved_plan(plan_id, payload, user_id=user.get("id") if user else None)
        return svc.get_command_center_state(payload.session_id)
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err))


@ai_care_router.post("/tasks/{task_id}/action")
@limiter.limit("60/minute")
def ai_care_task_action(
    request: Request,
    task_id: str,
    payload: TaskActionRequest,
    user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
    svc: CareAgentService = Depends(get_care_agent_service),
):
    try:
        svc.perform_task_action(task_id, payload, user_id=user.get("id") if user else None)
        return svc.get_command_center_state(payload.session_id)
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err))


@ai_care_router.patch("/tasks/{task_id}")
@limiter.limit("60/minute")
def ai_care_patch_task(
    request: Request,
    task_id: str,
    payload: TaskUpdateRequest,
    svc: CareAgentService = Depends(get_care_agent_service),
):
    try:
        svc.update_task(task_id, payload)
        return svc.get_command_center_state(payload.session_id)
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err))


@ai_care_router.post("/reminders")
@limiter.limit("30/minute")
def ai_care_create_reminder(
    request: Request,
    payload: ReminderCreateRequest,
    user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
    svc: CareAgentService = Depends(get_care_agent_service),
):
    res = svc.create_reminder(payload, user_id=user.get("id") if user else None)
    if not res["tool_result"].get("ok"):
        raise HTTPException(status_code=400, detail=res["tool_result"].get("error", "Invalid reminder"))
    return {"tool_result": res["tool_result"], "state": svc.get_command_center_state(payload.session_id)}


@ai_care_router.get("/coordinator/evaluate")
def ai_care_evaluate_coordinator(
    session_id: str = Query(..., min_length=1, max_length=128),
    svc: CareAgentService = Depends(get_care_agent_service),
):
    return svc.evaluate_coordinator(session_id)


@ai_care_router.post("/coordinator/adapt")
@limiter.limit("20/minute")
def ai_care_adapt_coordinator(
    request: Request,
    payload: CoordinatorAdaptRequest,
    user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
    svc: CareAgentService = Depends(get_care_agent_service),
):
    try:
        return svc.adapt_coordinator_plan(payload, user_id=user.get("id") if user else None)
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err))


@ai_care_router.post("/coordinator/demo")
@limiter.limit("30/minute")
def ai_care_coordinator_demo(
    request: Request,
    session_id: str = Query(..., min_length=1, max_length=128),
    user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
    svc: CareAgentService = Depends(get_care_agent_service),
):
    return svc.load_coordinator_demo(session_id, user_id=user.get("id") if user else None)
