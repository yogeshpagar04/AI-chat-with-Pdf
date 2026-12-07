from functools import lru_cache

from app.core.config import get_settings
from app.services.embedding_service import EmbeddingService
from app.services.llm_service import LLMService
from app.services.pdf_service import PDFService
from app.services.rag_service import RAGService
from app.services.vector_store_service import VectorStoreService
from app.utils.file_store import UserFileStore


@lru_cache()
def get_embedding_service() -> EmbeddingService:
    settings = get_settings()
    return EmbeddingService(
        model_name=settings.embedding_model,
        provider=settings.embedding_provider,
        gemini_api_key=settings.gemini_api_key,
        gemini_embedding_model=settings.gemini_embedding_model,
    )


@lru_cache()
def get_file_store() -> UserFileStore:
    settings = get_settings()
    return UserFileStore(base_storage_dir=settings.storage_path)


@lru_cache()
def get_rag_service() -> RAGService:
    settings = get_settings()
    file_store = get_file_store()
    embedding_service = get_embedding_service()
    pdf_service = PDFService(
        chunk_size=settings.chunk_size,
        chunk_overlap=settings.chunk_overlap,
    )
    vector_store_service = VectorStoreService(
        file_store=file_store,
        embedding_service=embedding_service,
    )
    llm_service = LLMService(settings=settings)
    return RAGService(
        settings=settings,
        file_store=file_store,
        pdf_service=pdf_service,
        vector_store_service=vector_store_service,
        llm_service=llm_service,
    )
