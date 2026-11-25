"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { formatPrice } from "@/lib/config";

export type UpgradePlanOption = {
  tier: "PLUS" | "UNLIMITED";
  name: string;
  monthlyPrice: number;
  yearlyPrice: number;
  pagesPerMonth: number;
  docxExport: boolean;
};

type BillingCycle = "MONTHLY" | "YEARLY";

function savingsPercent(plan: UpgradePlanOption): number {
  if (plan.monthlyPrice <= 0) return 0;
  return Math.round(
    (1 - plan.yearlyPrice / (plan.monthlyPrice * 12)) * 100
  );
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatRatio(n: number): string {
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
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

function CloseIcon() {
  return (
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
  );
}

export function UpgradePlanButton({
  plans,
  currentPlan,
  freePagesPerMonth,
  subscriptionExpiresAt = null,
  subscriptionCancelledAt = null,
}: {
  plans: UpgradePlanOption[];
  currentPlan: string;
  freePagesPerMonth: number;
  subscriptionExpiresAt?: string | null;
  subscriptionCancelledAt?: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [cycle, setCycle] = useState<BillingCycle>("MONTHLY");
  const [busyPlan, setBusyPlan] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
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

  async function handleUpgrade(tier: string) {
    if (busyPlan) return;
    setBusyPlan(tier);
    setError(null);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: tier, cycle }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as
          | { error?: string }
          | null;
        throw new Error(data?.error ?? "Could not start checkout.");
      }
      const data = (await res.json()) as { url?: string };
      if (!data.url) throw new Error("Could not start checkout.");
      window.location.assign(data.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start checkout.");
      setBusyPlan(null);
    }
  }

  async function handleCancelPlan() {
    if (cancelling) return;
    setCancelling(true);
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
      setCancelling(false);
      setConfirmCancel(false);
    }
  }

  const maxSavings = Math.max(0, ...plans.map(savingsPercent));

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="min-h-11 rounded-lg border border-outline-variant bg-surface-container px-4 py-2 text-sm font-semibold text-on-surface transition-colors hover:border-primary hover:bg-primary-container hover:text-on-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        Upgrade plan
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm animate-[modal-backdrop-in_180ms_ease-out]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="upgrade-plan-title"
            onKeyDown={handlePanelKeyDown}
            className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-lowest shadow-2xl animate-[modal-panel-in_220ms_cubic-bezier(0.16,1,0.3,1)]"
          >
            <header className="relative shrink-0 overflow-hidden bg-gradient-to-br from-[#5a199b] via-[#661cb0] to-[#8b3fd6] px-6 py-6 sm:px-8">
              <div
                className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-white/10"
                aria-hidden="true"
              />
              <div
                className="pointer-events-none absolute -bottom-24 -left-10 h-40 w-40 rounded-full bg-white/[0.07]"
                aria-hidden="true"
              />

              <div className="relative flex items-start justify-between gap-4">
                <div>
                  <p className="typography-label-small uppercase tracking-[0.14em] text-white/70">
                    NoteScan
                  </p>
                  <h2
                    id="upgrade-plan-title"
                    className="typography-title-large mt-1 text-white"
                  >
                    Upgrade your plan
                  </h2>
                  <p className="typography-body-medium mt-1 max-w-md text-white/80">
                    Get more pages every month, editable DOCX exports, and keep
                    everything you&apos;ve already transcribed.
                  </p>
                </div>
                <button
                  ref={closeButtonRef}
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg p-2 text-white/80 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <CloseIcon />
                </button>
              </div>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto p-6 sm:p-8">
              <div
                role="group"
                aria-label="Billing cycle"
                className="mx-auto mb-8 flex w-fit rounded-full bg-surface-container p-1"
              >
                <button
                  type="button"
                  onClick={() => setCycle("MONTHLY")}
                  aria-pressed={cycle === "MONTHLY"}
                  className={`min-h-11 rounded-full px-5 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    cycle === "MONTHLY"
                      ? "bg-surface-container-lowest text-on-surface shadow-sm"
                      : "text-on-surface-variant hover:bg-surface-dim hover:text-on-surface"
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setCycle("YEARLY")}
                  aria-pressed={cycle === "YEARLY"}
                  className={`flex min-h-11 items-center gap-1.5 rounded-full px-5 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    cycle === "YEARLY"
                      ? "bg-surface-container-lowest text-on-surface shadow-sm"
                      : "text-on-surface-variant hover:bg-surface-dim hover:text-on-surface"
                  }`}
                >
                  Yearly
                  {maxSavings > 0 && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                        cycle === "YEARLY"
                          ? "bg-primary-container text-on-primary-container"
                          : "bg-surface-dim text-primary"
                      }`}
                    >
                      Save {maxSavings}%
                    </span>
                  )}
                </button>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                {plans.map((plan) => {
                  const isCurrent = plan.tier === currentPlan;
                  const isFeatured = plan.tier === "UNLIMITED";
                  const price =
                    cycle === "YEARLY" ? plan.yearlyPrice : plan.monthlyPrice;
                  const monthlyEquivalent = Math.round(plan.yearlyPrice / 12);
                  const planSavings = savingsPercent(plan);
                  const pageRatio =
                    freePagesPerMonth > 0
                      ? plan.pagesPerMonth / freePagesPerMonth
                      : plan.pagesPerMonth;

                  return (
                    <div
                      key={plan.tier}
                      className={`relative flex flex-col rounded-2xl border p-6 ${
                        isFeatured
                          ? "border-primary bg-primary-container/25 shadow-lg ring-1 ring-primary"
                          : "border-outline-variant bg-surface shadow-sm"
                      }`}
                    >
                      {isFeatured && (
                        <span className="absolute -top-3 left-6 rounded-full bg-primary px-3 py-1 typography-label-small font-bold text-on-primary">
                          Most popular
                        </span>
                      )}

                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="typography-title-large text-on-surface">
                          {plan.name}
                        </h3>
                        {cycle === "YEARLY" && planSavings > 0 && (
                          <span className="rounded-full bg-primary-container px-2.5 py-0.5 text-xs font-bold text-on-primary-container">
                            Save {planSavings}%
                          </span>
                        )}
                      </div>

                      <div className="mt-4 flex items-baseline gap-1.5">
                        <span className="text-3xl font-bold tracking-tight text-on-surface">
                          {formatPrice(price)}
                        </span>
                        <span className="typography-body-medium text-on-surface-variant">
                          {cycle === "MONTHLY" ? "/month" : "/year"}
                        </span>
                      </div>
                      {cycle === "YEARLY" && price > 0 && (
                        <p className="typography-body-small mt-1 text-on-surface-variant">
                          ≈ {formatPrice(monthlyEquivalent)}/month, billed once a
                          year
                        </p>
                      )}

                      <ul className="mt-6 flex-1 space-y-3">
                        <li className="flex items-start gap-3">
                          <CheckIcon />
                          <p className="typography-body-medium text-on-surface">
                            {plan.pagesPerMonth} pages transcribed every month
                          </p>
                          {freePagesPerMonth > 0 && pageRatio >= 2 && (
                            <span className="ml-auto shrink-0 rounded-full bg-surface-dim px-2 py-0.5 text-xs font-bold text-primary">
                              {formatRatio(pageRatio)}&times; Free
                            </span>
                          )}
                        </li>
                        <li className="flex items-start gap-3">
                          <CheckIcon />
                          <p className="typography-body-medium text-on-surface">
                            {plan.docxExport
                              ? "Editable .docx exports for Word & Google Docs"
                              : "PDF export"}
                          </p>
                        </li>
                        <li className="flex items-start gap-3">
                          <CheckIcon />
                          <p className="typography-body-medium text-on-surface">
                            AI transcription with headings, lists & tables
                          </p>
                        </li>
                        <li className="flex items-start gap-3">
                          <CheckIcon />
                          <p className="typography-body-medium text-on-surface">
                            All your documents carry over automatically
                          </p>
                        </li>
                      </ul>

                      <button
                        type="button"
                        onClick={() => handleUpgrade(plan.tier)}
                        disabled={isCurrent || busyPlan !== null}
                        className={`mt-7 w-full rounded-xl px-4 py-3 typography-label-large focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50 ${
                          isCurrent
                            ? "border border-outline-variant bg-surface-container text-on-surface-variant"
                            : isFeatured
                              ? "bg-primary text-on-primary shadow-sm transition-colors hover:bg-primary-light"
                              : "border border-outline-variant bg-surface-container text-on-surface transition-colors hover:border-primary hover:bg-primary-container hover:text-on-primary-container"
                        }`}
                      >
                        {busyPlan === plan.tier ? (
                          <span className="inline-flex items-center justify-center gap-2">
                            <Spinner />
                            Opening checkout…
                          </span>
                        ) : isCurrent ? (
                          "Current plan"
                        ) : (
                          `Upgrade to ${plan.name}`
                        )}
                      </button>

                      {isCurrent && subscriptionExpiresAt && (
                        subscriptionCancelledAt ? (
                          <div
                            role="status"
                            className="mt-3 rounded-lg border border-outline-variant bg-surface-container px-3 py-2 text-sm text-on-surface-variant"
                          >
                            Subscription cancelled. You keep{" "}
                            <strong className="text-on-surface">{plan.name}</strong>{" "}
                            until{" "}
                            <strong className="text-on-surface">
                              {formatDate(subscriptionExpiresAt)}
                            </strong>
                            , then your plan returns to Free. No further charges
                            will be made.
                          </div>
                        ) : !confirmCancel ? (
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmCancel(true);
                              setError(null);
                            }}
                            className="mt-3 min-h-11 w-full rounded-lg border border-error px-4 py-2 text-sm font-semibold text-error hover:bg-error-container/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error"
                          >
                            Cancel subscription
                          </button>
                        ) : (
                          <div className="mt-3 rounded-lg border border-outline-variant bg-surface-container p-3">
                            <p className="text-sm text-on-surface-variant">
                              Cancel at the end of the period? You&apos;ll keep{" "}
                              <strong className="text-on-surface">{plan.name}</strong>{" "}
                              until{" "}
                              <strong className="text-on-surface">
                                {formatDate(subscriptionExpiresAt)}
                              </strong>
                              , and won&apos;t be charged again.
                            </p>
                            <div className="mt-3 flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={handleCancelPlan}
                                disabled={cancelling}
                                className="min-h-11 rounded-lg border border-error bg-error px-4 py-2 text-sm font-semibold text-on-error hover:bg-error-dark disabled:opacity-50"
                              >
                                {cancelling
                                  ? "Cancelling…"
                                  : "Yes, cancel my subscription"}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmCancel(false);
                                  setError(null);
                                }}
                                disabled={cancelling}
                                className="min-h-11 rounded-lg border border-outline-variant bg-surface-container px-4 py-2 text-sm font-semibold text-on-surface hover:bg-surface-dim disabled:opacity-50"
                              >
                                Keep my subscription
                              </button>
                            </div>
                          </div>
                        )
                      )}
                    </div>
                  );
                })}
              </div>

              {error && (
                <div
                  role="alert"
                  className="typography-body-medium mt-5 rounded-xl border border-error bg-error-container px-4 py-3 text-on-error-container"
                >
                  {error}
                </div>
              )}

              <p className="typography-body-small mt-7 flex items-center justify-center gap-1.5 text-center text-on-surface-variant">
                <LockIcon />
                <span>
                  Secure checkout powered by Flutterwave. Prices in NGN &mdash;
                  your documents are never deleted.
                </span>
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function CheckIcon() {
  return (
    <span
      className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary-container text-primary"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        className="h-3 w-3"
      >
        <path d="m5 13 4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

function LockIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      className="h-3.5 w-3.5 shrink-0"
      aria-hidden="true"
    >
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" strokeLinecap="round" />
    </svg>
  );
}
