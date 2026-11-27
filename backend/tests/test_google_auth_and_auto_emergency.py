"""
Tests for Continue with Google OAuth endpoints, screening DB history persistence,
and automated server-side emergency call orchestration (webhook / CallMeBot / honest unconfigured).
"""
import json
from types import SimpleNamespace
from unittest.mock import MagicMock, patch
import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func

from app.main import app
from app.config import settings
from app.models import create_tables, seed_default_admin
from app.db import get_db_connection, users_table, screening_logs_table

client = TestClient(app)


@pytest.fixture(autouse=True)
def setup_db():
    create_tables()
    seed_default_admin()


def _make_dummy_png_bytes() -> bytes:
    img = np.full((32, 32, 3), 180, dtype=np.uint8)
    ok, buf = cv2.imencode(".png", img)
    assert ok
    return buf.tobytes()


def test_google_oauth_config_and_unconfigured_503(monkeypatch):
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", None)
    r_disabled = client.get("/auth/google/config")
    assert r_disabled.status_code == 200
    assert r_disabled.json() == {"enabled": False, "client_id": ""}

    r_unavail = client.post("/auth/google", json={"credential": "fake-jwt-token"})
    assert r_unavail.status_code == 503

    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "your_google_client_id_placeholder")
    r_placeholder = client.get("/auth/google/config")
    assert r_placeholder.status_code == 200
    assert r_placeholder.json()["enabled"] is False

    test_cid = "1234567890-abcdef.apps.googleusercontent.com"
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", test_cid)
    r_enabled = client.get("/auth/google/config")
    assert r_enabled.status_code == 200
    assert r_enabled.json() == {"enabled": True, "client_id": test_cid}


def test_google_auth_invalid_token_returns_401(monkeypatch):
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "123456-test.apps.googleusercontent.com")
    with patch("google.oauth2.id_token.verify_oauth2_token", side_effect=ValueError("Invalid token")):
        res = client.post("/auth/google", json={"credential": "bad-google-jwt"})
    assert res.status_code == 401


def test_google_auth_signup_and_returning_login_persistence(monkeypatch):
    monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "123456-test.apps.googleusercontent.com")
    test_email = "google_test_citizen@example.com"

    with get_db_connection() as conn:
        conn.execute(users_table.delete().where(func.lower(users_table.c.email) == test_email))

    claims = {
        "sub": "109876543210987654321",
        "email": test_email,
        "email_verified": True,
        "name": "Google Test Citizen",
        "picture": "https://example.com/avatar.png",
    }

    with patch("google.oauth2.id_token.verify_oauth2_token", return_value=claims):
        r1 = client.post("/auth/google", json={"credential": "valid-jwt-1", "village": "Gopeshwar"})

    assert r1.status_code == 200, r1.text
    d1 = r1.json()
    assert d1["access_token"]
    assert d1["refresh_token"]
    assert d1["user"]["role"] == "patient"
    assert d1["user"]["email"] == test_email
    assert d1["user"]["phone"].startswith("g_")
    assert d1["user"]["village"] == "Gopeshwar"
    first_user_id = d1["user"]["id"]

    # Second Google sign-in with the same email signs into the existing account cleanly
    with patch("google.oauth2.id_token.verify_oauth2_token", return_value=claims):
        r2 = client.post("/auth/google", json={"credential": "valid-jwt-2"})

    assert r2.status_code == 200, r2.text
    d2 = r2.json()
    assert d2["user"]["id"] == first_user_id

    # Verify /auth/me honors issued Google JWT
    me = client.get("/auth/me", headers={"Authorization": f"Bearer {d2['access_token']}"})
    assert me.status_code == 200
    assert me.json()["email"] == test_email


def test_vision_screening_persists_user_history():
    # Unauthenticated history request is blocked
    unauth = client.get("/screen/history")
    assert unauth.status_code == 401

    login_resp = client.post("/auth/login", json={"identifier": "patient", "password": "sanjeevani2026"})
    assert login_resp.status_code == 200
    token = login_resp.json()["access_token"]
    user_id = login_resp.json()["user"]["id"]

    fake_result = {
        "screening_type": "Anemia (Conjunctival Pallor)",
        "biomarker": "CIELAB Erythema Index (a*/L*)",
        "calculated_index": 0.21,
        "cutoff_threshold": 0.24,
        "risk_level": "Moderate",
        "clinical_recommendation": "Test recommendation: check CBC.",
        "roi_localization_method": "detected",
        "estimated_metric": "10.4 g/dL",
        "confidence_score": 0.91,
        "abdm_fhir_report": {"id": "abdm-test-anemia-001"},
    }

    png_bytes = _make_dummy_png_bytes()
    with patch("app.api.screen.engine.screen_anemia", return_value=fake_result):
        up = client.post(
            "/screen/anemia",
            headers={"Authorization": f"Bearer {token}"},
            files={"file": ("conjunctiva.png", png_bytes, "image/png")},
        )
    assert up.status_code == 200, up.text
    assert up.json()["abdm_fhir_report"]["id"] == "abdm-test-anemia-001"

    hist = client.get("/screen/history", headers={"Authorization": f"Bearer {token}"})
    assert hist.status_code == 200
    items = hist.json()["screenings"]
    assert any(
        item.get("abdm_report_id") == "abdm-test-anemia-001" and item.get("user_id") == user_id
        for item in items
    )

    with get_db_connection() as conn:
        conn.execute(screening_logs_table.delete().where(screening_logs_table.c.abdm_report_id == "abdm-test-anemia-001"))


def test_automated_emergency_call_webhook_callmebot_and_honest_fallback(monkeypatch):
    monkeypatch.setattr(settings, "EMERGENCY_BLOCK_REAL_108", True)
    monkeypatch.setattr(settings, "EMERGENCY_DEMO_PHONE", "8191980879")

    login_resp = client.post("/auth/login", json={"identifier": "patient", "password": "sanjeevani2026"})
    assert login_resp.status_code == 200
    token = login_resp.json()["access_token"]

    # 1. Honest unconfigured fallback (zero bridge credentials configured)
    monkeypatch.setattr(settings, "EMERGENCY_CALL_WEBHOOK_URL", None)
    monkeypatch.setattr(settings, "CALLMEBOT_TELEGRAM_USER", None)
    monkeypatch.setattr(settings, "PLIVO_AUTH_ID", None)
    monkeypatch.setattr(settings, "PLIVO_AUTH_TOKEN", None)
    monkeypatch.setattr(settings, "PLIVO_FROM_NUMBER", None)

    cfg0 = client.get("/activity/emergency-config")
    assert cfg0.status_code == 200
    assert cfg0.json()["has_automated_caller"] is False

    with patch("app.api.activity_api.send_emergency_dispatch_alerts", return_value={"channels": []}):
        r0 = client.post(
            "/activity/emergency-dispatch",
            headers={"Authorization": f"Bearer {token}"},
            json={
                "patient_name": "Auto SOS Test",
                "reason": "Severe chest pain",
                "source": "chat_red_auto",
                "family_contacts": [{"name": "Sister", "phone": "9845612300", "relationship": "sister"}],
            },
        )
    assert r0.status_code == 200
    auto0 = r0.json()["automated_call"]
    assert auto0["automated_call_attempted"] is True
    assert auto0["automated_call_placed"] is False
    assert auto0["requires_bridge_config"] is True
    assert "+918191980879" in auto0["targets"]
    assert "+919845612300" in auto0["targets"]

    # 2. Free Webhook Bridge + Free CallMeBot Telegram Voice enabled (mocked network)
    monkeypatch.setattr(settings, "EMERGENCY_CALL_WEBHOOK_URL", "https://bridge.local/trigger")
    monkeypatch.setattr(settings, "CALLMEBOT_TELEGRAM_USER", "@sanjeevani_test_user")

    cfg1 = client.get("/activity/emergency-config")
    assert cfg1.json()["has_automated_caller"] is True

    captured_requests = []

    def _fake_urlopen(req, timeout=10.0):
        body = req.data.decode("utf-8") if req.data else None
        captured_requests.append({"url": req.full_url, "method": req.get_method(), "body": body})
        resp = MagicMock()
        resp.status = 200
        resp.__enter__.return_value = SimpleNamespace(status=200)
        resp.__exit__.return_value = False
        return resp

    with patch("app.api.activity_api.send_emergency_dispatch_alerts", return_value={"channels": ["ntfy_push"]}), \
         patch("app.core.emergency_call_service.urllib.request.urlopen", side_effect=_fake_urlopen):
        r1 = client.post(
            "/activity/emergency-dispatch",
            headers={"Authorization": f"Bearer {token}"},
            json={
                "patient_name": "Auto SOS Test",
                "reason": "Sudden breathing distress",
                "source": "live_voice_red_auto",
                "family_contacts": [{"name": "Sister", "phone": "9845612300", "relationship": "sister"}],
            },
        )

    assert r1.status_code == 200, r1.text
    auto1 = r1.json()["automated_call"]
    assert auto1["automated_call_placed"] is True
    assert auto1["requires_bridge_config"] is False
    assert "webhook_auto_dialer" in auto1["providers_used"]
    assert "callmebot_voice" in auto1["providers_used"]

    hook_req = next(c for c in captured_requests if c["url"] == "https://bridge.local/trigger")
    hook_payload = json.loads(hook_req["body"])
    assert hook_payload["primary_phone"] == "+918191980879"
    assert any(t["e164"] == "+919845612300" for t in hook_payload["targets"])
    assert any("api.callmebot.com/start.php" in c["url"] for c in captured_requests)
