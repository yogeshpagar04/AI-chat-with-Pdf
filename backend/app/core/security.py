import re
from pathlib import Path
from typing import Optional

from fastapi import Header, HTTPException, status

USER_ID_PATTERN = re.compile(r"^[a-zA-Z0-9_-]{4,64}$")
DOC_ID_PATTERN = re.compile(r"^[a-zA-Z0-9_-]{8,64}$")
SAFE_FILENAME_PATTERN = re.compile(r"[^a-zA-Z0-9._ -]+")
ALLOWED_PDF_MIME_TYPES = {
    "application/pdf",
    "application/x-pdf",
    "application/octet-stream",
    "",
}


def validate_user_id(user_id: Optional[str]) -> str:
    """Validate and normalize the X-User-Id header to isolate user data safely."""
    if user_id is None or not user_id.strip():
        return "default-workspace"
    cleaned = user_id.strip()
    if not USER_ID_PATTERN.match(cleaned):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid X-User-Id format. Use 4-64 alphanumeric, underscore, or hyphen characters.",
        )
    return cleaned


async def get_current_user_id(x_user_id: Optional[str] = Header(default=None, alias="X-User-Id")) -> str:
    """FastAPI dependency returning a validated user workspace identifier."""
    return validate_user_id(x_user_id)


def validate_document_id(document_id: str) -> str:
    """Ensure document_id cannot contain path traversal or invalid characters."""
    cleaned = (document_id or "").strip()
    if not DOC_ID_PATTERN.match(cleaned):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid document ID format.",
        )
    return cleaned


def sanitize_filename(filename: Optional[str]) -> str:
    """Strip directory components and dangerous characters from uploaded filenames."""
    base_name = Path(filename or "document.pdf").name
    base_name = base_name.replace("\x00", "").strip()
    cleaned = SAFE_FILENAME_PATTERN.sub("_", base_name).strip(" .")
    if not cleaned:
        cleaned = "document.pdf"
    if not cleaned.lower().endswith(".pdf"):
        cleaned = f"{cleaned}.pdf"
    return cleaned[:160]


def safe_resolve_user_path(base_dir: Path, user_id: str, *parts: str) -> Path:
    """Resolve a path strictly inside the user's storage directory, preventing path traversal."""
    validated_user = validate_user_id(user_id)
    base_resolved = base_dir.resolve()
    user_root = (base_resolved / validated_user).resolve()
    if not user_root.is_relative_to(base_resolved):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid user storage path.")

    target = user_root
    for part in parts:
        target = target / part
    target_resolved = target.resolve()
    if not target_resolved.is_relative_to(user_root):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Path traversal attempt blocked.")
    return target_resolved


def validate_pdf_bytes(
    content: bytes,
    filename: Optional[str],
    content_type: Optional[str],
    max_size_bytes: int,
) -> str:
    """Validate file extension, MIME type, size limit, and PDF magic header."""
    raw_name = (filename or "").strip()
    if not raw_name.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only PDF files (.pdf) are supported.",
        )

    normalized_ct = (content_type or "").split(";")[0].strip().lower()
    if normalized_ct not in ALLOWED_PDF_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid content type '{normalized_ct}'. Expected a PDF document.",
        )

    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The uploaded PDF file is empty.",
        )

    if len(content) > max_size_bytes:
        max_mb = max_size_bytes // (1024 * 1024)
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds the maximum allowed size of {max_mb} MB.",
        )

    # Allow leading whitespace/BOM before %PDF- header if present in first 1024 bytes
    header_window = content[:1024]
    if b"%PDF-" not in header_window:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid PDF file signature. Please upload a genuine PDF document.",
        )

    return sanitize_filename(raw_name)
