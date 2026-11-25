import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";

const FOOTER_LINKS = [
  { href: "/", label: "Home" },
  { href: "/convert", label: "Converter" },
  { href: "/ai", label: "AI Center" },
  { href: "/pricing", label: "Pricing" },
] as const;

export function MarketingFooter() {
  return (
    <footer className="border-t border-outline-variant bg-surface-container-lowest">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-1">
          <BrandLogo
            href="/"
            size="1.5rem"
            textClassName="text-sm font-semibold text-on-surface"
          />
          <p className="max-w-xs text-xs text-on-surface-variant">
            Upload handwritten notes and get clean, editable typed documents —
            powered by AI transcription for students.
          </p>
        </div>

        <nav className="flex flex-wrap gap-4 text-xs text-on-surface-variant">
          {FOOTER_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="transition-colors hover:text-on-surface"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex flex-col items-start gap-1 text-xs text-on-surface-variant md:items-end">
          <div className="flex gap-3">
            <Link href="/#contact" className="transition-colors hover:text-on-surface">
              Contact
            </Link>
            <Link href="/#features" className="transition-colors hover:text-on-surface">
              Features
            </Link>
          </div>
          <span>© {new Date().getFullYear()} NoteScan. All rights reserved.</span>
        </div>
      </div>
    </footer>
  );
}
