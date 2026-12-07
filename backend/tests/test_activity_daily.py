"""
Tests for genuine day-by-day and time-of-day tracking:
- Zero-initialized daily wellness stats (no dummy streak defaults)
- Midnight rollover preserving consecutive-day streaks and resetting daily counters
- Streak reset after a skipped calendar day
- Date-scoped daily remedy check-ins & non-destructive /auth/profile settings_json merge
- Companion daily reflection deterministic rotation by calendar date + time-of-day slot
"""
import json
import os
import uuid

from fastapi.testclient import TestClient

os.environ.setdefault("APP_ENV", "development")

from app.main import app  # noqa: E402

client = TestClient(app)


def _register_and_headers():
    suffix = uuid.uuid4().hex[:8]
    phone = f"9{int(uuid.uuid4().int % 900000000 + 100000000)}"
    res = client.post(
        "/auth/register",
        json={
            "name": f"Daily User {suffix}",
            "phone": phone,
            "password": "Password123!",
            "role": "patient",
            "village": "Gopeshwar, Chamoli",
        },
    )
    assert res.status_code in (200, 201), res.text
    return res.json(), {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_daily_state_starts_at_zero_and_tracks_real_consecutive_streak():
    _, headers = _register_and_headers()

    # 1. Fresh user starts with real zeros (no dummy streakDays=4)
    init_res = client.get("/activity/daily-state", params={"client_date": "2026-12-05"}, headers=headers)
    assert init_res.status_code == 200, init_res.text
    init_data = init_res.json()
    assert init_data["streakDays"] == 0
    assert init_data["mindfulMinutesToday"] == 0
    assert init_data["breathCyclesToday"] == 0
    assert init_data["asanasCompletedToday"] == 0
    assert init_data["waterGlassesToday"] == 0
    assert init_data["totalSessions"] == 0
    assert len(init_data["last7Days"]) == 7

    # 2. Check-in on 2026-12-05 starts streakDays=1
    day1 = client.post(
        "/activity/daily-checkin",
        json={
            "client_date": "2026-12-05",
            "event_type": "yoga",
            "delta_minutes": 6,
            "delta_asanas": 2,
            "delta_sessions": 1,
            "log_event": False,
        },
        headers=headers,
    )
    assert day1.status_code == 200, day1.text
    d1 = day1.json()
    assert d1["date"] == "2026-12-05"
    assert d1["streakDays"] == 1
    assert d1["mindfulMinutesToday"] == 6
    assert d1["asanasCompletedToday"] == 2
    assert d1["totalSessions"] == 1

    # 3. Next day (2026-12-06): daily counters reset to 0, yesterday keeps streak=1 pending today's action
    day2_open = client.get("/activity/daily-state", params={"client_date": "2026-12-06"}, headers=headers)
    assert day2_open.status_code == 200, day2_open.text
    d2_open = day2_open.json()
    assert d2_open["date"] == "2026-12-06"
    assert d2_open["mindfulMinutesToday"] == 0
    assert d2_open["asanasCompletedToday"] == 0
    assert d2_open["streakDays"] == 1
    assert d2_open["totalSessions"] == 1

    # Hydration check-in on 2026-12-06 advances streak to 2
    day2_water = client.post(
        "/activity/daily-checkin",
        json={"client_date": "2026-12-06", "event_type": "hydration", "water_glasses": 4, "log_event": False},
        headers=headers,
    )
    assert day2_water.status_code == 200, day2_water.text
    d2 = day2_water.json()
    assert d2["streakDays"] == 2
    assert d2["waterGlassesToday"] == 4

    # 4. Third consecutive day (2026-12-07) with mood check-in -> streak=3
    day3 = client.post(
        "/activity/daily-checkin",
        json={"client_date": "2026-12-07", "event_type": "mood", "mood": "calm", "log_event": False},
        headers=headers,
    )
    assert day3.status_code == 200, day3.text
    d3 = day3.json()
    assert d3["streakDays"] == 3
    assert d3["todayMood"] == "calm"
    active_map = {item["date"]: item["active"] for item in d3["last7Days"]}
    assert active_map["2026-12-05"] is True
    assert active_map["2026-12-06"] is True
    assert active_map["2026-12-07"] is True

    # 5. Skipped day check (2026-12-09 after skipping 2026-12-08) drops streak to 0 and clears mood
    day_skipped = client.get("/activity/daily-state", params={"client_date": "2026-12-09"}, headers=headers)
    assert day_skipped.status_code == 200, day_skipped.text
    ds = day_skipped.json()
    assert ds["streakDays"] == 0
    assert ds["todayMood"] is None
    assert ds["waterGlassesToday"] == 0


def test_remedies_reset_on_new_day_and_profile_update_preserves_tracker():
    _, headers = _register_and_headers()

    # Record wellness minutes first
    chk = client.post(
        "/activity/daily-checkin",
        json={"client_date": "2026-12-07", "event_type": "pranayama", "delta_minutes": 4, "log_event": False},
        headers=headers,
    )
    assert chk.status_code == 200, chk.text

    # Save daily_remedies via PUT /auth/profile (must merge settings_json, NOT wipe wellness_tracker)
    remedies = [
        {"id": "rem-1", "name": "Tulsi Kadha", "timing": "Subah (Morning)", "completed": False},
        {"id": "rem-2", "name": "Haldi Doodh", "timing": "Raat (Night)", "completed": False},
    ]
    upd = client.put(
        "/auth/profile",
        json={"settings_json": json.dumps({"daily_remedies": remedies})},
        headers=headers,
    )
    assert upd.status_code == 200, upd.text
    merged_settings = json.loads(upd.json()["settings_json"])
    assert merged_settings["wellness_tracker"]["mindfulMinutesToday"] == 4
    assert len(merged_settings["daily_remedies"]) == 2

    # Mark rem-1 complete on 2026-12-07
    tog = client.post(
        "/activity/daily-checkin",
        json={
            "client_date": "2026-12-07",
            "event_type": "remedy",
            "remedy_id": "rem-1",
            "remedy_completed": True,
            "log_event": False,
        },
        headers=headers,
    )
    assert tog.status_code == 200, tog.text
    t_data = tog.json()
    assert t_data["remediesDoneToday"] == 1
    assert t_data["dailyRemedies"][0]["completed"] is True
    assert t_data["dailyRemedies"][0]["completedDate"] == "2026-12-07"

    # Next calendar day (2026-12-08): remedy checkmark resets automatically
    next_day = client.get("/activity/daily-state", params={"client_date": "2026-12-08"}, headers=headers)
    assert next_day.status_code == 200, next_day.text
    nd = next_day.json()
    assert nd["remediesDoneToday"] == 0
    assert nd["dailyRemedies"][0]["completed"] is False


def test_companion_daily_thought_rotates_by_date_and_time_slot():
    morning = client.get("/companion/daily-thought", params={"client_date": "2026-12-07", "client_hour": 8})
    afternoon = client.get("/companion/daily-thought", params={"client_date": "2026-12-07", "client_hour": 14})
    evening = client.get("/companion/daily-thought", params={"client_date": "2026-12-07", "client_hour": 19})
    night = client.get("/companion/daily-thought", params={"client_date": "2026-12-07", "client_hour": 23})
    next_morning = client.get("/companion/daily-thought", params={"client_date": "2026-12-08", "client_hour": 8})
    repeat_morning = client.get("/companion/daily-thought", params={"client_date": "2026-12-07", "client_hour": 8})

    for res in (morning, afternoon, evening, night, next_morning, repeat_morning):
        assert res.status_code == 200, res.text
        payload = res.json()
        assert "quote" in payload["thought"] and "action" in payload["thought"]

    assert morning.json()["time_slot"] == "morning"
    assert afternoon.json()["time_slot"] == "afternoon"
    assert evening.json()["time_slot"] == "evening"
    assert night.json()["time_slot"] == "night"
    assert morning.json()["thought"] == repeat_morning.json()["thought"]
    assert morning.json()["thought"] != next_morning.json()["thought"]
