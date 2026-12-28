'''Verified directory, private requests and limited caregiver invitations.'''
import json
import os
from datetime import datetime, timedelta, timezone
from typing import Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from typing_extensions import Annotated
from sqlalchemy.exc import IntegrityError
from sqlalchemy import and_, delete, insert, or_, select, update

from app.core.auth import get_current_user
from app.api.doctors import directory as doctor_directory, clinician_profile, clinician_ids
from app.db import get_db_connection, users_table as users
from app.db.schema import notification_schedules_table as schedules, care_items as items, team_settings as team, clinic_leave as leave, visit_extras

router = APIRouter(prefix="/community", tags=["Community care"])
PUBLIC = ("facility", "event", "road")
REQUESTS = ("visit", "callback")
Short = Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)]
c = items.c


def now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def staff_ids(db):
    allowed = {int(x) for x in os.getenv("CARE_STAFF_IDS", "").split(",") if x.strip().isdigit()}
    for uid, enabled in db.execute(select(team.c.uid, team.c.directory_access).where(team.c.directory_access.is_not(None))):
        (allowed.add if enabled else allowed.discard)(uid)
    return allowed


def available(db, uid, start):
    db.execute(select(users.c.id).where(users.c.id == uid).with_for_update())
    if db.scalar(select(leave.c.id).where(leave.c.uid == uid, leave.c.starts < start + timedelta(minutes=15),
                                        leave.c.ends > start)):
        raise HTTPException(409, "This interval overlaps scheduled leave.")


CLINICAL = ("appointment", "review")


def staff(user, db):
    return user["role"] in ("asha", "admin") and user["id"] in staff_ids(db)


def reviewer(user, db):
    return staff(user, db) and user["role"] == "admin"


class Entry(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    kind: Literal["facility", "event", "road", "callback", "visit", "dialect", "share", "proposal", "appointment", "review"]
    title: str = Field(min_length=1, max_length=140)
    detail: str = Field(default="", max_length=1200)
    place: Short = ""
    source: Short = ""
    phone: str = Field(default="", pattern=r"^(?:\+?[0-9]{6,15})?$")
    when: datetime | None = None
    hours: Short = ""
    access: Short = ""
    lat: float | None = Field(None, ge=-90, le=90)
    lng: float | None = Field(None, ge=-180, le=180)
    recipient: int | None = None
    parent: Short = ""
    member: Short = ""
    supplies: Short = ""
    transport: Short = ""
    facility_type: Literal["hospital", "chc", "phc", "pharmacy", "clinic", "other"] = "other"
    allow_proposals: bool = False
    consent: Literal[True]


def adjust_visit_reminders(db, row, body, due=None):
    member = body.get("member") or "self"
    suffix = "" if member == "self" else "-" + member
    keys = [prefix + row.id + suffix for prefix in ("clinic-", "visit-")]
    match = and_(schedules.c.user_id == row.owner, schedules.c.client_uid.in_(keys),
                 schedules.c.schedule_kind == "once", schedules.c.status == "active")
    if due is None:
        db.execute(delete(schedules).where(match))
    else:
        db.execute(update(schedules).where(match).values(next_due_at=due, updated_at=now(),
                   last_notified_at=None, last_acked_at=None))


def render(row, uid=None):
    body = json.loads(row.body)
    if row.kind == "appointment" and row.owner == uid:
        body["doctor"] = row.recipient
    body.pop("reservations", None)
    body.pop("referral_source", None)
    if row.owner != uid:
        body.pop("member", None)
        body.pop("referral", None)
    return dict(body, id=row.id, kind=row.kind, status=row.status,
                mine=row.owner == uid, created=row.created.isoformat() + "Z",
                reviewed=row.reviewed.isoformat() + "Z" if row.reviewed else None,
                expires=row.expires.isoformat() + "Z")


@router.get("/directory")
def directory():
    with get_db_connection() as db:
        rows = db.execute(select(items).where(c.kind.in_(PUBLIC), c.status == "published",
                                              c.expires > now()).order_by(c.created.desc()))
        return [render(r) for r in rows]


@router.get("/inbox")
def inbox(response: Response, user=Depends(get_current_user)):
    response.headers["Cache-Control"] = "private, no-store"
    uid = user["id"]
    visible = [c.owner == uid, and_(c.recipient == uid, ~c.kind.in_((*REQUESTS, *CLINICAL)))]
    with get_db_connection() as db:
        permitted = staff_ids(db)
        field = user["role"] in ("asha","admin") and uid in permitted
        review = field and user["role"] == "admin"
        if field:
            visible.append(and_(c.recipient == uid, c.kind.in_(REQUESTS)))
        if review:
            visible.append(c.kind.in_((*PUBLIC, "dialect")))
        doctors = db.execute(doctor_directory()).mappings().all()
        verified = any(d["id"] == uid for d in doctors)
        if verified:
            visible.append(and_(c.recipient == uid, c.kind.in_(CLINICAL)))
        workers = db.execute(select(users.c.id, users.c.name, users.c.assigned_phc).where(
            users.c.id.in_(permitted), users.c.role == "asha")).mappings().all()
        extra = visit_extras.c
        active = set(db.execute(select(extra.visit, extra.kind).where(
            extra.patient == uid, extra.kind.in_(("rating", "checkin")), extra.expires > now())).tuples())
        rows = db.execute(select(items).where(or_(*visible), c.expires > now(), c.kind.not_in(("slot", "signal", "grant", "receipt"))).order_by(c.created.desc()))
        return dict(clinician=verified, doctors=[dict(d) for d in doctors], staff=field, reviewer=review, workers=[dict(w) for w in workers],
                    items=[dict(render(r, uid), feedback_given=(r.id, "rating") in active,
                                follow_enabled=(r.id, "checkin") in active)
                           if r.owner == uid and r.kind in CLINICAL and r.status == "done"
                           else render(r, uid) for r in rows])


@router.post("/items", status_code=201)
def create(entry: Entry, user=Depends(get_current_user)):
    uid, kind, stamp = user["id"], entry.kind, now()
    recipient = None
    status = "pending"
    expires = stamp + timedelta(days=7)
    body = dict(title=entry.title, detail=entry.detail)
    when = entry.when
    if when is not None:
        if not when.tzinfo:
            raise HTTPException(422, "Use a timezone")
        when = when.astimezone(timezone.utc).replace(tzinfo=None)
        if when <= stamp or when > stamp + timedelta(days=366):
            raise HTTPException(422, "Choose a future time within one year")
        body["when"] = when.isoformat() + "Z"
    with get_db_connection() as db:
        # Clear expired content without waiting for a dedicated scheduler.
        # Published slots expire at their start for discovery. Keep the reservation
        # through the visit so a manual request cannot book the remaining minutes.
        db.execute(delete(visit_extras).where(visit_extras.c.expires <= stamp))
        db.execute(delete(items).where(c.expires <= stamp, or_(
            c.kind != "slot", c.status != "booked", c.expires <= stamp - timedelta(minutes=15)
        )))
        if kind in PUBLIC:
            if kind == "facility":
                body["facility_type"] = entry.facility_type
                body["supplies"] = entry.supplies
            if not staff(user, db):
                raise HTTPException(403)
            if not entry.place or not entry.source or (kind == "event" and not when):
                raise HTTPException(422, "Missing location, source or event time")
            body.update(place=entry.place, source=entry.source, phone=entry.phone, hours=entry.hours,
                        access=entry.access, transport=entry.transport, lat=entry.lat, lng=entry.lng)
            expires = when if kind == "event" else stamp + timedelta(days=1 if kind == "road" else 30)
            if reviewer(user, db):
                status = "published"
        elif kind in CLINICAL:
            body["member"] = entry.member
            recipient = entry.recipient
            doctor = clinician_profile(db, recipient)
            if recipient == uid or not doctor:
                raise HTTPException(422, "Select an available clinician")
            body["clinician_name"] = doctor["name"]
            if not entry.detail or (kind == "appointment" and not when):
                raise HTTPException(422, "Missing request details or appointment time")
            if kind == "appointment":
                expires = when + timedelta(days=7)
        elif kind in REQUESTS:
            recipient = entry.recipient
            if recipient not in staff_ids(db) or not db.scalar(select(users.c.id).where(
                    users.c.id == recipient, users.c.role == "asha")):
                raise HTTPException(422, "Select an available worker")
            if not entry.phone or not entry.place:
                raise HTTPException(422, "Contact and village required")
            body.update(place=entry.place, phone=entry.phone, member=entry.member)
        elif kind == "share":
            recipient = entry.recipient
            if uid == recipient or not db.scalar(select(users.c.id).where(users.c.id == recipient)):
                raise HTTPException(422, "Invalid caregiver")
            status = "shared"
            body.update(allow_proposals=entry.allow_proposals, member=entry.member)
        elif kind == "proposal":
            parent = db.execute(select(items).where(c.id == entry.parent, c.kind == "share",
                                                     c.recipient == uid, c.expires > stamp)).first()
            if not parent or not json.loads(parent.body)["allow_proposals"] or not when:
                raise HTTPException(403)
            recipient, expires = parent.owner, parent.expires
            body["parent"] = parent.id
        elif not entry.detail:
            raise HTTPException(422, "Correction required")
        record_id = str(uuid4())
        db.execute(insert(items).values(id=record_id, owner=uid, recipient=recipient, kind=kind,
                   status=status, body=json.dumps(body, ensure_ascii=False), created=stamp,
                   expires=expires, reviewed=stamp if status == "published" else None))
        return {"id": record_id, "status": status}


class ReviewResponse(BaseModel):
    note: str = Field(min_length=1, max_length=1200)
    prescription: str = Field(default="", max_length=1500)
    followup: datetime | None = None


@router.post("/items/{item_id}/{action}")
def change(item_id: str, action: Literal["publish", "accept", "complete", "remove"],
           reply: ReviewResponse | None = None, user=Depends(get_current_user)):
    uid = user["id"]
    with get_db_connection() as db:
        row = db.execute(select(items).where(c.id == item_id, c.expires > now(), c.kind.not_in(("slot", "signal", "grant", "receipt")))).first()
        if not row:
            raise HTTPException(404)
        review = reviewer(user, db) and row.kind in (*PUBLIC, "dialect")
        doctor = clinician_profile(db, uid) if row.kind in CLINICAL else None
        assigned = row.recipient == uid and (
            (staff(user, db) and row.kind in REQUESTS) or doctor is not None)
        if action == "remove" and (row.owner == uid or review or (row.recipient == uid and row.kind in ("share", "proposal"))):
            if not db.execute(delete(items).where(c.id == item_id, c.status == row.status)).rowcount:
                raise HTTPException(409, "Request changed. Refresh and try again.")
            if row.kind in CLINICAL:
                db.execute(delete(visit_extras).where(visit_extras.c.visit == item_id, visit_extras.c.kind == "file"))
            if row.kind == "appointment":
                details = json.loads(row.body)
                if row.status == "accepted":
                    adjust_visit_reminders(db, row, details)
                slot = details.get("slot")
                if row.status == "accepted":
                    for key, published in details.get("reservations", []):
                        if published:
                            db.execute(update(items).where(c.kind == "slot", c.id == key, c.owner.in_(clinician_ids())).values(status="open", reviewed=now()))
                        else:
                            db.execute(delete(items).where(c.kind == "slot", c.id == key))
                if slot and row.status == "accepted":
                    db.execute(update(items).where(c.id == slot, c.kind == "slot",
                        c.expires > now(), c.owner.in_(clinician_ids())).values(status="open", reviewed=now()))
            if row.kind == "share":
                for r in db.execute(select(items).where(c.kind == "proposal", c.owner == row.recipient,
                                                         c.recipient == row.owner)).all():
                    if json.loads(r.body)["parent"] == item_id:
                        db.execute(delete(items).where(c.id == r.id))
            return {"status": "removed"}
        body = json.loads(row.body)
        if action == "publish" and review and row.kind in PUBLIC and row.status == "pending":
            status = "published"
        elif action == "accept" and assigned and row.status == "pending":
            if row.kind == "appointment":
                when = json.loads(row.body)["when"]
                if datetime.fromisoformat(when.replace("Z", "+00:00")).replace(tzinfo=None) <= now():
                    raise HTTPException(409, "Requested time has passed")
                # Reserve intersecting quarter hours, also for a free-form time request.
                from app.api.clinic import write
                start = datetime.fromisoformat(when.replace("Z", "+00:00")).replace(tzinfo=None)
                available(db, uid, start)
                quarter = start.replace(minute=start.minute//15*15, second=0, microsecond=0)
                reservations = []
                while quarter < start + timedelta(minutes=15):
                    key = f"slot-{uid}-{quarter:%Y%m%d%H%M}"
                    if db.execute(update(items).where(c.id == key, c.kind == "slot",
                            c.status == "open").values(status="booked")).rowcount:
                        reservations.append([key, True])
                    else:
                        try:
                            write(db, uid, "slot", "booked", quarter + timedelta(minutes=15), {}, key=key)
                        except IntegrityError:
                            raise HTTPException(409, "This time overlaps a booking")
                        reservations.append([key, False])
                    quarter += timedelta(minutes=15)
                body["reservations"] = reservations
            status = "accepted"
        elif action == "complete" and ((assigned and row.status == "accepted") or
                                        (review and row.kind == "dialect")):
            status = "done"
        else:
            raise HTTPException(403)
        values = dict(status=status, reviewed=now())
        if status == "accepted":
            body["accepted_at"] = now().isoformat() + "Z"
            if row.kind == "review" and body.get("referral_source"):
                original = db.execute(select(items).where(c.id == body["referral_source"],
                    c.owner == row.owner, c.status == "done", c.expires > now()).with_for_update()).first()
                if original:
                    previous = json.loads(original.body)
                    handoff = previous.get("handoff", {})
                    if handoff.get("target") == uid and handoff.get("state") == "shared":
                        handoff["acknowledged"] = body["accepted_at"]
                        db.execute(update(items).where(c.id == original.id, c.body == original.body)
                                   .values(body=json.dumps(previous, ensure_ascii=False)))
        if row.kind == "review" and status == "done" and (not reply or not reply.note.strip()):
            raise HTTPException(422, "Add a review note")
        if status == "done" and assigned and reply:
            body["response"] = reply.note.strip()
            body["author"] = doctor["name"] if doctor else user.get("name", "")
            if row.kind in CLINICAL:
                body["prescription"] = reply.prescription.strip()
                if reply.followup:
                    if not reply.followup.tzinfo or reply.followup <= datetime.now(timezone.utc):
                        raise HTTPException(422, "Choose a future follow-up")
                    body["followup"] = reply.followup.astimezone(timezone.utc).isoformat()
        values["body"] = json.dumps(body, ensure_ascii=False)
        if not db.execute(update(items).where(c.id == item_id, c.status == row.status)
                          .values(**values)).rowcount:
            raise HTTPException(409)
        if row.kind in CLINICAL and status == "done":
            db.execute(delete(visit_extras).where(visit_extras.c.visit == item_id, visit_extras.c.kind == "file"))
        return {"status": status}
