import type { Metadata } from "next";
import { headers } from "next/headers";
import { MarketingHeader } from "@/components/marketing-header";

const PAGE_TITLES: Record<string, string> = {
  "/": "Your Notes, Typed — AI Handwriting to Documents",
};

export async function generateMetadata(): Promise<Metadata> {
  const hdrs = await headers();
  const pathname = hdrs.get("x-invoke-path") ?? "/";
  const title = PAGE_TITLES[pathname] ?? "NoteScan";

  return { title };
}

export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-surface">
      <MarketingHeader />
      <main>{children}</main>
    </div>
  );
}
