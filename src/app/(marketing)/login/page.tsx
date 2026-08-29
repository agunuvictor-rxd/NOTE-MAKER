"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";

function BrandLogoHeader() {
  return (
    <BrandLogo
      href="/"
      size="2.5rem"
      textClassName="text-xl font-bold text-on-surface"
      className="mb-8 justify-center"
    />
  );
}

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [validFields, setValidFields] = useState<Record<string, boolean>>({});

  function validateField(name: string, value: string) {
    const labels: Record<string, string> = {
      email: "Email",
      password: "Password",
    };
    if (!value.trim()) {
      return `${labels[name]} field Cannot Be Empty`;
    }
    if (name === "email") {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(value.trim())) {
        return "Enter a valid email address";
      }
    }
    return "";
  }

  function handleBlur(name: string, value: string) {
    setTouched((prev) => ({ ...prev, [name]: true }));
    const err = validateField(name, value);
    setFieldErrors((prev) => ({ ...prev, [name]: err }));
    setValidFields((prev) => ({ ...prev, [name]: !err }));
  }

  function handleChange(name: string, value: string) {
    if (name === "email") setEmail(value);
    if (name === "password") setPassword(value);
    setError(null);
    setValidFields((prev) => ({ ...prev, [name]: false }));
    if (touched[name]) {
      const err = validateField(name, value);
      setFieldErrors((prev) => ({ ...prev, [name]: err }));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const newErrors: Record<string, string> = {
      email: validateField("email", email),
      password: validateField("password", password),
    };
    setFieldErrors(newErrors);
    setTouched({ email: true, password: true });

    if (Object.values(newErrors).some((e) => e)) {
      setLoading(false);
      return;
    }

    let result;
    try {
      result = await signIn("credentials", {
        email: email.trim().toLowerCase(),
        password,
        redirect: false,
      });
    } catch {
      setError("Sign-in service is unavailable right now. Please try again.");
      setLoading(false);
      return;
    }

    if (result?.error) {
      setError("Invalid email or password");
      setLoading(false);
    } else {
      // Hard-navigate so the freshly-set session cookie is sent on a full page
      // load. A client-side router.push can race NextAuth's cookie commit and
      // bounce the user back to /login before the server session is visible.
      window.location.assign("/documents");
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface px-4 sm:px-6">
      <div className="w-full max-w-sm">
        <BrandLogoHeader />
        <h1 className="mb-6 text-center text-on-surface sm:mb-8" style={{ fontSize: "clamp(1.25rem, 3vw, 1.5rem)", fontWeight: 500, letterSpacing: "-0.015rem", lineHeight: "1.5" }}>
          Sign in to NoteScan
        </h1>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="mb-1 block text-sm font-medium text-on-surface-variant">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              value={email}
              onChange={(e) => handleChange("email", e.target.value)}
              onBlur={(e) => handleBlur("email", e.target.value)}
              className={`w-full min-h-11 rounded-lg border border-outline-variant px-4 py-2 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary ${validFields.email ? "bg-primary-container" : "bg-surface-container-lowest"}`}
            />
            {touched.email && fieldErrors.email && (
              <p className="mt-1 text-sm text-error">{fieldErrors.email}</p>
            )}
          </div>
          <div>
            <label htmlFor="password" className="mb-1 block text-sm font-medium text-on-surface-variant">
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              value={password}
              onChange={(e) => handleChange("password", e.target.value)}
              onBlur={(e) => handleBlur("password", e.target.value)}
              className={`w-full min-h-11 rounded-lg border border-outline-variant px-4 py-2 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary ${validFields.password ? "bg-primary-container" : "bg-surface-container-lowest"}`}
            />
            {touched.password && fieldErrors.password && (
              <p className="mt-1 text-sm text-error">{fieldErrors.password}</p>
            )}
          </div>

          {error && <p className="text-sm text-error">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-11 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-primary hover:bg-primary-light disabled:opacity-50"
          >
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <div className="my-6 flex items-center gap-4">
          <div className="h-px flex-1 bg-outline-variant" />
          <span className="text-xs text-on-surface-variant">or</span>
          <div className="h-px flex-1 bg-outline-variant" />
        </div>

        <button
          onClick={() => signIn("google", { callbackUrl: "/onboarding" })}
          className="w-full min-h-11 rounded-lg border border-outline-variant bg-surface-container-lowest px-4 py-2 text-sm font-semibold text-on-surface shadow-sm hover:bg-surface-dim"
        >
          Continue with Google
        </button>

        <p className="mt-6 text-center text-sm text-on-surface-variant">
          Don&apos;t have an account?{" "}
          <Link href="/register" className="font-semibold text-primary hover:text-primary-light">
            Create one
          </Link>
        </p>
      </div>
    </div>
  );
}
