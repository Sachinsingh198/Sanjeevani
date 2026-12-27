"""Optional check-ins, visit feedback and short-lived encrypted document transfers."""
import base64
import binascii
import json
from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field, StrictBool
from sqlalchemy import delete, insert, select, update, func
from sqlalchemy.exc import IntegrityError

from app.api.clinic import doctor, private
from app.api.community import now
from app.api.coordination import record
from app.api.doctors import clinician_profile, clinician_ids
from app.core.auth import get_current_user, require_role
from app.core.limiter import limiter
from app.db import get_db_connection
from app.db.schema import care_items, visit_extras

router = APIRouter(tags=["Visit continuity"], dependencies=[Depends(private)])
x, c = visit_extras.c, care_items.c


def source(db, key, uid, states):
    item = db.execute(select(care_items).where(
        c.id == key, c.owner == uid, c.status.in_(states), c.kind.in_(("review", "appointment")),
        c.recipient.in_(clinician_ids()), c.expires > now()).with_for_update()).first()
    if not item:
        raise HTTPException(404, "Visit is unavailable")
    return item


def store(db, item, kind, value, expires):
    db.execute(delete(visit_extras).where(x.expires <= now()))
    try:
        db.execute(insert(visit_extras).values(
            visit=item.id, patient=item.owner, doctor=item.recipient, kind=kind,
            member=json.loads(item.body).get("member") or "self", created=now(),
            value=json.dumps(value), expires=expires))
    except IntegrityError:
        raise HTTPException(409, "Already saved. Refresh to check status.")


class FileEnvelope(BaseModel):
    ciphertext: str = Field(min_length=48, max_length=2800000)
    consent: StrictBool


@router.post("/clinic/visits/{key}/file")
@limiter.limit("10/minute")
def attach(key: str, entry: FileEnvelope, request: Request, user=Depends(get_current_user)):
    if not entry.consent:
        raise HTTPException(422, "Confirm the recipient and file first")
    try:
        base64.b64decode(entry.ciphertext, validate=True)
    except (ValueError, binascii.Error):
        raise HTTPException(422, "Invalid file envelope")
    with get_db_connection() as db:
        item = source(db, key, user["id"], ["accepted"])
        expires = min(item.expires, now()+timedelta(minutes=10))
        db.execute(delete(visit_extras).where(x.visit == key, x.kind == "file", x.patient == item.owner))
        store(db, item, "file", entry.ciphertext, expires)
        record(db, user, "VISIT_FILE_SHARED")
        return {"expires": expires.isoformat()+"Z"}


@router.post("/clinic/visits/{key}/open-file")
@limiter.limit("15/minute")
def download(key: str, request: Request, user=Depends(doctor)):
    with get_db_connection() as db:
        shared = db.execute(select(x.value).join(care_items, x.visit == c.id).where(
            x.visit == key, x.doctor == user["id"], c.recipient == x.doctor,
            c.owner == x.patient, c.status == "accepted", c.expires > now(),
            x.kind == "file", x.expires > now())).first()
        if not shared:
            raise HTTPException(404, "No active file for this visit")
        record(db, user, "VISIT_FILE_ACCESSED")
        return {"ciphertext": json.loads(shared.value)}


class Consent(BaseModel):
    consent: StrictBool


@router.post("/clinic/visits/{key}/follow")
def follow(key: str, entry: Consent, user=Depends(get_current_user)):
    if not entry.consent:
        raise HTTPException(422, "Consent required")
    with get_db_connection() as db:
        item = source(db, key, user["id"], ["done"])
        body = json.loads(item.body)
        date = body.get("followup")
        if not date:
            raise HTTPException(409, "No follow-up suggested")
        if datetime.fromisoformat(date) >= datetime.now(timezone.utc) + timedelta(days=90):
            raise HTTPException(409, "The suggested date is outside the 90-day check-in window.")
        store(db, item, "checkin", dict(due=date, clinician=body.get("author", ""), state="planned"),
              now()+timedelta(days=90))
        record(db, user, "CHECKIN_ENABLED")
    return {"success": True}


@router.get("/clinic/follow")
def checkins(user=Depends(get_current_user)):
    with get_db_connection() as db:
        uid = user["id"]
        assigned = x.doctor == uid if clinician_profile(db, uid) else False
        rows = db.execute(select(visit_extras).where(
            x.kind == "checkin", x.expires > now(), (x.patient == uid) | assigned).order_by(x.created.desc()))
        return [dict(json.loads(r.value), visit=r.visit, mine=r.patient == uid,
                     member=r.member if r.patient == uid else None, expires=r.expires.isoformat()+"Z")
                for r in rows]


class CheckIn(BaseModel):
    state: Literal["better", "same", "worse", "reviewed"]


@router.post("/clinic/visits/{key}/checkin")
def answer(key: str, entry: CheckIn, user=Depends(get_current_user)):
    with get_db_connection() as db:
        row = db.execute(select(visit_extras).where(x.visit == key, x.kind == "checkin",
                         x.expires > now(), x.doctor.in_(clinician_ids())).with_for_update()).first()
        if not row:
            raise HTTPException(404)
        value = json.loads(row.value)
        if entry.state == "reviewed":
            if user["id"] != row.doctor or value["state"] != "sent":
                raise HTTPException(403)
            value.update(state="reviewed")
        else:
            if user["id"] != row.patient or value["state"] != "planned":
                raise HTTPException(403)
            value.update(state="sent", answer=entry.state)
        if not db.execute(update(visit_extras).where(
                x.visit == key, x.kind == "checkin", x.value == row.value).values(value=json.dumps(value))).rowcount:
            raise HTTPException(409)
        record(db, user, "CHECKIN_" + value["state"].upper())
    return {"success": True}


@router.post("/clinic/visits/{key}/revoke/{kind}")
def revoke(key: str, kind: Literal["checkin", "file"], user=Depends(get_current_user)):
    with get_db_connection() as db:
        if not db.execute(delete(visit_extras).where(
                x.visit == key, x.kind == kind, x.patient == user["id"])).rowcount:
            raise HTTPException(404)
        record(db, user, "VISIT_" + kind.upper() + "_REVOKED")
    return {"success": True}


class Feedback(BaseModel):
    stars: int = Field(strict=True, ge=1, le=5)


@router.post("/clinic/visits/{key}/feedback")
def feedback(key: str, entry: Feedback, user=Depends(get_current_user)):
    with get_db_connection() as db:
        item = source(db, key, user["id"], ["done"])
        store(db, item, "rating", entry.stars, now()+timedelta(days=90))
    return {"success": True}


@router.get("/admin/continuity")
def report(user=Depends(require_role("admin"))):
    with get_db_connection() as db:
        stamp = now()
        scores = [int(n) for n in db.scalars(select(x.value).where(x.kind == "rating", x.expires > stamp))]
        rows = db.scalars(select(x.value).where(x.kind == "checkin", x.expires > stamp))
        unreviewed = sum(json.loads(v)["state"] == "sent" for v in rows)
        cancelled = db.scalar(select(func.count()).select_from(care_items).where(
            c.kind == "appointment", c.status == "cancelled", c.expires > stamp))
        requests = db.scalars(select(c.body).where(c.kind == "review", c.status == "pending", c.expires > stamp))
        return dict(ratings=len(scores), mean=round(sum(scores)/len(scores),1) if len(scores)>=5 else None,
                    unreviewed=unreviewed, cancelled=cancelled,
                    referrals=sum(bool(json.loads(body).get("referral_source")) for body in requests))
