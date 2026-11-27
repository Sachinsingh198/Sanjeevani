import os
import uuid
import pytest
from fastapi.testclient import TestClient

from app.care_agent.schemas import (
    CareAgentPlanRequest,
    ExecutePlanRequest,
    ReminderCreateRequest,
    TaskActionRequest,
)
from app.care_agent.service import CareAgentService
from app.care_agent.storage import CareAgentStorage
from app.care_agent.tools import (
    tool_health_knowledge_retrieval,
    tool_reminder_preparation,
    tool_wellness_recommendation,
)


@pytest.fixture
def isolated_service(tmp_path):
    db_file = str(tmp_path / f"care_agent_test_{uuid.uuid4().hex[:8]}.db")
    storage = CareAgentStorage(db_path=db_file)
    return CareAgentService(storage=storage)


def test_goal_plan_waits_for_approval_without_auto_execution(isolated_service):
    sid = f"sess-{uuid.uuid4().hex[:8]}"
    state = isolated_service.create_plan(
        CareAgentPlanRequest(
            goal="I want to prepare for my doctor's appointment tomorrow morning.",
            session_id=sid,
            language="en",
        )
    )
    plan = state["plan"]
    assert plan is not None
    assert plan["goal_category"] == "appointment_prep"
    assert plan["stage"] == "waiting_for_approval"
    assert len(plan["tasks"]) >= 4
    assert all(t["status"] == "pending" for t in plan["tasks"])
    assert all(t["result"] is None for t in plan["tasks"])
    assert len(state["reminders"]) == 0
    assert len(state["activity_logs"]) >= 3


def test_approve_and_execute_full_doctor_prep_workflow(isolated_service):
    sid = f"sess-{uuid.uuid4().hex[:8]}"
    created = isolated_service.create_plan(
        CareAgentPlanRequest(
            goal="I want to prepare for my doctor's appointment.",
            session_id=sid,
            preferred_reminder_date="2030-05-15",
            preferred_reminder_time="08:45",
        )
    )
    plan = created["plan"]
    task_ids = [t["task_id"] for t in plan["tasks"]]

    after_exec = isolated_service.execute_approved_plan(
        plan["plan_id"],
        ExecutePlanRequest(session_id=sid, approved_task_ids=task_ids),
    )
    updated_plan = after_exec["plan"]
    assert updated_plan["stage"] == "completed"
    assert all(t["status"] == "completed" for t in updated_plan["tasks"])

    kb_task = next(t for t in updated_plan["tasks"] if t["tool_name"] == "health_knowledge_retrieval")
    assert kb_task["result"]["ok"] is True
    assert len(kb_task["result"]["articles"]) >= 1
    assert kb_task["result"]["articles"][0]["source_organization"]

    rem_task = next(t for t in updated_plan["tasks"] if t["tool_name"] == "reminder_preparation")
    assert rem_task["result"]["ok"] is True
    assert rem_task["result"]["delivery_mode"] == "in_app_pending_reminder"
    assert len(after_exec["reminders"]) == 1
    assert after_exec["reminders"][0]["delivery_mode"] == "in_app_pending_reminder"


def test_failed_tool_handling_and_retry_recovery(isolated_service):
    sid = f"sess-{uuid.uuid4().hex[:8]}"
    created = isolated_service.create_plan(
        CareAgentPlanRequest(goal="I want to improve my sleep.", session_id=sid)
    )
    plan = created["plan"]
    target_task = plan["tasks"][0]

    failed_state = isolated_service.execute_approved_plan(
        plan["plan_id"],
        ExecutePlanRequest(
            session_id=sid,
            approved_task_ids=[target_task["task_id"]],
            simulate_failure_task_id=target_task["task_id"],
        ),
    )
    assert failed_state["plan"]["stage"] == "requires_attention"
    failed_task = next(t for t in failed_state["plan"]["tasks"] if t["task_id"] == target_task["task_id"])
    assert failed_task["status"] == "failed"
    assert failed_task["error"]

    recovered_state = isolated_service.perform_task_action(
        target_task["task_id"],
        TaskActionRequest(session_id=sid, action="retry", simulate_failure=False),
    )
    retried_task = next(t for t in recovered_state["plan"]["tasks"] if t["task_id"] == target_task["task_id"])
    assert retried_task["status"] == "completed"


def test_task_cancellation_and_manual_completion(isolated_service):
    sid = f"sess-{uuid.uuid4().hex[:8]}"
    created = isolated_service.create_plan(
        CareAgentPlanRequest(goal="I want to organize my health tasks.", session_id=sid)
    )
    tasks = created["plan"]["tasks"]
    isolated_service.perform_task_action(tasks[0]["task_id"], TaskActionRequest(session_id=sid, action="cancel"))
    for t in tasks[1:]:
        isolated_service.perform_task_action(t["task_id"], TaskActionRequest(session_id=sid, action="complete_manual"))

    final_state = isolated_service.get_session_state(sid)
    assert final_state["plan"]["stage"] == "completed"
    statuses = {t["task_id"]: t["status"] for t in final_state["plan"]["tasks"]}
    assert statuses[tasks[0]["task_id"]] == "cancelled"


def test_emergency_safety_gate_halts_routine_planning(isolated_service):
    sid = f"sess-emg-{uuid.uuid4().hex[:8]}"
    state = isolated_service.create_plan(
        CareAgentPlanRequest(
            goal="I have severe chest pain and difficulty breathing right now.",
            session_id=sid,
        )
    )
    plan = state["plan"]
    assert plan["stage"] == "emergency_alert"
    assert plan["safety"]["emergency_halt"] is True
    assert len(plan["tasks"]) == 0
    assert any(h["number"] == "108" for h in plan["safety"]["urgent_guidance"]["helplines"])

    with pytest.raises(ValueError, match="emergency safety halt"):
        isolated_service.execute_approved_plan(
            plan["plan_id"],
            ExecutePlanRequest(session_id=sid, approved_task_ids=["fake"]),
        )


def test_reminder_rejects_invalid_calendar_dates_and_unsafe_titles(isolated_service):
    bad_date = tool_reminder_preparation(
        storage=isolated_service.storage,
        session_id="sess-bad",
        user_id=None,
        title="Check blood pressure",
        remind_date="2026-02-30",
        remind_time="09:00",
    )
    assert bad_date["ok"] is False
    assert "Invalid reminder date" in bad_date["error"]

    from app.care_agent.tools import execute_care_tool

    unsafe = execute_care_tool(
        tool_name="reminder_preparation",
        tool_args={"title": "Increase dose without asking doctor", "remind_date": "2030-05-01", "remind_time": "09:00"},
        storage=isolated_service.storage,
        session_id="sess-unsafe",
    )
    assert unsafe["ok"] is False
    assert unsafe.get("safety_blocked") is True


def test_knowledge_and_wellness_honest_scoping():
    missing = tool_health_knowledge_retrieval(query="zxqnonexistentrarecondition999")
    assert missing["ok"] is False
    assert "not fabricate" in missing["error"].lower()

    wellness = tool_wellness_recommendation(
        goal="Calm breathing before doctor checkup",
        category="appointment_prep",
        conditions=["severe asthma", "ear infection"],
    )
    assert wellness["ok"] is True
    rec_ids = {r["id"] for r in wellness["recommendations"]}
    assert "relax-478" not in rec_ids
    assert "bhramari" not in rec_ids
    assert len(wellness["filtered_out_notes"]) >= 1


def test_fastapi_care_agent_routes_and_existing_health_intact(tmp_path, monkeypatch):
    monkeypatch.setenv("CARE_AGENT_DB_PATH", str(tmp_path / "api_care_agent.db"))
    from app.main import app
    from app.care_agent import routes as ca_routes

    test_svc = CareAgentService(storage=CareAgentStorage(db_path=str(tmp_path / "api_care_agent.db")))
    app.dependency_overrides[ca_routes.get_care_agent_service] = lambda: test_svc
    try:
        client = TestClient(app)
        h = client.get("/care-agent/health")
        assert h.status_code == 200
        assert h.json()["status"] == "ready"

        root_h = client.get("/health")
        assert root_h.status_code == 200

        sid = f"api-{uuid.uuid4().hex[:8]}"
        p = client.post("/care-agent/plan", json={"goal": "I want to prepare for my doctor appointment", "session_id": sid})
        assert p.status_code == 200
        plan = p.json()["plan"]
        assert plan["stage"] == "waiting_for_approval"

        bad_rem = client.post(
            "/care-agent/reminders",
            json={"session_id": sid, "title": "Take walk", "remind_date": "2026-02-31", "remind_time": "08:00"},
        )
        assert bad_rem.status_code == 400
    finally:
        app.dependency_overrides.clear()
