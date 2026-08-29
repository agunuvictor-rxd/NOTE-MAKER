"use client";

import Link from "next/link";
import { PLANS, formatPrice } from "@/lib/config";

function HomeContent() {
  return (
    <>
      <section className="mx-auto max-w-6xl px-4 pt-6 pb-4 sm:px-6 sm:pt-10 sm:pb-6">
        <div
          className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary via-primary-light to-[#8b3fd6] px-6 py-14 text-center sm:rounded-3xl sm:px-12 sm:py-20 md:px-16 md:py-28"
        >
          <div className="pointer-events-none absolute inset-0 opacity-[0.07]">
            <div className="absolute -left-20 -top-20 h-48 w-48 rounded-full bg-white sm:h-72 sm:w-72" />
            <div className="absolute -bottom-24 -right-16 h-56 w-56 rounded-full bg-white sm:h-80 sm:w-80" />
            <div className="absolute left-1/2 top-1/2 h-32 w-32 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white sm:h-48 sm:w-48" />
          </div>

          <div className="relative z-10">
            <h1
              className="mb-4 text-on-primary sm:mb-5"
              style={{ fontSize: "clamp(2rem, 5vw, 3.5rem)", fontWeight: 500, letterSpacing: "-0.14rem", lineHeight: "1.25" }}
            >
              Your notes, typed.
            </h1>
            <p
              className="mx-auto mb-8 max-w-md px-2 text-on-primary/80 sm:mb-10 sm:max-w-xl"
              style={{ fontSize: "clamp(0.95rem, 2vw, 1.125rem)", lineHeight: "1.6" }}
            >
              Upload photos of handwritten notes and get back clean, editable
              documents in seconds.
            </p>
            <div className="flex flex-col items-center justify-center gap-3 sm:flex-row sm:gap-4">
              <Link
                href="/register"
                className="w-full rounded-xl bg-on-primary px-8 py-3.5 text-base font-semibold text-primary shadow-lg transition-colors hover:bg-white sm:w-auto"
              >
                Get Started Free
              </Link>
              <button
                type="button"
                onClick={() => document.getElementById("pricing")?.scrollIntoView({ behavior: "smooth" })}
                className="w-full rounded-xl border border-white/30 bg-white/10 px-8 py-3.5 text-base font-semibold text-on-primary backdrop-blur-sm transition-colors hover:bg-white/20 sm:w-auto"
              >
                View Pricing
              </button>
            </div>
            <p className="mt-6 text-sm text-on-primary/70">
              Already have an account?{" "}
              <Link href="/login" className="font-semibold text-on-primary underline underline-offset-2 hover:text-white">
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </section>

      <section id="features" className="bg-surface-container-lowest py-12 sm:py-16">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <h2
            className="mb-10 text-center text-on-surface sm:mb-12"
            style={{ fontSize: "clamp(1.5rem, 3vw, 2rem)", fontWeight: 500, letterSpacing: "-0.031rem", lineHeight: "1.4" }}
          >
            How it works
          </h2>
          <div className="grid gap-10 sm:grid-cols-2 sm:gap-8 md:grid-cols-3 md:gap-12">
            <div className="text-center">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary-container text-xl font-bold text-on-primary-container">
                1
              </div>
              <h3 className="mb-2 font-semibold text-on-surface" style={{ fontSize: "1rem" }}>
                Upload
              </h3>
              <p className="text-sm text-on-surface-variant" style={{ fontSize: "0.875rem", lineHeight: "1.3125rem" }}>
                Snap a photo or upload images of your handwritten notes. Supports
                JPG, PNG, HEIC, and WebP up to 15MB each.
              </p>
            </div>
            <div className="text-center">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary-container text-xl font-bold text-on-primary-container">
                2
              </div>
              <h3 className="mb-2 font-semibold text-on-surface" style={{ fontSize: "1rem" }}>
                Transcribe
              </h3>
              <p className="text-sm text-on-surface-variant" style={{ fontSize: "0.875rem", lineHeight: "1.3125rem" }}>
                AI-powered transcription converts your handwriting into clean,
                structured text with headings, paragraphs, and lists.
              </p>
            </div>
            <div className="text-center sm:col-span-2 md:col-span-1">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary-container text-xl font-bold text-on-primary-container">
                3
              </div>
              <h3 className="mb-2 font-semibold text-on-surface" style={{ fontSize: "1rem" }}>
                Export
              </h3>
              <p className="text-sm text-on-surface-variant" style={{ fontSize: "0.875rem", lineHeight: "1.3125rem" }}>
                Download your notes as a polished .docx or .pdf document, ready
                to share or submit.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section id="pricing" className="py-12 sm:py-16">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <h2
            className="mb-10 text-center text-on-surface sm:mb-12"
            style={{ fontSize: "clamp(1.5rem, 3vw, 2rem)", fontWeight: 500, letterSpacing: "-0.031rem", lineHeight: "1.4" }}
          >
            Simple pricing
          </h2>
          <div className="grid gap-6 sm:grid-cols-2 sm:gap-8 md:grid-cols-3">
            {(Object.entries(PLANS) as [string, (typeof PLANS)[keyof typeof PLANS]][]).map(
              ([key, plan]) => (
                <div
                  key={key}
                  className="rounded-xl border border-outline-variant bg-surface-container-lowest p-6 shadow-sm sm:p-8"
                >
                  <h3 className="text-lg font-semibold text-on-surface">{plan.name}</h3>
                  <div className="mt-4 text-4xl font-bold text-on-surface">
                    {plan.monthlyPrice === 0
                      ? "Free"
                      : formatPrice(plan.monthlyPrice)}
                    {plan.monthlyPrice > 0 && (
                      <span className="text-base font-normal text-on-surface-variant">/mo</span>
                    )}
                  </div>
                  <ul className="mt-6 space-y-3 text-sm text-on-surface-variant">
                    <li>{plan.pagesPerMonth} pages / month</li>
                    <li>{plan.docxExport ? ".docx export included" : "PDF export only"}</li>
                    <li>AI transcription</li>
                    <li>Image embedding</li>
                  </ul>
                  <Link
                    href="/register"
                    className="mt-8 block min-h-11 rounded-lg bg-primary px-4 py-2.5 text-center text-sm font-semibold text-on-primary hover:bg-primary-light"
                  >
                    {plan.monthlyPrice === 0 ? "Start Free" : "Subscribe"}
                  </Link>
                </div>
              )
            )}
          </div>
        </div>
      </section>

      <TestimonialsContent />

      <ContactContent />
    </>
  );
}

export default function MarketingPage() {
  return <HomeContent />;
}

function TestimonialsContent() {
  return (
    <section id="testimonials" className="bg-surface px-4 py-12 sm:px-6 sm:py-16">
      <div className="mx-auto max-w-5xl text-center">
        <h2
          className="mb-4 text-on-surface"
          style={{ fontSize: "clamp(1.5rem, 3vw, 2rem)", fontWeight: 500, letterSpacing: "-0.031rem", lineHeight: "1.4" }}
        >
          Loved by students
        </h2>
        <p
          className="mb-10 text-on-surface-variant sm:mb-12"
          style={{ fontSize: "clamp(0.95rem, 2vw, 1.125rem)", lineHeight: "1.6" }}
        >
          See what students across Nigeria are saying about NoteScan.
        </p>

        <div className="grid gap-6 sm:grid-cols-2 sm:gap-8 lg:grid-cols-3">
          <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 text-left shadow-sm sm:p-6">
            <div className="mb-3 flex gap-0.5 text-primary">
              {"★★★★★"}
            </div>
            <p className="mb-4 text-sm leading-relaxed text-on-surface-variant">
              &ldquo;I used to spend hours retyping my lecture notes. NoteScan
              does it in seconds and the formatting is spot on.&rdquo;
            </p>
            <p className="text-sm font-semibold text-on-surface">Amina K.</p>
            <p className="text-xs text-on-surface-variant">University of Lagos</p>
          </div>

          <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 text-left shadow-sm sm:p-6">
            <div className="mb-3 flex gap-0.5 text-primary">
              {"★★★★★"}
            </div>
            <p className="mb-4 text-sm leading-relaxed text-on-surface-variant">
              &ldquo;The batch upload is a game changer. I photograph a full
              chapter and get a clean document back. Highly recommend.&rdquo;
            </p>
            <p className="text-sm font-semibold text-on-surface">David O.</p>
            <p className="text-xs text-on-surface-variant">
              Obafemi Awolowo University
            </p>
          </div>

          <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 text-left shadow-sm sm:p-6">
            <div className="mb-3 flex gap-0.5 text-primary">
              {"★★★★★"}
            </div>
            <p className="mb-4 text-sm leading-relaxed text-on-surface-variant">
              &ldquo;Finally something that actually reads my handwriting.
              The .docx export saves me so much time before deadlines.&rdquo;
            </p>
            <p className="text-sm font-semibold text-on-surface">Sarah M.</p>
            <p className="text-xs text-on-surface-variant">
              University of Ibadan
            </p>
          </div>

          <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 text-left shadow-sm sm:p-6">
            <div className="mb-3 flex gap-0.5 text-primary">
              {"★★★★★"}
            </div>
            <p className="mb-4 text-sm leading-relaxed text-on-surface-variant">
              &ldquo;I was skeptical at first but the accuracy blew me away. Even
              my messy chemistry notes came out perfectly structured.&rdquo;
            </p>
            <p className="text-sm font-semibold text-on-surface">Chidinma A.</p>
            <p className="text-xs text-on-surface-variant">
              University of Nigeria
            </p>
          </div>

          <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 text-left shadow-sm sm:p-6">
            <div className="mb-3 flex gap-0.5 text-primary">
              {"★★★★★"}
            </div>
            <p className="mb-4 text-sm leading-relaxed text-on-surface-variant">
              &ldquo;As a law student I take hundreds of pages of notes. NoteScan
              turns them into organised documents I can search through.&rdquo;
            </p>
            <p className="text-sm font-semibold text-on-surface">Emeka N.</p>
            <p className="text-xs text-on-surface-variant">
              Ahmadu Bello University
            </p>
          </div>

          <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 text-left shadow-sm sm:p-6">
            <div className="mb-3 flex gap-0.5 text-primary">
              {"★★★★★"}
            </div>
            <p className="mb-4 text-sm leading-relaxed text-on-surface-variant">
              &ldquo;The PDF export is so clean I submit it directly to my
              supervisors. No more retyping before group presentations.&rdquo;
            </p>
            <p className="text-sm font-semibold text-on-surface">Fatima B.</p>
            <p className="text-xs text-on-surface-variant">
              Bayero University Kano
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function ContactContent() {
  return (
    <section id="contact" className="bg-surface-container-lowest px-4 py-12 sm:px-6 sm:py-16">
      <div className="mx-auto max-w-5xl">
        <h2
          className="mb-4 text-center text-on-surface"
          style={{ fontSize: "clamp(1.5rem, 3vw, 2rem)", fontWeight: 500, letterSpacing: "-0.031rem", lineHeight: "1.4" }}
        >
          Get in touch
        </h2>
        <p
          className="mb-10 text-center text-on-surface-variant sm:mb-12"
          style={{ fontSize: "clamp(0.95rem, 2vw, 1.125rem)", lineHeight: "1.6" }}
        >
          Have a question, feedback, or need help? We&apos;d love to hear from you.
        </p>

        <div className="grid gap-8 sm:grid-cols-2 sm:gap-10">
          <div className="space-y-6">
            <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 shadow-sm sm:p-6">
              <h3 className="mb-2 text-sm font-semibold text-on-surface">Email us</h3>
              <p className="text-sm text-on-surface-variant">
                For general enquiries, support, or partnership requests.
              </p>
              <a
                href="mailto:hello@notescan.app"
                className="mt-2 inline-block text-sm font-medium text-primary hover:text-primary-light"
              >
                hello@notescan.app
              </a>
            </div>

            <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 shadow-sm sm:p-6">
              <h3 className="mb-3 text-sm font-semibold text-on-surface">Follow us</h3>
              <div className="flex gap-3">
                <a href="#" className="flex h-11 w-11 items-center justify-center rounded-lg border border-outline-variant text-on-surface-variant transition-colors hover:bg-surface-dim hover:text-on-surface" aria-label="Twitter">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" /></svg>
                </a>
                <a href="#" className="flex h-11 w-11 items-center justify-center rounded-lg border border-outline-variant text-on-surface-variant transition-colors hover:bg-surface-dim hover:text-on-surface" aria-label="Instagram">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="2" width="20" height="20" rx="5" /><circle cx="12" cy="12" r="5" /><circle cx="17.5" cy="6.5" r="1.5" /></svg>
                </a>
                <a href="#" className="flex h-11 w-11 items-center justify-center rounded-lg border border-outline-variant text-on-surface-variant transition-colors hover:bg-surface-dim hover:text-on-surface" aria-label="LinkedIn">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" /></svg>
                </a>
              </div>
            </div>

            <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 shadow-sm sm:p-6">
              <h3 className="mb-2 text-sm font-semibold text-on-surface">FAQ</h3>
              <ul className="space-y-2 text-sm text-on-surface-variant">
                <li>
                  <a href="#pricing" className="hover:text-on-surface">What plans are available?</a>
                </li>
                <li>
                  <a href="#features" className="hover:text-on-surface">How does NoteScan work?</a>
                </li>
                <li>
                  <span>What file formats are supported?</span>
                  <span className="ml-1 text-on-surface">JPG, PNG, HEIC, and WebP up to 15MB.</span>
                </li>
              </ul>
            </div>
          </div>

          <div className="rounded-xl border border-outline-variant bg-surface-container-lowest p-5 shadow-sm sm:p-6">
            <h3 className="mb-4 text-sm font-semibold text-on-surface">Send a message</h3>
            <form className="space-y-4">
              <div>
                <label htmlFor="name" className="mb-1 block text-sm font-medium text-on-surface-variant">
                  Name
                </label>
                <input
                  id="name"
                  type="text"
                  placeholder="Your name"
                  className="w-full min-h-11 rounded-lg border border-outline-variant bg-surface px-4 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
              <div>
                <label htmlFor="email" className="mb-1 block text-sm font-medium text-on-surface-variant">
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  placeholder="you@example.com"
                  className="w-full min-h-11 rounded-lg border border-outline-variant bg-surface px-4 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
              <div>
                <label htmlFor="message" className="mb-1 block text-sm font-medium text-on-surface-variant">
                  Message
                </label>
                <textarea
                  id="message"
                  rows={4}
                  placeholder="How can we help?"
                  className="w-full resize-none rounded-lg border border-outline-variant bg-surface px-4 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
              <button
                type="submit"
                className="w-full min-h-11 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary hover:bg-primary-light"
              >
                Send Message
              </button>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
