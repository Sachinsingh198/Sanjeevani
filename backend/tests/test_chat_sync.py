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
