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
import { StatCard, ImageCapCard } from "@/components/dashboard-stats";
import { OpenUploadButton } from "@/components/document-actions";
import { UpgradePlanButton } from "@/components/upgrade-plan-modal";

function UsageBar({ used, limit }: { used: number; limit: number }) {
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  return (
    <div className="mt-2 h-2 w-full rounded-full bg-on-primary/20">
      <div
        className="h-2 rounded-full bg-on-primary"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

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

  const periodStart = user.billingPeriodStart;
  const periodLengthMs = now.getTime() - periodStart.getTime();
  const previousStart = new Date(periodStart.getTime() - periodLengthMs);

  const userId = session!.userId!;
  const [
    totalDocuments,
    totalUploads,
    docsThisPeriod,
    docsPrevPeriod,
    uploadsThisPeriod,
    uploadsPrevPeriod,
    pagesThisPeriod,
    pagesPrevPeriod,
  ] = await prisma.$transaction([
    prisma.document.count({ where: { userId } }),
    prisma.upload.count({ where: { document: { userId } } }),
    prisma.document.count({
      where: { userId, createdAt: { gte: periodStart, lt: now } },
    }),
    prisma.document.count({
      where: { userId, createdAt: { gte: previousStart, lt: periodStart } },
    }),
    prisma.upload.count({
      where: { document: { userId }, createdAt: { gte: periodStart, lt: now } },
    }),
    prisma.upload.count({
      where: {
        document: { userId },
        createdAt: { gte: previousStart, lt: periodStart },
      },
    }),
    prisma.page.count({
      where: { document: { userId }, createdAt: { gte: periodStart, lt: now } },
    }),
    prisma.page.count({
      where: {
        document: { userId },
        createdAt: { gte: previousStart, lt: periodStart },
      },
    }),
  ]);

  return (
    <div>
      <ConfettiCelebration />

      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-on-surface" style={{ fontSize: "1.5rem", fontWeight: 500, letterSpacing: "-0.015rem", lineHeight: "2.25rem" }}>
          Documents
        </h1>
        <div className="flex items-center gap-3">
          <UpgradePlanButton
            plans={upgradePlans}
            currentPlan={user.plan}
            freePagesPerMonth={PLANS.FREE.pagesPerMonth}
          />
          <OpenUploadButton label="New Upload" />
        </div>
      </div>

      <div className="mb-8 rounded-xl bg-primary p-6 text-on-primary shadow-sm">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm text-on-primary/80">{greeting}</p>
            <p className="text-xl font-semibold">
              {planConfig.name} plan
              {daysLeft > 0 && (
                <span className="ml-2 text-sm font-normal text-on-primary/70">
                  {daysLeft} day{daysLeft === 1 ? "" : "s"} left this period
                </span>
              )}
            </p>
          </div>
          <OpenUploadButton label="+ New Upload" variant="inverse" />
        </div>
        <div className="mt-5">
          <div className="flex justify-between text-sm">
            <span className="text-on-primary/80">Pages used this period</span>
            <span className="font-medium">
              {user.pagesUsedThisPeriod} / {planConfig.pagesPerMonth}
            </span>
          </div>
          <UsageBar used={user.pagesUsedThisPeriod} limit={planConfig.pagesPerMonth} />
        </div>
      </div>

      <div className="mb-8 grid grid-cols-1 gap-7 sm:grid-cols-3">
        <StatCard
          label="Pages used this period"
          value={String(user.pagesUsedThisPeriod)}
          current={pagesThisPeriod}
          previous={pagesPrevPeriod}
        />
        <StatCard
          label="Documents"
          value={String(totalDocuments)}
          current={docsThisPeriod}
          previous={docsPrevPeriod}
        />
        <StatCard
          label="Images uploaded"
          value={String(totalUploads)}
          current={uploadsThisPeriod}
          previous={uploadsPrevPeriod}
        />
      </div>

      <div className="mb-8">
        <ImageCapCard
          used={user.pagesUsedThisPeriod}
          limit={planConfig.pagesPerMonth}
          current={uploadsThisPeriod}
          previous={uploadsPrevPeriod}
        />
      </div>

      <Suspense fallback={<DocumentsSkeleton />}>
        <DocumentList userId={session!.userId!} />
      </Suspense>
    </div>
  );
}
