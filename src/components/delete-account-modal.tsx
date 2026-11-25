"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";

const CONFIRM_PHRASE = "delete my account";

export function DeleteAccountButton() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const panelRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = original;
    };
  }, [open]);

  const canConfirm =
    confirmText.trim().toLowerCase() === CONFIRM_PHRASE && !busy;

  async function handleDelete() {
    if (!canConfirm) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/account", { method: "DELETE" });
      const data = (await res.json().catch(() => null)) as
        | { error?: string }
        | null;
      if (!res.ok) throw new Error(data?.error ?? "Deletion failed");
      await signOut({ callbackUrl: "/" });
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Deletion failed");
      setBusy(false);
    }
  }

  function reset() {
    setConfirmText("");
    setError(null);
    setBusy(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          reset();
          setOpen(true);
        }}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-error px-4 py-2 text-sm font-semibold text-error transition-all hover:bg-error-container/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
          <path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m2 0v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Delete account
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm animate-[modal-backdrop-in_180ms_ease-out]"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setOpen(false);
            }
          }}
        >
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-account-title"
            className="w-full max-w-md overflow-hidden rounded-2xl border border-error/40 bg-surface-container-lowest shadow-2xl animate-[modal-panel-in_220ms_cubic-bezier(0.16,1,0.3,1)]"
          >
            <div className="flex items-start gap-4 border-b border-outline-variant bg-error-container/40 px-6 py-5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-error text-on-error">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5" aria-hidden="true">
                  <path d="M12 9v4m0 4h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <div>
                <h2 id="delete-account-title" className="text-lg font-bold text-on-surface">
                  Delete your account
                </h2>
                <p className="mt-1 text-sm text-on-surface-variant">
                  This is permanent and cannot be undone.
                </p>
              </div>
            </div>

            <div className="space-y-4 px-6 py-5">
              <div className="rounded-xl border border-outline-variant bg-surface p-4 text-sm">
                <p className="font-semibold text-on-surface">
                  This will permanently remove:
                </p>
                <ul className="mt-2 space-y-1.5 text-on-surface-variant">
                  <li className="flex items-start gap-2">
                    <span className="text-error" aria-hidden="true">•</span>
                    All your documents, pages and transcriptions
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-error" aria-hidden="true">•</span>
                    Your uploaded note images and saved diagrams
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-error" aria-hidden="true">•</span>
                    Your account, profile and subscription
                  </li>
                </ul>
              </div>

              <div>
                <label htmlFor="confirm-delete" className="mb-1.5 block text-sm font-medium text-on-surface-variant">
                  Type{" "}
                  <span className="font-semibold text-on-surface">delete my account</span>{" "}
                  to confirm
                </label>
                <input
                  id="confirm-delete"
                  type="text"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder="delete my account"
                  autoComplete="off"
                  className="w-full min-h-11 rounded-lg border border-outline-variant bg-surface px-4 py-2 text-sm text-on-surface placeholder:text-on-surface-variant focus:border-error focus:outline-none focus:ring-1 focus:ring-error"
                />
              </div>

              {error && (
                <p className="rounded-lg border border-error bg-error-container px-3 py-2 text-sm text-on-error-container">
                  {error}
                </p>
              )}

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  disabled={busy}
                  className="min-h-11 rounded-xl border border-outline-variant bg-surface px-4 py-2 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-dim disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={!canConfirm}
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-error px-4 py-2 text-sm font-semibold text-on-error transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {busy ? "Deleting…" : "Delete my account"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
