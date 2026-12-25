"""Worker-local aggregate counters. Never collect requests, names or clinical content."""
from collections import Counter, deque
from datetime import datetime, timezone
from threading import Lock
from time import monotonic
import os

lock = Lock()
started = datetime.now(timezone.utc).isoformat()
counts = Counter()
latencies = deque(maxlen=300)
login_failures = {}


def failed_signin(uid):
    with lock:
        t = monotonic()
        samples = [v for v in login_failures.get(uid, []) if t-v < 900]
        login_failures[uid] = (samples + [t])[-10:]
        counts["failed_signins"] += 1


def alerts(uid=None):
    with lock:
        cutoff = monotonic() - 900
        for key in list(login_failures):
            if login_failures[key][-1] < cutoff:
                del login_failures[key]
        return sum(1 for k, samples in login_failures.items()
                   if (uid is None or k == uid) and sum(i > cutoff for i in samples) >= 3)


def usage(result):
    data = getattr(result, "usage_metadata", None)
    with lock:
        counts["ai_responses"] += 1
        if isinstance(data, dict) and isinstance(data.get("total_tokens"), int):
            counts["tokens"] += data["total_tokens"]
            counts["metered"] += 1


def snapshot():
    with lock:
        data = dict(counts)
        times = sorted(latencies)
    try:
        rate = float(os.getenv("CARE_COST_PER_MILLION_INR", "0"))
    except ValueError:
        rate = 0
    cost = round(data["tokens"] * rate / 1e6, 4) if 0 < rate < 1e9 and data.get("metered") else None
    return dict(data, since=started, flagged_accounts=alerts(), estimated_inr=cost,
                p95_ms=times[int((len(times)-1)*.95)] if times else None)


class Observe:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        begin = monotonic()
        status = 500

        async def observe(message):
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
            await send(message)
        try:
            await self.app(scope, receive, observe)
        finally:
            with lock:
                counts["requests"] += 1
                if status >= 500:
                    counts["server_errors"] += 1
                elif status >= 400:
                    counts["client_errors"] += 1
                latencies.append(round(1000*(monotonic()-begin)))
