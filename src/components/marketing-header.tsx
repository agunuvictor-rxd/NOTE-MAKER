"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BrandLogo } from "@/components/brand-logo";

const NAV_ITEMS = [
  { href: "/", label: "Home" },
  { href: "/convert", label: "Converter" },
  { href: "/ai", label: "AI Center" },
  { href: "/pricing", label: "Pricing" },
] as const;

const HOME_ANCHOR_ITEMS = [
  { id: "features", label: "Features" },
  { id: "how-it-works", label: "How it works" },
  { id: "testimonials", label: "Testimonials" },
  { id: "contact", label: "Contact" },
] as const;

export function MarketingHeader() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const isHome = pathname === "/";

  function scrollTo(id: string) {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth" });
  }

  return (
    <header className="border-b border-outline-variant bg-surface-container-lowest">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6 sm:py-4">
        <BrandLogo
          href="/"
          size="2rem"
          textClassName="text-lg font-bold text-on-surface sm:text-xl"
        />

        <nav className="hidden items-center gap-1 text-sm font-medium md:flex lg:gap-2">
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`relative rounded-md px-3 py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                (item.href === "/" ? isHome : pathname === item.href)
                  ? "text-primary after:absolute after:bottom-0.5 after:left-3 after:right-3 after:h-0.5 after:rounded-full after:bg-primary-light after:content-['']"
                  : "text-on-surface-variant after:absolute after:bottom-0.5 after:left-3 after:right-3 after:h-0.5 after:origin-left after:scale-x-0 after:bg-primary-light after:transition-transform after:duration-200 after:content-[''] hover:text-on-surface hover:after:scale-x-100"
              }`}
            >
              {item.label}
            </Link>
          ))}
          {isHome && (
            <span className="mx-2 h-5 w-px bg-outline-variant" aria-hidden="true" />
          )}
          {isHome &&
            HOME_ANCHOR_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollTo(item.id)}
                className="relative rounded-md px-3 py-2 text-on-surface-variant transition-colors hover:text-on-surface after:absolute after:bottom-0.5 after:left-3 after:right-3 after:h-0.5 after:origin-left after:scale-x-0 after:bg-primary-light after:transition-transform after:duration-200 hover:after:scale-x-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {item.label}
              </button>
            ))}
        </nav>

        <div className="flex items-center gap-3">
          <Link
            href="/login"
            className="hidden rounded-md py-2 text-sm font-medium text-on-surface-variant transition-colors hover:text-on-surface sm:inline-block"
          >
            Sign in
          </Link>
          <Link
            href="/register"
            className="hidden rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary shadow-sm transition-colors hover:bg-primary-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:inline-block"
          >
            Get Started
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="flex h-11 w-11 items-center justify-center rounded-lg text-on-surface transition-colors hover:bg-surface-dim focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary md:hidden"
            aria-label="Toggle menu"
          >
            {mobileOpen ? (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            ) : (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-outline-variant bg-surface-container-lowest px-4 pb-4 pt-2 md:hidden">
          <nav className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex min-h-11 items-center rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors hover:bg-surface-dim ${
                  item.href === "/" && isHome ? "text-primary" : "text-on-surface-variant"
                }`}
              >
                {item.label}
              </Link>
            ))}
            {isHome &&
              HOME_ANCHOR_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { scrollTo(item.id); setMobileOpen(false); }}
                  className="flex min-h-11 items-center rounded-lg px-3 py-2.5 text-left text-sm font-medium text-on-surface-variant transition-colors hover:bg-surface-dim"
                >
                  {item.label}
                </button>
              ))}
            <Link
              href="/login"
              onClick={() => setMobileOpen(false)}
              className="flex min-h-11 items-center justify-center rounded-lg px-3 py-2.5 text-sm font-medium text-on-surface-variant transition-colors hover:bg-surface-dim"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              onClick={() => setMobileOpen(false)}
              className="mt-2 flex min-h-11 items-center justify-center rounded-lg bg-primary px-3 py-2.5 text-center text-sm font-semibold text-on-primary hover:bg-primary-light"
            >
              Get Started
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}
