"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";

const CONVERSION_TYPES = [
  { id: "image-text", label: "Image → Text", enabled: true },
  { id: "image-docx", label: "Image → DOCX", enabled: true },
  { id: "pdf-word", label: "PDF → Word", enabled: false },
  { id: "smart", label: "Smart Summary", enabled: false },
] as const;

type ConversionTypeId = (typeof CONVERSION_TYPES)[number]["id"];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function ConvertPage() {
  const [selected, setSelected] = useState<ConversionTypeId>("image-text");
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const currentType = CONVERSION_TYPES.find((t) => t.id === selected)!;

  const totalSize = useMemo(
    () => files.reduce((sum, f) => sum + f.size, 0),
    [files]
  );

  function addFiles(list: FileList | File[]) {
    const incoming = Array.from(list).filter((f) =>
      /\.(jpe?g|png|heic|webp)$/i.test(f.name)
    );
    if (incoming.length === 0) return;
    setFiles((prev) => [...prev, ...incoming]);
    setPreviews((prev) => [
      ...prev,
      ...incoming.map((f) => URL.createObjectURL(f)),
    ]);
  }

  function clearAll() {
    setFiles([]);
    setPreviews((prev) => {
      prev.forEach((u) => URL.revokeObjectURL(u));
      return [];
    });
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="mb-8 text-center">
        <h1
          className="text-on-surface"
          style={{ fontSize: "clamp(1.75rem, 4vw, 2.5rem)", fontWeight: 700 }}
        >
          Smart Converter
        </h1>
        <p className="mx-auto mt-2 max-w-xl text-on-surface-variant">
          Upload a photo of your notes and choose the type of transformation you
          want. NoteScan will transcribe and structure the content with AI.
        </p>
      </div>

      <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 shadow-sm sm:p-8">
        <p className="mb-2 text-sm font-medium text-on-surface">
          Conversion type
        </p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {CONVERSION_TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              disabled={!t.enabled}
              onClick={() => setSelected(t.id)}
              className={`min-h-11 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                !t.enabled
                  ? "cursor-not-allowed border-outline-variant text-on-surface-variant/50 opacity-60"
                  : selected === t.id
                    ? "border-primary bg-primary text-on-primary"
                    : "border-outline-variant bg-surface text-on-surface-variant hover:border-primary hover:text-on-surface"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {!currentType.enabled && (
          <p className="mt-3 text-xs text-on-surface-variant">
            This conversion type is not available yet. Please choose an enabled
            option.
          </p>
        )}

        <div
          role="button"
          tabIndex={0}
          aria-label="Choose images to convert"
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (Array.from(e.dataTransfer.types).includes("Files")) {
              addFiles(e.dataTransfer.files);
            }
          }}
          className={`mt-6 flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
            isDragging
              ? "border-primary bg-primary-container/40"
              : "border-outline-variant bg-surface hover:border-primary hover:bg-primary-container/20"
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.heic,.webp"
            multiple
            className="hidden"
            onChange={(e) => addFiles(e.target.files ?? [])}
          />
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            className="h-10 w-10 text-primary"
            aria-hidden="true"
          >
            <path
              d="M12 16V4m0 0L7 9m5-5 5 5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"
              strokeLinecap="round"
            />
          </svg>
          <p className="typography-title-medium text-on-surface">
            Drag images here or click to select
          </p>
          <p className="typography-body-medium text-on-surface-variant">
            JPG, PNG, HEIC or WebP &middot; up to 15 MB each
          </p>
        </div>

        {files.length > 0 && (
          <div className="mt-6 rounded-xl border border-outline-variant bg-surface p-4">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-semibold text-on-surface">
                {files.length} file{files.length === 1 ? "" : "s"} ready ·{" "}
                {formatBytes(totalSize)}
              </p>
              <button
                type="button"
                onClick={clearAll}
                className="text-xs font-medium text-error hover:underline"
              >
                Clear all
              </button>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {files.map((file, i) => (
                <li
                  key={`${file.name}-${i}`}
                  className="flex items-center gap-3 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2"
                >
                  <img
                    src={previews[i]}
                    alt={`Preview ${i + 1}`}
                    className="h-12 w-10 shrink-0 rounded object-cover"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-on-surface">
                      {file.name}
                    </p>
                    <p className="text-[11px] text-on-surface-variant">
                      {formatBytes(file.size)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>

            <Link
              href="/register"
              className="mt-5 block min-h-11 rounded-lg bg-primary px-4 py-2.5 text-center text-sm font-semibold text-on-primary hover:bg-primary-light"
            >
              Convert with AI → Sign in
            </Link>
            <p className="mt-2 text-center text-xs text-on-surface-variant">
              You&apos;ll need a free account to transcribe and export your
              document.
            </p>
          </div>
        )}

        {files.length === 0 && (
          <div className="mt-6 rounded-xl border border-outline-variant bg-surface p-6 text-center">
            <p className="text-sm text-on-surface-variant">
              Your converted output will appear here once you add images.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
