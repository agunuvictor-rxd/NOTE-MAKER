"use client";

import { useEffect, useState } from "react";
import {
  downloadExport,
  triggerDownload,
  type ExportableBlock,
} from "@/components/document-detail-actions";

type PreviewFormat = "DOCX" | "PDF" | "TXT";

export function DownloadPreviewModal({
  documentId,
  title,
  blocks,
  canDocx,
  onClose,
}: {
  documentId: string;
  title: string;
  blocks: ExportableBlock[];
  canDocx: boolean;
  onClose: () => void;
}) {
  const [format, setFormat] = useState<PreviewFormat>("TXT");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const formats: { key: PreviewFormat; label: string; locked: boolean }[] = [
    { key: "PDF", label: "PDF", locked: false },
    { key: "DOCX", label: "DOCX", locked: !canDocx },
    { key: "TXT", label: "TXT", locked: false },
  ];

  async function handleDownload() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const blob = await downloadExport(documentId, format, blocks);
      triggerDownload(blob, `${title}.${format.toLowerCase()}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed");
    } finally {
      setBusy(false);
    }
  }

  // Plain-text preview (the same content that TXT export produces)
  const previewLines: string[] = [];
  previewLines.push(title);
  previewLines.push("");
  for (const b of blocks) {
    if (b.content) {
      if (b.type === "HEADING") {
        previewLines.push("");
        previewLines.push(b.content.toUpperCase());
      } else if (b.type === "LIST_ITEM") {
        previewLines.push(`  • ${b.content}`);
      } else {
        previewLines.push(b.content);
      }
    }
  }
  const previewText = previewLines.join("\n");

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Download preview"
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-surface-container-lowest shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-outline-variant px-5 py-4">
          <div>
            <h2 className="text-lg font-semibold text-on-surface">Download</h2>
            <p className="text-xs text-on-surface-variant">
              Preview how your document will look before saving.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-on-surface-variant transition-colors hover:bg-surface-dim hover:text-on-surface"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className="flex flex-wrap gap-2 px-5 py-4">
          {formats.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => {
                if (f.locked) return;
                setFormat(f.key);
              }}
              disabled={f.locked}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium transition-all ${
                format === f.key
                  ? "border-primary bg-primary text-on-primary"
                  : "border-outline-variant bg-surface text-on-surface-variant hover:border-primary/40"
              } ${f.locked ? "cursor-not-allowed opacity-50" : ""}`}
            >
              {f.label}
              {f.locked && (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5" aria-hidden="true">
                  <rect x="4" y="11" width="16" height="9" rx="2" />
                  <path d="M8 11V8a4 4 0 0 1 8 0v3" strokeLinecap="round" />
                </svg>
              )}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-auto border-t border-outline-variant bg-surface px-5 py-4">
          <pre className="whitespace-pre-wrap break-words font-mono text-sm leading-relaxed text-on-surface">
            {previewText.slice(0, 4000)}
            {previewText.length > 4000 ? "\n…" : ""}
          </pre>
        </div>

        {!canDocx && (
          <p className="px-5 pt-2 text-xs text-on-surface-variant">
            DOCX export requires a paid plan.
          </p>
        )}
        {error && <p className="px-5 pt-2 text-sm text-error">{error}</p>}

        <div className="flex items-center justify-end gap-3 border-t border-outline-variant px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded-xl border border-outline-variant px-4 py-2 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-dim"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={busy}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary shadow-sm transition-all hover:bg-primary-light disabled:opacity-50"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
              <path d="M12 3v12m0 0 4-4m-4 4-4-4" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" strokeLinecap="round" />
            </svg>
            {busy ? "Preparing…" : `Download ${format}`}
          </button>
        </div>
      </div>
    </div>
  );
}
