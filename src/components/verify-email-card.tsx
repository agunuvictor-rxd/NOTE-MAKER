"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

const CODE_TTL_SECONDS = 3 * 60;
const SNACKBAR_DURATION_MS = 8000;

function formatTime(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function VerifyEmailCard({ email }: { email: string }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(CODE_TTL_SECONDS);
  const [snackbar, setSnackbar] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const snackbarTimerRef = useRef<number | null>(null);

  const expired = sent && secondsLeft <= 0;

  async function handleSendEmail() {
    setSending(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to send verification email");
      }
      setCode("");
      setSent(true);
      setSecondsLeft(CODE_TTL_SECONDS);
      setSnackbar(true);
      if (snackbarTimerRef.current) {
        window.clearTimeout(snackbarTimerRef.current);
      }
      snackbarTimerRef.current = window.setTimeout(
        () => setSnackbar(false),
        SNACKBAR_DURATION_MS
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send email");
    } finally {
      setSending(false);
    }
  }

  useEffect(() => {
    if (!sent || secondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [sent, secondsLeft]);

  useEffect(() => {
    return () => {
      if (snackbarTimerRef.current) {
        window.clearTimeout(snackbarTimerRef.current);
      }
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || "Verification failed");
      }

      try {
        window.sessionStorage.setItem("ns:verified", "1");
      } catch {
        // ignore storage failures; the toast is non-essential
      }

      setSuccess(true);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setLoading(false);
    }
  }

  if (success) {
    return null;
  }

  if (dismissed) {
    return null;
  }

  return (
    <>
      <div className="relative mb-6 rounded-xl border border-outline-variant bg-surface-container-lowest p-6 shadow-sm max-w-md">
        <button
          onClick={() => setDismissed(true)}
          aria-label="Dismiss verification prompt"
          className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-container hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
        <h2 className="text-lg font-semibold text-on-surface">Verify your email</h2>
        {!sent ? (
          <>
            <p className="mt-1 text-sm text-on-surface-variant">
              To unlock all features, please verify your email address (<strong>{email}</strong>).
            </p>
            <button
              onClick={handleSendEmail}
              disabled={sending}
              className="mt-4 min-h-11 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-primary hover:bg-primary-light disabled:opacity-50"
            >
              {sending ? "Sending..." : "Send Verification Code"}
            </button>
          </>
        ) : expired ? (
          <>
            <button
              onClick={handleSendEmail}
              disabled={sending}
              className="mt-3 text-xs text-primary hover:text-primary-light font-medium disabled:opacity-50"
            >
              {sending ? "Sending..." : "Send New Code"}
            </button>
            <p className="mt-3 text-sm text-error">
              This code has expired. Send a new code below.
            </p>
          </>
        ) : (
          <>
            <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-start">
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Verification code"
                autoComplete="off"
                spellCheck={false}
                className="w-full min-h-11 rounded-lg border border-outline-variant bg-surface-container-lowest px-4 py-2 font-mono text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary sm:w-64"
              />
              <button
                type="submit"
                disabled={loading || !code.trim()}
                className="min-h-11 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-primary hover:bg-primary-light disabled:opacity-50"
              >
                {loading ? "Verifying..." : "Verify"}
              </button>
            </form>
            <p className="mt-3 text-xs text-on-surface-variant">
              Code expires in {formatTime(secondsLeft)}.
            </p>
            <button
              onClick={handleSendEmail}
              disabled={sending}
              className="mt-3 text-xs text-primary hover:text-primary-light font-medium disabled:opacity-50"
            >
              {sending ? "Sending..." : "Resend email"}
            </button>
          </>
        )}

        {error && <p className="mt-3 text-sm text-error">{error}</p>}
      </div>

      {snackbar && (
        <div role="status" aria-live="polite" className="fixed right-4 top-4 z-50">
          <div className="flex items-center gap-3 rounded-xl border border-primary bg-primary-container px-4 py-3 text-sm text-on-primary-container shadow-lg">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="h-5 w-5 shrink-0"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <path d="m8.5 12.5 2.5 2.5 4.5-5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="font-medium">Verification Code Sent! Check Email</span>
            <button
              onClick={() => setSnackbar(false)}
              aria-label="Dismiss notification"
              className="ml-2 rounded p-1 text-on-primary-container/70 hover:text-on-primary-container"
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
        </div>
      )}
    </>
  );
}
