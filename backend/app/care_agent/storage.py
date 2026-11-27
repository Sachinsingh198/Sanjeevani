"""
Isolated SQLite Persistence Store for Sanjeevani AI Care.

Uses a dedicated WAL-mode SQLite file (`care_agent.db`) strictly isolated from
core relational schemas (`sanjeevani.db`) and LangGraph chatbot checkpoints (`sessions.db`).
Includes safe schema migrations so existing plans/tasks/reminders remain intact while supporting:
- Encrypted OpenRouter configuration (`ai_care_openrouter_config`)
- Medical Document Intelligence records (`ai_care_documents`)
- Multi-goal task dependencies, priority, source, due timestamps & outcomes (`agent_tasks`)
"""
import json
import os
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional


def _default_db_path() -> str:
    custom = os.getenv("CARE_AGENT_DB_PATH")
    if custom:
        return custom
    backend_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    return os.path.join(backend_dir, "care_agent.db")


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


class CareAgentStorage:
    def __init__(self, db_path: Optional[str] = None):
        self.db_path = db_path or _default_db_path()
        self._init_schema()

    @contextmanager
    def _connect(self):
        conn = sqlite3.connect(self.db_path, check_same_thread=False, timeout=20.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL")
        conn.execute("PRAGMA foreign_keys=ON")
        try:
            yield conn
            conn.commit()
        finally:
            conn.close()

    def _init_schema(self) -> None:
        with self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS agent_plans (
                    plan_id TEXT PRIMARY KEY,
                    session_id TEXT NOT NULL,
                    user_id INTEGER NULL,
                    goal TEXT NOT NULL,
                    goal_category TEXT NOT NULL,
                    stage TEXT NOT NULL,
                    safety_json TEXT NOT NULL,
                    context_json TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE INDEX IF NOT EXISTS idx_agent_plans_session
                    ON agent_plans(session_id, created_at);

                CREATE TABLE IF NOT EXISTS agent_tasks (
                    task_id TEXT PRIMARY KEY,
                    plan_id TEXT NOT NULL,
                    session_id TEXT NOT NULL,
                    step_order INTEGER NOT NULL,
                    title TEXT NOT NULL,
                    description TEXT NOT NULL,
                    tool_name TEXT NOT NULL,
                    tool_args_json TEXT NOT NULL,
                    requires_approval INTEGER NOT NULL DEFAULT 1,
                    status TEXT NOT NULL DEFAULT 'pending',
                    result_json TEXT NULL,
                    error TEXT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    source TEXT DEFAULT 'care_coordinator',
                    priority TEXT DEFAULT 'medium',
                    due_at TEXT NULL,
                    dependencies_json TEXT DEFAULT '[]',
                    approval_status TEXT DEFAULT 'pending',
                    tool_execution_status TEXT DEFAULT 'not_started',
                    completed_at TEXT NULL,
                    FOREIGN KEY (plan_id) REFERENCES agent_plans(plan_id) ON DELETE CASCADE
                );

                CREATE INDEX IF NOT EXISTS idx_agent_tasks_plan
                    ON agent_tasks(plan_id, step_order);

                CREATE TABLE IF NOT EXISTS agent_reminders (
                    reminder_id TEXT PRIMARY KEY,
                    session_id TEXT NOT NULL,
                    user_id INTEGER NULL,
                    plan_id TEXT NULL,
                    task_id TEXT NULL,
                    title TEXT NOT NULL,
                    remind_at_iso TEXT NOT NULL,
                    delivery_mode TEXT NOT NULL,
                    status TEXT NOT NULL,
                    notes TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS agent_activity_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    session_id TEXT NOT NULL,
                    plan_id TEXT NULL,
                    task_id TEXT NULL,
                    stage TEXT NOT NULL,
                    tool_name TEXT NULL,
                    status TEXT NOT NULL,
                    summary TEXT NOT NULL,
                    detail_json TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS ai_care_openrouter_config (
                    config_scope TEXT PRIMARY KEY,
                    encrypted_api_key TEXT NULL,
                    masked_key TEXT NOT NULL DEFAULT '',
                    selected_model TEXT NOT NULL,
                    model_caps_json TEXT NOT NULL,
                    last_test_status TEXT NULL,
                    last_test_message TEXT NULL,
                    last_tested_at TEXT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS ai_care_documents (
                    doc_id TEXT PRIMARY KEY,
                    session_id TEXT NOT NULL,
                    user_id INTEGER NULL,
                    filename TEXT NOT NULL,
                    file_type TEXT NOT NULL,
                    file_size INTEGER NOT NULL,
                    page_count INTEGER NOT NULL DEFAULT 1,
                    pages_json TEXT NOT NULL,
                    pipeline_status TEXT NOT NULL,
                    pipeline_stages_json TEXT NOT NULL,
                    document_type TEXT NOT NULL,
                    classification_confidence REAL NOT NULL DEFAULT 0.0,
                    extracted_fields_json TEXT NOT NULL,
                    uncertainties_json TEXT NOT NULL,
                    source_verification_json TEXT NOT NULL,
                    summary_json TEXT NOT NULL,
                    proposed_tasks_json TEXT NOT NULL,
                    user_confirmed INTEGER NOT NULL DEFAULT 0,
                    summary_approved INTEGER NOT NULL DEFAULT 0,
                    is_demo INTEGER NOT NULL DEFAULT 0,
                    error TEXT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE INDEX IF NOT EXISTS idx_ai_care_docs_session
                    ON ai_care_documents(session_id, created_at);
                """
            )
            # Safe additive column upgrades on pre-existing care_agent.db
            existing_cols = {
                row["name"]
                for row in conn.execute("PRAGMA table_info(agent_tasks)").fetchall()
            }
            migrations = [
                ("source", "TEXT DEFAULT 'care_coordinator'"),
                ("priority", "TEXT DEFAULT 'medium'"),
                ("due_at", "TEXT NULL"),
                ("dependencies_json", "TEXT DEFAULT '[]'"),
                ("approval_status", "TEXT DEFAULT 'pending'"),
                ("tool_execution_status", "TEXT DEFAULT 'not_started'"),
                ("completed_at", "TEXT NULL"),
            ]
            for col_name, col_def in migrations:
                if col_name not in existing_cols:
                    conn.execute(f"ALTER TABLE agent_tasks ADD COLUMN {col_name} {col_def}")

    # ── OpenRouter Config Store (Single Isolated Scope) ──────────────────────

    def get_openrouter_config(self, config_scope: str = "global") -> Optional[Dict[str, Any]]:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM ai_care_openrouter_config WHERE config_scope = ?",
                (config_scope,),
            ).fetchone()
            return dict(row) if row else None

    def upsert_openrouter_config(
        self,
        encrypted_api_key: Optional[str],
        masked_key: str,
        selected_model: str,
        model_caps: Dict[str, Any],
        last_test_status: Optional[str] = None,
        last_test_message: Optional[str] = None,
        last_tested_at: Optional[str] = None,
        config_scope: str = "global",
    ) -> None:
        now = _utc_now()
        with self._connect() as conn:
            existing = conn.execute(
                "SELECT * FROM ai_care_openrouter_config WHERE config_scope = ?",
                (config_scope,),
            ).fetchone()
            if existing:
                conn.execute(
                    """
                    UPDATE ai_care_openrouter_config
                    SET encrypted_api_key = ?,
                        masked_key = ?,
                        selected_model = ?,
                        model_caps_json = ?,
                        last_test_status = COALESCE(?, last_test_status),
                        last_test_message = COALESCE(?, last_test_message),
                        last_tested_at = COALESCE(?, last_tested_at),
                        updated_at = ?
                    WHERE config_scope = ?
                    """,
                    (
                        encrypted_api_key,
                        masked_key,
                        selected_model,
                        json.dumps(model_caps),
                        last_test_status,
                        last_test_message,
                        last_tested_at,
                        now,
                        config_scope,
                    ),
                )
            else:
                conn.execute(
                    """
                    INSERT INTO ai_care_openrouter_config
                    (config_scope, encrypted_api_key, masked_key, selected_model, model_caps_json,
                     last_test_status, last_test_message, last_tested_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        config_scope,
                        encrypted_api_key,
                        masked_key,
                        selected_model,
                        json.dumps(model_caps),
                        last_test_status,
                        last_test_message,
                        last_tested_at,
                        now,
                    ),
                )

    # ── Medical Document Intelligence Store ──────────────────────────────────

    def save_document(self, doc: Dict[str, Any]) -> Dict[str, Any]:
        now = _utc_now()
        doc_id = doc.get("doc_id") or f"doc_{uuid.uuid4().hex[:10]}"
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO ai_care_documents
                (doc_id, session_id, user_id, filename, file_type, file_size, page_count,
                 pages_json, pipeline_status, pipeline_stages_json, document_type,
                 classification_confidence, extracted_fields_json, uncertainties_json,
                 source_verification_json, summary_json, proposed_tasks_json,
                 user_confirmed, summary_approved, is_demo, error, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    doc_id,
                    doc["session_id"],
                    doc.get("user_id"),
                    doc["filename"],
                    doc["file_type"],
                    int(doc.get("file_size", 0)),
                    int(doc.get("page_count", 1)),
                    json.dumps(doc.get("pages") or []),
                    doc.get("pipeline_status", "uploaded"),
                    json.dumps(doc.get("pipeline_stages") or []),
                    doc.get("document_type", "uncertain"),
                    float(doc.get("classification_confidence", 0.0)),
                    json.dumps(doc.get("extracted_fields") or []),
                    json.dumps(doc.get("uncertainties") or []),
                    json.dumps(doc.get("source_verification") or {}),
                    json.dumps(doc.get("summary") or {}),
                    json.dumps(doc.get("proposed_tasks") or []),
                    1 if doc.get("user_confirmed") else 0,
                    1 if doc.get("summary_approved") else 0,
                    1 if doc.get("is_demo") else 0,
                    doc.get("error"),
                    now,
                    now,
                ),
            )
        return self.get_document(doc_id)

    def update_document(self, doc_id: str, patch: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        now = _utc_now()
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM ai_care_documents WHERE doc_id = ?", (doc_id,)).fetchone()
            if not row:
                return None

            def _val(key: str, json_col: bool = False):
                if key not in patch:
                    col = f"{key}_json" if json_col else key
                    return row[col]
                v = patch[key]
                return json.dumps(v) if json_col else v

            conn.execute(
                """
                UPDATE ai_care_documents
                SET pages_json = ?,
                    pipeline_status = ?,
                    pipeline_stages_json = ?,
                    document_type = ?,
                    classification_confidence = ?,
                    extracted_fields_json = ?,
                    uncertainties_json = ?,
                    source_verification_json = ?,
                    summary_json = ?,
                    proposed_tasks_json = ?,
                    user_confirmed = ?,
                    summary_approved = ?,
                    error = ?,
                    updated_at = ?
                WHERE doc_id = ?
                """,
                (
                    _val("pages", True),
                    _val("pipeline_status"),
                    _val("pipeline_stages", True),
                    _val("document_type"),
                    float(_val("classification_confidence")),
                    _val("extracted_fields", True),
                    _val("uncertainties", True),
                    _val("source_verification", True),
                    _val("summary", True),
                    _val("proposed_tasks", True),
                    1 if patch.get("user_confirmed", bool(row["user_confirmed"])) else 0,
                    1 if patch.get("summary_approved", bool(row["summary_approved"])) else 0,
                    patch.get("error", row["error"]),
                    now,
                    doc_id,
                ),
            )
        return self.get_document(doc_id)

    def get_document(self, doc_id: str) -> Optional[Dict[str, Any]]:
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM ai_care_documents WHERE doc_id = ?", (doc_id,)).fetchone()
            return self._serialize_document(row) if row else None

    def list_documents_for_session(self, session_id: str) -> List[Dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM ai_care_documents WHERE session_id = ? ORDER BY created_at DESC",
                (session_id,),
            ).fetchall()
            return [self._serialize_document(r) for r in rows]

    # ── Plans & Tasks Store ──────────────────────────────────────────────────

    def create_plan_with_tasks(
        self,
        session_id: str,
        user_id: Optional[int],
        goal: str,
        goal_category: str,
        stage: str,
        safety: Dict[str, Any],
        context: Dict[str, Any],
        tasks_spec: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        now = _utc_now()
        plan_id = f"plan_{uuid.uuid4().hex[:10]}"
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO agent_plans
                (plan_id, session_id, user_id, goal, goal_category, stage, safety_json, context_json, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    plan_id,
                    session_id,
                    user_id,
                    goal,
                    goal_category,
                    stage,
                    json.dumps(safety),
                    json.dumps(context),
                    now,
                    now,
                ),
            )
            key_to_task_id: Dict[str, str] = {}
            assigned_ids: List[str] = []
            for spec in tasks_spec:
                tid = spec.get("task_id") or f"task_{uuid.uuid4().hex[:10]}"
                assigned_ids.append(tid)
                if spec.get("step_key"):
                    key_to_task_id[str(spec["step_key"])] = tid

            for idx, spec in enumerate(tasks_spec, start=1):
                task_id = assigned_ids[idx - 1]
                raw_deps = list(spec.get("dependencies") or [])
                for dk in spec.get("depends_on_keys") or []:
                    mapped = key_to_task_id.get(str(dk))
                    if mapped and mapped not in raw_deps:
                        raw_deps.append(mapped)
                conn.execute(
                    """
                    INSERT INTO agent_tasks
                    (task_id, plan_id, session_id, step_order, title, description, tool_name, tool_args_json,
                     requires_approval, status, result_json, error, created_at, updated_at,
                     source, priority, due_at, dependencies_json, approval_status, tool_execution_status, completed_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        task_id,
                        plan_id,
                        session_id,
                        idx,
                        spec["title"],
                        spec["description"],
                        spec["tool_name"],
                        json.dumps(spec.get("tool_args") or {}),
                        1 if spec.get("requires_approval", True) else 0,
                        spec.get("status", "pending"),
                        json.dumps(spec["result"]) if spec.get("result") is not None else None,
                        spec.get("error"),
                        now,
                        now,
                        spec.get("source", "care_coordinator"),
                        spec.get("priority", "medium"),
                        spec.get("due_at"),
                        json.dumps(raw_deps),
                        spec.get("approval_status", "pending"),
                        spec.get("tool_execution_status", "not_started"),
                        spec.get("completed_at"),
                    ),
                )
        return self.get_plan(plan_id)

    def add_tasks_to_plan(self, plan_id: str, session_id: str, tasks_spec: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        now = _utc_now()
        created_ids: List[str] = []
        with self._connect() as conn:
            row = conn.execute("SELECT COALESCE(MAX(step_order), 0) AS max_ord FROM agent_tasks WHERE plan_id = ?", (plan_id,)).fetchone()
            base_ord = int(row["max_ord"]) if row else 0
            for offset, spec in enumerate(tasks_spec, start=1):
                task_id = spec.get("task_id") or f"task_{uuid.uuid4().hex[:10]}"
                created_ids.append(task_id)
                conn.execute(
                    """
                    INSERT INTO agent_tasks
                    (task_id, plan_id, session_id, step_order, title, description, tool_name, tool_args_json,
                     requires_approval, status, result_json, error, created_at, updated_at,
                     source, priority, due_at, dependencies_json, approval_status, tool_execution_status, completed_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        task_id,
                        plan_id,
                        session_id,
                        base_ord + offset,
                        spec["title"],
                        spec["description"],
                        spec["tool_name"],
                        json.dumps(spec.get("tool_args") or {}),
                        1 if spec.get("requires_approval", True) else 0,
                        spec.get("status", "pending"),
                        json.dumps(spec["result"]) if spec.get("result") is not None else None,
                        spec.get("error"),
                        now,
                        now,
                        spec.get("source", "care_coordinator"),
                        spec.get("priority", "medium"),
                        spec.get("due_at"),
                        json.dumps(spec.get("dependencies") or []),
                        spec.get("approval_status", "pending"),
                        spec.get("tool_execution_status", "not_started"),
                        spec.get("completed_at"),
                    ),
                )
        return [self.get_task(tid) for tid in created_ids]

    def update_plan_stage(self, plan_id: str, stage: str, context_patch: Optional[Dict[str, Any]] = None) -> None:
        now = _utc_now()
        with self._connect() as conn:
            if context_patch:
                row = conn.execute("SELECT context_json FROM agent_plans WHERE plan_id = ?", (plan_id,)).fetchone()
                existing_ctx = json.loads(row["context_json"]) if row else {}
                existing_ctx.update(context_patch)
                conn.execute(
                    "UPDATE agent_plans SET stage = ?, context_json = ?, updated_at = ? WHERE plan_id = ?",
                    (stage, json.dumps(existing_ctx), now, plan_id),
                )
            else:
                conn.execute(
                    "UPDATE agent_plans SET stage = ?, updated_at = ? WHERE plan_id = ?",
                    (stage, now, plan_id),
                )

    def get_plan(self, plan_id: str) -> Optional[Dict[str, Any]]:
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM agent_plans WHERE plan_id = ?", (plan_id,)).fetchone()
            if not row:
                return None
            tasks_rows = conn.execute(
                "SELECT * FROM agent_tasks WHERE plan_id = ? ORDER BY step_order ASC", (plan_id,)
            ).fetchall()
            return self._serialize_plan(row, tasks_rows)

    def get_latest_plan_for_session(self, session_id: str) -> Optional[Dict[str, Any]]:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM agent_plans WHERE session_id = ? ORDER BY created_at DESC LIMIT 1", (session_id,)
            ).fetchone()
            if not row:
                return None
            tasks_rows = conn.execute(
                "SELECT * FROM agent_tasks WHERE plan_id = ? ORDER BY step_order ASC", (row["plan_id"],)
            ).fetchall()
            return self._serialize_plan(row, tasks_rows)

    def list_plans_for_session(self, session_id: str) -> List[Dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM agent_plans WHERE session_id = ? ORDER BY created_at DESC", (session_id,)
            ).fetchall()
            out = []
            for row in rows:
                trows = conn.execute(
                    "SELECT * FROM agent_tasks WHERE plan_id = ? ORDER BY step_order ASC", (row["plan_id"],)
                ).fetchall()
                out.append(self._serialize_plan(row, trows))
            return out

    def list_tasks_for_session(self, session_id: str) -> List[Dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM agent_tasks WHERE session_id = ? ORDER BY created_at DESC, step_order ASC",
                (session_id,),
            ).fetchall()
            return [self._serialize_task(r) for r in rows]

    def get_task(self, task_id: str) -> Optional[Dict[str, Any]]:
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM agent_tasks WHERE task_id = ?", (task_id,)).fetchone()
            return self._serialize_task(row) if row else None

    def update_task(
        self,
        task_id: str,
        status: Optional[str] = None,
        title: Optional[str] = None,
        tool_args: Optional[Dict[str, Any]] = None,
        result: Optional[Dict[str, Any]] = None,
        error: Optional[str] = None,
        clear_error: bool = False,
        priority: Optional[str] = None,
        due_at: Optional[str] = None,
        approval_status: Optional[str] = None,
        tool_execution_status: Optional[str] = None,
        dependencies: Optional[List[str]] = None,
    ) -> Optional[Dict[str, Any]]:
        now = _utc_now()
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM agent_tasks WHERE task_id = ?", (task_id,)).fetchone()
            if not row:
                return None
            next_status = status if status is not None else row["status"]
            next_title = title if title is not None else row["title"]
            next_args = json.dumps(tool_args) if tool_args is not None else row["tool_args_json"]
            next_result = json.dumps(result) if result is not None else row["result_json"]
            next_error = None if clear_error else (error if error is not None else row["error"])
            next_priority = priority if priority is not None else (row["priority"] or "medium")
            next_due = due_at if due_at is not None else row["due_at"]
            next_deps = json.dumps(dependencies) if dependencies is not None else (row["dependencies_json"] or "[]")

            if approval_status is not None:
                next_approval = approval_status
            elif next_status in ("approved", "in_progress", "completed"):
                next_approval = "approved"
            elif next_status == "cancelled":
                next_approval = "rejected"
            else:
                next_approval = row["approval_status"] or "pending"

            if tool_execution_status is not None:
                next_exec = tool_execution_status
            elif next_status == "in_progress":
                next_exec = "running"
            elif next_status == "completed":
                next_exec = "verified_success"
            elif next_status == "failed":
                next_exec = "failed"
            else:
                next_exec = row["tool_execution_status"] or "not_started"

            next_completed_at = now if next_status == "completed" else row["completed_at"]

            conn.execute(
                """
                UPDATE agent_tasks
                SET status = ?, title = ?, tool_args_json = ?, result_json = ?, error = ?, updated_at = ?,
                    priority = ?, due_at = ?, dependencies_json = ?, approval_status = ?,
                    tool_execution_status = ?, completed_at = ?
                WHERE task_id = ?
                """,
                (
                    next_status,
                    next_title,
                    next_args,
                    next_result,
                    next_error,
                    now,
                    next_priority,
                    next_due,
                    next_deps,
                    next_approval,
                    next_exec,
                    next_completed_at,
                    task_id,
                ),
            )
        return self.get_task(task_id)

    def create_reminder(
        self,
        session_id: str,
        user_id: Optional[int],
        title: str,
        remind_at_iso: str,
        notes: str = "",
        plan_id: Optional[str] = None,
        task_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        now = _utc_now()
        reminder_id = f"rem_{uuid.uuid4().hex[:10]}"
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO agent_reminders
                (reminder_id, session_id, user_id, plan_id, task_id, title, remind_at_iso, delivery_mode, status, notes, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    reminder_id,
                    session_id,
                    user_id,
                    plan_id,
                    task_id,
                    title,
                    remind_at_iso,
                    "in_app_pending_reminder",
                    "scheduled_in_app",
                    notes,
                    now,
                ),
            )
            row = conn.execute("SELECT * FROM agent_reminders WHERE reminder_id = ?", (reminder_id,)).fetchone()
            return dict(row)

    def list_reminders(self, session_id: str) -> List[Dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM agent_reminders WHERE session_id = ? ORDER BY remind_at_iso ASC", (session_id,)
            ).fetchall()
            return [dict(r) for r in rows]

    def append_activity_log(
        self,
        session_id: str,
        stage: str,
        status: str,
        summary: str,
        plan_id: Optional[str] = None,
        task_id: Optional[str] = None,
        tool_name: Optional[str] = None,
        detail: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        now = _utc_now()
        with self._connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO agent_activity_logs
                (session_id, plan_id, task_id, stage, tool_name, status, summary, detail_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (session_id, plan_id, task_id, stage, tool_name, status, summary, json.dumps(detail or {}), now),
            )
            row = conn.execute("SELECT * FROM agent_activity_logs WHERE id = ?", (cur.lastrowid,)).fetchone()
            d = dict(row)
            d["detail"] = json.loads(d.pop("detail_json", "{}"))
            return d

    def list_activity_logs(self, session_id: str, limit: int = 120) -> List[Dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM agent_activity_logs WHERE session_id = ? ORDER BY id DESC LIMIT ?",
                (session_id, limit),
            ).fetchall()
            out = []
            for r in rows:
                d = dict(r)
                d["detail"] = json.loads(d.pop("detail_json", "{}"))
                out.append(d)
            return out

    def clear_session(self, session_id: str) -> None:
        with self._connect() as conn:
            conn.execute("DELETE FROM agent_tasks WHERE session_id = ?", (session_id,))
            conn.execute("DELETE FROM agent_plans WHERE session_id = ?", (session_id,))
            conn.execute("DELETE FROM agent_reminders WHERE session_id = ?", (session_id,))
            conn.execute("DELETE FROM agent_activity_logs WHERE session_id = ?", (session_id,))
            conn.execute("DELETE FROM ai_care_documents WHERE session_id = ?", (session_id,))

    @staticmethod
    def _serialize_document(row: sqlite3.Row) -> Dict[str, Any]:
        return {
            "doc_id": row["doc_id"],
            "session_id": row["session_id"],
            "user_id": row["user_id"],
            "filename": row["filename"],
            "file_type": row["file_type"],
            "file_size": row["file_size"],
            "page_count": row["page_count"],
            "pages": json.loads(row["pages_json"] or "[]"),
            "pipeline_status": row["pipeline_status"],
            "pipeline_stages": json.loads(row["pipeline_stages_json"] or "[]"),
            "document_type": row["document_type"],
            "classification_confidence": row["classification_confidence"],
            "extracted_fields": json.loads(row["extracted_fields_json"] or "[]"),
            "uncertainties": json.loads(row["uncertainties_json"] or "[]"),
            "source_verification": json.loads(row["source_verification_json"] or "{}"),
            "summary": json.loads(row["summary_json"] or "{}"),
            "proposed_tasks": json.loads(row["proposed_tasks_json"] or "[]"),
            "user_confirmed": bool(row["user_confirmed"]),
            "summary_approved": bool(row["summary_approved"]),
            "is_demo": bool(row["is_demo"]),
            "error": row["error"],
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
        }

    @staticmethod
    def _serialize_task(row: sqlite3.Row) -> Dict[str, Any]:
        return {
            "task_id": row["task_id"],
            "plan_id": row["plan_id"],
            "session_id": row["session_id"],
            "step_order": row["step_order"],
            "title": row["title"],
            "description": row["description"],
            "tool_name": row["tool_name"],
            "tool_args": json.loads(row["tool_args_json"] or "{}"),
            "requires_approval": bool(row["requires_approval"]),
            "status": row["status"],
            "source": row["source"] if "source" in row.keys() else "care_coordinator",
            "priority": row["priority"] if "priority" in row.keys() else "medium",
            "due_at": row["due_at"] if "due_at" in row.keys() else None,
            "dependencies": json.loads(row["dependencies_json"] or "[]") if "dependencies_json" in row.keys() else [],
            "approval_status": row["approval_status"] if "approval_status" in row.keys() else "pending",
            "tool_execution_status": row["tool_execution_status"] if "tool_execution_status" in row.keys() else "not_started",
            "result": json.loads(row["result_json"]) if row["result_json"] else None,
            "error": row["error"],
            "created_at": row["created_at"],
            "completed_at": row["completed_at"] if "completed_at" in row.keys() else None,
            "updated_at": row["updated_at"],
        }

    def _serialize_plan(self, row: sqlite3.Row, tasks_rows: List[sqlite3.Row]) -> Dict[str, Any]:
        return {
            "plan_id": row["plan_id"],
            "session_id": row["session_id"],
            "user_id": row["user_id"],
            "goal": row["goal"],
            "goal_category": row["goal_category"],
            "stage": row["stage"],
            "safety": json.loads(row["safety_json"] or "{}"),
            "context": json.loads(row["context_json"] or "{}"),
            "tasks": [self._serialize_task(t) for t in tasks_rows],
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
        }
