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
    care.users.create(db)
    care.items.create(db)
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
