import json, time
from pathlib import Path

DEFAULT = [0.2, 0.15, 0.25, 0.1]


def params():
    f = Path("parameters.json")
    return json.loads(f.read_text()) if f.exists() else DEFAULT


def update(p, y, k):
    _, learn, guess, slip = k
    pred = p * (1 - slip) + (1 - p) * guess
    post = p * (1 - slip) / pred if y else p * slip / (1 - pred)
    return pred, post + (1 - post) * learn


def trace(s, topic, y, mode, reason):
    from . import db as d

    def get(cls):
        return s.query(cls).filter_by(topic=topic.id).first() or d.add(
            s, cls, topic=topic.id, doc=topic.doc
        )

    m = get(d.Master)
    v = m.info
    k = params()
    _, p = update(v.get("p", k[0]), y, k)
    wrong = v.get("wrong", 0) + int(not y)
    streak = v.get("streak", 0) + 1 if y else 0
    m.info = dict(
        p=p,
        wrong=wrong,
        streak=streak,
        n=v.get("n", 0) + 1,
        last=time.time(),
        mode=mode,
        correct=y,
    )
    r = get(d.Review)
    days = (
        max(1, round(min(60, 2 ** min(streak, 6)) * p / (1 + wrong * 0.1))) if y else 0
    )
    r.info = dict(due=time.time() + days * 86400, days=days)
    if wrong >= 2:
        g = get(d.Gap)
        kind = (
            "Language"
            if y and mode == "Kannada" and v.get("mode") != "Kannada"
            else "Conceptual"
        )
        edges = s.query(d.Edge).filter_by(dst=topic.id)
        if any(
            a.info["wrong"] >= 2 and a.info["p"] < 0.65
            for e in edges
            for a in s.query(d.Master).filter_by(topic=e.src)
        ):
            kind = "Prerequisite"
        g.info = dict(
            kind=kind,
            evidence=f"{wrong} misses in {m.info['n']} checks. Latest mode: {mode}. {reason}",
            confidence="moderate" if wrong >= 3 else "low",
            resolved=streak >= 2,
        )
    return p


def intervention(state):
    if not state:
        return "Start with a short diagnostic."
    if state["streak"] >= 2 and state["p"] > 0.8:
        return "Try a harder application problem."
    if state["wrong"] >= 2 and not state["correct"]:
        return "Review foundations and use a worked example before reassessment."
    if not state["correct"]:
        return "Check again in simpler English, then use a different example."
    return "Practise writing an exam answer."
