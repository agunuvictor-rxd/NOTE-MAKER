"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useUploadDrawer } from "@/components/upload-drawer";
import {
  DOC_STATUS_LABELS,
  DOC_STATUS_PILL_STYLES,
} from "@/lib/document-status";
import type { DocStatus } from "@prisma/client";

export type LibraryDocument = {
  id: string;
  title: string;
  status: DocStatus;
  createdAt: string;
  pages: { id: string; status: string }[];
  uploads: { id: string }[];
};

type SortKey = "newest" | "oldest" | "title";

type WorkflowStage = {
  key: DocStatus;
  label: string;
  icon: React.ReactNode;
  activeIcon: React.ReactNode;
  description: string;
};

const WORKFLOW_STAGES: WorkflowStage[] = [
  {
    key: "UPLOADED",
    label: "Uploaded",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
        <path d="M12 16V4m0 0L7 9m5-5 5 5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" strokeLinecap="round" />
      </svg>
    ),
    activeIcon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
        <path d="M12 16V4m0 0L7 9m5-5 5 5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" strokeLinecap="round" />
      </svg>
    ),
    description: "Images uploaded, ready to be transcribed",
  },
  {
    key: "TRANSCRIBING",
    label: "Transcribing",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
        <circle cx="12" cy="12" r="10" className="opacity-40" />
        <path d="M12 6v6l4 2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    activeIcon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5 animate-spin">
        <circle cx="12" cy="12" r="10" stroke="currentColor" className="opacity-25" />
        <path d="M22 12a10 10 0 0 0-10-10" strokeLinecap="round" />
      </svg>
    ),
    description: "AI is reading your handwritten notes",
  },
  {
    key: "PROCESSING",
    label: "Processing",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
        <circle cx="12" cy="12" r="10" className="opacity-40" />
        <path d="M12 6v6l4 2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    activeIcon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5 animate-spin">
        <circle cx="12" cy="12" r="10" stroke="currentColor" className="opacity-25" />
        <path d="M22 12a10 10 0 0 0-10-10" strokeLinecap="round" />
      </svg>
    ),
    description: "Structuring your transcription into blocks",
  },
  {
    key: "READY_FOR_REVIEW",
    label: "Transcribed",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
        <circle cx="12" cy="12" r="10" className="opacity-40" />
      </svg>
    ),
    activeIcon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
        <path d="M9 12l2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="12" cy="12" r="10" />
      </svg>
    ),
    description: "Done — review, edit, and export",
  },
  {
    key: "FAILED",
    label: "Failed",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
        <circle cx="12" cy="12" r="10" className="opacity-40" />
      </svg>
    ),
    activeIcon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
        <path d="M12 9v4m0 4h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    description: "Something went wrong — retry or re-upload",
  },
  {
    key: "EXPORTED",
    label: "Exported",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
        <circle cx="12" cy="12" r="10" className="opacity-40" />
      </svg>
    ),
    activeIcon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
        <path d="M12 3v12m0 0l-4-4m4 4l4-4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" strokeLinecap="round" />
      </svg>
    ),
    description: "Downloaded as .docx or .pdf",
  },
];

function formatRelative(createdAt: string): string {
  const date = new Date(createdAt);
  const diff = Date.now() - date.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function DocumentLibrary({ documents }: { documents: LibraryDocument[] }) {
  const router = useRouter();
  const { openUploadDrawer } = useUploadDrawer();
  const [activeStage, setActiveStage] = useState<DocStatus>("UPLOADED");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("newest");
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const counts = useMemo(() => {
    const map: Partial<Record<DocStatus, number>> = {};
    for (const doc of documents) {
      map[doc.status] = (map[doc.status] ?? 0) + 1;
    }
    return map;
  }, [documents]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = documents.filter((doc) => {
      if (doc.status !== activeStage) return false;
      if (q && !doc.title.toLowerCase().includes(q)) return false;
      return true;
    });
    list = [...list].sort((a, b) => {
      if (sort === "title") return a.title.localeCompare(b.title);
      const diff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      return sort === "newest" ? -diff : diff;
    });
    return list;
  }, [documents, activeStage, query, sort]);

  async function handleDelete(doc: LibraryDocument) {
    if (!window.confirm(`Delete "${doc.title}"? This cannot be undone.`)) return;
    setDeletingId(doc.id);
    setMenuFor(null);
    try {
      const res = await fetch(`/api/documents/${doc.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error ?? "Delete failed");
      }
      router.refresh();
    } catch {
      window.alert("Could not delete this document. Please try again.");
    } finally {
      setDeletingId(null);
    }
  }

  if (documents.length === 0) {
    return <EmptyState />;
  }

  const activeInfo = WORKFLOW_STAGES.find((s) => s.key === activeStage)!;

  return (
    <div className="space-y-6">
      {/* Pipeline navigation */}
      <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-1.5">
        <div className="flex gap-1 overflow-x-auto scrollbar-none">
          {WORKFLOW_STAGES.map((stage) => {
            const count = counts[stage.key] ?? 0;
            const active = activeStage === stage.key;
            const hasDocs = count > 0;
            return (
              <button
                key={stage.key}
                type="button"
                onClick={() => setActiveStage(stage.key)}
                className={`flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-medium transition-all ${
                  active
                    ? hasDocs
                      ? "bg-primary text-on-primary shadow-sm"
                      : "bg-surface-dim text-on-surface shadow-sm"
                    : hasDocs
                      ? "text-on-surface-variant hover:bg-surface-dim hover:text-on-surface"
                      : "text-on-surface-variant/40"
                }`}
              >
                {hasDocs ? stage.activeIcon : stage.icon}
                <span>{stage.label}</span>
                {hasDocs && (
                  <span
                    className={`ml-0.5 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs font-bold ${
                      active
                        ? "bg-on-primary/20 text-on-primary"
                        : "bg-surface-variant text-on-surface-variant"
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active stage header + search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-on-surface">{activeInfo.label}</h2>
          <p className="text-sm text-on-surface-variant">{activeInfo.description}</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-variant"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m21 21-4.3-4.3" strokeLinecap="round" />
            </svg>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search…"
              className="h-10 w-full rounded-xl border border-outline-variant bg-surface-container-lowest pl-10 pr-8 text-sm text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary sm:w-56"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-dim hover:text-on-surface"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5" aria-hidden="true">
                  <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" />
                </svg>
              </button>
            )}
          </div>
          <label className="flex items-center gap-2 text-sm text-on-surface-variant">
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as SortKey)}
              className="h-10 rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
              <option value="title">A–Z</option>
            </select>
          </label>
        </div>
      </div>

      {/* Document list */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-outline-variant bg-surface-container-lowest p-10 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-surface-variant text-on-surface-variant">
            {activeInfo.icon}
          </div>
          <p className="text-sm font-medium text-on-surface">
            No {activeInfo.label.toLowerCase()} documents
          </p>
          <p className="mt-1 text-sm text-on-surface-variant">
            {activeStage === "UPLOADED"
              ? "Upload notes to get started."
              : activeStage === "TRANSCRIBING" || activeStage === "PROCESSING"
                ? "No documents are being processed right now."
                : activeStage === "READY_FOR_REVIEW"
                  ? "No transcribed documents yet."
                  : activeStage === "FAILED"
                    ? "No failed documents — nice!"
                    : "No exported documents yet."}
          </p>
          {activeStage === "UPLOADED" && (
            <button
              type="button"
              onClick={() => openUploadDrawer()}
              className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary shadow-sm transition-all hover:bg-primary-light"
            >
              Upload notes
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {filtered.map((doc) => (
            <WorkflowDocumentCard
              key={doc.id}
              doc={doc}
              stage={activeStage}
              menuRef={menuRef}
              menuOpen={menuFor === doc.id}
              onMenuToggle={(open) => setMenuFor(open ? doc.id : null)}
              deleting={deletingId === doc.id}
              onDelete={() => handleDelete(doc)}
              onOpen={() => router.push(`/documents/${doc.id}`)}
              onUpload={() =>
                openUploadDrawer({ documentId: doc.id, documentTitle: doc.title })
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}

function WorkflowDocumentCard({
  doc,
  stage,
  menuRef,
  menuOpen,
  onMenuToggle,
  deleting,
  onDelete,
  onOpen,
  onUpload,
}: {
  doc: LibraryDocument;
  stage: DocStatus;
  menuRef: React.RefObject<HTMLDivElement | null>;
  menuOpen: boolean;
  onMenuToggle: (open: boolean) => void;
  deleting: boolean;
  onDelete: () => void;
  onOpen: () => void;
  onUpload: () => void;
}) {
  const completedPages = doc.pages.filter((p) => p.status === "COMPLETED").length;
  const totalPages = doc.pages.length;
  const progress =
    totalPages > 0 ? Math.round((completedPages / totalPages) * 100) : 0;

  return (
    <div className="group flex flex-col gap-3 rounded-2xl border border-outline-variant bg-surface-container-lowest px-5 py-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md sm:flex-row sm:items-center sm:justify-between sm:px-6">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-w-0 flex-1 items-center gap-4 text-left"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-container text-on-primary-container">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden="true">
            <path d="M7 3h7l4 4v14H7z" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M14 3v4h4" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M9 13h6M9 16.5h6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <span className="min-w-0">
          <span className="block truncate font-semibold text-on-surface transition-colors group-hover:text-primary">
            {doc.title}
          </span>
          <span className="block text-sm text-on-surface-variant">
            {totalPages} page{totalPages === 1 ? "" : "s"}
            {stage === "READY_FOR_REVIEW" && completedPages > 0 && (
              <> · {completedPages} transcribed</>
            )}
            {stage === "UPLOADED" && doc.uploads.length > 0 && (
              <> · {doc.uploads.length} image{doc.uploads.length === 1 ? "" : "s"}</>
            )}
            {" · "}
            {formatRelative(doc.createdAt)}
          </span>
        </span>
      </button>

      <div className="flex shrink-0 items-center gap-3">
        {stage === "READY_FOR_REVIEW" && totalPages > 0 && (
          <div className="hidden w-20 md:block" title={`${progress}% transcribed`}>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-variant">
              <div className="h-1.5 rounded-full bg-primary transition-all" style={{ width: `${progress}%` }} />
            </div>
          </div>
        )}

        {stage === "UPLOADED" && (
          <button
            type="button"
            onClick={onOpen}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-sm font-semibold text-on-primary shadow-sm transition-all hover:bg-primary-light"
          >
            Transcribe
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="h-3.5 w-3.5" aria-hidden="true">
              <path d="M5 12h14m-6-6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        )}

        {(stage === "TRANSCRIBING" || stage === "PROCESSING") && (
          <div className="flex items-center gap-2 text-sm font-medium text-primary">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4 animate-spin">
              <circle cx="12" cy="12" r="10" stroke="currentColor" className="opacity-25" />
              <path d="M22 12a10 10 0 0 0-10-10" strokeLinecap="round" />
            </svg>
            Processing…
          </div>
        )}

        {stage === "READY_FOR_REVIEW" && (
          <button
            type="button"
            onClick={onOpen}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-sm font-semibold text-on-primary shadow-sm transition-all hover:bg-primary-light"
          >
            Review
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="h-3.5 w-3.5" aria-hidden="true">
              <path d="M5 12h14m-6-6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        )}

        {stage === "FAILED" && (
          <button
            type="button"
            onClick={onOpen}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-error px-3.5 py-2 text-sm font-semibold text-error transition-colors hover:bg-error-container"
          >
            View Error
          </button>
        )}

        {stage === "EXPORTED" && (
          <button
            type="button"
            onClick={onOpen}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-outline-variant px-3.5 py-2 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-dim"
          >
            View
          </button>
        )}

        {/* Context menu */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => onMenuToggle(!menuOpen)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label={`Actions for ${doc.title}`}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-dim hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true">
              <circle cx="5" cy="12" r="1.6" />
              <circle cx="12" cy="12" r="1.6" />
              <circle cx="19" cy="12" r="1.6" />
            </svg>
          </button>
          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-full z-30 mt-1 w-44 overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest py-1 shadow-lg"
            >
              <button
                type="button"
                role="menuitem"
                onClick={onOpen}
                className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm text-on-surface hover:bg-primary-container hover:text-on-primary-container"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
                  <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" strokeLinecap="round" strokeLinejoin="round" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
                View document
              </button>
              {stage === "UPLOADED" && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={onUpload}
                  className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm text-on-surface hover:bg-primary-container hover:text-on-primary-container"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
                    <path d="M12 16V4m0 0L7 9m5-5 5 5" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" strokeLinecap="round" />
                  </svg>
                  Upload more
                </button>
              )}
              <div className="my-1 border-t border-outline-variant" />
              <button
                type="button"
                role="menuitem"
                onClick={onDelete}
                disabled={deleting}
                className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm text-error hover:bg-error-container hover:text-on-error-container disabled:opacity-50"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
                  <path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m2 0v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                {deleting ? "Deleting…" : "Delete"}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function EmptyState() {
  const { openUploadDrawer } = useUploadDrawer();
  return (
    <div className="rounded-2xl border-2 border-dashed border-outline-variant bg-surface-container-lowest p-6 text-center sm:p-12">
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary-container text-on-primary-container">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-7 w-7" aria-hidden="true">
          <path d="M7 3h7l4 4v14H7z" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M14 3v4h4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M9 13h6M9 16.5h6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <h2 className="text-lg font-semibold text-on-surface">No documents yet</h2>
      <p className="mx-auto mb-6 mt-1 max-w-md text-sm text-on-surface-variant">
        Upload a photo of your handwritten notes and NoteScan will turn it into
        an editable, typed document.
      </p>

      <div className="mx-auto mb-8 grid max-w-lg grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          { step: "1", label: "Upload", detail: "Photo of your notes" },
          { step: "2", label: "Transcribe", detail: "AI reads your writing" },
          { step: "3", label: "Export", detail: "Save as .docx or .pdf" },
        ].map((s) => (
          <div key={s.step} className="rounded-xl border border-outline-variant bg-surface-container-lowest px-4 py-3 text-left">
            <span className="text-xs font-bold text-primary">{s.step}</span>
            <p className="text-sm font-semibold text-on-surface">{s.label}</p>
            <p className="text-xs text-on-surface-variant">{s.detail}</p>
          </div>
        ))}
      </div>

      <div className="flex w-full flex-col items-stretch justify-center gap-3 sm:flex-row">
        <button
          type="button"
          onClick={() => openUploadDrawer()}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary shadow-sm transition-all hover:bg-primary-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          Upload your first notes
        </button>
        <Link
          href="/account"
          className="inline-flex min-h-11 items-center justify-center rounded-xl border border-outline-variant px-5 py-2.5 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-dim"
        >
          View your plan
        </Link>
      </div>
    </div>
  );
}
