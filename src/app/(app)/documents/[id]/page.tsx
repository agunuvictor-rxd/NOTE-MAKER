export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/server/auth";
import { prisma } from "@/server/db";
import { getSignedDownloadUrl } from "@/server/storage/client";
import { canExportDocx } from "@/lib/config";
import {
  DOC_STATUS_LABELS,
  DOC_STATUS_PILL_STYLES,
} from "@/lib/document-status";
import {
  DocumentActions,
} from "@/components/document-detail-actions";
import { DocumentPageViewer } from "@/components/document-page-viewer";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const session = await auth();
  const document = session?.userId
    ? await prisma.document.findFirst({
        where: { id, userId: session.userId },
        select: { title: true },
      })
    : null;

  return {
    title: document ? document.title : "Document",
    robots: { index: false, follow: false },
  };
}

type PageWithData = {
  id: string;
  order: number;
  imageKey: string;
  status: string;
  createdAt: Date;
  blocks: {
    id: string;
    order: number;
    type: string;
    content: string;
    isLowConfidence: boolean;
  }[];
  assets: { id: string; imageKey: string; isFullPageFallback: boolean }[];
};

async function getPageImageUrls(page: PageWithData): Promise<{
  mainUrl: string;
  assetUrls: string[];
}> {
  let mainUrl = "";
  try {
    mainUrl = await getSignedDownloadUrl(page.imageKey);
  } catch {
    mainUrl = "";
  }
  const assetUrls: string[] = [];
  for (const asset of page.assets) {
    try {
      assetUrls.push(await getSignedDownloadUrl(asset.imageKey));
    } catch {
      assetUrls.push("");
    }
  }
  return { mainUrl, assetUrls };
}

export default async function DocumentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.userId) notFound();

  const { id } = await params;
  const document = await prisma.document.findFirst({
    where: { id, userId: session.userId },
    include: {
      pages: {
        include: {
          blocks: { orderBy: { order: "asc" } },
          assets: { orderBy: { orderInPage: "asc" } },
        },
        orderBy: { order: "asc" },
      },
    },
  });

  if (!document) notFound();

  const user = await prisma.user.findUniqueOrThrow({
    where: { id: session.userId },
    select: { plan: true },
  });

  const pageImages = await Promise.all(
    document.pages.map((page) => getPageImageUrls(page))
  );

  const transcribedPages = document.pages.filter(
    (page) => page.status === "COMPLETED"
  ).length;
  const failedPages = document.pages.filter(
    (page) => page.status === "FAILED"
  ).length;
  const isReady = document.status === "READY_FOR_REVIEW";
  const isUploaded = document.status === "UPLOADED";
  const canDocx = canExportDocx(user.plan);

  const createdAt = new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
  }).format(document.createdAt);

  return (
    <div className="space-y-6">
      <Link
        href="/documents"
        className="group inline-flex w-fit items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-on-surface-variant transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="h-4 w-4 transition-transform group-hover:-translate-x-0.5"
          aria-hidden="true"
        >
          <path d="m15 18-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Back to documents
      </Link>

      <div className="relative overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 shadow-sm sm:p-7">
        <div className="pointer-events-none absolute -right-16 -top-20 h-44 w-44 rounded-full bg-primary/15 blur-2xl" aria-hidden="true" />
        <div className="relative flex flex-col gap-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="min-w-0 break-words text-2xl font-bold text-on-surface sm:text-3xl">
                {document.title}
              </h1>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                  DOC_STATUS_PILL_STYLES[document.status]
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" aria-hidden="true" />
                {DOC_STATUS_LABELS[document.status]}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-on-surface-variant">
              <span className="inline-flex items-center gap-1.5">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                Created {createdAt}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5" aria-hidden="true"><path d="M4 19.5V5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v16.5l-3.5-2-2 2-2-2-2 2-2-2z" strokeLinecap="round" strokeLinejoin="round" /></svg>
                {document.pages.length} page{document.pages.length === 1 ? "" : "s"}
              </span>
              {transcribedPages > 0 && (
                <span className="inline-flex items-center gap-1.5 text-success">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5" aria-hidden="true"><path d="m5 13 4 4L19 7" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  {transcribedPages} transcribed
                </span>
              )}
              {failedPages > 0 && (
                <span className="inline-flex items-center gap-1.5 text-error">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5" aria-hidden="true"><path d="M12 9v4m0 4h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  {failedPages} failed
                </span>
              )}
            </div>
          </div>

          <DocumentActions
            documentId={document.id}
            title={document.title}
            canDocx={canDocx}
            isUploaded={isUploaded}
            isReady={isReady}
          />
        </div>
      </div>

      {isUploaded && (
        <div className="flex items-center gap-3 rounded-2xl border border-primary-container bg-primary-container px-6 py-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-on-primary-container/10">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="h-5 w-5 text-on-primary-container"
              aria-hidden="true"
            >
              <path d="M12 16V4m0 0L7 9m5-5 5 5" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" strokeLinecap="round" />
            </svg>
          </span>
          <div>
            <p className="text-sm font-semibold text-on-primary-container">
              Your notes are uploaded and ready
            </p>
            <p className="text-xs text-on-primary-container/80">
              Click &ldquo;Transcribe&rdquo; when you&apos;re ready to turn them
              into a typed document.
            </p>
          </div>
        </div>
      )}

      {isReady && (
        <div className="flex items-start gap-3 rounded-2xl border border-primary-container bg-primary-container px-6 py-4">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="mt-0.5 h-5 w-5 shrink-0 text-on-primary-container"
            aria-hidden="true"
          >
            <path d="M12 22s8-3.5 8-10V5l-8-3-8 3v7c0 6.5 8 10 8 10z" strokeLinecap="round" strokeLinejoin="round" />
            <path d="m9 12 2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div>
            <p className="text-sm font-semibold text-on-primary-container">
              Your notes are ready
            </p>
            <p className="text-sm text-on-primary-container/90">
              Review each page below, then export your document as PDF or DOCX.
            </p>
          </div>
        </div>
      )}

      <DocumentPageViewer
        pages={document.pages.map((p) => ({
          id: p.id,
          order: p.order,
          status: p.status,
          errorMessage: p.errorMessage,
          blocks: p.blocks.map((b) => ({
            id: b.id,
            order: b.order,
            type: b.type,
            content: b.content,
            isLowConfidence: b.isLowConfidence,
          })),
          assets: p.assets.map((a) => ({
            id: a.id,
            imageKey: a.imageKey,
            isFullPageFallback: a.isFullPageFallback,
          })),
        }))}
        pageImages={pageImages}
        docStatus={document.status}
        title={document.title}
        documentId={document.id}
        canDocx={canDocx}
      />
    </div>
  );
}
