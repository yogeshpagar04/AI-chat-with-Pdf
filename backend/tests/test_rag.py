from app.services.rag import RagService
from langchain_core.embeddings import Embeddings


def make_pdf(text: str) -> bytes:
    stream = f"BT /F1 12 Tf 72 220 Td ({text}) Tj ET".encode()
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] "
        b"/Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        b"<< /Length " + str(len(stream)).encode() + b" >>\nstream\n"
        + stream
        + b"\nendstream",
    ]
    document = b"%PDF-1.4\n"
    offsets = [0]
    for number, item in enumerate(objects, start=1):
        offsets.append(len(document))
        document += f"{number} 0 obj\n".encode() + item + b"\nendobj\n"

    xref_offset = len(document)
    document += f"xref\n0 {len(offsets)}\n".encode()
    document += b"0000000000 65535 f \n"
    document += b"".join(f"{offset:010} 00000 n \n".encode() for offset in offsets[1:])
    document += (
        f"trailer\n<< /Size {len(offsets)} /Root 1 0 R >>\n"
        f"startxref\n{xref_offset}\n%%EOF\n"
    ).encode()
    return document


def test_extract_pages_preserves_text_and_page_number():
    pages = RagService.extract_pages("guide.pdf", make_pdf("PDF retrieval sample"))

    assert pages == [{"page": 1, "text": "PDF retrieval sample"}]


def test_extract_pages_rejects_image_only_or_empty_pdfs():
    empty_page = make_pdf("")

    try:
        RagService.extract_pages("scan.pdf", empty_page)
    except ValueError as error:
        assert str(error) == "No readable text was found in this PDF."
    else:
        raise AssertionError("PDF without extractable text should be rejected")


def test_add_pdf_indexes_multiple_documents_with_unique_names(monkeypatch):
    class FakeEmbeddings(Embeddings):
        def embed_documents(self, texts):
            return [[1.0, float(len(text))] for text in texts]

        def embed_query(self, text):
            return [1.0, float(len(text))]

    service = RagService()
    embedding_instances = []

    def create_embeddings():
        embedding_instances.append(FakeEmbeddings())
        return embedding_instances[-1]

    monkeypatch.setattr(service, "_embeddings", create_embeddings)

    service.add_pdf("guide.pdf", make_pdf("First document content"))
    service.add_pdf("guide.pdf", make_pdf("Second document content"))

    assert list(service.documents) == ["guide.pdf", "guide (2).pdf"]
    assert service.vector_store.index.ntotal == 2
    assert len(embedding_instances) == 1
