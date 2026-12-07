import threading
from typing import Optional

from langchain_huggingface import HuggingFaceEmbeddings


class EmbeddingService:
    """Thread-safe lazy loader for HuggingFace sentence-transformer embeddings."""

    def __init__(self, model_name: str):
        self.model_name = model_name
        self._embeddings: Optional[HuggingFaceEmbeddings] = None
        self._lock = threading.Lock()
        self._load_error: Optional[str] = None

    @property
    def is_loaded(self) -> bool:
        return self._embeddings is not None

    @property
    def load_error(self) -> Optional[str]:
        return self._load_error

    def get_embeddings(self) -> HuggingFaceEmbeddings:
        if self._embeddings is not None:
            return self._embeddings

        with self._lock:
            if self._embeddings is not None:
                return self._embeddings
            try:
                self._embeddings = HuggingFaceEmbeddings(
                    model_name=self.model_name,
                    model_kwargs={"device": "cpu"},
                    encode_kwargs={"normalize_embeddings": True},
                )
                self._load_error = None
                return self._embeddings
            except Exception as exc:
                self._load_error = str(exc)
                raise RuntimeError(
                    f"Failed to load embedding model '{self.model_name}': {exc}"
                ) from exc
