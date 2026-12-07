from fastapi import APIRouter

from app.api.dependencies import get_embedding_service
from app.core.config import get_settings
from app.models.schemas import HealthResponse

router = APIRouter(tags=["Health"])


@router.get("/health", response_model=HealthResponse)
async def health_check() -> HealthResponse:
    settings = get_settings()
    embedding_service = get_embedding_service()
    return HealthResponse(
        status="ok",
        app_name=settings.app_name,
        gemini_configured=settings.is_gemini_configured,
        gemini_model=settings.gemini_model,
        embedding_model=embedding_service.model_name,
        embeddings_loaded=embedding_service.is_loaded,
    )
