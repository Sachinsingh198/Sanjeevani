import importlib
import sys

import pytest
from starlette.testclient import TestClient
from app.main import app

client = TestClient(app)


@pytest.fixture(autouse=True)
def init_db():
    from app.models import create_tables
    create_tables()


def test_face_landmarks_module_handles_missing_mediapipe(monkeypatch):
    # Exercise missing dependency handling without replacing the real module for later tests.
    spec = importlib.util.find_spec("app.cv.face_landmarks")
    module = importlib.util.module_from_spec(spec)
    monkeypatch.setitem(sys.modules, "mediapipe", None)
    spec.loader.exec_module(module)

    assert module.mp is None
    assert module.get_face_landmarker() is None

def test_chat_sync_offline_endpoint():
    payload = {
        "consultations": [
            {
                "conversation_id": "TEST-OFFLINE-SYNC-999",
                "summary": "Offline Consultation: Tulsi Kadha for dry cough",
                "tier": "Green",
                "user_message": "mujhe khansi hai",
                "created_at": "2026-09-25T14:00:00Z"
            }
        ]
    }

    response = client.post("/chat/sync-offline", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["synced_count"] == 1
    assert "TEST-OFFLINE-SYNC-999" in data["synced_ids"]

def test_chat_sync_offline_empty_list():
    response = client.post("/chat/sync-offline", json={"consultations": []})
    assert response.status_code == 200
    assert response.json()["synced_count"] == 0


def test_mixed_history_offline_turns_are_ordered_and_retry_safe(monkeypatch):
    from uuid import uuid4
    from datetime import datetime, timezone, timedelta
    from sqlalchemy import insert
    from app.core.auth import get_optional_current_user
    from app.db import get_db_connection, users_table, conversation_index_table, consultations_table
    from app.api import chat
    from app.agents.nodes import responder_node
    from langgraph.checkpoint.memory import MemorySaver
    from app.agents.graph import builder

    saver = MemorySaver()
    monkeypatch.setattr(chat, "checkpointer", saver)
    monkeypatch.setattr(chat, "sanjeevani_workflow", builder.compile(checkpointer=saver))
    monkeypatch.setattr(responder_node, "get_llm", lambda: None)
    mixed, offline, legacy, old_mixed = [str(uuid4()) for _ in range(4)]
    with get_db_connection() as conn:
        uid = conn.execute(insert(users_table).values(name="Test", phone=str(uuid4().int)[:10],
            role="patient", hashed_password="unused")).inserted_primary_key[0]
        conn.execute(insert(conversation_index_table).values(conversation_id=legacy,
                     user_id=uid, tier="Red", summary="Legacy offline session"))
        conn.execute(insert(consultations_table).values(conversation_id=old_mixed, user_id=uid,
                     tier="Green", created_at=datetime.now(timezone.utc).replace(tzinfo=None)-timedelta(days=1)))
        conn.execute(insert(conversation_index_table).values(conversation_id=old_mixed,
                     user_id=uid, tier="Red", summary="Legacy escalation"))
    user = {"id": uid, "role": "patient", "name": "Test"}
    monkeypatch.setitem(app.dependency_overrides, get_optional_current_user, lambda: user)
    response = client.post("/chat/message", json={"conversation_id": mixed, "message": "I have a headache"})
    assert response.json()["tier"] == "Green"
    now = datetime.now(timezone.utc)
    turn = dict(conversation_id=mixed, user_message="I cannot breathe", summary="Offline",
                turn_id="new", created_at=now.isoformat(), reply_text="Emergency guidance", tier="Red")
    payload = {"consultations": [turn, dict(turn, conversation_id=offline, turn_id="other"),
        dict(turn, turn_id="old", created_at=(now-timedelta(days=1)).isoformat(),
             tier="Green", user_message="Older turn", reply_text="Earlier reply")]}
    for _ in range(2):
        result = client.post("/chat/sync-offline", json=payload)
        assert result.status_code == 200, result.text
        assert result.json()["synced_turn_ids"] == ["new", "other", "old"]
    history = client.get("/chat/history").json()
    assert {r["conversation_id"]: r["tier"] for r in history} == {k: "Red" for k in (legacy, offline, mixed, old_mixed)}
    legacy_detail = client.get(f"/chat/history/{old_mixed}").json()
    assert legacy_detail["tier"] == "Red" and legacy_detail["turns"][-1]["legacy_summary"]
    for url in (f"/chat/history/{mixed}", f"/chat/history?conversation_id={mixed}"):
        detail = client.get(url).json()
        assert detail["tier"] == "Red"
        assert detail["final_recommendation"] == "Emergency guidance"
        assert [t["raw_user_message"] for t in detail["turns"]] == [
            "Older turn", "I have a headache", "I cannot breathe"]
    assert client.get(f"/chat/history/{mixed}").json()["phase"] == "EMERGENCY"


def test_offline_family_alert_receipt_and_staff_handoff(monkeypatch):
    from uuid import uuid4
    from sqlalchemy import insert
    from app.api import chat
    from app.core import alerts_service
    from app.core.auth import get_current_user, get_optional_current_user
    from app.db import get_db_connection, users_table
    from langgraph.checkpoint.memory import MemorySaver

    monkeypatch.setattr(chat, "checkpointer", MemorySaver())
    cid = str(uuid4())
    village = "Ward-" + cid[:6]
    with get_db_connection() as conn:
        uid = conn.execute(insert(users_table).values(name="Parent", phone=str(uuid4().int)[:10],
            role="patient", hashed_password="unused")).inserted_primary_key[0]
    patient = {"id": uid, "name": "Parent", "role": "patient", "village": village}
    worker = {"id": uid + 1, "role": "asha", "village": village, "name": "Worker"}
    monkeypatch.setitem(app.dependency_overrides, get_optional_current_user, lambda: patient)
    monkeypatch.setitem(app.dependency_overrides, get_current_user, lambda: worker)
    turn = dict(conversation_id=cid, turn_id=cid, member_id="fam-1", member_name="Child",
                user_message="I cannot breathe", summary="Offline", created_at="2024-01-01T01:00:00Z")
    payload = {"consultations": [turn]}
    with monkeypatch.context() as ctx:
        ctx.setattr(alerts_service, "record_emergency_alert", lambda **kwargs: None)
        assert client.post("/chat/sync-offline", json=payload).status_code == 503
    assert not client.get("/chat/history").json()
    for _ in range(2):
        assert client.post("/chat/sync-offline", json=payload).json()["synced_turn_ids"] == [cid]
    assert not chat._different_owner(cid, uid, "fam-1")
    assert chat._different_owner(cid, uid, "self")
    assert client.get("/chat/history").json()[0]["member_id"] == "fam-1"
    assert client.get("/chat/history/" + cid).json()["member_id"] == "fam-1"
    assert client.post("/chat/sync-offline", json={"consultations": [
        dict(turn, turn_id="new", member_id="self")]}).status_code == 409
    feed = "/asha/alerts?only_unacknowledged=false&open_only=true"
    alerts = [a for a in client.get(feed).json() if a["conversation_id"] == cid]
    assert len(alerts) == 1
    alert = alerts[0]
    assert alert["patient_name"] == "Child"
    assert alert["clinical_flags"][0] == "offline_report:2024-01-01T01:00:00Z"
    path = f"/asha/alerts/{alert['id']}"
    def submit(status, step):
        return client.post(path + "/outcome", json={"status": status, "expected_step": step}).status_code
    status_url = f"/activity/emergency-dispatch/{alert['id']}"
    assert client.get(status_url).status_code == 404
    assert submit("closed", 0) == 409
    assert client.post(path + "/acknowledge").status_code == 200
    worker["village"] = "Elsewhere"
    assert submit("contacted", 1) == 404
    worker["village"] = village
    assert submit("unreachable", 1) == 200
    assert submit("contacted", 1) == 409
    assert submit("closed", 2) == 409
    assert submit("contacted", 2) == 200
    assert submit("referred", 3) == 200
    assert submit("closed", 4) == 200
    assert submit("contacted", 5) == 409
    assert not client.get(feed).json()
    history = client.get("/asha/alerts?only_unacknowledged=false").json()[0]["events"]
    assert [event["status"] for event in history] == [
        "acknowledged", "unreachable", "contacted", "referred", "closed"]
    assert all(e["actor_id"] == worker["id"] and e["created_at"] for e in history)
    monkeypatch.setitem(app.dependency_overrides, get_current_user, lambda: patient)
    assert client.get(status_url).json() == {"status": "closed"}
    assert client.get("/activity/emergency-updates?member_id=self").json() == []
    updates = client.get("/activity/emergency-updates?member_id=fam-1").json()
    assert len(updates) == 1
    receipt = updates[0]
    assert set(receipt) == {"id", "source", "reported_at", "received_at", "events"}
    assert receipt["source"] == "offline" and receipt["id"] == alert["id"]
    assert receipt["reported_at"] == "2024-01-01T01:00:00Z"
    assert [e["status"] for e in receipt["events"]] == [e["status"] for e in history]
    assert all(set(e) == {"status", "at"} for e in receipt["events"])
    monkeypatch.setitem(app.dependency_overrides, get_current_user, lambda: worker)
    assert client.get("/activity/emergency-updates?member_id=fam-1").json() == []


def test_guest_sos_no_invented_location_or_phone(monkeypatch):
    from app.api import activity_api
    from app.core.alerts_service import get_emergency_alerts
    monkeypatch.setattr(activity_api, "send_emergency_dispatch_alerts", lambda **kw: {})
    monkeypatch.setattr(activity_api, "trigger_automated_emergency_calls", lambda **kw: {})
    response = client.post("/activity/emergency-dispatch", json={"patient_name": "Child"}).json()
    alert = next(a for a in get_emergency_alerts() if a["id"] == response["alert_id"])
    assert alert["phone"] == "--" and alert["village"] == "Unspecified Ward"
    monkeypatch.setattr(activity_api, "record_emergency_alert", lambda **kw: None)
    assert client.post("/activity/emergency-dispatch", json={}).json()["success"] is False


def test_sync_checks_account_before_saving_or_issuing_receipts(monkeypatch):
    from app.core.auth import get_optional_current_user
    from app.db import get_db_connection, consultations_table as turns
    from sqlalchemy import select
    from uuid import uuid4

    cid = str(uuid4())
    payload = {"account_id": 71, "consultations": [
        {"conversation_id": cid, "turn_id": "offline", "tier": "Red", "summary": "Example"}]}
    monkeypatch.setitem(app.dependency_overrides, get_optional_current_user, lambda: None)
    assert client.post("/chat/sync-offline", json=payload).status_code == 401
    assert client.post("/chat/sync-offline", json={"consultations": payload["consultations"]},
                       headers={"Authorization": "Bearer expired"}).status_code == 401
    monkeypatch.setitem(app.dependency_overrides, get_optional_current_user, lambda: {"id": 72})
    assert client.post("/chat/sync-offline", json=payload).status_code == 403
    with get_db_connection() as conn:
        assert not conn.scalar(select(turns.c.id).where(turns.c.conversation_id == cid))


def test_manual_alert_history_limits_reports_before_collecting_events(monkeypatch):
    from uuid import uuid4
    from app.api import activity_api
    from app.core import alerts_service
    from app.core.auth import get_current_user, get_optional_current_user
    from app.db import get_db_connection, users_table
    from sqlalchemy import insert
    with get_db_connection() as conn:
        uid = conn.execute(insert(users_table).values(name="Test", phone=str(uuid4().int)[:10],
            role="patient", hashed_password="unused")).inserted_primary_key[0]
    user = {"id": uid, "name": "Test", "role": "patient"}
    for dep in [get_current_user, get_optional_current_user]:
        monkeypatch.setitem(app.dependency_overrides, dep, lambda: user)
    monkeypatch.setattr(activity_api, "send_emergency_dispatch_alerts", lambda **kw: {})
    monkeypatch.setattr(activity_api, "trigger_automated_emergency_calls", lambda **kw: {})
    with get_db_connection() as conn:
        for i in range(21):
            alerts_service.record_emergency_alert(str(uuid4()), user_id=uid, member_id="self", conn=conn)
    response = client.post("/activity/emergency-dispatch", json={"member_id": "self"}).json()
    alert_id = response["alert_id"]
    assert alerts_service.acknowledge_emergency_alert(alert_id, "Example")
    rows = client.get("/activity/emergency-updates?member_id=self").json()
    assert len(rows) == 20 and rows[0]["id"] == alert_id
    assert rows[0]["source"] == ("demo" if response["block_real_108"] else "sos")
    assert rows[0]["events"][0]["status"] == "acknowledged"
    assert rows[-1]["events"] == []


def test_staff_queue_escalation_is_scoped_paged_and_clears_on_ack(monkeypatch):
    from app.core.auth import get_current_user
    from app.config import settings
    from app.db import emergency_alerts_table as alerts, get_db_connection
    from datetime import datetime, timedelta, timezone
    from sqlalchemy import insert
    from uuid import uuid4

    village = str(uuid4())
    monkeypatch.setattr(settings, "ALERT_ESCALATION_MINUTES", 10)
    worker = {"id": 991012, "role": "asha", "name": "Worker", "village": village}
    monkeypatch.setitem(app.dependency_overrides, get_current_user, lambda: worker)
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    with get_db_connection() as conn:
        def add(age, district=village, demo=False):
            return conn.execute(insert(alerts).values(
                conversation_id=("sos-" if demo else "") + str(uuid4()),
                clinical_flags='["sos_button", "demo"]' if demo else '[]',
                village=district, created_at=now-timedelta(minutes=age),
            )).inserted_primary_key[0]
        add(99, village+"-outside")
        add(90, demo=True)
        first = add(70)
        add(11)
        for _ in range(24):
            add(1)
    query = "/asha/alerts?open_only=true&only_unacknowledged=false&queue_page="
    feed = client.get(query+"1").json()
    assert (feed["overdue"], feed["total"], feed["pages"]) == (2,27,2)
    assert feed["items"][0]["id"] == first and feed["items"][0]["escalated"]
    assert sum(r["escalated"] for r in feed["items"]) == 2
    last = client.get(query+"2").json()["items"]
    assert len(last) == 2 and last[-1]["demo"] and not last[-1]["escalated"]
    assert client.post(f"/asha/alerts/{first}/acknowledge").status_code == 200
    updated = client.get(query+"1").json()
    assert (updated["overdue"], updated["unseen"], updated["total"]) == (1,26,27)
    worker["role"] = "admin"
    admin = client.get("/admin/alerts?open_only=true&queue_page=1").json()
    assert admin["overdue"] >= 2 and admin["total"] >= 28
