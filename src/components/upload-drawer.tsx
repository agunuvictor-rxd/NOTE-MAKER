"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { UploadNotesForm } from "@/components/upload-notes-form";

type UploadDrawerTarget = {
  documentId?: string;
  documentTitle?: string;
};

type UploadDrawerContextValue = {
  openUploadDrawer: (options?: UploadDrawerTarget) => void;
};

const UploadDrawerContext = createContext<UploadDrawerContextValue | null>(
  null
);

export function useUploadDrawer(): UploadDrawerContextValue {
  const ctx = useContext(UploadDrawerContext);
  if (!ctx) {
    throw new Error("useUploadDrawer must be used within UploadDrawerProvider");
  }
  return ctx;
}

export function UploadDrawerProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [target, setTarget] = useState<UploadDrawerTarget | null>(null);
  const [uploading, setUploading] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const openUploadDrawer = useCallback((options?: UploadDrawerTarget) => {
    setTarget(options ?? null);
    setFormKey((k) => k + 1);
    setOpen(true);
  }, []);

  const closeDrawer = useCallback(() => {
    setUploading(false);
    setOpen(false);
  }, []);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    closeButtonRef.current?.focus();
  }, [open]);

  function handlePanelKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "Tab") return;
    const panel = panelRef.current;
    if (!panel) return;
    const focusables = panel.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  return (
    <UploadDrawerContext.Provider value={{ openUploadDrawer }}>
      {children}
      <div
        className={`fixed inset-0 z-50 ${
          open ? "" : "pointer-events-none"
        }`}
        aria-hidden={!open}
      >
        <div
          className={`absolute inset-0 bg-black/50 transition-opacity duration-300 ${
            open ? "opacity-100" : "opacity-0"
          }`}
        />
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="upload-drawer-title"
          onKeyDown={handlePanelKeyDown}
          className={`absolute right-0 top-0 flex h-full w-full flex-col border-l border-outline-variant bg-surface shadow-2xl transition-transform duration-300 ease-out sm:w-[28rem] ${
            open ? "translate-x-0" : "translate-x-full"
          }`}
        >
          <div className="flex items-center justify-between border-b border-outline-variant px-6 py-4">
            <h2
              id="upload-drawer-title"
              className="typography-title-medium text-on-surface"
            >
              {target?.documentId ? "Upload more notes" : "Upload Notes"}
            </h2>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={closeDrawer}
              disabled={uploading}
              aria-label="Close upload drawer"
              className="flex h-11 w-11 items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-dim hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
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

          <div className="flex-1 overflow-y-auto px-6 py-6">
            <UploadNotesForm
              key={formKey}
              onClose={closeDrawer}
              onUploadingChange={setUploading}
              targetDocumentId={target?.documentId}
              targetDocumentTitle={target?.documentTitle}
            />
          </div>

          <div className="border-t border-outline-variant px-6 py-4">
            <button
              type="button"
              onClick={closeDrawer}
              disabled={uploading}
              className="typography-label-large w-full min-h-11 rounded-lg border border-outline-variant bg-surface-container px-4 py-2.5 text-on-surface hover:bg-surface-dim focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </UploadDrawerContext.Provider>
  );
}
