"""Synthetic routing checks. From backend run python -m evals.screen_report."""
import json
from collections import defaultdict
from pathlib import Path

from app.core.turn_safety import screen


def cases():
    return json.loads(Path(__file__).with_name("screen_cases.json").read_text(encoding="utf-8"))


def report():
    groups = defaultdict(lambda: dict(cases=0, emergencies=0, missed=[], overcalled=[], disagreements=[]))
    for row in cases():
        stats = groups[row["group"]]
        result = screen(row["text"], row.get("age")).kind
        stats["cases"] += 1
        expected = row["expected"]
        stats["emergencies"] += int(expected == "emergency")
        if expected != result:
            stats["disagreements"].append(dict(id=row["id"], expected=expected, actual=result))
            if expected == "emergency":
                stats["missed"].append(row["id"])
            elif result == "emergency":
                stats["overcalled"].append(row["id"])
    return groups


if __name__ == "__main__":
    data = report()
    print(json.dumps(data, indent=2))
    raise SystemExit(int(any(row["disagreements"] for row in data.values())))
