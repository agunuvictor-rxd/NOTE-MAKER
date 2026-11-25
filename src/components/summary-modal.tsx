"use client";

import { useCallback, useEffect, useState } from "react";

type SummarizeBlock = {
  pageId: string;
  order: number;
  type: string;
  content: string;
};

async function fetchSummary(
  documentId: string,
  blocks: SummarizeBlock[]
): Promise<string> {
  const res = await fetch(`/api/documents/${documentId}/summarize`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ blocks }),
  });
  if (!res.ok) {
    let message = "Could not summarize these notes.";
    try {
      const data = (await res.json()) as { error?: string } | undefined;
      if (data?.error) message = data.error;
    } catch {
      // Malformed response body; keep the generic message.
    }
    throw new Error(message);
  }
  const data = (await res.json()) as { summary: string };
  return data.summary;
}

export function SummaryModal({
  documentId,
  blocks,
  onClose,
}: {
  documentId: string;
  blocks: SummarizeBlock[];
  onClose: () => void;
}) {
  const [summary, setSummary] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [copied, setCopied] = useState(false);

  const run = useCallback(async () => {
    setBusy(true);
    setError(null);
    setCopied(false);
    try {
      const result = await fetchSummary(documentId, blocks);
      setSummary(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Summarization failed");
    } finally {
      setBusy(false);
    }
  }, [documentId, blocks]);

  useEffect(() => {
    run();
  }, [run]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function handleCopy() {
    if (!summary) return;
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable — ignore.
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Summary"
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-surface-container-lowest shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-outline-variant px-5 py-4">
          <div>
            <h2 className="text-lg font-semibold text-on-surface">Summary</h2>
            <p className="text-xs text-on-surface-variant">
              Key points distilled from your notes by DeepSeek.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close summary"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-on-surface-variant transition-colors hover:bg-surface-dim hover:text-on-surface"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className="flex-1 overflow-auto px-5 py-4">
          {busy && (
            <div className="flex items-center gap-3 text-sm text-on-surface-variant">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5 animate-spin text-primary" aria-hidden="true">
                <circle cx="12" cy="12" r="10" stroke="currentColor" className="opacity-25" />
                <path d="M22 12a10 10 0 0 0-10-10" strokeLinecap="round" />
              </svg>
              Summarizing your notes…
            </div>
          )}

          {error && !busy && (
            <p className="rounded-xl border border-error bg-error-container px-4 py-3 text-sm text-on-error-container">
              {error}
            </p>
          )}

          {summary && !busy && (
            <pre className="whitespace-pre-wrap break-words font-sans text-[15px] leading-relaxed text-on-surface">
              {summary}
            </pre>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-outline-variant px-5 py-4">
          <p className="text-xs text-on-surface-variant">
            AI-generated summary — review it before relying on it.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={run}
              disabled={busy}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-outline-variant px-4 py-2 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-dim disabled:opacity-50"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
                <path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Regenerate
            </button>
            <button
              type="button"
              onClick={handleCopy}
              disabled={!summary || busy}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-outline-variant px-4 py-2 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-dim disabled:opacity-50"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
                <rect x="9" y="9" width="11" height="11" rx="2" />
                <path d="M5 15V5a2 2 0 0 1 2-2h10" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {copied ? "Copied!" : "Copy"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary shadow-sm transition-all hover:bg-primary-light"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}