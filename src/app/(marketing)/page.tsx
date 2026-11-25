"use client";

import Link from "next/link";
import { PLANS, formatPrice } from "@/lib/config";

const featureIcons = {
  bolt: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden="true">
      <path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H13L13 2z" strokeLinejoin="round" />
    </svg>
  ),
  brain: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden="true">
      <path d="M12 3a4 4 0 0 0-4 4 3.5 3.5 0 0 0-3.5 3.5c0 .7.2 1.35.55 1.9A3.5 3.5 0 0 0 7.5 19a3.5 3.5 0 0 0 3.5 2h2a3.5 3.5 0 0 0 3.5-2 3.5 3.5 0 0 0 2.45-1.6c.35-.55.55-1.2.55-1.9A3.5 3.5 0 0 0 16 7a4 4 0 0 0-4-4z" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12 8v8M9 10h6" strokeLinecap="round" />
    </svg>
  ),
  layers: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden="true">
      <path d="m12 2 9 5-9 5-9-5 9-5z" strokeLinejoin="round" />
      <path d="m3 12 9 5 9-5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="m3 16.5 9 5 9-5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
} as const;

function PreviewCard() {
  return (
    <div className="relative mx-auto w-full max-w-md">
      <div className="pointer-events-none absolute -inset-x-8 top-6 h-40 rounded-full bg-primary/30 blur-3xl" aria-hidden="true" />
      <div className="relative overflow-hidden rounded-3xl border border-outline-variant bg-surface shadow-xl transition duration-300 hover:-translate-y-1 hover:shadow-2xl">
        <div className="flex items-center justify-between border-b border-outline-variant bg-surface-container-low px-4 py-3">
          <div className="flex items-center gap-2 text-[11px] font-medium text-on-surface-variant">
            <span className="h-2 w-2 rounded-full bg-tertiary" aria-hidden="true" />
            <span>Preview</span>
          </div>
          <span className="rounded-full bg-primary-container px-2.5 py-0.5 text-[10px] font-semibold text-on-primary-container">
            NoteScan · OCR+AI
          </span>
        </div>
        <div className="bg-surface-container-low p-4 sm:p-6">
          <div className="mx-auto max-w-sm rounded-2xl border border-outline-variant bg-surface shadow-sm px-5 py-6">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex -space-x-1">
                <span className="h-6 w-6 rounded-full bg-primary" aria-hidden="true" />
                <span className="h-6 w-6 rounded-full bg-secondary" aria-hidden="true" />
                <span className="h-6 w-6 rounded-full bg-tertiary" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <div className="h-2 w-24 rounded-full bg-surface-variant" />
                <div className="h-1.5 w-16 rounded-full bg-surface-variant" />
              </div>
            </div>
            <div className="mb-2 space-y-2">
              <div className="h-2.5 w-full rounded-full bg-primary/25" />
              <div className="h-2.5 w-5/6 rounded-full bg-surface-variant" />
              <div className="h-2.5 w-4/6 rounded-full bg-surface-variant" />
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {[
                { label: "Heading", icon: "H", color: "bg-primary/15 text-primary" },
                { label: "List", icon: "⁃", color: "bg-secondary/15 text-secondary" },
                { label: "OCR", icon: "Aa", color: "bg-tertiary/15 text-tertiary" },
              ].map((t) => (
                <span key={t.label} className={`inline-flex items-center justify-center gap-1 rounded-full px-2 py-1 text-[10px] font-semibold ${t.color}`}>
                  <span className="text-[11px] leading-none">{t.icon}</span>
                  {t.label}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
      <p className="mt-4 text-center text-xs text-on-surface-variant">
        Smart reconstruction of your notes: headings, lists, tables and paragraphs.
      </p>
    </div>
  );
}

function HomeContent() {
  return (
    <>
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -top-24 left-1/2 h-[30rem] w-[30rem] -translate-x-1/2 rounded-full bg-primary/20 blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -right-16 top-24 h-64 w-64 rounded-full bg-tertiary/20 blur-3xl" aria-hidden="true" />
        <div className="relative mx-auto flex max-w-6xl flex-col items-center gap-10 px-4 pb-14 pt-6 sm:px-6 lg:flex-row lg:items-center lg:gap-16 lg:px-14 lg:pb-28 lg:pt-16">
          <div className="flex w-full flex-1 flex-col gap-5">
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-outline-variant bg-surface-container-lowest px-3 py-1 text-[11px] font-medium text-on-surface-variant shadow-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-tertiary" aria-hidden="true" />
              Convert, organize and study with AI
            </span>

            <div className="space-y-3">
              <h1
                className="text-left leading-tight tracking-tight text-on-surface"
                style={{ fontSize: "clamp(1.5rem, 5vw, 3rem)", fontWeight: 800 }}
              >
                Your handwritten notes,{" "}
                <span className="bg-gradient-to-r from-primary via-[#8b3fd6] to-secondary bg-clip-text text-transparent">
                  typed
                </span>{" "}
                in seconds.
              </h1>
              <p
                className="max-w-xl text-on-surface-variant"
                style={{ fontSize: "clamp(0.95rem, 2vw, 1.125rem)", lineHeight: "1.6" }}
              >
                NoteScan turns photos of handwritten notes into clean, structured,
                editable documents — with accurate AI transcription, headings, lists
                and embedded diagrams.
              </p>
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-3">
              <Link
                href="/register"
                className="group inline-flex min-h-12 items-center gap-2 rounded-xl bg-primary px-7 py-3 text-base font-semibold text-on-primary shadow-lg shadow-primary/30 transition-all hover:bg-primary-light hover:shadow-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                Get started free
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true">
                  <path d="M5 12h14m-6-6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </Link>
              <Link
                href="/ai"
                className="inline-flex min-h-12 items-center rounded-xl border border-outline-variant bg-surface-container-lowest px-6 py-3 text-sm font-medium text-on-surface transition-colors hover:bg-surface-dim hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                Explore the AI Center
              </Link>
            </div>

            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-3 text-[11px] text-on-surface-variant">
              <div className="flex items-center gap-2">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5 text-success" aria-hidden="true">
                  <path d="m5 13 4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Fast &amp; secure conversion
              </div>
              <div className="flex items-center gap-2">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5 text-success" aria-hidden="true">
                  <path d="m5 13 4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Preserves tables &amp; sections
              </div>
              <div className="flex items-center gap-2">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5 text-success" aria-hidden="true">
                  <path d="m5 13 4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Understands your notes with AI
              </div>
            </div>
          </div>

          <div className="w-full flex-1">
            <PreviewCard />
          </div>
        </div>
      </section>

      <section id="features" className="relative border-t border-outline-variant bg-surface-container-lowest py-12 sm:py-16">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="mb-8 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <h2
                className="text-on-surface"
                style={{ fontSize: "clamp(1.5rem, 3vw, 2rem)", fontWeight: 600 }}
              >
                Designed for students, creators and professionals
              </h2>
              <p className="mt-1 max-w-xl text-sm text-on-surface-variant">
                NoteScan combines advanced OCR with AI to always give you the best
                possible result.
              </p>
            </div>
            <a href="/pricing" className="group inline-flex items-center gap-1 text-xs font-medium text-primary transition-colors hover:text-primary-light">
              See plans
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true">
                <path d="M5 12h14m-6-6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </a>
          </div>

          <div className="mb-8 grid grid-cols-2 gap-3 rounded-2xl border border-outline-variant bg-surface p-5 shadow-sm sm:grid-cols-4 sm:p-6">
            {[
              { value: "3+", label: "AI capabilities" },
              { value: ".docx", label: "Editable exports" },
              { value: "100%", label: "Server-side, private" },
              { value: "24/7", label: "Study anytime" },
            ].map((stat) => (
              <div key={stat.label} className="text-center">
                <p className="bg-gradient-to-r from-primary to-secondary bg-clip-text text-2xl font-bold text-transparent sm:text-3xl">
                  {stat.value}
                </p>
                <p className="mt-1 text-xs text-on-surface-variant">{stat.label}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            <div className="group rounded-2xl border border-outline-variant bg-surface p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-lg">
              <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-primary/15 text-primary transition-colors group-hover:bg-primary group-hover:text-on-primary">
                {featureIcons.bolt}
              </div>
              <h3 className="mb-1.5 text-base font-semibold text-on-surface">
                Accurate handwriting conversion
              </h3>
              <p className="text-sm leading-relaxed text-on-surface-variant">
                Preserves structure, headings and tables so you don&apos;t have to
                rebuild the document.
              </p>
            </div>
            <div className="group rounded-2xl border border-outline-variant bg-surface p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-lg">
              <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-secondary/15 text-secondary transition-colors group-hover:bg-secondary group-hover:text-on-secondary">
                {featureIcons.brain}
              </div>
              <h3 className="mb-1.5 text-base font-semibold text-on-surface">
                OCR + AI for handwritten notes
              </h3>
              <p className="text-sm leading-relaxed text-on-surface-variant">
                Turn photos of your notes into clean, organized and editable
                documents.
              </p>
            </div>
            <div className="group rounded-2xl border border-outline-variant bg-surface p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-lg">
              <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-tertiary/15 text-tertiary transition-colors group-hover:bg-tertiary group-hover:text-on-tertiary">
                {featureIcons.layers}
              </div>
              <h3 className="mb-1.5 text-base font-semibold text-on-surface">
                .docx &amp; .pdf export
              </h3>
              <p className="text-sm leading-relaxed text-on-surface-variant">
                Download your typed notes ready to study, share or submit.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section id="how-it-works" className="border-t border-outline-variant bg-surface py-12 sm:py-16">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <div className="mb-8 text-center">
            <h2
              className="mb-2 text-on-surface"
              style={{ fontSize: "clamp(1.5rem, 3vw, 2rem)", fontWeight: 600 }}
            >
              How NoteScan works
            </h2>
            <p className="mx-auto max-w-xl text-sm text-on-surface-variant">
              Three simple steps from photo to a clean, typed document.
            </p>
          </div>
          <div className="relative grid gap-8 md:grid-cols-3">
            <div
              className="absolute left-0 right-0 top-7 hidden h-px bg-gradient-to-r from-primary/0 via-outline-variant to-primary/0 md:block"
              aria-hidden="true"
            />
            {[
              {
                step: "1",
                title: "Upload your photos",
                detail:
                  "Drag photos of your handwritten notes from your phone or computer. Supports JPG, PNG, HEIC and WebP.",
              },
              {
                step: "2",
                title: "Let AI do the work",
                detail:
                  "Our model transcribes your handwriting, structures the text and embeds your diagrams.",
              },
              {
                step: "3",
                title: "Download & edit",
                detail:
                  "Get a clean, editable .docx or .pdf document, ready to study or share.",
              },
            ].map((s) => (
              <div key={s.step} className="relative flex flex-col items-center text-center">
                <div className="relative z-10 mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-secondary text-lg font-bold text-on-primary shadow-lg shadow-primary/30">
                  {s.step}
                </div>
                <h3 className="text-base font-semibold text-on-surface">{s.title}</h3>
                <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-on-surface-variant">{s.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="pricing" className="border-t border-outline-variant bg-surface-container-lowest py-12 sm:py-16">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <h2
            className="mb-10 text-center text-on-surface sm:mb-12"
            style={{ fontSize: "clamp(1.5rem, 3vw, 2rem)", fontWeight: 600, letterSpacing: "-0.031rem", lineHeight: "1.4" }}
          >
            Simple, transparent pricing
          </h2>
          <div className="grid gap-6 sm:grid-cols-2 sm:gap-8 md:grid-cols-3">
            {(Object.entries(PLANS) as [string, (typeof PLANS)[keyof typeof PLANS]][]).map(
              ([key, plan]) => {
                const isFeatured = key === "UNLIMITED";
                return (
                <div
                  key={key}
                  className={`relative flex flex-col rounded-2xl border p-6 shadow-sm transition-all hover:-translate-y-0.5 sm:p-8 ${
                    key === "FREE"
                      ? "rounded-tl-3xl bg-surface"
                      : "rounded-tr-3xl"
                  } ${
                    isFeatured
                      ? "border-primary bg-primary-container/25 ring-1 ring-primary shadow-lg"
                      : "border-outline-variant bg-surface"
                  }`}
                >
                  {isFeatured && (
                    <span className="absolute -top-3 left-8 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-on-primary shadow">
                      Most popular
                    </span>
                  )}
                  <h3 className="text-lg font-semibold text-on-surface">{plan.name}</h3>
                  <div className="mt-4 text-4xl font-bold tracking-tight text-on-surface">
                    {plan.monthlyPrice === 0
                      ? "Free"
                      : formatPrice(plan.monthlyPrice)}
                    {plan.monthlyPrice > 0 && (
                      <span className="text-base font-normal text-on-surface-variant">/mo</span>
                    )}
                  </div>
                  <ul className="mt-6 flex-1 space-y-3 text-sm text-on-surface-variant">
                    <li className="flex items-start gap-2.5">
                      <svg viewBox="0 0 16 16" fill="none" className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true"><path d="M3 8.5 6.5 12 13 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
                      {plan.pagesPerMonth} pages / month
                    </li>
                    <li className="flex items-start gap-2.5">
                      <svg viewBox="0 0 16 16" fill="none" className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true"><path d="M3 8.5 6.5 12 13 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
                      {plan.docxExport ? ".docx export included" : "PDF export"}
                    </li>
                    <li className="flex items-start gap-2.5">
                      <svg viewBox="0 0 16 16" fill="none" className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true"><path d="M3 8.5 6.5 12 13 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
                      AI transcription
                    </li>
                    <li className="flex items-start gap-2.5">
                      <svg viewBox="0 0 16 16" fill="none" className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true"><path d="M3 8.5 6.5 12 13 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
                      Image embedding
                    </li>
                  </ul>
                  <Link
                    href="/register"
                    className={`mt-8 block min-h-12 rounded-xl px-4 py-3 text-center text-sm font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                      isFeatured
                        ? "bg-primary text-on-primary shadow-lg shadow-primary/30 hover:bg-primary-light"
                        : "border border-outline-variant bg-surface-container text-on-surface hover:border-primary hover:bg-primary-container hover:text-on-primary-container"
                    }`}
                  >
                    {plan.monthlyPrice === 0 ? "Start free" : "Get " + plan.name}
                  </Link>
                </div>
                );
              }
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
          {[
            { quote: "I used to spend hours retyping my lecture notes. NoteScan does it in seconds and the formatting is spot on.", name: "Amina K.", school: "University of Lagos", tint: "bg-primary/15 text-primary" },
            { quote: "The batch upload is a game changer. I photograph a full chapter and get a clean document back. Highly recommend.", name: "David O.", school: "Obafemi Awolowo University", tint: "bg-secondary/15 text-secondary" },
            { quote: "Finally something that actually reads my handwriting. The .docx export saves me so much time before deadlines.", name: "Sarah M.", school: "University of Ibadan", tint: "bg-tertiary/15 text-tertiary" },
            { quote: "I was skeptical at first but the accuracy blew me away. Even my messy chemistry notes came out perfectly structured.", name: "Chidinma A.", school: "University of Nigeria", tint: "bg-primary/15 text-primary" },
            { quote: "As a law student I take hundreds of pages of notes. NoteScan turns them into organised documents I can search through.", name: "Emeka N.", school: "Ahmadu Bello University", tint: "bg-secondary/15 text-secondary" },
            { quote: "The PDF export is so clean I submit it directly to my supervisors. No more retyping before group presentations.", name: "Fatima B.", school: "Bayero University Kano", tint: "bg-tertiary/15 text-tertiary" },
          ].map((t) => (
            <div key={t.name} className="group flex flex-col rounded-2xl border border-outline-variant bg-surface-container-lowest p-5 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lg sm:p-6">
              <div className="mb-3 flex gap-0.5 text-primary">
                {"★★★★★"}
              </div>
              <p className="mb-5 flex-1 text-sm leading-relaxed text-on-surface-variant">
                &ldquo;{t.quote}&rdquo;
              </p>
              <div className="flex items-center gap-3 border-t border-outline-variant pt-4">
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ${t.tint}`}>
                  {t.name.split(" ").map((w) => w[0]).join("")}
                </span>
                <div>
                  <p className="text-sm font-semibold text-on-surface">{t.name}</p>
                  <p className="text-xs text-on-surface-variant">{t.school}</p>
                </div>
              </div>
            </div>
          ))}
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
                  <a href="#how-it-works" className="hover:text-on-surface">How does NoteScan work?</a>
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
