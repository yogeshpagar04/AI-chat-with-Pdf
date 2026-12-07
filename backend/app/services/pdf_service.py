from pathlib import Path
from typing import List, Tuple

from langchain_community.document_loaders import PyPDFLoader
from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter
from pypdf import PdfReader


class PDFProcessingError(ValueError):
    """Raised when a PDF cannot be parsed or contains no extractable text."""


class PDFService:
    """Extracts text from PDFs using PyPDFLoader and splits into semantic chunks."""

    def __init__(self, chunk_size: int = 1000, chunk_overlap: int = 200):
        self.chunk_size = chunk_size
        self.chunk_overlap = chunk_overlap
        self.text_splitter = RecursiveCharacterTextSplitter(
            chunk_size=chunk_size,
            chunk_overlap=chunk_overlap,
            length_function=len,
            separators=["\n\n", "\n", ". ", " ", ""],
        )

    def extract_and_chunk(
        self,
        pdf_path: Path,
        document_id: str,
        document_name: str,
    ) -> Tuple[int, List[Document]]:
        """Return (total_pages, chunk_documents) for the given PDF file."""
        try:
            reader = PdfReader(str(pdf_path))
            if reader.is_encrypted:
                try:
                    decrypt_result = reader.decrypt("")
                    if decrypt_result == 0:
                        raise PDFProcessingError(
                            "This PDF is password-protected. Please upload an unlocked PDF."
                        )
                except PDFProcessingError:
                    raise
                except Exception as exc:
                    raise PDFProcessingError(
                        "This PDF is encrypted and cannot be read."
                    ) from exc

            total_pages = len(reader.pages)
            if total_pages == 0:
                raise PDFProcessingError("The PDF contains zero pages.")
        except PDFProcessingError:
            raise
        except Exception as exc:
            raise PDFProcessingError(f"Could not read PDF structure: {exc}") from exc

        try:
            loader = PyPDFLoader(str(pdf_path))
            raw_pages = loader.load()
        except Exception as exc:
            raise PDFProcessingError(f"Failed to extract text from PDF: {exc}") from exc

        non_empty_pages: List[Document] = []
        for page_doc in raw_pages:
            text = (page_doc.page_content or "").strip()
            if not text:
                continue
            page_index = int(page_doc.metadata.get("page", 0)) + 1
            page_doc.metadata = {
                "document_id": document_id,
                "document_name": document_name,
                "page": page_index,
                "total_pages": total_pages,
            }
            non_empty_pages.append(page_doc)

        if not non_empty_pages:
            raise PDFProcessingError(
                "No selectable text was found in this PDF. Scanned image-only PDFs require OCR before indexing."
            )

        chunks = self.text_splitter.split_documents(non_empty_pages)
        clean_chunks: List[Document] = []
        for idx, chunk in enumerate(chunks):
            content = (chunk.page_content or "").strip()
            if not content:
                continue
            chunk.page_content = content
            chunk.metadata = {
                "document_id": document_id,
                "document_name": document_name,
                "page": int(chunk.metadata.get("page", 1)),
                "total_pages": total_pages,
                "chunk_index": idx,
            }
            clean_chunks.append(chunk)

        if not clean_chunks:
            raise PDFProcessingError("No text chunks could be created from this PDF.")

        return total_pages, clean_chunks
