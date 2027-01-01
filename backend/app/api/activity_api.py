"""
Activity Audit Logging API for Sanjeevani.
Provides role-tiered activity access:
- User (Mitra): Personal login/logout, consultation, screening, and wellness timeline.
- ASHA Worker: Field operations, village encounters, offline syncs, and emergency SOS alerts.
- Admin: Full-fidelity system-wide audit trail with multi-filter query capabilities.
"""
import json
import re
from uuid import uuid4
from typing import Dict, Any, List, Optional, Set, Tuple
from datetime import date, datetime, timezone, timedelta
from fastapi import APIRouter, HTTPException, Depends, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import select, func, or_, and_, desc, update

from app.config import settings
from app.schemas.auth_schemas import ActivityLogResponse, ClientActivityRequest
from app.core.auth import get_current_user, get_optional_current_user, require_role
from app.core.alerts_service import record_emergency_alert
from app.core.notification_service import send_emergency_dispatch_alerts
from app.core.emergency_call_service import has_automated_call_provider, trigger_automated_emergency_calls
from app.db import get_db_connection, activity_logs_table, users_table, rows_to_dicts
from app.core.activity_logger import log_activity

router = APIRouter(prefix="/activity", tags=["Activity Audit Trail"])


class EmergencyFamilyContactInput(BaseModel):
    name: str = Field(..., max_length=100)
    phone: str = Field(..., max_length=30)
    relationship: Optional[str] = "family"


class EmergencyDispatchRequest(BaseModel):
    member_id: Optional[str] = Field(None, min_length=1, max_length=100)
    patient_name: Optional[str] = Field(None, max_length=255)
    village: Optional[str] = Field(None, max_length=120)
    reason: Optional[str] = "Emergency SOS triggered"
    source: Optional[str] = "app_sos"
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    family_contacts: List[EmergencyFamilyContactInput] = []


def _clean_indian_mobile(raw_phone: Optional[str]) -> str:
    digits = re.sub(r"[^\d]", "", str(raw_phone or ""))
    if digits.startswith("91") and len(digits) == 12:
        digits = digits[2:]
    elif digits.startswith("0") and len(digits) == 11:
        digits = digits[1:]
    if re.match(r"^[6-9]\d{9}$", digits):
        return digits
    return ""


@router.get("/my")
async def get_my_activity(
    action: Optional[str] = Query(None, description="Filter by action type, e.g., LOGIN, CONSULTATION"),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    user: Dict[str, Any] = Depends(get_current_user)
):
    """
    Returns the personal activity history for the currently authenticated user.
    """
    with get_db_connection() as conn:
        conditions = [activity_logs_table.c.user_id == user["id"]]
        if action:
            conditions.append(activity_logs_table.c.action == action.strip().upper())

        count_stmt = select(func.count()).select_from(activity_logs_table).where(and_(*conditions))
        total = conn.execute(count_stmt).scalar() or 0

        query_stmt = (
            select(activity_logs_table)
            .where(and_(*conditions))
            .order_by(desc(activity_logs_table.c.created_at))
            .limit(limit)
            .offset(offset)
        )
        rows = conn.execute(query_stmt).fetchall()
        activities = [ActivityLogResponse(**d) for d in rows_to_dicts(rows)]

        return {
            "total": total,
            "limit": limit,
            "offset": offset,
            "activities": activities,
        }


@router.get("/asha")
async def get_asha_activity(
    village: Optional[str] = Query(None, description="Filter by village"),
    action: Optional[str] = Query(None, description="Filter by action type"),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    user: Dict[str, Any] = Depends(get_current_user)
):
    """
    ASHA Worker activity feed:
    Accessible to ASHA workers and Administrators.
    Returns:
    1. ASHA worker's own logs (login, sync, followups).
    2. Village patient activity (consultations, screenings, emergency SOS) in their assigned area.
    """
    if user["role"] not in ("asha", "admin"):
        raise HTTPException(status_code=403, detail="Keval ASHA karyakarti ya Admin is record ko dekh sakte hain.")

    target_village = (user.get("village") or "").strip()
    if user["role"] == "admin" and village:
        target_village = village.strip()

    with get_db_connection() as conn:
        # ASHA sees their own activities OR activities in their assigned village
        base_or = [activity_logs_table.c.user_id == user["id"]]
        if target_village:
            base_or.append(func.lower(activity_logs_table.c.village) == target_village.lower())

        conditions = [or_(*base_or)]

        if action:
            conditions.append(activity_logs_table.c.action == action.strip().upper())

        count_stmt = select(func.count()).select_from(activity_logs_table).where(and_(*conditions))
        total = conn.execute(count_stmt).scalar() or 0

        query_stmt = (
            select(activity_logs_table)
            .where(and_(*conditions))
            .order_by(desc(activity_logs_table.c.created_at))
            .limit(limit)
            .offset(offset)
        )
        rows = conn.execute(query_stmt).fetchall()
        activities = [ActivityLogResponse(**d) for d in rows_to_dicts(rows)]

        return {
            "total": total,
            "village_filter": target_village or "all",
            "limit": limit,
            "offset": offset,
            "activities": activities,
        }


@router.get("/admin")
async def get_admin_audit_trail(
    role: Optional[str] = Query(None, description="Filter by user role (patient, asha, admin)"),
    action: Optional[str] = Query(None, description="Filter by action"),
    village: Optional[str] = Query(None, description="Filter by village"),
    search: Optional[str] = Query(None, description="Search by username, description, or IP"),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    admin: Dict[str, Any] = Depends(require_role("admin"))
):
    """
    Admin-only: Full system-wide audit trail with comprehensive filtering and analytics.
    """
    with get_db_connection() as conn:
        conditions = []

        if role and role.strip() and role.strip().lower() != "all":
            conditions.append(func.lower(activity_logs_table.c.user_role) == role.strip().lower())

        if action and action.strip() and action.strip().lower() != "all":
            conditions.append(activity_logs_table.c.action == action.strip().upper())

        if village and village.strip() and village.strip().lower() != "all":
            conditions.append(func.lower(activity_logs_table.c.village) == village.strip().lower())

        if search and search.strip():
            term = f"%{search.strip().lower()}%"
            conditions.append(
                or_(
                    func.lower(activity_logs_table.c.user_name).like(term),
                    func.lower(activity_logs_table.c.description).like(term),
                    func.lower(activity_logs_table.c.ip_address).like(term),
                )
            )

        where_clause = and_(*conditions) if conditions else None

        # Total count matching filters
        count_stmt = select(func.count()).select_from(activity_logs_table)
        if where_clause is not None:
            count_stmt = count_stmt.where(where_clause)
        total = conn.execute(count_stmt).scalar() or 0

        # Paginated results
        query_stmt = select(activity_logs_table)
        if where_clause is not None:
            query_stmt = query_stmt.where(where_clause)
        query_stmt = query_stmt.order_by(desc(activity_logs_table.c.created_at)).limit(limit).offset(offset)

        rows = conn.execute(query_stmt).fetchall()
        activities = [ActivityLogResponse(**d) for d in rows_to_dicts(rows)]

        # Action breakdown for dashboard metrics
        action_breakdown_stmt = (
            select(activity_logs_table.c.action, func.count().label("cnt"))
            .group_by(activity_logs_table.c.action)
            .order_by(desc("cnt"))
            .limit(8)
        )
        action_counts = {r.action: r.cnt for r in conn.execute(action_breakdown_stmt).fetchall()}

        # Active users in the last 24 hours
        cutoff_24h = datetime.now(timezone.utc) - timedelta(hours=24)
        active_today_stmt = (
            select(func.count(func.distinct(activity_logs_table.c.user_id)))
            .where(
                and_(
                    activity_logs_table.c.created_at >= cutoff_24h,
                    activity_logs_table.c.user_id.is_not(None)
                )
            )
        )
        active_users_24h = conn.execute(active_today_stmt).scalar() or 0

        return {
            "total": total,
            "limit": limit,
            "offset": offset,
            "activities": activities,
            "metrics": {
                "action_counts": action_counts,
                "active_users_24h": active_users_24h,
            }
        }


@router.post("/log")
async def record_client_activity(
    request: Request,
    req: ClientActivityRequest,
    user: Dict[str, Any] = Depends(get_current_user)
):
    """
    Secure client-side event tracking (Wellness sessions, eye screenings, SOS, offline syncs).
    """
    client_ip = request.client.host if request.client else None
    success = log_activity(
        action=req.action,
        user_id=user["id"],
        user_name=user["name"],
        user_role=user["role"],
        description=req.description or f"Client event: {req.action}",
        village=user.get("village", ""),
        ip_address=client_ip,
        metadata=req.metadata,
    )
    return {"success": success, "action": req.action}


@router.get("/emergency-config")
async def get_emergency_call_config():
    """
    Returns active emergency call routing settings.
    In safe demo mode (EMERGENCY_BLOCK_REAL_108=True), routes emergency helpline calls
    to EMERGENCY_DEMO_PHONE (8191980879) instead of live 108.
    """
    demo_digits = _clean_indian_mobile(settings.EMERGENCY_DEMO_PHONE) or "8191980879"
    block_108 = bool(settings.EMERGENCY_BLOCK_REAL_108)
    active_phone = demo_digits if block_108 else "108"
    tel_uri = f"tel:+91{demo_digits}" if block_108 else "tel:108"
    return {
        "block_real_108": block_108,
        "emergency_number": active_phone,
        "formatted_number": f"+91 {demo_digits}" if block_108 else "108",
        "tel_uri": tel_uri,
        "has_automated_caller": has_automated_call_provider(),
        "free_call_note": "Supports automated Webhook/CallMeBot/Plivo voice bridge + free alerts & device dialer.",
    }


@router.post("/emergency-dispatch")
async def dispatch_free_emergency_sos(
    request: Request,
    req: EmergencyDispatchRequest,
    user: Optional[Dict[str, Any]] = Depends(get_optional_current_user),
):
    """
    Logs an emergency SOS alert and builds free call/alert targets:
    - Safe demo helpline (+918191980879 when EMERGENCY_BLOCK_REAL_108 is True; never dials live 108)
    - User's saved emergency contact phone (if set)
    - Any family member contact numbers provided
    Also dispatches free email/ntfy/Telegram alerts if configured.
    """
    demo_digits = _clean_indian_mobile(settings.EMERGENCY_DEMO_PHONE) or "8191980879"
    primary_digits = demo_digits if settings.EMERGENCY_BLOCK_REAL_108 else "108"
    primary_tel = f"tel:+91{demo_digits}" if settings.EMERGENCY_BLOCK_REAL_108 else "tel:108"

    profile = user or {}
    name = req.patient_name if req.patient_name is not None else profile.get("name")
    patient_label = (name or "").strip() or "Unidentified patient"
    village = (req.village if req.village is not None else profile.get("village") or "").strip()

    # Merge user's saved profile emergency contact + family contacts cleanly without duplicates
    seen_phones = set()
    resolved_family = []

    if user and user.get("emergency_contact_phone"):
        ec_digits = _clean_indian_mobile(user.get("emergency_contact_phone"))
        if ec_digits and ec_digits != demo_digits and ec_digits not in seen_phones:
            seen_phones.add(ec_digits)
            resolved_family.append({
                "name": user.get("emergency_contact_name") or "Primary Emergency Contact",
                "relationship": "emergency_contact",
                "phone": ec_digits,
                "tel_uri": f"tel:+91{ec_digits}",
                "whatsapp_url": f"https://wa.me/91{ec_digits}",
            })

    for fc in req.family_contacts or []:
        fc_digits = _clean_indian_mobile(fc.phone)
        if fc_digits and fc_digits != demo_digits and fc_digits not in seen_phones:
            seen_phones.add(fc_digits)
            resolved_family.append({
                "name": fc.name.strip() or "Family Member",
                "relationship": fc.relationship or "family",
                "phone": fc_digits,
                "tel_uri": f"tel:+91{fc_digits}",
                "whatsapp_url": f"https://wa.me/91{fc_digits}",
            })

    loc_text = ""
    if req.latitude is not None and req.longitude is not None:
        loc_text = f"{req.latitude:.4f}, {req.longitude:.4f} (https://maps.google.com/?q={req.latitude:.4f},{req.longitude:.4f})"

    alert_id = record_emergency_alert(
        conversation_id=f"sos-{uuid4().hex}",
        user_id=user.get("id") if user else None,
        patient_name=patient_label,
        member_id=req.member_id,
        source="demo" if settings.EMERGENCY_BLOCK_REAL_108 else "sos",
        village=village,
        phone=profile.get("phone"),
        symptoms=req.reason or "Manual Emergency SOS Dispatch",
        clinical_flags=[req.source or "sos_button", "demo" if settings.EMERGENCY_BLOCK_REAL_108 else "manual"],
        tier="Red",
    )

    if user:
        client_ip = request.client.host if request.client else None
        log_activity(
            action="EMERGENCY_SOS",
            user_id=user["id"],
            user_name=user["name"],
            user_role=user["role"],
            description=f"Safe SOS triggered -> +91{primary_digits} (+ {len(resolved_family)} family contacts)",
            village=village,
            ip_address=client_ip,
            metadata={"source": req.source, "family_contacts_count": len(resolved_family), "alert_id": alert_id},
        )

    notif_res = send_emergency_dispatch_alerts(
        patient_name=patient_label,
        primary_call_phone=primary_digits,
        family_contacts=resolved_family,
        reason=req.reason or "Emergency SOS triggered",
        location_text=loc_text,
        recipient_email=(user.get("email") if user else "") or "",
    )

    automation_res = trigger_automated_emergency_calls(
        patient_name=patient_label,
        primary_phone=primary_digits,
        family_contacts=resolved_family,
        reason=req.reason or "Emergency SOS triggered",
        location_text=loc_text,
    )

    return {
        "success": alert_id is not None,
        "alert_id": alert_id,
        "block_real_108": bool(settings.EMERGENCY_BLOCK_REAL_108),
        "primary_call": {
            "label": "Sanjeevani Demo Emergency Helpline (Safe Mode)" if settings.EMERGENCY_BLOCK_REAL_108 else "108 Emergency",
            "phone": primary_digits,
            "tel_uri": primary_tel,
        },
        "family_contacts": resolved_family,
        "free_notification_channels": notif_res.get("channels", []),
        "automated_call": automation_res,
    }


@router.get("/emergency-updates")
def list_emergency_updates(member_id: str = Query(..., min_length=1, max_length=100),
                           user: Dict[str, Any] = Depends(get_current_user)):
    from app.core.alerts_service import patient_updates
    return patient_updates(user["id"], member_id)


@router.get("/emergency-dispatch/{alert_id}")
def emergency_status(alert_id: int, user: Dict[str, Any] = Depends(get_current_user)):
    """Return only the reporting account's status, without contact or staff details."""
    from app.db.schema import emergency_alerts_table as alerts, alert_events_table as events

    with get_db_connection() as conn:
        row = conn.execute(select(alerts.c.acknowledged).where(
            alerts.c.id == alert_id, alerts.c.user_id == user["id"]
        )).first()
        if not row:
            raise HTTPException(404, "Alert not found.")
        last = conn.execute(select(events.c.status).where(
            events.c.alert_id == alert_id).order_by(events.c.step.desc()).limit(1)).first()
    return {"status": last.status if last else "acknowledged" if row.acknowledged else "pending"}


_IST_TZ = timezone(timedelta(hours=5, minutes=30))
_DAY_NAMES_EN = ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")
_DAY_NAMES_HI = ("सोम", "मंगल", "बुध", "गुरु", "शुक्र", "शनि", "रवि")


class DailyCheckinRequest(BaseModel):
    client_date: Optional[str] = Field(None, max_length=20)
    event_type: str = Field("wellness", max_length=40)
    delta_minutes: int = Field(0, ge=0, le=240)
    delta_asanas: int = Field(0, ge=0, le=50)
    delta_breaths: int = Field(0, ge=0, le=500)
    delta_sessions: int = Field(0, ge=0, le=50)
    water_glasses: Optional[int] = Field(None, ge=0, le=16)
    mood: Optional[str] = Field(None, max_length=30)
    remedy_id: Optional[str] = Field(None, max_length=80)
    remedy_completed: Optional[bool] = None
    log_event: bool = False
    note: Optional[str] = Field(None, max_length=160)


def _resolve_local_date(client_date: Optional[str]) -> date:
    if client_date:
        cleaned = str(client_date).strip()[:10]
        try:
            return date.fromisoformat(cleaned)
        except ValueError:
            pass
    return datetime.now(_IST_TZ).date()


def _parse_settings_blob(raw_json: Optional[str]) -> Dict[str, Any]:
    if not raw_json:
        return {}
    try:
        parsed = json.loads(raw_json)
        return parsed if isinstance(parsed, dict) else {}
    except Exception:
        return {}


def _compute_streak(active_dates: Set[str], today: date) -> int:
    """Count consecutive days up to today (or yesterday if today not logged yet)."""
    today_str = today.isoformat()
    yesterday_str = (today - timedelta(days=1)).isoformat()
    if today_str in active_dates:
        cursor = today
    elif yesterday_str in active_dates:
        cursor = today - timedelta(days=1)
    else:
        return 0

    streak = 0
    while cursor.isoformat() in active_dates:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


def _build_last7_days(daily_history: Dict[str, Any], active_dates: Set[str], today: date) -> List[Dict[str, Any]]:
    days: List[Dict[str, Any]] = []
    for offset in range(6, -1, -1):
        d = today - timedelta(days=offset)
        d_str = d.isoformat()
        rec = daily_history.get(d_str) if isinstance(daily_history.get(d_str), dict) else {}
        wd = d.weekday()
        days.append({
            "date": d_str,
            "dayShortEn": _DAY_NAMES_EN[wd],
            "dayShortHi": _DAY_NAMES_HI[wd],
            "isToday": offset == 0,
            "active": d_str in active_dates,
            "minutes": int(rec.get("minutes", 0) or 0),
            "breathCycles": int(rec.get("breathCycles", 0) or 0),
            "asanas": int(rec.get("asanas", 0) or 0),
            "waterGlasses": int(rec.get("waterGlasses", 0) or 0),
            "sessions": int(rec.get("sessions", 0) or 0),
            "remediesDone": int(rec.get("remediesDone", 0) or 0),
        })
    return days


def _normalize_daily_state(
    settings_json_raw: Optional[str],
    today: date,
    extra_active_dates: Optional[Set[str]] = None,
) -> Tuple[Dict[str, Any], Dict[str, Any]]:
    """Roll over daily counters at midnight and compute live streak from persisted activeDates."""
    today_str = today.isoformat()
    settings_blob = _parse_settings_blob(settings_json_raw)
    raw_tracker = settings_blob.get("wellness_tracker")
    tracker = dict(raw_tracker) if isinstance(raw_tracker, dict) else {}

    cutoff_str = (today - timedelta(days=90)).isoformat()
    raw_history = tracker.get("dailyHistory") if isinstance(tracker.get("dailyHistory"), dict) else {}
    daily_history: Dict[str, Dict[str, Any]] = {}
    for k, v in raw_history.items():
        if isinstance(k, str) and len(k) == 10 and k >= cutoff_str and isinstance(v, dict):
            daily_history[k] = dict(v)

    active_dates: Set[str] = {
        str(d)
        for d in (tracker.get("activeDates") or [])
        if isinstance(d, str) and len(d) == 10 and d >= cutoff_str
    }
    if extra_active_dates:
        active_dates.update(d for d in extra_active_dates if d >= cutoff_str)

    # Ensure today's daily history entry matches stored day or resets cleanly for a new day
    is_same_day = tracker.get("date") == today_str
    today_rec = dict(daily_history.get(today_str) or {})

    mindful_today = int(tracker.get("mindfulMinutesToday", 0) or 0) if is_same_day else int(today_rec.get("minutes", 0) or 0)
    asanas_today = int(tracker.get("asanasCompletedToday", 0) or 0) if is_same_day else int(today_rec.get("asanas", 0) or 0)
    breaths_today = int(tracker.get("breathCyclesToday", 0) or 0) if is_same_day else int(today_rec.get("breathCycles", 0) or 0)
    water_today = int(tracker.get("waterGlassesToday", 0) or 0) if is_same_day else int(today_rec.get("waterGlasses", 0) or 0)

    # Normalize daily_remedies for today so yesterday's checkmarks reset cleanly at midnight
    raw_remedies = settings_blob.get("daily_remedies")
    normalized_remedies: List[Dict[str, Any]] = []
    remedies_done_today = 0
    if isinstance(raw_remedies, list):
        for rem in raw_remedies:
            if not isinstance(rem, dict):
                continue
            item = dict(rem)
            done_today = bool(item.get("completed") and item.get("completedDate") == today_str)
            item["completed"] = done_today
            if done_today:
                remedies_done_today += 1
            normalized_remedies.append(item)

    today_rec.update({
        "minutes": mindful_today,
        "asanas": asanas_today,
        "breathCycles": breaths_today,
        "waterGlasses": water_today,
        "remediesDone": max(int(today_rec.get("remediesDone", 0) or 0), remedies_done_today),
    })
    if any(today_rec.get(f, 0) > 0 for f in ("minutes", "asanas", "breathCycles", "sessions", "remediesDone")) or water_today > 0:
        daily_history[today_str] = today_rec

    mood_logs = dict(settings_blob.get("mood_logs") or {}) if isinstance(settings_blob.get("mood_logs"), dict) else {}
    mood_logs = {k: v for k, v in mood_logs.items() if isinstance(k, str) and len(k) == 10 and k >= cutoff_str}
    today_mood = mood_logs.get(today_str)

    streak_days = _compute_streak(active_dates, today)
    total_sessions = int(tracker.get("totalSessions", 0) or 0)
    last_7_days = _build_last7_days(daily_history, active_dates, today)

    normalized_tracker = {
        "version": 2,
        "date": today_str,
        "mindfulMinutesToday": mindful_today,
        "asanasCompletedToday": asanas_today,
        "breathCyclesToday": breaths_today,
        "waterGlassesToday": water_today,
        "totalSessions": total_sessions,
        "streakDays": streak_days,
        "activeDates": sorted(active_dates),
        "dailyHistory": daily_history,
        "updatedAt": tracker.get("updatedAt"),
    }

    settings_blob["wellness_tracker"] = normalized_tracker
    settings_blob["mood_logs"] = mood_logs
    if isinstance(raw_remedies, list):
        settings_blob["daily_remedies"] = normalized_remedies

    public_state = {
        **normalized_tracker,
        "last7Days": last_7_days,
        "todayMood": today_mood,
        "dailyRemedies": normalized_remedies if isinstance(raw_remedies, list) else None,
        "remediesDoneToday": remedies_done_today,
    }
    return public_state, settings_blob


@router.get("/daily-state")
async def get_daily_wellness_state(
    client_date: Optional[str] = Query(None, description="Client local calendar date YYYY-MM-DD"),
    user: Dict[str, Any] = Depends(get_current_user),
):
    """
    Returns user's date-normalized daily wellness progress, streak days, 7-day consistency,
    today's mood check-in, and date-aware remedy checklist status from PostgreSQL/SQLite.
    """
    today = _resolve_local_date(client_date)
    cutoff_dt = datetime.now(timezone.utc) - timedelta(days=90)

    with get_db_connection() as conn:
        user_row = conn.execute(
            select(users_table.c.settings_json).where(users_table.c.id == user["id"])
        ).fetchone()
        raw_settings = user_row[0] if user_row else user.get("settings_json")

        # Include genuine active dates from recorded wellness/consultation/screening timeline
        act_rows = conn.execute(
            select(activity_logs_table.c.created_at)
            .where(
                and_(
                    activity_logs_table.c.user_id == user["id"],
                    activity_logs_table.c.action.in_(["WELLNESS", "CONSULTATION", "SCREENING"]),
                    activity_logs_table.c.created_at >= cutoff_dt,
                )
            )
            .limit(300)
        ).fetchall()

    extra_dates: Set[str] = set()
    for row in act_rows:
        dt = row[0]
        if isinstance(dt, datetime):
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            extra_dates.add(dt.astimezone(_IST_TZ).date().isoformat())

    public_state, _ = _normalize_daily_state(raw_settings, today, extra_active_dates=extra_dates)
    return public_state


@router.post("/daily-checkin")
async def record_daily_wellness_checkin(
    request: Request,
    req: DailyCheckinRequest,
    user: Dict[str, Any] = Depends(get_current_user),
):
    """
    Atomically persists a daily wellness practice, hydration log, remedy check-in, or mood check-in
    in PostgreSQL/SQLite, recalculating consecutive daily streak cleanly.
    """
    today = _resolve_local_date(req.client_date)
    today_str = today.isoformat()

    with get_db_connection() as conn:
        user_row = conn.execute(
            select(users_table.c.settings_json).where(users_table.c.id == user["id"])
        ).fetchone()
        raw_settings = user_row[0] if user_row else user.get("settings_json")

        state, settings_blob = _normalize_daily_state(raw_settings, today)
        tracker = settings_blob["wellness_tracker"]
        daily_history = tracker["dailyHistory"]
        today_rec = dict(daily_history.get(today_str) or {})
        active_dates = set(tracker.get("activeDates") or [])

        changed_activity = False
        if req.delta_minutes > 0:
            tracker["mindfulMinutesToday"] += req.delta_minutes
            today_rec["minutes"] = tracker["mindfulMinutesToday"]
            changed_activity = True
        if req.delta_asanas > 0:
            tracker["asanasCompletedToday"] += req.delta_asanas
            today_rec["asanas"] = tracker["asanasCompletedToday"]
            changed_activity = True
        if req.delta_breaths > 0:
            tracker["breathCyclesToday"] += req.delta_breaths
            today_rec["breathCycles"] = tracker["breathCyclesToday"]
            changed_activity = True
        if req.delta_sessions > 0:
            tracker["totalSessions"] += req.delta_sessions
            today_rec["sessions"] = int(today_rec.get("sessions", 0) or 0) + req.delta_sessions
            changed_activity = True

        if req.water_glasses is not None:
            prev_water = tracker["waterGlassesToday"]
            tracker["waterGlassesToday"] = req.water_glasses
            today_rec["waterGlasses"] = req.water_glasses
            if req.water_glasses > prev_water:
                changed_activity = True

        if req.mood is not None and req.mood.strip():
            mood_val = req.mood.strip().lower()
            settings_blob["mood_logs"][today_str] = mood_val
            changed_activity = True

        if req.remedy_id:
            if isinstance(settings_blob.get("daily_remedies"), list):
                matched_remedy = False
                for rem in settings_blob["daily_remedies"]:
                    if isinstance(rem, dict) and rem.get("id") == req.remedy_id:
                        matched_remedy = True
                        completed_val = bool(req.remedy_completed) if req.remedy_completed is not None else (not bool(rem.get("completed")))
                        rem["completed"] = completed_val
                        rem["completedDate"] = today_str if completed_val else None
                        if completed_val:
                            changed_activity = True
                done_count = sum(1 for r in settings_blob["daily_remedies"] if isinstance(r, dict) and r.get("completed") and r.get("completedDate") == today_str)
                today_rec["remediesDone"] = done_count
                if not matched_remedy and req.remedy_completed:
                    today_rec["remediesDone"] = int(today_rec.get("remediesDone", 0) or 0) + 1
                    changed_activity = True
            elif req.remedy_completed:
                today_rec["remediesDone"] = int(today_rec.get("remediesDone", 0) or 0) + 1
                changed_activity = True

        has_today_metrics = any(
            int(today_rec.get(k, 0) or 0) > 0
            for k in ("minutes", "asanas", "breathCycles", "waterGlasses", "sessions", "remediesDone")
        ) or bool(settings_blob.get("mood_logs", {}).get(today_str))

        if changed_activity or has_today_metrics:
            active_dates.add(today_str)
        elif req.water_glasses == 0:
            active_dates.discard(today_str)

        daily_history[today_str] = today_rec
        tracker["activeDates"] = sorted(active_dates)
        tracker["streakDays"] = _compute_streak(active_dates, today)
        tracker["updatedAt"] = datetime.now(timezone.utc).isoformat()
        settings_blob["wellness_tracker"] = tracker

        conn.execute(
            update(users_table)
            .where(users_table.c.id == user["id"])
            .values(settings_json=json.dumps(settings_blob, ensure_ascii=False))
        )

    if req.log_event:
        client_ip = request.client.host if request and request.client else None
        log_activity(
            action="WELLNESS",
            user_id=user["id"],
            user_name=user["name"],
            user_role=user["role"],
            description=req.note or f"Daily {req.event_type} wellness check-in",
            village=user.get("village", ""),
            ip_address=client_ip,
            metadata={"event_type": req.event_type, "date": today_str},
        )

    final_state, _ = _normalize_daily_state(json.dumps(settings_blob, ensure_ascii=False), today)
    return final_state
