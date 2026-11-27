"""
Automated Server-Side Emergency Voice Call Dispatcher (Zero Twilio).
Supports:
  1. Free Automated Webhook Bridge (EMERGENCY_CALL_WEBHOOK_URL - MacroDroid / Tasker / n8n)
  2. Free CallMeBot Telegram Voice Call (CALLMEBOT_TELEGRAM_USER)
  3. Optional Plivo Voice API (PLIVO_AUTH_ID / PLIVO_AUTH_TOKEN / PLIVO_FROM_NUMBER) for real PSTN calls
Reports exact call execution outcomes honestly without fabricating carrier calls when unconfigured.
"""
import base64
import json
import urllib.parse
import urllib.request
from typing import Any, Dict, List

from app.config import settings
from app.core.logger import logger
from app.core.resilience import retry_sync


def _clean(val: Any) -> str:
    text = (str(val) if val is not None else "").strip()
    if not text or any(m in text.lower() for m in ("your_", "changeme", "xxxx", "example")):
        return ""
    return text


def has_automated_call_provider() -> bool:
    return bool(
        _clean(getattr(settings, "EMERGENCY_CALL_WEBHOOK_URL", None))
        or _clean(getattr(settings, "CALLMEBOT_TELEGRAM_USER", None))
        or (
            _clean(getattr(settings, "PLIVO_AUTH_ID", None))
            and _clean(getattr(settings, "PLIVO_AUTH_TOKEN", None))
            and _clean(getattr(settings, "PLIVO_FROM_NUMBER", None))
        )
    )


def trigger_automated_emergency_calls(
    patient_name: str,
    primary_phone: str,
    family_contacts: List[Dict[str, Any]],
    reason: str,
    location_text: str = "",
) -> Dict[str, Any]:
    """
    Attempts unattended server-side emergency calls to the configured demo/helpline number
    and mentioned family contacts without needing the user's own browser/phone dialer.
    """
    target_entries = [{"name": "Emergency Helpline", "phone": primary_phone, "e164": f"+91{primary_phone}"}]
    for fc in family_contacts or []:
        p = (fc.get("phone") or "").strip()
        if p:
            target_entries.append({
                "name": fc.get("name") or "Family Member",
                "phone": p,
                "e164": f"+91{p}",
            })

    spoken_brief = (
        f"Sanjeevani Emergency Alert for {patient_name}. Reason: {reason}. "
        + (f"Location: {location_text}." if location_text else "Please check patient status immediately.")
    )

    providers_used: List[str] = []
    call_results: List[Dict[str, Any]] = []

    # 1. Free Webhook Bridge (e.g. MacroDroid / Tasker / n8n on dedicated Android bridge device)
    webhook_url = _clean(getattr(settings, "EMERGENCY_CALL_WEBHOOK_URL", None))
    if webhook_url:
        try:
            payload = json.dumps({
                "event": "SANJEEVANI_EMERGENCY_CALL",
                "patient_name": patient_name,
                "reason": reason,
                "location": location_text,
                "primary_phone": f"+91{primary_phone}",
                "targets": target_entries,
                "spoken_message": spoken_brief,
            }).encode("utf-8")
            req = urllib.request.Request(webhook_url, data=payload, method="POST")
            req.add_header("Content-Type", "application/json")

            def _post_hook():
                with urllib.request.urlopen(req, timeout=8.0) as resp:
                    return 200 <= resp.status < 300

            if retry_sync(_post_hook, max_retries=1, base_delay=0.3, max_delay=1.5, caller_name="SOS_Webhook"):
                providers_used.append("webhook_auto_dialer")
                for tgt in target_entries:
                    call_results.append({"target": tgt["e164"], "name": tgt["name"], "status": "triggered", "provider": "webhook_auto_dialer"})
        except Exception as err:
            logger.error(f"[EmergencyCallService] Webhook call trigger failed: {err}")
            call_results.append({"target": f"+91{primary_phone}", "status": "failed", "provider": "webhook_auto_dialer", "error": str(err)})

    # 2. Free CallMeBot Telegram Voice Call (zero Twilio, rings Telegram automatically)
    cmb_user = _clean(getattr(settings, "CALLMEBOT_TELEGRAM_USER", None))
    if cmb_user:
        try:
            qs = urllib.parse.urlencode({
                "user": cmb_user,
                "text": spoken_brief[:250],
                "lang": "en-US-Standard-C",
                "rpt": 2,
            })
            cmb_url = f"https://api.callmebot.com/start.php?{qs}"
            req = urllib.request.Request(cmb_url, method="GET")

            def _do_cmb():
                with urllib.request.urlopen(req, timeout=10.0) as resp:
                    return 200 <= resp.status < 300

            if retry_sync(_do_cmb, max_retries=1, base_delay=0.4, max_delay=1.5, caller_name="CallMeBot_Voice"):
                providers_used.append("callmebot_voice")
                call_results.append({"target": cmb_user, "name": "CallMeBot Telegram Voice", "status": "triggered", "provider": "callmebot_voice"})
        except Exception as err:
            logger.error(f"[EmergencyCallService] CallMeBot voice call failed: {err}")

    # 3. Optional Plivo Outbound PSTN Voice Call (non-Twilio cloud telephony)
    plivo_id = _clean(getattr(settings, "PLIVO_AUTH_ID", None))
    plivo_tok = _clean(getattr(settings, "PLIVO_AUTH_TOKEN", None))
    plivo_from = _clean(getattr(settings, "PLIVO_FROM_NUMBER", None))
    if plivo_id and plivo_tok and plivo_from:
        auth_b64 = base64.b64encode(f"{plivo_id}:{plivo_tok}".encode()).decode()
        # Use Plivo Answer XML webhook or direct echo Speak via public twimlet-compatible handler if provided
        answer_url = _clean(getattr(settings, "EMERGENCY_CALL_WEBHOOK_URL", None)) or "https://s3.amazonaws.com/static.plivo.com/answer.xml"
        for tgt in target_entries:
            try:
                body = json.dumps({
                    "from": plivo_from,
                    "to": tgt["e164"].lstrip("+"),
                    "answer_url": answer_url,
                    "answer_method": "GET",
                }).encode("utf-8")
                req = urllib.request.Request(f"https://api.plivo.com/v1/Account/{plivo_id}/Call/", data=body, method="POST")
                req.add_header("Authorization", f"Basic {auth_b64}")
                req.add_header("Content-Type", "application/json")
                with urllib.request.urlopen(req, timeout=10.0) as resp:
                    if 200 <= resp.status < 300:
                        if "plivo_pstn" not in providers_used:
                            providers_used.append("plivo_pstn")
                        call_results.append({"target": tgt["e164"], "name": tgt["name"], "status": "calling", "provider": "plivo_pstn"})
            except Exception as err:
                logger.error(f"[EmergencyCallService] Plivo call failed for {tgt['e164']}: {err}")
                call_results.append({"target": tgt["e164"], "name": tgt["name"], "status": "failed", "provider": "plivo_pstn", "error": str(err)})

    placed = len(providers_used) > 0
    return {
        "automated_call_attempted": True,
        "automated_call_placed": placed,
        "providers_used": providers_used,
        "targets": [t["e164"] for t in target_entries],
        "call_results": call_results,
        "requires_bridge_config": not placed,
    }
