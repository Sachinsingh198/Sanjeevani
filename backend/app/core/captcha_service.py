"""
Self-hosted, 100% free SVG math/human verification CAPTCHA service.
Uses HMAC-SHA256 signed challenge tokens and single-use nonce tracking (anti-replay),
with distorted SVG rendering so automated DOM scrapers cannot easily extract challenges.
"""
import base64
import hashlib
import hmac
import json
import secrets
import threading
import time
from typing import Dict, Optional, Tuple

from fastapi import HTTPException

from app.config import settings

_CAPTCHA_TTL_SECONDS = 300
_USED_NONCES: Dict[str, float] = {}
_NONCE_LOCK = threading.Lock()


def _captcha_secret() -> bytes:
    key = (settings.JWT_SECRET_KEY or "sanjeevani-captcha-dev-key").encode("utf-8")
    return hashlib.sha256(key + b":captcha").digest()


def _prune_expired_nonces(now_ts: float) -> None:
    stale = [nonce for nonce, exp in _USED_NONCES.items() if exp < now_ts]
    for nonce in stale:
        _USED_NONCES.pop(nonce, None)


def _render_distorted_svg(expr_text: str) -> str:
    """Renders an accessible high-contrast SVG with subtle noise lines and glyph jitter."""
    width = 196
    height = 56
    chars = list(expr_text.strip())
    glyphs = []
    start_x = 18
    step_x = max(16, int((width - 36) / max(len(chars), 1)))

    for idx, ch in enumerate(chars):
        x = start_x + idx * step_x + (secrets.randbelow(5) - 2)
        y = 35 + (secrets.randbelow(7) - 3)
        rot = secrets.randbelow(19) - 9
        fill = "#1B4332" if idx % 2 == 0 else "#9C4A2B"
        glyphs.append(
            f'<text x="{x}" y="{y}" fill="{fill}" font-family="monospace" '
            f'font-size="24" font-weight="800" transform="rotate({rot} {x} {y})">{ch}</text>'
        )

    lines = []
    for _ in range(4):
        x1 = secrets.randbelow(30)
        y1 = 8 + secrets.randbelow(height - 16)
        cx = 60 + secrets.randbelow(80)
        cy = 6 + secrets.randbelow(height - 12)
        x2 = width - secrets.randbelow(30)
        y2 = 8 + secrets.randbelow(height - 16)
        lines.append(
            f'<path d="M {x1} {y1} Q {cx} {cy} {x2} {y2}" stroke="#52796F" '
            f'stroke-opacity="0.35" stroke-width="1.6" fill="none" />'
        )

    dots = []
    for _ in range(14):
        dx = 6 + secrets.randbelow(width - 12)
        dy = 6 + secrets.randbelow(height - 12)
        dots.append(f'<circle cx="{dx}" cy="{dy}" r="1.3" fill="#2D6A4F" fill-opacity="0.28" />')

    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" width="{width}" height="{height}">'
        f'<rect width="100%" height="100%" rx="12" fill="#F4F7F3" stroke="#C8D6CB" stroke-width="1.5"/>'
        f'{"".join(lines)}{"".join(dots)}{"".join(glyphs)}'
        f'</svg>'
    )
    b64 = base64.b64encode(svg.encode("utf-8")).decode("ascii")
    return f"data:image/svg+xml;base64,{b64}"


def _build_question() -> Tuple[str, str]:
    op = secrets.choice(["+", "-"])
    if op == "+":
        a = 3 + secrets.randbelow(16)
        b = 2 + secrets.randbelow(9)
        return f"{a} + {b} = ?", str(a + b)
    a = 9 + secrets.randbelow(14)
    b = 1 + secrets.randbelow(min(8, a - 1))
    return f"{a} - {b} = ?", str(a - b)


def generate_captcha_challenge() -> Dict[str, object]:
    """Creates a signed single-use CAPTCHA challenge and SVG data URI."""
    expr, answer = _build_question()
    nonce = secrets.token_hex(12)
    exp = int(time.time()) + _CAPTCHA_TTL_SECONDS

    ans_digest = hmac.new(_captcha_secret(), f"{nonce}:{answer}".encode("utf-8"), hashlib.sha256).hexdigest()
    payload = json.dumps({"n": nonce, "h": ans_digest, "e": exp}, separators=(",", ":")).encode("utf-8")
    payload_b64 = base64.urlsafe_b64encode(payload).decode("ascii").rstrip("=")
    sig = hmac.new(_captcha_secret(), payload_b64.encode("ascii"), hashlib.sha256).hexdigest()

    return {
        "captcha_id": f"{payload_b64}.{sig}",
        "svg_data_uri": _render_distorted_svg(expr),
        "expires_in_seconds": _CAPTCHA_TTL_SECONDS,
    }


def verify_captcha_challenge(captcha_id: Optional[str], captcha_answer: Optional[str]) -> None:
    """
    Validates a submitted CAPTCHA token & answer with single-use anti-replay protection.
    Raises HTTP 400 on missing, tampered, expired, replayed, or incorrect answer.
    """
    clean_id = (captcha_id or "").strip()
    clean_ans = (captcha_answer or "").strip()
    if not clean_id or not clean_ans or "." not in clean_id:
        raise HTTPException(
            status_code=400,
            detail="Kripya CAPTCHA suraksha prashn hal karein (Please complete the CAPTCHA verification)."
        )

    try:
        payload_b64, provided_sig = clean_id.split(".", 1)
        expected_sig = hmac.new(_captcha_secret(), payload_b64.encode("ascii"), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(provided_sig, expected_sig):
            raise ValueError("Bad signature")

        padded = payload_b64 + "=" * (-len(payload_b64) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8"))
        nonce = str(payload["n"])
        expected_hash = str(payload["h"])
        exp = float(payload["e"])
    except Exception:
        raise HTTPException(
            status_code=400,
            detail="CAPTCHA token amanya hai. Kripya naya CAPTCHA refresh karein."
        )

    now_ts = time.time()
    if now_ts > exp:
        raise HTTPException(
            status_code=400,
            detail="CAPTCHA samapt (expired) ho gaya hai. Kripya naya CAPTCHA hal karein."
        )

    with _NONCE_LOCK:
        _prune_expired_nonces(now_ts)
        if nonce in _USED_NONCES:
            raise HTTPException(
                status_code=400,
                detail="Yeh CAPTCHA pehle hi upyog ho chuka hai. Kripya refresh karein."
            )

    submitted_hash = hmac.new(_captcha_secret(), f"{nonce}:{clean_ans}".encode("utf-8"), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(submitted_hash, expected_hash):
        raise HTTPException(
            status_code=400,
            detail="Galat CAPTCHA uttar. Kripya chitra mein likhe ganit ko sahi hal karein."
        )

    with _NONCE_LOCK:
        _USED_NONCES[nonce] = exp
