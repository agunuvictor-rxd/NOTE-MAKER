"use client";

import { useEffect, useState } from "react";

const VERIFIED_FLAG = "ns:verified";

export function VerifiedToast() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    let flag = false;
    try {
      if (window.sessionStorage.getItem(VERIFIED_FLAG) === "1") {
        window.sessionStorage.removeItem(VERIFIED_FLAG);
        flag = true;
      }
    } catch {
      return;
    }

    if (!flag) return;

    const showTimer = setTimeout(() => setShow(true), 0);
    const hideTimer = setTimeout(() => setShow(false), 10000);
    return () => {
      clearTimeout(showTimer);
      clearTimeout(hideTimer);
    };
  }, []);

  if (!show) return null;

  return (
    <div role="status" aria-live="polite" className="fixed right-4 top-4 z-50">
      <div className="flex items-center gap-3 rounded-xl border border-success bg-success px-4 py-3 text-sm text-on-success shadow-lg">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="h-5 w-5 shrink-0"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="10" />
          <path d="m8.5 12.5 2.5 2.5 4.5-5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="font-medium">Email Verified Successfully!</span>
        <button
          onClick={() => setShow(false)}
          aria-label="Dismiss notification"
          className="ml-2 rounded p-1 text-on-success/70 hover:text-on-success"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            className="h-4 w-4"
            aria-hidden="true"
          >
            <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  );
}
