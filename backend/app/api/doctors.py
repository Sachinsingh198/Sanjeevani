"""Verified clinicians are a capability on an existing account, never a signup role."""
import hashlib
import os
import unicodedata
from datetime import datetime, timezone
from typing import Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import and_, delete, func, insert, or_, select, update
from sqlalchemy.exc import IntegrityError

from app.core.activity_logger import log_activity
from app.core.auth import get_current_user, require_role
from app.db import get_db_connection, users_table as users
from app.db.schema import doctor_applications as applications, care_items, team_settings


def private(response: Response):
    response.headers["Cache-Control"] = "private, no-store"


router = APIRouter(prefix="/clinic", tags=["Doctor registration"], dependencies=[Depends(private)])
a, u = applications.c, users.c
demo_accounts = ("admin", "asha", "patient")


def legacy_ids():
    return {int(i) for i in os.getenv("CARE_CLINICIAN_IDS", "").split(",") if i.strip().isdigit()}


def directory():
    """Only approved public fields. An explicit decision supersedes the old allowlist."""
    return select(
        u.id, func.coalesce(a.full_name, u.name).label("name"),
        func.coalesce(a.facility, u.assigned_phc).label("assigned_phc"),
    ).select_from(users.outerjoin(applications, a.uid == u.id)).where(
        u.phone.not_in(demo_accounts),
        or_(a.status == "approved", and_(a.uid.is_(None), u.id.in_(legacy_ids()))))


def clinician_ids():
    return directory().with_only_columns(u.id)


def clinician_profile(db, uid):
    return db.execute(directory().where(u.id == uid)).mappings().one_or_none()


class Credentials(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    full_name: str = Field(min_length=2, max_length=120)
    council: str = Field(min_length=3, max_length=120)
    registration: str = Field(min_length=2, max_length=60)
    qualification: str = Field(min_length=2, max_length=100)
    facility: str = Field(min_length=2, max_length=120)
    consent: Literal[True]


class Review(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    revision: str = Field(min_length=1, max_length=36)
    action: Literal["approve", "reject", "revoke"]
    identity_checked: bool = Field(False, strict=True)
    registration_checked: bool = Field(False, strict=True)
    reference: str = Field("", max_length=160)
    feedback: str = Field("", max_length=400)


def now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def normalize(value):
    return "".join(char for char in unicodedata.normalize("NFKC", value).casefold() if char.isalnum())


def public_status(row, admin=False):
    result = {key: row[key] for key in ("uid", "status", "full_name", "council", "registration",
                                          "qualification", "facility", "feedback")}
    for key in ("submitted", "reviewed"):
        result[key] = row[key].isoformat() + "Z" if row[key] else None
    if admin:
        result.update({k: row[k] for k in ("revision", "reviewer", "reference", "account_name")})
    return result


def personal(user=Depends(get_current_user)):
    if user.get("phone") in demo_accounts:
        raise HTTPException(403, "Use an individual account. Shared demo accounts cannot apply or review.")
    return user


def administrator(admin=Depends(require_role("admin"))):
    return personal(admin)


def audit(db, user, uid, state):
    subject = "Field access" if state.startswith("field_") else "Doctor access"
    if not log_activity(user_id=user["id"], user_role=user["role"], user_name=user.get("name"),
                        action="DOCTOR_" + state.upper(), description=f"{subject} for account #{uid} · {state}",
                        conn=db):
        raise HTTPException(503, "Could not record the decision. Try again.")


@router.get("/application")
def status(user=Depends(personal)):
    with get_db_connection() as db:
        row = db.execute(select(applications).where(a.uid == user["id"])).mappings().first()
        if row:
            return public_status(row)
        return {"status": "approved" if user["id"] in legacy_ids() else "new"}


@router.post("/application", status_code=201)
def apply(entry: Credentials, user=Depends(personal)):
    uid = user["id"]
    if not all(normalize(v) for v in entry.model_dump(exclude={"consent"}).values()):
        raise HTTPException(422, "Enter complete registration details.")
    values = dict(**entry.model_dump(exclude={"consent"}), status="pending", submitted=now(),
                  revision=str(uuid4()), reviewed=None, reviewer=None, feedback=None, reference=None)
    try:
        with get_db_connection() as db:
            row = db.execute(select(a.status).where(a.uid == uid)).first()
            if not row and uid not in legacy_ids():
                db.execute(insert(applications).values(uid=uid, **values))
            elif row and row.status in ("rejected", "revoked"):
                updated = db.execute(update(applications).where(a.uid == uid, a.status == row.status).values(**values))
                if not updated.rowcount:
                    raise HTTPException(409, "Application changed. Refresh and try again.")
            else:
                raise HTTPException(409, "Already approved or awaiting review.")
            audit(db, user, uid, "pending")
    except IntegrityError:
        raise HTTPException(409, "Application already received.")
    return {"status": "pending"}


@router.get("/applications")
def queue(admin=Depends(administrator)):
    with get_db_connection() as db:
        rows = db.execute(select(applications, u.name.label("account_name")).join(users, u.id == a.uid)
                          .order_by(a.submitted.desc())).mappings()
        result = [public_status(row, True) for row in rows]
        for row in db.execute(directory().where(a.uid.is_(None))):
            result.append(dict(uid=row.id, status="approved", revision="legacy", full_name=row.name,
                               account_name=row.name, facility=row.assigned_phc))
        profiles = {r.uid:r for r in db.execute(select(team_settings))}
        for data in result:
            profile = profiles.get(data["uid"])
            if profile:
                data["specialty"] = profile.specialty
                data["renewal"] = profile.renewal.isoformat()+"Z" if profile.renewal else None
        return result


@router.post("/applications/{uid}")
def decide(uid: int, decision: Review, admin=Depends(administrator)):
    if uid == admin["id"]:
        raise HTTPException(403, "Another administrator must review your account.")
    state = {"approve": "approved", "reject": "rejected", "revoke": "revoked"}[decision.action]
    if state == "approved":
        if not (decision.identity_checked and decision.registration_checked and len(decision.reference) >= 4):
            raise HTTPException(422, "Confirm identity, current registration and the verification source.")
    elif len(decision.feedback) < 4:
        raise HTTPException(422, "Explain the decision to the applicant.")
    stamp = now()
    values = dict(status=state, reviewed=stamp, reviewer=admin["id"], revision=str(uuid4()),
                  reference=decision.reference if state == "approved" else None,
                  feedback=decision.feedback if state != "approved" else None, approved_key=None)
    stale = HTTPException(409, "This review has changed. Refresh the list.")
    try:
        with get_db_connection() as db:
            if decision.revision == "legacy" and state == "revoked":
                person = db.execute(directory().where(u.id == uid, a.uid.is_(None))).first()
                if not person:
                    raise stale
                db.execute(insert(applications).values(uid=uid, full_name=person.name[:120],
                                                       submitted=stamp, **values))
            else:
                where = and_(a.uid == uid, a.revision == decision.revision,
                             a.status == ("approved" if state == "revoked" else "pending"))
                row = db.execute(select(applications).where(where)).first()
                if not row:
                    raise stale
                if state == "approved":
                    key = normalize(row.council) + "|" + normalize(row.registration)
                    values["approved_key"] = hashlib.sha256(key.encode()).hexdigest()
                if not db.execute(update(applications).where(where).values(**values)).rowcount:
                    raise stale
            if state == "revoked":
                db.execute(update(team_settings).where(team_settings.c.uid == uid).values(specialty=None, renewal=None, languages=None))
                c = care_items.c
                db.execute(delete(care_items).where(c.owner == uid, c.kind == "slot", c.status == "open"))
            audit(db, admin, uid, state)
    except IntegrityError:
        raise HTTPException(409, "Registration already approved or application changed. Review the list.")
    return {"status": state}
