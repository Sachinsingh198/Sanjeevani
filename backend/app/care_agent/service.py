"""
Service Layer Orchestrating Sanjeevani AI Care Command Center:
- Independent OpenRouter API key, encryption, test & capability-aware model selection
- Feature 1: Medical Document Intelligence (Upload -> Validate -> OCR/PDF -> OpenRouter Interpret -> Verify -> Confirm -> Tasks)
- Feature 2: Voice-to-Action Agent (Mic/Audio -> Transcript -> Multi-goal LangGraph plan -> Approval Gate -> Verified Execution)
- Feature 3: Autonomous Care Coordinator (Deterministic State/Dependency/Overdue Evaluation + Optional OpenRouter Plan Adaptation)
"""
import base64
from datetime import datetime, timedelta
import uuid
from typing import Any, Dict, List, Optional, Tuple

from app.care_agent.document_intelligence import (
    create_synthetic_demo_document,
    process_and_analyze_document,
)
from app.care_agent.llm import (
    adapt_coordinator_plan_with_openrouter,
    get_care_agent_llm_status,
)
from app.care_agent.openrouter_service import OpenRouterService
from app.care_agent.safety import evaluate_goal_safety
from app.care_agent.schemas import (
    CareAgentPlanRequest,
    CoordinatorAdaptRequest,
    DocumentCreateTasksRequest,
    DocumentUpdateRequest,
    ExecutePlanRequest,
    OpenRouterConfigUpdateRequest,
    OpenRouterTestRequest,
    ReminderCreateRequest,
    TaskActionRequest,
    TaskUpdateRequest,
    VoicePlanRequest,
)
from app.care_agent.storage import CareAgentStorage
from app.care_agent.tools import _load_knowledge_corpus, execute_care_tool
from app.care_agent.workflow import care_agent_planning_graph

PRESENTATION_SCENARIOS: List[Dict[str, Any]] = [
    {
        "id": "doctor_appointment",
        "label": "Prepare for Doctor Visit",
        "label_hi": "डॉक्टर से मिलने की तैयारी",
        "goal": "I want to prepare for my doctor's appointment next week. Review my uploaded report, prepare questions and remind me tomorrow evening.",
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

DEMO_VOICE_COMMANDS: List[Dict[str, Any]] = [
    {
        "id": "voice_appt_report_reminder",
        "label": "Doctor Appointment + Report Review + Tomorrow Reminder",
        "label_hi": "अपॉइंटमेंट + रिपोर्ट जांच + कल शाम रिमाइंडर",
        "transcript": "I want to prepare for my doctor's appointment next week. Review my uploaded report, prepare questions and remind me tomorrow evening.",
        "language": "en",
    },
    {
        "id": "voice_hindi_sleep",
        "label": "Hindi: Sleep Hygiene + Breathing Routine",
        "label_hi": "हिंदी: बेहतर नींद और प्राणायाम",
        "transcript": "मुझे अपनी नींद बेहतर करनी है और कल रात 9:30 बजे का रिमाइंडर सेट करना है।",
        "language": "hi",
    },
    {
        "id": "voice_safety_halt",
        "label": "Safety Escalation Test (Urgent Chest Pain)",
        "label_hi": "आपातकालीन सुरक्षा जांच (सीने में दर्द)",
        "transcript": "I have severe chest pain and difficulty breathing right now, please organize tasks.",
        "language": "en",
        "is_safety_demo": True,
    },
]


class CareAgentService:
    def __init__(self, storage: Optional[CareAgentStorage] = None):
        self.storage = storage or CareAgentStorage()
        self.openrouter = OpenRouterService(self.storage)

    def get_health(self) -> Dict[str, Any]:
        corpus = _load_knowledge_corpus()
        llm_status = get_care_agent_llm_status(self.storage)
        return {
            "status": "ready",
            "module": "Sanjeevani AI Care",
            "isolation_mode": "independent_openrouter_and_separate_db",
            "database_path": self.storage.db_path,
            "langgraph_compiled": care_agent_planning_graph is not None,
            "knowledge_articles_count": len(corpus),
            "llm": llm_status,
            "openrouter_configured": llm_status["configured"],
            "reminder_capability": "in_app_pending_reminder_plus_ics_export",
        }

    # ── OpenRouter Exclusive Configuration & Capability Checks ───────────────

    def get_openrouter_config(self) -> Dict[str, Any]:
        return self.openrouter.get_public_status()

    def update_openrouter_config(self, payload: OpenRouterConfigUpdateRequest) -> Dict[str, Any]:
        return self.openrouter.save_config(
            api_key=payload.api_key,
            selected_model=payload.selected_model,
        )

    def remove_openrouter_key(self) -> Dict[str, Any]:
        return self.openrouter.remove_key()

    def test_openrouter_connection(self, payload: OpenRouterTestRequest) -> Dict[str, Any]:
        return self.openrouter.test_connection(
            api_key_override=payload.api_key,
            selected_model=payload.selected_model,
        )

    def list_openrouter_models(self) -> Dict[str, Any]:
        return self.openrouter.list_models_with_status()

    # ── Feature 1: Medical Document Intelligence ─────────────────────────────

    def upload_documents(
        self,
        session_id: str,
        files: List[Tuple[str, bytes]],
        user_id: Optional[int] = None,
    ) -> Dict[str, Any]:
        if not files:
            raise ValueError("Please upload at least one PDF, JPG, JPEG, or PNG file.")
        results = []
        for fname, content in files[:5]:
            doc = process_and_analyze_document(
                storage=self.storage,
                session_id=session_id,
                filename=fname,
                content=content,
                user_id=user_id,
            )
            results.append(doc)
        return {
            "documents": results,
            "latest_document": results[0] if results else None,
            "openrouter": self.openrouter.get_public_status(),
        }

    def create_demo_document(
        self,
        session_id: str,
        scenario: str = "lab_report",
        user_id: Optional[int] = None,
    ) -> Dict[str, Any]:
        doc = create_synthetic_demo_document(
            storage=self.storage,
            session_id=session_id,
            scenario=scenario,
            user_id=user_id,
        )
        return {"document": doc, "state": self.get_command_center_state(session_id)}

    def update_document_review(self, doc_id: str, payload: DocumentUpdateRequest) -> Dict[str, Any]:
        doc = self.storage.get_document(doc_id)
        if not doc or doc["session_id"] != payload.session_id:
            raise ValueError("Document not found in current AI Care session.")

        patch: Dict[str, Any] = {}
        if payload.extracted_fields is not None:
            patch["extracted_fields"] = payload.extracted_fields
        if payload.uncertainties_resolved is not None:
            remaining = [
                u for u in (doc.get("uncertainties") or [])
                if u not in set(payload.uncertainties_resolved)
            ]
            patch["uncertainties"] = remaining
        if payload.user_confirmed is not None:
            patch["user_confirmed"] = payload.user_confirmed
        if payload.summary_approved is not None:
            patch["summary_approved"] = payload.summary_approved

        if patch.get("user_confirmed") and patch.get("summary_approved"):
            patch["pipeline_status"] = "confirmed_by_user"
        elif patch.get("user_confirmed") or patch.get("summary_approved"):
            patch["pipeline_status"] = "partially_confirmed"

        updated = self.storage.update_document(doc_id, patch)
        self.storage.append_activity_log(
            session_id=payload.session_id,
            stage="document_user_review",
            tool_name="document_verification",
            status="completed",
            summary=f"User reviewed/updated extracted details for '{doc['filename']}' (confirmed={updated['user_confirmed']}, summary_approved={updated['summary_approved']}).",
        )
        return {"document": updated, "state": self.get_command_center_state(payload.session_id)}

    def create_tasks_from_document(
        self,
        doc_id: str,
        payload: DocumentCreateTasksRequest,
        user_id: Optional[int] = None,
    ) -> Dict[str, Any]:
        doc = self.storage.get_document(doc_id)
        if not doc or doc["session_id"] != payload.session_id:
            raise ValueError("Document not found in current AI Care session.")

        proposed = doc.get("proposed_tasks") or []
        if not proposed:
            raise ValueError("No proposed tasks exist for this document.")

        selected_idxs = set(payload.selected_task_indices or range(len(proposed)))
        chosen = [proposed[i] for i in sorted(selected_idxs) if 0 <= i < len(proposed)]
        if not chosen:
            raise ValueError("Select at least one proposed task to add to the Care Coordinator.")

        default_date = payload.reminder_date or (datetime.now() + timedelta(days=1)).strftime("%Y-%m-%d")
        rem_time = payload.reminder_time or "18:00"
        specs = []
        for idx, t in enumerate(chosen):
            tname = t.get("tool_name") or "checklist_generation"
            targs = {"doc_id": doc_id, "template": "document_appointment_questions", "goal": f"Follow up on {doc['filename']}"}
            if tname == "reminder_preparation":
                targs = {
                    "title": t["title"],
                    "remind_date": default_date,
                    "remind_time": rem_time,
                    "notes": f"Review document '{doc['filename']}' summary and doctor questions.",
                }
            specs.append({
                "title": t["title"],
                "description": t["description"],
                "tool_name": tname,
                "tool_args": targs,
                "requires_approval": True,
                "status": "pending",
                "source": "demo" if doc.get("is_demo") else "document_intelligence",
                "priority": t.get("priority", "medium"),
                "due_at": f"{default_date}T{rem_time}:00" if tname == "reminder_preparation" else None,
            })

        plan = self.storage.create_plan_with_tasks(
            session_id=payload.session_id,
            user_id=user_id,
            goal=f"Document Follow-Up Plan: {doc['filename']}",
            goal_category="document_review",
            stage="waiting_for_approval",
            safety={"safe_to_plan": True, "emergency_halt": False, "requires_human_approval": True},
            context={"doc_id": doc_id, "filename": doc["filename"], "is_demo": bool(doc.get("is_demo"))},
            tasks_spec=specs,
        )
        self.storage.update_document(doc_id, {"pipeline_status": "tasks_created", "user_confirmed": True})
        self.storage.append_activity_log(
            session_id=payload.session_id,
            plan_id=plan["plan_id"],
            stage="document_task_creation",
            tool_name="task_creation",
            status="completed",
            summary=f"Created {len(specs)} Care Coordinator task(s) from verified document '{doc['filename']}' awaiting approval.",
            detail={"simulated": bool(doc.get("is_demo"))},
        )
        return {"plan": plan, "state": self.get_command_center_state(payload.session_id)}

    # ── Feature 2: Voice-to-Action Multi-Goal Agent ──────────────────────────

    def transcribe_voice_audio(
        self,
        session_id: str,
        filename: str,
        audio_bytes: bytes,
        language: str = "auto",
    ) -> Dict[str, Any]:
        """
        Attempts audio transcription strictly using an audio-capable OpenRouter model.
        Never uses existing Sanjeevani Sarvam/Bhashini/Groq keys or endpoints.
        """
        if not audio_bytes:
            raise ValueError("Uploaded audio clip is empty.")
        if len(audio_bytes) > 8 * 1024 * 1024:
            raise ValueError("Audio clip exceeds 8 MB limit.")

        ext = (filename.rsplit(".", 1)[-1].lower() if "." in filename else "wav")
        if ext not in {"wav", "mp3", "webm", "ogg", "m4a"}:
            ext = "wav"

        b64_audio = base64.b64encode(audio_bytes).decode("ascii")
        resp = self.openrouter.chat_completion(
            messages=[
                {
                    "role": "system",
                    "content": "Transcribe the spoken patient health organization request verbatim in Hindi, English, or Hinglish. Output ONLY the plain transcript text.",
                },
                {
                    "role": "user",
                    "content": f"Language hint: {language}. Please transcribe accurately without adding medical advice.",
                },
            ],
            audio_base64={"data": b64_audio, "format": ext if ext in {"wav", "mp3"} else "wav"},
            temperature=0.0,
            max_tokens=400,
        )
        if not resp.get("ok"):
            self.storage.append_activity_log(
                session_id=session_id,
                stage="voice_transcription",
                tool_name="openrouter_audio",
                status="failed",
                summary=str(resp.get("error")),
            )
            return resp

        transcript = resp.get("content", "").strip()
        self.storage.append_activity_log(
            session_id=session_id,
            stage="voice_transcription",
            tool_name="openrouter_audio",
            status="completed",
            summary=f"Transcribed voice instruction via OpenRouter '{resp.get('model')}'.",
        )
        return {"ok": True, "transcript": transcript, "model": resp.get("model"), "provider": "openrouter"}

    def create_voice_action_plan(
        self,
        payload: VoicePlanRequest,
        user_id: Optional[int] = None,
    ) -> Dict[str, Any]:
        # Always check deterministic red-flag safety immediately regardless of OpenRouter key status
        safety_eval = evaluate_goal_safety(payload.transcript)
        if not payload.demo_mode and not safety_eval.get("emergency_halt"):
            or_status = self.openrouter.get_public_status()
            if not or_status["configured"]:
                return {
                    "openrouter_config_required": True,
                    "error_code": "openrouter_key_missing",
                    "message": "Configure an OpenRouter API key in AI Care Settings (or switch on Demo B) to extract live Voice-to-Action goals and tool plans.",
                    "state": self.get_command_center_state(payload.session_id),
                }

        docs = self.storage.list_documents_for_session(payload.session_id)
        latest_doc_id = (payload.document_ids[0] if payload.document_ids else (docs[0]["doc_id"] if docs else None))
        plan_req = CareAgentPlanRequest(
            goal=payload.transcript,
            session_id=payload.session_id,
            language=payload.language,
            source="demo_voice" if payload.demo_mode else "voice_to_action",
            document_ids=payload.document_ids or ([latest_doc_id] if latest_doc_id else []),
            preferred_reminder_date=payload.preferred_reminder_date,
            preferred_reminder_time=payload.preferred_reminder_time,
            context={
                "source": "demo_voice" if payload.demo_mode else "voice_to_action",
                "has_uploaded_document": bool(docs),
                "latest_doc_id": latest_doc_id,
                "is_demo": bool(payload.demo_mode),
            },
        )
        self.create_plan(plan_req, user_id=user_id)
        return {
            "openrouter_config_required": False,
            "is_demo": bool(payload.demo_mode),
            "state": self.get_command_center_state(payload.session_id),
        }

    # ── Core LangGraph Plan Creation & Controlled Tool Execution ───────────────

    def create_plan(self, req: CareAgentPlanRequest, user_id: Optional[int] = None) -> Dict[str, Any]:
        session_id = req.session_id or f"care_{uuid.uuid4().hex[:12]}"
        docs = self.storage.list_documents_for_session(session_id)
        latest_doc_id = (req.document_ids[0] if req.document_ids else (docs[0]["doc_id"] if docs else None))

        user_ctx = dict(req.context or {})
        user_ctx.setdefault("source", req.source or "care_coordinator")
        user_ctx["_storage_db_path"] = self.storage.db_path
        user_ctx["has_uploaded_document"] = bool(user_ctx.get("has_uploaded_document") or docs)
        if latest_doc_id and not user_ctx.get("latest_doc_id"):
            user_ctx["latest_doc_id"] = latest_doc_id

        initial_state = {
            "session_id": session_id,
            "goal": req.goal.strip(),
            "language": req.language,
            "user_context": user_ctx,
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
                detail={"simulated": bool(user_ctx.get("is_demo"))},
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

        self.storage.update_task(task_id, status="in_progress", clear_error=True, tool_execution_status="running")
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
            updated = self.storage.update_task(
                task_id,
                status="completed",
                result=result,
                clear_error=True,
                approval_status="approved",
                tool_execution_status="verified_success",
            )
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
        updated = self.storage.update_task(
            task_id,
            status="failed",
            result=result,
            error=err_msg,
            tool_execution_status="failed",
        )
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
        if any(s in ("failed", "needs_user_input") for s in statuses):
            stage = "requires_attention"
        elif statuses and all(s in ("completed", "cancelled") for s in statuses):
            stage = "completed"
        elif any(s == "in_progress" for s in statuses) or any(s == "approved" for s in statuses):
            stage = "executing_approved_tasks"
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
            if tid not in approved_set or task["status"] in ("completed", "cancelled"):
                continue

            self.storage.update_task(tid, status="approved", approval_status="approved")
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
            self.storage.update_task(task_id, status="approved", clear_error=True, approval_status="approved")
            self.storage.append_activity_log(
                session_id=req.session_id, plan_id=plan_id, task_id=task_id,
                stage="user_approval", status="approved", summary=f"User approved step: {task['title']}",
            )
        elif req.action == "cancel":
            self.storage.update_task(task_id, status="cancelled", clear_error=True, approval_status="rejected")
            self.storage.append_activity_log(
                session_id=req.session_id, plan_id=plan_id, task_id=task_id,
                stage="task_update", status="cancelled", summary=f"User cancelled step: {task['title']}",
            )
        elif req.action == "complete_manual":
            self.storage.update_task(task_id, status="completed", clear_error=True, tool_execution_status="manual_verified")
            self.storage.append_activity_log(
                session_id=req.session_id, plan_id=plan_id, task_id=task_id,
                stage="task_update", status="completed", summary=f"User marked checklist item complete: {task['title']}",
            )
        elif req.action == "needs_input":
            self.storage.update_task(task_id, status="needs_user_input")
            self.storage.append_activity_log(
                session_id=req.session_id, plan_id=plan_id, task_id=task_id,
                stage="task_update", status="requires_attention", summary=f"Flagged task needing additional input: {task['title']}",
            )
        elif req.action in ("execute", "retry"):
            if task["status"] == "cancelled":
                raise ValueError("Cannot execute a cancelled task")
            self.storage.update_task(task_id, status="approved", approval_status="approved")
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

        self.storage.update_task(
            task_id,
            status=req.status,
            title=req.title,
            priority=req.priority,
            due_at=req.due_at,
        )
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

    # ── Feature 3: Deterministic Care Coordinator Evaluation & Adaptation ────

    def evaluate_coordinator(self, session_id: str) -> Dict[str, Any]:
        """
        100% deterministic task-state evaluation (no unnecessary LLM calls):
        identifies incomplete tasks, blocked dependencies, overdue items/reminders,
        and proposes clear next actions.
        """
        tasks = self.storage.list_tasks_for_session(session_id)
        reminders = self.storage.list_reminders(session_id)
        task_map = {t["task_id"]: t for t in tasks}
        now_local = datetime.now()

        enriched_tasks = []
        blocked_count = 0
        overdue_count = 0
        incomplete_tasks = []
        ready_pending = []
        failed_tasks = []

        for t in tasks:
            deps = t.get("dependencies") or []
            unmet_deps = [
                dep_id for dep_id in deps
                if dep_id in task_map and task_map[dep_id]["status"] != "completed"
            ]
            is_blocked = bool(unmet_deps) and t["status"] not in ("completed", "cancelled")
            is_overdue = False
            if t.get("due_at") and t["status"] not in ("completed", "cancelled"):
                try:
                    due_dt = datetime.fromisoformat(str(t["due_at"]).replace("Z", ""))
                    if due_dt < now_local:
                        is_overdue = True
                except ValueError:
                    pass

            if is_blocked:
                blocked_count += 1
            if is_overdue:
                overdue_count += 1
            if t["status"] in ("failed", "needs_user_input"):
                failed_tasks.append(t)
            if t["status"] not in ("completed", "cancelled"):
                incomplete_tasks.append(t)
                if not is_blocked and t["status"] in ("pending", "proposed", "awaiting_approval", "approved"):
                    ready_pending.append(t)

            enriched = dict(t)
            enriched["is_blocked"] = is_blocked
            enriched["unmet_dependencies"] = unmet_deps
            enriched["is_overdue"] = is_overdue
            enriched_tasks.append(enriched)

        evaluated_reminders = []
        overdue_reminders = 0
        for r in reminders:
            rem = dict(r)
            is_rem_overdue = False
            try:
                rdt = datetime.fromisoformat(str(r.get("remind_at_iso", "")).replace("Z", ""))
                if rdt < now_local and r.get("status") != "completed":
                    is_rem_overdue = True
                    overdue_reminders += 1
            except ValueError:
                pass
            rem["is_overdue"] = is_rem_overdue
            evaluated_reminders.append(rem)

        total = len(tasks)
        active_denom = len([t for t in tasks if t["status"] != "cancelled"]) or 1
        completed = len([t for t in tasks if t["status"] == "completed"])
        awaiting_approval = len([t for t in tasks if t["status"] in ("pending", "proposed", "awaiting_approval")])
        pct = round((completed / active_denom) * 100) if total > 0 else 0

        suggestions = []
        next_action = None
        if failed_tasks:
            t0 = failed_tasks[0]
            next_action = {
                "type": "retry_or_fix",
                "task_id": t0["task_id"],
                "title": f"Resolve failed step: {t0['title']}",
                "reason": t0.get("error") or "Step requires user input or retry.",
            }
            suggestions.append(next_action)
        elif overdue_count > 0 or overdue_reminders > 0:
            next_action = {
                "type": "review_overdue",
                "title": f"Review {overdue_count + overdue_reminders} overdue care item(s) / reminder(s)",
                "reason": "One or more scheduled timestamps have passed; reschedule or complete them cleanly.",
            }
            suggestions.append(next_action)
        elif ready_pending:
            t0 = ready_pending[0]
            next_action = {
                "type": "approve_and_execute",
                "task_id": t0["task_id"],
                "title": f"Approve next ready step: {t0['title']}",
                "reason": "Dependencies are satisfied; ready for your explicit approval.",
            }
            suggestions.append(next_action)
        elif blocked_count > 0:
            suggestions.append({
                "type": "unblock_dependency",
                "title": f"{blocked_count} task(s) waiting on earlier steps",
                "reason": "Complete prerequisite steps first to unlock dependent actions.",
            })
        elif total > 0 and completed == active_denom:
            next_action = {
                "type": "all_complete",
                "title": "All active care coordination tasks completed cleanly",
                "reason": "Export your visit checklist/summary or start a new goal anytime.",
            }
            suggestions.append(next_action)

        return {
            "evaluated_at": now_local.isoformat(),
            "evaluation_mode": "deterministic_rule_engine_zero_llm_cost",
            "metrics": {
                "total_tasks": total,
                "completed_tasks": completed,
                "incomplete_tasks": len(incomplete_tasks),
                "awaiting_approval_tasks": awaiting_approval,
                "failed_tasks": len(failed_tasks),
                "blocked_tasks": blocked_count,
                "overdue_tasks": overdue_count,
                "overdue_reminders": overdue_reminders,
                "completion_percent": pct,
            },
            "next_recommended_action": next_action,
            "suggestions": suggestions,
            "tasks": enriched_tasks,
            "reminders": evaluated_reminders,
        }

    def adapt_coordinator_plan(self, payload: CoordinatorAdaptRequest, user_id: Optional[int] = None) -> Dict[str, Any]:
        tasks = self.storage.list_tasks_for_session(payload.session_id)
        plan = self.storage.get_latest_plan_for_session(payload.session_id)
        safety_eval = evaluate_goal_safety(payload.feedback)
        if safety_eval.get("emergency_halt"):
            raise ValueError("Urgent symptoms mentioned in feedback — prioritize immediate emergency care (108/112) rather than routine task adaptation.")

        if payload.demo_mode:
            proposed = [
                {
                    "title": f"Adjusted Care Step (Demo C): {payload.feedback[:75]}",
                    "description": "Synthetic Demo C plan adaptation generated in response to user feedback.",
                    "tool_name": "checklist_generation",
                    "tool_args": {"template": "daily_care_organizer", "goal": payload.feedback},
                    "priority": "high",
                    "source": "demo",
                    "status": "pending",
                }
            ]
            rec_summary = "Demo C adapted your active plan into an approval-ready step based on your feedback."
        else:
            if not self.openrouter.get_public_status()["configured"]:
                return {
                    "ok": False,
                    "openrouter_config_required": True,
                    "error": "Configure OpenRouter API key in AI Care Settings (or use Demo C) to generate AI plan adaptations.",
                }
            llm_res = adapt_coordinator_plan_with_openrouter(
                goal=plan["goal"] if plan else "Care Coordination",
                tasks_snapshot=tasks,
                user_feedback=payload.feedback,
                storage=self.storage,
            )
            if not llm_res.get("ok") or not isinstance(llm_res.get("parsed_json"), dict):
                return {"ok": False, "error": llm_res.get("error") or "OpenRouter plan adaptation failed."}
            parsed = llm_res["parsed_json"]
            rec_summary = str(parsed.get("recommendation_summary") or "Revised care tasks proposed from feedback.")
            proposed = []
            for t in (parsed.get("proposed_tasks") or [])[:3]:
                title = str(t.get("title") or "").strip()[:160]
                if not title:
                    continue
                tname = t.get("tool_name") if t.get("tool_name") in {"checklist_generation", "reminder_preparation", "wellness_activity_lookup", "task_creation"} else "checklist_generation"
                targs = {"template": "daily_care_organizer", "goal": title}
                if tname == "reminder_preparation":
                    d_str = (datetime.now() + timedelta(days=1)).strftime("%Y-%m-%d")
                    targs = {"title": title, "remind_date": d_str, "remind_time": "18:00", "notes": rec_summary}
                proposed.append({
                    "title": title,
                    "description": str(t.get("description") or rec_summary)[:300],
                    "tool_name": tname,
                    "tool_args": targs,
                    "priority": t.get("priority") if t.get("priority") in {"low", "medium", "high"} else "medium",
                    "source": "care_coordinator",
                    "status": "pending",
                })

        if plan:
            added = self.storage.add_tasks_to_plan(plan["plan_id"], payload.session_id, proposed)
            self._recompute_plan_stage(plan["plan_id"])
        else:
            new_plan = self.storage.create_plan_with_tasks(
                session_id=payload.session_id,
                user_id=user_id,
                goal=f"Adapted Plan: {payload.feedback[:100]}",
                goal_category="task_organization",
                stage="waiting_for_approval",
                safety=safety_eval,
                context={"adapted_from_feedback": True},
                tasks_spec=proposed,
            )
            added = new_plan["tasks"]

        self.storage.append_activity_log(
            session_id=payload.session_id,
            plan_id=plan["plan_id"] if plan else None,
            stage="coordinator_adaptation",
            tool_name="care_task_planner",
            status="completed",
            summary=f"Proposed {len(added)} revised task(s) from user feedback awaiting approval.",
            detail={"simulated": bool(payload.demo_mode)},
        )
        return {
            "ok": True,
            "recommendation_summary": rec_summary,
            "added_tasks": added,
            "state": self.get_command_center_state(payload.session_id),
        }

    def load_coordinator_demo(self, session_id: str, user_id: Optional[int] = None) -> Dict[str, Any]:
        """Loads Demo C: deterministic persistent backlog showing dependencies, overdue item, completed step & approval gate."""
        yesterday = (datetime.now() - timedelta(days=1)).strftime("%Y-%m-%dT09:00:00")
        tomorrow_date = (datetime.now() + timedelta(days=1)).strftime("%Y-%m-%d")

        specs = [
            {
                "step_key": "demo_c_1",
                "title": "Review baseline lab measurements (Demo C)",
                "description": "Completed prerequisite step checking synthetic lab metrics on Page 1.",
                "tool_name": "checklist_generation",
                "tool_args": {"template": "symptom_summary", "goal": "Demo C lab review"},
                "requires_approval": True,
                "status": "completed",
                "approval_status": "approved",
                "tool_execution_status": "verified_success",
                "result": {"ok": True, "note": "Demo C step marked verified complete.", "simulated": True},
                "source": "demo",
                "priority": "high",
                "depends_on_keys": [],
            },
            {
                "step_key": "demo_c_2",
                "title": "Prepare Doctor-Visit Questions from Lab Review (Overdue Demo C)",
                "description": "Overdue pending task ready for explicit approval — depends on step 1 (completed).",
                "tool_name": "checklist_generation",
                "tool_args": {"template": "medication_visit_checklist", "goal": "Prepare doctor questions"},
                "requires_approval": True,
                "status": "pending",
                "source": "demo",
                "priority": "high",
                "due_at": yesterday,
                "depends_on_keys": ["demo_c_1"],
            },
            {
                "step_key": "demo_c_3",
                "title": "Schedule Follow-Up Reminder (Blocked until Step 2 completes)",
                "description": "Demonstrates dependency gating: locked behind completion of Step 2.",
                "tool_name": "reminder_preparation",
                "tool_args": {
                    "title": "Demo C Clinic Follow-Up Review",
                    "remind_date": tomorrow_date,
                    "remind_time": "18:00",
                    "notes": "Bring doctor questions checklist.",
                },
                "requires_approval": True,
                "status": "pending",
                "source": "demo",
                "priority": "medium",
                "due_at": f"{tomorrow_date}T18:00:00",
                "depends_on_keys": ["demo_c_2"],
            },
            {
                "step_key": "demo_c_4",
                "title": "Complete Calm Pre-Visit Breathing Practice",
                "description": "Gentle 5-minute Wellness Studio Box Breathing activity before clinic check-in.",
                "tool_name": "wellness_activity_lookup",
                "tool_args": {"goal": "Calm breathing before visit", "category": "appointment_prep"},
                "requires_approval": True,
                "status": "pending",
                "source": "demo",
                "priority": "low",
                "depends_on_keys": [],
            },
        ]

        plan = self.storage.create_plan_with_tasks(
            session_id=session_id,
            user_id=user_id,
            goal="Demo C: Multi-Step Care Coordination, Dependencies & Overdue Tracking",
            goal_category="appointment_prep",
            stage="waiting_for_approval",
            safety={"safe_to_plan": True, "emergency_halt": False, "requires_human_approval": True},
            context={"is_demo": True, "demo_scenario": "coordinator_demo_c"},
            tasks_spec=specs,
        )
        self.storage.append_activity_log(
            session_id=session_id,
            plan_id=plan["plan_id"],
            stage="coordinator_demo",
            tool_name="care_task_planner",
            status="completed",
            summary="Loaded synthetic Demo C Care Coordinator backlog (completed, overdue pending, blocked dependency).",
            detail={"simulated": True},
        )
        return self.get_command_center_state(session_id)

    # ── Command Center Unified Snapshot ──────────────────────────────────────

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

    def get_command_center_state(self, session_id: str) -> Dict[str, Any]:
        plan = self.storage.get_latest_plan_for_session(session_id)
        documents = self.storage.list_documents_for_session(session_id)
        logs = self.storage.list_activity_logs(session_id)
        coordinator = self.evaluate_coordinator(session_id)
        openrouter = self.openrouter.get_public_status()

        return {
            "session_id": session_id,
            "mode": "backend_live",
            "openrouter": openrouter,
            "plan": plan,
            "documents": documents,
            "coordinator": coordinator,
            "reminders": coordinator["reminders"],
            "activity_logs": logs,
        }

    def clear_session_state(self, session_id: str) -> Dict[str, Any]:
        self.storage.clear_session(session_id)
        return self.get_command_center_state(session_id)
