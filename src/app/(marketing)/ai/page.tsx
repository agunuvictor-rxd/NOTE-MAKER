"use client";

import { useRef, useState } from "react";
import Link from "next/link";

const MODES = [
  { id: "ocr", label: "OCR from photos", enabled: true },
  { id: "summary", label: "Smart summary", enabled: false },
  { id: "mindmap", label: "Mind map / Outline", enabled: false },
  { id: "flashcards", label: "Study flashcards", enabled: false },
] as const;

type ModeId = (typeof MODES)[number]["id"];

export default function AiCenterPage() {
  const [mode, setMode] = useState<ModeId>("ocr");
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const currentMode = MODES.find((m) => m.id === mode)!;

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
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="mb-8 text-center">
        <h1
          className="text-on-surface"
          style={{ fontSize: "clamp(1.75rem, 4vw, 2.5rem)", fontWeight: 700 }}
        >
          AI Center for your notes
        </h1>
        <p className="mx-auto mt-2 max-w-2xl text-on-surface-variant">
          Upload photos of your handwritten notes and let NoteScan turn them
          into clean, structured text — ready to export as .docx or .pdf.
        </p>
      </div>

      <div className="mb-8 flex flex-wrap justify-center gap-2">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            disabled={!m.enabled}
            onClick={() => setMode(m.id)}
            className={`min-h-11 rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
              !m.enabled
                ? "cursor-not-allowed border-outline-variant text-on-surface-variant/50 opacity-60"
                : mode === m.id
                  ? "border-primary bg-primary text-on-primary"
                  : "border-outline-variant bg-surface text-on-surface-variant hover:border-primary hover:text-on-surface"
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 shadow-sm">
          <h2 className="typography-title-medium mb-1 text-on-surface">
            {currentMode.label}
          </h2>
          <p className="mb-4 text-sm text-on-surface-variant">
            Upload handwritten note images (JPG/PNG/WebP, up to 15 MB each).
          </p>

          <div
            role="button"
            tabIndex={0}
            aria-label="Upload handwritten note images"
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
            className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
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
              Drop images here or browse
            </p>
            <p className="typography-body-medium text-on-surface-variant">
              JPG, PNG, HEIC or WebP &middot; up to 15 MB each
            </p>
          </div>

          {files.length > 0 && (
            <div className="mt-5 rounded-xl border border-outline-variant bg-surface p-4">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-sm font-semibold text-on-surface">
                  {files.length} image{files.length === 1 ? "" : "s"} selected
                </p>
                <button
                  type="button"
                  onClick={clearAll}
                  className="text-xs font-medium text-error hover:underline"
                >
                  Clear
                </button>
              </div>
              <ul className="grid gap-3 sm:grid-cols-2">
                {files.map((file, i) => (
                  <li
                    key={`${file.name}-${i}`}
                    className="flex items-center gap-3 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2"
                  >
                    <img
                      src={previews[i]}
                      alt={`Page ${i + 1}`}
                      className="h-12 w-10 shrink-0 rounded object-cover"
                    />
                    <span className="min-w-0 truncate text-xs font-medium text-on-surface">
                      {file.name}
                    </span>
                  </li>
                ))}
              </ul>
              <Link
                href="/register"
                className="mt-4 block min-h-11 rounded-lg bg-primary px-4 py-2.5 text-center text-sm font-semibold text-on-primary hover:bg-primary-light"
              >
                Process with OCR + AI → Sign in
              </Link>
            </div>
          )}

          {files.length === 0 && !currentMode.enabled && (
            <p className="mt-4 rounded-lg border border-outline-variant bg-surface px-4 py-3 text-sm text-on-surface-variant">
              This AI mode is coming soon.
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 shadow-sm">
          <h2 className="typography-title-medium mb-1 text-on-surface">
            AI Result
          </h2>
          <p className="mb-4 text-sm text-on-surface-variant">
            Here you&apos;ll see the clean, structured text extracted from your
            note photos.
          </p>
          <div className="rounded-xl border border-dashed border-outline-variant bg-surface p-6 text-sm text-on-surface-variant">
            {files.length === 0 ? (
              "Add some images on the left to transcribe."
            ) : (
              <Link href="/register" className="font-medium text-primary hover:underline">
                Sign in to transcribe and export your notes.
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
