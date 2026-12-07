import axios from "axios";

const rawBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim();
const API_BASE_URL = !rawBaseUrl
  ? "http://localhost:8000"
  : rawBaseUrl.startsWith("/")
    ? rawBaseUrl.replace(/\/+$/, "")
    : /^https?:\/\//i.test(rawBaseUrl)
      ? rawBaseUrl.replace(/\/+$/, "")
      : `https://${rawBaseUrl.replace(/\/+$/, "")}`;

const WORKSPACE_STORAGE_KEY = "ai_pdf_workspace_id";

export function getOrCreateWorkspaceId() {
  let id = localStorage.getItem(WORKSPACE_STORAGE_KEY);
  if (!id || !/^[a-zA-Z0-9_-]{4,64}$/.test(id)) {
    const randomPart =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID().replace(/-/g, "").slice(0, 12)
        : Math.random().toString(36).slice(2, 14);
    id = `user_${randomPart}`;
    localStorage.setItem(WORKSPACE_STORAGE_KEY, id);
  }
  return id;
}

export function setWorkspaceId(newId) {
  const cleaned = (newId || "").trim().replace(/[^a-zA-Z0-9_-]/g, "_");
  if (cleaned.length >= 4 && cleaned.length <= 64) {
    localStorage.setItem(WORKSPACE_STORAGE_KEY, cleaned);
    return cleaned;
  }
  return getOrCreateWorkspaceId();
}

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 120000,
});

apiClient.interceptors.request.use((config) => {
  config.headers = config.headers || {};
  config.headers["X-User-Id"] = getOrCreateWorkspaceId();
  return config;
});

export function extractApiError(error, fallback = "Something went wrong.") {
  if (error?.response?.data?.detail) {
    return typeof error.response.data.detail === "string"
      ? error.response.data.detail
      : JSON.stringify(error.response.data.detail);
  }
  if (error?.code === "ERR_NETWORK") {
    return "Cannot connect to backend server. Make sure FastAPI is running on http://localhost:8000.";
  }
  if (error?.message) {
    return error.message;
  }
  return fallback;
}

export async function checkHealth() {
  const { data } = await apiClient.get("/health");
  return data;
}

export async function fetchDocuments() {
  const { data } = await apiClient.get("/api/documents");
  return data;
}

export async function uploadPdfDocument(file, onUploadProgress) {
  const formData = new FormData();
  formData.append("file", file);

  const { data } = await apiClient.post("/api/documents/upload", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
    onUploadProgress: (progressEvent) => {
      if (onUploadProgress && progressEvent.total) {
        const percent = Math.round(
          (progressEvent.loaded * 100) / progressEvent.total
        );
        onUploadProgress(percent);
      }
    },
  });
  return data;
}

export async function deletePdfDocument(documentId) {
  const { data } = await apiClient.delete(`/api/documents/${documentId}`);
  return data;
}

export async function askChatQuestion({ question, documentIds = null, topK = 5 }) {
  const payload = {
    question,
    top_k: topK,
  };
  if (Array.isArray(documentIds) && documentIds.length > 0) {
    payload.document_ids = documentIds;
  }
  const { data } = await apiClient.post("/api/chat/ask", payload);
  return data;
}

export async function fetchChatHistory() {
  const { data } = await apiClient.get("/api/chat/history");
  return data;
}

export async function clearChatHistory() {
  const { data } = await apiClient.delete("/api/chat/history");
  return data;
}

export default apiClient;
