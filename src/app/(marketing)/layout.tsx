import type { Metadata } from "next";
import { headers } from "next/headers";
import { MarketingHeader } from "@/components/marketing-header";
import { MarketingFooter } from "@/components/marketing-footer";

const PAGE_TITLES: Record<string, string> = {
  "/": "Your Notes, Typed — AI Handwriting to Documents",
  "/convert": "Smart Converter — NoteScan",
  "/ai": "AI Center — NoteScan",
  "/pricing": "Plans & Pricing — NoteScan",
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
    <div className="flex min-h-screen flex-col bg-surface">
      <MarketingHeader />
      <main className="flex-1">{children}</main>
      <MarketingFooter />
    </div>
  );
}
