import { useState } from "react";
import { BookOpen, ChevronDown, ChevronUp, FileText } from "lucide-react";

export default function SourceCitations({ sources = [] }) {
  const [expanded, setExpanded] = useState(true);

  if (!sources || sources.length === 0) {
    return null;
  }

  return (
    <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-700/80">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex items-center justify-between w-full text-left text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors"
      >
        <span className="inline-flex items-center gap-1.5">
          <BookOpen className="h-3.5 w-3.5" />
          Source Citations ({sources.length})
        </span>
        {expanded ? (
          <ChevronUp className="h-3.5 w-3.5" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5" />
        )}
      </button>

      {expanded && (
        <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {sources.map((src, idx) => {
            const matchPercent = Math.round((src.score || 0) * 100);
            return (
              <div
                key={`${src.document_id}-${src.page}-${idx}`}
                className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-900/70 p-3 text-xs transition-colors hover:border-indigo-300 dark:hover:border-indigo-700"
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <FileText className="h-3.5 w-3.5 text-indigo-500 shrink-0" />
                    <span
                      className="font-semibold text-slate-800 dark:text-slate-100 truncate"
                      title={src.document_name}
                    >
                      {src.document_name}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 font-semibold">
                      Page {src.page}
                    </span>
                    {matchPercent > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 font-medium">
                        {matchPercent}%
                      </span>
                    )}
                  </div>
                </div>
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-3">
                  "{src.snippet}"
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
