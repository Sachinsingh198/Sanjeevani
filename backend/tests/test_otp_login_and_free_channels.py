"""
Tests for passwordless OTP login, single-use OTP consumption, free OTP channels
(Gmail SMTP / Resend / ntfy.sh / Telegram without Twilio), and reset replay protection.
"""
from unittest.mock import patch, MagicMock
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.config import settings
from app.models import create_tables, seed_default_admin
from app.core import notification_service
from app.db.session import get_db_connection
from app.db.schema import users_table, otps_table
from sqlalchemy import or_, func

client = TestClient(app)


@pytest.fixture(autouse=True)
def setup_otp_env(monkeypatch):
    create_tables()
    seed_default_admin()
    monkeypatch.setattr(settings, "APP_ENV", "development")
    monkeypatch.setattr(settings, "ENABLE_DEV_OTP_HINT", True)
    # Prevent accidental live network calls inside unit tests
    monkeypatch.setattr(settings, "SMTP_USER", None)
    monkeypatch.setattr(settings, "SMTP_PASSWORD", None)
    monkeypatch.setattr(settings, "FAST2SMS_API_KEY", None)
    monkeypatch.setattr(settings, "NTFY_TOPIC", None)
    monkeypatch.setattr(settings, "TELEGRAM_BOT_TOKEN", None)
    monkeypatch.setattr(settings, "TELEGRAM_CHAT_ID", None)
    monkeypatch.setattr(settings, "RESEND_API_KEY", None)
    monkeypatch.setattr(settings, "BREVO_API_KEY", None)


def _ensure_test_user(phone: str, username: str, email: str, password: str = "init_pass_123"):
    with get_db_connection() as conn:
        conn.execute(
            users_table.delete().where(
                or_(
                    users_table.c.phone == phone,
                    func.lower(users_table.c.username) == username.lower(),
                    func.lower(users_table.c.email) == email.lower(),
                )
            )
        )
        conn.execute(otps_table.delete())

    reg = client.post(
        "/auth/register",
        json={
            "name": "Himalayan Test Citizen",
            "phone": phone,
            "username": username,
            "email": email,
            "password": password,
            "role": "patient",
            "village": "Karnaprayag",
        },
    )
    assert reg.status_code == 200, reg.text
    return reg.json()


def test_otp_capabilities_reports_no_twilio():
    resp = client.get("/auth/otp/capabilities")
    assert resp.status_code == 200
    data = resp.json()
    assert data["twilio_enabled"] is False
    assert "channels" in data
    assert data["channels"]["dev_sandbox"] is True


def test_send_sms_otp_uses_free_ntfy_without_twilio(monkeypatch):
    monkeypatch.setattr(settings, "NTFY_TOPIC", "sanjeevani-test-otp-room")
    mock_resp = MagicMock()
    mock_resp.status = 200
    mock_cm = MagicMock()
    mock_cm.__enter__.return_value = mock_resp

    with patch("urllib.request.urlopen", return_value=mock_cm) as mock_open:
        res = notification_service.send_sms_otp("9876543210", "654321", purpose="login")
        assert res["success"] is True
        assert res["status"] == "sent"
        assert res["channel"] == "ntfy_push"
        called_req = mock_open.call_args[0][0]
        assert "ntfy.sh/sanjeevani-test-otp-room" in called_req.full_url
        assert "twilio.com" not in called_req.full_url


def test_send_sms_otp_uses_free_telegram_bot(monkeypatch):
    monkeypatch.setattr(settings, "TELEGRAM_BOT_TOKEN", "123456:TEST_TOKEN")
    monkeypatch.setattr(settings, "TELEGRAM_CHAT_ID", "999888777")
    mock_resp = MagicMock()
    mock_resp.status = 200
    mock_cm = MagicMock()
    mock_cm.__enter__.return_value = mock_resp

    with patch("urllib.request.urlopen", return_value=mock_cm) as mock_open:
        res = notification_service.send_sms_otp("9876543210", "112233", purpose="register")
        assert res["success"] is True
        assert res["status"] == "sent"
        assert res["channel"] == "telegram"
        called_req = mock_open.call_args[0][0]
        assert "api.telegram.org/bot123456:TEST_TOKEN/sendMessage" in called_req.full_url


def test_passwordless_otp_login_and_replay_protection(monkeypatch):
    phone = "9811223344"
    username = "otp_login_user"
    email = "otplogin@gmail.com"
    _ensure_test_user(phone, username, email)

    # Enable free Gmail SMTP (even with FAST2SMS present and no ntfy/telegram, phone routes to linked Gmail)
    monkeypatch.setattr(settings, "SMTP_USER", "sender@gmail.com")
    monkeypatch.setattr(settings, "SMTP_PASSWORD", "testapppassword16")
    monkeypatch.setattr(settings, "FAST2SMS_API_KEY", "some_optional_key")

    # Unknown account rejected
    not_found = client.post("/auth/otp/send", json={"target": "nonexistent_user_xyz", "purpose": "login"})
    assert not_found.status_code == 404

    # Request OTP by phone -> routes smartly to linked Gmail when no free push channel configured
    with patch("app.api.auth_api.send_email_otp", return_value={
        "success": True,
        "message": "OTP sent via Gmail SMTP.",
        "status": "sent",
        "channel": "email_smtp",
    }):
        otp_resp = client.post("/auth/otp/send", json={"target": phone, "purpose": "login"})
    assert otp_resp.status_code == 200, otp_resp.text
    otp_data = otp_resp.json()
    assert otp_data["target_type"] == "email"
    assert otp_data["delivery_channel"] == "email_smtp"
    assert otp_data["masked_target"].endswith("@gmail.com")
    code = otp_data["dev_otp"]
    assert code is not None and len(code) == 6

    # Sign in using OTP + phone identifier
    login_resp = client.post("/auth/login-with-otp", json={"identifier": phone, "otp": code})
    assert login_resp.status_code == 200, login_resp.text
    tokens = login_resp.json()
    assert tokens["access_token"]
    assert tokens["refresh_token"]
    assert tokens["user"]["username"] == username

    # Access protected profile with OTP-issued token
    me_resp = client.get("/auth/me", headers={"Authorization": f"Bearer {tokens['access_token']}"})
    assert me_resp.status_code == 200
    assert me_resp.json()["email"] == email

    # Single-use replay check: same OTP cannot be used a second time
    replay_resp = client.post("/auth/login-with-otp", json={"identifier": email, "otp": code})
    assert replay_resp.status_code == 400
    assert "pehle hi upyog ho chuka hai" in replay_resp.json()["detail"].lower()


def test_reset_password_otp_single_use_after_completion():
    phone = "9822334455"
    username = "otp_once_user"
    email = "otponce@gmail.com"
    _ensure_test_user(phone, username, email)

    otp_resp = client.post("/auth/otp/send", json={"target": email, "purpose": "reset_password"})
    assert otp_resp.status_code == 200, otp_resp.text
    code = otp_resp.json()["dev_otp"]

    # Pre-verify step works (2-step UI compatibility)
    verify_resp = client.post("/auth/otp/verify", json={"target": email, "otp": code, "purpose": "reset_password"})
    assert verify_resp.status_code == 200

    # Password reset succeeds once
    reset1 = client.post(
        "/auth/reset-password-with-otp",
        json={"target": email, "otp": code, "new_password": "new_strong_password_1"},
    )
    assert reset1.status_code == 200, reset1.text

    # Reusing the same consumed OTP is rejected
    reset2 = client.post(
        "/auth/reset-password-with-otp",
        json={"target": email, "otp": code, "new_password": "another_password_2"},
    )
    assert reset2.status_code == 400
    assert "pehle hi upyog ho chuka hai" in reset2.json()["detail"].lower()
