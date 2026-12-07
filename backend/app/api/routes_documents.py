from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status

from app.api.dependencies import get_rag_service
from app.core.config import get_settings
from app.core.security import get_current_user_id, validate_pdf_bytes
from app.models.schemas import (
    DeleteDocumentResponse,
    DocumentListResponse,
    DocumentUploadResponse,
)
from app.services.rag_service import RAGService

router = APIRouter(prefix="/api/documents", tags=["Documents"])


@router.post(
    "/upload",
    response_model=DocumentUploadResponse,
    status_code=status.HTTP_201_CREATED,
)
def upload_document(
    file: UploadFile = File(...),
    user_id: str = Depends(get_current_user_id),
    rag_service: RAGService = Depends(get_rag_service),
) -> DocumentUploadResponse:
    settings = get_settings()
    max_bytes = settings.max_file_size_bytes

    # Read up to max_bytes + 1 to prevent unbounded memory buffering on huge uploads
    chunks = []
    total_read = 0
    while True:
        chunk = file.file.read(1024 * 1024)
        if not chunk:
            break
        total_read += len(chunk)
        if total_read > max_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"File exceeds the maximum allowed size of {settings.max_file_size_mb} MB.",
            )
        chunks.append(chunk)

    file_bytes = b"".join(chunks)
    safe_name = validate_pdf_bytes(
        content=file_bytes,
        filename=file.filename,
        content_type=file.content_type,
        max_size_bytes=max_bytes,
    )

    document = rag_service.ingest_pdf(
        user_id=user_id,
        safe_filename=safe_name,
        file_bytes=file_bytes,
    )
    return DocumentUploadResponse(
        document=document,
        message=f"'{document.filename}' processed and indexed successfully ({document.total_pages} pages).",
    )


@router.get("", response_model=DocumentListResponse)
def list_documents(
    user_id: str = Depends(get_current_user_id),
    rag_service: RAGService = Depends(get_rag_service),
) -> DocumentListResponse:
    documents = rag_service.list_documents(user_id=user_id)
    return DocumentListResponse(documents=documents, total=len(documents))


@router.delete("/{document_id}", response_model=DeleteDocumentResponse)
def delete_document(
    document_id: str,
    user_id: str = Depends(get_current_user_id),
    rag_service: RAGService = Depends(get_rag_service),
) -> DeleteDocumentResponse:
    deleted = rag_service.delete_document(user_id=user_id, document_id=document_id)
    return DeleteDocumentResponse(
        deleted=deleted,
        document_id=document_id,
        message="Document and its vector embeddings were deleted.",
    )
