import { type CSSProperties, useState } from "react";
import { ArrowUpRight, Check, Layers, Sparkles, Zap } from "lucide-react";

import { cx } from "@/lib/cx";
import { APP_WORDMARK } from "../brand";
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
  liteMode?: boolean;
  onToggleLiteMode?: () => void;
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
  liteMode = false,
  onToggleLiteMode,
  onSelectTemplate,
  onSelectRenderStyle,
  onEnterStudio,
  onOpenFitCheck,
}: HeroLandingOverlayProps) {
  const [pulseKey, setPulseKey] = useState(0);

  if (!open) return null;

  const handleQualityToggle = () => {
    setPulseKey((k) => k + 1);
    onToggleLiteMode?.();
  };

  const heroTemplates = HERO_PRESET_IDS.map((id) => templates.find((t) => t.id === id)).filter(
    (t): t is DeskLayoutTemplate => Boolean(t),
  );

  return (
    <div
      role="region"
      aria-label="Welcome to Kerf 3D Desk Planner"
      className="pointer-events-none fixed inset-0 z-40 flex flex-col justify-between overflow-hidden"
    >
      {/* Subtle architectural vignette: keeps the live 3D room crisp and unobstructed */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(0deg,rgba(6,8,12,0.88)_0%,rgba(6,8,12,0.52)_28%,rgba(6,8,12,0.08)_56%,transparent_100%)] min-[900px]:bg-[linear-gradient(12deg,rgba(6,8,12,0.84)_0%,rgba(6,8,12,0.46)_32%,rgba(6,8,12,0.06)_58%,transparent_80%)]"
      />

      {/* Subtle architectural viewfinder corner brackets */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-3.5 sm:inset-5">
        <span className="absolute left-0 top-0 h-3.5 w-3.5 border-l border-t border-white/15" />
        <span className="absolute right-0 top-0 h-3.5 w-3.5 border-r border-t border-white/15" />
        <span className="absolute bottom-0 left-0 h-3.5 w-3.5 border-b border-l border-white/15" />
        <span className="absolute bottom-0 right-0 h-3.5 w-3.5 border-b border-r border-white/15" />
      </div>

      {/* Minimal Top Bar: Brand Mark + Live Telemetry + Quiet Navigation */}
      <header className="relative z-10 flex items-center justify-between gap-3 px-5 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-9 sm:pt-7">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2">
            <div className="flex size-7 items-center justify-center rounded-lg border border-white/14 bg-[#0b0e14]/80 shadow-sm backdrop-blur-md">
              <svg viewBox="0 0 64 64" className="size-3.5 shrink-0 text-white" aria-hidden="true" fill="none">
                <path d="M10.41 10.41H50.41L10.41 50.41Z" fill="#e58f3c" />
                <path d="M53.59 13.59V53.59H13.59Z" fill="currentColor" />
              </svg>
            </div>
            <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.22em] text-white/90">
              {APP_WORDMARK}
            </span>
          </div>

          <span aria-hidden="true" className="hidden h-3.5 w-px bg-white/15 sm:inline-block" />

          {/* Live Stage Telemetry */}
          <div className="inline-flex items-center gap-2 font-mono text-[10px] tracking-[0.06em] text-white/70 sm:text-[10.5px]">
            <span
              className={cx(
                "size-1.5 shrink-0 rounded-full",
                allFit
                  ? "animate-pulse bg-[#5ec79a] shadow-[0_0_8px_#5ec79a]"
                  : "animate-pulse bg-[#eb7366] shadow-[0_0_8px_#eb7366]",
              )}
              aria-hidden="true"
            />
            <span>
              {deskWidthCm}×{deskDepthCm} cm · {allFit ? `${freeAreaPct}% free` : "Collision detected"}
            </span>
          </div>
        </div>

        <nav aria-label="Site links" className="pointer-events-auto flex items-center gap-4">
          <a
            href="/about"
            className="hidden font-mono text-[11px] text-white/55 transition-colors hover:text-white sm:inline-block"
          >
            About
          </a>
          <a
            href="mailto:hello@kerf.embarko.app"
            className="hidden font-mono text-[11px] text-white/55 transition-colors hover:text-white md:inline-block"
          >
            Contact
          </a>
          <button
            type="button"
            onClick={onEnterStudio}
            className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-[#0b0e14]/65 px-3.5 py-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-white/85 backdrop-blur-md transition-all hover:border-white/35 hover:bg-white/10 hover:text-white"
          >
            <span>Open Studio</span>
            <ArrowUpRight className="size-3" aria-hidden="true" />
          </button>
        </nav>
      </header>

      {/* Bottom Stage Overlay: Compact Editorial Left + Floating Morph Console Right */}
      <div className="relative z-10 flex flex-col gap-4 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-9 sm:pb-8 min-[1024px]:flex-row min-[1024px]:items-end min-[1024px]:justify-between">
        {/* Left Editorial Block */}
        <div className="pointer-events-auto max-w-[440px] space-y-3.5">

          <div className="space-y-1.5">
            <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-white/45">
              01 / Spatial Fit Studio
            </div>
            <h1 className="text-[2.25rem] font-bold leading-[0.96] tracking-[-0.045em] text-white sm:text-[3.1rem] lg:text-[3.6rem]">
              Design the room.
              <span className="mt-1 block bg-gradient-to-r from-[#f6b16a] via-[#e58f3c] to-[#d97724] bg-clip-text text-transparent">
                Know it fits.
              </span>
            </h1>
          </div>

          <p className="max-w-[38ch] text-[13.5px] leading-relaxed text-white/68 sm:text-sm">
            Exact centimetre clearances for desks, screens, and room furniture — live in 3D before
            you buy.
          </p>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onEnterStudio}
              className="group cta-sheen inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 font-mono text-[11.5px] font-semibold uppercase tracking-[0.12em] text-[#080a0f] shadow-[0_14px_36px_-10px_rgba(255,255,255,0.42)] transition-all hover:bg-[#f6b16a] hover:shadow-[0_14px_38px_-8px_rgba(229,143,60,0.65)]"
            >
              <span>Enter Studio</span>
              <ArrowUpRight className="size-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onOpenFitCheck}
              className="group inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#0b0e14]/70 px-4 py-2.5 font-mono text-[11px] text-white/82 backdrop-blur-md transition-all hover:border-[#5ec79a]/50 hover:bg-[#5ec79a]/10 hover:text-white"
            >
              <Sparkles className="icon-sparkle-hover size-3.5 text-[#5ec79a]" aria-hidden="true" />
              <span>Test My Desk Size</span>
            </button>
          </div>

          {/* Animated High Quality <-> Lite Performance Toggle (prominent on mobile & desktop) */}
          {onToggleLiteMode ? (
            <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
              <button
                type="button"
                role="switch"
                aria-checked={liteMode}
                aria-label={liteMode ? "Switch to High Quality mode" : "Switch to Lite mode"}
                onClick={handleQualityToggle}
                className={cx(
                  "group relative grid w-full max-w-[272px] grid-cols-2 items-center rounded-full border p-1 font-mono text-[10.5px] transition-all duration-300 active:scale-[0.97] sm:w-auto sm:min-w-[254px]",
                  liteMode
                    ? "border-[#5ec79a]/55 bg-[#091410]/90 shadow-[0_10px_28px_-10px_rgba(94,199,154,0.48),inset_0_1px_0_rgba(255,255,255,0.1)]"
                    : "border-[#e58f3c]/45 bg-[#120e09]/90 shadow-[0_10px_28px_-10px_rgba(229,143,60,0.42),inset_0_1px_0_rgba(255,255,255,0.1)]",
                )}
              >
                {/* Keyed ripple ring on toggle so button stays mounted for smooth capsule glide */}
                {pulseKey > 0 ? (
                  <span
                    key={pulseKey}
                    aria-hidden="true"
                    style={
                      {
                        "--pulse-color": liteMode
                          ? "rgb(94 199 154 / 0.58)"
                          : "rgb(229 143 60 / 0.58)",
                      } as CSSProperties
                    }
                    className="toggle-pulse pointer-events-none absolute inset-0 rounded-full"
                  />
                ) : null}

                {/* Spring-sliding active capsule */}
                <span
                  aria-hidden="true"
                  className={cx(
                    "pointer-events-none absolute bottom-1 top-1 left-1 w-[calc(50%-4px)] rounded-full transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]",
                    liteMode
                      ? "translate-x-full bg-gradient-to-r from-[#7ae0b5] to-[#5ec79a] shadow-[0_4px_16px_-2px_rgba(94,199,154,0.65)]"
                      : "translate-x-0 bg-gradient-to-r from-[#f6b16a] to-[#e58f3c] shadow-[0_4px_16px_-2px_rgba(229,143,60,0.65)]",
                  )}
                />

                <span
                  className={cx(
                    "relative z-10 inline-flex min-h-[30px] items-center justify-center gap-1.5 px-3 transition-colors duration-200",
                    !liteMode ? "font-semibold text-[#080a0f]" : "text-white/60 group-hover:text-white/85",
                  )}
                >
                  <Sparkles
                    className={cx(
                      "size-3 shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]",
                      !liteMode ? "scale-110 rotate-0" : "scale-90 -rotate-12 opacity-70",
                    )}
                    aria-hidden="true"
                  />
                  <span>High Quality</span>
                </span>

                <span
                  className={cx(
                    "relative z-10 inline-flex min-h-[30px] items-center justify-center gap-1.5 px-3 transition-colors duration-200",
                    liteMode ? "font-semibold text-[#06140e]" : "text-white/60 group-hover:text-white/85",
                  )}
                >
                  <Zap
                    className={cx(
                      "size-3 shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]",
                      liteMode ? "scale-110 rotate-0 fill-current" : "scale-90 rotate-12 opacity-70",
                    )}
                    aria-hidden="true"
                  />
                  <span>Lite</span>
                </span>
              </button>

              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[0.04em] text-white/60">
                <span
                  aria-hidden="true"
                  className={cx(
                    "size-1.5 rounded-full transition-colors duration-300",
                    liteMode
                      ? "bg-[#5ec79a] shadow-[0_0_8px_#5ec79a]"
                      : "bg-[#e58f3c] shadow-[0_0_8px_#e58f3c]",
                  )}
                />
                <span>{liteMode ? "Fast · phone-friendly" : "Full lighting & shadows"}</span>
              </span>
            </div>
          ) : null}
        </div>

        {/* Right Floating Glass Console: Live 3D Preset Morph + Render Style */}
        <div className="pointer-events-auto flex flex-col gap-2 rounded-2xl border border-white/12 bg-[#090c12]/78 p-2 shadow-[0_24px_56px_-16px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-xl sm:flex-row sm:items-center sm:gap-2.5 sm:rounded-full sm:px-2.5 sm:py-1.5">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            <span className="mr-1 hidden shrink-0 items-center gap-1 pl-1.5 font-mono text-[9.5px] uppercase tracking-[0.16em] text-white/40 xl:inline-flex">
              <Layers className="size-3 text-[#e58f3c]" aria-hidden="true" />
              <span>Scene</span>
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
                      ? "border-[#e58f3c]/70 bg-[#e58f3c]/18 text-white shadow-[0_0_18px_-4px_rgba(229,143,60,0.45)]"
                      : "border-transparent bg-white/[0.04] text-white/65 hover:border-white/15 hover:bg-white/[0.08] hover:text-white",
                  )}
                >
                  {active ? (
                    <Check className="size-3 text-[#e58f3c]" aria-hidden="true" />
                  ) : (
                    <span className="size-1 rounded-full bg-white/30" aria-hidden="true" />
                  )}
                  <span className="font-medium">{tpl.name}</span>
                  <span className="hidden text-[9.5px] text-white/40 sm:inline">
                    {tpl.desk.widthCm}×{tpl.desk.depthCm}
                  </span>
                </button>
              );
            })}
          </div>

          <span aria-hidden="true" className="hidden h-4 w-px shrink-0 bg-white/12 sm:inline-block" />

          <div className="flex shrink-0 items-center justify-between gap-2 border-t border-white/8 pt-1.5 sm:border-t-0 sm:pt-0">
            <span className="pl-1 font-mono text-[9.5px] uppercase tracking-[0.14em] text-white/40 sm:hidden">
              Style
            </span>
            <div className="flex items-center gap-0.5 rounded-full bg-black/45 p-0.5">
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
                      "rounded-full px-2.5 py-1 font-mono text-[10px] font-medium transition-all",
                      active
                        ? mode.id === "toon"
                          ? "bg-[#e58f3c] font-semibold text-[#080a0f]"
                          : mode.id === "blueprint"
                            ? "bg-[#38bdf8] font-semibold text-[#071c3e]"
                            : "bg-white font-semibold text-[#080a0f]"
                        : "text-white/60 hover:text-white",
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
