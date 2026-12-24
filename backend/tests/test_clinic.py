from datetime import datetime, timezone, timedelta
from urllib.parse import parse_qs, urlparse
from uuid import uuid4

import pyotp
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import insert

from app.core.auth import hash_password
from app.db import get_db_connection, users_table
from app.main import app
from app.models import create_tables


@pytest.fixture
def clinic(monkeypatch):
    create_tables()
    ids = []
    headers = []
    client = TestClient(app)
    password = uuid4().hex
    with get_db_connection() as conn:
        hashed = hash_password(password)
        for _ in range(3):
            phone = "9"+str(uuid4().int)[:9]
            ids.append(conn.execute(insert(users_table).values(phone=phone, name="Test",
                role="patient", hashed_password=hashed)).inserted_primary_key[0])
    monkeypatch.setenv("CARE_CLINICIAN_IDS", str(ids[0]))
    for uid in ids:
        from app.core.auth import create_access_token
        headers.append({"Authorization": "Bearer "+create_access_token({"user_id": uid, "role": "patient"})})
    return client, headers, password, phone


def test_booking_and_video(clinic):
    client, (dr, a, b), _, _ = clinic
    start = (datetime.now(timezone.utc)+timedelta(days=2)).replace(minute=0, second=0, microsecond=0)
    assert client.post("/clinic/slots", headers=a, json={"when": start.isoformat()}).status_code == 403
    assert client.post("/clinic/slots", headers=dr, json={"when": start.isoformat()}).status_code == 200
    slot = client.get("/clinic/slots", headers=a).json()[0]["id"]
    path = f"/clinic/slots/{slot}/book"
    body = {"detail": "Only this", "consent": True}
    key = client.post(path, headers=a, json=body).json()["id"]
    assert client.post(path, headers=b, json=body).status_code == 409
    call = "/clinic/calls/"+key
    assert client.get(call, headers=b).status_code == 404
    assert client.post(call, headers=dr, json={"kind":"offer", "call":"test", "sdp":"data"}).status_code == 200
    assert client.get(call, headers=a).json()["signal"]["sdp"] == "data"
    assert client.post(f"/community/items/{key}/complete", headers=dr,
        json={"note":"reviewed", "prescription":"test only"}).status_code == 200
    assert client.get(call, headers=a).status_code == 404
    assert client.get("/community/inbox", headers=a).json()["items"][0]["response"] == "reviewed"


def test_passport(clinic):
    client, (dr, a, b), _, _ = clinic
    grant = client.post("/clinic/passes", headers=a, json={"summary":"private", "consent": True}).json()
    key = {"token": grant["token"]}
    assert client.post("/clinic/read", headers=b, json=key).status_code == 403
    assert client.post("/clinic/read", headers=dr, json=key).json() == {"summary":"private"}
    assert client.post("/clinic/read", headers=dr, json=key).status_code == 404
    assert client.get("/clinic/history", headers=a).json()[0]["status"] == "opened"
    assert not client.get("/community/inbox", headers=dr).json()["items"]


def test_devices_and_authenticator(clinic):
    client, (_, _, owner), password, phone = clinic
    payload = {"identifier": phone, "password":password}
    session = client.post("/auth/login", json=payload).json()
    auth = {"Authorization":"Bearer "+session["access_token"]}
    sid = client.get("/devices", headers=auth).json()["devices"][0]["id"]
    assert client.post("/devices/"+sid+"/revoke", headers=owner).status_code == 200
    assert client.get("/auth/me", headers=auth).status_code == 401
    assert client.post("/auth/refresh", json={"refresh_token":session["refresh_token"]}).status_code == 401
    uri = client.post("/devices/factor/start", headers=owner, json={"password":password}).json()["uri"]
    code = pyotp.TOTP(parse_qs(urlparse(uri).query)["secret"][0]).now()
    assert client.post("/devices/factor/confirm", headers=owner, json={"password":password,"code":code}).status_code == 200
    assert client.post("/auth/login", json=payload).status_code == 401
    assert client.post("/auth/login", json=dict(payload, authenticator=code)).status_code == 401


def test_manual_visit_cannot_overlap_booking(clinic):
    client, (dr, a, _), _, _ = clinic
    doctor_id = client.get("/auth/me", headers=dr).json()["id"]
    start = (datetime.now(timezone.utc)+timedelta(days=2)).replace(minute=0, second=0, microsecond=0)
    payload = {"kind":"appointment", "title":"Visit", "detail":"Example", "consent":True,
               "recipient":doctor_id, "when":start.isoformat()}
    ids = [client.post("/community/items", json=payload, headers=a).json()["id"] for _ in range(2)]
    for key, expected in zip(ids, (200, 409)):
        assert client.post("/community/items/"+key+"/accept", headers=dr).status_code == expected
    assert client.post("/community/items/"+ids[0]+"/remove", headers=a).status_code == 200
    assert client.post("/community/items/"+ids[1]+"/accept", headers=dr).status_code == 200


def test_active_slot_survives_cleanup(clinic, monkeypatch):
    client, (dr, a, b), _, _ = clinic
    start = (datetime.now(timezone.utc)+timedelta(days=1)).replace(minute=0, second=0, microsecond=0)
    assert client.post("/clinic/slots", headers=dr, json={"when": start.isoformat()}).status_code == 200
    slot = client.get("/clinic/slots", headers=a).json()[0]
    body = {"detail": "Example", "consent": True}
    assert client.post(f"/clinic/slots/{slot['id']}/book", headers=a, json=body).status_code == 200
    # New community requests clean up expired items, including old openings.
    monkeypatch.setattr("app.api.community.now", lambda: start.replace(tzinfo=None) + timedelta(minutes=2))
    payload = dict(body, kind="appointment", title="Visit", recipient=slot["doctor"],
                   when=(start + timedelta(minutes=5)).isoformat())
    key = client.post("/community/items", json=payload, headers=b).json()["id"]
    assert client.post(f"/community/items/{key}/accept", headers=dr).status_code == 409


def test_revoke_before_open(clinic):
    client, (dr, a, other), _, _ = clinic
    grant = client.post("/clinic/passes", headers=a, json={"summary":"example", "consent": True}).json()
    active = client.get("/clinic/history", headers=a).json()[0]
    url = "/clinic/passes/"+active["id"]+"/revoke"
    assert client.post(url, headers=other).status_code == 404
    assert client.post(url, headers=a).status_code == 200
    assert client.post("/clinic/read", headers=dr, json={"token":grant["token"]}).status_code == 404


def test_repeatability():
    from io import StringIO
    from scripts.photo_repeatability import evaluate
    rows = evaluate(StringIO("method,device_group,first,repeat,reference\nA,test,4,6,3\nA,test,4,4,5\n"))
    assert rows[0]["mean_bias"] == 0
    assert rows[0]["median_repeat_difference"] == 1
    with pytest.raises(ValueError):
        evaluate(StringIO("name,first,repeat,reference\n"))
