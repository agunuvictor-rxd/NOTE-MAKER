import Link from "next/link";
import { prisma } from "@/server/db";
import type { DocStatus } from "@prisma/client";
import {
  DOC_STATUS_LABELS,
  DOC_STATUS_PILL_STYLES,
} from "@/lib/document-status";
import { DocumentActionButton, OpenUploadButton } from "@/components/document-actions";

type DocumentWithPages = {
  id: string;
  title: string;
  status: DocStatus;
  createdAt: Date;
  pages: { id: string; status: string }[];
  uploads: { id: string }[];
};

export async function DocumentList({ userId }: { userId: string }) {
  const documents: DocumentWithPages[] = await prisma.document.findMany({
    where: { userId },
    include: {
      pages: { select: { id: true, status: true } },
      uploads: { select: { id: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  if (documents.length === 0) {
    return (
      <div className="rounded-xl border-2 border-dashed border-outline-variant bg-surface-container-lowest p-6 text-center sm:p-12">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary-container text-on-primary-container">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-7 w-7" aria-hidden="true">
            <path d="M7 3h7l4 4v14H7z" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M14 3v4h4" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M9 13h6M9 16.5h6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <h2 className="text-lg font-semibold text-on-surface">
          No documents yet
        </h2>
        <p className="mx-auto mb-6 mt-1 max-w-md text-sm text-on-surface-variant">
          Upload a photo of your handwritten notes and NoteScan will turn it
          into an editable, typed document.
        </p>

        <div className="mx-auto mb-8 grid max-w-lg grid-cols-1 gap-3 sm:grid-cols-3">
          {[
            { step: "1", label: "Upload", detail: "Photo of your notes" },
            { step: "2", label: "Transcribe", detail: "AI reads your writing" },
            { step: "3", label: "Export", detail: "Save as .docx or .pdf" },
          ].map((s) => (
            <div key={s.step} className="rounded-lg border border-outline-variant bg-surface-container-lowest px-4 py-3 text-left">
              <span className="text-xs font-bold text-primary">{s.step}</span>
              <p className="text-sm font-semibold text-on-surface">{s.label}</p>
              <p className="text-xs text-on-surface-variant">{s.detail}</p>
            </div>
          ))}
        </div>

        <div className="flex w-full flex-col items-stretch justify-center gap-3 sm:flex-row">
          <OpenUploadButton label="Upload your first notes" className="px-5" />
          <Link
            href="/account"
            className="min-h-11 rounded-lg border border-outline-variant px-5 py-2.5 text-center text-sm font-semibold text-on-surface hover:bg-surface-dim"
          >
            View your plan
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 auto-rows-fr gap-3">
      {documents.map((doc) => {
        const completedPages = doc.pages.filter(
          (p) => p.status === "COMPLETED"
        ).length;
        return (
          <div
            key={doc.id}
            className="flex flex-col gap-3 rounded-xl border border-outline-variant bg-surface-container-lowest px-4 py-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:px-6"
          >
            <div className="min-w-0">
              <h3 className="font-semibold text-on-surface">{doc.title}</h3>
              <p className="text-sm text-on-surface-variant">
                {doc.pages.length} pages &middot; {completedPages} transcribed
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 sm:ml-4 sm:justify-end">
              <span
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  DOC_STATUS_PILL_STYLES[doc.status]
                }`}
              >
                {DOC_STATUS_LABELS[doc.status]}
              </span>
              <DocumentActionButton
                documentId={doc.id}
                hasUploadedNotes={doc.uploads.length > 0}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
