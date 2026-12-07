from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def setup_function():
    app.state.rag = type("FakeRag", (), {"documents": {}})()


def test_health_reports_configuration(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)

    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "documents": 0, "configured": False}


def test_upload_rejects_non_pdf():
    response = client.post(
        "/api/documents",
        files=[("files", ("notes.txt", b"not a pdf", "text/plain"))],
    )

    assert response.status_code == 415
    assert response.json()["detail"] == "Only PDF files are supported."


def test_upload_rejects_invalid_pdf_content():
    response = client.post(
        "/api/documents",
        files=[("files", ("notes.pdf", b"not a pdf", "application/pdf"))],
    )

    assert response.status_code == 415
    assert response.json()["detail"] == "notes.pdf is not a valid PDF."


def test_upload_accepts_multiple_pdfs_and_lists_them():
    rag = app.state.rag

    def add_pdf(filename, content):
        document = {"id": filename, "name": filename, "pages": 1}
        rag.documents[filename] = document
        return document

    rag.add_pdf = add_pdf
    response = client.post(
        "/api/documents",
        files=[
            ("files", ("guide.pdf", b"%PDF-1.4 guide", "application/pdf")),
            ("files", ("report.pdf", b"%PDF-1.4 report", "application/pdf")),
        ],
    )

    assert response.status_code == 200
    assert [document["name"] for document in response.json()["documents"]] == [
        "guide.pdf",
        "report.pdf",
    ]
    assert len(client.get("/api/documents").json()["documents"]) == 2


def test_chat_returns_answer_and_sources(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    app.state.rag.documents["guide.pdf"] = {"id": "guide.pdf", "name": "guide.pdf", "pages": 1}
    app.state.rag.answer = lambda question, history: {
        "answer": f"{history[0].content}: {question}",
        "sources": [],
    }

    response = client.post(
        "/api/chat",
        json={
            "question": "  What is this about? ",
            "history": [{"role": "user", "content": "Tell me about the guide"}],
        },
    )

    assert response.status_code == 200
    assert response.json()["answer"] == "Tell me about the guide: What is this about?"


def test_chat_requires_gemini_key(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    app.state.rag.documents["guide.pdf"] = {"id": "guide.pdf", "name": "guide.pdf", "pages": 1}

    response = client.post("/api/chat", json={"question": "Summarize this document"})

    assert response.status_code == 503
    assert "GEMINI_API_KEY" in response.json()["detail"]


def test_chat_requires_a_document():
    response = client.post("/api/chat", json={"question": "What is in this PDF?"})

    assert response.status_code == 409
    assert response.json()["detail"] == "Upload a PDF before asking a question."


def test_chat_rejects_blank_question():
    response = client.post("/api/chat", json={"question": "   "})

    assert response.status_code == 422


def test_chat_limits_history_length():
    response = client.post(
        "/api/chat",
        json={
            "question": "Follow up",
            "history": [{"role": "user", "content": "Earlier question"}] * 13,
        },
    )

    assert response.status_code == 422
