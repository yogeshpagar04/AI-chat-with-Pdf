import os
from typing import Literal

from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator

from app.config import allowed_origins, max_upload_bytes
from app.services.rag import RagService

app = FastAPI(title="PDF Chat API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins(),
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)
app.state.rag = RagService()


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=4000)


class ChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=4000)
    history: list[ChatTurn] = Field(default_factory=list, max_length=12)

    @field_validator("question")
    @classmethod
    def question_must_not_be_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Question must not be blank.")
        return value


@app.get("/api/health")
def health(request: Request) -> dict[str, object]:
    return {
        "status": "ok",
        "documents": len(request.app.state.rag.documents),
        "configured": bool(os.getenv("GEMINI_API_KEY")),
    }


@app.get("/api/documents")
def list_documents(request: Request) -> dict[str, list[dict[str, int | str]]]:
    return {"documents": list(request.app.state.rag.documents.values())}


@app.post("/api/documents")
async def upload_documents(
    request: Request,
    files: list[UploadFile] = File(...),
) -> dict[str, list[dict[str, int | str]]]:
    if not files:
        raise HTTPException(status_code=400, detail="Choose at least one PDF to upload.")

    rag: RagService = request.app.state.rag
    uploaded = []
    max_bytes = max_upload_bytes()
    for file in files:
        filename = (file.filename or "").replace("\\", "/").split("/")[-1].strip()
        if not filename or not filename.lower().endswith(".pdf"):
            raise HTTPException(status_code=415, detail="Only PDF files are supported.")
        if len(filename) > 180 or "\x00" in filename:
            raise HTTPException(status_code=400, detail="The filename is not valid.")

        content = await file.read(max_bytes + 1)
        if len(content) > max_bytes:
            raise HTTPException(
                status_code=413,
                detail=f"{filename} exceeds the {max_bytes // (1024 * 1024)} MB upload limit.",
            )
        if not content.startswith(b"%PDF-"):
            raise HTTPException(status_code=415, detail=f"{filename} is not a valid PDF.")

        try:
            uploaded.append(rag.add_pdf(filename, content))
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        except Exception as exc:
            raise HTTPException(
                status_code=503,
                detail="PDF indexing failed. Check the embedding model and server logs.",
            ) from exc
        finally:
            await file.close()

    return {"documents": uploaded}


@app.post("/api/chat")
def chat(body: ChatRequest, request: Request) -> dict[str, object]:
    rag: RagService = request.app.state.rag
    if not rag.documents:
        raise HTTPException(status_code=409, detail="Upload a PDF before asking a question.")
    if not os.getenv("GEMINI_API_KEY"):
        raise HTTPException(
            status_code=503,
            detail="Gemini is not configured. Add GEMINI_API_KEY to the backend .env file.",
        )
    try:
        return rag.answer(body.question, body.history)
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail="The AI service could not answer right now. Please try again.",
        ) from exc
