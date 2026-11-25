"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useUploadDrawer } from "@/components/upload-drawer";
import { useTranscriptionSettings } from "@/components/transcription-settings-provider";

type ExportFormat = "DOCX" | "PDF" | "TXT";

export type ExportableBlock = {
  pageId: string;
  order: number;
  type: string;
  content: string;
};

export async function downloadExport(
  documentId: string,
  format: ExportFormat,
  blocks?: ExportableBlock[]
): Promise<Blob> {
  const res = await fetch("/api/export", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ documentId, format, blocks }),
  });

  if (!res.ok) {
    let message = "Export failed. Please try again.";
    try {
      const data = (await res.json()) as { error?: string } | undefined;
      if (data?.error) message = data.error;
    } catch {
      // Malformed response body; keep the generic message.
    }
    throw new Error(message);
  }

  return res.blob();
}

export function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function ExportButtons({
  documentId,
  title,
  canDocx,
  disabled,
  onError,
}: {
  documentId: string;
  title: string;
  canDocx: boolean;
  disabled: boolean;
  onError?: (message: string | null) => void;
}) {
  const [busy, setBusy] = useState<ExportFormat | null>(null);

  async function handleExport(format: ExportFormat) {
    if (busy) return;
    setBusy(format);
    onError?.(null);
    try {
      const blob = await downloadExport(documentId, format);
      triggerDownload(blob, `${title}.${format.toLowerCase()}`);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : "Export failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => handleExport("PDF")}
        disabled={busy !== null || disabled}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary shadow-sm transition-all hover:bg-primary-light hover:shadow disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
          <path d="M12 3v12m0 0 4-4m-4 4-4-4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" strokeLinecap="round" />
        </svg>
        {busy === "PDF" ? "Exporting…" : "Export PDF"}
      </button>
      <button
        type="button"
        onClick={() => handleExport("DOCX")}
        disabled={busy !== null || disabled || !canDocx}
        title={!canDocx ? "DOCX export requires a paid plan" : undefined}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-outline-variant bg-surface-container px-3 py-2 text-sm font-semibold text-on-surface transition-all hover:border-primary hover:bg-surface-dim focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
          <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5z" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M14 3v5h5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {busy === "DOCX" ? "Exporting…" : "Export DOCX"}
      </button>
      <button
        type="button"
        onClick={() => handleExport("TXT")}
        disabled={busy !== null || disabled}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-outline-variant bg-surface-container px-3 py-2 text-sm font-semibold text-on-surface transition-all hover:border-primary hover:bg-surface-dim focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
          <path d="M4 7V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M4 7h16v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM9 11v3m3-3v4m3-4v2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {busy === "TXT" ? "Exporting…" : "Export TXT"}
      </button>
    </>
  );
}

// Composes the document action row (upload more, exports, delete) onto a
// single line, with any export hints or errors rendered just below it.
export function DocumentActions({
  documentId,
  title,
  canDocx,
  isUploaded,
  isReady,
}: {
  documentId: string;
  title: string;
  canDocx: boolean;
  isUploaded: boolean;
  isReady: boolean;
}) {
  const [exportError, setExportError] = useState<string | null>(null);

  return (
    <div className="flex flex-col items-start gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <UploadMoreButton documentId={documentId} documentTitle={title} />
        {isUploaded && <TranscribeButton documentId={documentId} />}
        <ExportButtons
          documentId={documentId}
          title={title}
          canDocx={canDocx}
          disabled={!isReady}
          onError={setExportError}
        />
        <DeleteDocumentButton documentId={documentId} />
      </div>
      {(!canDocx && isReady && !exportError) && (
        <p className="text-xs text-on-surface-variant">
          DOCX export requires a paid plan.
        </p>
      )}
      {exportError && <p className="text-sm text-error">{exportError}</p>}
    </div>
  );
}

export function RetryPageButton({ pageId }: { pageId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleRetry() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/pages/${pageId}/retry`, {
        method: "POST",
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as
          | { error?: string }
          | null;
        throw new Error(data?.error ?? "Retry failed");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Retry failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={handleRetry}
        disabled={busy}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary shadow-sm transition-all hover:bg-primary-light disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
          <path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {busy ? "Retrying…" : "Retry transcription"}
      </button>
      {error && <p className="mt-2 text-xs text-error">{error}</p>}
    </div>
  );
}

export function DeleteDocumentButton({
  documentId,
}: {
  documentId: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    if (busy) return;
    if (!window.confirm("Delete this document? This cannot be undone.")) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/documents/${documentId}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as
          | { error?: string }
          | null;
        throw new Error(data?.error ?? "Delete failed");
      }
      router.push("/documents");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={handleDelete}
        disabled={busy}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-error px-4 py-2 text-sm font-semibold text-error transition-all hover:bg-error-container/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
          <path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m2 0v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {busy ? "Deleting…" : "Delete"}
      </button>
      {error && <p className="mt-2 text-xs text-error">{error}</p>}
    </div>
  );
}

export function UploadMoreButton({
  documentId,
  documentTitle,
}: {
  documentId: string;
  documentTitle: string;
}) {
  const { openUploadDrawer } = useUploadDrawer();
  return (
    <button
      type="button"
      onClick={() =>
        openUploadDrawer({ documentId, documentTitle })
      }
      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-outline-variant bg-surface-container px-4 py-2 text-sm font-semibold text-on-surface transition-all hover:border-primary hover:bg-surface-dim focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
        <path d="M12 16V4m0 0L7 9m5-5 5 5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" strokeLinecap="round" />
      </svg>
      Upload more
    </button>
  );
}

export function TranscribeButton({
  documentId,
}: {
  documentId: string;
}) {
  const router = useRouter();
  const { settings } = useTranscriptionSettings();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleTranscribe() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/documents/${documentId}/transcribe`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as
          | { error?: string }
          | null;
        throw new Error(data?.error ?? "Transcription failed to start");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Transcription failed to start");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={handleTranscribe}
        disabled={busy}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary shadow-sm transition-all hover:bg-primary-light hover:shadow disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
          <path d="M9.5 3v5a2 2 0 0 1-2 2H3m.5 0H3a9 9 0 1 0 4-7.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M12 10h2a1 1 0 0 1 1 1v1" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M11 15a1 1 0 0 1-1 1" strokeLinecap="round" />
        </svg>
        {busy ? "Starting…" : "Transcribe"}
      </button>
      {error && <p className="mt-2 text-xs text-error">{error}</p>}
    </div>
  );
}

export function RefreshButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => router.refresh()}
      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-outline-variant bg-surface-container px-4 py-2 text-sm font-semibold text-on-surface transition-all hover:bg-surface-dim focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
        <path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      Refresh
    </button>
  );
}
