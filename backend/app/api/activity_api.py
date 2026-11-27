"""
Activity Audit Logging API for Sanjeevani.
Provides role-tiered activity access:
- User (Mitra): Personal login/logout, consultation, screening, and wellness timeline.
- ASHA Worker: Field operations, village encounters, offline syncs, and emergency SOS alerts.
- Admin: Full-fidelity system-wide audit trail with multi-filter query capabilities.
"""
import re
from typing import Dict, Any, List, Optional
from datetime import datetime, timezone, timedelta
from fastapi import APIRouter, HTTPException, Depends, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import select, func, or_, and_, desc

from app.config import settings
from app.schemas.auth_schemas import ActivityLogResponse, ClientActivityRequest
from app.core.auth import get_current_user, get_optional_current_user, require_role
from app.core.alerts_service import record_emergency_alert
from app.core.notification_service import send_emergency_dispatch_alerts
from app.core.emergency_call_service import has_automated_call_provider, trigger_automated_emergency_calls
from app.db import get_db_connection, activity_logs_table, rows_to_dicts
from app.core.activity_logger import log_activity

router = APIRouter(prefix="/activity", tags=["Activity Audit Trail"])


class EmergencyFamilyContactInput(BaseModel):
    name: str = Field(..., max_length=100)
    phone: str = Field(..., max_length=30)
    relationship: Optional[str] = "family"


class EmergencyDispatchRequest(BaseModel):
    patient_name: Optional[str] = None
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

    target_village = (village or user.get("village") or "").strip()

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

    patient_label = (req.patient_name or (user.get("name") if user else None) or "Guest Citizen").strip()
    village = (user.get("village") if user else None) or "Chamoli"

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
        conversation_id=f"sos-{int(datetime.now(timezone.utc).timestamp())}",
        user_id=user.get("id") if user else None,
        patient_name=patient_label,
        village=village,
        phone=user.get("phone") if user else primary_digits,
        symptoms=req.reason or "Manual Emergency SOS Dispatch",
        clinical_flags=[req.source or "sos_button", f"demo_target:+91{primary_digits}"],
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
        "success": True,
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
