import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Bot, Check, Copy, Sparkles, User } from "lucide-react";
import SourceCitations from "./SourceCitations";
import { formatRelativeDate } from "../services/formatters";

export default function MessageBubble({
  message,
  isLatestAssistant = false,
  onSelectFollowUp,
}) {
  const [copied, setCopied] = useState(false);
  const isUser = message.role === "user";

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content || "");
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be unavailable in insecure contexts
    }
  };

  if (isUser) {
    return (
      <div className="flex justify-end animate-fadeUp">
        <div className="flex items-start gap-3 max-w-2xl">
          <div className="rounded-2xl rounded-tr-sm bg-gradient-to-br from-indigo-600 to-violet-600 text-white px-4 py-3 shadow-md shadow-indigo-500/15">
            <p className="text-sm leading-relaxed whitespace-pre-wrap">
              {message.content}
            </p>
            {message.timestamp && (
              <div className="mt-1 text-[10px] text-indigo-100/80 text-right">
                {formatRelativeDate(message.timestamp)}
              </div>
            )}
          </div>
          <div className="h-8 w-8 rounded-full bg-indigo-100 dark:bg-indigo-950 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center shrink-0 mt-0.5">
            <User className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex justify-start animate-fadeUp">
      <div className="flex items-start gap-3 max-w-3xl w-full">
        <div className="h-8 w-8 rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
          <Bot className="h-4 w-4" />
        </div>

        <div className="flex-1 min-w-0 rounded-2xl rounded-tl-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-3.5 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              AI Assistant
            </span>
            <div className="flex items-center gap-2">
              {message.timestamp && (
                <span className="text-[11px] text-slate-400 dark:text-slate-500">
                  {formatRelativeDate(message.timestamp)}
                </span>
              )}
              <button
                type="button"
                onClick={handleCopy}
                className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                title="Copy answer"
                aria-label="Copy answer"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>

          <div className="markdown-body">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {message.content || ""}
            </ReactMarkdown>
          </div>

          <SourceCitations sources={message.sources} />

          {isLatestAssistant &&
            Array.isArray(message.suggested_questions) &&
            message.suggested_questions.length > 0 && (
              <div className="mt-3 pt-3 border-t border-slate-200/70 dark:border-slate-800">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-2">
                  <Sparkles className="h-3.5 w-3.5 text-violet-500" />
                  Follow-up questions
                </div>
                <div className="flex flex-wrap gap-2">
                  {message.suggested_questions.map((q, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => onSelectFollowUp?.(q)}
                      className="text-left text-xs px-3 py-1.5 rounded-full border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50/70 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}
        </div>
      </div>
    </div>
  );
}
