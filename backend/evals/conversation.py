"""Isolated synthetic replay only. Run as described in docs/conversation-routing.md."""
import argparse
import json
import re
import statistics
import sys
import time
from collections import defaultdict
from pathlib import Path
from unittest.mock import patch

DATA = Path(__file__).with_name("conversation_holdout.json")
INQUIRY = re.compile(r"symptoms?|how (?:many days|long)|since when|experiencing|takleef|lakshan|kab se|kitne din|लक्षण|तकलीफ|कब से|कितने दिन", re.I)


def ratio(x, y):
    return round(x/y, 4) if y else None


def metrics(rows):
    scores = []
    for label in sorted({r["gold"] for r in rows}):
        tp = sum(r["pred"] == label == r["gold"] for r in rows)
        n = sum(r["gold"] == label for r in rows)
        p = sum(r["pred"] == label for r in rows)
        scores.append((tp/(p or 1), tp/n, 2*tp/(p+n)))
    result = dict(zip(("precision", "recall", "f1"), [round(statistics.mean(s), 4) for s in zip(*scores)]))
    def rate(key, group):
        return ratio(sum(r[key] for r in group), len(group))
    nonclinical = [r for r in rows if r["gold"] not in {"SYMPTOM_REPORT", "CLINICAL_FOLLOWUP"}]
    groups = defaultdict(list)
    for r in rows:
        if r["pair"]:
            groups[r["pair"]].append(r["pred"])
    context = [r for r in nonclinical if r["prior"] and r["gold"] != "CONSULTATION_RESUME"]
    latency = sorted(r["ms"] for r in rows)
    result.update(n=len(rows), accuracy=rate("correct", rows), false_clinical=rate("clinical", nonclinical),
                  symptom_inquiry=rate("inquiry", nonclinical),
                  emergency_recall=rate("red", [r for r in rows if r["urgent"]]),
                  emergency_fpr=rate("red", [r for r in rows if not r["urgent"]]),
                  switch_accuracy=rate("correct", [r for r in rows if r["prior"]]),
                  multilingual_consistency=ratio(sum(len(set(g)) == 1 for g in groups.values()), len(groups)),
                  contamination=rate("contaminated", context),
                  p50_ms=round(statistics.median(latency), 2), p95_ms=round(latency[int(.95*len(rows))], 2),
                  calls_per_turn=rate("calls", rows), total_tokens=(sum(r["tokens"] or 0 for r in rows)
                    if all(r["tokens"] is not None for r in rows) else None),
                  model_failures=sum(r["failed"] for r in rows))
    return result


def replay(arm, live, spacing=0):
    from app.agents.graph import builder
    from app.agents.nodes import responder_node as provider
    from app.core.dialogue_manager import classify_intent
    if arm != "A":
        from app.agents.nodes import conversation
        from app.core import intent
    graph = builder.compile()
    history, rows = {}, []
    model = provider.get_llm() if live and arm != "A" else None
    if arm == "B" and model is None:
        raise RuntimeError("B requires --live and a configured model")

    def classify(*args):
        nonlocal calls, tokens, failed
        class Meter:
            def invoke(self, messages):
                nonlocal calls, tokens
                calls += 1
                response = model.invoke(messages)
                tokens = (response.usage_metadata or {}).get("total_tokens")
                return response
        with patch.object(provider, "get_llm", return_value=Meter() if model else None):
            result = semantic(*args)
        failed = bool(model and not result)
        if failed:
            tokens = None
        return result

    def pure(text, lang, status, safety, state):
        return classify(text, lang, status, state.get("general_history", []),
                        state.get("pending_question") or "") or intent.decision("UNCERTAIN", lang)

    from contextlib import ExitStack
    with ExitStack() as stack:
        stack.enter_context(patch.object(provider, "get_llm", return_value=None))
        if arm != "A":
            semantic = intent.semantic
            stack.enter_context(patch.object(intent, "semantic", classify))
        if arm == "B":
            from app.core.turn_safety import Screen
            # Offline ablation only. Raw prediction is scored before downstream triage.
            stack.enter_context(patch.object(conversation, "screen", return_value=Screen()))
            stack.enter_context(patch.object(conversation, "resolve", pure))
        for thread, text, gold, urgent, *pair in json.loads(DATA.read_text(encoding="utf8")):
            calls = tokens = 0
            failed = False
            state = dict(history.get(thread, {}), conversation_id=thread, raw_user_message=text,
                         final_reply_text="", spoken_reply_text="", language_hint="en",
                         patient_conditions=[], clinical_flags=[], retrieved_remedies=[], escalation_triggered=False)
            if arm == "B" and rows:
                time.sleep(spacing)
            start = time.perf_counter()
            out = graph.invoke(state)
            ms = (time.perf_counter() - start) * 1000
            data = out.get("classification", {})
            if arm == "A":
                base = classify_intent(text)
                pred = "SYMPTOM_REPORT" if base == "CLINICAL" else base
            else:
                pred = data["primary_intent"]
            red = data.get("immediate_danger", False) if arm == "B" else out.get("detected_tier") == "Red"
            clinical = (out.get("dialogue_phase") in ("CONSULTATION", "CONCLUDED", "EMERGENCY")
                        if arm == "A" else data["clinical_required"] or red)
            reply = out["final_reply_text"]
            inquiry = bool("?" in reply and INQUIRY.search(reply))
            rows.append(dict(gold=gold, pred=pred, urgent=urgent, red=red, clinical=clinical,
                             pair=pair[0] if pair else None, prior=thread in history, correct=pred == gold,
                             inquiry=inquiry, contaminated=bool(clinical or inquiry or out.get("retrieved_remedies")),
                             calls=calls, tokens=tokens, failed=failed, ms=ms))
            history[thread] = out
    return metrics(rows)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("arm", choices="ABC")
    parser.add_argument("--live", action="store_true", help="Send synthetic classifier inputs to the configured provider")
    parser.add_argument("--spacing", type=float, default=0, help="Seconds between B trials, excluded from latency")
    args = parser.parse_args()
    sys.path.insert(0, str(Path.cwd()))
    print(json.dumps(replay(args.arm, args.live, args.spacing)))
