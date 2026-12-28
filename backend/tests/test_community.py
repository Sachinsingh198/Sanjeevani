from datetime import datetime, timedelta, timezone

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, insert
from sqlalchemy.pool import StaticPool

from app.api import community as care


@pytest.fixture
def service(monkeypatch):
    db = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    from app.db.schema import doctor_applications, team_settings, clinic_leave
    care.schedules.create(db)
    team_settings.create(db)
    clinic_leave.create(db)
    care.users.create(db)
    doctor_applications.create(db)
    care.items.create(db)
    care.visit_extras.create(db)
    with db.begin() as conn:
        for i, role in enumerate(["patient", "patient", "asha", "asha", "admin"], 1):
            conn.execute(insert(care.users).values(id=i, name=str(i), role=role, phone=str(i), hashed_password="fixture"))
    monkeypatch.setattr(care, "get_db_connection", db.begin)
    monkeypatch.setenv("CARE_STAFF_IDS", "3,5")
    app = FastAPI()
    app.include_router(care.router)
    account = {"id": 1, "role": "patient"}
    app.dependency_overrides[care.get_current_user] = lambda: account
    with TestClient(app) as client:
        yield client, account
    db.dispose()


def test_publish_and_expire(service):
    client, account = service
    setup = {"kind": "facility", "title": "Test clinic", "source": "test", "place": "district", "consent": True}
    post = lambda: client.post("/community/items", json=setup)
    assert post().status_code == 403
    account.update(id=4, role="asha")
    assert post().status_code == 403
    account.update(id=3)
    row = post().json()
    assert client.get("/community/directory").json() == []
    path = "/community/items/" + row["id"]
    assert client.post(path + "/publish").status_code == 403
    account.update(id=5, role="admin")
    assert client.post(path + "/publish").status_code == 200
    published = client.get("/community/directory").json()[0]
    assert published["title"] == "Test clinic" and "owner" not in published
    assert client.post(path + "/remove").status_code == 200
    assert client.get("/community/directory").json() == []


def test_request_is_addressed(service):
    client, account = service
    request = {"kind":"callback", "title":"call", "place":"village", "phone":"1234567890", "recipient":3}
    assert client.post("/community/items", json=request).status_code == 422
    response = client.post("/community/items", json=dict(request, consent=True)).json()
    path = "/community/items/" + response["id"]
    for uid, role in [(2, "patient"), (4, "asha"), (5, "admin")]:
        account.update(id=uid, role=role)
        assert not client.get("/community/inbox").json()["items"]
        assert client.post(path + "/accept").status_code == 403
    account.update(id=3, role="asha")
    assert client.post(path + "/accept").json()["status"] == "accepted"
    assert client.post(path + "/complete").json()["status"] == "done"


@pytest.mark.parametrize("allowed", [True, False])
def test_revocation(service, allowed):
    client, account = service
    share = client.post("/community/items", json={"kind":"share","recipient":2,"title":"only this",
                        "allow_proposals":allowed, "consent":True}).json()["id"]
    account.update(id=2)
    assert client.get("/community/inbox").json()["items"][0]["title"] == "only this"
    payload = {"kind":"proposal","parent":share,"title":"visit","consent":True,
               "when":(datetime.now(timezone.utc)+timedelta(days=1)).isoformat()}
    assert client.post("/community/items", json=payload).status_code == (201 if allowed else 403)
    account.update(id=1)
    assert client.post("/community/items/" + share + "/remove").status_code == 200
    account.update(id=2)
    assert not client.get("/community/inbox").json()["items"]
    assert client.post("/community/items", json=payload).status_code == 403


def test_clinician_consent_scope_and_revocation(service, monkeypatch):
    client, account = service
    req = {"kind": "appointment", "recipient": 2, "consent": True, "title": "Visit",
           "detail": "Approved summary", "when": (datetime.now(timezone.utc)+timedelta(days=10)).isoformat()}
    assert client.post("/community/items", json=req).status_code == 422
    monkeypatch.setenv("CARE_CLINICIAN_IDS", "2")
    assert client.get("/community/inbox").json()["doctors"][0]["id"] == 2
    path = "/community/items/" + client.post("/community/items", json=req).json()["id"]
    account.update(id=5, role="admin")
    assert not client.get("/community/inbox").json()["items"]
    assert client.post(path + "/accept").status_code == 403
    account.update(id=2, role="patient")
    assert client.post(path + "/accept").json()["status"] == "accepted"
    monkeypatch.setenv("CARE_CLINICIAN_IDS", "")
    assert not client.get("/community/inbox").json()["items"]
    assert client.post(path + "/complete").status_code == 403
    account.update(id=1)
    assert client.post(path + "/remove").status_code == 200


def test_worker_scoping_and_replay(service, monkeypatch):
    from app.api import asha
    from app.core import activity_logger
    from app.db.schema import patient_encounters_table, emergency_alerts_table, field_followups, field_visit_dates

    with care.get_db_connection() as conn:
        patient_encounters_table.create(conn)
        field_followups.create(conn)
        field_visit_dates.create(conn)
        emergency_alerts_table.create(conn)
    monkeypatch.setattr(asha, "get_db_connection", care.get_db_connection)
    monkeypatch.setattr(activity_logger, "log_activity", lambda **kwargs: None)
    user = {"id": 3, "role": "asha", "name": "Worker"}
    record = asha.PatientEncounterItem(id="REC-1", name="A", tier="Red", createdAt=datetime.now(timezone.utc)-timedelta(days=2))
    request = asha.SyncBatchRequest(encounters=[record])
    for _ in range(2):
        assert asha.sync_batch_encounters(request, user).ids == ["REC-1"]
    with care.get_db_connection() as conn:
        assert len(conn.execute(care.select(emergency_alerts_table)).all()) == 1
    restored = asha.list_synced_encounters(user=user)[0]
    assert datetime.fromisoformat(restored["createdAt"].replace("Z", "+00:00")) == record.createdAt
    request.encounters[0].name = "B"
    with pytest.raises(asha.HTTPException) as conflict:
        asha.sync_batch_encounters(request, user)
    assert conflict.value.status_code == 409
    second = dict(user, id=4)
    assert not asha.list_synced_encounters(user=second)
    asha.sync_batch_encounters(request, second)
    assert asha.list_synced_encounters(user=user)[0]["name"] == "A"
    assert asha.list_synced_encounters(user=second)[0]["name"] == "B"


def test_review_response_is_private(service,monkeypatch):
    client, account = service
    monkeypatch.setenv("CARE_CLINICIAN_IDS", "2")
    req = {"kind":"review","title":"Review","detail":"Patient-approved text","member":"child","recipient":2,"consent":True}
    path = "/community/items/" + client.post("/community/items",json=req).json()["id"]
    account.update(id=2)
    assert "member" not in client.get("/community/inbox").json()["items"][0]
    assert client.post(path+"/accept").status_code == 200
    assert client.post(path+"/complete").status_code == 422
    assert client.post(path+"/complete",json={"note":"Reviewed"}).status_code == 200
    account.update(id=1)
    row = client.get("/community/inbox").json()["items"][0]
    assert row["response"] == "Reviewed" and row["member"] == "child"
