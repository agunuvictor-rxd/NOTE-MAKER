"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";

const ACCEPTED_EXTENSIONS = ["jpg", "jpeg", "png", "heic", "webp"];
const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024;
const MAX_BATCH_SIZE = 20;

type Orientation = {
  // Normalized cumulative rotation in degrees: 0 | 90 | 180 | 270
  rotation: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
};

type UploadItem = {
  id: string;
  file: File;
  previewUrl: string;
  orientation: Orientation;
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

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(new Error("Could not read the image for editing."));
    img.src = url;
  });
}

// Renders an image onto a canvas with the given cumulative rotation (deg) and
// horizontal/vertical flips applied, then returns the canvas.
function drawOriented(
  img: HTMLImageElement,
  { rotation, flipH, flipV }: Orientation
): HTMLCanvasElement {
  const rotate90 = rotation % 180 !== 0;
  const width = rotate90 ? img.height : img.width;
  const height = rotate90 ? img.width : img.height;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not supported.");

  ctx.translate(width / 2, height / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
  ctx.drawImage(img, -img.width / 2, -img.height / 2);

  return canvas;
}

// Produces a re-encoded Blob for upload with the orientation baked in.
async function orientedBlob(
  item: UploadItem,
  mime = "image/jpeg",
  quality = 0.92
): Promise<Blob> {
  const img = await loadImage(item.previewUrl);
  const canvas = drawOriented(img, item.orientation);
  if (canvas.toBlob) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, mime, quality)
    );
    if (blob) return blob;
  }
  // Fallback: PNG (lossless), guaranteeing orientation is preserved.
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Encoding failed."))),
      "image/png"
    );
  });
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

// Renders the uploaded thumbnail with the current orientation applied.
function OrientationThumb({
  src,
  orientation,
  alt,
}: {
  src: string;
  orientation: Orientation;
  alt: string;
}) {
  // Apply the orientation via CSS so the thumbnail always matches what will
  // be uploaded.
  const style = {
    transform: `${orientation.flipH ? "scaleX(-1)" : ""} ${
      orientation.flipV ? "scaleY(-1)" : ""
    } rotate(${orientation.rotation}deg)`,
  } as CSSProperties;

  return (
    <div className="h-16 w-12 shrink-0 overflow-hidden rounded-md border border-outline-variant">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} className="h-full w-full object-cover" style={style} />
    </div>
  );
}

// Inline panel for rotating/flipping one uploaded image.
function OrientationEditor({
  item,
  onRotate,
  onFlip,
  onReset,
  onClose,
}: {
  item: UploadItem;
  onRotate: (deg: 90 | 180 | 270) => void;
  onFlip: (axis: "horizontal" | "vertical") => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const previewRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas) return;
    let cancelled = false;
    loadImage(item.previewUrl)
      .then((img) => {
        if (cancelled) return;
        const rotated = drawOriented(img, item.orientation);
        canvas.width = rotated.width;
        canvas.height = rotated.height;
        const ctx = canvas.getContext("2d");
        if (ctx) ctx.drawImage(rotated, 0, 0);
      })
      .catch(() => {
        // Preview rendering failure is non-fatal; controls still work.
      });
    return () => {
      cancelled = true;
    };
  }, [item.previewUrl, item.orientation]);

  const orientedLabel = [
    item.orientation.rotation !== 0 ? `${item.orientation.rotation}°` : "",
    item.orientation.flipH ? "Flip H" : "",
    item.orientation.flipV ? "Flip V" : "",
  ]
    .filter(Boolean)
    .join(" · ") || "No rotation";

  return (
    <div className="mt-3 rounded-xl border border-outline-variant bg-surface-container-lowest p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="typography-title-small text-on-surface">Orientation</p>
          <p className="typography-body-small mt-0.5 text-on-surface-variant">
            Rotate or flip the image if the text is sideways or upside down.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close orientation editor"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-dim hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="h-4 w-4"
            aria-hidden="true"
          >
            <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      <canvas
        ref={previewRef}
        aria-hidden="true"
        className="mt-3 max-h-64 w-full rounded-md object-contain"
      />

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {([90, 180, 270] as const).map((deg) => (
          <button
            key={deg}
            type="button"
            onClick={() => onRotate(deg)}
            className="flex items-center gap-1.5 rounded-xl border border-outline-variant bg-surface px-3.5 py-2 text-sm font-medium text-on-surface-variant transition-colors hover:border-primary/40 hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Rotate {deg}°{deg === 90 ? " ⟲" : ""}
          </button>
        ))}
        <button
          type="button"
          onClick={() => onFlip("horizontal")}
          className={`flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
            item.orientation.flipH
              ? "border-primary bg-primary-container text-on-primary-container"
              : "border-outline-variant bg-surface text-on-surface-variant hover:border-primary/40 hover:text-on-surface"
          }`}
        >
          Flip Horizontal
        </button>
        <button
          type="button"
          onClick={() => onFlip("vertical")}
          className={`flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
            item.orientation.flipV
              ? "border-primary bg-primary-container text-on-primary-container"
              : "border-outline-variant bg-surface text-on-surface-variant hover:border-primary/40 hover:text-on-surface"
          }`}
        >
          Flip Vertical
        </button>
        <button
          type="button"
          onClick={onReset}
          disabled={item.orientation.rotation === 0 && !item.orientation.flipH && !item.orientation.flipV}
          className="flex items-center gap-1.5 rounded-xl border border-outline-variant bg-surface px-3.5 py-2 text-sm font-medium text-on-surface-variant transition-colors hover:border-primary/40 hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
        >
          No rotation
        </button>
      </div>

      <p className="typography-body-small mt-3 text-on-surface-variant">
        Applied to: {item.file.name} — {orientedLabel}
      </p>
    </div>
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
  const [editingItemId, setEditingItemId] = useState<string | null>(null);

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
        orientation: { rotation: 0, flipH: false, flipV: false },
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
    if (editingItemId === id) setEditingItemId(null);
    setItems((prev) => prev.filter((item) => item.id !== id));
  }

  function startEditingOrientation(id: string) {
    if (uploading) return;
    setEditingItemId(id);
  }

  function closeOrientationEditor() {
    setEditingItemId(null);
  }

  // Rotate an item by +90° (or a full step if delta is provided).
  function rotateItem(id: string, deltaDeg: 90 | 180 | 270 = 90) {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const next = (item.orientation.rotation + deltaDeg) % 360;
        const rotation: 0 | 90 | 180 | 270 =
          next === 90 ? 90 : next === 180 ? 180 : next === 270 ? 270 : 0;
        return {
          ...item,
          orientation: { ...item.orientation, rotation },
        };
      })
    );
  }

  function flipItem(id: string, axis: "horizontal" | "vertical") {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        if (axis === "horizontal") {
          return {
            ...item,
            orientation: { ...item.orientation, flipH: !item.orientation.flipH },
          };
        }
        return {
          ...item,
          orientation: { ...item.orientation, flipV: !item.orientation.flipV },
        };
      })
    );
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
    setEditingItemId(null);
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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (uploading || items.length === 0 || (!isAppend && !title.trim())) return;

    setUploading(true);
    setProgress(0);
    setFormError(null);
    onUploadingChange?.(true);

    const formData = new FormData();
    if (!isAppend) formData.append("title", title.trim());

    // Bake each image's orientation into its uploaded bytes so the stored
    // file is already oriented (no dependence on global settings).
    const needsTransform = items.some(
      (item) =>
        item.orientation.rotation !== 0 ||
        item.orientation.flipH ||
        item.orientation.flipV
    );
    for (const item of items) {
      let file = item.file;
      if (needsTransform && (item.orientation.rotation !== 0 || item.orientation.flipH || item.orientation.flipV)) {
        try {
          const blob = await orientedBlob(item);
          // Keep the extension sensible; canvas re-encodes to JPEG/PNG.
          const baseName = item.file.name.replace(/\.[^.]+$/, "");
          file = new File([blob], `${baseName}.jpg`, {
            type: blob.type,
            lastModified: Date.now(),
          });
        } catch {
          // If orientation encoding fails, fall back to the original file
          // rather than blocking the whole upload.
        }
      }
      formData.append("files", file, file.name);
    }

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

  const editingItem = items.find((item) => item.id === editingItemId) ?? null;

  if (successDocumentId !== null) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-8 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-success-container text-on-success-container">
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
          {isAppend ? "Notes added!" : "Upload successful!"}
        </h3>
        <p className="typography-body-medium text-on-surface-variant">
          {isAppend && targetDocumentTitle ? (
            <>
              The notes were added to &ldquo;{targetDocumentTitle}&rdquo;.
              Open it when you&apos;re ready to transcribe.
            </>
          ) : (
            <>
              Your notes have been uploaded successfully. Open the document
              when you&apos;re ready to transcribe them.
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
                <OrientationThumb
                  src={item.previewUrl}
                  orientation={item.orientation}
                  alt={`Page ${index + 1} preview`}
                />
                <div className="min-w-0 flex-1">
                  <p className="typography-title-small truncate text-on-surface">
                    {item.file.name}
                  </p>
                  <p className="typography-body-small text-on-surface-variant">
                    Page {index + 1} &middot; {formatBytes(item.file.size)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => startEditingOrientation(item.id)}
                    disabled={uploading}
                    aria-label={`Edit orientation for ${item.file.name}`}
                    title="Rotate or flip image"
                    className="flex h-11 w-11 items-center justify-center rounded-md text-on-surface-variant hover:bg-primary-container hover:text-on-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      className="h-5 w-5"
                      aria-hidden="true"
                    >
                      <path
                        d="M21 12a9 9 0 1 1-9-9c2.52 0 4.85 1.03 6.5 2.69"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M21 3v4h-4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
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
                </div>
              </li>
            ))}
          </ol>
          {editingItem && (
            <OrientationEditor
              item={editingItem}
              onRotate={(deg) => rotateItem(editingItem.id, deg)}
              onFlip={(axis) => flipItem(editingItem.id, axis)}
              onReset={() =>
                setItems((prev) =>
                  prev.map((item) =>
                    item.id === editingItem.id
                      ? {
                          ...item,
                          orientation: { rotation: 0, flipH: false, flipV: false },
                        }
                      : item
                  )
                )
              }
              onClose={closeOrientationEditor}
            />
          )}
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
