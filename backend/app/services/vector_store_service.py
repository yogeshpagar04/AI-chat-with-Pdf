import shutil
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from langchain_community.vectorstores import FAISS
from langchain_core.documents import Document

from app.services.embedding_service import EmbeddingService
from app.utils.file_store import UserFileStore


class VectorStoreService:
    """Manages per-user FAISS vector stores for document chunk indexing and search."""

    def __init__(self, file_store: UserFileStore, embedding_service: EmbeddingService):
        self.file_store = file_store
        self.embedding_service = embedding_service

    def _index_exists(self, faiss_dir: Path) -> bool:
        return (faiss_dir / "index.faiss").exists() and (faiss_dir / "index.pkl").exists()

    def _load_index(self, user_id: str) -> Optional[FAISS]:
        faiss_dir = self.file_store.get_faiss_dir(user_id)
        if not self._index_exists(faiss_dir):
            return None
        embeddings = self.embedding_service.get_embeddings()
        return FAISS.load_local(
            str(faiss_dir),
            embeddings,
            allow_dangerous_deserialization=True,
        )

    def add_chunks(self, user_id: str, chunks: List[Document]) -> int:
        if not chunks:
            return 0
        lock = self.file_store.get_user_lock(user_id)
        with lock:
            faiss_dir = self.file_store.get_faiss_dir(user_id)
            faiss_dir.mkdir(parents=True, exist_ok=True)
            embeddings = self.embedding_service.get_embeddings()

            existing = self._load_index(user_id)
            if existing is None:
                vector_store = FAISS.from_documents(chunks, embeddings)
            else:
                existing.add_documents(chunks)
                vector_store = existing

            vector_store.save_local(str(faiss_dir))
            return len(chunks)

    def delete_document_chunks(self, user_id: str, document_id: str) -> int:
        lock = self.file_store.get_user_lock(user_id)
        with lock:
            faiss_dir = self.file_store.get_faiss_dir(user_id)
            vector_store = self._load_index(user_id)
            if vector_store is None:
                return 0

            docstore_dict: Dict[str, Document] = getattr(vector_store.docstore, "_dict", {})
            ids_to_delete = [
                docstore_id
                for docstore_id, doc in docstore_dict.items()
                if doc.metadata.get("document_id") == document_id
            ]

            if not ids_to_delete:
                return 0

            if len(ids_to_delete) >= len(docstore_dict):
                shutil.rmtree(faiss_dir, ignore_errors=True)
                return len(ids_to_delete)

            vector_store.delete(ids_to_delete)
            vector_store.save_local(str(faiss_dir))
            return len(ids_to_delete)

    def similarity_search(
        self,
        user_id: str,
        query: str,
        top_k: int = 5,
        document_ids: Optional[List[str]] = None,
    ) -> List[Tuple[Document, float]]:
        lock = self.file_store.get_user_lock(user_id)
        with lock:
            vector_store = self._load_index(user_id)
            if vector_store is None:
                return []

            total_vectors = int(getattr(vector_store.index, "ntotal", 0))
            if total_vectors == 0:
                return []

            allowed_ids = set(document_ids) if document_ids else None
            fetch_k = min(total_vectors, max(top_k * 8, 40) if allowed_ids else top_k)

            raw_results = vector_store.similarity_search_with_score(query, k=fetch_k)
            filtered: List[Tuple[Document, float]] = []
            for doc, distance in raw_results:
                doc_id = doc.metadata.get("document_id")
                if allowed_ids is not None and doc_id not in allowed_ids:
                    continue
                # For normalized embeddings under L2^2 distance: cos_sim = 1 - d^2 / 2
                similarity = max(0.0, min(1.0, 1.0 - (float(distance) / 2.0)))
                filtered.append((doc, round(similarity, 4)))
                if len(filtered) >= top_k:
                    break

            return filtered
