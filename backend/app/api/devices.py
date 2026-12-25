"""Session inventory, revocation and optional authenticator enrollment."""
import base64
import time
from datetime import timedelta
from uuid import uuid4
import pyotp
from cryptography.fernet import Fernet
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.kdf.hkdf import HKDF
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel
from sqlalchemy import delete, insert, select, update, func

from app.api.community import now
from app.core.auth import needs_factor, check_individual
from app.config import settings
from app.core.limiter import limiter
from app.core.auth import get_current_user, verify_password, create_access_token, create_refresh_token
from app.db import get_db_connection, users_table
from app.db.schema import devices, factors

def private(response: Response):
    response.headers["Cache-Control"] = "private, no-store"


router = APIRouter(prefix="/devices", tags=["Account access"], dependencies=[Depends(private)])
d, f = devices.c, factors.c


def box():
    key = HKDF(algorithm=hashes.SHA256(), length=32, salt=None, info=b"sj/authenticator/v1").derive(
        settings.JWT_REFRESH_SECRET_KEY.encode())
    return Fernet(base64.urlsafe_b64encode(key))


def check(db, uid, code, active=True):
    factor = db.execute(select(factors).where(f.uid == uid, f.active == active)).first()
    if not factor:
        if active:
            return
        raise HTTPException(409, "Start setup again")
    if not active and factor.created < now() - timedelta(minutes=10):
        raise HTTPException(409, "Setup expired")
    counter = int(time.time()) // 30
    totp = pyotp.TOTP(box().decrypt(factor.secret.encode()).decode())
    if not code or not totp.verify(code) or not db.execute(update(factors).where(
            f.uid == uid, f.active == active, f.secret == factor.secret, f.counter < counter
    ).values(counter=counter, active=True)).rowcount:
        raise HTTPException(401, "Enter your password and a fresh authenticator code")


def issue(db, user, request, code=None):
    check_individual(user)
    uid = user["id"]
    check(db, uid, code)
    sid = str(uuid4())
    version = user.get("token_version") or 0
    stamp = now()
    db.execute(delete(devices).where(d.uid == uid, d.expires <= stamp))
    db.execute(insert(devices).values(id=sid, uid=uid, version=version, seen=stamp,
        agent=request.headers.get("user-agent", "")[:180] if request else "",
        expires=stamp+timedelta(days=settings.JWT_REFRESH_EXPIRE_DAYS)))
    claims = dict(user_id=uid, token_version=version, sid=sid)
    return create_access_token(dict(claims, role=user["role"])), create_refresh_token(claims)


@router.get("")
def inventory(user=Depends(get_current_user)):
    with get_db_connection() as db:
        rows = db.execute(select(devices).where(d.uid == user["id"], d.expires > now(),
            d.version == (user.get("token_version") or 0)).order_by(d.seen.desc()))
        from app.core.operations import alerts
        return {"required": needs_factor(db, user), "warning": bool(alerts(user["id"])),
                "enabled": bool(db.scalar(select(f.active).where(f.uid == user["id"]))),
                "devices": [dict(id=r.id, current=r.id == user.get("_sid"),
                                 agent=r.agent, seen=r.seen.isoformat()+"Z") for r in rows]}


@router.post("/{sid}/revoke")
def revoke(sid: str, user=Depends(get_current_user)):
    with get_db_connection() as db:
        if not db.execute(delete(devices).where(d.uid == user["id"], d.id == sid)).rowcount:
            raise HTTPException(404)
    return {"success": True}


class Proof(BaseModel):
    password: str
    code: str = ""


@router.post("/factor/{action}")
@limiter.limit("5/minute")
def factor(action: str, proof: Proof, request: Request, user=Depends(get_current_user)):
    uid = user["id"]
    if not verify_password(proof.password, user["hashed_password"]):
        raise HTTPException(403, "Check your current password")
    with get_db_connection() as db:
        row = db.execute(select(factors).where(f.uid == uid).with_for_update()).first()
        if action == "start" and not (row and row.active):
            secret = pyotp.random_base32()
            db.execute(delete(factors).where(f.uid == uid, f.active.is_(False)))
            db.execute(insert(factors).values(uid=uid, created=now(), active=False,
                secret=box().encrypt(secret.encode()).decode(), counter=-1))
            return {"uri": pyotp.TOTP(secret).provisioning_uri(name=str(uid), issuer_name="Sanjeevani")}
        if action == "confirm" and row and not row.active:
            check(db, uid, proof.code, False)
        elif action == "disable" and row and row.active:
            if needs_factor(db, user):
                raise HTTPException(403, "Staff accounts require two-step sign-in")
            check(db, uid, proof.code)
            db.execute(delete(factors).where(f.uid == uid))
        else:
            raise HTTPException(409, "Check setup status")
        db.execute(update(users_table).where(users_table.c.id == uid).values(
            token_version=func.coalesce(users_table.c.token_version, 0)+1))
        db.execute(delete(devices).where(d.uid == uid))
    return {"success": True}
