"""
Live User Notification Schedules & Free Mobile Push Preferences API.
Supports four customizable reminder categories:
  - medicine: Dosage & home remedy reminders at user-chosen times
  - yoga: Daily yoga & stretching sessions
  - meditation: Pranayama & meditation reminders
  - followup: Timed health check-ins regarding previous consultation queries

Persists schedules in PostgreSQL/SQLite and supports optional zero-cost
background delivery via ntfy.sh (in addition to browser Service Worker alerts).
"""
import json
import re
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import and_, select

from app.config import settings
from app.core.auth import get_current_user, get_optional_current_user
from app.core.logger import logger
from app.core.notification_service import send_ntfy_push
from app.db import (
    get_db_connection,
    notification_schedules_table,
    row_to_dict,
    rows_to_dicts,
    user_notification_prefs_table,
)

router = APIRouter(prefix="/notifications", tags=["Notifications & Reminders"])

VALID_CATEGORIES = {"medicine", "yoga", "meditation", "followup"}
VALID_KINDS = {"daily", "once"}
VALID_STATUSES = {"active", "paused", "completed", "dismissed"}
VALID_ACTIONS = {"taken", "done", "snooze", "better", "same", "worse", "dismiss"}
TIME_RE = re.compile(r"^([01]\d|2[0-3]):([0-5]\d)$")
NTFY_TOPIC_RE = re.compile(r"^[a-zA-Z0-9_-]{4,120}$")
DAILY_DUE_GRACE_MINUTES = 30
ONCE_DUE_GRACE_HOURS = 6


def _utc_now_naive() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _coerce_utc_naive(value: Any) -> Optional[datetime]:
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.astimezone(timezone.utc).replace(tzinfo=None) if value.tzinfo else value
    try:
        return _parse_iso_to_utc_naive(str(value))
    except Exception:
        return None


def _iso_utc(dt: Any) -> Optional[str]:
    parsed = _coerce_utc_naive(dt)
    if parsed is None:
        return None
    return parsed.strftime("%Y-%m-%dT%H:%M:%SZ")


def _parse_iso_to_utc_naive(value: Optional[str]) -> Optional[datetime]:
    if not value:
        return None
    raw = str(value).strip()
    if raw.endswith("Z"):
        raw = raw[:-1] + "+00:00"
    dt = datetime.fromisoformat(raw)
    if dt.tzinfo is not None:
        dt = dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


def _parse_hhmm(value: Optional[str]) -> Optional[tuple[int, int]]:
    if not value:
        return None
    m = TIME_RE.match(value.strip())
    if not m:
        raise HTTPException(status_code=422, detail="time_of_day must be in HH:MM 24-hour format (e.g. 08:30)")
    return int(m.group(1)), int(m.group(2))


def _compute_next_due_utc(
    *,
    schedule_kind: str,
    time_of_day: Optional[str] = None,
    timezone_offset_minutes: int = 330,
    explicit_next_due_at: Optional[str] = None,
    delay_minutes: Optional[int] = None,
    now_utc: Optional[datetime] = None,
    force_tomorrow: bool = False,
) -> datetime:
    now = now_utc or _utc_now_naive()

    if explicit_next_due_at and not force_tomorrow:
        try:
            parsed = _parse_iso_to_utc_naive(explicit_next_due_at)
            if parsed:
                return parsed
        except ValueError:
            raise HTTPException(status_code=422, detail="Invalid next_due_at ISO timestamp")

    if delay_minutes is not None and not force_tomorrow:
        clamped = max(1, min(int(delay_minutes), 60 * 24 * 60))
        return now + timedelta(minutes=clamped)

    hhmm = _parse_hhmm(time_of_day)
    if hhmm:
        hh, mm = hhmm
        local_now = now + timedelta(minutes=timezone_offset_minutes)
        local_target = local_now.replace(hour=hh, minute=mm, second=0, microsecond=0)
        if force_tomorrow:
            local_target = local_now + timedelta(days=1)
            local_target = local_target.replace(hour=hh, minute=mm, second=0, microsecond=0)
        elif local_target <= local_now:
            local_target += timedelta(days=1)
        return local_target - timedelta(minutes=timezone_offset_minutes)

    if force_tomorrow:
        return now + timedelta(days=1)
    if schedule_kind == "once":
        return now + timedelta(hours=24)
    return now + timedelta(hours=12)


def _is_schedule_due(row: Dict[str, Any], now_utc: datetime) -> bool:
    """
    A schedule is due only when active, past next_due_at, and still inside its active window
    (30 min for daily tasks, 6 hours for one-time follow-ups) so missed old reminders do not
    re-fire hours later when the user opens the app.
    """
    if row.get("status") != "active":
        return False
    next_due = _coerce_utc_naive(row.get("next_due_at"))
    if next_due is None or next_due > now_utc:
        return False
    kind = (row.get("schedule_kind") or "daily").strip().lower()
    grace = timedelta(minutes=DAILY_DUE_GRACE_MINUTES) if kind == "daily" else timedelta(hours=ONCE_DUE_GRACE_HOURS)
    return now_utc <= next_due + grace


def _roll_forward_stale_daily_rows(conn, rows: List[Dict[str, Any]], now_utc: datetime) -> List[Dict[str, Any]]:
    """
    Advances any active daily schedule whose due window has already elapsed (> 30 min past next_due_at)
    to its next upcoming occurrence so stale past-due tasks never linger or fire out-of-window.
    """
    grace = timedelta(minutes=DAILY_DUE_GRACE_MINUTES)
    updated_rows: List[Dict[str, Any]] = []
    for row in rows:
        if row.get("status") == "active" and (row.get("schedule_kind") or "daily").strip().lower() == "daily":
            next_due = _coerce_utc_naive(row.get("next_due_at"))
            if next_due is None or next_due + grace < now_utc:
                tz_offset = row.get("timezone_offset_minutes")
                if tz_offset is None:
                    tz_offset = 330
                new_due = _compute_next_due_utc(
                    schedule_kind="daily",
                    time_of_day=row.get("time_of_day"),
                    timezone_offset_minutes=int(tz_offset),
                    now_utc=now_utc,
                    force_tomorrow=False,
                )
                conn.execute(
                    notification_schedules_table.update()
                    .where(notification_schedules_table.c.id == row["id"])
                    .values(next_due_at=new_due, updated_at=now_utc)
                )
                row = dict(row)
                row["next_due_at"] = new_due
                row["updated_at"] = now_utc
        updated_rows.append(row)
    return updated_rows


def _is_in_quiet_hours(pref: Optional[Dict[str, Any]], now_utc: datetime) -> bool:
    """Returns True if the user's local time falls inside configured quiet_start..quiet_end."""
    if not pref:
        return False
    q_start = (pref.get("quiet_start") or "").strip()
    q_end = (pref.get("quiet_end") or "").strip()
    if not q_start or not q_end:
        return False
    try:
        sh, sm = _parse_hhmm(q_start)
        eh, em = _parse_hhmm(q_end)
    except HTTPException:
        return False
    tz_offset = pref.get("timezone_offset_minutes")
    offset = int(tz_offset) if tz_offset is not None else 330
    local_now = now_utc + timedelta(minutes=offset)
    cur_min = local_now.hour * 60 + local_now.minute
    start_min = sh * 60 + sm
    end_min = eh * 60 + em
    if start_min == end_min:
        return False
    if start_min < end_min:
        return start_min <= cur_min < end_min
    return cur_min >= start_min or cur_min < end_min


def _serialize_schedule(row: Dict[str, Any], now_utc: Optional[datetime] = None) -> Dict[str, Any]:
    now = now_utc or _utc_now_naive()
    meta: Dict[str, Any] = {}
    if row.get("meta_json"):
        try:
            meta = json.loads(row["meta_json"]) or {}
        except Exception:
            meta = {}
    next_due = _coerce_utc_naive(row.get("next_due_at"))
    due_now = _is_schedule_due(row, now)
    return {
        "id": row["id"],
        "user_id": row["user_id"],
        "client_uid": row.get("client_uid"),
        "category": row["category"],
        "title": row["title"],
        "body": row["body"],
        "schedule_kind": row["schedule_kind"],
        "time_of_day": row.get("time_of_day"),
        "timezone_offset_minutes": row.get("timezone_offset_minutes", 330),
        "next_due_at": _iso_utc(next_due),
        "last_notified_at": _iso_utc(row.get("last_notified_at")),
        "last_acked_at": _iso_utc(row.get("last_acked_at")),
        "status": row["status"],
        "due_now": due_now,
        "target_url": row.get("target_url"),
        "meta": meta,
        "created_at": _iso_utc(row.get("created_at")),
        "updated_at": _iso_utc(row.get("updated_at")),
    }


def _category_defaults(category: str) -> tuple[str, str]:
    return {
        "medicine": ("/mitra?tab=remedies", "pill,green_heart"),
        "yoga": ("/mitra/wellness/yoga", "lotus_position,sun_with_face"),
        "meditation": ("/mitra/wellness/dhyan", "om,sparkles"),
        "followup": ("/mitra/chat", "stethoscope,speech_balloon"),
    }.get(category, ("/mitra", "bell"))


class ScheduleCreateRequest(BaseModel):
    client_uid: Optional[str] = Field(None, max_length=120)
    category: str = Field(..., description="medicine | yoga | meditation | followup")
    title: str = Field(..., min_length=1, max_length=255)
    body: str = Field(..., min_length=1, max_length=1000)
    schedule_kind: str = Field("daily", description="daily | once")
    time_of_day: Optional[str] = Field(None, description="HH:MM in user local timezone")
    timezone_offset_minutes: int = Field(330, ge=-720, le=840, description="Minutes EAST of UTC (IST=+330)")
    next_due_at: Optional[str] = None
    delay_minutes: Optional[int] = Field(None, ge=1, le=60 * 24 * 60)
    status: Optional[str] = "active"
    target_url: Optional[str] = Field(None, max_length=255)
    meta: Optional[Dict[str, Any]] = None


class ScheduleUpdateRequest(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=255)
    body: Optional[str] = Field(None, min_length=1, max_length=1000)
    schedule_kind: Optional[str] = None
    time_of_day: Optional[str] = None
    timezone_offset_minutes: Optional[int] = Field(None, ge=-720, le=840)
    next_due_at: Optional[str] = None
    delay_minutes: Optional[int] = Field(None, ge=1, le=60 * 24 * 60)
    status: Optional[str] = None
    target_url: Optional[str] = Field(None, max_length=255)
    meta: Optional[Dict[str, Any]] = None


class ScheduleAckRequest(BaseModel):
    action: str = Field("done", description="taken | done | snooze | better | same | worse | dismiss")
    snooze_minutes: Optional[int] = Field(30, ge=5, le=1440)
    timezone_offset_minutes: Optional[int] = Field(None, ge=-720, le=840)
    note: Optional[str] = Field(None, max_length=300)


class ScheduleSyncRequest(BaseModel):
    schedules: List[ScheduleCreateRequest] = Field(default_factory=list)
    timezone_offset_minutes: int = Field(330, ge=-720, le=840)


class NotificationPrefsRequest(BaseModel):
    ntfy_topic: Optional[str] = Field(None, max_length=160)
    push_enabled: Optional[bool] = True
    timezone_offset_minutes: Optional[int] = Field(330, ge=-720, le=840)
    quiet_start: Optional[str] = None
    quiet_end: Optional[str] = None


class TestPushRequest(BaseModel):
    title: Optional[str] = Field("Sanjeevani Test Reminder", max_length=120)
    message: Optional[str] = Field("Live reminder check — your dosage, yoga & health alerts are connected!", max_length=400)


class MarkNotifiedRequest(BaseModel):
    schedule_ids: List[int] = Field(default_factory=list)
    client_uids: List[str] = Field(default_factory=list)


def _validate_category_kind_status(category: str, schedule_kind: str, status: Optional[str]) -> str:
    cat = (category or "").strip().lower()
    if cat not in VALID_CATEGORIES:
        raise HTTPException(status_code=422, detail=f"Invalid category. Expected one of: {sorted(VALID_CATEGORIES)}")
    kind = (schedule_kind or "daily").strip().lower()
    if kind not in VALID_KINDS:
        raise HTTPException(status_code=422, detail=f"Invalid schedule_kind. Expected one of: {sorted(VALID_KINDS)}")
    st = (status or "active").strip().lower()
    if st not in VALID_STATUSES:
        raise HTTPException(status_code=422, detail=f"Invalid status. Expected one of: {sorted(VALID_STATUSES)}")
    return st


def _upsert_schedule_conn(
    conn,
    user_id: int,
    req: ScheduleCreateRequest,
    now_utc: datetime,
    *,
    from_sync: bool = False,
) -> Dict[str, Any]:
    st = _validate_category_kind_status(req.category, req.schedule_kind, req.status)
    cat = req.category.strip().lower()
    kind = req.schedule_kind.strip().lower()
    default_url, _ = _category_defaults(cat)
    explicit_due = req.next_due_at
    if kind == "daily" and explicit_due:
        parsed_explicit = _coerce_utc_naive(explicit_due)
        if parsed_explicit is None or parsed_explicit < now_utc - timedelta(minutes=DAILY_DUE_GRACE_MINUTES):
            # Reject expired timestamps on daily schedules and recompute next valid time_of_day slot
            explicit_due = None

    next_due = _compute_next_due_utc(
        schedule_kind=kind,
        time_of_day=req.time_of_day,
        timezone_offset_minutes=req.timezone_offset_minutes,
        explicit_next_due_at=explicit_due,
        delay_minutes=req.delay_minutes,
        now_utc=now_utc,
    )
    meta_str = json.dumps(req.meta or {}, ensure_ascii=False)
    values = {
        "category": cat,
        "title": req.title.strip(),
        "body": req.body.strip(),
        "schedule_kind": kind,
        "time_of_day": req.time_of_day.strip() if req.time_of_day else None,
        "timezone_offset_minutes": req.timezone_offset_minutes,
        "next_due_at": next_due,
        "status": st,
        "target_url": (req.target_url or default_url).strip(),
        "meta_json": meta_str,
        "updated_at": now_utc,
    }

    if req.client_uid:
        existing = conn.execute(
            select(notification_schedules_table).where(
                and_(
                    notification_schedules_table.c.user_id == user_id,
                    notification_schedules_table.c.client_uid == req.client_uid,
                )
            )
        ).fetchone()
        if existing:
            existing_dict = row_to_dict(existing)
            if from_sync:
                # Never overwrite a server-acknowledged, completed, or newer schedule with stale client cache
                existing_due = _coerce_utc_naive(existing_dict.get("next_due_at"))
                if existing_dict.get("status") in ("completed", "dismissed"):
                    return _serialize_schedule(existing_dict, now_utc)
                if existing_dict.get("last_acked_at") and existing_due and existing_due >= next_due:
                    return _serialize_schedule(existing_dict, now_utc)
            old_due = _coerce_utc_naive(existing_dict.get("next_due_at"))
            if old_due != next_due:
                values["last_notified_at"] = None
            conn.execute(
                notification_schedules_table.update()
                .where(notification_schedules_table.c.id == existing.id)
                .values(**values)
            )
            updated = conn.execute(
                select(notification_schedules_table).where(notification_schedules_table.c.id == existing.id)
            ).fetchone()
            return _serialize_schedule(row_to_dict(updated), now_utc)

    res = conn.execute(
        notification_schedules_table.insert().values(
            user_id=user_id,
            client_uid=req.client_uid,
            created_at=now_utc,
            **values,
        )
    )
    row_id = res.inserted_primary_key[0]
    row = conn.execute(
        select(notification_schedules_table).where(notification_schedules_table.c.id == row_id)
    ).fetchone()
    return _serialize_schedule(row_to_dict(row), now_utc)


@router.get("/schedules")
def list_schedules(
    status: Optional[str] = Query(None, description="Filter by status: active | paused | completed | dismissed"),
    category: Optional[str] = Query(None, description="Filter by category"),
    user: Dict[str, Any] = Depends(get_current_user),
):
    now = _utc_now_naive()
    conditions = [notification_schedules_table.c.user_id == user["id"]]
    if status:
        if status.lower() not in VALID_STATUSES:
            raise HTTPException(status_code=422, detail="Invalid status filter")
        conditions.append(notification_schedules_table.c.status == status.lower())
    if category:
        if category.lower() not in VALID_CATEGORIES:
            raise HTTPException(status_code=422, detail="Invalid category filter")
        conditions.append(notification_schedules_table.c.category == category.lower())

    with get_db_connection() as conn:
        rows = conn.execute(
            select(notification_schedules_table)
            .where(and_(*conditions))
            .order_by(notification_schedules_table.c.next_due_at.asc())
        ).fetchall()
        rolled = _roll_forward_stale_daily_rows(conn, rows_to_dicts(rows), now)
    rolled.sort(key=lambda r: _coerce_utc_naive(r.get("next_due_at")) or now)
    schedules = [_serialize_schedule(r, now) for r in rolled]
    return {"schedules": schedules, "server_time": _iso_utc(now)}


@router.post("/schedules")
def create_or_upsert_schedule(
    req: ScheduleCreateRequest,
    user: Dict[str, Any] = Depends(get_current_user),
):
    now = _utc_now_naive()
    with get_db_connection() as conn:
        item = _upsert_schedule_conn(conn, user["id"], req, now)
    return {"schedule": item}


@router.post("/schedules/sync")
def sync_schedules(
    req: ScheduleSyncRequest,
    user: Dict[str, Any] = Depends(get_current_user),
):
    now = _utc_now_naive()
    with get_db_connection() as conn:
        for item in req.schedules[:50]:
            if item.timezone_offset_minutes is None:
                item.timezone_offset_minutes = req.timezone_offset_minutes
            _upsert_schedule_conn(conn, user["id"], item, now, from_sync=True)
        rows = conn.execute(
            select(notification_schedules_table)
            .where(notification_schedules_table.c.user_id == user["id"])
            .order_by(notification_schedules_table.c.next_due_at.asc())
        ).fetchall()
        rolled = _roll_forward_stale_daily_rows(conn, rows_to_dicts(rows), now)
    rolled.sort(key=lambda r: _coerce_utc_naive(r.get("next_due_at")) or now)
    return {
        "schedules": [_serialize_schedule(r, now) for r in rolled],
        "server_time": _iso_utc(now),
    }


@router.patch("/schedules/{schedule_id}")
def update_schedule(
    schedule_id: int,
    req: ScheduleUpdateRequest,
    user: Dict[str, Any] = Depends(get_current_user),
):
    now = _utc_now_naive()
    with get_db_connection() as conn:
        existing_row = conn.execute(
            select(notification_schedules_table).where(
                and_(
                    notification_schedules_table.c.id == schedule_id,
                    notification_schedules_table.c.user_id == user["id"],
                )
            )
        ).fetchone()
        if not existing_row:
            raise HTTPException(status_code=404, detail="Reminder schedule not found")

        existing = row_to_dict(existing_row)
        updates: Dict[str, Any] = {"updated_at": now}

        if req.title is not None:
            updates["title"] = req.title.strip()
        if req.body is not None:
            updates["body"] = req.body.strip()
        if req.target_url is not None:
            updates["target_url"] = req.target_url.strip()
        if req.schedule_kind is not None:
            kind = req.schedule_kind.strip().lower()
            if kind not in VALID_KINDS:
                raise HTTPException(status_code=422, detail="Invalid schedule_kind")
            updates["schedule_kind"] = kind
        else:
            kind = existing["schedule_kind"]

        if req.status is not None:
            st = req.status.strip().lower()
            if st not in VALID_STATUSES:
                raise HTTPException(status_code=422, detail="Invalid status")
            updates["status"] = st

        tz_offset = req.timezone_offset_minutes if req.timezone_offset_minutes is not None else existing.get("timezone_offset_minutes", 330)
        updates["timezone_offset_minutes"] = tz_offset

        if req.time_of_day is not None:
            _parse_hhmm(req.time_of_day)
            updates["time_of_day"] = req.time_of_day.strip()

        if req.next_due_at is not None or req.delay_minutes is not None or req.time_of_day is not None:
            updates["next_due_at"] = _compute_next_due_utc(
                schedule_kind=kind,
                time_of_day=updates.get("time_of_day", existing.get("time_of_day")),
                timezone_offset_minutes=tz_offset,
                explicit_next_due_at=req.next_due_at,
                delay_minutes=req.delay_minutes,
                now_utc=now,
            )
            updates["last_notified_at"] = None
        elif updates.get("status") == "active" and existing.get("status") != "active":
            existing_due = _coerce_utc_naive(existing.get("next_due_at"))
            grace = timedelta(minutes=DAILY_DUE_GRACE_MINUTES) if kind == "daily" else timedelta(hours=ONCE_DUE_GRACE_HOURS)
            if existing_due is None or existing_due + grace < now:
                updates["next_due_at"] = _compute_next_due_utc(
                    schedule_kind=kind,
                    time_of_day=updates.get("time_of_day", existing.get("time_of_day")),
                    timezone_offset_minutes=tz_offset,
                    now_utc=now,
                )
                updates["last_notified_at"] = None

        if req.meta is not None:
            existing_meta = {}
            if existing.get("meta_json"):
                try:
                    existing_meta = json.loads(existing["meta_json"]) or {}
                except Exception:
                    existing_meta = {}
            existing_meta.update(req.meta)
            updates["meta_json"] = json.dumps(existing_meta, ensure_ascii=False)

        conn.execute(
            notification_schedules_table.update()
            .where(notification_schedules_table.c.id == schedule_id)
            .values(**updates)
        )
        updated = conn.execute(
            select(notification_schedules_table).where(notification_schedules_table.c.id == schedule_id)
        ).fetchone()
    return {"schedule": _serialize_schedule(row_to_dict(updated), now)}


@router.delete("/schedules/{schedule_id}")
def delete_schedule(
    schedule_id: int,
    user: Dict[str, Any] = Depends(get_current_user),
):
    with get_db_connection() as conn:
        res = conn.execute(
            notification_schedules_table.delete().where(
                and_(
                    notification_schedules_table.c.id == schedule_id,
                    notification_schedules_table.c.user_id == user["id"],
                )
            )
        )
        if res.rowcount == 0:
            raise HTTPException(status_code=404, detail="Reminder schedule not found")
    return {"deleted": True, "id": schedule_id}


@router.post("/schedules/{schedule_id}/ack")
def acknowledge_schedule(
    schedule_id: int,
    req: ScheduleAckRequest,
    user: Dict[str, Any] = Depends(get_current_user),
):
    action = (req.action or "done").strip().lower()
    if action not in VALID_ACTIONS:
        raise HTTPException(status_code=422, detail=f"Invalid action. Expected one of: {sorted(VALID_ACTIONS)}")

    now = _utc_now_naive()
    with get_db_connection() as conn:
        row = conn.execute(
            select(notification_schedules_table).where(
                and_(
                    notification_schedules_table.c.id == schedule_id,
                    notification_schedules_table.c.user_id == user["id"],
                )
            )
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Reminder schedule not found")

        item = row_to_dict(row)
        tz_offset = req.timezone_offset_minutes if req.timezone_offset_minutes is not None else item.get("timezone_offset_minutes", 330)
        updates: Dict[str, Any] = {
            "last_acked_at": now,
            "updated_at": now,
        }

        meta = {}
        if item.get("meta_json"):
            try:
                meta = json.loads(item["meta_json"]) or {}
            except Exception:
                meta = {}
        meta["last_action"] = action
        if req.note:
            meta["last_note"] = req.note.strip()
        updates["meta_json"] = json.dumps(meta, ensure_ascii=False)

        if action == "snooze":
            updates["next_due_at"] = now + timedelta(minutes=req.snooze_minutes or 30)
            updates["status"] = "active"
            updates["last_notified_at"] = None
        elif action == "dismiss":
            updates["status"] = "dismissed"
        elif item["schedule_kind"] == "daily" and action in ("taken", "done"):
            updates["next_due_at"] = _compute_next_due_utc(
                schedule_kind="daily",
                time_of_day=item.get("time_of_day"),
                timezone_offset_minutes=tz_offset,
                now_utc=now,
                force_tomorrow=True,
            )
            updates["status"] = "active"
            updates["last_notified_at"] = None
        else:
            updates["status"] = "completed"

        conn.execute(
            notification_schedules_table.update()
            .where(notification_schedules_table.c.id == schedule_id)
            .values(**updates)
        )
        updated = conn.execute(
            select(notification_schedules_table).where(notification_schedules_table.c.id == schedule_id)
        ).fetchone()
    return {"schedule": _serialize_schedule(row_to_dict(updated), now)}


def _sanitize_prefs_row(row: Optional[Dict[str, Any]], user_id: int) -> Dict[str, Any]:
    if not row:
        return {
            "user_id": user_id,
            "ntfy_topic": "",
            "push_enabled": True,
            "timezone_offset_minutes": 330,
            "quiet_start": "",
            "quiet_end": "",
            "ntfy_server": (settings.NTFY_SERVER or "https://ntfy.sh").rstrip("/"),
        }
    return {
        "user_id": row["user_id"],
        "ntfy_topic": row.get("ntfy_topic") or "",
        "push_enabled": bool(row.get("push_enabled", True)),
        "timezone_offset_minutes": row.get("timezone_offset_minutes", 330),
        "quiet_start": row.get("quiet_start") or "",
        "quiet_end": row.get("quiet_end") or "",
        "ntfy_server": (settings.NTFY_SERVER or "https://ntfy.sh").rstrip("/"),
    }


@router.get("/preferences")
def get_preferences(user: Dict[str, Any] = Depends(get_current_user)):
    with get_db_connection() as conn:
        row = conn.execute(
            select(user_notification_prefs_table).where(user_notification_prefs_table.c.user_id == user["id"])
        ).fetchone()
    return _sanitize_prefs_row(row_to_dict(row) if row else None, user["id"])


@router.put("/preferences")
def update_preferences(
    req: NotificationPrefsRequest,
    user: Dict[str, Any] = Depends(get_current_user),
):
    topic = (req.ntfy_topic or "").strip()
    if topic and not NTFY_TOPIC_RE.match(topic):
        raise HTTPException(
            status_code=422,
            detail="ntfy_topic must be 4-120 characters using only letters, numbers, '-' or '_'",
        )
    if req.quiet_start:
        _parse_hhmm(req.quiet_start)
    if req.quiet_end:
        _parse_hhmm(req.quiet_end)

    now = _utc_now_naive()
    with get_db_connection() as conn:
        existing = conn.execute(
            select(user_notification_prefs_table).where(user_notification_prefs_table.c.user_id == user["id"])
        ).fetchone()
        values = {
            "ntfy_topic": topic or None,
            "push_enabled": bool(req.push_enabled if req.push_enabled is not None else True),
            "timezone_offset_minutes": req.timezone_offset_minutes if req.timezone_offset_minutes is not None else 330,
            "quiet_start": req.quiet_start.strip() if req.quiet_start else None,
            "quiet_end": req.quiet_end.strip() if req.quiet_end else None,
            "updated_at": now,
        }
        if existing:
            conn.execute(
                user_notification_prefs_table.update()
                .where(user_notification_prefs_table.c.user_id == user["id"])
                .values(**values)
            )
        else:
            conn.execute(
                user_notification_prefs_table.insert().values(user_id=user["id"], **values)
            )
        saved = conn.execute(
            select(user_notification_prefs_table).where(user_notification_prefs_table.c.user_id == user["id"])
        ).fetchone()
    return _sanitize_prefs_row(row_to_dict(saved), user["id"])


@router.post("/test-push")
def send_test_push(
    req: TestPushRequest,
    user: Dict[str, Any] = Depends(get_current_user),
):
    with get_db_connection() as conn:
        pref_row = conn.execute(
            select(user_notification_prefs_table).where(user_notification_prefs_table.c.user_id == user["id"])
        ).fetchone()
    pref = row_to_dict(pref_row) if pref_row else {}
    topic = (pref.get("ntfy_topic") or "").strip()
    if not topic:
        raise HTTPException(
            status_code=400,
            detail="Set a private ntfy topic in Notification Settings first to send a remote mobile push.",
        )
    delivered = send_ntfy_push(
        topic=topic,
        title=req.title or "Sanjeevani Test Reminder",
        message=req.message or "Live health alerts are connected.",
        tags="heart,bell",
        priority="default",
    )
    return {"ok": delivered, "delivered": delivered, "topic": topic}


@router.post("/schedules/mark-notified")
def mark_schedules_notified(
    req: MarkNotifiedRequest,
    user: Dict[str, Any] = Depends(get_current_user),
):
    """
    Records last_notified_at on due schedules after browser/PWA notification delivery
    so reopening the app on another tab, browser, or device never re-fires the same occurrence.
    """
    now = _utc_now_naive()
    ids = [int(i) for i in (req.schedule_ids or []) if i is not None][:50]
    uids = [str(u).strip() for u in (req.client_uids or []) if u and str(u).strip()][:50]
    if not ids and not uids:
        return {"marked": 0, "checked_at": _iso_utc(now)}

    marked = 0
    with get_db_connection() as conn:
        rows = rows_to_dicts(
            conn.execute(
                select(notification_schedules_table).where(
                    and_(
                        notification_schedules_table.c.user_id == user["id"],
                        notification_schedules_table.c.status == "active",
                    )
                )
            ).fetchall()
        )
        for row in rows:
            if row["id"] in ids or (row.get("client_uid") and row["client_uid"] in uids):
                next_due = _coerce_utc_naive(row.get("next_due_at"))
                if next_due and next_due <= now:
                    conn.execute(
                        notification_schedules_table.update()
                        .where(notification_schedules_table.c.id == row["id"])
                        .values(last_notified_at=now, updated_at=now)
                    )
                    marked += 1
    return {"marked": marked, "checked_at": _iso_utc(now)}


@router.post("/dispatch-due")
def dispatch_due_notifications(
    x_cron_secret: Optional[str] = Header(None, alias="X-Cron-Secret"),
    user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
):
    """
    Dispatches due notifications to users' configured ntfy.sh topics.
    Callable by the logged-in user or by an external free cron using X-Cron-Secret.
    Enforces due grace windows, per-occurrence deduplication, and user quiet hours.
    """
    cron_expected = (settings.JWT_SECRET_KEY or "")[:16]
    is_cron_authorized = bool(x_cron_secret and cron_expected and x_cron_secret == cron_expected)
    if not user and not is_cron_authorized:
        raise HTTPException(status_code=401, detail="Authentication or cron secret required")

    now = _utc_now_naive()
    cooldown_cutoff = now - timedelta(minutes=20)
    sent_count = 0
    skipped_count = 0

    with get_db_connection() as conn:
        conds = [
            notification_schedules_table.c.status == "active",
            notification_schedules_table.c.next_due_at <= now,
        ]
        if not is_cron_authorized and user:
            conds.append(notification_schedules_table.c.user_id == user["id"])

        candidate_rows = rows_to_dicts(
            conn.execute(select(notification_schedules_table).where(and_(*conds))).fetchall()
        )
        due_rows = _roll_forward_stale_daily_rows(conn, candidate_rows, now)
        prefs_rows = rows_to_dicts(conn.execute(select(user_notification_prefs_table)).fetchall())
        prefs_by_user = {p["user_id"]: p for p in prefs_rows}

        for row in due_rows:
            if not _is_schedule_due(row, now):
                skipped_count += 1
                continue

            next_due = _coerce_utc_naive(row.get("next_due_at"))
            last_sent = _coerce_utc_naive(row.get("last_notified_at"))
            if last_sent and ((next_due and last_sent >= next_due) or last_sent > cooldown_cutoff):
                skipped_count += 1
                continue

            pref = prefs_by_user.get(row["user_id"])
            if _is_in_quiet_hours(pref, now):
                skipped_count += 1
                continue

            topic = (pref or {}).get("ntfy_topic") if (pref or {}).get("push_enabled", True) else None
            if not topic:
                skipped_count += 1
                continue

            _, tags = _category_defaults(row["category"])
            try:
                ok = send_ntfy_push(
                    topic=topic,
                    title=row["title"],
                    message=row["body"],
                    tags=tags,
                    priority="high" if row["category"] in ("medicine", "followup") else "default",
                )
            except Exception as exc:
                logger.warning(f"[Notifications] ntfy push failed for schedule {row['id']}: {exc}")
                ok = False

            if ok:
                sent_count += 1
                conn.execute(
                    notification_schedules_table.update()
                    .where(notification_schedules_table.c.id == row["id"])
                    .values(last_notified_at=now, updated_at=now)
                )
            else:
                skipped_count += 1

    return {"sent": sent_count, "skipped": skipped_count, "checked_at": _iso_utc(now)}
