import {
  CheckCircle2,
  FileText,
  Layers,
  MessageSquare,
  Sparkles,
  Trash2,
} from "lucide-react";
import PdfUploadZone from "./PdfUploadZone";
import { formatFileSize, formatRelativeDate } from "../services/formatters";

export default function DocumentList({
  documents,
  loading,
  deletingId,
  onUploadFiles,
  onDeleteDocument,
  onAskDocument,
  onAskSuggestedQuestion,
}) {
  return (
    <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Knowledge Base Documents
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Upload PDFs to extract text, generate HuggingFace embeddings, and
              index into your isolated FAISS vector store.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300 shadow-sm self-start">
            <Layers className="h-4 w-4 text-indigo-500" />
            <span>
              {documents.length} {documents.length === 1 ? "PDF" : "PDFs"} indexed
            </span>
          </div>
        </div>

        <PdfUploadZone onUploadFiles={onUploadFiles} />

        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
            Uploaded PDFs ({documents.length})
          </h2>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[1, 2].map((n) => (
                <div
                  key={n}
                  className="h-40 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 animate-pulse"
                />
              ))}
            </div>
          ) : documents.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-10 text-center">
              <FileText className="h-10 w-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
              <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">
                No PDFs uploaded yet
              </h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Drag and drop one or more PDF files above to get started. You
                can chat across single or multiple documents.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {documents.map((doc) => (
                <div
                  key={doc.id}
                  className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm hover:shadow-md hover:border-indigo-300 dark:hover:border-indigo-700 transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="h-10 w-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-100 dark:border-indigo-900 flex items-center justify-center shrink-0">
                          <FileText className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                        </div>
                        <div className="min-w-0">
                          <h3
                            className="text-sm font-semibold text-slate-900 dark:text-white truncate"
                            title={doc.filename}
                          >
                            {doc.filename}
                          </h3>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                            <span>{formatFileSize(doc.file_size)}</span>
                            <span>·</span>
                            <span>{doc.total_pages} pages</span>
                            <span>·</span>
                            <span>{doc.chunk_count} chunks</span>
                          </div>
                        </div>
                      </div>

                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60 shrink-0">
                        <CheckCircle2 className="h-3 w-3" />
                        Ready
                      </span>
                    </div>

                    {Array.isArray(doc.suggested_questions) &&
                      doc.suggested_questions.length > 0 && (
                        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-2">
                            <Sparkles className="h-3 w-3 text-violet-500" />
                            Suggested questions
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {doc.suggested_questions.slice(0, 2).map((q, i) => (
                              <button
                                key={i}
                                type="button"
                                onClick={() => onAskSuggestedQuestion(doc.id, q)}
                                className="text-left text-[11px] px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800/80 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-slate-700 dark:text-slate-300 hover:text-indigo-700 dark:hover:text-indigo-300 border border-slate-200/70 dark:border-slate-700/70 transition-colors line-clamp-1"
                                title={q}
                              >
                                {q}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400 dark:text-slate-500">
                      {formatRelativeDate(doc.uploaded_at)}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onAskDocument(doc.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition-colors"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        Chat
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === doc.id}
                        onClick={() => onDeleteDocument(doc)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 border border-transparent hover:border-rose-200 dark:hover:border-rose-900 transition-colors disabled:opacity-50"
                        title="Delete PDF and embeddings"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {deletingId === doc.id ? "Deleting..." : "Delete"}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
