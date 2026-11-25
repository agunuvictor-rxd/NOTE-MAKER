import { prisma } from "@/server/db";
import { getOrSet, cacheKeys } from "@/server/cache";
import { CACHE_DOCLIST_TTL_MS, CACHE_DOCUMENT_TTL_MS } from "@/lib/config";
import type { DocStatus, BlockType } from "@prisma/client";

/**
 * JSON-serializable document-list item for the SSR documents page. Dates are
 * returned as ISO strings (the cache round-trips values through JSON; see
 * src/server/cache). Structurally matches the client LibraryDocument type.
 */
export interface DocumentListDocument {
  id: string;
  title: string;
  status: DocStatus;
  createdAt: string;
  pages: { id: string; status: string }[];
  uploads: { id: string }[];
}

export type DocumentList = DocumentListDocument[];

/**
 * Read-through cached document list for a user (CACHE_DOCLIST_TTL_MS). Used by
 * the SSR documents page; invalidated via invalidateUserCaches on document
 * create/delete, upload, and transcribe status changes.
 */
export async function getUserDocumentList(
  userId: string
): Promise<DocumentList> {
  return getOrSet(
    cacheKeys.doclist(userId),
    CACHE_DOCLIST_TTL_MS,
    async () => {
      const documents = await prisma.document.findMany({
        where: { userId },
        include: {
          pages: { select: { id: true, status: true } },
          uploads: { select: { id: true } },
        },
        orderBy: { createdAt: "desc" },
      });
      return documents.map((doc) => ({
        id: doc.id,
        title: doc.title,
        status: doc.status,
        createdAt: doc.createdAt.toISOString(),
        pages: doc.pages,
        uploads: doc.uploads,
      }));
    }
  );
}

export interface ExportDocumentBlock {
  order: number;
  type: BlockType;
  content: string;
}

export interface ExportDocumentPage {
  id: string;
  order: number;
  blocks: ExportDocumentBlock[];
  assets: {
    id: string;
    imageKey: string;
    isFullPageFallback: boolean;
    positionX: number;
    positionY: number;
    width: number;
    height: number;
    orderInPage: number;
  }[];
}

/** JSON-serializable document read consumed by the export route. */
export interface ExportDocument {
  id: string;
  title: string;
  status: DocStatus;
  pages: ExportDocumentPage[];
}

/**
 * Read-through cached document fetch for the export route
 * (CACHE_DOCUMENT_TTL_MS). Blocks and assets only change when transcription
 * runs, so between transcriptions the stored read is stable. Invalidated by
 * invalidateUserCaches on transcribe status changes, force re-runs, and every
 * completed page write. Returns null (uncached) when the document does not
 * exist or belongs to another user.
 */
export async function getDocumentForExport(
  userId: string,
  documentId: string
): Promise<ExportDocument | null> {
  return getOrSet(
    cacheKeys.document(userId, documentId),
    CACHE_DOCUMENT_TTL_MS,
    async () => {
      const document = await prisma.document.findFirst({
        where: { id: documentId, userId },
        select: {
          id: true,
          title: true,
          status: true,
          pages: {
            select: {
              id: true,
              order: true,
              blocks: {
                select: { order: true, type: true, content: true },
                orderBy: { order: "asc" },
              },
              assets: {
                select: {
                  id: true,
                  imageKey: true,
                  isFullPageFallback: true,
                  positionX: true,
                  positionY: true,
                  width: true,
                  height: true,
                  orderInPage: true,
                },
                orderBy: { orderInPage: "asc" },
              },
            },
            orderBy: { order: "asc" },
          },
        },
      });
      return document;
    }
  );
}