import io
from pathlib import Path
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings, get_settings
from app.main import create_app
from app.services.llm_service import StructuredRAGAnswer


def build_minimal_pdf(text_pages: list[str]) -> bytes:
    """Create a valid multi-page PDF with real extractable text objects without external dependencies."""
    objects = []

    # 1: Catalog, 2: Pages
    page_ids = []
    next_obj_id = 3
    page_entries = []

    for page_text in text_pages:
        content_obj_id = next_obj_id
        page_obj_id = next_obj_id + 1
        next_obj_id += 2
        page_ids.append(page_obj_id)

        escaped = (
            page_text.replace("\\", "\\\\")
            .replace("(", "\\(")
            .replace(")", "\\)")
        )
        stream = f"BT /F1 12 Tf 50 720 Td ({escaped}) Tj ET".encode("latin-1")
        page_entries.append((content_obj_id, page_obj_id, stream))

    font_obj_id = next_obj_id

    objects.append((1, b"<< /Type /Catalog /Pages 2 0 R >>"))
    kids_str = " ".join(f"{pid} 0 R" for pid in page_ids)
    objects.append((2, f"<< /Type /Pages /Kids [{kids_str}] /Count {len(page_ids)} >>".encode("latin-1")))

    for content_obj_id, page_obj_id, stream in page_entries:
        objects.append(
            (
                content_obj_id,
                f"<< /Length {len(stream)} >>\nstream\n".encode("latin-1")
                + stream
                + b"\nendstream",
            )
        )
        objects.append(
            (
                page_obj_id,
                (
                    f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
                    f"/Resources << /Font << /F1 {font_obj_id} 0 R >> >> "
                    f"/Contents {content_obj_id} 0 R >>"
                ).encode("latin-1"),
            )
        )

    objects.append((font_obj_id, b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"))

    objects.sort(key=lambda item: item[0])

    buffer = io.BytesIO()
    buffer.write(b"%PDF-1.4\n")
    offsets = [0]
    for obj_id, body in objects:
        offsets.append(buffer.tell())
        buffer.write(f"{obj_id} 0 obj\n".encode("latin-1"))
        buffer.write(body)
        buffer.write(b"\nendobj\n")

    xref_pos = buffer.tell()
    buffer.write(f"xref\n0 {len(objects) + 1}\n".encode("latin-1"))
    buffer.write(b"0000000000 65535 f \n")
    for offset in offsets[1:]:
        buffer.write(f"{offset:010d} 00000 n \n".encode("latin-1"))

    buffer.write(
        (
            f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\n"
            f"startxref\n{xref_pos}\n%%EOF\n"
        ).encode("latin-1")
    )
    return buffer.getvalue()


@pytest.fixture()
def client(tmp_path: Path, monkeypatch):
    storage_dir = tmp_path / "storage"
    monkeypatch.setenv("STORAGE_DIR", str(storage_dir))
    monkeypatch.setenv("GEMINI_API_KEY", "test-gemini-key")

    get_settings.cache_clear()
    from app.api import dependencies

    dependencies.get_file_store.cache_clear()
    dependencies.get_embedding_service.cache_clear()
    dependencies.get_rag_service.cache_clear()

    app = create_app()
    with TestClient(app) as test_client:
        yield test_client

    get_settings.cache_clear()
    dependencies.get_file_store.cache_clear()
    dependencies.get_embedding_service.cache_clear()
    dependencies.get_rag_service.cache_clear()


def test_health_endpoint(client: TestClient):
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["app_name"] == "AI Chat With PDF"
    assert body["gemini_configured"] is True


def test_reject_non_pdf_and_traversal_user_id(client: TestClient):
    bad_user_res = client.get("/api/documents", headers={"X-User-Id": "../evil"})
    assert bad_user_res.status_code == 400

    res = client.post(
        "/api/documents/upload",
        headers={"X-User-Id": "alice_01"},
        files={"file": ("notes.txt", b"not a pdf", "text/plain")},
    )
    assert res.status_code == 400

    fake_pdf = client.post(
        "/api/documents/upload",
        headers={"X-User-Id": "alice_01"},
        files={"file": ("fake.pdf", b"plain text pretending to be pdf", "application/pdf")},
    )
    assert fake_pdf.status_code == 400


def test_full_pdf_upload_rag_search_isolation_and_delete(client: TestClient):
    pdf_bytes = build_minimal_pdf(
        [
            "Quarterly Revenue Report: Total revenue reached 4.2 million dollars in Q3.",
            "Engineering Roadmap: FAISS vector search and Gemini RAG pipeline launched.",
        ]
    )

    with patch(
        "app.services.llm_service.LLMService.generate_initial_questions",
        return_value=["What was Q3 revenue?", "What launched in the roadmap?"],
    ):
        upload_res = client.post(
            "/api/documents/upload",
            headers={"X-User-Id": "user_alpha"},
            files={"file": ("report.pdf", pdf_bytes, "application/pdf")},
        )

    assert upload_res.status_code == 201, upload_res.text
    uploaded = upload_res.json()["document"]
    doc_id = uploaded["id"]
    assert uploaded["filename"] == "report.pdf"
    assert uploaded["total_pages"] == 2
    assert uploaded["chunk_count"] >= 2

    # User isolation: user_beta sees 0 documents
    beta_docs = client.get("/api/documents", headers={"X-User-Id": "user_beta"})
    assert beta_docs.status_code == 200
    assert beta_docs.json()["total"] == 0

    alpha_docs = client.get("/api/documents", headers={"X-User-Id": "user_alpha"})
    assert alpha_docs.status_code == 200
    assert alpha_docs.json()["total"] == 1

    # Ask grounded question
    with patch(
        "app.services.llm_service.LLMService.generate_rag_answer",
        return_value=StructuredRAGAnswer(
            answer="Total revenue reached **4.2 million dollars** in Q3 *(report.pdf, Page 1)*.",
            suggested_questions=["What is on Page 2?"],
        ),
    ) as mock_llm:
        ask_res = client.post(
            "/api/chat/ask",
            headers={"X-User-Id": "user_alpha"},
            json={"question": "What was the Q3 revenue?"},
        )

    assert ask_res.status_code == 200, ask_res.text
    ask_data = ask_res.json()
    assert "4.2 million dollars" in ask_data["answer"]
    assert len(ask_data["sources"]) >= 1
    assert ask_data["sources"][0]["document_name"] == "report.pdf"
    assert mock_llm.called

    # Verify history
    hist_res = client.get("/api/chat/history", headers={"X-User-Id": "user_alpha"})
    assert hist_res.status_code == 200
    assert hist_res.json()["total"] == 2

    # Clear history
    clear_res = client.delete("/api/chat/history", headers={"X-User-Id": "user_alpha"})
    assert clear_res.status_code == 200
    assert clear_res.json()["cleared"] is True

    # Delete document & verify removed from list
    del_res = client.delete(
        f"/api/documents/{doc_id}",
        headers={"X-User-Id": "user_alpha"},
    )
    assert del_res.status_code == 200
    assert del_res.json()["deleted"] is True

    after_docs = client.get("/api/documents", headers={"X-User-Id": "user_alpha"})
    assert after_docs.json()["total"] == 0


def test_multi_pdf_filtering_partial_delete_and_missing_key(
    client: TestClient, monkeypatch
):
    pdf_one = build_minimal_pdf(["Alpha policy: Employees receive 20 days of annual leave."])
    pdf_two = build_minimal_pdf(["Beta policy: Remote work stipends are 500 dollars per year."])

    with patch(
        "app.services.llm_service.LLMService.generate_initial_questions",
        return_value=["What is the policy?"],
    ):
        r1 = client.post(
            "/api/documents/upload",
            headers={"X-User-Id": "multi_user"},
            files={"file": ("alpha.pdf", pdf_one, "application/pdf")},
        )
        r2 = client.post(
            "/api/documents/upload",
            headers={"X-User-Id": "multi_user"},
            files={"file": ("beta.pdf", pdf_two, "application/pdf")},
        )

    assert r1.status_code == 201
    assert r2.status_code == 201
    doc1_id = r1.json()["document"]["id"]
    doc2_id = r2.json()["document"]["id"]

    # Scoped search to doc2 only
    with patch(
        "app.services.llm_service.LLMService.generate_rag_answer",
        return_value=StructuredRAGAnswer(
            answer="Remote work stipends are 500 dollars per year *(beta.pdf, Page 1)*.",
            suggested_questions=[],
        ),
    ):
        scoped_res = client.post(
            "/api/chat/ask",
            headers={"X-User-Id": "multi_user"},
            json={"question": "What is the stipend?", "document_ids": [doc2_id]},
        )
    assert scoped_res.status_code == 200
    sources = scoped_res.json()["sources"]
    assert len(sources) >= 1
    assert all(src["document_id"] == doc2_id for src in sources)

    # Delete doc1 and verify doc2 still works in FAISS
    del_r1 = client.delete(
        f"/api/documents/{doc1_id}",
        headers={"X-User-Id": "multi_user"},
    )
    assert del_r1.status_code == 200

    with patch(
        "app.services.llm_service.LLMService.generate_rag_answer",
        return_value=StructuredRAGAnswer(
            answer="Remote work stipends are 500 dollars per year *(beta.pdf, Page 1)*.",
            suggested_questions=[],
        ),
    ):
        after_del_res = client.post(
            "/api/chat/ask",
            headers={"X-User-Id": "multi_user"},
            json={"question": "What is the remote work stipend?"},
        )
    assert after_del_res.status_code == 200
    assert after_del_res.json()["sources"][0]["document_id"] == doc2_id

    # Missing Gemini API key returns clean 503 instead of crashing
    get_settings().gemini_api_key = ""
    no_key_res = client.post(
        "/api/chat/ask",
        headers={"X-User-Id": "multi_user"},
        json={"question": "Tell me about remote work"},
    )
    assert no_key_res.status_code == 503
    assert "GEMINI_API_KEY" in no_key_res.json()["detail"]


def test_cors_host_normalization_and_gemini_embedding_provider(tmp_path: Path, monkeypatch):
    monkeypatch.setenv("ALLOWED_ORIGINS", "ai-chat-with-pdf-frontend.onrender.com,http://localhost:5173")
    monkeypatch.setenv("EMBEDDING_PROVIDER", "gemini")
    monkeypatch.setenv("GEMINI_API_KEY", "test-gemini-key")
    monkeypatch.setenv("STORAGE_DIR", str(tmp_path / "storage"))
    get_settings.cache_clear()

    settings = get_settings()
    assert settings.cors_origins == [
        "https://ai-chat-with-pdf-frontend.onrender.com",
        "http://localhost:5173",
    ]

    from app.services.embedding_service import EmbeddingService, GeminiEmbeddings

    svc = EmbeddingService(
        model_name=settings.embedding_model,
        provider=settings.embedding_provider,
        gemini_api_key=settings.gemini_api_key,
        gemini_embedding_model=settings.gemini_embedding_model,
    )
    emb = svc.get_embeddings()
    assert isinstance(emb, GeminiEmbeddings)
    get_settings.cache_clear()

