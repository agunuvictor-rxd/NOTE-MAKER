import type { DocStatus, UploadStatus } from "@prisma/client";

export const DOC_STATUS_LABELS: Record<DocStatus, string> = {
  UPLOADED: "Uploaded",
  TRANSCRIBING: "Transcribing",
  PROCESSING: "Processing",
  READY_FOR_REVIEW: "Ready to review",
  EXPORTED: "Exported",
  FAILED: "Failed",
};

export const DOC_STATUS_PILL_STYLES: Record<DocStatus, string> = {
  UPLOADED: "bg-surface-dim text-on-surface-variant",
  TRANSCRIBING: "bg-tertiary-container text-on-tertiary-container",
  PROCESSING: "bg-tertiary-container text-on-tertiary-container",
  READY_FOR_REVIEW: "bg-primary-container text-on-primary-container",
  EXPORTED: "bg-secondary-container text-on-secondary-container",
  FAILED: "bg-error-container text-on-error-container",
};

export const UPLOAD_STATUS_LABELS: Record<UploadStatus, string> = {
  PENDING: "Pending",
  COMPLETE: "Uploaded",
  FAILED: "Failed",
};

export const UPLOAD_STATUS_PILL_STYLES: Record<UploadStatus, string> = {
  PENDING: "bg-surface-dim text-on-surface-variant",
  COMPLETE: "bg-green-100 text-green-700",
  FAILED: "bg-error-container text-on-error-container",
};
