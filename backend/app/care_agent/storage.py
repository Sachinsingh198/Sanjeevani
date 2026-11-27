"""
Isolated SQLite Persistence Store for Sanjeevani AI Care Agent.

Uses a dedicated WAL-mode SQLite file (`care_agent.db`) instead of modifying
existing relational schemas (`sanjeevani.db`) or LangGraph checkpoint tables (`sessions.db`).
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
                """
            )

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
            for idx, spec in enumerate(tasks_spec, start=1):
                task_id = spec.get("task_id") or f"task_{uuid.uuid4().hex[:10]}"
                conn.execute(
                    """
                    INSERT INTO agent_tasks
                    (task_id, plan_id, session_id, step_order, title, description, tool_name, tool_args_json,
                     requires_approval, status, result_json, error, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
                    ),
                )
        return self.get_plan(plan_id)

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

            conn.execute(
                """
                UPDATE agent_tasks
                SET status = ?, title = ?, tool_args_json = ?, result_json = ?, error = ?, updated_at = ?
                WHERE task_id = ?
                """,
                (next_status, next_title, next_args, next_result, next_error, now, task_id),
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

    def list_activity_logs(self, session_id: str, limit: int = 100) -> List[Dict[str, Any]]:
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
            "result": json.loads(row["result_json"]) if row["result_json"] else None,
            "error": row["error"],
            "created_at": row["created_at"],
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
