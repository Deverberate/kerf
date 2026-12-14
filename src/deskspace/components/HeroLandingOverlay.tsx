import { ArrowRight, Check, Layers, Sparkles } from "lucide-react";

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
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(0deg,rgba(9,11,15,0.96)_0%,rgba(9,11,15,0.82)_38%,rgba(9,11,15,0.28)_64%,transparent_100%)] min-[900px]:bg-[linear-gradient(96deg,rgba(9,11,15,0.94)_0%,rgba(9,11,15,0.78)_34%,rgba(9,11,15,0.22)_60%,transparent_84%)]"
      />

      {/* Top Bar: Geometric Mark + Live Badge + Skip */}
      <div className="relative z-10 flex items-center justify-between px-5 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-9 sm:pt-7">
        <div className="pointer-events-auto flex items-center gap-2.5 rounded-full border border-white/12 bg-[#0d1017]/75 px-3.5 py-1.5 backdrop-blur-xl">
          <svg viewBox="0 0 64 64" className="size-3.5 shrink-0 text-white" aria-hidden="true" fill="none">
            <path d="M10.41 10.41H50.41L10.41 50.41Z" fill="#e58f3c" />
            <path d="M53.59 13.59V53.59H13.59Z" fill="currentColor" />
          </svg>
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-white/85">
            3D Desk &amp; Clearance Studio
          </span>
        </div>

        <button
          type="button"
          onClick={onEnterStudio}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#0d1017]/70 px-3.5 py-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-white/75 backdrop-blur-xl transition-colors hover:border-white/35 hover:text-white"
        >
          <span>Skip to Studio</span>
          <ArrowRight className="size-3" aria-hidden="true" />
        </button>
      </div>

      {/* Main Editorial Hero Column + Bottom Interactive Morph Strip */}
      <div className="relative z-10 flex flex-col gap-6 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-9 sm:pb-8">
        <div className="pointer-events-auto max-w-[490px] space-y-4 sm:space-y-5">
          {/* Live Telemetry Proof Pill */}
          <div className="inline-flex items-center gap-2 rounded-full border border-[#5ec79a]/35 bg-[#5ec79a]/10 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[#8be0b8] backdrop-blur-md">
            <span className="size-1.5 animate-pulse rounded-full bg-[#5ec79a]" aria-hidden="true" />
            <span>
              Live 3D Stage · {deskWidthCm}×{deskDepthCm} cm ·{" "}
              {allFit ? `${freeAreaPct}% free` : "Collision detected"}
            </span>
          </div>

          <h1 className="text-[2.4rem] font-bold leading-[0.96] tracking-[-0.04em] text-white sm:text-[3.5rem] lg:text-[4.15rem]">
            Measure
            <br />
            before it
            <br />
            <span className="text-[#e58f3c]">arrives.</span>
          </h1>

          <p className="max-w-[42ch] text-sm leading-relaxed text-white/72 sm:text-[15px]">
            Drop real monitors, arms, and PC hardware onto your exact desk dimensions. Catch
            millimeter overhangs and clearance conflicts in 3D before you buy.
          </p>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onEnterStudio}
              className="spring-pill inline-flex items-center gap-2 rounded-full bg-[#e58f3c] px-5 py-2.5 font-mono text-xs font-semibold uppercase tracking-[0.1em] text-[#090b0e] shadow-[0_12px_34px_-8px_rgba(229,143,60,0.65)] transition-all hover:-translate-y-0.5 hover:bg-[#ee9c4d]"
            >
              <span>Enter Studio</span>
              <ArrowRight className="size-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onOpenFitCheck}
              className="spring-pill inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.07] px-4 py-2.5 font-mono text-xs font-medium text-white backdrop-blur-xl transition-colors hover:border-[#5ec79a]/60 hover:bg-white/[0.12]"
            >
              <Sparkles className="size-3.5 text-[#5ec79a]" aria-hidden="true" />
              <span>Test My Desk Size</span>
            </button>
          </div>
        </div>

        {/* Bottom Live 3D Morph Bar: Switch Setups & Render Modes right on the Hero */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1 font-mono text-[9.5px] uppercase tracking-[0.16em] text-white/45">
              <Layers className="size-3 text-[#e58f3c]" aria-hidden="true" />
              <span>Live Setups</span>
            </span>
            {heroTemplates.map((tpl) => {
              const active = activeTemplateId === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => onSelectTemplate(tpl)}
                  className={cx(
                    "spring-pill inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[10.5px] backdrop-blur-xl transition-all",
                    active
                      ? "border-[#e58f3c]/75 bg-[#e58f3c]/20 text-white"
                      : "border-white/12 bg-[#0d1017]/65 text-white/70 hover:border-white/30 hover:text-white",
                  )}
                >
                  {active && <Check className="size-3 text-[#e58f3c]" aria-hidden="true" />}
                  <span>{tpl.name}</span>
                  <span className="text-white/45">
                    {tpl.desk.widthCm}×{tpl.desk.depthCm}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 rounded-full border border-white/12 bg-[#0d1017]/75 p-1 backdrop-blur-xl">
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
                        ? "bg-[#e58f3c] font-semibold text-[#090b0e]"
                        : mode.id === "blueprint"
                          ? "bg-[#38bdf8] font-semibold text-[#071c3e]"
                          : "bg-white font-semibold text-[#090b0e]"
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
  );
}
