export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { auth } from "@/server/auth";

export const metadata: Metadata = {
  title: "Account Settings",
  description: "Manage your profile, plan, and billing.",
  robots: {
    index: false,
    follow: false,
  },
};
import { prisma } from "@/server/db";
import { getPlanConfig, PLANS, formatPrice } from "@/lib/config";
import { getSignedDownloadUrl } from "@/server/storage/client";
import { ProfilePictureCard } from "@/components/profile-picture-card";
import { CancelSubscriptionCard } from "@/components/cancel-subscription-card";
import { DeleteAccountButton } from "@/components/delete-account-modal";
import { UpgradePlanButton } from "@/components/upgrade-plan-modal";
import type { UpgradePlanOption } from "@/components/upgrade-plan-modal";

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ payment?: string }>;
}) {
  const { payment } = await searchParams;
  const session = await auth();
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: session!.userId! },
    select: {
      name: true,
      email: true,
      emailVerified: true,
      avatarKey: true,
      plan: true,
      pagesUsedThisPeriod: true,
      billingPeriodStart: true,
      billingCycle: true,
      subscriptionExpiresAt: true,
      subscriptionCancelledAt: true,
      createdAt: true,
    },
  });

  const planConfig = getPlanConfig(user.plan);
  const avatarUrl = user.avatarKey
    ? await getSignedDownloadUrl(user.avatarKey)
    : null;

  const upgradePlans: UpgradePlanOption[] = (["PLUS", "UNLIMITED"] as const)
    .map((tier) => ({
      tier,
      name: PLANS[tier].name,
      monthlyPrice: PLANS[tier].monthlyPrice,
      yearlyPrice: PLANS[tier].yearlyPrice,
      pagesPerMonth: PLANS[tier].pagesPerMonth,
      docxExport: PLANS[tier].docxExport,
    }));

  const usedPages = user.pagesUsedThisPeriod;
  const pageCap = planConfig.pagesPerMonth;
  const usagePct =
    pageCap > 0 ? Math.min(100, Math.round((usedPages / pageCap) * 100)) : 0;
  const remaining = Math.max(0, pageCap - usedPages);

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-6 text-on-surface" style={{ fontSize: "1.5rem", fontWeight: 600, letterSpacing: "-0.015rem", lineHeight: "2.25rem" }}>
        Account
      </h1>

      {payment === "success" && user.plan !== "FREE" && (
        <div
          role="status"
          className="mb-6 flex items-start gap-3 rounded-2xl border border-success bg-success-container px-5 py-4 text-sm text-on-success-container"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            className="mt-0.5 h-5 w-5 shrink-0"
            aria-hidden="true"
          >
            <path d="m5 13 4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>
            Payment confirmed — your <strong>{planConfig.name}</strong> plan is
            active. Pages used this period: {usedPages} / {pageCap}.
          </span>
        </div>
      )}
      {payment === "success" && user.plan === "FREE" && (
        <div
          role="status"
          className="mb-6 rounded-2xl border border-outline-variant bg-surface-container-lowest px-5 py-4 text-sm text-on-surface-variant"
        >
          Payment is being confirmed. If your plan still shows Free in a minute,
          refresh this page.
        </div>
      )}
      {payment === "failed" && (
        <div
          role="alert"
          className="mb-6 rounded-2xl border border-error bg-error-container px-5 py-4 text-sm text-on-error-container"
        >
          The payment was not completed and you have not been charged a
          subscription change. You can retry from the Documents page.
        </div>
      )}

      <div className="space-y-6">
        <ProfilePictureCard
          name={user.name ?? ""}
          email={user.email}
          avatarUrl={avatarUrl}
        />

        <section className="overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-lowest shadow-sm">
          <div className="relative flex flex-col justify-between gap-4 border-b border-outline-variant bg-gradient-to-br from-surface-container-lowest to-primary-container/40 px-6 py-5 sm:flex-row sm:items-center">
            <div className="flex items-center gap-4">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-lg font-bold text-on-primary shadow-sm">
                {planConfig.name.charAt(0)}
              </span>
              <div>
                <p className="text-xs uppercase tracking-wide text-on-surface-variant">
                  Current plan
                </p>
                <p className="text-lg font-bold text-on-surface">
                  {planConfig.name}
                </p>
              </div>
            </div>
            {upgradePlans.length > 0 && (
              <UpgradePlanButton
                plans={upgradePlans}
                currentPlan={user.plan}
                freePagesPerMonth={PLANS.FREE.pagesPerMonth}
                subscriptionExpiresAt={
                  user.subscriptionExpiresAt?.toISOString() ?? null
                }
                subscriptionCancelledAt={
                  user.subscriptionCancelledAt?.toISOString() ?? null
                }
              />
            )}
          </div>

          <div className="space-y-5 px-6 py-6">
            <div>
              <div className="mb-2 flex items-end justify-between">
                <div>
                  <p className="text-sm font-semibold text-on-surface">
                    Pages this period
                  </p>
                  <p className="text-xs text-on-surface-variant">
                    {usedPages} of {pageCap} pages used · {formatPrice(planConfig.monthlyPrice)}
                    {planConfig.monthlyPrice > 0 ? "/month" : ""}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                    usagePct >= 90
                      ? "bg-error-container text-on-error-container"
                      : "bg-primary-container text-on-primary-container"
                  }`}
                >
                  {usagePct}% used
                </span>
              </div>
              <div
                className="h-2.5 w-full overflow-hidden rounded-full bg-surface-variant"
                role="progressbar"
                aria-valuenow={usedPages}
                aria-valuemin={0}
                aria-valuemax={pageCap}
                aria-valuetext={`${usagePct} percent of pages used`}
                aria-label="Pages used this period"
              >
                <div
                  className={`h-2.5 rounded-full transition-all ${
                    usagePct >= 90 ? "bg-error" : "bg-primary"
                  }`}
                  style={{ width: `${usagePct}%` }}
                />
              </div>
              {remaining > 0 && (
                <p className="mt-2 text-xs text-on-surface-variant">
                  {remaining} page{remaining === 1 ? "" : "s"} remaining this
                  period
                </p>
              )}
            </div>

            <dl className="divide-y divide-outline-variant/60 border-t border-outline-variant pt-4 text-sm">
              <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                <dt className="text-on-surface-variant">Period started</dt>
                <dd className="text-on-surface">
                  {user.billingPeriodStart.toLocaleDateString()}
                </dd>
              </div>
              <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                <dt className="text-on-surface-variant">Billing cycle</dt>
                <dd className="text-on-surface">
                  {user.billingCycle ?? (user.plan === "FREE" ? "—" : "Monthly")}
                </dd>
              </div>
              <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                <dt className="text-on-surface-variant">Subscription</dt>
                <dd className="text-on-surface">
                  {user.plan === "FREE" ? (
                    "Free plan"
                  ) : user.subscriptionCancelledAt ? (
                    <span className="text-error">Cancelled</span>
                  ) : user.subscriptionExpiresAt ? (
                    `Active until ${user.subscriptionExpiresAt.toLocaleDateString()}`
                  ) : (
                    "Active"
                  )}
                </dd>
              </div>
            </dl>

            {user.plan !== "FREE" && (
              <div className="border-t border-outline-variant pt-4">
                <CancelSubscriptionCard
                  planName={planConfig.name}
                  isPaid={true}
                  billingCycle={user.billingCycle}
                  expiresAt={
                    user.subscriptionExpiresAt?.toISOString() ?? null
                  }
                  cancelledAt={
                    user.subscriptionCancelledAt?.toISOString() ?? null
                  }
                />
              </div>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 shadow-sm">
          <h2 className="mb-4 flex items-center gap-2 font-semibold text-on-surface">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4" aria-hidden="true">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            Profile
          </h2>
          <dl className="divide-y divide-outline-variant/60 text-sm">
            <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-on-surface-variant">Email</dt>
              <dd className="flex items-center gap-2 break-words text-on-surface">
                {user.email}
                {user.emailVerified && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-success-container px-2 py-0.5 text-xs font-medium text-on-success-container">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      className="h-3 w-3"
                      aria-hidden="true"
                    >
                      <path d="m5 13 4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    Verified
                  </span>
                )}
              </dd>
            </div>
            <div className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-on-surface-variant">Member since</dt>
              <dd className="text-on-surface">
                {user.createdAt.toLocaleDateString()}
              </dd>
            </div>
          </dl>
        </section>

        <section className="rounded-2xl border border-error/40 bg-surface-container-lowest p-6 shadow-sm">
          <h2 className="mb-1 flex items-center gap-2 font-semibold text-on-surface">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-error-container text-on-error-container">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4" aria-hidden="true">
                <path d="M12 9v4m0 4h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            Danger Zone
          </h2>
          <p className="mb-4 text-sm text-on-surface-variant">
            Deleting your account will permanently remove all your documents,
            images and data. This cannot be undone.
          </p>
          <DeleteAccountButton />
        </section>
      </div>
    </div>
  );
}
