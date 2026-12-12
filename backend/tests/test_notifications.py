"""
Tests for JWT 'sub' claim persistence and live notification schedules API:
- JWT access & refresh tokens include both 'sub' and 'user_id' claims
- Notification schedule CRUD, bulk sync, due_now detection, ack transitions
- ntfy preferences validation and dispatch-due cooldown behavior
"""
import os
import uuid
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

os.environ.setdefault("APP_ENV", "development")

from app.main import app  # noqa: E402
from app.core.auth import decode_access_token, decode_refresh_token  # noqa: E402


client = TestClient(app)


def _register_and_headers():
    suffix = uuid.uuid4().hex[:8]
    phone = f"9{int(uuid.uuid4().int % 900000000 + 100000000)}"
    res = client.post(
        "/auth/register",
        json={
            "name": f"Notif User {suffix}",
            "phone": phone,
            "password": "Password123!",
            "role": "patient",
            "village": "Chamoli",
        },
    )
    assert res.status_code in (200, 201), res.text
    data = res.json()
    return data, {"Authorization": f"Bearer {data['access_token']}"}


def test_jwt_tokens_include_sub_and_user_id_claims():
    data, _ = _register_and_headers()
    access_payload = decode_access_token(data["access_token"])
    refresh_payload = decode_refresh_token(data["refresh_token"])

    uid = data["user"]["id"]
    assert access_payload["user_id"] == uid
    assert access_payload["sub"] == str(uid)
    assert refresh_payload["user_id"] == uid
    assert refresh_payload["sub"] == str(uid)

    refreshed = client.post("/auth/refresh", json={"refresh_token": data["refresh_token"]})
    assert refreshed.status_code == 200, refreshed.text
    refreshed_payload = decode_access_token(refreshed.json()["access_token"])
    assert refreshed_payload["sub"] == str(uid)


def test_notification_schedule_lifecycle_across_all_categories():
    _, headers = _register_and_headers()
    past_due = (datetime.now(timezone.utc) - timedelta(minutes=10)).strftime("%Y-%m-%dT%H:%M:%SZ")

    # 1. Create due medicine reminder, yoga, meditation, and previous-query follow-up
    payloads = [
        {
            "client_uid": "med-tulsi-1",
            "category": "medicine",
            "title": "Tulsi + Ginger Kadha",
            "body": "1 cup warm decoction after breakfast",
            "schedule_kind": "daily",
            "time_of_day": "08:00",
            "timezone_offset_minutes": 330,
            "next_due_at": past_due,
        },
        {
            "client_uid": "yoga-daily-1",
            "category": "yoga",
            "title": "Morning Yoga Practice",
            "body": "15 mins Surya Namaskar & Tadasana",
            "schedule_kind": "daily",
            "time_of_day": "06:30",
            "timezone_offset_minutes": 330,
        },
        {
            "client_uid": "meditation-daily-1",
            "category": "meditation",
            "title": "Evening Pranayama",
            "body": "Anulom Vilom 10 mins",
            "schedule_kind": "daily",
            "time_of_day": "20:30",
            "timezone_offset_minutes": 330,
        },
        {
            "client_uid": "fu-conv-99",
            "category": "followup",
            "title": "Health Check-In: Throat Pain",
            "body": "How is your sore throat from earlier today?",
            "schedule_kind": "once",
            "next_due_at": past_due,
            "meta": {"conversationId": "conv-99", "queryText": "sore throat and mild fever"},
        },
    ]

    created_ids = {}
    for p in payloads:
        res = client.post("/notifications/schedules", json=p, headers=headers)
        assert res.status_code == 200, res.text
        sched = res.json()["schedule"]
        created_ids[p["client_uid"]] = sched["id"]
        assert sched["category"] == p["category"]

    # List & check due_now
    list_res = client.get("/notifications/schedules", headers=headers)
    assert list_res.status_code == 200
    items = {s["client_uid"]: s for s in list_res.json()["schedules"]}
    assert items["med-tulsi-1"]["due_now"] is True
    assert items["fu-conv-99"]["due_now"] is True
    assert items["yoga-daily-1"]["due_now"] is False

    # 2. Snooze follow-up by 45 mins -> no longer due_now
    ack_snooze = client.post(
        f"/notifications/schedules/{created_ids['fu-conv-99']}/ack",
        json={"action": "snooze", "snooze_minutes": 45},
        headers=headers,
    )
    assert ack_snooze.status_code == 200
    assert ack_snooze.json()["schedule"]["due_now"] is False
    assert ack_snooze.json()["schedule"]["status"] == "active"

    # 3. Acknowledge daily medicine as 'taken' -> remains active, advances due date into future
    ack_taken = client.post(
        f"/notifications/schedules/{created_ids['med-tulsi-1']}/ack",
        json={"action": "taken", "timezone_offset_minutes": 330},
        headers=headers,
    )
    assert ack_taken.status_code == 200
    med_after = ack_taken.json()["schedule"]
    assert med_after["status"] == "active"
    assert med_after["due_now"] is False

    # 4. Complete follow-up as 'better' -> status completed
    ack_better = client.post(
        f"/notifications/schedules/{created_ids['fu-conv-99']}/ack",
        json={"action": "better"},
        headers=headers,
    )
    assert ack_better.status_code == 200
    assert ack_better.json()["schedule"]["status"] == "completed"

    # 5. Upsert / sync idempotency via client_uid (no duplicates)
    sync_res = client.post(
        "/notifications/schedules/sync",
        json={
            "schedules": [
                {
                    "client_uid": "yoga-daily-1",
                    "category": "yoga",
                    "title": "Updated Morning Yoga",
                    "body": "20 mins stretching",
                    "schedule_kind": "daily",
                    "time_of_day": "06:45",
                    "timezone_offset_minutes": 330,
                }
            ],
            "timezone_offset_minutes": 330,
        },
        headers=headers,
    )
    assert sync_res.status_code == 200
    synced = [s for s in sync_res.json()["schedules"] if s["client_uid"] == "yoga-daily-1"]
    assert len(synced) == 1
    assert synced[0]["title"] == "Updated Morning Yoga"


def test_notification_preferences_and_ntfy_dispatch():
    _, headers = _register_and_headers()

    # Invalid topic with slash/space must be rejected (prevents SSRF)
    bad = client.put(
        "/notifications/preferences",
        json={"ntfy_topic": "evil/path", "push_enabled": True},
        headers=headers,
    )
    assert bad.status_code == 422

    # Valid topic saves cleanly
    good = client.put(
        "/notifications/preferences",
        json={"ntfy_topic": "sanjeevani-test-topic-99", "push_enabled": True, "timezone_offset_minutes": 330},
        headers=headers,
    )
    assert good.status_code == 200
    assert good.json()["ntfy_topic"] == "sanjeevani-test-topic-99"

    # Create 1 due reminder
    past_due = (datetime.now(timezone.utc) - timedelta(minutes=2)).strftime("%Y-%m-%dT%H:%M:%SZ")
    client.post(
        "/notifications/schedules",
        json={
            "client_uid": "med-push-1",
            "category": "medicine",
            "title": "Ashwagandha Night Dose",
            "body": "1 tsp warm milk",
            "schedule_kind": "daily",
            "time_of_day": "21:30",
            "next_due_at": past_due,
        },
        headers=headers,
    )

    with patch("app.api.notifications.send_ntfy_push", return_value=True) as mock_push:
        disp1 = client.post("/notifications/dispatch-due", headers=headers)
        assert disp1.status_code == 200
        assert disp1.json()["sent"] >= 1
        assert mock_push.called

        # Immediate repeat dispatch should respect 20-minute cooldown and skip
        disp2 = client.post("/notifications/dispatch-due", headers=headers)
        assert disp2.status_code == 200
        assert disp2.json()["sent"] == 0


def test_stale_daily_schedule_rolls_forward_and_skips_out_of_window():
    from app.db import get_db_connection, notification_schedules_table

    _, headers = _register_and_headers()
    client.put(
        "/notifications/preferences",
        json={"ntfy_topic": "sanjeevani-stale-test-1", "push_enabled": True, "timezone_offset_minutes": 330},
        headers=headers,
    )

    # Create a daily 10:00 reminder, then rewind next_due_at by 5 hours in DB to simulate missed morning task
    create_res = client.post(
        "/notifications/schedules",
        json={
            "client_uid": "med-10am-stale",
            "category": "medicine",
            "title": "10 AM Morning Kadha",
            "body": "Take 1 cup after breakfast",
            "schedule_kind": "daily",
            "time_of_day": "10:00",
            "timezone_offset_minutes": 330,
        },
        headers=headers,
    )
    assert create_res.status_code == 200
    sched_id = create_res.json()["schedule"]["id"]

    stale_utc = (datetime.now(timezone.utc) - timedelta(hours=5)).replace(tzinfo=None)
    with get_db_connection() as conn:
        conn.execute(
            notification_schedules_table.update()
            .where(notification_schedules_table.c.id == sched_id)
            .values(next_due_at=stale_utc)
        )

    # Listing should automatically roll forward past the missed window instead of treating as due_now
    list_res = client.get("/notifications/schedules", headers=headers)
    assert list_res.status_code == 200
    items = {s["client_uid"]: s for s in list_res.json()["schedules"]}
    assert items["med-10am-stale"]["due_now"] is False
    rolled_due = datetime.fromisoformat(items["med-10am-stale"]["next_due_at"].replace("Z", "+00:00"))
    assert rolled_due > datetime.now(timezone.utc)

    # Rewind again and verify dispatch-due also rolls forward without pushing stale 10 AM alert
    with get_db_connection() as conn:
        conn.execute(
            notification_schedules_table.update()
            .where(notification_schedules_table.c.id == sched_id)
            .values(next_due_at=stale_utc)
        )
    with patch("app.api.notifications.send_ntfy_push", return_value=True) as mock_push:
        disp = client.post("/notifications/dispatch-due", headers=headers)
        assert disp.status_code == 200
        assert disp.json()["sent"] == 0
        assert not mock_push.called


def test_mark_notified_and_sync_protection_and_resume_rollover():
    from app.db import get_db_connection, notification_schedules_table

    _, headers = _register_and_headers()
    client.put(
        "/notifications/preferences",
        json={"ntfy_topic": "sanjeevani-dedup-test-1", "push_enabled": True, "timezone_offset_minutes": 330},
        headers=headers,
    )

    due_recent = (datetime.now(timezone.utc) - timedelta(minutes=25)).strftime("%Y-%m-%dT%H:%M:%SZ")
    res = client.post(
        "/notifications/schedules",
        json={
            "client_uid": "med-dedup-1",
            "category": "medicine",
            "title": "Giloy Juice",
            "body": "Morning dose",
            "schedule_kind": "daily",
            "time_of_day": "08:00",
            "timezone_offset_minutes": 330,
            "next_due_at": due_recent,
        },
        headers=headers,
    )
    assert res.status_code == 200
    sched_id = res.json()["schedule"]["id"]

    # Simulate browser notification delivered 22 minutes ago (>20m cooldown, still >= next_due_at)
    mark_res = client.post(
        "/notifications/schedules/mark-notified",
        json={"schedule_ids": [sched_id]},
        headers=headers,
    )
    assert mark_res.status_code == 200
    assert mark_res.json()["marked"] == 1

    notified_22m_ago = (datetime.now(timezone.utc) - timedelta(minutes=22)).replace(tzinfo=None)
    with get_db_connection() as conn:
        conn.execute(
            notification_schedules_table.update()
            .where(notification_schedules_table.c.id == sched_id)
            .values(last_notified_at=notified_22m_ago)
        )

    with patch("app.api.notifications.send_ntfy_push", return_value=True) as mock_push:
        disp = client.post("/notifications/dispatch-due", headers=headers)
        assert disp.status_code == 200
        assert disp.json()["sent"] == 0
        assert not mock_push.called

    # Ack taken -> advances next_due_at into tomorrow; stale client sync must not overwrite it back to due
    ack_res = client.post(
        f"/notifications/schedules/{sched_id}/ack",
        json={"action": "taken", "timezone_offset_minutes": 330},
        headers=headers,
    )
    assert ack_res.status_code == 200
    expected_due = ack_res.json()["schedule"]["next_due_at"]

    sync_res = client.post(
        "/notifications/schedules/sync",
        json={
            "schedules": [
                {
                    "client_uid": "med-dedup-1",
                    "category": "medicine",
                    "title": "Giloy Juice",
                    "body": "Morning dose",
                    "schedule_kind": "daily",
                    "time_of_day": "08:00",
                    "timezone_offset_minutes": 330,
                    "next_due_at": due_recent,
                    "status": "active",
                }
            ],
            "timezone_offset_minutes": 330,
        },
        headers=headers,
    )
    assert sync_res.status_code == 200
    synced_item = [s for s in sync_res.json()["schedules"] if s["client_uid"] == "med-dedup-1"][0]
    assert synced_item["due_now"] is False
    assert synced_item["next_due_at"] == expected_due

    # Pause schedule, set expired next_due_at, then resume -> must advance into future
    client.patch(f"/notifications/schedules/{sched_id}", json={"status": "paused"}, headers=headers)
    expired_utc = (datetime.now(timezone.utc) - timedelta(hours=3)).replace(tzinfo=None)
    with get_db_connection() as conn:
        conn.execute(
            notification_schedules_table.update()
            .where(notification_schedules_table.c.id == sched_id)
            .values(next_due_at=expired_utc)
        )
    resumed = client.patch(f"/notifications/schedules/{sched_id}", json={"status": "active"}, headers=headers).json()["schedule"]
    assert resumed["due_now"] is False
    assert datetime.fromisoformat(resumed["next_due_at"].replace("Z", "+00:00")) > datetime.now(timezone.utc)


def test_quiet_hours_suppresses_dispatch():
    _, headers = _register_and_headers()
    now_ist = datetime.now(timezone(timedelta(hours=5, minutes=30)))
    q_start = (now_ist - timedelta(hours=1)).strftime("%H:%M")
    q_end = (now_ist + timedelta(hours=1)).strftime("%H:%M")

    client.put(
        "/notifications/preferences",
        json={
            "ntfy_topic": "sanjeevani-quiet-test-1",
            "push_enabled": True,
            "timezone_offset_minutes": 330,
            "quiet_start": q_start,
            "quiet_end": q_end,
        },
        headers=headers,
    )

    past_due = (datetime.now(timezone.utc) - timedelta(minutes=2)).strftime("%Y-%m-%dT%H:%M:%SZ")
    client.post(
        "/notifications/schedules",
        json={
            "client_uid": "med-quiet-1",
            "category": "medicine",
            "title": "Quiet Check Dose",
            "body": "Should wait outside quiet hours",
            "schedule_kind": "daily",
            "time_of_day": "22:00",
            "next_due_at": past_due,
        },
        headers=headers,
    )

    with patch("app.api.notifications.send_ntfy_push", return_value=True) as mock_push:
        disp = client.post("/notifications/dispatch-due", headers=headers)
        assert disp.status_code == 200
        assert disp.json()["sent"] == 0
        assert not mock_push.called
