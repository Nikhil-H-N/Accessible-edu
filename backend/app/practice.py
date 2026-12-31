import logging, random, re, os, httpx
from .db import *
from .agents import ask, key, HTTPException, rank
from .ml import trace

log = logging.getLogger(__name__)


_META_LINE_RE = re.compile(
    r"\b(?:module|chapter|unit|section|slide|page)\s*(?:\d+|number|no\.?|#)\b|\btable\s+of\s+contents\b",
    re.I,
)


def keyword_items(targets, pages, count):
    """Build distinct blanks in coverage order, skipping sparse pages."""
    candidates = {}
    for topic in targets:
        if topic.page in candidates:
            continue
        lines = [
            line.strip() for line in re.split(r"[.!?\n]", pages[topic.page])
            if len(line.strip()) >= 20 and not _META_LINE_RE.search(line)
        ]
        pool = [
            (line, word)
            for line in lines
            for word in set(re.findall(r"\b[a-zA-Z]{4,}\b|\b[A-Z]{2,3}\b", line))
            if word.lower() not in {"this", "that", "with", "from", "into", "have", "which", "their"}
        ]
        random.shuffle(pool)
        words = {w.casefold(): w for _, w in pool}
        if len(words) >= 4:
            candidates[topic.page] = (pool, words)

    seen, pairs = set(), []
    while len(pairs) < count:
        before = len(pairs)
        for topic in targets:
            if topic.page not in candidates:
                continue
            pool, words = candidates[topic.page]
            while pool:
                line, word = pool.pop()
                question = re.sub(r"\b" + re.escape(word) + r"\b", "____", line)
                if question in seen:
                    continue
                seen.add(question)
                options = random.sample([v for k, v in words.items() if k != word.casefold()], 3)
                options.append(word)
                random.shuffle(options)
                pairs.append((topic, dict(
                    question=question, options=options, correct=options.index(word), reason=line,
                )))
                break
            if len(pairs) == count:
                break
        if len(pairs) == before:
            break
    return pairs


def diagnostic_items(s, targets, pages, count, settings):
    chosen = [targets[i % len(targets)] for i in range(count)]
    mastery = {m.topic: m.info for m in s.query(Master).filter_by(doc=chosen[0].doc)}
    prompts = [
        dict(topic=a.title, page=a.page, mastery=mastery.get(a.id, {}))
        for a in chosen
    ]
    mode = settings.get("mode", "Simple English")
    if count == 1:
        item = ask("quiz", dict(
            **prompts[0], mode=mode, settings=settings, source=pages[chosen[0].page][:11000],
        ))
        return [(chosen[0], item)]
    result = ask("quiz_batch", dict(
        mode=mode, settings=settings, targets=prompts,
        sources={a.page: pages[a.page][:6000] for a in chosen},
    ))
    return list(zip(chosen, result["items"], strict=True))


def quiz(s, d, t, b):
    pool = s.query(Topic).filter_by(doc=d.id).order_by(Topic.id).all()
    targets = (
        [t]
        if b.get("scope") == "Topic"
        else [r for r in pool if b.get("scope") != "Chapter" or r.chapter == t.chapter]
    )
    if b.get("kind") == "Prerequisite":
        foundations = {e.src for e in s.query(Edge).filter_by(doc=d.id, dst=t.id)}
        targets = [r for r in pool if r.id in foundations] or targets
    try:
        count = min(12, max(1, int(b.get("count", 3))))
    except (TypeError, ValueError):
        raise HTTPException(422, "Choose a valid number of questions.")
    pages = dict(s.query(Page.num, Page.body).filter_by(doc=d.id).all())
    targets = [a for a in targets if pages.get(a.page, "").strip()]
    targets.sort(key=lambda a: a.id != t.id)
    # Prefer content over covers and section dividers, within the requested scope.
    substantial = [a for a in targets if len(pages[a.page].strip()) >= 80]
    pairs, notices = [], []
    if key() and targets and not b.get("local"):
        try:
            pairs = diagnostic_items(s, substantial or targets, pages, count, b)
        except HTTPException as exc:
            if exc.status_code not in (502, 503):
                raise
            log.warning(
                "AI quiz generation failed mode=%s count=%d status=%d detail=%s; falling back to English keyword practice",
                b.get("mode", "Simple English"),
                count,
                exc.status_code,
                exc.detail,
            )
            notices.append("AI questions were unavailable. Using English keyword practice.")
    if not pairs:
        pairs = keyword_items(targets, pages, count)
        b = {**b, "mode": "Simple English", "local": True}
    if not pairs:
        raise HTTPException(
            422, "Too little usable text in this selection. Choose Document coverage or material with more English text."
        )
    if len(pairs) < count:
        notices.append(f"Only {len(pairs)} distinct questions could be made from this selection.")

    q = add(s, Quiz, doc=d.id, topic=t.id, info=b)
    out = []
    for a, x in pairs:
        row = add(s, Question, doc=d.id, topic=a.id, quiz=q.id, info=x)
        out.append(dict(id=row.id, question=x["question"], options=x["options"], page=a.page))
    return dict(id=q.id, items=out, notice=" ".join(notices))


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
