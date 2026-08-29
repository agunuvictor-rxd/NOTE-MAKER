"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatPrice } from "@/lib/config";

export type OnboardingPlan = {
  tier: string;
  name: string;
  monthlyPrice: number;
  currency: string;
  pagesPerMonth: number;
  docxExport: boolean;
};

const STEPS = ["Meet NoteScan", "How it works", "Your plan"] as const;

const WORKFLOW_STEPS = [
  {
    title: "Upload",
    description: "Add a single photo or a whole batch of up to 20 at once.",
  },
  {
    title: "Transcribe",
    description:
      "AI reads your handwriting into clean headings, paragraphs, and lists.",
  },
  {
    title: "Export",
    description:
      "Download a polished .pdf or .docx document in seconds.",
  },
];

const TIPS = [
  {
    title: "Shoot in good light",
    description:
      "Flat, well-lit photos of your page transcribe far more accurately.",
  },
  {
    title: "Batch whole chapters",
    description:
      "Upload up to 20 photos at once and get one structured document back.",
  },
  {
    title: "Review flagged text",
    description:
      "Low-confidence lines are marked for review — fix them before you export.",
  },
  {
    title: "Export your way",
    description: "Download .pdf on every plan, and .docx on Plus and Unlimited.",
  },
];

export function OnboardingForm({
  firstName,
  plans,
}: {
  firstName: string;
  plans: OnboardingPlan[];
}) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const freePlan = plans.find((plan) => plan.tier === "FREE");
  const paidPlans = plans.filter((plan) => plan.tier !== "FREE");

  async function completeOnboarding(destination: string) {
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/onboarding", { method: "POST" });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Something went wrong");
      }

      try {
        window.sessionStorage.setItem("ns:celebrate", "1");
      } catch {
        // celebration is optional — ignore if session storage is unavailable
      }

      router.push(destination);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setLoading(false);
    }
  }

  function handleSkip() {
    completeOnboarding("/documents");
  }

  function handleNext() {
    setError(null);
    if (step < STEPS.length - 1) {
      setStep(step + 1);
    } else {
      completeOnboarding("/documents");
    }
  }

  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center">
      <div className="w-full max-w-xl rounded-xl border border-outline-variant bg-surface-container-lowest p-6 shadow-sm sm:p-10">
        <ol className="flex items-center gap-2">
          {STEPS.map((label, i) => {
            const isActive = i === step;
            const isDone = i < step;
            return (
              <li
                key={label}
                aria-current={isActive ? "step" : undefined}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium ${
                  isActive
                    ? "bg-primary text-on-primary"
                    : isDone
                      ? "bg-primary-container text-on-primary-container"
                      : "bg-surface-dim text-on-surface-variant"
                }`}
              >
                <span>{isDone ? "\u2713" : i + 1}</span>
                <span className="hidden sm:inline">{label}</span>
              </li>
            );
          })}
        </ol>

        <div className="mt-10">
          {step === 0 && (
            <div>
              <h1
                className="text-on-surface"
                style={{ fontSize: "1.5rem", fontWeight: 600, letterSpacing: "-0.015rem", lineHeight: "2.25rem" }}
              >
                Welcome{firstName ? `, ${firstName}` : ""}!
              </h1>
              <p className="mt-3 text-on-surface-variant">
                Snap a photo of your handwritten notes and NoteScan turns them
                into a clean, typed document — ready to edit, share, or submit.
              </p>

              <ul className="mt-8 space-y-4">
                {WORKFLOW_STEPS.map((item, i) => (
                  <li key={item.title} className="flex gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-container text-sm font-bold text-on-primary-container">
                      {i + 1}
                    </span>
                    <div>
                      <p className="font-semibold text-on-surface">{item.title}</p>
                      <p className="text-sm text-on-surface-variant">
                        {item.description}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>

              <p className="mt-6 text-xs text-on-surface-variant">
                Supports JPG, PNG, HEIC, and WebP up to 15MB each.
              </p>
            </div>
          )}

          {step === 1 && (
            <div>
              <h1
                className="text-on-surface"
                style={{ fontSize: "1.5rem", fontWeight: 600, letterSpacing: "-0.015rem", lineHeight: "2.25rem" }}
              >
                Get the best results
              </h1>
              <p className="mt-3 text-on-surface-variant">
                A few habits make a big difference in how accurately your notes
                come out.
              </p>

              <ul className="mt-8 space-y-4">
                {TIPS.map((tip) => (
                  <li key={tip.title} className="flex gap-3">
                    <span className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary-container text-xs font-bold text-on-primary-container">
                      {"\u2713"}
                    </span>
                    <div>
                      <p className="font-semibold text-on-surface">{tip.title}</p>
                      <p className="text-sm text-on-surface-variant">
                        {tip.description}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>

              <p className="mt-6 rounded-lg bg-surface-dim px-4 py-3 text-center text-sm text-on-surface-variant">
                Students across Nigeria use NoteScan to reclaim hours of
                retyping every week.
              </p>
            </div>
          )}

          {step === 2 && (
            <div>
              <h1
                className="text-on-surface"
                style={{ fontSize: "1.5rem", fontWeight: 600, letterSpacing: "-0.015rem", lineHeight: "2.25rem" }}
              >
                You&apos;re on the Free plan
              </h1>
              <p className="mt-3 text-on-surface-variant">
                Free forever, no card required. Upgrade anytime when you need
                more.
              </p>

              {freePlan && (
                <div className="mt-8 rounded-lg border border-outline-variant bg-surface px-4 py-4">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-on-surface">
                      {freePlan.name}
                    </span>
                    <span className="text-sm font-medium text-on-surface">
                      {freePlan.pagesPerMonth} pages / month
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-on-surface-variant">
                    AI transcription &middot; PDF export
                    {freePlan.docxExport ? " &middot; .docx export" : ""}
                  </p>
                </div>
              )}

              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {paidPlans.map((plan) => (
                  <div
                    key={plan.tier}
                    className="rounded-lg border border-outline-variant bg-surface-container-lowest px-4 py-4"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-on-surface">
                        {plan.name}
                      </span>
                      <span className="text-sm font-medium text-on-surface">
                        {plan.monthlyPrice === 0
                          ? "Free"
                          : formatPrice(plan.monthlyPrice)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-on-surface-variant">
                      {plan.pagesPerMonth} pages / month &middot;{" "}
                      {plan.docxExport ? ".docx export" : "PDF export"}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="mt-10 flex items-center justify-between gap-3">
          {step > 0 ? (
            <button
              type="button"
              onClick={() => setStep(step - 1)}
              disabled={loading}
              className="min-h-11 rounded-lg px-3 py-2.5 text-sm font-medium text-on-surface-variant hover:text-on-surface disabled:opacity-50"
            >
              Back
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-4">
            {step === STEPS.length - 1 && (
              <Link
                href="/account"
                className="text-sm font-medium text-primary hover:text-primary-light"
              >
                See plans
              </Link>
            )}
            <button
              type="button"
              onClick={handleNext}
              disabled={loading}
              className="min-h-11 rounded-lg bg-primary px-6 py-2.5 text-sm font-semibold text-on-primary hover:bg-primary-light disabled:opacity-50"
            >
              {loading
                ? "Setting up..."
                : step === STEPS.length - 1
                  ? "Start using NoteScan"
                  : "Continue"}
            </button>
          </div>
        </div>

        {error && <p className="mt-4 text-sm text-error">{error}</p>}

        {step < STEPS.length - 1 && (
          <div className="mt-14 border-t border-outline-variant pt-8 text-center">
            <button
              type="button"
              onClick={handleSkip}
              disabled={loading}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-outline-variant bg-surface-dim px-4 py-2 text-sm font-medium text-on-surface hover:bg-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M6 18l8.5-6L6 6v12zm12-12v12h-2V6h2z" />
              </svg>
              Skip
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
