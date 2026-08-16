export const dynamic = "force-dynamic";

import { redirect } from "next/navigation";
import { auth } from "@/server/auth";
import { prisma } from "@/server/db";
import { PLANS } from "@/lib/config";
import { OnboardingForm } from "@/components/onboarding-form";

export default async function OnboardingPage() {
  const session = await auth();
  if (!session?.userId) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { name: true, onboardingCompletedAt: true },
  });

  if (user?.onboardingCompletedAt) redirect("/documents");

  const firstName = user?.name?.trim().split(/\s+/)[0] ?? "";

  const plans = (
    Object.entries(PLANS) as [
      keyof typeof PLANS,
      (typeof PLANS)[keyof typeof PLANS]
    ][]
  ).map(([tier, plan]) => ({
    tier,
    name: plan.name,
    monthlyPrice: plan.monthlyPrice,
    currency: plan.currency,
    pagesPerMonth: plan.pagesPerMonth,
    docxExport: plan.docxExport,
  }));

  return (
    <div>
      <OnboardingForm firstName={firstName} plans={plans} />
    </div>
  );
}
