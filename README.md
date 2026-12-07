# Papertrail — AI chat with PDFs

Papertrail is a full-stack retrieval-augmented generation (RAG) app. Upload one or more PDFs, ask questions in a conversational workspace, and get answers grounded in retrieved passages with source-page citations.

## Stack

- **Frontend:** React 19 and Vite
- **API:** Python 3.10+, FastAPI, and Uvicorn
- **PDF/RAG:** pypdf, LangChain text splitting, Hugging Face sentence-transformer embeddings, and an in-memory FAISS index
- **Answers:** Google Gemini API, called only by the backend

## Requirements

- Python 3.10 or newer
- Node.js 20.19 or newer and npm
- A Google Gemini API key

## Run locally

1. Copy `.env.example` to `backend/.env` and set `GEMINI_API_KEY`. The key stays on the server and must never be added to frontend variables.
2. In a terminal, install and start the API:

   **Windows PowerShell**

   ```powershell
   cd backend
   py -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   uvicorn app.main:app --reload
   ```

   **macOS/Linux**

   ```bash
   cd backend
   python -m venv .venv
   source .venv/bin/activate
   pip install -r requirements.txt
   uvicorn app.main:app --reload
   ```

   The first PDF upload downloads the configured embedding model from Hugging Face. FAISS and embeddings run locally.
3. In a second terminal, start the frontend:

   ```bash
   cd frontend
   npm install
   npm run dev
   ```

4. Open the Vite URL (normally `http://localhost:5173`), add PDFs, then ask a question. The API is available at `http://localhost:8000`; interactive API documentation is at `http://localhost:8000/docs`.

Set `VITE_API_URL` at frontend build time to point to a deployed API. Set `ALLOWED_ORIGINS` on the API to a comma-separated list of trusted frontend origins. `MAX_UPLOAD_MB` limits each uploaded file (default 20, maximum 100). Use HTTPS and a persistent secret manager for deployment.

## Features

- Multi-file PDF upload with type, size, and readable-text validation
- Page-aware text extraction, chunking, Hugging Face embeddings, and semantic FAISS retrieval
- Gemini responses constrained to retrieved PDF context, with deduplicated source page references
- Responsive document workspace, loading and error states, drag-and-drop, and suggested questions
- Browser-local chat history; PDF indexes and uploaded document metadata live in server memory and reset when the API restarts
- CORS allowlist and server-only Gemini API key configuration

Scanned/image-only PDFs need OCR before their text can be searched; OCR is not included. Do not expose the API publicly without adding authentication and deployment-specific rate limiting.

## Tests

```bash
cd backend
pip install -r requirements-dev.txt
python -m pytest
```

Create and activate a virtual environment before installing dependencies. API tests do not require a Gemini key or an embedding-model download.
