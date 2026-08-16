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
import { getPlanConfig } from "@/lib/config";
import { getSignedDownloadUrl } from "@/server/storage/client";
import { ProfilePictureCard } from "@/components/profile-picture-card";

export default async function AccountPage() {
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
      createdAt: true,
    },
  });

  const planConfig = getPlanConfig(user.plan);
  const avatarUrl = user.avatarKey
    ? await getSignedDownloadUrl(user.avatarKey)
    : null;

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-6 text-on-surface" style={{ fontSize: "1.5rem", fontWeight: 500, letterSpacing: "-0.015rem", lineHeight: "2.25rem" }}>
        Account
      </h1>

      <div className="space-y-6">
        <ProfilePictureCard
          name={user.name ?? ""}
          email={user.email}
          avatarUrl={avatarUrl}
        />

        <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-6">
          <h2 className="mb-4 font-semibold text-on-surface">Profile</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-on-surface-variant">Email</dt>
              <dd className="flex items-center gap-2 text-on-surface">
                {user.email}
                {user.emailVerified && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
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
            <div className="flex justify-between">
              <dt className="text-on-surface-variant">Member since</dt>
              <dd className="text-on-surface">
                {user.createdAt.toLocaleDateString()}
              </dd>
            </div>
          </dl>
        </section>

        <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-6">
          <h2 className="mb-4 font-semibold text-on-surface">Plan</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-on-surface-variant">Current plan</dt>
              <dd className="font-medium text-on-surface">{planConfig.name}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-on-surface-variant">Pages used this period</dt>
              <dd className="text-on-surface">
                {user.pagesUsedThisPeriod} / {planConfig.pagesPerMonth}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-on-surface-variant">Period started</dt>
              <dd className="text-on-surface">
                {user.billingPeriodStart.toLocaleDateString()}
              </dd>
            </div>
          </dl>
        </section>

        <section className="rounded-xl border border-outline-variant bg-surface-container-lowest p-6">
          <h2 className="mb-4 font-semibold text-on-surface">Danger Zone</h2>
          <p className="mb-4 text-sm text-on-surface-variant">
            Deleting your account will permanently remove all your documents and
            data.
          </p>
          <button className="rounded-lg border border-error px-4 py-2 text-sm font-semibold text-error hover:bg-error-container/50">
            Delete Account
          </button>
        </section>
      </div>
    </div>
  );
}
