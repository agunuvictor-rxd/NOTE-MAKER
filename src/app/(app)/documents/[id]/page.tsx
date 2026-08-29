export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { auth } from "@/server/auth";
import { prisma } from "@/server/db";
import { getSignedDownloadUrl } from "@/server/storage/client";
import { canExportDocx } from "@/lib/config";
import {
  DOC_STATUS_LABELS,
  DOC_STATUS_PILL_STYLES,
} from "@/lib/document-status";
import { PAGE_STATUS_LABELS, PAGE_STATUS_PILL_STYLES } from "@/lib/page-status";
import {
  DeleteDocumentButton,
  ExportButtons,
  RefreshButton,
  RetryPageButton,
  UploadMoreButton,
} from "@/components/document-detail-actions";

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
  const isProcessing = document.status === "PROCESSING";
  const canDocx = canExportDocx(user.plan);

  const createdAt = new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
  }).format(document.createdAt);

  return (
    <div className="space-y-6">
      <Link
        href="/documents"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:text-primary-light hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="h-4 w-4"
          aria-hidden="true"
        >
          <path d="m15 18-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Back to documents
      </Link>

      <div className="flex flex-col justify-between gap-4 rounded-xl border border-outline-variant bg-surface-container-lowest p-6 shadow-sm sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="min-w-0 break-words text-2xl font-bold text-on-surface sm:text-3xl">
              {document.title}
            </h1>
            <span
              className={`rounded-full px-3 py-1 text-xs font-medium ${
                DOC_STATUS_PILL_STYLES[document.status]
              }`}
            >
              {DOC_STATUS_LABELS[document.status]}
            </span>
          </div>
          <p className="mt-1 text-sm text-on-surface-variant">
            Created {createdAt} &middot; {document.pages.length} pages
            {transcribedPages > 0 &&
              ` &middot; ${transcribedPages} transcribed`}
            {failedPages > 0 && ` &middot; ${failedPages} failed`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <UploadMoreButton
            documentId={document.id}
            documentTitle={document.title}
          />
          <ExportButtons
            documentId={document.id}
            title={document.title}
            canDocx={canDocx}
            disabled={!isReady}
          />
          <DeleteDocumentButton documentId={document.id} />
        </div>
      </div>

      {isProcessing && (
        <div className="flex flex-col items-stretch justify-between gap-4 rounded-xl border border-tertiary-container bg-tertiary-container px-6 py-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="h-6 w-6 shrink-0 animate-spin text-on-tertiary-container"
              aria-hidden="true"
            >
              <circle
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                className="opacity-25"
              />
              <path d="M22 12a10 10 0 0 0-10-10" strokeLinecap="round" />
            </svg>
            <p className="text-sm text-on-tertiary-container">
              We&apos;re transcribing your notes. This usually takes a few
              minutes &mdash; refresh to check progress.
            </p>
          </div>
          <RefreshButton />
        </div>
      )}

      {isReady && (
        <div className="rounded-xl border border-primary-container bg-primary-container px-6 py-4">
          <p className="text-sm text-on-primary-container">
            Your notes are ready. Review each page below, then export your
            document as PDF or DOCX.
          </p>
        </div>
      )}

      {document.pages.map((page, index) => {
        const image = pageImages[index];
        const isFailed = page.status === "FAILED";
        const isDone = page.status === "COMPLETED";
        return (
          <div
            key={page.id}
            className="overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest shadow-sm"
          >
            <div className="flex flex-col gap-4 border-b border-outline-variant px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-semibold text-on-surface">
                  Page {page.order}
                </h2>
                <p className="text-xs text-on-surface-variant">
                  {PAGE_STATUS_LABELS[page.status]}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    PAGE_STATUS_PILL_STYLES[page.status]
                  }`}
                >
                  {PAGE_STATUS_LABELS[page.status]}
                </span>
                {isFailed && <RetryPageButton pageId={page.id} />}
              </div>
            </div>

            <div className="grid gap-6 p-6 lg:grid-cols-[13.75rem_1fr]">
              <div className="relative aspect-[3/4] w-full overflow-hidden rounded-lg border border-outline-variant bg-surface-dim">
                {image.mainUrl ? (
                  <Image
                    src={image.mainUrl}
                    alt={`Page ${page.order} original`}
                    fill
                    sizes="(max-width: 1024px) 100vw, 220px"
                    unoptimized
                    className="object-contain"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-on-surface-variant">
                    Preview unavailable
                  </div>
                )}
              </div>

              <div className="min-w-0 space-y-4">
                {isFailed && (
                  <p className="rounded-lg border border-error bg-error-container px-4 py-3 text-sm text-on-error-container">
                    Transcription failed for this page. You can retry it below
                    (up to 3 times per 24 hours), or remove and re-upload the
                    image.
                  </p>
                )}

                {!isFailed && page.blocks.length === 0 && (
                  <p className="text-sm text-on-surface-variant">
                    {page.status === "PROCESSING"
                      ? "Transcribing this page…"
                      : "No text has been transcribed for this page yet."}
                  </p>
                )}

                {page.blocks.length > 0 && (
                  <div className="space-y-3">
                    {page.blocks.map((block) => (
                      <div
                        key={block.id}
                        className={
                          block.isLowConfidence
                            ? "border-l-2 border-error pl-3"
                            : "pl-3"
                        }
                      >
                        {block.type === "HEADING" ? (
                          <h3 className="font-semibold text-on-surface">
                            {block.content}
                          </h3>
                        ) : block.type === "LIST_ITEM" ? (
                          <p className="flex gap-2 text-sm text-on-surface-variant">
                            <span aria-hidden="true">•</span>
                            <span>{block.content}</span>
                          </p>
                        ) : (
                          <p className="text-sm text-on-surface-variant">
                            {block.content}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {isDone && page.assets.length > 0 && (
                  <div className="space-y-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                      Embedded diagrams &amp; tables
                    </p>
                    <div className="flex flex-wrap gap-3">
                      {page.assets.map((asset, assetIndex) =>
                        image.assetUrls[assetIndex] ? (
                          <div
                            key={asset.id}
                            className="relative aspect-square w-32 overflow-hidden rounded-lg border border-outline-variant bg-surface-dim sm:w-40"
                          >
                            <Image
                              src={image.assetUrls[assetIndex]}
                              alt={`Embedded image from page ${page.order}`}
                              fill
                              sizes="160px"
                              unoptimized
                              className="object-contain"
                            />
                          </div>
                        ) : null
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
