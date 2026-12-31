import random, re, os, httpx
from .db import *
from .agents import ask, key, HTTPException, rank
from .ml import trace


_META_LINE_RE = re.compile(
    r"\b(?:module|chapter|unit|section|slide|page)\s*(?:\d+|number|no\.?|#)\b|\btable\s+of\s+contents\b",
    re.I,
)


def quiz(s, d, t, b):
    pool = s.query(Topic).filter_by(doc=d.id).all()
    targets = (
        [t]
        if b.get("scope") == "Topic"
        else [r for r in pool if b.get("scope") != "Chapter" or r.chapter == t.chapter]
    )
    if b.get("kind") == "Prerequisite":
        foundations = [
            s.get(Topic, e.src) for e in s.query(Edge).filter_by(doc=d.id, dst=t.id)
        ]
        if foundations:
            targets = foundations
    mode = b.get("mode", "Simple English")
    if not key():
        mode = "Simple English"
        b["mode"] = mode
    targets.sort(key=lambda r: r.id != t.id)
    q = add(s, Quiz, doc=d.id, topic=t.id, info=b)
    out = []
    for i in range(min(12, max(1, int(b.get("count", 3))))):
        a = targets[i % len(targets)]
        body = s.query(Page).filter_by(doc=d.id, num=a.page).one().body
        m = s.query(Master).filter_by(topic=a.id).first()
        if key():
            locks = [
                r.word
                for r in s.query(Term).filter_by(doc=d.id, page=a.page).limit(6)
            ]
            x = ask(
                "quiz",
                dict(
                    topic=a.title,
                    mode=mode,
                    source=body[:11000],
                    settings=b,
                    mastery=m.info if m else {},
                    previous=[o["question"] for o in out],
                    instruction=(
                        "Adapt to mastery and avoid repeats. "
                        "Test actual concept understanding (definitions, how things work, protocols, comparisons, scenarios, cause/effect, or problem-solving). "
                        "Never ask which module, chapter, unit, section, slide, or page number a topic belongs to, or any syllabus/table-of-contents numbering."
                        + (
                            " Write the question stem, all four answer options, and the explanation (reason) in Kannada script (ಕನ್ನಡ), keeping core English technical terms verbatim in English."
                            if mode == "Kannada"
                            else ""
                        )
                    ),
                ),
                locks=locks,
            )
        else:
            all_sentences = [l for l in re.split(r"[.!?\n]", body) if len(l) > 22]
            sentences = [l for l in all_sentences if not _META_LINE_RE.search(l)] or all_sentences
            candidates = [
                (l, w)
                for l in sentences
                for w in set(re.findall(r"\b[A-Za-z]{4,}\b", l))
            ]
            random.shuffle(candidates)
            opts = set(re.findall(r"\b[A-Za-z]{4,}\b", body))
            if len(opts) < 4 or not candidates:
                raise HTTPException(
                    422,
                    "Need more English text for keyword practice. Add Gemini for diagnostics.",
                )
            l, w = next(
                (
                    (line, word)
                    for line, word in candidates
                    if line.replace(word, "____") not in [o["question"] for o in out]
                ),
                candidates[0],
            )
            options = random.sample(sorted(opts - {w}), 3) + [w]
            random.shuffle(options)
            x = dict(
                question=l.replace(w, "____"),
                options=options,
                correct=options.index(w),
                reason=l,
            )
        row = add(s, Question, doc=d.id, topic=a.id, quiz=q.id, info=x)
        out.append(
            dict(id=row.id, question=x["question"], options=x["options"], page=a.page)
        )
    return dict(id=q.id, items=out)


def grade(s, d, b):
    q = s.query(Quiz).filter_by(doc=d.id, id=b["id"]).with_for_update().first()
    if not q or s.query(Result).filter_by(quiz=q.id).first():
        raise HTTPException(409, "Attempt unavailable or already graded.")
    rows = []
    for r in s.query(Question).filter_by(quiz=q.id).order_by(Question.id):
        a = b["answers"].get(str(r.id), -1)
        y = a == r.info["correct"]
        t = s.get(Topic, r.topic)
        add(
            s,
            Answer,
            doc=d.id,
            topic=t.id,
            question=r.id,
            info=dict(choice=a, correct=y),
        )
        p = trace(
            s, t, y, q.info.get("mode", "Simple English"), r.info["question"][:100]
        )
        rows.append(
            dict(**r.info, choice=a, ok=y, p=p, topic=t.id, title=t.title, page=t.page)
        )
    result = dict(rows=rows, score=round(100 * sum(r["ok"] for r in rows) / len(rows)))
    return dump(add(s, Result, doc=d.id, topic=q.topic, quiz=q.id, info=result))


def videos(s, d, t, b):
    k = os.getenv("YOUTUBE_API_KEY")
    if not k:
        raise HTTPException(503, "Set YOUTUBE_API_KEY in backend/.env and restart.")

    def api(route, **kw):
        try:
            r = httpx.get(
                "https://www.googleapis.com/youtube/v3/" + route,
                params=dict(key=k, **kw),
                timeout=15,
            )
            r.raise_for_status()
            return r.json()["items"]
        except Exception:
            raise HTTPException(503, "Check YouTube API key, quota and connection.")

    lang = "kn" if b.get("mode") == "Kannada" else "en"
    ids = [
        v["id"]["videoId"]
        for v in api(
            "search",
            part="snippet",
            q=d.subject + " " + t.title + " lecture " + lang,
            type="video",
            videoEmbeddable="true",
            relevanceLanguage=lang,
            maxResults=6,
        )
    ]
    if not ids:
        return []
    rows = []
    for v in api("videos", part="snippet,contentDetails", id=",".join(ids)):
        a = v["snippet"]
        language = a.get("defaultAudioLanguage", "unknown")
        match = set(t.title.lower().split()) & set(a["title"].lower().split())
        x = dict(
            id=v["id"],
            title=a["title"],
            channel=a["channelTitle"],
            image=a["thumbnails"]["medium"]["url"],
            language=language,
            duration=v["contentDetails"]["duration"][2:],
            rank=len(match)
            + int(language.startswith(lang))
            + int("lecture" in a["title"].lower()),
        )
        rows.append(dump(add(s, Video, doc=d.id, topic=t.id, info=x)))
    return sorted(rows, key=lambda r: -r["info"]["rank"])


def timestamp(raw, q):
    from .agents import embed, client
    from types import SimpleNamespace

    rows = []
    for segment in re.split(r"\n\s*\n", raw.replace("\r", ""))[:150]:
        m = re.search(r"(?:(\d+):)?(\d+):(\d+)[.,]\d+ --> [^\n]+\n(.+)", segment, re.S)
        if m:
            rows.append(
                SimpleNamespace(
                    start=int(m[1] or 0) * 3600 + int(m[2]) * 60 + int(m[3]),
                    body=m[4][:400],
                )
            )
    if not rows:
        raise HTTPException(422, "Provide valid VTT or SRT captions.")
    client()
    for a, v in zip(rows, embed([r.body for r in rows])):
        a.vector = v
    a = rank(rows, q)[0]
    return dict(start=a.start, text=a.body)
