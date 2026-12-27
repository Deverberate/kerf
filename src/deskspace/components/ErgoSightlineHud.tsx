import { memo, type RefObject } from "react";
import { Check, Eye, X } from "lucide-react";

import { cx } from "@/lib/cx";
import type { ErgoGrade, SeatedErgoReport } from "../core/ergonomicsMath";
import { formatLen, type LengthUnit } from "../core/units";

interface ErgoSightlineHudProps {
  open: boolean;
  report: SeatedErgoReport;
  unit: LengthUnit;
  panelSurface: string;
  eyeHorizonRef?: RefObject<HTMLDivElement | null>;
  onClose?: () => void;
}

const GRADE_STYLE: Record<ErgoGrade, string> = {
  "A+": "border-[#5ec79a]/60 bg-[#5ec79a]/20 text-[#8be0b8] shadow-[0_0_20px_-4px_rgba(94,199,154,0.55)]",
  A: "border-[#38bdf8]/60 bg-[#38bdf8]/20 text-[#7dd3fc] shadow-[0_0_18px_-4px_rgba(56,189,248,0.45)]",
  B: "border-[#e58f3c]/60 bg-[#e58f3c]/20 text-[#fbbf77]",
  C: "border-[#eb7366]/65 bg-[#eb7366]/20 text-[#fca5a5]",
};

export const ErgoSightlineHud = memo(function ErgoSightlineHud({
  open,
  report,
  unit,
  panelSurface,
  eyeHorizonRef,
  onClose,
}: ErgoSightlineHudProps) {
  if (!open) return null;

  // Map 30..90 cm viewing distance onto 0..100% track; sweet spot 50..70 cm is 33.3%..66.7%
  const clampedDist = Math.max(30, Math.min(90, report.viewDistanceCm || 60));
  const markerPct = ((clampedDist - 30) / 60) * 100;

  return (
    <>
      {/* 3D-Projected Precision Eye-Level Horizon Line */}
      <div
        ref={eyeHorizonRef}
        aria-hidden="true"
        style={{ top: 0, transform: "translate3d(0, 44vh, 0) translateY(-50%)", willChange: "transform" }}
        className="pointer-events-none fixed inset-x-0 z-10 flex items-center justify-between px-4 sm:px-8"
      >
        <span className="h-2.5 w-px bg-[#38bdf8]/45" />
        <div className="mx-3 h-px flex-1 border-t border-dashed border-[#38bdf8]/25" />
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-[#38bdf8]/30 bg-[#070a10]/75 px-2 py-0.5 font-mono text-[8.5px] tracking-[0.14em] text-[#7dd3fc]/90 backdrop-blur-md">
            EYE HORIZON · {formatLen(report.eyeHeightCm, unit)}
          </span>
          <span className="h-2.5 w-px bg-[#38bdf8]/45" />
        </div>
      </div>

      {/* Floating Ergonomics & Sightline Card */}
      <aside
        aria-label="Seated ergonomics and sightline HUD"
        className={cx(
          panelSurface,
          "pointer-events-auto fixed left-3 top-[4.5rem] z-20 w-[min(272px,calc(100vw-1.5rem))] rounded-2xl p-3 shadow-[0_20px_50px_-12px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.08)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:left-5 sm:top-[4.85rem]",
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={cx(
                "inline-flex size-7 items-center justify-center rounded-xl border font-mono text-xs font-bold transition-all duration-300",
                GRADE_STYLE[report.grade],
              )}
            >
              {report.grade}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-white">
                <Eye className="size-3 text-[#38bdf8]" aria-hidden="true" />
                <span>Seated Sightline</span>
              </div>
              <p className="truncate font-mono text-[9.5px] text-white/60">
                {report.screenLabel ?? "No active display"}
              </p>
            </div>
          </div>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close ergonomics HUD"
              className="spring-pill inline-flex size-6 items-center justify-center rounded-full text-white/45 hover:bg-white/10 hover:text-white"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {report.hasScreen ? (
          <div className="mt-2.5 space-y-2.5">
            {/* 50-70 cm Viewing Distance Gauge */}
            <div>
              <div className="mb-1 flex items-center justify-between font-mono text-[9.5px]">
                <span className="text-white/55">Viewing Distance</span>
                <span
                  className={cx(
                    "font-semibold tabular-nums",
                    report.distanceStatus === "optimal"
                      ? "text-[#5ec79a]"
                      : report.distanceStatus === "close"
                        ? "text-[#eb7366]"
                        : "text-[#fbbf77]",
                  )}
                >
                  {formatLen(report.viewDistanceCm, unit)}{" "}
                  {report.distanceStatus === "optimal"
                    ? "· Ideal"
                    : report.distanceStatus === "close"
                      ? "· Too close"
                      : "· Far"}
                </span>
              </div>
              <div className="relative h-2 overflow-hidden rounded-full bg-white/10">
                {/* 50..70 cm optimal zone (33.3%..66.7%) */}
                <div
                  className="absolute inset-y-0 bg-[#5ec79a]/35"
                  style={{ left: "33.3%", width: "33.4%" }}
                />
                <div
                  className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#070a10] bg-white shadow transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{ left: `${markerPct}%` }}
                />
              </div>
            </div>

            {/* Eye Alignment + Forearm Reach */}
            <div className="grid grid-cols-2 gap-1.5 font-mono text-[9.5px]">
              <div className="rounded-xl border border-white/10 bg-black/25 px-2 py-1.5">
                <span className="block text-[8.5px] uppercase text-white/45">Eye Level</span>
                <span
                  className={cx(
                    "mt-0.5 inline-flex items-center gap-1 font-semibold",
                    report.eyeStatus === "optimal" ? "text-[#5ec79a]" : "text-[#fbbf77]",
                  )}
                >
                  {report.eyeStatus === "optimal" && <Check className="size-2.5" aria-hidden="true" />}
                  {report.eyeOffsetCm === 0
                    ? "Level"
                    : `${report.eyeOffsetCm > 0 ? "+" : ""}${report.eyeOffsetCm} cm`}
                </span>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/25 px-2 py-1.5">
                <span className="block text-[8.5px] uppercase text-white/45">Forearm Reach</span>
                <span
                  className={cx(
                    "mt-0.5 inline-flex items-center gap-1 font-semibold",
                    report.reachOk ? "text-[#5ec79a]" : "text-[#fbbf77]",
                  )}
                >
                  {report.reachOk && <Check className="size-2.5" aria-hidden="true" />}
                  {report.reachOk ? "Clear" : "Extended"}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <p className="mt-2 font-mono text-[10px] text-white/60">{report.summary}</p>
        )}

        <p className="mt-2 font-mono text-[8.5px] text-white/38">
          Ergonomic guideline estimate (50–70 cm view)
        </p>
      </aside>
    </>
  );
});
