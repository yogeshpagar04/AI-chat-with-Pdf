import json
import threading
import uuid
from pathlib import Path
from typing import Any, Dict, List

from app.core.security import safe_resolve_user_path


class UserFileStore:
    """Thread-safe per-user JSON persistence for document metadata and chat history."""

    def __init__(self, base_storage_dir: Path):
        self.base_storage_dir = base_storage_dir
        self._locks: Dict[str, threading.RLock] = {}
        self._global_lock = threading.Lock()

    def get_user_lock(self, user_id: str) -> threading.RLock:
        with self._global_lock:
            if user_id not in self._locks:
                self._locks[user_id] = threading.RLock()
            return self._locks[user_id]

    def get_user_dir(self, user_id: str) -> Path:
        user_dir = safe_resolve_user_path(self.base_storage_dir, user_id)
        user_dir.mkdir(parents=True, exist_ok=True)
        return user_dir

    def get_uploads_dir(self, user_id: str) -> Path:
        uploads_dir = safe_resolve_user_path(self.base_storage_dir, user_id, "uploads")
        uploads_dir.mkdir(parents=True, exist_ok=True)
        return uploads_dir

    def get_faiss_dir(self, user_id: str) -> Path:
        faiss_dir = safe_resolve_user_path(self.base_storage_dir, user_id, "faiss_index")
        return faiss_dir

    def _read_json_list(self, file_path: Path) -> List[Dict[str, Any]]:
        if not file_path.exists():
            return []
        try:
            content = file_path.read_text(encoding="utf-8")
            data = json.loads(content)
            return data if isinstance(data, list) else []
        except (json.JSONDecodeError, OSError):
            return []

    def _write_json_list(self, file_path: Path, items: List[Dict[str, Any]]) -> None:
        file_path.parent.mkdir(parents=True, exist_ok=True)
        temp_path = file_path.with_name(f".{file_path.name}.{uuid.uuid4().hex}.tmp")
        temp_path.write_text(json.dumps(items, indent=2, ensure_ascii=False), encoding="utf-8")
        temp_path.replace(file_path)

    def load_documents(self, user_id: str) -> List[Dict[str, Any]]:
        lock = self.get_user_lock(user_id)
        with lock:
            docs_file = safe_resolve_user_path(self.base_storage_dir, user_id, "documents.json")
            return self._read_json_list(docs_file)

    def save_documents(self, user_id: str, documents: List[Dict[str, Any]]) -> None:
        lock = self.get_user_lock(user_id)
        with lock:
            docs_file = safe_resolve_user_path(self.base_storage_dir, user_id, "documents.json")
            self._write_json_list(docs_file, documents)

    def load_chat_history(self, user_id: str) -> List[Dict[str, Any]]:
        lock = self.get_user_lock(user_id)
        with lock:
            history_file = safe_resolve_user_path(self.base_storage_dir, user_id, "chat_history.json")
            return self._read_json_list(history_file)

    def save_chat_history(self, user_id: str, messages: List[Dict[str, Any]]) -> None:
        lock = self.get_user_lock(user_id)
        with lock:
            history_file = safe_resolve_user_path(self.base_storage_dir, user_id, "chat_history.json")
            self._write_json_list(history_file, messages)
