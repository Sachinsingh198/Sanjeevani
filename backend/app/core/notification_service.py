"""
Free multi-channel notification service for delivering Sanjeevani OTPs without Twilio.
Supports:
  1. Free Gmail SMTP (STARTTLS port 587)
  2. Free Resend / Brevo Email HTTP APIs (no SMTP port needed)
  3. Free ntfy.sh Mobile & Desktop Push Notifications (zero signup)
  4. Free Telegram Bot API Push Notifications
  5. Optional Fast2SMS fallback (if configured)
  6. Graceful development simulation log when no live transport applies
"""
import json
import smtplib
import urllib.request
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from typing import Any, Dict, Optional

from app.config import settings
from app.core.logger import logger
from app.core.resilience import retry_sync

_PLACEHOLDER_MARKERS = ("your_", "example.com", "changeme", "app_password", "xxxx")


def _clean_secret(value: Any) -> str:
    """Returns trimmed string or empty string if unset or an obvious template placeholder."""
    text = (str(value) if value is not None else "").strip()
    if not text:
        return ""
    lowered = text.lower()
    if any(marker in lowered for marker in _PLACEHOLDER_MARKERS):
        return ""
    return text


def _purpose_labels(purpose: str) -> str:
    """Maps OTP purpose to user-friendly Hindi/English context text."""
    return {
        "register": "Khata Panjikaran (Account Signup)",
        "login": "Surakshit OTP Login (Sign In)",
        "reset_password": "Password Reset",
    }.get((purpose or "").strip().lower(), "Verification")


def get_free_otp_capabilities() -> Dict[str, Any]:
    """Reports active free OTP delivery transports without leaking credentials."""
    email_smtp = bool(_clean_secret(settings.SMTP_USER) and _clean_secret(settings.SMTP_PASSWORD))
    resend_http = bool(_clean_secret(getattr(settings, "RESEND_API_KEY", None)))
    brevo_http = bool(_clean_secret(getattr(settings, "BREVO_API_KEY", None)))
    ntfy_push = bool(_clean_secret(getattr(settings, "NTFY_TOPIC", None)))
    telegram_bot = bool(
        _clean_secret(getattr(settings, "TELEGRAM_BOT_TOKEN", None))
        and _clean_secret(getattr(settings, "TELEGRAM_CHAT_ID", None))
    )
    fast2sms = bool(_clean_secret(getattr(settings, "FAST2SMS_API_KEY", None)))
    is_prod = (settings.APP_ENV or "development").lower() == "production"
    dev_sandbox = bool(settings.ENABLE_DEV_OTP_HINT and not is_prod)

    return {
        "email_ready": email_smtp or resend_http or brevo_http,
        "free_mobile_push_ready": ntfy_push or telegram_bot,
        "mobile_push_ready": ntfy_push or telegram_bot or fast2sms,
        "channels": {
            "email_smtp": email_smtp,
            "resend_http": resend_http,
            "brevo_http": brevo_http,
            "ntfy_push": ntfy_push,
            "telegram": telegram_bot,
            "fast2sms": fast2sms,
            "dev_sandbox": dev_sandbox,
        },
        "twilio_enabled": False,
    }


def build_otp_html(otp: str, purpose_text: str) -> str:
    """Creates a high-contrast, responsive HTML email template for Sanjeevani OTPs."""
    return f"""<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #F4F6F0; margin: 0; padding: 20px; }}
    .container {{ max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 20px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); }}
    .header {{ background: #2B4A30; padding: 28px 24px; text-align: center; }}
    .header h1 {{ color: #ffffff; margin: 0; font-size: 22px; font-weight: 700; letter-spacing: 0.5px; }}
    .header p {{ color: #D4A359; margin: 6px 0 0; font-size: 13px; font-weight: 500; }}
    .content {{ padding: 32px 24px; text-align: center; color: #1E2A43; }}
    .intro {{ font-size: 14px; line-height: 1.5; color: #556376; margin-bottom: 24px; }}
    .otp-box {{ display: inline-block; background: #F0F7EE; border: 2px dashed #5A7855; border-radius: 16px; padding: 16px 36px; margin: 8px 0 24px; }}
    .otp-code {{ font-family: 'Courier New', Courier, monospace; font-size: 34px; font-weight: 800; letter-spacing: 8px; color: #2B4A30; }}
    .expiry {{ font-size: 12px; color: #8C5E24; font-weight: 600; margin-top: 4px; }}
    .warning {{ font-size: 11px; color: #8E9BAE; line-height: 1.4; border-top: 1px solid #f1f5f9; padding-top: 18px; margin-top: 20px; }}
    .footer {{ background: #fafaf9; padding: 16px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #f1f5f9; }}
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>Sanjeevani 2.0 • संजीवनी</h1>
      <p>Rural Health & AYUSH Tele-Consultation Platform</p>
    </div>
    <div class="content">
      <p class="intro">
        Namaste! Aapka surakshit <strong>{purpose_text}</strong> OTP niche diya gaya hai:
      </p>
      <div class="otp-box">
        <div class="otp-code">{otp}</div>
      </div>
      <p class="expiry">⏱ Yeh OTP agle 10 minute tak hi maanya hai.</p>
      <p class="warning">
        Suraksha hetu yeh code kisi ke sath sajha na karein. Sanjeevani team kabhi aapse aapka OTP ya password nahi mangti.
      </p>
    </div>
    <div class="footer">
      Sanjeevani Health Informatics • Himalayan Community Health & Triage Initiative
    </div>
  </div>
</body>
</html>"""


def _post_json(url: str, payload: Dict[str, Any], headers: Dict[str, str], caller: str) -> bool:
    """Posts JSON payload using stdlib urllib with retries."""
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=data, method="POST")
    req.add_header("Content-Type", "application/json")
    for k, v in headers.items():
        req.add_header(k, v)

    def _do_post():
        with urllib.request.urlopen(req, timeout=10.0) as resp:
            return 200 <= resp.status < 300

    return bool(retry_sync(_do_post, max_retries=2, base_delay=0.4, max_delay=2.0, caller_name=caller))


def _send_via_resend(to_email: str, subject: str, plain_text: str, html_content: str) -> bool:
    api_key = _clean_secret(getattr(settings, "RESEND_API_KEY", None))
    if not api_key:
        return False
    sender = settings.EMAIL_FROM or "Sanjeevani Health <onboarding@resend.dev>"
    return _post_json(
        "https://api.resend.com/emails",
        {"from": sender, "to": [to_email], "subject": subject, "text": plain_text, "html": html_content},
        {"Authorization": f"Bearer {api_key}"},
        "Resend_Email",
    )


def _send_via_brevo(to_email: str, subject: str, plain_text: str, html_content: str) -> bool:
    api_key = _clean_secret(getattr(settings, "BREVO_API_KEY", None))
    if not api_key:
        return False
    smtp_user = _clean_secret(settings.SMTP_USER) or "noreply@sanjeevani.gov.in"
    return _post_json(
        "https://api.brevo.com/v3/smtp/email",
        {
            "sender": {"name": "Sanjeevani Health", "email": smtp_user},
            "to": [{"email": to_email}],
            "subject": subject,
            "textContent": plain_text,
            "htmlContent": html_content,
        },
        {"api-key": api_key, "Accept": "application/json"},
        "Brevo_Email",
    )


def send_ntfy_push(
    topic: str,
    title: str,
    message: str,
    tags: str = "bell",
    priority: str = "default",
    click_url: Optional[str] = None,
) -> bool:
    """Delivers a free push notification via ntfy.sh (or configured NTFY_SERVER)."""
    clean_topic = _clean_secret(topic).lstrip("/")
    if not clean_topic:
        return False
    server = (_clean_secret(getattr(settings, "NTFY_SERVER", None)) or "https://ntfy.sh").rstrip("/")
    url = f"{server}/{clean_topic}"
    body = (message or "").encode("utf-8")
    req = urllib.request.Request(url, data=body, method="POST")
    # Strip non-ASCII header characters safely for HTTP headers
    safe_title = (title or "Sanjeevani Reminder").encode("latin-1", "replace").decode("latin-1")
    req.add_header("Title", safe_title)
    req.add_header("Priority", priority or "default")
    req.add_header("Tags", tags or "bell")
    if click_url:
        req.add_header("Click", click_url)

    def _do_ntfy():
        with urllib.request.urlopen(req, timeout=8.0) as resp:
            return 200 <= resp.status < 300

    return bool(retry_sync(_do_ntfy, max_retries=2, base_delay=0.4, max_delay=2.0, caller_name="ntfy_push"))


def _send_via_ntfy(target_label: str, otp: str, purpose_label: str) -> bool:
    topic = _clean_secret(getattr(settings, "NTFY_TOPIC", None))
    if not topic:
        return False
    return send_ntfy_push(
        topic=topic,
        title=f"Sanjeevani OTP: {otp}",
        message=f"Target: {target_label}\nPurpose: {purpose_label}\nOTP Code: {otp} (Valid 10 mins)",
        tags="key,shield",
        priority="high",
    )


def _send_via_telegram(target_label: str, otp: str, purpose_label: str) -> bool:
    bot_token = _clean_secret(getattr(settings, "TELEGRAM_BOT_TOKEN", None))
    chat_id = _clean_secret(getattr(settings, "TELEGRAM_CHAT_ID", None))
    if not (bot_token and chat_id):
        return False
    msg = (
        f"🔐 Sanjeevani OTP Verification\n"
        f"• Purpose: {purpose_label}\n"
        f"• Account: {target_label}\n"
        f"• OTP Code: {otp}\n"
        f"⏱ Valid for 10 minutes."
    )
    return _post_json(
        f"https://api.telegram.org/bot{bot_token}/sendMessage",
        {"chat_id": chat_id, "text": msg},
        {},
        "Telegram_OTP",
    )


def send_email_otp(to_email: str, otp: str, purpose: str = "register") -> Dict[str, Any]:
    """
    Sends an OTP verification email using free Gmail SMTP, with optional free Resend/Brevo fallback.
    Falls back gracefully to development simulation logs if unconfigured.
    """
    purpose_label = _purpose_labels(purpose)
    subject = f"[{otp}] Sanjeevani {purpose_label} Verification Code"
    plain_text = f"Sanjeevani Verification Code: {otp}\nValid for 10 minutes for {purpose_label}. Do not share this OTP."
    html_content = build_otp_html(otp, purpose_label)

    smtp_user = _clean_secret(settings.SMTP_USER)
    smtp_pass = _clean_secret(settings.SMTP_PASSWORD)

    if smtp_user and smtp_pass:
        try:
            msg = MIMEMultipart("alternative")
            msg["Subject"] = subject
            msg["From"] = settings.EMAIL_FROM or f"Sanjeevani Health <{smtp_user}>"
            msg["To"] = to_email
            msg.attach(MIMEText(plain_text, "plain", "utf-8"))
            msg.attach(MIMEText(html_content, "html", "utf-8"))

            def _send_smtp():
                with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=12.0) as server:
                    server.ehlo()
                    server.starttls()
                    server.ehlo()
                    server.login(smtp_user, smtp_pass)
                    server.send_message(msg)

            retry_sync(_send_smtp, max_retries=2, base_delay=0.5, max_delay=3.0, caller_name="SMTP_Send")
            logger.info(f"[NotificationService] Successfully delivered OTP email to {to_email} via Gmail SMTP.")
            return {
                "success": True,
                "message": f"6-digit OTP email {to_email} par bhej diya gaya hai (Gmail SMTP).",
                "status": "sent",
                "channel": "email_smtp",
            }
        except Exception as e:
            logger.error(f"[NotificationService Error] Failed to send email via SMTP ({e}).")

    # Optional free HTTPS email APIs (useful if outbound SMTP port 587 is blocked)
    for channel_name, sender_fn in (("resend_http", _send_via_resend), ("brevo_http", _send_via_brevo)):
        try:
            if sender_fn(to_email, subject, plain_text, html_content):
                logger.info(f"[NotificationService] OTP email delivered to {to_email} via {channel_name}.")
                return {
                    "success": True,
                    "message": f"6-digit OTP email {to_email} par bhej diya gaya hai ({channel_name}).",
                    "status": "sent",
                    "channel": channel_name,
                }
        except Exception as e:
            logger.error(f"[NotificationService Error] {channel_name} failed: {e}")

    logger.info(f"[NotificationService] [DEV SIMULATION] Sent OTP [{otp}] to email: {to_email} (Purpose: {purpose})")
    return {
        "success": True,
        "message": f"Dev simulation OTP {to_email} ke liye tayyar hai (Gmail SMTP configure na hone par dev preview use karein).",
        "status": "simulated",
        "channel": "dev_sandbox",
    }


def send_sms_otp(to_phone: str, otp: str, purpose: str = "register") -> Dict[str, Any]:
    """
    Delivers a mobile verification OTP using 100% free push channels (ntfy.sh / Telegram Bot)
    or optional Fast2SMS — without any Twilio dependency.
    """
    purpose_label = _purpose_labels(purpose)
    clean_phone = to_phone.replace("+91", "").strip()
    masked_phone = f"+91 ******{clean_phone[-4:]}" if len(clean_phone) >= 4 else to_phone

    # 1. Free ntfy.sh mobile/browser push notification (zero signup, zero Twilio)
    try:
        if _send_via_ntfy(masked_phone, otp, purpose_label):
            logger.info(f"[NotificationService] OTP push delivered for +91{clean_phone} via free ntfy.sh.")
            return {
                "success": True,
                "message": f"OTP notification {masked_phone} ke liye free ntfy.sh channel par bhej diya gaya hai.",
                "status": "sent",
                "channel": "ntfy_push",
            }
    except Exception as e:
        logger.error(f"[NotificationService Error] ntfy push failed: {e}")

    # 2. Free Telegram Bot instant alert
    try:
        if _send_via_telegram(masked_phone, otp, purpose_label):
            logger.info(f"[NotificationService] OTP alert delivered for +91{clean_phone} via free Telegram Bot.")
            return {
                "success": True,
                "message": f"OTP message {masked_phone} ke liye Telegram par bhej diya gaya hai.",
                "status": "sent",
                "channel": "telegram",
            }
    except Exception as e:
        logger.error(f"[NotificationService Error] Telegram alert failed: {e}")

    # 3. Optional Fast2SMS Indian domestic SMS fallback (never Twilio)
    fast2sms_key = _clean_secret(getattr(settings, "FAST2SMS_API_KEY", None))
    if fast2sms_key:
        try:
            url = "https://www.fast2sms.com/dev/bulkV2"
            payload = json.dumps({"variables_values": otp, "route": "otp", "numbers": clean_phone}).encode("utf-8")
            req = urllib.request.Request(url, data=payload, method="POST")
            req.add_header("authorization", fast2sms_key)
            req.add_header("Content-Type", "application/json")

            def _dispatch_fast2sms():
                with urllib.request.urlopen(req, timeout=10.0) as resp:
                    if resp.status not in (200, 201):
                        return False
                    body = json.loads(resp.read().decode("utf-8", errors="ignore") or "{}")
                    return bool(body.get("return", True))

            if retry_sync(_dispatch_fast2sms, max_retries=2, base_delay=0.5, caller_name="Fast2SMS"):
                logger.info(f"[NotificationService] SMS delivered to +91{clean_phone} via Fast2SMS.")
                return {
                    "success": True,
                    "message": f"OTP SMS +91{clean_phone} par bhej diya gaya hai.",
                    "status": "sent",
                    "channel": "fast2sms",
                }
        except Exception as e:
            logger.error(f"[NotificationService Error] Fast2SMS failed: {e}")

    # 4. Graceful dev simulation log (note: Gmail Email OTP is recommended free channel when offline)
    logger.info(f"[NotificationService] [DEV SIMULATION] Sent mobile OTP [{otp}] for +91 {clean_phone} (Purpose: {purpose})")
    return {
        "success": True,
        "message": (
            f"Mobile +91{clean_phone} ke liye OTP tayyar hai. Free live SMS-free delivery ke liye Email OTP, "
            "ntfy.sh, ya Telegram channel use karein."
        ),
        "status": "simulated",
        "channel": "dev_sandbox",
    }


def _deliver_free_email(to_email: str, subject: str, plain_text: str, html_content: str) -> str:
    """Delivers an email via Gmail SMTP with Resend/Brevo fallbacks. Returns channel name or empty string."""
    smtp_user = _clean_secret(settings.SMTP_USER)
    smtp_pass = _clean_secret(settings.SMTP_PASSWORD)
    if smtp_user and smtp_pass:
        try:
            msg = MIMEMultipart("alternative")
            msg["Subject"] = subject
            msg["From"] = settings.EMAIL_FROM or f"Sanjeevani Health <{smtp_user}>"
            msg["To"] = to_email
            msg.attach(MIMEText(plain_text, "plain", "utf-8"))
            msg.attach(MIMEText(html_content, "html", "utf-8"))

            def _send_smtp():
                with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=12.0) as server:
                    server.ehlo()
                    server.starttls()
                    server.ehlo()
                    server.login(smtp_user, smtp_pass)
                    server.send_message(msg)

            retry_sync(_send_smtp, max_retries=2, base_delay=0.5, max_delay=3.0, caller_name="SMTP_SOS_Send")
            return "email_smtp"
        except Exception as e:
            logger.error(f"[NotificationService Error] Emergency email SMTP failed: {e}")

    for channel_name, sender_fn in (("resend_http", _send_via_resend), ("brevo_http", _send_via_brevo)):
        try:
            if sender_fn(to_email, subject, plain_text, html_content):
                return channel_name
        except Exception as e:
            logger.error(f"[NotificationService Error] Emergency {channel_name} failed: {e}")
    return ""


def send_emergency_dispatch_alerts(
    patient_name: str,
    primary_call_phone: str,
    family_contacts: list,
    reason: str,
    location_text: str = "",
    recipient_email: str = "",
) -> Dict[str, Any]:
    """
    Sends free real-time emergency SOS alerts via ntfy.sh / Telegram / free Email
    with clickable tel: details for the configured helpline and mentioned family contacts.
    Never uses paid SMS gateways or Twilio, and routes safely without dialing live 108 in demo mode.
    """
    delivered_channels = []
    family_summary = ", ".join(
        f"{c.get('name', 'Family')} (+91{c.get('phone')})" for c in (family_contacts or []) if c.get("phone")
    ) or "None provided"

    alert_lines = [
        f"🚨 Sanjeevani Emergency SOS Alert",
        f"Patient: {patient_name}",
        f"Priority Call Number: +91{primary_call_phone} (Demo SOS Line)",
        f"Family Contacts to Call: {family_summary}",
        f"Reason / Symptoms: {reason}",
    ]
    if location_text:
        alert_lines.append(f"Location / GPS: {location_text}")
    plain_text = "\n".join(alert_lines)

    topic = _clean_secret(getattr(settings, "NTFY_TOPIC", None))
    if topic:
        try:
            server = (_clean_secret(getattr(settings, "NTFY_SERVER", None)) or "https://ntfy.sh").rstrip("/")
            req = urllib.request.Request(f"{server}/{topic.lstrip('/')}", data=plain_text.encode("utf-8"), method="POST")
            req.add_header("Title", f"SOS Alert: {patient_name}")
            req.add_header("Priority", "urgent")
            req.add_header("Tags", "rotating_light,ambulance")

            def _do_sos_ntfy():
                with urllib.request.urlopen(req, timeout=8.0) as resp:
                    return 200 <= resp.status < 300

            if retry_sync(_do_sos_ntfy, max_retries=1, base_delay=0.3, max_delay=1.5, caller_name="ntfy_sos"):
                delivered_channels.append("ntfy_push")
        except Exception as e:
            logger.error(f"[NotificationService Error] Emergency ntfy push failed: {e}")

    bot_token = _clean_secret(getattr(settings, "TELEGRAM_BOT_TOKEN", None))
    chat_id = _clean_secret(getattr(settings, "TELEGRAM_CHAT_ID", None))
    if bot_token and chat_id:
        try:
            if _post_json(
                f"https://api.telegram.org/bot{bot_token}/sendMessage",
                {"chat_id": chat_id, "text": plain_text},
                {},
                "Telegram_SOS",
            ):
                delivered_channels.append("telegram")
        except Exception as e:
            logger.error(f"[NotificationService Error] Emergency Telegram alert failed: {e}")

    target_email = (recipient_email or "").strip() or _clean_secret(settings.SMTP_USER)
    if target_email and "@" in target_email:
        html_body = (
            f"<h2>🚨 Sanjeevani Emergency SOS Alert</h2>"
            f"<p><strong>Patient:</strong> {patient_name}</p>"
            f"<p><strong>Emergency Call Target:</strong> <a href='tel:+91{primary_call_phone}'>+91 {primary_call_phone}</a></p>"
            f"<p><strong>Family Contacts:</strong> {family_summary}</p>"
            f"<p><strong>Reason:</strong> {reason}</p>"
            + (f"<p><strong>Location:</strong> {location_text}</p>" if location_text else "")
        )
        ch = _deliver_free_email(target_email, f"🚨 Sanjeevani SOS: {patient_name}", plain_text, html_body)
        if ch:
            delivered_channels.append(ch)

    return {
        "channels": delivered_channels,
        "summary_text": plain_text,
    }
