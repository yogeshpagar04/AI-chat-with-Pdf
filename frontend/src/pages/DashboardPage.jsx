import { useCallback, useEffect, useState } from "react";
import { Menu, Sparkles } from "lucide-react";
import ChatWindow from "../components/ChatWindow";
import DocumentList from "../components/DocumentList";
import Sidebar from "../components/Sidebar";
import Toast from "../components/Toast";
import { useTheme } from "../hooks/useTheme";
import { useWorkspace } from "../hooks/useWorkspace";
import {
  askChatQuestion,
  checkHealth,
  clearChatHistory,
  deletePdfDocument,
  extractApiError,
  fetchChatHistory,
  fetchDocuments,
  uploadPdfDocument,
} from "../services/api";

export default function DashboardPage() {
  const { theme, toggleTheme } = useTheme();
  const { workspaceId, createNewWorkspace } = useWorkspace();

  const [activeTab, setActiveTab] = useState("chat");
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [health, setHealth] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [deletingId, setDeletingId] = useState(null);
  const [selectedDocIds, setSelectedDocIds] = useState([]);

  const [messages, setMessages] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [asking, setAsking] = useState(false);

  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = "info") => {
    setToast({ message, type, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const loadWorkspaceData = useCallback(async () => {
    setLoadingDocs(true);
    setLoadingHistory(true);
    try {
      const [healthRes, docsRes, historyRes] = await Promise.allSettled([
        checkHealth(),
        fetchDocuments(),
        fetchChatHistory(),
      ]);

      if (healthRes.status === "fulfilled") {
        setHealth(healthRes.value);
      } else {
        setHealth({ status: "offline" });
      }

      if (docsRes.status === "fulfilled") {
        setDocuments(docsRes.value.documents || []);
      } else {
        showToast(extractApiError(docsRes.reason, "Failed to load documents."), "error");
      }

      if (historyRes.status === "fulfilled") {
        setMessages(historyRes.value.messages || []);
      } else {
        showToast(extractApiError(historyRes.reason, "Failed to load chat history."), "error");
      }
    } finally {
      setLoadingDocs(false);
      setLoadingHistory(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadWorkspaceData();
  }, [loadWorkspaceData, workspaceId]);

  const handleUploadFiles = async (queueItems, updateItem) => {
    let successCount = 0;

    for (const item of queueItems) {
      try {
        updateItem(item.id, { status: "uploading", progress: 10 });
        const result = await uploadPdfDocument(item.file, (percent) => {
          if (percent >= 100) {
            updateItem(item.id, { status: "processing", progress: 100 });
          } else {
            updateItem(item.id, { status: "uploading", progress: percent });
          }
        });

        const uploadedDoc = result.document;
        updateItem(item.id, {
          status: "completed",
          progress: 100,
          totalPages: uploadedDoc.total_pages,
        });
        setDocuments((prev) => [uploadedDoc, ...prev]);
        successCount += 1;
      } catch (error) {
        const msg = extractApiError(error, "Upload failed.");
        updateItem(item.id, { status: "error", error: msg });
        showToast(`${item.name}: ${msg}`, "error");
      }
    }

    if (successCount > 0) {
      showToast(
        successCount === 1
          ? "PDF processed and indexed successfully."
          : `${successCount} PDFs processed and indexed successfully.`,
        "success"
      );
      checkHealth()
        .then(setHealth)
        .catch(() => {});
    }
  };

  const handleDeleteDocument = async (doc) => {
    setDeletingId(doc.id);
    try {
      await deletePdfDocument(doc.id);
      setDocuments((prev) => prev.filter((d) => d.id !== doc.id));
      setSelectedDocIds((prev) => prev.filter((id) => id !== doc.id));
      showToast(`Deleted '${doc.filename}'.`, "info");
    } catch (error) {
      showToast(extractApiError(error, "Failed to delete document."), "error");
    } finally {
      setDeletingId(null);
    }
  };

  const handleToggleDocSelection = (docId) => {
    setSelectedDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const handleSendQuestion = async (questionText) => {
    const trimmed = questionText.trim();
    if (!trimmed || asking) return;

    const tempUserMessage = {
      id: `temp_${Date.now()}`,
      role: "user",
      content: trimmed,
      sources: [],
      suggested_questions: [],
      timestamp: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, tempUserMessage]);
    setAsking(true);

    try {
      const response = await askChatQuestion({
        question: trimmed,
        documentIds: selectedDocIds.length > 0 ? selectedDocIds : null,
      });

      setMessages((prev) => [
        ...prev.filter((m) => m.id !== tempUserMessage.id),
        response.user_message,
        response.assistant_message,
      ]);
    } catch (error) {
      setMessages((prev) => prev.filter((m) => m.id !== tempUserMessage.id));
      showToast(extractApiError(error, "Failed to generate answer."), "error");
    } finally {
      setAsking(false);
    }
  };

  const handleClearHistory = async () => {
    try {
      await clearChatHistory();
      setMessages([]);
      showToast("Conversation cleared.", "info");
    } catch (error) {
      showToast(extractApiError(error, "Failed to clear conversation."), "error");
    }
  };

  const handleNewWorkspace = () => {
    createNewWorkspace();
    setSelectedDocIds([]);
    setDocuments([]);
    setMessages([]);
    showToast("Started a fresh isolated user session.", "info");
  };

  const handleAskDocument = (docId) => {
    setSelectedDocIds([docId]);
    setActiveTab("chat");
  };

  const handleAskSuggestedQuestion = (docId, question) => {
    setSelectedDocIds([docId]);
    setActiveTab("chat");
    handleSendQuestion(question);
  };

  return (
    <div className="h-screen w-full flex overflow-hidden bg-slate-50 dark:bg-slate-950">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        documents={documents}
        selectedDocIds={selectedDocIds}
        onToggleDocSelection={handleToggleDocSelection}
        onClearDocSelection={() => setSelectedDocIds([])}
        onDeleteDocument={handleDeleteDocument}
        deletingId={deletingId}
        theme={theme}
        onToggleTheme={toggleTheme}
        health={health}
        workspaceId={workspaceId}
        onNewWorkspace={handleNewWorkspace}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      <main className="flex-1 flex flex-col min-w-0 h-full">
        {/* Mobile Header */}
        <header className="lg:hidden flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2">
              <div className="h-7 w-7 rounded-lg bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center">
                <Sparkles className="h-4 w-4" />
              </div>
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                AI Chat With PDF
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg text-xs font-medium">
            <button
              type="button"
              onClick={() => setActiveTab("chat")}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                activeTab === "chat"
                  ? "bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              Chat
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("documents")}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                activeTab === "documents"
                  ? "bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-300 shadow-xs"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              PDFs ({documents.length})
            </button>
          </div>
        </header>

        {activeTab === "chat" ? (
          <ChatWindow
            documents={documents}
            messages={messages}
            loadingHistory={loadingHistory}
            asking={asking}
            selectedDocIds={selectedDocIds}
            onClearDocSelection={() => setSelectedDocIds([])}
            onSendQuestion={handleSendQuestion}
            onClearHistory={handleClearHistory}
            onGoToUpload={() => setActiveTab("documents")}
            health={health}
          />
        ) : (
          <DocumentList
            documents={documents}
            loading={loadingDocs}
            deletingId={deletingId}
            onUploadFiles={handleUploadFiles}
            onDeleteDocument={handleDeleteDocument}
            onAskDocument={handleAskDocument}
            onAskSuggestedQuestion={handleAskSuggestedQuestion}
          />
        )}
      </main>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
