import os, tempfile
from pathlib import Path
from unittest.mock import patch, MagicMock

tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
os.environ["DATABASE_URL"] = "sqlite:///" + (Path(tmp.name) / "test.db").as_posix()
os.environ["GEMINI_API_KEY"] = ""
os.environ["YOUTUBE_API_KEY"] = ""
from app.main import app
from app.db import Base, engine, Session, Topic, Doc, Diagram, add
from app.agents import Lesson, ask, sources
from fastapi.testclient import TestClient
import pymupdf as fitz

Base.metadata.create_all(engine)
c = TestClient(app, headers={"x-study": "1"})


def post(path, **b):
    r = c.post("/api/" + path, json=b)
    assert r.status_code == 200, r.text
    return r.json()


def sample():
    pdf = fitz.open()
    for title, body in [
        (
            "Packet Switching",
            "Networks divide messages into smaller packets. Each packet travels through routers to reach its destination. Packets carry addresses that identify the destination.",
        ),
        (
            "Congestion Control",
            "Congestion occurs when incoming traffic exceeds available capacity. Routers store waiting packets in buffers. A full buffer can cause packet loss.",
        ),
    ]:
        p = pdf.new_page()
        p.insert_text((50, 90), title, fontsize=26, color=(0.1, 0.24, 0.75))
        p.insert_textbox((50, 140, 510, 500), body, fontsize=16)
    return pdf.tobytes()


def test_flow(monkeypatch):
    monkeypatch.chdir(tmp.name)
    creds = dict(name="Student", email="one@example.org", password="test-password")
    post("auth/signup", **creds)
    post("profile", profile={"done": True}, access={"size": 20})
    assert c.get("/api/me").json()["access"]["size"] == 20
    post("logout")
    assert c.get("/api/me").status_code == 401
    post("auth/login", **creds)
    r = c.post("/api/upload", files={"file": ("notes.pdf", sample())})
    id = r.json()["id"]
    base = f"doc/{id}"

    def detail():
        return c.get("/api/" + base).json()

    d = detail()
    assert len(d["chapters"]) == 2
    t = d["concepts"][0]["id"]
    with Session.begin() as s:
        assert 1 in sources(s, s.get(Doc, id), s.get(Topic, t), "packet")
        a = add(
            s,
            Diagram,
            topic=t,
            doc=id,
            info={
                "directed": False,
                "nodes": [{"label": x} for x in "AB"],
                "edges": [dict(source="A", target="B")],
            },
        )
    assert post(base + "/graph", diagram=a.id, start="A", end="B")["path"] == ["A", "B"]
    for i in range(2):
        q = post(base + "/quiz", count=1)
        assert "correct" not in q["items"][0]
        assert post(base + "/submit", id=q["id"], answers={})["info"]["score"] == 0
    assert detail()["gaps"] and detail()["revision"] and detail()["mastery"]
    with patch(
        "app.main.ask",
        return_value=dict(explanation="Example", follow_up="More?", pages=[1]),
    ):
        post(base + "/teach", question="explain")
        assert detail()["messages"][0]["info"]["explanation"] == "Example"
    with patch("app.main.ask", return_value={"text": "Explain packets."}):
        prompt = post(base + "/prompt", kind="Descriptive", marks=5)
    with patch(
        "app.main.ask",
        return_value=dict(
            concept=80, terminology=80, completeness=80, structure=80, relevance=80
        ),
    ):
        assert (
            post(base + "/grade", prompt=prompt["id"], answer="Packets route data.")[
                "info"
            ]["score"]
            == 4
        )
    assert c.post("/api/" + base + "/videos", json={}).status_code == 503
    post("logout")
    post("auth/signup", **{**creds, "email": "two@example.org"})
    assert c.get("/api/" + base).status_code == 404
    post("logout")
    post("auth/login", **creds)
    post(base + "/clear")
    assert not detail()["mastery"]
    post(base + "/delete")
    assert c.get("/api/" + base).status_code == 404


def test_lock():
    fake = MagicMock()
    responses = []
    for text in ["ಹಲೋ", "TCP ನಿಯಂತ್ರಣ"]:
        r = MagicMock()
        r.text = Lesson(explanation=text, follow_up="?", pages=[1]).model_dump_json()
        responses.append(r)
    fake.models.generate_content.side_effect = responses
    with patch("app.agents.client", return_value=fake):
        assert (
            "TCP"
            in ask("teach", dict(mode="Kannada", sources={1: "TCP"}), locks=["TCP"])[
                "explanation"
            ]
        )


if __name__ == "__main__":
    Path("../sample.pdf").write_bytes(sample())
