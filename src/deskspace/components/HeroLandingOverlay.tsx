import { ArrowRight, Check, Layers, Mail, Sparkles } from "lucide-react";

import { cx } from "@/lib/cx";
import type { DeskLayoutTemplate } from "../core/layoutTemplates";
import type { RenderStyle } from "../core/types";

interface HeroLandingOverlayProps {
  open: boolean;
  activeTemplateId: string | null;
  renderStyle: RenderStyle;
  templates: readonly DeskLayoutTemplate[];
  deskWidthCm: number;
  deskDepthCm: number;
  freeAreaPct: number;
  allFit: boolean;
  onSelectTemplate: (tpl: DeskLayoutTemplate) => void;
  onSelectRenderStyle: (style: RenderStyle, origin?: { x: number; y: number }) => void;
  onEnterStudio: () => void;
  onOpenFitCheck: () => void;
}

const HERO_PRESET_IDS = ["dorm_study", "coding_studio", "video_call"] as const;

export function HeroLandingOverlay({
  open,
  activeTemplateId,
  renderStyle,
  templates,
  deskWidthCm,
  deskDepthCm,
  freeAreaPct,
  allFit,
  onSelectTemplate,
  onSelectRenderStyle,
  onEnterStudio,
  onOpenFitCheck,
}: HeroLandingOverlayProps) {
  if (!open) return null;

  const heroTemplates = HERO_PRESET_IDS.map((id) => templates.find((t) => t.id === id)).filter(
    (t): t is DeskLayoutTemplate => Boolean(t),
  );

  return (
    <div
      role="region"
      aria-label="Welcome to Kerf 3D Desk Planner"
      className="pointer-events-none fixed inset-0 z-40 flex flex-col justify-between overflow-hidden"
    >
      {/* Asymmetric Scrim: keeps the live 3D desk 100% crisp on the right/top */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(0deg,rgba(9,11,15,0.96)_0%,rgba(9,11,15,0.82)_38%,rgba(9,11,15,0.28)_64%,transparent_100%)] min-[900px]:bg-[linear-gradient(96deg,rgba(9,11,15,0.95)_0%,rgba(9,11,15,0.8)_36%,rgba(9,11,15,0.24)_62%,transparent_84%)]"
      />

      {/* Top Bar: Geometric Mark + About/Contact Trust Links + Skip */}
      <div className="relative z-10 flex items-center justify-between gap-2 px-5 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-9 sm:pt-7">
        <div className="pointer-events-auto flex items-center gap-2.5 rounded-full border border-white/12 bg-[#0d1017]/75 px-3.5 py-1.5 backdrop-blur-xl">
          <svg viewBox="0 0 64 64" className="size-3.5 shrink-0 text-white" aria-hidden="true" fill="none">
            <path d="M10.41 10.41H50.41L10.41 50.41Z" fill="#e58f3c" />
            <path d="M53.59 13.59V53.59H13.59Z" fill="currentColor" />
          </svg>
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-white/90">
            3D Desk &amp; Clearance Studio
          </span>
        </div>

        <nav aria-label="Site links" className="pointer-events-auto flex items-center gap-2">
          <a
            href="/about"
            className="hidden rounded-full border border-white/12 bg-[#0d1017]/65 px-3 py-1.5 font-mono text-[10.5px] text-white/75 backdrop-blur-xl transition-colors hover:border-white/30 hover:text-white sm:inline-flex"
          >
            About
          </a>
          <a
            href="mailto:hello@kerf.embarko.app"
            className="hidden items-center gap-1.5 rounded-full border border-white/12 bg-[#0d1017]/65 px-3 py-1.5 font-mono text-[10.5px] text-white/75 backdrop-blur-xl transition-colors hover:border-white/30 hover:text-white md:inline-flex"
          >
            <Mail className="size-3 text-[#e58f3c]" aria-hidden="true" />
            <span>Contact</span>
          </a>
          <button
            type="button"
            onClick={onEnterStudio}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#0d1017]/70 px-3.5 py-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-white/80 backdrop-blur-xl transition-colors hover:border-white/35 hover:text-white"
          >
            <span>Skip to Studio</span>
            <ArrowRight className="size-3" aria-hidden="true" />
          </button>
        </nav>
      </div>

      {/* Main Editorial Hero Column + Bottom Interactive Morph Strip */}
      <div className="relative z-10 flex flex-col gap-5 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-9 sm:pb-8">
        <div className="pointer-events-auto max-w-[520px] space-y-4">
          {/* Live Telemetry Proof Pill */}
          <div className="inline-flex items-center gap-2 rounded-full border border-[#5ec79a]/35 bg-[#5ec79a]/10 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#8be0b8] backdrop-blur-md">
            <span className="size-1.5 animate-pulse rounded-full bg-[#5ec79a]" aria-hidden="true" />
            <span>
              Live 3D Stage · {deskWidthCm}×{deskDepthCm} cm ·{" "}
              {allFit ? `${freeAreaPct}% free` : "Collision detected"}
            </span>
          </div>

          <h1 className="text-[2.1rem] font-bold leading-[0.98] tracking-[-0.04em] text-white sm:text-[3.15rem] lg:text-[3.75rem]">
            3D Desk Setup &amp; Fit Planner.
            <span className="mt-1 block text-[#e58f3c]">Measure before it arrives.</span>
          </h1>

          <p className="max-w-[46ch] text-sm leading-relaxed text-white/78 sm:text-[15px]">
            Built for remote workers, gamers, and studio creators. Enter your exact desk
            dimensions, drop in monitors, arms, and PC gear, and verify clearances in 3D before you
            buy.
          </p>

          <div className="space-y-2.5 pt-1">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onEnterStudio}
                className="group cta-sheen inline-flex items-center gap-2 rounded-full bg-[#e58f3c] px-6 py-3 font-mono text-xs font-semibold uppercase tracking-[0.12em] text-[#090b0e] shadow-[0_14px_38px_-8px_rgba(229,143,60,0.72)] hover:bg-[#ee9c4d]"
              >
                <span>Enter Studio</span>
                <ArrowRight className="icon-arrow-hover size-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onOpenFitCheck}
                className="group inline-flex items-center gap-1.5 rounded-full px-3 py-2 font-mono text-xs text-white/75 underline decoration-white/25 underline-offset-4 transition-colors hover:text-white hover:decoration-[#5ec79a]"
              >
                <Sparkles className="icon-sparkle-hover size-3.5 text-[#5ec79a]" aria-hidden="true" />
                <span>Test My Desk Size</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10.5px] text-white/55">
              <span>Free to use · No signup required · Runs in your browser</span>
              <span className="sm:hidden">·</span>
              <a href="/about" className="underline decoration-white/20 underline-offset-2 hover:text-white sm:hidden">
                About
              </a>
              <a href="mailto:hello@kerf.embarko.app" className="underline decoration-white/20 underline-offset-2 hover:text-white md:hidden">
                Contact
              </a>
            </div>
          </div>
        </div>

        {/* Bottom Live 3D Morph Dock: Switch Setups & Render Modes right on the Hero */}
        <div className="pointer-events-auto flex flex-col gap-2.5 rounded-2xl border border-white/14 bg-[#0b0e14]/80 p-2.5 shadow-[0_20px_50px_-12px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-2xl min-[900px]:flex-row min-[900px]:items-center min-[900px]:justify-between min-[900px]:rounded-full min-[900px]:px-3.5 min-[900px]:py-2">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 min-[900px]:pb-0">
            <span className="mr-1 inline-flex shrink-0 items-center gap-1.5 pl-1 font-mono text-[9.5px] uppercase tracking-[0.16em] text-white/50">
              <Layers className="size-3 text-[#e58f3c]" aria-hidden="true" />
              <span>Morph Setup</span>
            </span>
            {heroTemplates.map((tpl) => {
              const active = activeTemplateId === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => onSelectTemplate(tpl)}
                  className={cx(
                    "spring-pill inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[10.5px] transition-all",
                    active
                      ? "border-[#e58f3c]/80 bg-[#e58f3c]/20 text-white shadow-[0_0_20px_-4px_rgba(229,143,60,0.45)]"
                      : "border-white/10 bg-white/[0.04] text-white/70 hover:-translate-y-0.5 hover:border-white/25 hover:bg-white/[0.08] hover:text-white",
                  )}
                >
                  {active ? (
                    <Check className="size-3 text-[#e58f3c]" aria-hidden="true" />
                  ) : (
                    <span className="size-1.5 rounded-full bg-white/25" aria-hidden="true" />
                  )}
                  <span className="font-medium">{tpl.name}</span>
                  <span className="text-[9.5px] text-white/45">
                    {tpl.desk.widthCm}×{tpl.desk.depthCm} · {tpl.items.length}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex shrink-0 items-center justify-between gap-2 border-t border-white/10 pt-2 min-[900px]:border-t-0 min-[900px]:pt-0">
            <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-white/40 min-[900px]:hidden">
              Render Style
            </span>
            <div className="flex items-center gap-1 rounded-full border border-white/12 bg-black/40 p-1">
              {(
                [
                  { id: "studio", label: "Studio" },
                  { id: "toon", label: "Toon" },
                  { id: "blueprint", label: "CAD" },
                ] as const
              ).map((mode) => {
                const active = renderStyle === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={(e) =>
                      onSelectRenderStyle(mode.id, { x: e.clientX, y: e.clientY })
                    }
                    className={cx(
                      "rounded-full px-3 py-1 font-mono text-[10px] font-medium transition-all",
                      active
                        ? mode.id === "toon"
                          ? "bg-[#e58f3c] font-semibold text-[#090b0e] shadow-sm"
                          : mode.id === "blueprint"
                            ? "bg-[#38bdf8] font-semibold text-[#071c3e] shadow-sm"
                            : "bg-white font-semibold text-[#090b0e] shadow-sm"
                        : "text-white/65 hover:text-white",
                    )}
                  >
                    {mode.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
