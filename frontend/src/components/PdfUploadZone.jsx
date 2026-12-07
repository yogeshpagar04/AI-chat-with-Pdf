import { useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Loader2,
  UploadCloud,
  X,
} from "lucide-react";
import { formatFileSize } from "../services/formatters";

const MAX_FILE_SIZE_MB = 25;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

export default function PdfUploadZone({ onUploadFiles, compact = false }) {
  const fileInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadQueue, setUploadQueue] = useState([]);

  const updateItem = (id, patch) => {
    setUploadQueue((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const handleFiles = async (fileList) => {
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;

    const prepared = incoming.map((file) => {
      const id = `${file.name}-${file.size}-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 7)}`;

      let validationError = null;
      if (!file.name.toLowerCase().endsWith(".pdf")) {
        validationError = "Only .pdf files are allowed.";
      } else if (file.size === 0) {
        validationError = "File is empty.";
      } else if (file.size > MAX_FILE_SIZE_BYTES) {
        validationError = `Exceeds ${MAX_FILE_SIZE_MB} MB size limit.`;
      }

      return {
        id,
        file,
        name: file.name,
        size: file.size,
        progress: validationError ? 0 : 5,
        status: validationError ? "error" : "queued",
        error: validationError,
        totalPages: null,
      };
    });

    setUploadQueue((prev) => [...prepared, ...prev].slice(0, 8));

    const validItems = prepared.filter((item) => !item.error);
    if (validItems.length > 0) {
      await onUploadFiles(validItems, updateItem);
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const onDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  const removeQueueItem = (id) => {
    setUploadQueue((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={onDrop}
        onClick={() => fileInputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        className={`group relative cursor-pointer rounded-2xl border-2 border-dashed transition-all duration-200 ${
          compact ? "p-4" : "p-7 sm:p-9"
        } ${
          isDragging
            ? "border-indigo-500 bg-indigo-50/80 dark:bg-indigo-950/40 scale-[1.01]"
            : "border-slate-300 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60 hover:border-indigo-400 dark:hover:border-indigo-500 hover:bg-indigo-50/30 dark:hover:bg-indigo-950/20"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,application/pdf"
          multiple
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />

        <div className="flex flex-col items-center text-center">
          <div
            className={`rounded-2xl bg-gradient-to-br from-indigo-500/15 to-violet-500/15 border border-indigo-200/70 dark:border-indigo-800/60 flex items-center justify-center mb-3 transition-transform group-hover:scale-105 ${
              compact ? "h-10 w-10" : "h-14 w-14"
            }`}
          >
            <UploadCloud
              className={`text-indigo-600 dark:text-indigo-400 ${
                compact ? "h-5 w-5" : "h-7 w-7"
              }`}
            />
          </div>

          <p
            className={`font-semibold text-slate-800 dark:text-slate-100 ${
              compact ? "text-xs" : "text-base"
            }`}
          >
            {isDragging ? "Drop your PDF files here" : "Drag & drop PDFs here"}
          </p>

          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            or{" "}
            <span className="font-semibold text-indigo-600 dark:text-indigo-400 underline underline-offset-2">
              browse files
            </span>{" "}
            · Multiple PDFs up to {MAX_FILE_SIZE_MB} MB each
          </p>
        </div>
      </div>

      {uploadQueue.length > 0 && (
        <div className="space-y-2">
          {uploadQueue.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-sm animate-fadeUp"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="h-4 w-4 text-indigo-500 shrink-0" />
                  <div className="min-w-0">
                    <p
                      className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate"
                      title={item.name}
                    >
                      {item.name}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {formatFileSize(item.size)}
                      {item.totalPages ? ` · ${item.totalPages} pages` : ""}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {item.status === "uploading" && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      {item.progress}%
                    </span>
                  )}
                  {item.status === "processing" && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-violet-600 dark:text-violet-400">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Indexing...
                    </span>
                  )}
                  {item.status === "completed" && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Ready
                    </span>
                  )}
                  {item.status === "error" && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                      <AlertCircle className="h-3.5 w-3.5" />
                      Failed
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => removeQueueItem(item.id)}
                    className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    aria-label="Remove upload item"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {(item.status === "uploading" ||
                item.status === "processing" ||
                item.status === "queued") && (
                <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      item.status === "processing"
                        ? "bg-gradient-to-r from-indigo-500 via-violet-500 to-indigo-500 w-full animate-pulse"
                        : "bg-indigo-600"
                    }`}
                    style={
                      item.status === "processing"
                        ? undefined
                        : { width: `${Math.max(8, item.progress)}%` }
                    }
                  />
                </div>
              )}

              {item.error && (
                <p className="mt-1.5 text-[11px] text-rose-600 dark:text-rose-400">
                  {item.error}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
