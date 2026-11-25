"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { BrandLogo } from "@/components/brand-logo";
import { useUploadDrawer } from "@/components/upload-drawer";

const navItems = [
  { href: "/documents", label: "Documents" },
  { href: "/upload", label: "Upload" },
  { href: "/settings", label: "Settings" },
  { href: "/account", label: "Account" },
];

function initials(name: string | null): string {
  const parts = name?.trim().split(/\s+/).filter(Boolean) ?? [];
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase() || "?";
}

function AvatarMenu({ userName }: { userName: string | null }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const menuItemClasses =
    "flex min-h-11 w-full items-center px-4 py-2 text-left text-sm text-on-surface-variant hover:bg-primary-container hover:text-on-primary-container";

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        title={userName ?? undefined}
        className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-primary-container text-sm font-semibold text-on-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        {initials(userName)}
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-50 mt-2 w-48 rounded-lg border border-outline-variant bg-surface-container-lowest py-1 shadow-lg"
        >
          <Link role="menuitem" href="/account" onClick={() => setOpen(false)} className={menuItemClasses}>
            My Profile
          </Link>
          <Link role="menuitem" href="/account" onClick={() => setOpen(false)} className={menuItemClasses}>
            Billing
          </Link>
          <Link role="menuitem" href="/settings" onClick={() => setOpen(false)} className={menuItemClasses}>
            Editor Settings
          </Link>
          <div className="my-1 border-t border-outline-variant" />
          <button
            type="button"
            role="menuitem"
            onClick={() => signOut({ callbackUrl: "/" })}
            className={menuItemClasses}
          >
            Sign Out
          </button>
        </div>
      )}
    </div>
  );
}

export function AppNav({
  verified = false,
  userName = null,
}: {
  verified?: boolean;
  userName?: string | null;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const { openUploadDrawer } = useUploadDrawer();

  if (pathname === "/onboarding") return null;

  const linkClasses = (href: string) =>
    `inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
      pathname === href
        ? "bg-primary-container text-on-primary-container"
        : "text-on-surface-variant hover:bg-surface-dim hover:text-on-surface"
    }`;

  const VerifiedBadge = () => (
    <span className="inline-flex items-center gap-1 rounded-full bg-success-container px-2 py-0.5 text-xs font-medium text-on-success-container">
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
  );

  return (
    <header className="sticky top-0 z-30 border-b border-outline-variant bg-surface-container-lowest/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-3.5">
        <BrandLogo
          href="/documents"
          size="2.25rem"
          textClassName="text-xl font-bold text-on-surface"
        />

        <nav className="hidden items-center gap-6 text-sm md:flex">
          {navItems.map((item) => (
            <div key={item.href}>
              {item.href === "/upload" ? (
                <button
                  type="button"
                  onClick={() => openUploadDrawer()}
                  className={`inline-flex items-center gap-1.5 ${linkClasses(item.href)}`}
                >
                  {item.label}
                </button>
              ) : (
                <Link
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 ${linkClasses(item.href)}`}
                >
                  {item.label}
                  {verified && item.href === "/account" && <VerifiedBadge />}
                </Link>
              )}
            </div>
          ))}
          <AvatarMenu userName={userName} />
        </nav>

        <button
          onClick={() => setOpen((v) => !v)}
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-dim hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary md:hidden"
        >
          {open ? (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-6 w-6" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-6 w-6" aria-hidden="true">
              <path d="M4 6h16M4 12h16M4 18h16" strokeLinecap="round" />
            </svg>
          )}
        </button>
      </div>

      {open && (
        <nav className="flex flex-col gap-1 border-t border-outline-variant px-4 py-3 md:hidden">
          {navItems.map((item) => (
            <div key={item.href} className="flex items-center justify-between">
              {item.href === "/upload" ? (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    openUploadDrawer();
                  }}
                  className={`flex min-h-11 flex-1 items-center ${linkClasses(item.href)}`}
                >
                  {item.label}
                </button>
              ) : (
                <Link
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className={`flex min-h-11 flex-1 items-center ${linkClasses(item.href)}`}
                >
                  {item.label}
                </Link>
              )}
              {verified && item.href === "/account" && <VerifiedBadge />}
            </div>
          ))}
          <AvatarMenu userName={userName} />
        </nav>
      )}
    </header>
  );
}
