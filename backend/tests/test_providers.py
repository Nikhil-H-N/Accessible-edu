from .test_flow import c, post, sample, tmp
from unittest.mock import patch, MagicMock
from fastapi import HTTPException
from app.db import Session, Page
from app.agents import Item, QuizBatch


def test_batch_diagnostic_and_validation_fallback(monkeypatch):
    monkeypatch.chdir(tmp.name)
    post("auth/signup", name="Ravi", email="batch@example.org", password="sample-pass")
    doc = c.post("/api/upload", files={"file": ("notes.pdf", sample())}).json()["id"]
    path = f"doc/{doc}"
    monkeypatch.setenv("GEMINI_API_KEY", "mock")
    monkeypatch.setenv("GEMINI_MIN_INTERVAL_SEC", "0")
    batch = QuizBatch(items=[
        Item(question="What moves through routers?", options=["Packets", "Files", "Ports", "Trees"],
             correct=0, reason="Routers forward packets."),
        Item(question="What can a full buffer cause?", options=["Routing", "Loss", "Growth", "Capacity"],
             correct=1, reason="The buffer can drop packets."),
    ])
    with patch("app.agents.client") as factory:
        generate = factory.return_value.models.generate_content
        generate.return_value.text = batch.model_dump_json()
        quiz = post(path + "/quiz", count=2)
        assert generate.call_count == 1 and not quiz["notice"]
        assert [x["page"] for x in quiz["items"]] == [1, 2]
        answers = {str(x["id"]): i for i, x in enumerate(quiz["items"])}
        assert post(path + "/submit", id=quiz["id"], answers=answers)["info"]["score"] == 100
        generate.return_value.text = '{"items":[]}'
        quiz = post(path + "/quiz", count=3)
        assert quiz["notice"] and len(quiz["items"]) == 3
        assert generate.call_count == 2
    post(path + "/delete")


def test_quiz_skips_cover_and_recovers_from_provider_failure(monkeypatch):
    monkeypatch.chdir(tmp.name)
    post("auth/signup", name="Asha", email="practice@example.org", password="sample-pass")
    doc = c.post("/api/upload", files={"file": ("sample.pdf", sample())}).json()["id"]
    path = f"doc/{doc}"
    with Session.begin() as s:
        s.query(Page).filter_by(doc=doc, num=1).one().body = "Module 1\nCourse overview"
    quiz = post(path + "/quiz", count="3", scope="Document", minutes="5")
    assert len(quiz["items"]) == 3
    assert all(x["page"] == 2 for x in quiz["items"])
    monkeypatch.setenv("GEMINI_API_KEY", "mock")
    with patch("app.practice.ask", side_effect=HTTPException(503, "offline")) as ask:
        quiz = post(path + "/quiz", count=3, mode="Kannada")
        assert ask.call_count == 1
        assert quiz["notice"] and len(quiz["items"]) == 3
        assert len(set(x["question"] for x in quiz["items"])) == 3
        assert all("correct" not in x and len(x["options"]) == 4 for x in quiz["items"])
        assert len(post(path + "/submit", id=quiz["id"], answers={})["info"]["rows"]) == 3
        assert c.get("/api/" + path).json()["mastery"][0]["info"]["mode"] == "Simple English"
    post(path + "/delete")


def test_analysis_and_videos(monkeypatch):
    monkeypatch.chdir(tmp.name)
    post("auth/signup", name="Test", email="mock@example.org", password="example-pass")
    monkeypatch.setenv("GEMINI_API_KEY", "mock")
    monkeypatch.setenv("YOUTUBE_API_KEY", "mock")

    def outline(role, b, *args):
        assert role == "outline_batch"
        pages = []
        for item in b["pages"]:
            topic = item["text"].splitlines()[0]
            pages.append(
                dict(
                    page=item["page"],
                    chapter=topic,
                    topics=[topic],
                    terms=["Networks"],
                    prerequisites=[],
                    visuals=[],
                )
            )
        return dict(pages=pages)

    def embedding(texts, *, query=False):
        return [[1.0, 0.0] for x in texts]

    with (
        patch("app.ingest.ask", side_effect=outline),
        patch("app.ingest.embed", side_effect=embedding),
    ):
        id = c.post("/api/upload", files={"file": ("text.pdf", sample())}).json()["id"]
    path = f"doc/{id}"
    assert c.get("/api/" + path).json()["stage"] == "Ready"
    with patch(
        "app.practice.ask",
        return_value=dict(
            question="What is a packet?",
            options=["a", "b", "c", "d"],
            correct=1,
            reason="Test",
        ),
    ):
        q = post(path + "/quiz", count=1)
        assert (
            post(path + "/submit", id=q["id"], answers={str(q["items"][0]["id"]): 1})[
                "info"
            ]["score"]
            == 100
        )
    r = MagicMock()
    r.json.side_effect = [
        {"items": [{"id": {"videoId": "demo"}}]},
        {
            "items": [
                dict(
                    id="demo",
                    snippet=dict(
                        title="Packet Switching lecture",
                        channelTitle="Demo",
                        thumbnails={"medium": {"url": "https://example.org"}},
                    ),
                    contentDetails={"duration": "PT3M"},
                )
            ]
        },
    ]
    with patch("app.practice.httpx.get", return_value=r):
        assert post(path + "/videos")[0]["info"]["id"] == "demo"
    with patch("app.agents.embed", side_effect=embedding), patch("app.agents.client"):
        assert (
            post(
                path + "/stamp",
                text="WEBVTT\n\n00:00:13.000 --> 00:00:17.000\nPacket switching",
            )["start"]
            == 13
        )
    post(path + "/delete")
