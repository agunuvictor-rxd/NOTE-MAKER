export const dynamic = "force-dynamic";

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "My Documents",
  description: "View and manage your transcribed documents.",
  robots: {
    index: false,
    follow: false,
  },
};
import { auth } from "@/server/auth";
import { prisma } from "@/server/db";
import { getPlanConfig, PLANS } from "@/lib/config";
import { getEntitlementSnapshot } from "@/server/billing";
import { getUserDocumentList } from "@/server/documents";
import { ConfettiCelebration } from "@/components/confetti-celebration";
import { DocumentLibrary } from "@/components/document-library";
import { AccountDashboard } from "@/components/account-dashboard";
import { OpenUploadButton } from "@/components/document-actions";
import { UpgradePlanButton } from "@/components/upgrade-plan-modal";

export default async function DocumentsPage() {
  const session = await auth();
  const userId = session!.userId!;

  const [entitlement, documents, user] = await Promise.all([
    getEntitlementSnapshot(userId),
    getUserDocumentList(userId),
    prisma.user.findUnique({
      where: { id: userId },
      select: { name: true },
    }),
  ]);

  const planConfig = getPlanConfig(entitlement.plan);
  const upgradePlans = (["PLUS", "UNLIMITED"] as const).map((tier) => ({
    tier,
    name: PLANS[tier].name,
    monthlyPrice: PLANS[tier].monthlyPrice,
    yearlyPrice: PLANS[tier].yearlyPrice,
    pagesPerMonth: PLANS[tier].pagesPerMonth,
    docxExport: PLANS[tier].docxExport,
  }));
  const firstName = user?.name?.trim().split(/\s+/)[0];
  const greeting = firstName ? `Welcome back, ${firstName}` : "Welcome back";
  const now = new Date();
  const periodEnd = new Date(entitlement.billingPeriodStart);
  periodEnd.setMonth(periodEnd.getMonth() + 1);
  const daysLeft = Math.max(
    0,
    Math.ceil((periodEnd.getTime() - now.getTime()) / (24 * 60 * 60 * 1000))
  );

  const books = documents.length;
  const libraryDocuments = documents;

  return (
    <div>
      <ConfettiCelebration />

      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-on-surface" style={{ fontSize: "1.5rem", fontWeight: 600, letterSpacing: "-0.015rem", lineHeight: "2.25rem" }}>
            Documents
          </h1>
          <p className="mt-0.5 text-sm text-on-surface-variant">
            {libraryDocuments.length} document{libraryDocuments.length === 1 ? "" : "s"} · {entitlement.pagesUsedThisPeriod} of {planConfig.pagesPerMonth} pages used this period
          </p>
        </div>
        <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
          <UpgradePlanButton
            plans={upgradePlans}
            currentPlan={entitlement.plan}
            freePagesPerMonth={PLANS.FREE.pagesPerMonth}
            subscriptionExpiresAt={entitlement.subscriptionExpiresAt}
            subscriptionCancelledAt={entitlement.subscriptionCancelledAt}
          />
          <OpenUploadButton label="New Upload" />
        </div>
      </div>

      <div className="relative mb-8 overflow-hidden rounded-2xl p-6 shadow-lg sm:p-8" style={{ background: "linear-gradient(135deg, var(--color-primary), var(--color-secondary))" }}>
        <div className="pointer-events-none absolute -right-10 -top-16 h-44 w-44 rounded-full bg-white/10" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-20 -left-8 h-40 w-40 rounded-full bg-white/[0.07]" aria-hidden="true" />
        <div className="relative flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-medium text-white/80">{greeting}</p>
            <p className="text-xl font-semibold text-white sm:text-2xl">
              {planConfig.name} plan
              {daysLeft > 0 && (
                <span className="ml-2 text-sm font-normal text-white/70">
                  {daysLeft} day{daysLeft === 1 ? "" : "s"} left this period
                </span>
              )}
            </p>
            <p className="mt-1 text-sm text-white/80">
              {entitlement.pagesUsedThisPeriod} of {planConfig.pagesPerMonth} pages
              used this period
            </p>
          </div>
          <OpenUploadButton label="+ New Upload" variant="inverse" />
        </div>
      </div>

      <div className="mb-8">
        <AccountDashboard
          books={books}
          pagesUsedThisPeriod={entitlement.pagesUsedThisPeriod}
          pagesPerMonth={planConfig.pagesPerMonth}
        />
      </div>

      <DocumentLibrary documents={libraryDocuments} />
    </div>
  );
}
