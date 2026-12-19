import { ArrowLeft, ArrowRight, Mail, Ruler, ShieldCheck, Sparkles } from "lucide-react";

import { APP_NAME, APP_SUBTITLE, APP_WORDMARK } from "@/deskspace/brand";

interface AboutPageProps {
  onOpenStudio: () => void;
}

export function AboutPage({ onOpenStudio }: AboutPageProps) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col justify-between px-6 py-10 text-[#edf1f5] sm:px-10 sm:py-14">
      <div className="space-y-10">
        <header className="flex items-center justify-between gap-4 border-b border-white/10 pb-6">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onOpenStudio();
            }}
            className="inline-flex items-center gap-2.5 text-white transition-opacity hover:opacity-85"
          >
            <svg viewBox="0 0 64 64" className="size-4 shrink-0" aria-hidden="true" fill="none">
              <path d="M10.41 10.41H50.41L10.41 50.41Z" fill="#e58f3c" />
              <path d="M53.59 13.59V53.59H13.59Z" fill="currentColor" />
            </svg>
            <span className="font-mono text-xs font-semibold tracking-[0.2em]">{APP_WORDMARK}</span>
          </a>

          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onOpenStudio();
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.05] px-3.5 py-1.5 font-mono text-[11px] text-white/80 transition-colors hover:border-white/30 hover:text-white"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            <span>Back to Studio</span>
          </a>
        </header>

        <section className="space-y-4">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#e58f3c]">
            About {APP_NAME}
          </p>
          <h1 className="text-3xl font-bold tracking-[-0.03em] text-white sm:text-5xl">
            {APP_NAME} — {APP_SUBTITLE}
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-white/75">
            {APP_NAME} is an independent, browser-native 3D desk planning tool built for remote
            workers, gamers, engineers, and studio creators. Instead of guessing whether a 34-inch
            ultrawide, monitor arm, PC tower, and studio monitors will fit your desk, {APP_NAME}{" "}
            lets you test exact centimetre dimensions and clearance envelopes in interactive 3D
            before you spend a dime.
          </p>
        </section>

        <section className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <Ruler className="mb-3 size-5 text-[#e58f3c]" aria-hidden="true" />
            <h2 className="font-mono text-xs font-semibold uppercase tracking-[0.12em] text-white">
              Exact Dimensions
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-white/65">
              Every desk, monitor, stand, and peripheral uses editable example dimensions in
              centimetres with live overhang and overlap checks.
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <ShieldCheck className="mb-3 size-5 text-[#5ec79a]" aria-hidden="true" />
            <h2 className="font-mono text-xs font-semibold uppercase tracking-[0.12em] text-white">
              Free &amp; Private
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-white/65">
              100% free to use with zero account required. Your layouts stay locally in your
              browser and share cleanly via URL.
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <Sparkles className="mb-3 size-5 text-[#38bdf8]" aria-hidden="true" />
            <h2 className="font-mono text-xs font-semibold uppercase tracking-[0.12em] text-white">
              Built for Craft
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-white/65">
              Created independently with Three.js, React, and real-time fit solving so you can
              switch between Studio, Toon, and CAD views effortlessly.
            </p>
          </div>
        </section>

        <section
          aria-labelledby="contact-heading"
          className="rounded-2xl border border-white/12 bg-white/[0.03] p-6"
        >
          <h2 id="contact-heading" className="text-lg font-semibold text-white">
            Get in Touch
          </h2>
          <p className="mt-1.5 text-sm text-white/70">
            Have a feature request, hardware dimension to add, or bug to report? Reach out directly
            by email or use the in-app feedback form inside the studio.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <a
              href="mailto:hello@kerf.embarko.app"
              className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/[0.06] px-4 py-2 font-mono text-xs text-white transition-colors hover:border-[#e58f3c]/60 hover:text-[#e58f3c]"
            >
              <Mail className="size-3.5 text-[#e58f3c]" aria-hidden="true" />
              <span>hello@kerf.embarko.app</span>
            </a>

            <button
              type="button"
              onClick={onOpenStudio}
              className="inline-flex items-center gap-2 rounded-full bg-[#e58f3c] px-5 py-2 font-mono text-xs font-semibold uppercase tracking-[0.1em] text-[#090b0e] transition-opacity hover:opacity-90"
            >
              <span>Enter 3D Studio</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        </section>
      </div>

      <footer className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-6 font-mono text-[11px] text-white/45">
        <span>{APP_NAME} · Precision 3D Desk Setup &amp; Fit Planner</span>
        <a href="mailto:hello@kerf.embarko.app" className="hover:text-white">
          hello@kerf.embarko.app
        </a>
      </footer>
    </main>
  );
}
