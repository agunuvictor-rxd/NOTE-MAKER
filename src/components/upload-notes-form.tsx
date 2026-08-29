"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";

const ACCEPTED_EXTENSIONS = ["jpg", "jpeg", "png", "heic", "webp"];
const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024;
const MAX_BATCH_SIZE = 20;

type UploadItem = {
  id: string;
  file: File;
  previewUrl: string;
};

type Rejection = {
  name: string;
  reason: string;
};

let nextId = 0;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getExtension(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return dot === -1 ? "" : fileName.slice(dot + 1).toLowerCase();
}

function Spinner({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={`animate-spin ${className}`}
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="3"
        className="opacity-25"
      />
      <path
        d="M22 12a10 10 0 0 0-10-10"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function UploadNotesForm({
  onClose,
  onUploadingChange,
  targetDocumentId,
  targetDocumentTitle,
}: {
  onClose?: () => void;
  onUploadingChange?: (uploading: boolean) => void;
  targetDocumentId?: string;
  targetDocumentTitle?: string;
}) {
  const router = useRouter();
  const isAppend = Boolean(targetDocumentId);
  const [title, setTitle] = useState("");
  const [items, setItems] = useState<UploadItem[]>([]);
  const [rejections, setRejections] = useState<Rejection[]>([]);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);
  const [successDocumentId, setSuccessDocumentId] = useState<string | null>(
    null
  );
  const inputRef = useRef<HTMLInputElement>(null);
  const dragIndexRef = useRef<number | null>(null);
  const previewUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    const urls = previewUrlsRef.current;
    return () => {
      for (const url of urls) URL.revokeObjectURL(url);
    };
  }, []);

  function addFiles(fileList: FileList | File[]) {
    if (uploading) return;
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    setFormError(null);
    const remaining = MAX_BATCH_SIZE - items.length;
    const accepted: UploadItem[] = [];
    const rejected: Rejection[] = [];

    for (const file of incoming) {
      if (accepted.length >= remaining) {
        rejected.push({
          name: file.name,
          reason: `Batch limit of ${MAX_BATCH_SIZE} images reached.`,
        });
        continue;
      }
      const ext = getExtension(file.name);
      if (!ACCEPTED_EXTENSIONS.includes(ext)) {
        rejected.push({
          name: file.name,
          reason: "Unsupported format. Use JPG, PNG, HEIC or WebP.",
        });
        continue;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        rejected.push({
          name: file.name,
          reason: "Exceeds the 15 MB per-image limit.",
        });
        continue;
      }
      accepted.push({
        id: `upload-${nextId++}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }

    if (accepted.length > 0) {
      previewUrlsRef.current.push(...accepted.map((item) => item.previewUrl));
      setItems((prev) => [...prev, ...accepted]);
    }
    if (rejected.length > 0) {
      setRejections((prev) => [...prev, ...rejected]);
    }
  }

  function removeItem(id: string) {
    const target = items.find((item) => item.id === id);
    if (target) URL.revokeObjectURL(target.previewUrl);
    setItems((prev) => prev.filter((item) => item.id !== id));
  }

  function reorder(from: number, to: number) {
    if (from === to) return;
    setItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  }

  function handleFileInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    addFiles(e.target.files ?? []);
    e.target.value = "";
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDraggingOver(false);
    if (Array.from(e.dataTransfer.types).includes("Files")) {
      addFiles(e.dataTransfer.files);
    }
  }

  function handleDragOver(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    if (Array.from(e.dataTransfer.types).includes("Files")) {
      setIsDraggingOver(true);
    }
  }

  function handleDragLeave(e: React.DragEvent<HTMLDivElement>) {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDraggingOver(false);
  }

  function handleItemDragStart(e: React.DragEvent<HTMLLIElement>, index: number) {
    dragIndexRef.current = index;
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(index));
  }

  function handleItemDragEnter(e: React.DragEvent<HTMLLIElement>, index: number) {
    e.preventDefault();
    const from = dragIndexRef.current;
    if (from !== null && from !== index) {
      reorder(from, index);
      dragIndexRef.current = index;
    }
  }

  function handleItemDragOver(e: React.DragEvent<HTMLLIElement>) {
    e.preventDefault();
  }

  function handleItemDrop(e: React.DragEvent<HTMLLIElement>) {
    e.preventDefault();
    dragIndexRef.current = null;
  }

  function handleItemDragEnd() {
    dragIndexRef.current = null;
  }

  function resetForm() {
    for (const item of items) URL.revokeObjectURL(item.previewUrl);
    previewUrlsRef.current = [];
    setItems([]);
    setRejections([]);
    setTitle("");
    setProgress(0);
    setFormError(null);
    setSuccessDocumentId(null);
  }

  function handleDone() {
    resetForm();
    if (onClose) {
      onClose();
    } else {
      router.push("/documents");
    }
  }

  function handleViewNotes() {
    const id = successDocumentId;
    resetForm();
    if (onClose) onClose();
    if (id) {
      router.push(`/documents/${id}`);
    } else {
      router.push("/documents");
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (uploading || items.length === 0 || (!isAppend && !title.trim())) return;

    setUploading(true);
    setProgress(0);
    setFormError(null);
    onUploadingChange?.(true);

    const formData = new FormData();
    if (!isAppend) formData.append("title", title.trim());
    items.forEach((item) => formData.append("files", item.file, item.file.name));

    const xhr = new XMLHttpRequest();
    xhr.open(
      "POST",
      targetDocumentId ? `/api/documents/${targetDocumentId}/uploads` : "/api/documents"
    );

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        setProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        let documentId: string | null = null;
        try {
          const data = JSON.parse(xhr.responseText) as {
            documentId?: string;
          };
          documentId = data.documentId ?? null;
        } catch {
          // Malformed response body; still treat the upload as successful.
        }
        setProgress(100);
        setUploading(false);
        onUploadingChange?.(false);
        setSuccessDocumentId(targetDocumentId ?? documentId);
        return;
      }
      let message = "Upload failed. Please try again.";
      try {
        const data = JSON.parse(xhr.responseText) as { error?: string };
        if (data.error) message = data.error;
      } catch {
        // Malformed response body; keep the generic message.
      }
      setFormError(message);
      setUploading(false);
      onUploadingChange?.(false);
    };

    xhr.onerror = () => {
      setFormError("Upload failed. Check your connection and try again.");
      setUploading(false);
      onUploadingChange?.(false);
    };

    xhr.send(formData);
  }

  const currentFileNumber =
    items.length > 0
      ? Math.min(items.length, Math.max(1, Math.ceil((progress / 100) * items.length)))
      : 0;

  if (successDocumentId !== null) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-8 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-green-100 text-green-700">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            className="h-8 w-8"
            aria-hidden="true"
          >
            <path d="m5 13 4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <h3 className="typography-title-medium text-on-surface">
          {isAppend ? "Notes added!" : "Upload complete!"}
        </h3>
        <p className="typography-body-medium text-on-surface-variant">
          {isAppend && targetDocumentTitle ? (
            <>
              The notes were added to &ldquo;{targetDocumentTitle}&rdquo; and
              are now being transcribed. This usually takes a few minutes
              &mdash; you can leave this window and check back anytime.
            </>
          ) : (
            <>
              Your notes have been uploaded and are now being transcribed. This
              usually takes a few minutes &mdash; you can leave this window and
              check back anytime.
            </>
          )}
        </p>
        <div className="mt-2 w-full space-y-3">
          <button
            type="button"
            onClick={handleViewNotes}
            className="typography-label-large w-full rounded-lg bg-primary px-4 py-3 text-on-primary hover:bg-primary-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {isAppend ? "View book" : "View my notes"}
          </button>
          <button
            type="button"
            onClick={handleDone}
            className="typography-label-large w-full rounded-lg border border-outline-variant bg-surface-container px-4 py-3 text-on-surface hover:bg-surface-dim focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Done
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-8" noValidate>
      {!isAppend && (
        <div>
          <label
            htmlFor="title"
            className="typography-body-medium mb-2 block text-on-surface-variant"
          >
            Document Title
          </label>
          <input
            id="title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Biology Lecture Notes"
            disabled={uploading}
            className="typography-body-medium w-full min-h-11 rounded-lg border border-outline-variant bg-surface-container-lowest px-4 py-2 text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-50"
          />
        </div>
      )}

      <div>
        <span className="typography-body-medium mb-2 block text-on-surface-variant">
          Images
        </span>
        <div
          role="button"
          tabIndex={0}
          aria-label="Choose images to upload"
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
            isDraggingOver
              ? "border-primary bg-primary-container/40"
              : "border-outline-variant bg-surface-container-lowest hover:border-primary hover:bg-primary-container/20"
          } ${uploading ? "pointer-events-none opacity-60" : ""}`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.heic,.webp"
            multiple
            className="hidden"
            disabled={uploading}
            onChange={handleFileInputChange}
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
            JPG, PNG, HEIC or WebP &middot; up to 15 MB each &middot; max{" "}
            {MAX_BATCH_SIZE} images
          </p>
        </div>
      </div>

      {rejections.length > 0 && (
        <div
          role="alert"
          className="rounded-lg border border-error bg-error-container px-4 py-3"
        >
          <p className="typography-title-small text-on-error-container">
            Some files were not added
          </p>
          <ul className="mt-2 space-y-1">
            {rejections.map((rejection, index) => (
              <li
                key={`${rejection.name}-${index}`}
                className="typography-body-medium text-on-error-container/90"
              >
                {rejection.name} — {rejection.reason}
              </li>
            ))}
          </ul>
        </div>
      )}

      {items.length > 0 && (
        <div>
          <div className="mb-3 flex items-center justify-between">
            <p className="typography-title-small text-on-surface">
              {items.length} image{items.length === 1 ? "" : "s"} ready
            </p>
            {items.length > 1 && (
              <p className="typography-body-small text-on-surface-variant">
                Drag to reorder pages
              </p>
            )}
          </div>
          <ol className="space-y-3">
            {items.map((item, index) => (
              <li
                key={item.id}
                draggable={!uploading}
                onDragStart={(e) => handleItemDragStart(e, index)}
                onDragEnter={(e) => handleItemDragEnter(e, index)}
                onDragOver={handleItemDragOver}
                onDrop={handleItemDrop}
                onDragEnd={handleItemDragEnd}
                className="flex items-center gap-4 rounded-xl border border-outline-variant bg-surface-container-lowest px-4 py-3"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="h-5 w-5 shrink-0 cursor-grab text-on-surface-variant active:cursor-grabbing"
                  aria-label="Drag to reorder"
                  role="img"
                >
                  <circle cx="9" cy="6" r="1.5" />
                  <circle cx="15" cy="6" r="1.5" />
                  <circle cx="9" cy="12" r="1.5" />
                  <circle cx="15" cy="12" r="1.5" />
                  <circle cx="9" cy="18" r="1.5" />
                  <circle cx="15" cy="18" r="1.5" />
                </svg>
                <Image
                  src={item.previewUrl}
                  alt={`Page ${index + 1} preview`}
                  width={48}
                  height={64}
                  unoptimized
                  className="h-16 w-12 shrink-0 rounded-md border border-outline-variant object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="typography-title-small truncate text-on-surface">
                    {item.file.name}
                  </p>
                  <p className="typography-body-small text-on-surface-variant">
                    Page {index + 1} &middot; {formatBytes(item.file.size)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => removeItem(item.id)}
                  disabled={uploading}
                  aria-label={`Remove ${item.file.name}`}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-on-surface-variant hover:bg-error-container hover:text-on-error-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    className="h-5 w-5"
                    aria-hidden="true"
                  >
                    <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" />
                  </svg>
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}

      {uploading && (
        <div aria-live="polite">
          <div className="mb-2 flex items-center justify-between">
            <p className="typography-body-medium text-on-surface">
              Uploading image {currentFileNumber} of {items.length}…
            </p>
            <p className="typography-body-medium text-on-surface-variant">
              {progress}%
            </p>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-primary-container">
            <div
              className="h-2 rounded-full bg-primary transition-[width]"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="typography-body-small mt-2 text-on-surface-variant">
            Please keep this window open while your notes upload.
          </p>
        </div>
      )}

      {formError && (
        <div
          role="alert"
          className="typography-body-medium rounded-lg border border-error bg-error-container px-4 py-3 text-on-error-container"
        >
          {formError}
        </div>
      )}

      <button
        type="submit"
        disabled={uploading || items.length === 0 || (!isAppend && !title.trim())}
        className="typography-label-large flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 text-on-primary hover:bg-primary-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
      >
        {uploading ? (
          <>
            <Spinner />
            Uploading image {currentFileNumber} of {items.length}…
          </>
        ) : items.length > 0 ? (
          isAppend ? "Add to book" : "Upload notes"
        ) : (
          "Upload & Transcribe"
        )}
      </button>
    </form>
  );
}
