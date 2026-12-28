"""Visit lifecycle and team administration. Queue responses never include other appointments."""
import hashlib
import json
from datetime import datetime, timedelta, timezone
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field, ConfigDict
from sqlalchemy import select, delete, insert, update, and_, func
from sqlalchemy.exc import IntegrityError

from app.api.clinic import doctor, utc, private, visit
from app.api.community import now, adjust_visit_reminders
from app.api.doctors import clinician_profile, audit
from app.core.auth import get_current_user, require_role
from app.core.limiter import limiter
from app.core.operations import snapshot
from app.db import get_db_connection, users_table as users
from app.db.schema import care_items as items, clinic_leave as leave, team_settings as team, doctor_applications, activity_logs_table as logs

router = APIRouter(tags=["Service desk"], dependencies=[Depends(private)])
c, t, v = items.c, team.c, leave.c


def editable(db, key, user):
    row = db.execute(select(items).where(c.id == key, c.kind == "appointment",
        c.status == "accepted", c.expires > now()).with_for_update()).first()
    if not row or user["id"] not in (row.owner, row.recipient):
        raise HTTPException(404, "Appointment unavailable")
    if user["id"] == row.recipient and not clinician_profile(db, user["id"]):
        raise HTTPException(403)
    return row, json.loads(row.body)


def start(body):
    return utc(datetime.fromisoformat(body["when"].replace("Z","+00:00")))


def change(db, row, data, **values):
    result = db.execute(update(items).where(c.id == row.id, c.body == row.body,
        c.status == row.status).values(body=json.dumps(data, ensure_ascii=False), **values))
    if not result.rowcount:
        raise HTTPException(409, "Appointment changed. Please refresh.")


def release(db, row, body, reopen):
    keys = list(body.get("reservations", []))
    if body.get("slot"):
        keys.append([body["slot"], True])
    for key, published in keys:
        match = and_(c.id == key, c.owner == row.recipient, c.kind == "slot", c.status == "booked")
        if published and reopen:
            db.execute(update(items).where(match).values(status="open", reviewed=now()))
        else:
            db.execute(delete(items).where(match))


@router.post("/clinic/visits/{key}/cancel")
def cancel(key: str, user=Depends(get_current_user)):
    with get_db_connection() as db:
        row, body = editable(db, key, user)
        if start(body) <= now():
            raise HTTPException(409, "This visit has already started.")
        adjust_visit_reminders(db, row, body)
        patient = row.owner == user["id"]
        release(db, row, body, patient and bool(clinician_profile(db, row.recipient)))
        change(db, row, dict(when=body["when"], member=body.get("member",""), title="Cancelled visit",
               clinician_name=body["clinician_name"], cancelled_by="patient" if patient else "doctor"),
               status="cancelled", reviewed=now(), expires=now()+timedelta(days=7))
    return {"success": True}


class Move(BaseModel):
    slot: str = Field(min_length=1, max_length=40)


@router.post("/clinic/visits/{key}/move")
def reschedule(key: str, entry: Move, user=Depends(get_current_user)):
    with get_db_connection() as db:
        row, body = editable(db, key, user)
        if row.owner != user["id"] or not clinician_profile(db, row.recipient):
            raise HTTPException(403)
        if start(body) <= now():
            raise HTTPException(409, "This visit has already started.")
        slot = db.execute(update(items).where(c.id == entry.slot, c.owner == row.recipient, c.kind == "slot",
            c.status == "open", c.expires > now()).values(status="booked").returning(c.expires)).first()
        if not slot:
            raise HTTPException(409, "Opening no longer available. Original visit kept.")
        adjust_visit_reminders(db, row, body, slot.expires)
        release(db, row, body, True)
        for field in ("reservations", "arrived", "called"):
            body.pop(field, None)
        body.update(previous=body["when"], when=slot.expires.isoformat()+"Z", slot=entry.slot)
        change(db, row, body, expires=slot.expires + timedelta(days=7))
        db.execute(delete(items).where(c.kind == "signal", c.id.in_([key+"-d",key+"-p"])))
    return {"success": True}


@router.post("/clinic/visits/{key}/arrive")
def arrive(key: str, user=Depends(get_current_user)):
    with get_db_connection() as db:
        row, body = editable(db, key, user)
        if not clinician_profile(db, row.recipient):
            raise HTTPException(409, "Doctor unavailable")
        if not now()-timedelta(hours=2) <= start(body) <= now()+timedelta(minutes=30):
            raise HTTPException(409, "Check in from 30 minutes before the visit until two hours after.")
        if row.owner == user["id"]:
            body.setdefault("arrived", now().isoformat()+"Z")
        elif body.get("arrived"):
            body["called"] = now().isoformat()+"Z"
        else:
            raise HTTPException(409, "Patient has not checked in")
        change(db, row, body)
    return {"success": True}


@router.get("/clinic/visits/{key}/queue")
def position(key: str, user=Depends(get_current_user)):
    with get_db_connection() as db:
        row = visit(db, key, user)
        rows = db.execute(select(c.id, c.body).where(c.kind == "appointment", c.status == "accepted",
                c.recipient == row.recipient, c.expires > now()))
        waiting = []
        for r in rows:
            data = json.loads(r.body)
            if data.get("arrived") and start(data) >= now()-timedelta(hours=2):
                waiting.append((0 if data.get("called") else 1, data["arrived"], r.id))
        for i, (pending, _, item) in enumerate(sorted(waiting)):
            if item == key:
                return dict(position=i+1, called=not pending, estimate_minutes=15*i if pending else 0)
        return {"position": None}


class Absence(BaseModel):
    starts: datetime
    ends: datetime


@router.get("/clinic/leave")
def leave_list(user=Depends(doctor)):
    with get_db_connection() as db:
        return [dict(id=r.id, starts=r.starts.isoformat()+"Z", ends=r.ends.isoformat()+"Z")
                for r in db.execute(select(leave).where(v.uid == user["id"], v.ends > now()).order_by(v.starts))]


@router.post("/clinic/leave")
def block(entry: Absence, user=Depends(doctor)):
    begin, end = utc(entry.starts), utc(entry.ends)
    if not now() < begin < end <= now()+timedelta(days=366):
        raise HTTPException(422, "Choose a future period within one year")
    uid = user["id"]
    with get_db_connection() as db:
        db.execute(select(users.c.id).where(users.c.id == uid).with_for_update())
        rows = db.execute(select(c.body).where(c.kind=="appointment", c.recipient==uid,
                          c.status=="accepted", c.expires>now()))
        for row in rows:
            slot = start(json.loads(row.body))
            if slot < end and slot+timedelta(minutes=15) > begin:
                raise HTTPException(409, "Resolve existing bookings before scheduling leave.")
        if db.scalar(select(c.id).where(c.owner==uid,c.kind=="slot", c.status=="open",
                     c.expires > begin-timedelta(minutes=15), c.expires < end)):
            raise HTTPException(409, "Withdraw openings within this interval first.")
        db.execute(insert(leave).values(uid=uid, id=str(uuid4()), starts=begin, ends=end))
    return {"success":True}


@router.post("/clinic/leave/{key}/remove")
def unblock(key:str, user=Depends(doctor)):
    with get_db_connection() as db:
        if not db.execute(delete(leave).where(v.uid==user["id"], v.id==key)).rowcount:
            raise HTTPException(404)
    return {"success":True}


def document(row):
    body = json.loads(row.body)
    return [row.id, row.reviewed.isoformat()+"Z", body.get("author",""), body.get("response",""),
            body.get("prescription",""), body.get("followup","")]


class Proof(BaseModel):
    key: str = Field(max_length=40)
    digest: str = Field(pattern="^[0-9a-f]{64}$")


@router.post("/clinic/verify")
@limiter.limit("30/minute")
def verify(request: Request, proof: Proof):
    with get_db_connection() as db:
        row = db.execute(select(items).where(c.id==proof.key, c.status=="done", c.kind.in_(("appointment","review")),
                                             c.expires>now())).first()
        if row:
            data = document(row)
            if data[3] and hashlib.sha256(json.dumps(data, ensure_ascii=False, separators=(",",":")).encode()).hexdigest() == proof.digest:
                return dict(valid=True, author=data[2], issued=data[1])
    return {"valid":False}


def save_team(db, uid, **values):
    if not db.execute(update(team).where(t.uid==uid).values(**values)).rowcount:
        db.execute(insert(team).values(uid=uid, **values))


class Profile(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    languages: str = Field(max_length=120)


@router.post("/clinic/languages")
def languages(entry:Profile, user=Depends(doctor)):
    with get_db_connection() as db:
        save_team(db,user["id"],languages=entry.languages)
    return {"success":True}


@router.get("/clinic/profile")
def profile(user=Depends(doctor)):
    with get_db_connection() as db:
        r = db.execute(select(team).where(t.uid == user["id"])).first()
        return dict(specialty=r.specialty if r else None,languages=r.languages if r else "",
                    renewal=r.renewal.isoformat()+"Z" if r and r.renewal else None)


class Renewal(BaseModel):
    specialty: str = Field(max_length=100)
    date: datetime
    reference: str = Field(min_length=4, max_length=160)
    checked: bool = Field(strict=True)


@router.post("/clinic/applications/{uid}/renew")
def renew(uid:int, entry:Renewal, admin=Depends(require_role("admin"))):
    due = utc(entry.date)
    if not entry.checked or not entry.reference.strip() or uid==admin["id"] or due <= now():
        raise HTTPException(422, "Another reviewer must confirm credentials and a future review date")
    with get_db_connection() as db:
        if not clinician_profile(db,uid):
            raise HTTPException(409, "Approve registration before recording a review")
        save_team(db,uid,specialty=entry.specialty.strip(), renewal=due)
        db.execute(update(doctor_applications).where(doctor_applications.c.uid==uid).values(
            reference=entry.reference.strip(),reviewer=admin["id"],reviewed=now(),revision=str(uuid4())))
        audit(db,admin,uid,"renewed")
    return {"success":True}


class FieldApplication(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True,extra="forbid")
    workplace: str = Field(min_length=2,max_length=120)
    worker_code: str = Field(min_length=2,max_length=60)


@router.get("/clinic/field-access")
def field_status(user=Depends(get_current_user)):
    with get_db_connection() as db:
        row = db.execute(select(t.field_status,t.decision).where(t.uid==user["id"])).first()
        return dict(row._mapping) if row else {}


@router.post("/clinic/field-access")
def apply_field(entry:FieldApplication,user=Depends(get_current_user)):
    if user["role"]!="patient" or user["phone"] in ("admin","asha","patient"):
        raise HTTPException(403)
    with get_db_connection() as db:
        if db.scalar(select(t.field_status).where(t.uid==user["id"])) in ("pending","approved"):
            raise HTTPException(409,"Application already received")
        save_team(db,user["id"],**entry.model_dump(),field_status="pending",updated=now(),decision=None)
    return {"success":True}


class Permission(BaseModel):
    action: str = Field(pattern="^(approve|reject|revoke|allow|restrict)$")
    reason: str = Field(min_length=4,max_length=240)
    checked: bool = Field(strict=True)


@router.post("/admin/field-access/{uid}")
def review_field(uid:int,entry:Permission,admin=Depends(require_role("admin"))):
    if not entry.checked or uid==admin["id"] or len(entry.reason.strip())<4:
        raise HTTPException(403)
    with get_db_connection() as db:
        account = db.execute(select(users).where(users.c.id==uid).with_for_update()).first()
        if not account or account.phone in ("admin","asha","patient"):
            raise HTTPException(404)
        action=entry.action
        if action in ("allow","restrict"):
            if account.role not in ("asha","admin"):
                raise HTTPException(409)
            save_team(db,uid,directory_access=action=="allow")
        else:
            state=db.scalar(select(t.field_status).where(t.uid==uid))
            promote=action=="approve"
            if action=="revoke":
                if account.role!="asha":
                    raise HTTPException(409)
            elif state!="pending" or account.role!="patient":
                raise HTTPException(409)
            save_team(db,uid,field_status={"approve":"approved","reject":"rejected","revoke":"revoked"}[action],
                      decision=entry.reason.strip(),updated=now(),directory_access=promote)
            if action!="reject":
                db.execute(update(users).where(users.c.id==uid).values(role="asha" if promote else "patient",
                    assigned_phc=db.scalar(select(t.workplace).where(t.uid==uid)) if promote else "",
                    token_version=func.coalesce(users.c.token_version,0)+1))
        audit(db,admin,uid,"field_"+action)
    return {"success":True}


@router.get("/admin/operations")
def operations(admin=Depends(require_role("admin"))):
    from app.api.community import staff_ids
    from pathlib import Path
    import os
    health = {}
    folder = os.getenv("CARE_BACKUP_STATUS_DIR")
    if folder:
        for key in ("snapshot","restore","sqlite_drill","postgres_verified"):
            try:
                stamp = (Path(folder) / (key+".ok")).stat().st_mtime
                health[key] = datetime.fromtimestamp(stamp,timezone.utc).isoformat()
            except OSError:
                pass
    with get_db_connection() as db:
        authorized=staff_ids(db)
        workers=db.execute(select(users.c.id,users.c.name,users.c.role,t.field_status,t.workplace,t.worker_code)
             .select_from(users.outerjoin(team,t.uid==users.c.id)).where(
             (users.c.role.in_(("admin","asha"))) | (t.field_status=="pending"))).mappings()
        history=db.execute(select(logs.c.action,logs.c.description,logs.c.user_id,logs.c.created_at)
              .where(logs.c.action.like("DOCTOR_%")).order_by(logs.c.id.desc()).limit(50)).mappings()
        escalations = db.execute(select(logs.c.user_name,logs.c.description,logs.c.created_at)
              .where(logs.c.action=="FIELD_ESCALATION").order_by(logs.c.id.desc()).limit(20)).mappings()
        return dict(metrics=snapshot(),backup=health,escalations=[dict(h) for h in escalations],
                    workers=[dict(w,allowed=w["id"] in authorized) for w in workers],
                    history=[dict(h) for h in history])


class Overdue(BaseModel):
    count: int = Field(ge=1, le=100000)


@router.post("/asha/escalate")
def escalate(entry:Overdue,user=Depends(require_role("asha","admin"))):
    from app.core.activity_logger import log_activity
    if not log_activity(action="FIELD_ESCALATION",user_id=user["id"],user_role=user["role"],
                        user_name=user["name"],description=f"{entry.count} overdue follow-ups need review"):
        raise HTTPException(503,"Could not record escalation")
    return {"success":True}


@router.get("/admin/monthly.pdf")
def pdf(admin=Depends(require_role("admin"))):
    from scripts.monthly_report import render
    from app.api.admin_api import monthly_report
    return Response(render(monthly_report(admin)), media_type="application/pdf",
                    headers={"Cache-Control":"private, no-store","Content-Disposition":"attachment; filename=monthly.pdf"})
