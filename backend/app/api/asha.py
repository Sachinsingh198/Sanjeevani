"""
ASHA Field Worker API: batch synchronization for rural offline-first health encounters.
Migrated to SQLAlchemy Core abstraction layer.
"""
import json
from datetime import date, datetime, timezone
from typing import List, Dict, Any, Optional
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select, insert, func, update
from sqlalchemy.exc import IntegrityError
from app.db.schema import field_visit_dates, field_followups, field_claims, outbreak_actions_table as tasks
from app.db import get_db_connection, patient_encounters_table, row_to_dict, rows_to_dicts
from app.core.auth import require_role

router = APIRouter(prefix="/asha", tags=["ASHA Field Operations"])


class PatientEncounterItem(BaseModel):
    id: str = Field(min_length=1, max_length=80, pattern=r"^[a-zA-Z0-9_-]+$")
    name: str
    village: Optional[str] = ""
    tier: Optional[str] = "Green"
    symptom: Optional[str] = ""
    vitals: Optional[Dict[str, Any]] = None
    synced: Optional[bool] = False
    followedUp: Optional[bool] = False
    createdAt: Optional[datetime] = None
    reviewOn: Optional[date] = None


class SyncBatchRequest(BaseModel):
    encounters: List[PatientEncounterItem] = Field(default_factory=list)


class SyncBatchResponse(BaseModel):
    synced_count: int
    ids: List[str]
    completed_ids: List[str] = Field(default_factory=list)


@router.post("/sync-batch", response_model=SyncBatchResponse)
def sync_batch_encounters(
    req: SyncBatchRequest,
    user: Dict[str, Any] = Depends(require_role("asha", "admin")),
):
    """
    Accepts a list of patient encounter objects from ASHA workers,
    persists them using SQLAlchemy Core, and returns synced IDs.
    """
    if not req.encounters:
        return SyncBatchResponse(synced_count=0, ids=[])

    synced_ids = []
    completed_ids = []
    with get_db_connection() as conn:
        for enc in req.encounters:
            # Namespace opaque client IDs by authenticated worker. Legacy unowned
            # rows remain untouched. Encounter payloads are immutable on replay.
            key = f"worker:{user['id']}:{enc.id}"
            values = dict(name=enc.name.strip(), village=(enc.village or "").strip(),
                          tier=enc.tier or "Green", symptom=(enc.symptom or "").strip(),
                          vitals=json.dumps(enc.vitals or {}, sort_keys=True))
            existing = conn.execute(select(patient_encounters_table).where(
                patient_encounters_table.c.id == key)).mappings().first()
            if existing:
                if any(existing[k] != v for k, v in values.items()):
                    raise HTTPException(409, "Encounter ID already saved with different details")
            else:
                conn.execute(insert(patient_encounters_table).values(id=key, **values))
                if enc.createdAt and enc.createdAt.tzinfo and enc.createdAt <= datetime.now(timezone.utc):
                    conn.execute(insert(field_visit_dates).values(
                        encounter_id=key, visited_at=enc.createdAt.astimezone(timezone.utc).replace(tzinfo=None)))
                if values["tier"].lower() == "red":
                    from app.core.alerts_service import record_emergency_alert
                    alert = record_emergency_alert(
                        conversation_id=f"asha-{key}", user_id=user["id"],
                        patient_name=enc.name, village=enc.village or user.get("village", ""),
                        phone=user.get("phone", ""), symptoms=enc.symptom or "ASHA encounter",
                        clinical_flags=["ASHA_VITALS: " + values["vitals"]], tier="Red", conn=conn)
                    if alert is None:
                        raise HTTPException(503, "Unable to record alert. Retry sync.")
            if enc.followedUp or enc.reviewOn:
                existing_review = conn.execute(select(field_followups).where(
                    field_followups.c.encounter_id == key)).mappings().first()
                if not existing_review:
                    conn.execute(insert(field_followups).values(
                        encounter_id=key,
                        review_on=enc.reviewOn.isoformat() if enc.reviewOn else None,
                        completed_at=func.now() if enc.followedUp else None))
                elif enc.followedUp and not existing_review["completed_at"]:
                    conn.execute(update(field_followups).where(
                        field_followups.c.encounter_id == key, field_followups.c.completed_at.is_(None)
                    ).values(completed_at=func.now()))
                if enc.followedUp:
                    completed_ids.append(enc.id)
            synced_ids.append(enc.id)

    if synced_ids:
        from app.core.activity_logger import log_activity
        log_activity(
            action="ASHA_SYNC",
            user_id=user["id"],
            user_name=user["name"],
            user_role=user["role"],
            description=f"Synced {len(synced_ids)} field encounter(s) from village {user.get('village', 'Unknown')}",
            village=user.get("village", ""),
            metadata={"synced_count": len(synced_ids), "encounter_ids": synced_ids}
        )

    return SyncBatchResponse(synced_count=len(synced_ids), ids=synced_ids, completed_ids=completed_ids)


@router.post("/encounters/sync", response_model=SyncBatchResponse)
def sync_encounters_direct(
    req: SyncBatchRequest,
    user: Dict[str, Any] = Depends(require_role("asha", "admin")),
):
    """Alias for syncing batch encounters from ASHA workers."""
    return sync_batch_encounters(req, user)


@router.get("/alerts")
def get_asha_alerts(
    village: Optional[str] = None,
    open_only: bool = False,
    queue_page: Optional[int] = None,
    only_unacknowledged: bool = True,
    user: Dict[str, Any] = Depends(require_role("asha", "admin")),
):
    """Returns active real-time Red-tier alerts for ASHA workers in their region."""
    from app.core.alerts_service import get_emergency_alerts
    v = village.strip() if (village and village.strip()) else None
    return get_emergency_alerts(queue_page=queue_page, open_only=open_only, village=v, only_unacknowledged=only_unacknowledged, limit=50,
                                worker=user if user["role"] == "asha" else None)


@router.post("/alerts/{alert_id}/acknowledge")
def acknowledge_asha_alert(
    alert_id: int,
    user: Dict[str, Any] = Depends(require_role("asha", "admin")),
):
    """Marks an emergency alert as acknowledged by ASHA worker."""
    from app.core.alerts_service import acknowledge_emergency_alert
    success = acknowledge_emergency_alert(alert_id, actor_id=user["id"], acknowledged_by=f"ASHA: {user.get('name', 'Worker')}",
                                          worker=user if user["role"] == "asha" else None)
    if not success:
        raise HTTPException(status_code=404, detail="Alert not found or already acknowledged.")
    return {"success": True, "alert_id": alert_id, "acknowledged": True}


class AlertOutcome(BaseModel):
    status: str = Field(max_length=32)
    expected_step: int = Field(ge=0)


@router.post("/alerts/{alert_id}/outcome")
def update_outcome(alert_id: int, req: AlertOutcome,
                   user: Dict[str, Any] = Depends(require_role("asha", "admin"))):
    from app.core.alerts_service import record_outcome
    record_outcome(alert_id, req.status, req.expected_step, user)
    return {"success": True, "alert_id": alert_id, "status": req.status}


@router.get("/encounters")
def list_synced_encounters(
    limit: int = 100,
    mine: bool = False,
    user: Dict[str, Any] = Depends(require_role("asha", "admin")),
):
    """
    Returns recent patient encounters synced from ASHA workers in the field.
    """
    with get_db_connection() as conn:
        stmt = (
            select(patient_encounters_table, field_followups.c.completed_at, field_followups.c.review_on,
                   field_visit_dates.c.visited_at)
            .outerjoin(field_visit_dates, field_visit_dates.c.encounter_id == patient_encounters_table.c.id)
            .outerjoin(field_followups, field_followups.c.encounter_id == patient_encounters_table.c.id)
            .order_by(patient_encounters_table.c.synced_at.desc())
            .limit(max(1, min(500, limit)))
        )
        prefix = f"worker:{user['id']}:"
        if mine or user["role"] != "admin":
            stmt = stmt.where(patient_encounters_table.c.id.startswith(prefix))
        rows = conn.execute(stmt).fetchall()

        result = []
        for r in rows:
            item = row_to_dict(r)
            item.pop("visited_at", None)
            if r.visited_at:
                item["createdAt"] = r.visited_at.isoformat() + "Z"
            item["followedUp"] = item["completed_at"] is not None
            item["reviewOn"] = item.pop("review_on") or ""
            item["synced"] = True
            item["id"] = item["id"].removeprefix(prefix)
            try:
                item["vitals"] = json.loads(item["vitals"]) if item.get("vitals") else {}
            except Exception:
                pass
            result.append(item)
        return result


def _tasks_for(user):
    # Only new, explicitly published requests enter the worker inbox.
    stmt = select(tasks, field_claims).outerjoin(
        field_claims, tasks.c.id == field_claims.c.action_id
    ).where(tasks.c.action_type == "FIELD_REQUEST")
    if user["role"] != "admin":
        village = (user.get("village") or "").strip().lower()
        if not village or village in ("all", "local ward", "unspecified ward"):
            return stmt.where(False)
        stmt = stmt.where(func.lower(func.trim(tasks.c.village)) == village)
    return stmt


@router.get("/requests")
def list_field_requests(user: Dict[str, Any] = Depends(require_role("asha", "admin"))):
    with get_db_connection() as conn:
        rows = conn.execute(_tasks_for(user).order_by(
            field_claims.c.completed_at.is_not(None), tasks.c.id.desc()
        ).limit(200))
        return [dict(row) for row in rows.mappings()]


@router.post("/requests/{request_id}/{action}")
def change_field_request(request_id: int, action: str,
                         user: Dict[str, Any] = Depends(require_role("asha", "admin"))):
    with get_db_connection() as conn:
        row = conn.execute(_tasks_for(user).where(tasks.c.id == request_id)).mappings().first()
        if not row:
            raise HTTPException(404, "Request unavailable")
        if action == "accept":
            if row["worker_id"] is not None and row["worker_id"] != user["id"]:
                raise HTTPException(409, "Another worker accepted this request")
            if row["worker_id"] == user["id"]:
                return {"success": True}
            if row["worker_id"] is None:
                try:
                    conn.execute(insert(field_claims).values(
                        action_id=request_id, worker_id=user["id"], worker_name=user["name"]))
                except IntegrityError:
                    raise HTTPException(409, "Already claimed. Refresh the list.")
        elif action == "complete":
            if row["worker_id"] != user["id"]:
                raise HTTPException(403, "Only the assigned worker can complete this request")
            changed = conn.execute(update(field_claims).where(
                field_claims.c.action_id == request_id, field_claims.c.worker_id == user["id"],
                field_claims.c.completed_at.is_(None)).values(completed_at=func.now()))
            if changed.rowcount == 0:
                return {"success": True}
        else:
            raise HTTPException(400, "Unsupported action")
        from app.core.activity_logger import log_activity
        log_activity(action="FIELD_" + action.upper(), user_id=user["id"], user_role=user["role"],
                     user_name=user["name"], village=row["village"], description=f"Field request #{request_id} · {action}", conn=conn)
        return {"success": True}
