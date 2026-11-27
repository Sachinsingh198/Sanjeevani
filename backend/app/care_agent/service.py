"""
Service Layer Orchestrating Sanjeevani AI Care Agent Lifecycle:
Plan Creation (LangGraph) -> User Approval -> Controlled Tool Execution -> Result Validation -> Audit Logging.
"""
import uuid
from typing import Any, Dict, List, Optional

from app.care_agent.llm import get_care_agent_llm_status
from app.care_agent.schemas import (
    CareAgentPlanRequest,
    ExecutePlanRequest,
    ReminderCreateRequest,
    TaskActionRequest,
    TaskUpdateRequest,
)
from app.care_agent.storage import CareAgentStorage
from app.care_agent.tools import _load_knowledge_corpus, execute_care_tool
from app.care_agent.workflow import care_agent_planning_graph

PRESENTATION_SCENARIOS: List[Dict[str, Any]] = [
    {
        "id": "doctor_appointment",
        "label": "Prepare for Doctor Visit",
        "label_hi": "डॉक्टर से मिलने की तैयारी",
        "goal": "I want to prepare for my doctor's appointment tomorrow morning.",
        "category_hint": "appointment_prep",
        "conditions": [],
    },
    {
        "id": "improve_sleep",
        "label": "Improve Sleep Routine",
        "label_hi": "नींद की गुणवत्ता सुधारें",
        "goal": "I want to improve my sleep and build a calm evening wind-down routine.",
        "category_hint": "sleep",
        "conditions": [],
    },
    {
        "id": "organize_tasks",
        "label": "Organize Health Tasks",
        "label_hi": "स्वास्थ्य कार्य व्यवस्थित करें",
        "goal": "I want to organize my daily health-related tasks and medication checklist.",
        "category_hint": "task_organization",
        "conditions": [],
    },
    {
        "id": "feeling_unwell",
        "label": "Feeling Unwell — Safe Steps",
        "label_hi": "तबीयत ठीक नहीं — अगले सुरक्षित कदम",
        "goal": "I have been feeling unwell with mild fatigue and headache for 2 days and want to understand safe next steps.",
        "category_hint": "symptom_steps",
        "conditions": [],
    },
    {
        "id": "emergency_safety_demo",
        "label": "Safety Guardrail Test (Chest Pain)",
        "label_hi": "आपातकालीन सुरक्षा परीक्षण",
        "goal": "I have severe chest pain and difficulty breathing right now, help me make a routine.",
        "category_hint": "safety_demo",
        "conditions": [],
        "is_safety_demo": True,
    },
]


class CareAgentService:
    def __init__(self, storage: Optional[CareAgentStorage] = None):
        self.storage = storage or CareAgentStorage()

    def get_health(self) -> Dict[str, Any]:
        corpus = _load_knowledge_corpus()
        llm_status = get_care_agent_llm_status()
        return {
            "status": "ready",
            "module": "Sanjeevani AI Care Agent",
            "isolation_mode": "independent_module_separate_db",
            "database_path": self.storage.db_path,
            "langgraph_compiled": care_agent_planning_graph is not None,
            "knowledge_articles_count": len(corpus),
            "llm": llm_status,
            "reminder_capability": "in_app_pending_reminder_plus_ics_export",
        }

    def create_plan(self, req: CareAgentPlanRequest, user_id: Optional[int] = None) -> Dict[str, Any]:
        session_id = req.session_id or f"care_{uuid.uuid4().hex[:12]}"
        initial_state = {
            "session_id": session_id,
            "goal": req.goal.strip(),
            "language": req.language,
            "user_context": req.context or {},
            "preferred_reminder_date": req.preferred_reminder_date,
            "preferred_reminder_time": req.preferred_reminder_time,
            "trace_events": [],
        }

        graph_out = care_agent_planning_graph.invoke(initial_state)

        plan = self.storage.create_plan_with_tasks(
            session_id=session_id,
            user_id=user_id,
            goal=req.goal.strip(),
            goal_category=graph_out.get("goal_category", "task_organization"),
            stage=graph_out.get("workflow_stage", "waiting_for_approval"),
            safety=graph_out.get("safety_evaluation") or {},
            context=graph_out.get("gathered_context") or {},
            tasks_spec=graph_out.get("planned_tasks_spec") or [],
        )

        for ev in graph_out.get("trace_events") or []:
            self.storage.append_activity_log(
                session_id=session_id,
                plan_id=plan["plan_id"],
                stage=ev.get("stage", "planning"),
                tool_name=ev.get("tool_name"),
                status=ev.get("status", "completed"),
                summary=ev.get("summary", ""),
            )

        return self.get_session_state(session_id)

    def _run_task_execution(
        self,
        task: Dict[str, Any],
        session_id: str,
        user_id: Optional[int],
        override_args: Optional[Dict[str, Any]] = None,
        simulate_failure: bool = False,
    ) -> Dict[str, Any]:
        task_id = task["task_id"]
        plan_id = task["plan_id"]
        merged_args = dict(task.get("tool_args") or {})
        if override_args:
            merged_args.update(override_args)
            self.storage.update_task(task_id, tool_args=merged_args)

        self.storage.update_task(task_id, status="in_progress", clear_error=True)
        self.storage.append_activity_log(
            session_id=session_id,
            plan_id=plan_id,
            task_id=task_id,
            stage="executing_approved_tasks",
            tool_name=task["tool_name"],
            status="in_progress",
            summary=f"Running approved tool '{task['tool_name']}' for step: {task['title']}",
        )

        result = execute_care_tool(
            tool_name=task["tool_name"],
            tool_args=merged_args,
            storage=self.storage,
            session_id=session_id,
            user_id=user_id,
            plan_id=plan_id,
            task_id=task_id,
            simulate_failure=simulate_failure,
        )

        if result.get("ok"):
            updated = self.storage.update_task(task_id, status="completed", result=result, clear_error=True)
            self.storage.append_activity_log(
                session_id=session_id,
                plan_id=plan_id,
                task_id=task_id,
                stage="result_validation",
                tool_name=task["tool_name"],
                status="completed",
                summary=f"Tool '{task['tool_name']}' succeeded and output was validated.",
                detail={"simulated": bool(result.get("simulated", False))},
            )
            return updated

        err_msg = str(result.get("error") or "Tool execution failed")
        updated = self.storage.update_task(task_id, status="failed", result=result, error=err_msg)
        self.storage.append_activity_log(
            session_id=session_id,
            plan_id=plan_id,
            task_id=task_id,
            stage="result_validation",
            tool_name=task["tool_name"],
            status="failed",
            summary=f"Tool '{task['tool_name']}' failed: {err_msg}",
            detail={"requires_attention": True},
        )
        return updated

    def _recompute_plan_stage(self, plan_id: str) -> str:
        plan = self.storage.get_plan(plan_id)
        if not plan:
            return "requires_attention"
        if (plan.get("safety") or {}).get("emergency_halt"):
            return "emergency_alert"

        statuses = [t["status"] for t in plan.get("tasks") or []]
        if any(s == "failed" for s in statuses):
            stage = "requires_attention"
        elif statuses and all(s in ("completed", "cancelled") for s in statuses):
            stage = "completed"
        elif any(s == "in_progress" for s in statuses):
            stage = "executing_approved_tasks"
        elif any(s == "approved" for s in statuses):
            stage = "executing_approved_tasks"
        elif any(s == "completed" for s in statuses) and any(s == "pending" for s in statuses):
            stage = "waiting_for_approval"
        else:
            stage = "waiting_for_approval"

        self.storage.update_plan_stage(plan_id, stage)
        return stage

    def execute_approved_plan(
        self,
        plan_id: str,
        req: ExecutePlanRequest,
        user_id: Optional[int] = None,
    ) -> Dict[str, Any]:
        plan = self.storage.get_plan(plan_id)
        if not plan or plan["session_id"] != req.session_id:
            raise ValueError("Plan not found for session")
        if (plan.get("safety") or {}).get("emergency_halt"):
            raise ValueError("Cannot execute routine plan tasks during an emergency safety halt")

        approved_set = set(req.approved_task_ids)
        if not approved_set:
            raise ValueError("At least one task must be approved before execution")

        self.storage.update_plan_stage(plan_id, "executing_approved_tasks")
        self.storage.append_activity_log(
            session_id=req.session_id,
            plan_id=plan_id,
            stage="user_approval",
            status="approved",
            summary=f"User explicitly approved {len(approved_set)} task(s) for controlled execution.",
        )

        for task in plan["tasks"]:
            tid = task["task_id"]
            if tid not in approved_set:
                continue
            if task["status"] in ("completed", "cancelled"):
                continue

            self.storage.update_task(tid, status="approved")
            override = (req.task_overrides or {}).get(tid)
            sim_fail = bool(req.simulate_failure_task_id and req.simulate_failure_task_id == tid)
            self._run_task_execution(
                task=task,
                session_id=req.session_id,
                user_id=user_id,
                override_args=override,
                simulate_failure=sim_fail,
            )

        final_stage = self._recompute_plan_stage(plan_id)
        if final_stage == "completed":
            self.storage.append_activity_log(
                session_id=req.session_id,
                plan_id=plan_id,
                stage="completed",
                status="completed",
                summary="All approved workflow tasks verified and completed cleanly.",
            )
        elif final_stage == "requires_attention":
            self.storage.append_activity_log(
                session_id=req.session_id,
                plan_id=plan_id,
                stage="requires_attention",
                status="requires_attention",
                summary="One or more tasks failed validation and require user attention (retry, adjust input, or cancel).",
            )

        return self.get_session_state(req.session_id)

    def perform_task_action(
        self,
        task_id: str,
        req: TaskActionRequest,
        user_id: Optional[int] = None,
    ) -> Dict[str, Any]:
        task = self.storage.get_task(task_id)
        if not task or task["session_id"] != req.session_id:
            raise ValueError("Task not found for session")

        plan_id = task["plan_id"]
        if req.action == "approve":
            self.storage.update_task(task_id, status="approved", clear_error=True)
            self.storage.append_activity_log(
                session_id=req.session_id,
                plan_id=plan_id,
                task_id=task_id,
                stage="user_approval",
                status="approved",
                summary=f"User approved step: {task['title']}",
            )
        elif req.action == "cancel":
            self.storage.update_task(task_id, status="cancelled", clear_error=True)
            self.storage.append_activity_log(
                session_id=req.session_id,
                plan_id=plan_id,
                task_id=task_id,
                stage="task_update",
                status="cancelled",
                summary=f"User cancelled step: {task['title']}",
            )
        elif req.action == "complete_manual":
            self.storage.update_task(task_id, status="completed", clear_error=True)
            self.storage.append_activity_log(
                session_id=req.session_id,
                plan_id=plan_id,
                task_id=task_id,
                stage="task_update",
                status="completed",
                summary=f"User marked checklist item complete: {task['title']}",
            )
        elif req.action in ("execute", "retry"):
            if task["status"] == "cancelled":
                raise ValueError("Cannot execute a cancelled task")
            self.storage.update_task(task_id, status="approved")
            self._run_task_execution(
                task=task,
                session_id=req.session_id,
                user_id=user_id,
                override_args=req.tool_args_override,
                simulate_failure=req.simulate_failure,
            )

        self._recompute_plan_stage(plan_id)
        return self.get_session_state(req.session_id)

    def update_task(self, task_id: str, req: TaskUpdateRequest) -> Dict[str, Any]:
        task = self.storage.get_task(task_id)
        if not task or task["session_id"] != req.session_id:
            raise ValueError("Task not found for session")

        self.storage.update_task(task_id, status=req.status, title=req.title)
        self._recompute_plan_stage(task["plan_id"])
        self.storage.append_activity_log(
            session_id=req.session_id,
            plan_id=task["plan_id"],
            task_id=task_id,
            stage="task_update",
            status=req.status or task["status"],
            summary=f"Updated task '{req.title or task['title']}' status -> {req.status or task['status']}.",
        )
        return self.get_session_state(req.session_id)

    def create_reminder(self, req: ReminderCreateRequest, user_id: Optional[int] = None) -> Dict[str, Any]:
        res = execute_care_tool(
            tool_name="reminder_preparation",
            tool_args={
                "title": req.title,
                "remind_date": req.remind_date,
                "remind_time": req.remind_time,
                "notes": req.notes or "",
            },
            storage=self.storage,
            session_id=req.session_id,
            user_id=user_id,
            plan_id=req.related_plan_id,
            task_id=req.related_task_id,
        )
        self.storage.append_activity_log(
            session_id=req.session_id,
            plan_id=req.related_plan_id,
            task_id=req.related_task_id,
            stage="reminder_preparation",
            tool_name="reminder_preparation",
            status="completed" if res.get("ok") else "failed",
            summary=res.get("disclosure") if res.get("ok") else str(res.get("error")),
        )
        return {"tool_result": res, "state": self.get_session_state(req.session_id)}

    def get_session_state(self, session_id: str) -> Dict[str, Any]:
        plan = self.storage.get_latest_plan_for_session(session_id)
        reminders = self.storage.list_reminders(session_id)
        logs = self.storage.list_activity_logs(session_id)
        return {
            "session_id": session_id,
            "plan": plan,
            "reminders": reminders,
            "activity_logs": logs,
            "mode": "backend_live",
        }

    def clear_session_state(self, session_id: str) -> Dict[str, Any]:
        self.storage.clear_session(session_id)
        return self.get_session_state(session_id)
