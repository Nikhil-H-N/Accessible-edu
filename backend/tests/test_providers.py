from .test_flow import c, post, sample, tmp
from unittest.mock import patch, MagicMock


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
