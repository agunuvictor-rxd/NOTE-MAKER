"use client";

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
