from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


BACKEND_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    """Application settings loaded from environment variables and .env file."""

    model_config = SettingsConfigDict(
        env_file=str(BACKEND_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = Field(default="AI Chat With PDF")
    app_env: str = Field(default="development")
    debug: bool = Field(default=True)
    host: str = Field(default="0.0.0.0")
    port: int = Field(default=8000)

    gemini_api_key: str = Field(default="")
    gemini_model: str = Field(default="gemini-3.5-flash-lite")

    embedding_provider: str = Field(default="huggingface")
    embedding_model: str = Field(default="sentence-transformers/all-MiniLM-L6-v2")
    gemini_embedding_model: str = Field(default="gemini-embedding-001")
    chunk_size: int = Field(default=1000, ge=200, le=4000)
    chunk_overlap: int = Field(default=200, ge=0, le=1000)
    top_k_results: int = Field(default=5, ge=1, le=20)

    max_file_size_mb: int = Field(default=25, ge=1, le=100)
    allowed_origins: str = Field(default="http://localhost:5173,http://127.0.0.1:5173")
    storage_dir: str = Field(default="./storage")

    @property
    def max_file_size_bytes(self) -> int:
        return self.max_file_size_mb * 1024 * 1024

    @property
    def cors_origins(self) -> List[str]:
        origins = []
        for raw in self.allowed_origins.split(","):
            origin = raw.strip().rstrip("/")
            if not origin:
                continue
            if origin != "*" and not origin.startswith(("http://", "https://")):
                origin = f"https://{origin}"
            origins.append(origin)
        return origins or ["http://localhost:5173", "http://127.0.0.1:5173"]

    @property
    def storage_path(self) -> Path:
        raw_path = Path(self.storage_dir)
        resolved = raw_path if raw_path.is_absolute() else (BACKEND_ROOT / raw_path)
        resolved = resolved.resolve()
        resolved.mkdir(parents=True, exist_ok=True)
        return resolved

    @property
    def is_gemini_configured(self) -> bool:
        key = (self.gemini_api_key or "").strip()
        return bool(key and key != "your_gemini_api_key_here")


@lru_cache()
def get_settings() -> Settings:
    return Settings()
