"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useUploadDrawer } from "@/components/upload-drawer";

type ExportFormat = "DOCX" | "PDF";

async function downloadExport(
  documentId: string,
  format: ExportFormat
): Promise<Blob> {
  const res = await fetch("/api/export", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ documentId, format }),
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

function triggerDownload(blob: Blob, filename: string) {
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
}: {
  documentId: string;
  title: string;
  canDocx: boolean;
  disabled: boolean;
}) {
  const [busy, setBusy] = useState<ExportFormat | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleExport(format: ExportFormat) {
    if (busy) return;
    setBusy(format);
    setError(null);
    try {
      const blob = await downloadExport(documentId, format);
      triggerDownload(blob, `${title}.${format.toLowerCase()}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => handleExport("PDF")}
          disabled={busy !== null || disabled}
          className="min-h-11 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-primary hover:bg-primary-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
        >
          {busy === "PDF" ? "Exporting…" : "Export PDF"}
        </button>
        <button
          type="button"
          onClick={() => handleExport("DOCX")}
          disabled={busy !== null || disabled || !canDocx}
          title={
            !canDocx ? "DOCX export requires a paid plan" : undefined
          }
          className="min-h-11 rounded-lg border border-outline-variant bg-surface-container px-4 py-2 text-sm font-semibold text-on-surface hover:bg-surface-dim focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
        >
          {busy === "DOCX" ? "Exporting…" : "Export DOCX"}
        </button>
      </div>
      {!canDocx && !disabled && (
        <p className="mt-2 text-xs text-on-surface-variant">
          DOCX export requires a paid plan.
        </p>
      )}
      {error && <p className="mt-2 text-sm text-error">{error}</p>}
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
        className="min-h-11 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-primary hover:bg-primary-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
      >
        {busy ? "Retrying…" : "Retry"}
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
        className="min-h-11 rounded-lg border border-error px-4 py-2 text-sm font-semibold text-error hover:bg-error-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
      >
        {busy ? "Deleting…" : "Delete document"}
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
      className="min-h-11 rounded-lg border border-outline-variant bg-surface-container px-4 py-2 text-sm font-semibold text-on-surface hover:bg-surface-dim focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      Upload more
    </button>
  );
}

export function RefreshButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => router.refresh()}
      className="min-h-11 rounded-lg border border-outline-variant bg-surface-container px-4 py-2 text-sm font-semibold text-on-surface hover:bg-surface-dim focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      Refresh
    </button>
  );
}
