from fastapi import APIRouter, Depends

from app.api.dependencies import get_rag_service
from app.core.security import get_current_user_id
from app.models.schemas import (
    ChatAskRequest,
    ChatAskResponse,
    ChatHistoryResponse,
    ClearHistoryResponse,
)
from app.services.rag_service import RAGService

router = APIRouter(prefix="/api/chat", tags=["Chat"])


@router.post("/ask", response_model=ChatAskResponse)
def ask_question(
    payload: ChatAskRequest,
    user_id: str = Depends(get_current_user_id),
    rag_service: RAGService = Depends(get_rag_service),
) -> ChatAskResponse:
    return rag_service.ask_question(user_id=user_id, request=payload)


@router.get("/history", response_model=ChatHistoryResponse)
def get_chat_history(
    user_id: str = Depends(get_current_user_id),
    rag_service: RAGService = Depends(get_rag_service),
) -> ChatHistoryResponse:
    messages = rag_service.get_chat_history(user_id=user_id)
    return ChatHistoryResponse(messages=messages, total=len(messages))


@router.delete("/history", response_model=ClearHistoryResponse)
def clear_chat_history(
    user_id: str = Depends(get_current_user_id),
    rag_service: RAGService = Depends(get_rag_service),
) -> ClearHistoryResponse:
    rag_service.clear_chat_history(user_id=user_id)
    return ClearHistoryResponse(
        cleared=True,
        message="Conversation history cleared.",
    )
