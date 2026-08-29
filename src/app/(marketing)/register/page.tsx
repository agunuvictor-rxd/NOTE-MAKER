"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";

function BrandLogoHeader() {
  return (
    <BrandLogo
      href="/"
      size="2.75rem"
      textClassName="text-2xl font-bold text-on-surface"
      className="mb-6 justify-center sm:mb-8"
    />
  );
}

export default function RegisterPage() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [validFields, setValidFields] = useState<Record<string, boolean>>({});
  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;

  const passwordRequirements = [
    { label: "Minimum Of 8 Characters", met: password.length >= 8 },
    { label: "Password must contain a lowercase letter", met: /[a-z]/.test(password) },
    { label: "Password must contain an uppercase letter", met: /[A-Z]/.test(password) },
    { label: "Password must contain a number", met: /[0-9]/.test(password) },
    { label: "Password must contain a special character(#@>^)", met: /[#@>\^]/.test(password) },
  ];

  const unmetPasswordRequirements = passwordRequirements
    .filter((req) => !req.met)
    .map((req) => req.label);

  function validateField(name: string, value: string) {
    const labels: Record<string, string> = {
      fullName: "Full Name",
      email: "Email",
      password: "Password",
      confirmPassword: "Confirm Password",
    };
    if (!value.trim()) {
      return `${labels[name]} field Cannot Be Empty`;
    }
    if (name === "fullName") {
      if (!/^[\p{L}\s'.-]+$/u.test(value.trim())) {
        return "Full Name Must Use Letters";
      }
      const words = value.trim().split(/\s+/);
      if (words.length < 2) {
        return "Full Name must contain at least 2 names";
      }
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
    const isMatchError =
      name === "confirmPassword" && value.trim().length > 0 && value !== password;
    setValidFields((prev) => ({ ...prev, [name]: !err && !isMatchError }));
  }

  function handleChange(name: string, value: string) {
    if (name === "fullName") setFullName(value);
    if (name === "email") setEmail(value);
    if (name === "password") setPassword(value);
    if (name === "confirmPassword") setConfirmPassword(value);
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
      fullName: validateField("fullName", fullName),
      email: validateField("email", email),
      password: validateField("password", password),
      confirmPassword: validateField("confirmPassword", confirmPassword),
    };
    setFieldErrors(newErrors);
    setTouched({ fullName: true, email: true, password: true, confirmPassword: true });

    if (Object.values(newErrors).some((e) => e)) {
      setLoading(false);
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      setLoading(false);
      return;
    }

    if (unmetPasswordRequirements.length > 0) {
      setError(
        `Password must meet all requirements: ${unmetPasswordRequirements
          .map((label) => label.toLowerCase())
          .join(", ")}`
      );
      setLoading(false);
      return;
    }

    try {
      const normalizedEmail = email.trim().toLowerCase();
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: fullName.trim(),
          email: normalizedEmail,
          password,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Registration failed");
      }

      const result = await signIn("credentials", {
        email: normalizedEmail,
        password,
        redirect: false,
      });

      if (result?.error) {
        throw new Error("Account created but sign-in failed. Please try logging in.");
      }

      // Hard-navigate so the session cookie is sent on a full page load
      // (avoids the NextAuth client-side redirect/cookie race).
      window.location.assign("/onboarding");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-start justify-center bg-surface px-4 pt-16 pb-10 sm:px-6 sm:pt-24">
      <div className="w-full max-w-md">
        <BrandLogoHeader />
        <h1 className="mb-6 text-center text-on-surface sm:mb-8" style={{ fontSize: "clamp(1.25rem, 3vw, 1.5rem)", fontWeight: 500, letterSpacing: "-0.015rem", lineHeight: "1.5" }}>
          Create your account
        </h1>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="fullName" className="mb-1 block text-sm font-medium text-on-surface-variant">
              Full Name
            </label>
            <input
              id="fullName"
              name="fullName"
              type="text"
              value={fullName}
              onChange={(e) => handleChange("fullName", e.target.value)}
              onBlur={(e) => handleBlur("fullName", e.target.value)}
              className={`w-full min-h-11 rounded-lg border border-outline-variant px-4 py-2 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary ${validFields.fullName ? "bg-primary-container" : "bg-surface-container-lowest"}`}
            />
            {touched.fullName && fieldErrors.fullName && (
              <p className="mt-1 text-sm text-error">{fieldErrors.fullName}</p>
            )}
          </div>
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
            <ul className="mt-2 space-y-1 text-xs">
              {passwordRequirements.map((req) => (
                <li key={req.label} className={req.met ? "text-primary" : "text-on-surface-variant"}>
                  {req.met ? "\u2713 " : "\u25CB "}{req.label}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <label htmlFor="confirmPassword" className="mb-1 block text-sm font-medium text-on-surface-variant">
              Confirm Password
            </label>
            <input
              id="confirmPassword"
              name="confirmPassword"
              type="password"
              value={confirmPassword}
              onChange={(e) => handleChange("confirmPassword", e.target.value)}
              onBlur={(e) => handleBlur("confirmPassword", e.target.value)}
              className={`w-full min-h-11 rounded-lg border border-outline-variant px-4 py-2 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary ${validFields.confirmPassword ? "bg-primary-container" : "bg-surface-container-lowest"}`}
            />
            {touched.confirmPassword && fieldErrors.confirmPassword && (
              <p className="mt-1 text-sm text-error">{fieldErrors.confirmPassword}</p>
            )}
            {confirmPassword.trim() && !passwordsMatch && (
              <p className="mt-1 text-sm text-error">Passwords do not match</p>
            )}
          </div>

          {error && <p className="text-sm text-error">{error}</p>}

          <button
            type="submit"
            disabled={loading || !fullName.trim() || !email.trim() || !password.trim() || !confirmPassword.trim() || !passwordsMatch || unmetPasswordRequirements.length > 0}
            className="w-full min-h-11 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-primary hover:bg-primary-light disabled:opacity-50"
          >
            {loading ? "Creating account..." : "Create Account"}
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
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-primary hover:text-primary-light">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
