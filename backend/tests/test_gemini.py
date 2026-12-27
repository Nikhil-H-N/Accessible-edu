import json
from unittest.mock import patch
import httpx
import pytest
from fastapi import HTTPException
from .test_flow import c, post, tmp, sample
from app.agents import ask, embed, embedding_model


def test_gemini_sdk(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-credential")
    monkeypatch.setenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
    monkeypatch.setenv("GEMINI_EMBEDDING_MODEL", "gemini-embedding-2")
    seen = []

    def send(self, request, **kwargs):
        body = json.loads(request.content)
        seen.append(body)
        if request.url.path.endswith(":generateContent"):
            assert "gemini-3.5-flash-lite" in request.url.path
            image = body["contents"][0]["parts"][1]["inlineData"]
            assert image.get("mimeType", image.get("mime_type")) == "image/png"
            assert image["data"] == "c2FtcGxl"
            assert body["generationConfig"]["responseMimeType"] == "application/json"
            assert body["generationConfig"]["responseJsonSchema"]["properties"]["text"]
            data = {
                "candidates": [
                    {
                        "content": {
                            "role": "model",
                            "parts": [{"text": json.dumps({"text": "TCP"})}],
                        }
                    }
                ]
            }
        else:
            assert "gemini-embedding-2" in request.url.path
            assert len(body["requests"]) == 2
            data = {"embeddings": [{"values": [v] * 768} for v in [0.1, 0.2]]}
        return httpx.Response(200, json=data, request=request)

    with patch.object(httpx.Client, "send", send):
        assert ask("ocr", {}, b"sample")["text"] == "TCP"
        assert len(embed(["one", "two"])) == 2
    assert len(seen) == 2


def test_configuration(tmp_path):
    from configure import configure
    from dotenv import dotenv_values

    path = tmp_path / ".env"
    path.write_text("YOUTUBE_API_KEY=unchanged\nSECRET_KEY=\n", encoding="utf8")
    configure(tmp_path, "test-only-placeholder")
    initial = dotenv_values(path)
    assert len(initial["SECRET_KEY"]) == 64
    configure(tmp_path, "another-test-placeholder")
    updated = dotenv_values(path)
    assert updated["GEMINI_API_KEY"] == "another-test-placeholder"
    assert updated["YOUTUBE_API_KEY"] == "unchanged"
    assert updated["SECRET_KEY"] == initial["SECRET_KEY"]


def test_quota_and_missing_key(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "")
    with pytest.raises(HTTPException, match="GEMINI_API_KEY"):
        ask("prompt", {})
    monkeypatch.setenv("GEMINI_API_KEY", "test-credential")
    from google.genai.errors import ClientError

    with patch("app.agents.client") as factory:
        factory.return_value.models.generate_content.side_effect = ClientError(
            429, {"error": {"message": "secret"}}
        )
        with pytest.raises(HTTPException, match="quota") as ex:
            ask("prompt", {})
        assert "secret" not in ex.value.detail


def test_reindex(monkeypatch):
    monkeypatch.chdir(tmp.name)
    post(
        "auth/signup",
        name="Reader",
        email="reader@example.org",
        password="sample-password",
    )
    id = c.post("/api/upload", files={"file": ("old.pdf", sample())}).json()["id"]
    path = f"doc/{id}"
    monkeypatch.setenv("GEMINI_API_KEY", "mock")
    assert c.get("/api/" + path).json()["needs_index"]
    with patch(
        "app.ingest.embed", side_effect=lambda texts: [[0.3] * 768 for t in texts]
    ):
        post(path + "/reindex")
    d = c.get("/api/" + path).json()
    assert d["embedding_model"] == embedding_model() and not d["needs_index"]
    monkeypatch.setenv("GEMINI_EMBEDDING_MODEL", "other")
    assert c.get("/api/" + path).json()["needs_index"]
    post(path + "/delete")
