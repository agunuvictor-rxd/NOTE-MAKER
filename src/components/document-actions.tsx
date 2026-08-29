"use client";

import { useRouter } from "next/navigation";
import { useUploadDrawer } from "@/components/upload-drawer";

const VARIANT_CLASSES: Record<"primary" | "inverse", string> = {
  primary:
    "min-h-11 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary hover:bg-primary-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
  inverse:
    "min-h-11 rounded-lg bg-on-primary px-4 py-2.5 text-center text-sm font-semibold text-primary hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
};

export function OpenUploadButton({
  label = "New Upload",
  variant = "primary",
  className = "",
}: {
  label?: string;
  variant?: "primary" | "inverse";
  className?: string;
}) {
  const { openUploadDrawer } = useUploadDrawer();
  return (
    <button
      type="button"
      onClick={() => openUploadDrawer()}
      className={`${VARIANT_CLASSES[variant]} ${className}`}
    >
      {label}
    </button>
  );
}

export function DocumentActionButton({
  documentId,
  hasUploadedNotes,
}: {
  documentId: string;
  hasUploadedNotes: boolean;
}) {
  const router = useRouter();
  const { openUploadDrawer } = useUploadDrawer();

  if (hasUploadedNotes) {
    return (
      <button
        type="button"
        onClick={() => router.push(`/documents/${documentId}`)}
        className="min-h-11 rounded-md border border-primary px-3 py-2 text-sm font-semibold text-primary hover:bg-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        Continue
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => openUploadDrawer()}
      className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:text-primary-light hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      Upload notes
    </button>
  );
}
