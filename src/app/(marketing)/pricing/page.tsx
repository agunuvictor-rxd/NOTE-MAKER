import Link from "next/link";
import { PLANS, formatPrice, type PlanTier } from "@/lib/config";

const TIER_ORDER: PlanTier[] = ["FREE", "PLUS", "UNLIMITED"];

const FEATURES: Record<Exclude<PlanTier, "FREE">, string[]> = {
  PLUS: [
    "150 pages transcribed every month",
    "Editable .docx exports",
    "AI headings, lists & tables",
    "Everything in Free",
  ],
  UNLIMITED: [
    "1,000 pages every month",
    "Editable .docx exports",
    "Priority AI transcription",
    "Everything in Plus",
  ],
};

export default function PricingPage() {
  const featured: PlanTier = "UNLIMITED";

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="mb-10 text-center">
        <h1
          className="text-on-surface"
          style={{ fontSize: "clamp(1.75rem, 4vw, 2.5rem)", fontWeight: 700 }}
        >
          Simple, transparent pricing
        </h1>
        <p className="mx-auto mt-2 max-w-xl text-on-surface-variant">
          Start free. Upgrade when you want more pages and editable exports.
          Prices shown per month.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-3">
        {TIER_ORDER.map((tier) => {
          const plan = PLANS[tier];
          const isFeatured = tier === featured;
          const isFree = plan.monthlyPrice <= 0;
          const planFeatures = isFree
            ? ["20 pages transcribed every month", "PDF export", "AI transcription"]
            : FEATURES[tier as Exclude<PlanTier, "FREE">];

          return (
            <div
              key={tier}
              className={`relative flex flex-col rounded-2xl border p-6 ${
                isFeatured
                  ? "border-primary bg-primary-container/25 shadow-lg ring-1 ring-primary"
                  : "border-outline-variant bg-surface-container-lowest shadow-sm"
              }`}
            >
              {isFeatured && (
                <span className="absolute -top-3 left-6 rounded-full bg-primary px-3 py-1 text-xs font-bold text-on-primary">
                  Most popular
                </span>
              )}

              <h3 className="typography-title-large text-on-surface">
                {plan.name}
              </h3>
              <p className="typography-body-medium text-on-surface-variant">
                {isFree ? "For trying NoteScan" : "For regular note-takers"}
              </p>

              <div className="mt-4 flex items-baseline gap-1.5">
                <span className="text-3xl font-bold tracking-tight text-on-surface">
                  {formatPrice(plan.monthlyPrice)}
                </span>
                <span className="typography-body-medium text-on-surface-variant">
                  /month
                </span>
              </div>

              <ul className="mt-6 flex-1 space-y-3">
                {planFeatures.map((feature) => (
                  <li key={feature} className="flex items-start gap-3">
                    <svg
                      viewBox="0 0 16 16"
                      fill="none"
                      className="mt-1 h-4 w-4 shrink-0 text-primary"
                      aria-hidden="true"
                    >
                      <path
                        d="M3 8.5 6.5 12 13 4.5"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    <p className="typography-body-medium text-on-surface">
                      {feature}
                    </p>
                  </li>
                ))}
              </ul>

              <Link
                href="/register"
                className={`mt-7 w-full rounded-xl px-4 py-3 text-center typography-label-large transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  isFeatured
                    ? "bg-primary text-on-primary shadow-sm hover:bg-primary-light"
                    : "border border-outline-variant bg-surface-container text-on-surface hover:border-primary hover:bg-primary-container hover:text-on-primary-container"
                }`}
              >
                {isFree ? "Get started free" : "Sign in to upgrade"}
              </Link>
            </div>
          );
        })}
      </div>

      <p className="mt-6 text-center text-xs text-on-surface-variant">
        Prices are illustrative and pending validation. All amounts are charged
        and refunded in Nigerian Naira (NGN).
      </p>
    </div>
  );
}
