import type { PageStatus } from "@prisma/client";

export const PAGE_STATUS_LABELS: Record<PageStatus, string> = {
  QUEUED: "Queued",
  PROCESSING: "Transcribing",
  COMPLETED: "Transcribed",
  FAILED: "Failed",
};

export const PAGE_STATUS_PILL_STYLES: Record<PageStatus, string> = {
  QUEUED: "bg-surface-dim text-on-surface-variant",
  PROCESSING: "bg-tertiary-container text-on-tertiary-container",
  COMPLETED: "bg-green-100 text-green-700",
  FAILED: "bg-error-container text-on-error-container",
};
