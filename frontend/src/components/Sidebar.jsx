import {
  CheckSquare,
  FileText,
  FolderOpen,
  MessageSquare,
  Moon,
  Plus,
  ShieldCheck,
  Sparkles,
  Square,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import { formatFileSize } from "../services/formatters";

export default function Sidebar({
  activeTab,
  onSelectTab,
  documents,
  selectedDocIds,
  onToggleDocSelection,
  onClearDocSelection,
  onDeleteDocument,
  deletingId,
  theme,
  onToggleTheme,
  health,
  workspaceId,
  onNewWorkspace,
  mobileOpen,
  onCloseMobile,
}) {
  const allSelected = selectedDocIds.length === 0;

  const sidebarContent = (
    <div className="flex flex-col h-full w-72 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
      {/* Brand Header */}
      <div className="px-4 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-md shadow-indigo-500/25">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <span className="block text-sm font-bold tracking-tight text-slate-900 dark:text-white">
              AI Chat With PDF
            </span>
            <span className="block text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
              RAG Document Studio
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Close sidebar"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation */}
      <div className="p-3 space-y-1">
        <button
          type="button"
          onClick={() => {
            onSelectTab("chat");
            onCloseMobile();
          }}
          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
            activeTab === "chat"
              ? "bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 shadow-sm"
              : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70"
          }`}
        >
          <span className="flex items-center gap-2.5">
            <MessageSquare className="h-4 w-4" />
            AI Chat
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            onSelectTab("documents");
            onCloseMobile();
          }}
          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
            activeTab === "documents"
              ? "bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 shadow-sm"
              : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70"
          }`}
        >
          <span className="flex items-center gap-2.5">
            <FolderOpen className="h-4 w-4" />
            Upload & Documents
          </span>
          <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
            {documents.length}
          </span>
        </button>
      </div>

      {/* Quick Upload CTA */}
      <div className="px-3 pb-3">
        <button
          type="button"
          onClick={() => {
            onSelectTab("documents");
            onCloseMobile();
          }}
          className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-xs font-semibold shadow-md shadow-indigo-500/20 transition-all"
        >
          <Plus className="h-4 w-4" />
          Upload New PDF
        </button>
      </div>

      {/* Document Scope List */}
      <div className="flex-1 min-h-0 flex flex-col border-t border-slate-200/80 dark:border-slate-800">
        <div className="px-4 py-2.5 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            Active PDFs ({allSelected ? "All" : selectedDocIds.length})
          </span>
          {!allSelected && (
            <button
              type="button"
              onClick={onClearDocSelection}
              className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Use all
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-3 pb-3 space-y-1.5">
          {documents.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-4 text-center">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No PDFs in this workspace yet.
              </p>
            </div>
          ) : (
            documents.map((doc) => {
              const isSelected = selectedDocIds.includes(doc.id);
              return (
                <div
                  key={doc.id}
                  className={`group flex items-center gap-2 rounded-xl px-2.5 py-2 border transition-colors ${
                    isSelected
                      ? "bg-indigo-50/80 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800"
                      : "bg-slate-50/50 dark:bg-slate-800/30 border-transparent hover:border-slate-200 dark:hover:border-slate-700"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onToggleDocSelection(doc.id)}
                    className="flex items-center gap-2 flex-1 min-w-0 text-left"
                    title="Toggle document in chat scope"
                  >
                    {isSelected ? (
                      <CheckSquare className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    ) : (
                      <Square className="h-4 w-4 text-slate-400 dark:text-slate-500 shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                        {doc.filename}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">
                        {doc.total_pages}p · {formatFileSize(doc.file_size)}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={deletingId === doc.id}
                    onClick={() => onDeleteDocument(doc)}
                    className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-all"
                    title="Delete PDF"
                    aria-label={`Delete ${doc.filename}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Footer: Workspace, System Status & Theme */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5 bg-slate-50/70 dark:bg-slate-900/90">
        <div className="rounded-xl bg-white dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70 px-3 py-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              Isolated Session
            </span>
            <button
              type="button"
              onClick={onNewWorkspace}
              className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              title="Switch to a clean isolated user workspace"
            >
              New Session
            </button>
          </div>
          <p className="mt-0.5 text-[10px] font-mono text-slate-400 dark:text-slate-500 truncate">
            {workspaceId}
          </p>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span
              className={`h-2 w-2 rounded-full ${
                health?.status === "ok"
                  ? health?.gemini_configured
                    ? "bg-emerald-500"
                    : "bg-amber-500"
                  : "bg-rose-500"
              }`}
            />
            <span className="truncate">
              {health?.status === "ok"
                ? health.gemini_configured
                  ? "Gemini Ready"
                  : "Set GEMINI_API_KEY"
                : "API Offline"}
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            aria-label="Toggle dark mode"
          >
            {theme === "dark" ? (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-400" />
                Light
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-indigo-600" />
                Dark
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block shrink-0 h-full">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative z-50 h-full">{sidebarContent}</aside>
        </div>
      )}
    </>
  );
}
