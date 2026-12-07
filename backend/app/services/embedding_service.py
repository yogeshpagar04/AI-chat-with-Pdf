import math
import threading
from typing import List, Optional

from google import genai
from langchain_core.embeddings import Embeddings


def _l2_normalize(vector: List[float]) -> List[float]:
    norm = math.sqrt(sum(v * v for v in vector))
    if norm == 0.0:
        return vector
    return [v / norm for v in vector]


class GeminiEmbeddings(Embeddings):
    """Lightweight LangChain Embeddings wrapper using Google Gemini Embeddings API (low RAM for cloud free tiers)."""

    def __init__(self, api_key: str, model_name: str = "gemini-embedding-001"):
        self.api_key = (api_key or "").strip()
        self.model_name = model_name
        self._client: Optional[genai.Client] = None

    def _get_client(self) -> genai.Client:
        if not self.api_key or self.api_key == "your_gemini_api_key_here":
            raise RuntimeError(
                "GEMINI_API_KEY is required when EMBEDDING_PROVIDER=gemini."
            )
        if self._client is None:
            self._client = genai.Client(api_key=self.api_key)
        return self._client

    def embed_documents(self, texts: List[str]) -> List[List[float]]:
        if not texts:
            return []
        client = self._get_client()
        vectors: List[List[float]] = []
        batch_size = 50
        for start in range(0, len(texts), batch_size):
            batch = texts[start : start + batch_size]
            response = client.models.embed_content(
                model=self.model_name,
                contents=batch,
            )
            for item in response.embeddings:
                vectors.append(_l2_normalize(list(item.values)))
        return vectors

    def embed_query(self, text: str) -> List[float]:
        client = self._get_client()
        response = client.models.embed_content(
            model=self.model_name,
            contents=[text],
        )
        return _l2_normalize(list(response.embeddings[0].values))


class EmbeddingService:
    """Thread-safe lazy loader supporting local HuggingFace embeddings or lightweight Gemini embeddings."""

    def __init__(
        self,
        model_name: str,
        provider: str = "huggingface",
        gemini_api_key: str = "",
        gemini_embedding_model: str = "gemini-embedding-001",
    ):
        self.provider = (provider or "huggingface").strip().lower()
        self.model_name = (
            gemini_embedding_model if self.provider == "gemini" else model_name
        )
        self.gemini_api_key = gemini_api_key
        self._embeddings: Optional[Embeddings] = None
        self._lock = threading.Lock()
        self._load_error: Optional[str] = None

    @property
    def is_loaded(self) -> bool:
        return self._embeddings is not None

    @property
    def load_error(self) -> Optional[str]:
        return self._load_error

    def get_embeddings(self) -> Embeddings:
        if self._embeddings is not None:
            return self._embeddings

        with self._lock:
            if self._embeddings is not None:
                return self._embeddings
            try:
                if self.provider == "gemini":
                    self._embeddings = GeminiEmbeddings(
                        api_key=self.gemini_api_key,
                        model_name=self.model_name,
                    )
                else:
                    from langchain_huggingface import HuggingFaceEmbeddings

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
                    f"Failed to load embedding model '{self.model_name}' (provider={self.provider}): {exc}"
                ) from exc
