"""Activity log: one JSON line per question, plus one per feedback vote. Stored in data/activity.jsonl."""
import json, threading, time, uuid
from collections import Counter
from config import ROOT

PATH = ROOT / "data" / "activity.jsonl"
_lock = threading.Lock()

def _append(record):
    PATH.parent.mkdir(parents=True, exist_ok=True)
    with _lock, PATH.open("a", encoding="utf-8") as f:
        f.write(json.dumps(record, ensure_ascii=False) + "\n")

def log_question(question, status, top_score, latency_ms):
    rid = uuid.uuid4().hex
    _append({"type": "question", "id": rid, "time": time.strftime("%Y-%m-%d %H:%M"),
             "question": question, "status": status,
             "top_score": top_score, "latency_ms": latency_ms})
    return rid

def log_feedback(rid, helpful):
    _append({"type": "feedback", "id": rid, "helpful": helpful})

def summary():
    questions, votes = [], {}
    if PATH.exists():
        with _lock:
            lines = PATH.read_text(encoding="utf-8").splitlines()
        for line in lines:
            if not line.strip():
                continue
            r = json.loads(line)
            if r["type"] == "question":
                questions.append(r)
            else:
                votes[r["id"]] = r["helpful"]
    refused, text = Counter(), {}
    for q in questions:
        if q["status"] == "refused":
            key = " ".join(q["question"].lower().split())
            refused[key] += 1
            text.setdefault(key, q["question"])
    return {
        "total": len(questions),
        "refused": sum(refused.values()),
        "helpful": sum(1 for v in votes.values() if v),
        "not_helpful": sum(1 for v in votes.values() if not v),
        "top_refused": [{"question": text[k], "count": c} for k, c in refused.most_common(10)],
    }
