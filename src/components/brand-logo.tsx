"use client";

import Link from "next/link";

const LOGO_GRADIENT_ID = "ns-brand-logo-bg";

type BrandLogoProps = {
  href: string;
  size?: string;
  className?: string;
  textClassName?: string;
};

export function BrandLogo({
  href,
  size = "2.25rem",
  className = "",
  textClassName = "text-xl font-bold text-on-surface",
}: BrandLogoProps) {
  return (
    <Link
      href={href}
      className={`flex items-center gap-2.5 rounded-md p-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${className}`}
      aria-label="NoteScan home"
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 512 512"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient
            id={LOGO_GRADIENT_ID}
            x1="0%"
            y1="0%"
            x2="100%"
            y2="100%"
          >
            <stop offset="0%" stopColor="#661cb0" />
            <stop offset="100%" stopColor="#5a199b" />
          </linearGradient>
        </defs>
        <rect
          width="512"
          height="512"
          rx="96"
          fill={`url(#${LOGO_GRADIENT_ID})`}
        />
        <path
          d="M148 140h52l96 184V140h52v232h-52l-96-184v184h-52z"
          fill="#ffffff"
          opacity="0.95"
        />
        <rect
          x="108"
          y="348"
          width="296"
          height="8"
          rx="4"
          fill="#ffffff"
          opacity="0.4"
        />
      </svg>
      <span className={textClassName}>NoteScan</span>
    </Link>
  );
}
