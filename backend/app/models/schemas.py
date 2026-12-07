from typing import List, Literal, Optional
from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    status: str
    app_name: str
    gemini_configured: bool
    gemini_model: str
    embedding_model: str
    embeddings_loaded: bool


class DocumentMetadata(BaseModel):
    id: str
    filename: str
    file_size: int
    total_pages: int
    chunk_count: int
    status: Literal["processed", "processing", "failed"] = "processed"
    uploaded_at: str
    suggested_questions: List[str] = Field(default_factory=list)


class DocumentUploadResponse(BaseModel):
    document: DocumentMetadata
    message: str


class DocumentListResponse(BaseModel):
    documents: List[DocumentMetadata]
    total: int


class DeleteDocumentResponse(BaseModel):
    deleted: bool
    document_id: str
    message: str


class SourceCitation(BaseModel):
    document_id: str
    document_name: str
    page: int
    snippet: str
    score: float


class ChatAskRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=4000)
    document_ids: Optional[List[str]] = Field(default=None)
    top_k: Optional[int] = Field(default=None, ge=1, le=20)


class ChatMessage(BaseModel):
    id: str
    role: Literal["user", "assistant"]
    content: str
    sources: List[SourceCitation] = Field(default_factory=list)
    suggested_questions: List[str] = Field(default_factory=list)
    timestamp: str


class ChatAskResponse(BaseModel):
    answer: str
    sources: List[SourceCitation]
    suggested_questions: List[str]
    user_message: ChatMessage
    assistant_message: ChatMessage


class ChatHistoryResponse(BaseModel):
    messages: List[ChatMessage]
    total: int


class ClearHistoryResponse(BaseModel):
    cleared: bool
    message: str
