"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function cycleLabel(cycle: "MONTHLY" | "YEARLY" | null): string {
  if (cycle === "YEARLY") return "billed yearly";
  if (cycle === "MONTHLY") return "billed monthly";
  return "recurring";
}

export function CancelSubscriptionCard({
  planName,
  isPaid,
  billingCycle,
  expiresAt,
  cancelledAt,
}: {
  planName: string;
  isPaid: boolean;
  billingCycle: "MONTHLY" | "YEARLY" | null;
  expiresAt: string | null;
  cancelledAt: string | null;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCancel() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/billing/cancel", { method: "POST" });
      const data = (await res.json().catch(() => null)) as
        | { error?: string }
        | null;
      if (!res.ok) {
        throw new Error(data?.error ?? "Could not cancel your subscription.");
      }
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not cancel your subscription."
      );
      setBusy(false);
      setConfirming(false);
    }
  }

  return (
    <section
      aria-label="Cancel subscription"
      className="mt-5 rounded-xl border border-error/40 p-6"
    >
      <h3 className="text-sm font-semibold text-error">Cancel subscription</h3>

      {!isPaid ? (
        <p className="mt-2 text-sm text-on-surface-variant">
          You&apos;re on the <strong className="text-on-surface">Free</strong> plan.
          There&apos;s no subscription to cancel. You can upgrade to a paid plan
          anytime from the Documents page.
        </p>
      ) : cancelledAt && expiresAt ? (
        <div
          role="status"
          className="mt-2 text-sm text-on-surface-variant"
        >
          Your subscription has been cancelled. You&apos;ll keep{" "}
          <strong className="text-on-surface">{planName}</strong> access until{" "}
          <strong className="text-on-surface">{formatDate(expiresAt)}</strong>,
          then your plan returns to Free. No further charges will be made.
        </div>
      ) : (
        <>
          <p className="mt-2 text-sm text-on-surface-variant">
            You&apos;re on{" "}
            <strong className="text-on-surface">{planName}</strong> (
            {cycleLabel(billingCycle)}). If you cancel, you keep access until{" "}
            <strong className="text-on-surface">
              {expiresAt
                ? formatDate(expiresAt)
                : "the end of your current billing period"}
            </strong>{" "}
            and won&apos;t be charged again.
          </p>

          {!confirming ? (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="mt-4 min-h-11 rounded-lg border border-error px-4 py-2 text-sm font-semibold text-error hover:bg-error-container/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error"
            >
              Cancel my subscription
            </button>
          ) : (
            <div className="mt-4">
              <p className="text-sm text-on-surface-variant">
                Cancel at the end of the period? You&apos;ll keep {planName}{" "}
                until{" "}
                {expiresAt ? formatDate(expiresAt) : "the end of the period"},
                and won&apos;t be charged again.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCancel}
                  disabled={busy}
                  className="min-h-11 rounded-lg border border-error bg-error px-4 py-2 text-sm font-semibold text-on-error hover:bg-error-dark disabled:opacity-50"
                >
                  {busy ? "Cancelling…" : "Yes, cancel my subscription"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirming(false);
                    setError(null);
                  }}
                  disabled={busy}
                  className="min-h-11 rounded-lg border border-outline-variant bg-surface-container px-4 py-2 text-sm font-semibold text-on-surface hover:bg-surface-dim disabled:opacity-50"
                >
                  Keep my subscription
                </button>
              </div>
            </div>
          )}

          {error && (
            <p role="alert" className="mt-3 text-sm text-error">
              {error}
            </p>
          )}
        </>
      )}
    </section>
  );
}