import { redirect } from "next/navigation";
import { auth } from "@/server/auth";
import { prisma } from "@/server/db";
import { Providers } from "@/components/providers";
import { AppNav } from "@/components/app-nav";
import { VerifyEmailCard } from "@/components/verify-email-card";
import { VerifiedToast } from "@/components/verified-toast";
import { UploadDrawerProvider } from "@/components/upload-drawer";
import { EditorPreferencesProvider } from "@/components/editor-preferences-provider";
import { TranscriptionSettingsProvider } from "@/components/transcription-settings-provider";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.userId) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { email: true, emailVerified: true, authProvider: true, name: true },
  });

  const needsVerification =
    user?.authProvider === "credentials" && !user.emailVerified;

  return (
    <Providers>
      <EditorPreferencesProvider>
        <TranscriptionSettingsProvider>
          <UploadDrawerProvider>
            <div className="min-h-screen bg-surface">
              <AppNav
                verified={Boolean(user?.emailVerified)}
                userName={user?.name ?? null}
              />
              <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
                {needsVerification && user && <VerifyEmailCard email={user.email} />}
                {children}
              </main>
              <VerifiedToast />
            </div>
          </UploadDrawerProvider>
        </TranscriptionSettingsProvider>
      </EditorPreferencesProvider>
    </Providers>
  );
}
