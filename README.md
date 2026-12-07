# AI Chat With PDF

A full-stack, production-grade **Retrieval-Augmented Generation (RAG)** web application that lets users upload PDF documents and ask natural-language questions grounded strictly in their uploaded content, complete with page-level source citations.

---

## Architecture Overview

```text
+-----------------------+        HTTP / REST (Axios)        +-----------------------------+
|   React + Vite UI     |  <----------------------------->  |      FastAPI Backend        |
|  Tailwind + Lucide    |      X-User-Id Workspace Header   |  Pydantic + CORS + Security |
+-----------------------+                                   +--------------+--------------+
                                                                           |
           +---------------------------------------------------------------+
           |                                                               |
           v                                                               v
+------------------------------+                            +------------------------------+
|     Document Ingestion       |                            |       RAG Query Flow         |
| 1. Validate PDF & Size       |                            | 1. Embed User Question       |
| 2. PyPDFLoader Extraction    |                            | 2. FAISS Top-K Semantic      |
| 3. RecursiveCharacterSplitter|                            |    Similarity Search         |
| 4. HuggingFace Embeddings    |                            | 3. Build Grounded Prompt     |
|    (all-MiniLM-L6-v2)        |                            |    + Conversation History    |
| 5. Persist Per-User FAISS    |                            | 4. Google Gemini API Answer  |
+------------------------------+                            | 5. Return Answer + Citations |
                                                            +------------------------------+
```

---

## Core Features

### Modern SaaS Dashboard
- Clean, responsive layout for desktop, tablet, and mobile devices
- Collapsible sidebar navigation (`AI Chat` and `Upload & Documents`)
- Indigo/violet visual theme with persistent **Light & Dark mode**
- Isolated per-user workspace sessions via `X-User-Id`

### PDF Upload & Processing
- Drag-and-drop and file-browser upload supporting multiple PDFs
- Client-side & server-side PDF validation (`.pdf` extension, MIME type, `%PDF-` signature, max size check)
- Displays file name, file size, total pages, chunk count, and real-time upload/indexing progress
- Handles encrypted and image-only/empty PDFs with clear error messages

### AI Chat Interface
- ChatGPT-style conversation view with user & AI message bubbles
- Markdown rendering (headings, lists, tables, code blocks, emphasis) via `react-markdown` + `remark-gfm`
- Expandable **Source Citation Cards** showing document name, page number, relevance score, and text excerpt
- Suggested starter questions & dynamic follow-up questions
- Document scope filtering (chat with all uploaded PDFs or select specific PDFs)
- Conversation history persistence and one-click **Clear Chat**

### Security & Isolation
- `GEMINI_API_KEY` stored exclusively in backend environment variables (never exposed to the frontend)
- Strict path-traversal protection (`safe_resolve_user_path`) and filename sanitization
- Per-user storage isolation (`storage/{user_id}/uploads`, `faiss_index`, `documents.json`, `chat_history.json`)
- Configurable CORS origins

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 18, Vite, JavaScript, Tailwind CSS, Lucide React, Axios, `react-markdown`, `remark-gfm` |
| **Backend** | Python, FastAPI, Uvicorn, Pydantic v2, `pydantic-settings` |
| **RAG & AI** | LangChain (`PyPDFLoader`, `RecursiveCharacterTextSplitter`), HuggingFace `sentence-transformers/all-MiniLM-L6-v2`, FAISS (`faiss-cpu`), Google Gemini API (`google-genai`) |

---

## Project Structure

```text
ai-chat-with-pdf/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── dependencies.py
│   │   │   ├── routes_chat.py
│   │   │   ├── routes_documents.py
│   │   │   └── routes_health.py
│   │   ├── core/
│   │   │   ├── config.py
│   │   │   └── security.py
│   │   ├── models/
│   │   │   └── schemas.py
│   │   ├── services/
│   │   │   ├── embedding_service.py
│   │   │   ├── llm_service.py
│   │   │   ├── pdf_service.py
│   │   │   ├── rag_service.py
│   │   │   └── vector_store_service.py
│   │   ├── utils/
│   │   │   └── file_store.py
│   │   └── main.py
│   ├── tests/
│   │   └── test_api_and_rag.py
│   ├── .env.example
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── ChatWindow.jsx
│   │   │   ├── DocumentList.jsx
│   │   │   ├── MessageBubble.jsx
│   │   │   ├── PdfUploadZone.jsx
│   │   │   ├── Sidebar.jsx
│   │   │   ├── SourceCitations.jsx
│   │   │   └── Toast.jsx
│   │   ├── hooks/
│   │   │   ├── useTheme.js
│   │   │   └── useWorkspace.js
│   │   ├── pages/
│   │   │   └── DashboardPage.jsx
│   │   ├── services/
│   │   │   ├── api.js
│   │   │   └── formatters.js
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   └── vite.config.js
├── .gitignore
└── README.md
```

---

## Windows Local Setup Instructions

### Prerequisites
- **Python 3.11+** (tested on Python 3.14)
- **Node.js 18+** and **npm**
- A **Google Gemini API Key** from [Google AI Studio](https://aistudio.google.com/)

### 1. Backend Setup (PowerShell)

```powershell
cd ai-chat-with-pdf\backend

# Create and activate virtual environment
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# Install Python dependencies
pip install -r requirements.txt

# Configure environment variables
Copy-Item .env.example .env
```

Open `backend\.env` and set your Gemini API key:

```env
GEMINI_API_KEY=your_actual_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
```

Start the FastAPI backend server:

```powershell
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Backend API docs will be available at:
- Swagger UI: `http://localhost:8000/docs`
- Health check: `http://localhost:8000/health`

### 2. Frontend Setup (New PowerShell Terminal)

```powershell
cd ai-chat-with-pdf\frontend

# Install dependencies
npm install

# Optional: copy env example if customizing backend URL
Copy-Item .env.example .env

# Start Vite development server
npm run dev
```

Open the application in your browser at `http://localhost:5173`.

---

## REST API Reference

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Returns backend health, Gemini config status, and embedding model info |
| `POST` | `/api/documents/upload` | Validates, extracts text, chunks, embeds, and indexes a PDF into FAISS |
| `GET` | `/api/documents` | Lists all uploaded PDFs for the current user workspace |
| `DELETE` | `/api/documents/{document_id}` | Deletes a PDF, its metadata, and its vectors from FAISS |
| `POST` | `/api/chat/ask` | Runs semantic search + Gemini RAG generation and persists Q&A history |
| `GET` | `/api/chat/history` | Fetches persisted conversation history for the current workspace |
| `DELETE` | `/api/chat/history` | Clears conversation history for the current workspace |

All `/api/*` endpoints accept an optional `X-User-Id` header (`^[a-zA-Z0-9_-]{4,64}$`) to isolate user workspaces.

---

## Running Tests

### Backend Tests
```powershell
cd ai-chat-with-pdf\backend
.\.venv\Scripts\pytest -v
```

### Frontend Production Build Check
```powershell
cd ai-chat-with-pdf\frontend
npm run build
```

---

## Screenshots

> Add screenshots of your running application here after starting the app locally:
>
> - **AI Chat Workspace (Light & Dark Mode)**: `docs/screenshots/chat-workspace.png`
> - **PDF Upload & Document Dashboard**: `docs/screenshots/documents-dashboard.png`
> - **Source Citations & Follow-up Suggestions**: `docs/screenshots/source-citations.png`

---

## Deployment Instructions

### AWS Free Tier Deployment (EC2 `t2.micro` / `t3.micro` Ubuntu 24.04)
This repository includes a full AWS Free Tier setup in [`deploy/aws/`](./deploy/aws/):
1. Launch an **AWS EC2 Free Tier** instance (`t2.micro` or `t3.micro`, **Ubuntu 24.04 LTS**, 20–30 GB gp3 EBS).
2. In the EC2 Security Group, allow inbound **SSH (22)** from your IP and **HTTP (80)** from `0.0.0.0/0`.
3. SSH into the EC2 instance and run the automated setup script (configures 2 GB swap, Python, Node.js, `systemd`, and Nginx reverse proxy):
   ```bash
   curl -fsSL https://raw.githubusercontent.com/yogeshpagar04/AI-chat-with-Pdf/main/deploy/aws/ec2-setup.sh -o ec2-setup.sh
   bash ec2-setup.sh
   ```
   *(Enter your `GEMINI_API_KEY` when prompted, then open `http://<YOUR_EC2_PUBLIC_IP>` in your browser.)*

#### Optional: Docker Compose Deployment
```bash
GEMINI_API_KEY=your_gemini_api_key docker compose up -d --build
```

### One-Click Render Free Tier Deployment (Blueprint)
This repository includes a [`render.yaml`](./render.yaml) Blueprint configured to run **both** the FastAPI backend and React static frontend on Render's **Free Tier** (`512 MB` RAM):
- Because local PyTorch + `sentence-transformers` requires >550 MB RAM, `render.yaml` uses [`backend/requirements-render.txt`](./backend/requirements-render.txt) with `EMBEDDING_PROVIDER=gemini` (`gemini-embedding-001`), keeping backend memory well under Render's 512 MB limit while using your same `GEMINI_API_KEY`.
- Deploy directly on Render:
  1. Open [Render Blueprint Deploy](https://dashboard.render.com/blueprint/new?repo=https://github.com/yogeshpagar04/AI-chat-with-Pdf).
  2. Enter a Blueprint name and paste your `GEMINI_API_KEY` when prompted.
  3. Click **Apply** — Render automatically builds and links `ai-chat-with-pdf-backend` and `ai-chat-with-pdf-frontend`.

> **Note on Render Free Tier**: Free web services spin down after 15 minutes of inactivity (first request after sleep takes ~30–50s to wake up), and local disk storage is ephemeral across redeploys unless upgraded to a paid instance with a persistent disk.

### Manual Backend Deployment (Render / Railway / Fly.io / VM)
1. Provision a Python web service pointing to `ai-chat-with-pdf/backend`.
2. Set build command: `pip install -r requirements.txt`
3. Set start command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
4. Configure environment variables:
   - `GEMINI_API_KEY=<your-key>`
   - `GEMINI_MODEL=gemini-3.5-flash-lite`
   - `ALLOWED_ORIGINS=https://your-frontend-domain.com`
   - `APP_ENV=production`
   - `DEBUG=false`
5. Attach a persistent disk mounted at `/app/storage` (and set `STORAGE_DIR=/app/storage`) so uploaded PDFs and FAISS indices survive restarts.

### Frontend Deployment (Vercel / Netlify / Cloudflare Pages)
1. Point the project root to `ai-chat-with-pdf/frontend`.
2. Build command: `npm run build`
3. Output directory: `dist`
4. Set environment variable:
   - `VITE_API_BASE_URL=https://your-backend-domain.com`
