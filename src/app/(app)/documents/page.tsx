export const dynamic = "force-dynamic";

import type { Metadata } from "next";
import { Suspense } from "react";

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
import { ConfettiCelebration } from "@/components/confetti-celebration";
import { DocumentList } from "@/components/document-list";
import { AccountDashboard } from "@/components/account-dashboard";
import { OpenUploadButton } from "@/components/document-actions";
import { UpgradePlanButton } from "@/components/upgrade-plan-modal";

function DocumentsSkeleton() {
  return (
    <div className="space-y-3" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="flex animate-pulse items-center justify-between rounded-xl border border-outline-variant bg-surface-container-lowest px-6 py-4"
        >
          <div className="space-y-2">
            <div className="h-4 w-44 rounded bg-surface-dim" />
            <div className="h-3 w-28 rounded bg-surface-dim" />
          </div>
          <div className="h-6 w-24 rounded-full bg-surface-dim" />
        </div>
      ))}
    </div>
  );
}

export default async function DocumentsPage() {
  const session = await auth();
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: session!.userId! },
    select: {
      name: true,
      plan: true,
      pagesUsedThisPeriod: true,
      billingPeriodStart: true,
    },
  });

  const planConfig = getPlanConfig(user.plan);
  const upgradePlans = (["PLUS", "UNLIMITED"] as const).map((tier) => ({
    tier,
    name: PLANS[tier].name,
    monthlyPrice: PLANS[tier].monthlyPrice,
    yearlyPrice: PLANS[tier].yearlyPrice,
    pagesPerMonth: PLANS[tier].pagesPerMonth,
    docxExport: PLANS[tier].docxExport,
  }));
  const firstName = user.name?.trim().split(/\s+/)[0];
  const greeting = firstName ? `Welcome back, ${firstName}` : "Welcome back";
  const now = new Date();
  const periodEnd = new Date(user.billingPeriodStart);
  periodEnd.setMonth(periodEnd.getMonth() + 1);
  const daysLeft = Math.max(
    0,
    Math.ceil((periodEnd.getTime() - now.getTime()) / (24 * 60 * 60 * 1000))
  );

  const userId = session!.userId!;
  const books = await prisma.document.count({ where: { userId } });

  return (
    <div>
      <ConfettiCelebration />

      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-on-surface" style={{ fontSize: "1.5rem", fontWeight: 500, letterSpacing: "-0.015rem", lineHeight: "2.25rem" }}>
          Documents
        </h1>
        <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
          <UpgradePlanButton
            plans={upgradePlans}
            currentPlan={user.plan}
            freePagesPerMonth={PLANS.FREE.pagesPerMonth}
          />
          <OpenUploadButton label="New Upload" />
        </div>
      </div>

      <div className="mb-8 rounded-xl bg-inverse-surface p-6 text-inverse-on-surface shadow-sm">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm text-inverse-on-surface/80">{greeting}</p>
            <p className="text-xl font-semibold">
              {planConfig.name} plan
              {daysLeft > 0 && (
                <span className="ml-2 text-sm font-normal text-inverse-on-surface/70">
                  {daysLeft} day{daysLeft === 1 ? "" : "s"} left this period
                </span>
              )}
            </p>
            <p className="mt-1 text-sm text-inverse-on-surface/80">
              {user.pagesUsedThisPeriod} of {planConfig.pagesPerMonth} pages
              used this period
            </p>
          </div>
          <OpenUploadButton label="+ New Upload" variant="inverse" />
        </div>
      </div>

      <div className="mb-8">
        <AccountDashboard
          books={books}
          pagesUsedThisPeriod={user.pagesUsedThisPeriod}
          pagesPerMonth={planConfig.pagesPerMonth}
        />
      </div>

      <Suspense fallback={<DocumentsSkeleton />}>
        <DocumentList userId={session!.userId!} />
      </Suspense>
    </div>
  );
}
