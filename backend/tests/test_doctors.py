from datetime import datetime, timedelta, timezone
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import insert

from app.core.auth import create_access_token
from app.db import get_db_connection, users_table as users
from app.main import app
from app.models import create_tables


@pytest.fixture
def doctors(monkeypatch):
    create_tables()
    monkeypatch.setenv("CARE_CLINICIAN_IDS", "")
    with get_db_connection() as db:
        people = []
        for role in ["admin", "patient", "patient", "admin"]:
            uid = db.execute(insert(users).values(name="Account", phone=str(uuid4()), role=role,
                                                   hashed_password="test")).inserted_primary_key[0]
            token = create_access_token({"user_id": uid, "role": role})
            people.append((uid, {"Authorization": "Bearer " + token}))
    credentials = dict(full_name="Verified Name", council="Test Council", registration=uuid4().hex,
                       qualification="Example", facility="Central clinic", consent=True)
    return TestClient(app), people, credentials


def review(row, action="approve"):
    return dict(revision=row["revision"], action=action, identity_checked=True,
                registration_checked=True, reference="Private check reference", feedback="Please correct details")


def test_access_lifecycle(doctors):
    c, ((_, admin), (uid, doctor), (_, patient), _), form = doctors
    path = f"/clinic/applications/{uid}"
    start = (datetime.now(timezone.utc) + timedelta(days=2)).replace(minute=0, second=0, microsecond=0)
    opening = dict(when=start.isoformat())
    assert c.post("/clinic/application", headers=doctor, json=dict(form, status="approved")).status_code == 422
    assert c.post("/clinic/application", headers=doctor, json=dict(form, consent=False)).status_code == 422
    assert c.post("/clinic/application", headers=doctor, json=form).status_code == 201
    assert c.post("/clinic/application", headers=doctor, json=form).status_code == 409
    assert c.get("/clinic/applications", headers=doctor).status_code == 403
    assert c.post("/clinic/slots", headers=doctor, json=opening).status_code == 403
    assert c.get("/clinic/application", headers=patient).json() == {"status": "new"}
    def row():
        return next(r for r in c.get("/clinic/applications", headers=admin).json() if r["uid"] == uid)
    decision = review(row())
    assert c.post(path, headers=doctor, json=decision).status_code == 403
    assert c.post(path, headers=admin, json=dict(decision, identity_checked=False)).status_code == 422
    assert c.post(path, headers=admin, json=dict(decision, registration_checked=False)).status_code == 422
    assert c.post(path, headers=admin, json=dict(decision, reference="")).status_code == 422
    assert c.post(path, headers=admin, json=dict(decision, action="reject")).status_code == 200
    assert c.get("/clinic/application", headers=doctor).json()["feedback"] == decision["feedback"]
    assert c.post("/clinic/application", headers=doctor, json=form).status_code == 201
    assert c.post(path, headers=admin, json=decision).status_code == 409
    assert c.post(path, headers=admin, json=review(row())).status_code == 200
    assert "reference" not in c.get("/clinic/application", headers=doctor).json()
    assert c.get("/community/inbox", headers=doctor).json()["clinician"]
    public = c.get("/community/inbox", headers=patient).json()["doctors"]
    assert public == [dict(id=uid, name=form["full_name"], assigned_phc=form["facility"])]
    assert c.post("/clinic/slots", headers=doctor, json=opening).status_code == 200
    slot = c.get("/clinic/slots", headers=patient).json()[0]
    assert slot["clinician_name"] == form["full_name"]
    booked = c.post(f"/clinic/slots/{slot['id']}/book", headers=patient,
                    json={"consent": True, "detail": "Example"}).json()["id"]
    assert c.get("/clinic/calls/"+booked, headers=doctor).status_code == 200
    assert c.post(path, headers=admin, json=review(row(), "revoke")).status_code == 200
    assert not c.get("/community/inbox", headers=doctor).json()["items"]
    assert not c.get("/community/inbox", headers=patient).json()["doctors"]
    assert c.get("/clinic/calls/"+booked, headers=doctor).status_code == 404
    assert c.post("/clinic/read", headers=doctor, json={"token": "x"*43}).status_code == 403
    assert c.post("/clinic/slots", headers=doctor, json=opening).status_code == 403


def test_duplicate_and_self_review(doctors):
    c, ((admin_id, admin), (uid, doctor), _, (_, reviewer)), form = doctors
    assert c.post("/clinic/application", headers=admin, json=form).status_code == 201
    changed = dict(form, council="test   COUNCIL", registration=form["registration"].upper())
    assert c.post("/clinic/application", headers=doctor, json=changed).status_code == 201
    decisions = {r["uid"]: review(r) for r in c.get("/clinic/applications", headers=admin).json()}
    path = f"/clinic/applications/{admin_id}"
    assert c.post(path, headers=admin, json=decisions[admin_id]).status_code == 403
    assert c.post(path, headers=reviewer, json=decisions[admin_id]).status_code == 200
    assert c.post(f"/clinic/applications/{uid}", headers=reviewer, json=decisions[uid]).status_code == 409


def test_legacy_revocation(doctors, monkeypatch):
    c, ((_, admin), (uid, doctor), _, _), form = doctors
    monkeypatch.setenv("CARE_CLINICIAN_IDS", str(uid))
    assert c.get("/clinic/application", headers=doctor).json()["status"] == "approved"
    assert c.post("/clinic/application", headers=doctor, json=form).status_code == 409
    assert c.post(f"/clinic/applications/{uid}", headers=admin, json=review({"revision":"legacy"}, "revoke")).status_code == 200
    assert not c.get("/community/inbox", headers=doctor).json()["clinician"]
    assert c.post("/clinic/application", headers=doctor, json=form).status_code == 201
    assert not c.get("/community/inbox", headers=doctor).json()["clinician"]


def test_shared_demo_account_cannot_review_or_apply(doctors):
    c, _, form = doctors
    with get_db_connection() as db:
        uid = db.scalar(users.select().with_only_columns(users.c.id).where(users.c.phone == "admin"))
        if uid is None:
            uid = db.execute(insert(users).values(name="Demo", phone="admin", role="admin",
                                                  hashed_password="test")).inserted_primary_key[0]
    auth = {"Authorization": "Bearer " + create_access_token({"user_id": uid, "role": "admin"})}
    assert c.get("/clinic/applications", headers=auth).status_code == 403
    assert c.post("/clinic/application", headers=auth, json=form).status_code == 403
