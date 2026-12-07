import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Bot,
  FileText,
  FolderUp,
  Loader2,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import MessageBubble from "./MessageBubble";

export default function ChatWindow({
  documents,
  messages,
  loadingHistory,
  asking,
  selectedDocIds,
  onClearDocSelection,
  onSendQuestion,
  onClearHistory,
  onGoToUpload,
  health,
}) {
  const [input, setInput] = useState("");
  const messagesEndRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, asking]);

  const activeScopeLabel = useMemo(() => {
    if (documents.length === 0) return "No PDFs uploaded";
    if (selectedDocIds.length === 0) {
      return `All uploaded PDFs (${documents.length})`;
    }
    const selectedNames = documents
      .filter((d) => selectedDocIds.includes(d.id))
      .map((d) => d.filename);
    if (selectedNames.length === 1) return selectedNames[0];
    return `${selectedNames.length} selected PDFs`;
  }, [documents, selectedDocIds]);

  const suggestedStarterQuestions = useMemo(() => {
    const targetDocs =
      selectedDocIds.length > 0
        ? documents.filter((d) => selectedDocIds.includes(d.id))
        : documents;

    const collected = [];
    for (const doc of targetDocs) {
      for (const q of doc.suggested_questions || []) {
        if (q && !collected.includes(q)) {
          collected.push(q);
        }
        if (collected.length >= 4) break;
      }
      if (collected.length >= 4) break;
    }

    if (collected.length === 0 && documents.length > 0) {
      return [
        "Summarize the key points from the uploaded PDFs.",
        "What are the most important conclusions or findings?",
        "List any dates, metrics, or action items mentioned.",
      ];
    }
    return collected;
  }, [documents, selectedDocIds]);

  const lastAssistantId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === "assistant") {
        return messages[i].id;
      }
    }
    return null;
  }, [messages]);

  const handleSubmit = async (e) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || asking || documents.length === 0) return;
    setInput("");
    await onSendQuestion(trimmed);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-slate-50 dark:bg-slate-950">
      {/* Top Chat Scope Bar */}
      <div className="px-4 sm:px-6 py-3 border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60 max-w-full truncate">
            <FileText className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Scope: {activeScopeLabel}</span>
          </span>
          {selectedDocIds.length > 0 && (
            <button
              type="button"
              onClick={onClearDocSelection}
              className="text-xs font-medium text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400"
            >
              Reset filter
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              disabled={asking}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-slate-200 dark:border-slate-800 transition-colors disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Chat
            </button>
          )}
        </div>
      </div>

      {/* Warning banner if Gemini API key is missing */}
      {health?.status === "ok" && !health?.gemini_configured && (
        <div className="mx-4 sm:mx-6 mt-3 rounded-xl border border-amber-200 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/50 px-4 py-2.5 flex items-center gap-2.5 text-xs text-amber-900 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <span>
            <strong>GEMINI_API_KEY</strong> is not set in{" "}
            <code className="px-1 py-0.5 rounded bg-amber-100 dark:bg-amber-900/70 font-mono">
              backend/.env
            </code>
            . You can upload and index PDFs now, and add your key to enable AI
            answers.
          </span>
        </div>
      )}

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
        <div className="max-w-4xl mx-auto space-y-5">
          {loadingHistory ? (
            <div className="flex flex-col items-center justify-center py-20 text-slate-400">
              <Loader2 className="h-7 w-7 animate-spin text-indigo-500 mb-2" />
              <p className="text-sm">Loading conversation...</p>
            </div>
          ) : documents.length === 0 ? (
            /* Empty State: No PDFs uploaded */
            <div className="flex flex-col items-center justify-center py-16 text-center animate-fadeUp">
              <div className="h-16 w-16 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center shadow-lg shadow-indigo-500/25 mb-5">
                <FolderUp className="h-8 w-8" />
              </div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                Upload a PDF to start chatting
              </h2>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 max-w-md">
                Ask questions in natural language and get accurate,
                context-aware answers grounded directly in your documents with
                page citations.
              </p>
              <button
                type="button"
                onClick={onGoToUpload}
                className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-sm font-semibold shadow-md shadow-indigo-500/25 transition-all"
              >
                <FolderUp className="h-4 w-4" />
                Upload Your First PDF
              </button>
            </div>
          ) : messages.length === 0 ? (
            /* Empty State: PDFs Ready, No Messages Yet */
            <div className="flex flex-col items-center justify-center py-12 text-center animate-fadeUp">
              <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-indigo-500/15 to-violet-500/15 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center mb-4">
                <Sparkles className="h-7 w-7 text-indigo-600 dark:text-indigo-400" />
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                Your documents are indexed and ready
              </h2>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 max-w-lg">
                Ask anything about{" "}
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  {activeScopeLabel}
                </span>
                . Every answer cites the exact PDF name and page number.
              </p>

              {suggestedStarterQuestions.length > 0 && (
                <div className="mt-6 w-full max-w-2xl">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-3">
                    Suggested Questions
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                    {suggestedStarterQuestions.map((q, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => onSendQuestion(q)}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-400 dark:hover:border-indigo-600 hover:bg-indigo-50/40 dark:hover:bg-indigo-950/30 p-3.5 text-xs font-medium text-slate-700 dark:text-slate-200 shadow-xs transition-all"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Conversation Thread */
            <>
              {messages.map((msg) => (
                <MessageBubble
                  key={msg.id}
                  message={msg}
                  isLatestAssistant={msg.id === lastAssistantId}
                  onSelectFollowUp={(q) => onSendQuestion(q)}
                />
              ))}

              {asking && (
                <div className="flex justify-start animate-fadeUp">
                  <div className="flex items-start gap-3 max-w-xl">
                    <div className="h-8 w-8 rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center shrink-0">
                      <Bot className="h-4 w-4" />
                    </div>
                    <div className="rounded-2xl rounded-tl-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-3 shadow-sm flex items-center gap-2.5">
                      <Loader2 className="h-4 w-4 animate-spin text-indigo-600 dark:text-indigo-400" />
                      <span className="text-sm text-slate-600 dark:text-slate-300">
                        Searching PDF chunks and generating grounded answer...
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Chat Composer */}
      <div className="px-4 sm:px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-sm">
        <form onSubmit={handleSubmit} className="max-w-4xl mx-auto">
          <div className="flex items-end gap-2 rounded-2xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 focus-within:border-indigo-500 dark:focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20 transition-all">
            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={documents.length === 0 || asking}
              placeholder={
                documents.length === 0
                  ? "Upload a PDF first to ask questions..."
                  : "Ask a question about your uploaded PDFs... (Enter to send, Shift+Enter for newline)"
              }
              className="flex-1 resize-none bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none max-h-36 py-1 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!input.trim() || documents.length === 0 || asking}
              className="inline-flex items-center justify-center h-9 w-9 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white shadow-sm disabled:opacity-40 disabled:cursor-not-allowed transition-all shrink-0"
              aria-label="Send message"
            >
              {asking ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </button>
          </div>
          <p className="mt-1.5 text-[11px] text-center text-slate-400 dark:text-slate-500">
            Answers are strictly grounded in your uploaded PDFs via FAISS +
            HuggingFace + Gemini.
          </p>
        </form>
      </div>
    </div>
  );
}
