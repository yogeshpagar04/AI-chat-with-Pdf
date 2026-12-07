import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Optional

from fastapi import HTTPException, status

from app.core.config import Settings
from app.core.security import safe_resolve_user_path, validate_document_id
from app.models.schemas import (
    ChatAskRequest,
    ChatAskResponse,
    ChatMessage,
    DocumentMetadata,
    SourceCitation,
)
from app.services.llm_service import (
    GeminiConfigurationError,
    GeminiGenerationError,
    LLMService,
)
from app.services.pdf_service import PDFProcessingError, PDFService
from app.services.vector_store_service import VectorStoreService
from app.utils.file_store import UserFileStore


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class RAGService:
    """Coordinates PDF ingestion, FAISS vector retrieval, Gemini generation, and chat history."""

    def __init__(
        self,
        settings: Settings,
        file_store: UserFileStore,
        pdf_service: PDFService,
        vector_store_service: VectorStoreService,
        llm_service: LLMService,
    ):
        self.settings = settings
        self.file_store = file_store
        self.pdf_service = pdf_service
        self.vector_store_service = vector_store_service
        self.llm_service = llm_service

    def ingest_pdf(
        self,
        user_id: str,
        safe_filename: str,
        file_bytes: bytes,
    ) -> DocumentMetadata:
        document_id = f"doc_{uuid.uuid4().hex[:12]}"
        uploads_dir = self.file_store.get_uploads_dir(user_id)
        stored_pdf_path = safe_resolve_user_path(
            self.settings.storage_path,
            user_id,
            "uploads",
            f"{document_id}.pdf",
        )
        uploads_dir.mkdir(parents=True, exist_ok=True)
        stored_pdf_path.write_bytes(file_bytes)

        try:
            total_pages, chunks = self.pdf_service.extract_and_chunk(
                pdf_path=stored_pdf_path,
                document_id=document_id,
                document_name=safe_filename,
            )
            chunk_count = self.vector_store_service.add_chunks(user_id, chunks)
        except PDFProcessingError as exc:
            stored_pdf_path.unlink(missing_ok=True)
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=str(exc),
            ) from exc
        except Exception as exc:
            stored_pdf_path.unlink(missing_ok=True)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"Failed to index PDF document: {exc}",
            ) from exc

        sample_text = "\n\n".join(chunk.page_content for chunk in chunks[:4])
        suggested_questions = self.llm_service.generate_initial_questions(
            document_name=safe_filename,
            sample_text=sample_text,
        )

        doc_meta = DocumentMetadata(
            id=document_id,
            filename=safe_filename,
            file_size=len(file_bytes),
            total_pages=total_pages,
            chunk_count=chunk_count,
            status="processed",
            uploaded_at=_utc_now_iso(),
            suggested_questions=suggested_questions,
        )

        documents = self.file_store.load_documents(user_id)
        documents.insert(0, doc_meta.model_dump())
        self.file_store.save_documents(user_id, documents)
        return doc_meta

    def list_documents(self, user_id: str) -> List[DocumentMetadata]:
        raw_docs = self.file_store.load_documents(user_id)
        return [DocumentMetadata(**item) for item in raw_docs]

    def delete_document(self, user_id: str, document_id: str) -> bool:
        clean_doc_id = validate_document_id(document_id)
        documents = self.file_store.load_documents(user_id)
        remaining = [doc for doc in documents if doc.get("id") != clean_doc_id]
        if len(remaining) == len(documents):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Document not found.",
            )

        self.vector_store_service.delete_document_chunks(user_id, clean_doc_id)

        pdf_path = safe_resolve_user_path(
            self.settings.storage_path,
            user_id,
            "uploads",
            f"{clean_doc_id}.pdf",
        )
        pdf_path.unlink(missing_ok=True)

        self.file_store.save_documents(user_id, remaining)
        return True

    def get_chat_history(self, user_id: str) -> List[ChatMessage]:
        raw_messages = self.file_store.load_chat_history(user_id)
        return [ChatMessage(**msg) for msg in raw_messages]

    def clear_chat_history(self, user_id: str) -> None:
        self.file_store.save_chat_history(user_id, [])

    def ask_question(self, user_id: str, request: ChatAskRequest) -> ChatAskResponse:
        question = request.question.strip()
        if not question:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Question cannot be empty.",
            )

        documents = self.list_documents(user_id)
        if not documents:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Please upload at least one PDF document before asking questions.",
            )

        selected_doc_ids: Optional[List[str]] = None
        if request.document_ids:
            valid_ids = {doc.id for doc in documents}
            cleaned_ids = [validate_document_id(doc_id) for doc_id in request.document_ids]
            selected_doc_ids = [doc_id for doc_id in cleaned_ids if doc_id in valid_ids]
            if not selected_doc_ids:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="None of the selected documents were found.",
                )

        top_k = request.top_k or self.settings.top_k_results
        search_query = self._build_contextual_query(user_id, question)
        retrieved = self.vector_store_service.similarity_search(
            user_id=user_id,
            query=search_query,
            top_k=top_k,
            document_ids=selected_doc_ids,
        )

        # Fallback to raw question if contextualized query returned nothing
        if not retrieved and search_query != question:
            retrieved = self.vector_store_service.similarity_search(
                user_id=user_id,
                query=question,
                top_k=top_k,
                document_ids=selected_doc_ids,
            )

        history_dicts = self.file_store.load_chat_history(user_id)

        if not retrieved:
            answer_text = "This information is not available in the uploaded documents."
            sources: List[SourceCitation] = []
            suggested_questions: List[str] = []
        else:
            context_chunks: List[Dict[str, object]] = []
            sources = []
            seen_source_keys = set()

            for doc, score in retrieved:
                doc_id = str(doc.metadata.get("document_id", ""))
                doc_name = str(doc.metadata.get("document_name", "Unknown PDF"))
                page = int(doc.metadata.get("page", 1))
                content = (doc.page_content or "").strip()

                context_chunks.append(
                    {
                        "document_id": doc_id,
                        "document_name": doc_name,
                        "page": page,
                        "content": content,
                    }
                )

                source_key = (doc_id, page, content[:80])
                if source_key not in seen_source_keys:
                    seen_source_keys.add(source_key)
                    snippet = content if len(content) <= 280 else f"{content[:277]}..."
                    sources.append(
                        SourceCitation(
                            document_id=doc_id,
                            document_name=doc_name,
                            page=page,
                            snippet=snippet,
                            score=score,
                        )
                    )

            try:
                generated = self.llm_service.generate_rag_answer(
                    question=question,
                    context_chunks=context_chunks,
                    chat_history=history_dicts,
                )
                answer_text = generated.answer
                suggested_questions = generated.suggested_questions
            except GeminiConfigurationError as exc:
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail=str(exc),
                ) from exc
            except GeminiGenerationError as exc:
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail=str(exc),
                ) from exc

        now = _utc_now_iso()
        user_msg = ChatMessage(
            id=f"msg_{uuid.uuid4().hex[:12]}",
            role="user",
            content=question,
            sources=[],
            suggested_questions=[],
            timestamp=now,
        )
        assistant_msg = ChatMessage(
            id=f"msg_{uuid.uuid4().hex[:12]}",
            role="assistant",
            content=answer_text,
            sources=sources,
            suggested_questions=suggested_questions,
            timestamp=_utc_now_iso(),
        )

        history_dicts.append(user_msg.model_dump())
        history_dicts.append(assistant_msg.model_dump())
        self.file_store.save_chat_history(user_id, history_dicts)

        return ChatAskResponse(
            answer=answer_text,
            sources=sources,
            suggested_questions=suggested_questions,
            user_message=user_msg,
            assistant_message=assistant_msg,
        )

    def _build_contextual_query(self, user_id: str, question: str) -> str:
        """Append brief prior user turn context for short follow-up questions."""
        if len(question.split()) > 10:
            return question
        history = self.file_store.load_chat_history(user_id)
        last_user_msgs = [m.get("content", "") for m in history if m.get("role") == "user"]
        if not last_user_msgs:
            return question
        previous_q = last_user_msgs[-1].strip()
        if not previous_q:
            return question
        return f"{previous_q} {question}"
