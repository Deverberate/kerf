import { X } from "lucide-react";

import { cx } from "@/lib/cx";
import type { FitSolverResult } from "../core/fitSolver";
import type { DeskItemKind } from "../core/types";
import { cmToDisplay, displayToCm, type LengthUnit } from "../core/units";
import { StepperNumberInput } from "./StepperNumberInput";

interface FitCheckModalProps {
  panelSurface: string;
  unit: LengthUnit;
  fitQueryLabel: string;
  fitQueryW: number;
  fitQueryD: number;
  fitQueryH: number;
  fitSolverResult: FitSolverResult | null;
  setupHealthPct?: number;
  setupHealthLabel?: string;
  onSelectPreset: (preset: { label: string; kind: DeskItemKind; w: number; d: number; h: number }) => void;
  onChangeW: (w: number) => void;
  onChangeD: (d: number) => void;
  onChangeH: (h: number) => void;
  onPlaceBestFit: () => void;
  onClose: () => void;
}

const FIT_CHECK_PRESETS = [
  { label: '27" Monitor', kind: "monitor" as const, w: 61, d: 21, h: 44 },
  { label: '34" UW', kind: "monitor" as const, w: 81, d: 24, h: 46 },
  { label: "PC Case", kind: "pc_case" as const, w: 23, d: 46, h: 47 },
  { label: "Studio Spk", kind: "speaker" as const, w: 14, d: 18, h: 24 },
  { label: "Audio Hub", kind: "audio_interface" as const, w: 18, d: 12, h: 5 },
  { label: "Printer/Shelf", kind: "desk_shelf" as const, w: 46, d: 36, h: 22 },
] as const;

export function FitCheckModal({
  panelSurface,
  unit,
  fitQueryLabel,
  fitQueryW,
  fitQueryD,
  fitQueryH,
  fitSolverResult,
  setupHealthPct = 100,
  setupHealthLabel = "All ergonomic & clearance checks passing",
  onSelectPreset,
  onChangeW,
  onChangeD,
  onChangeH,
  onPlaceBestFit,
  onClose,
}: FitCheckModalProps) {
  const liveFitTier = !fitSolverResult
    ? null
    : !fitSolverResult.fits
      ? { label: "Too cramped — no valid 1 cm spot", barPct: 18, color: "bg-[#eb7366] text-[#fca5a5]" }
      : fitSolverResult.validSpotCount < 25
        ? { label: "Tight fit — limited placement margin", barPct: 58, color: "bg-[#e0b354] text-[#fde68a]" }
        : { label: "Optimal zone — comfortable clearance", barPct: 100, color: "bg-[#5ec79a] text-[#86efac]" };

  return (
    <div className="pointer-events-none fixed inset-x-2.5 bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-40 flex justify-center sm:inset-x-0 sm:bottom-auto sm:top-16 sm:justify-end sm:px-5">
      <div
        className={cx(
          panelSurface,
          "thin-scrollbar pointer-events-auto max-h-[45dvh] w-full max-w-sm overflow-y-auto overscroll-contain rounded-2xl p-3 shadow-2xl sm:max-h-none sm:overflow-visible sm:p-3.5",
        )}
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-2">
          <div>
            <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-[#5ec79a]">
              1 cm Grid Fit Solver
            </p>
            <h3 className="text-sm font-semibold text-white">Will It Fit on This Desk?</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-white/60 hover:bg-white/10 hover:text-white"
            aria-label="Close fit check"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-2.5 rounded-xl border border-white/10 bg-black/25 px-2.5 py-2">
          <div className="flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.12em]">
            <span className="text-white/55">Setup Health</span>
            <span className={setupHealthPct >= 95 ? "text-[#5ec79a]" : setupHealthPct >= 70 ? "text-[#e0b354]" : "text-[#eb7366]"}>
              {setupHealthPct}% · {setupHealthLabel}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className={cx(
                "h-full rounded-full transition-all duration-300",
                setupHealthPct >= 95 ? "bg-[#5ec79a]" : setupHealthPct >= 70 ? "bg-[#e0b354]" : "bg-[#eb7366]",
              )}
              style={{ width: `${Math.max(8, Math.min(100, setupHealthPct))}%` }}
            />
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap gap-1">
          {FIT_CHECK_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => onSelectPreset(preset)}
              className={cx(
                "rounded-lg border px-2 py-1 font-mono text-[10px] transition-colors",
                fitQueryLabel === preset.label
                  ? "border-[#5ec79a]/60 bg-[#5ec79a]/20 text-white"
                  : "border-white/10 bg-black/25 text-white/65 hover:text-white",
              )}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="mt-2.5 grid grid-cols-3 gap-2">
          <StepperNumberInput
            label={`W · ${unit}`}
            value={cmToDisplay(fitQueryW, unit)}
            min={cmToDisplay(4, unit)}
            max={cmToDisplay(240, unit)}
            step={unit === "in" ? 0.5 : 1}
            onChange={(v) => onChangeW(displayToCm(v, unit))}
          />
          <StepperNumberInput
            label={`D · ${unit}`}
            value={cmToDisplay(fitQueryD, unit)}
            min={cmToDisplay(4, unit)}
            max={cmToDisplay(180, unit)}
            step={unit === "in" ? 0.5 : 1}
            onChange={(v) => onChangeD(displayToCm(v, unit))}
          />
          <StepperNumberInput
            label={`H · ${unit}`}
            value={cmToDisplay(fitQueryH, unit)}
            min={cmToDisplay(2, unit)}
            max={cmToDisplay(120, unit)}
            step={unit === "in" ? 0.5 : 1}
            onChange={(v) => onChangeH(displayToCm(v, unit))}
          />
        </div>

        {fitSolverResult && liveFitTier && (
          <div
            className={cx(
              "mt-3 rounded-xl border p-2.5 text-xs",
              fitSolverResult.fits
                ? "border-[#5ec79a]/40 bg-[#5ec79a]/12 text-[#86efac]"
                : "border-[#eb7366]/40 bg-[#eb7366]/12 text-[#fca5a5]",
            )}
          >
            <div className="mb-1.5 flex items-center justify-between gap-2 font-mono text-[9.5px] uppercase tracking-wider">
              <span className={liveFitTier.color.split(" ")[1]}>{liveFitTier.label}</span>
              <span>{fitSolverResult.validSpotCount} spots</span>
            </div>
            <div className="mb-2 h-1 w-full overflow-hidden rounded-full bg-black/30">
              <div
                className={cx("h-full rounded-full transition-all duration-200", liveFitTier.color.split(" ")[0])}
                style={{ width: `${liveFitTier.barPct}%` }}
              />
            </div>
            <p className="font-medium leading-snug">{fitSolverResult.verdict}</p>
            {fitSolverResult.fits && (
              <p className="mt-1 font-mono text-[10px] text-white/65">
                Translucent green ghost preview shown in 3D.
              </p>
            )}
          </div>
        )}

        <div className="mt-3 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 font-mono text-[11px] text-white/75 hover:text-white"
          >
            Close
          </button>
          <button
            type="button"
            disabled={!fitSolverResult?.fits}
            onClick={onPlaceBestFit}
            className="spring-pill rounded-xl bg-[#5ec79a] px-3.5 py-1.5 font-mono text-[11px] font-semibold text-[#090b0e] disabled:opacity-35"
          >
            Place Best Spot
          </button>
        </div>
      </div>
    </div>
  );
}
