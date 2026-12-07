import os

from dotenv import load_dotenv

load_dotenv()


def allowed_origins() -> list[str]:
    configured = os.getenv(
        "ALLOWED_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    )
    return [origin.strip() for origin in configured.split(",") if origin.strip()]


def max_upload_bytes() -> int:
    try:
        megabytes = int(os.getenv("MAX_UPLOAD_MB", "20"))
    except ValueError:
        megabytes = 20
    return max(1, min(megabytes, 100)) * 1024 * 1024
