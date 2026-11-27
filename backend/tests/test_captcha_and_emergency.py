"""
Tests for self-hosted SVG math CAPTCHA challenge & safe emergency call dispatch layer.
"""
import base64
import re
from unittest.mock import patch
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.config import settings
from app.models import create_tables, seed_default_admin
from app.db import get_db_connection, users_table
from sqlalchemy import or_, func

client = TestClient(app)


@pytest.fixture(autouse=True)
def setup_db():
    create_tables()
    seed_default_admin()


def _solve_svg_challenge(svg_data_uri: str) -> str:
    """Helper for tests only: decodes SVG characters to verify server-side math logic."""
    assert svg_data_uri.startswith("data:image/svg+xml;base64,")
    b64 = svg_data_uri.split(",", 1)[1]
    svg_text = base64.b64decode(b64).decode("utf-8")
    chars = re.findall(r"<text[^>]*>([^<]+)</text>", svg_text)
    expr = "".join(chars).replace("=", "").replace("?", "").strip()
    m = re.match(r"^(\d+)\s*([+-])\s*(\d+)$", expr)
    assert m, f"Unexpected CAPTCHA expression in test SVG: {expr!r}"
    a, op, b = int(m.group(1)), m.group(2), int(m.group(3))
    return str(a + b if op == "+" else a - b)


def test_captcha_challenge_wrong_missing_and_replay_rejected():
    ch = client.get("/auth/captcha")
    assert ch.status_code == 200
    data = ch.json()
    assert data["captcha_id"]
    assert data["svg_data_uri"].startswith("data:image/svg+xml;base64,")
    assert "answer" not in data

    # Missing captcha answer with X-Require-Captcha header fails
    missing = client.post(
        "/auth/login",
        json={"identifier": "patient", "password": "sanjeevani2026"},
        headers={"X-Require-Captcha": "1"},
    )
    assert missing.status_code == 400

    # Wrong answer fails
    wrong = client.post(
        "/auth/login",
        json={
            "identifier": "patient",
            "password": "sanjeevani2026",
            "captcha_id": data["captcha_id"],
            "captcha_answer": "999",
        },
        headers={"X-Require-Captcha": "1"},
    )
    assert wrong.status_code == 400

    # Solving challenge succeeds once
    ans = _solve_svg_challenge(data["svg_data_uri"])
    ok_resp = client.post(
        "/auth/login",
        json={
            "identifier": "patient",
            "password": "sanjeevani2026",
            "captcha_id": data["captcha_id"],
            "captcha_answer": ans,
        },
        headers={"X-Require-Captcha": "1"},
    )
    assert ok_resp.status_code == 200, ok_resp.text

    # Replay attempt with the same solved captcha_id fails (single-use)
    replay = client.post(
        "/auth/login",
        json={
            "identifier": "patient",
            "password": "sanjeevani2026",
            "captcha_id": data["captcha_id"],
            "captcha_answer": ans,
        },
        headers={"X-Require-Captcha": "1"},
    )
    assert replay.status_code == 400
    assert "pehle hi upyog" in replay.json()["detail"].lower()


def test_register_requires_valid_captcha_when_supplied():
    phone = "9833445566"
    username = "captcha_reg_user"
    with get_db_connection() as conn:
        conn.execute(
            users_table.delete().where(
                or_(
                    users_table.c.phone == phone,
                    func.lower(users_table.c.username) == username,
                )
            )
        )

    ch = client.get("/auth/captcha").json()
    ans = _solve_svg_challenge(ch["svg_data_uri"])

    bad_reg = client.post(
        "/auth/register",
        json={
            "name": "Captcha User",
            "phone": phone,
            "username": username,
            "password": "password123",
            "captcha_id": ch["captcha_id"],
            "captcha_answer": "0",
        },
        headers={"X-Require-Captcha": "1"},
    )
    assert bad_reg.status_code == 400

    ok_reg = client.post(
        "/auth/register",
        json={
            "name": "Captcha User",
            "phone": phone,
            "username": username,
            "password": "password123",
            "captcha_id": ch["captcha_id"],
            "captcha_answer": ans,
        },
        headers={"X-Require-Captcha": "1"},
    )
    assert ok_reg.status_code == 200, ok_reg.text
    assert ok_reg.json()["user"]["username"] == username


def test_emergency_config_and_safe_demo_dispatch(monkeypatch):
    monkeypatch.setattr(settings, "EMERGENCY_BLOCK_REAL_108", True)
    monkeypatch.setattr(settings, "EMERGENCY_DEMO_PHONE", "8191980879")

    cfg = client.get("/activity/emergency-config")
    assert cfg.status_code == 200
    cfg_data = cfg.json()
    assert cfg_data["block_real_108"] is True
    assert cfg_data["emergency_number"] == "8191980879"
    assert cfg_data["tel_uri"] == "tel:+918191980879"

    # Login as patient and attach a profile emergency contact
    login_resp = client.post("/auth/login", json={"identifier": "patient", "password": "sanjeevani2026"})
    assert login_resp.status_code == 200
    token = login_resp.json()["access_token"]

    client.put(
        "/auth/profile",
        headers={"Authorization": f"Bearer {token}"},
        json={"emergency_contact_name": "Mataji", "emergency_contact_phone": "9811112222"},
    )

    with patch("app.api.activity_api.send_emergency_dispatch_alerts", return_value={"channels": ["ntfy_push"]}):
        sos = client.post(
            "/activity/emergency-dispatch",
            headers={"Authorization": f"Bearer {token}"},
            json={
                "patient_name": "Test Patient",
                "reason": "Chest pain demo test",
                "source": "navbar_sos",
                "latitude": 30.4079,
                "longitude": 79.3176,
                "family_contacts": [
                    {"name": "Brother", "phone": "+91 9822223333", "relationship": "brother"},
                    {"name": "Duplicate Demo", "phone": "8191980879", "relationship": "other"},
                ],
            },
        )
    assert sos.status_code == 200, sos.text
    sos_data = sos.json()
    assert sos_data["block_real_108"] is True
    assert sos_data["primary_call"]["phone"] == "8191980879"
    assert sos_data["primary_call"]["tel_uri"] == "tel:+918191980879"

    family_phones = {c["phone"] for c in sos_data["family_contacts"]}
    assert "9811112222" in family_phones
    assert "9822223333" in family_phones
    assert "8191980879" not in family_phones
