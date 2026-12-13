import { cx } from "@/lib/cx";
import type { CameraMode, RenderStyle } from "../core/types";

export const GUIDED_TOUR_STEPS: readonly {
  title: string;
  body: string;
  camera: CameraMode;
  rulers: boolean;
  clearances: boolean;
  style?: RenderStyle;
}[] = [
  {
    title: "1 / 5 · Size Your Desk",
    body: "Drag green handles directly on the desk edges or pick cm / inch presets in the Inspector.",
    camera: "hero",
    rulers: false,
    clearances: false,
  },
  {
    title: "2 / 5 · Plan View & Rulers",
    body: "Switch to Plan view for 10 cm / 50 cm perimeter ticks and live margin badges to neighbors.",
    camera: "top",
    rulers: true,
    clearances: false,
  },
  {
    title: "3 / 5 · Live Clearances",
    body: "Clearances animate drawer pull-outs, laptop lids, and chair pull-back — clamping at obstructions.",
    camera: "hero",
    rulers: false,
    clearances: true,
  },
  {
    title: "4 / 5 · Sun Arc & Blueprint CAD",
    body: "Sweep the Sun / Time slider from Dawn to Late Night, or toggle Toon, Studio, and Blueprint styles.",
    camera: "sweep",
    rulers: true,
    clearances: false,
    style: "blueprint",
  },
  {
    title: "5 / 5 · Export Spec Sheet",
    body: "Download a 1920×1080 Plan Sheet with Hero 3D, scaled 2D plan, inventory, and scannable QR link.",
    camera: "hero",
    rulers: false,
    clearances: false,
    style: "studio",
  },
];

interface GuidedTourBarProps {
  panelSurface: string;
  tourStep: number;
  typedTourBody: string;
  onGoToStep: (stepIndex: number | null, completed?: boolean) => void;
}

export function GuidedTourBar({
  panelSurface,
  tourStep,
  typedTourBody,
  onGoToStep,
}: GuidedTourBarProps) {
  const step = GUIDED_TOUR_STEPS[tourStep];
  if (!step) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-16 z-40 flex justify-center px-3">
      <div
        className={cx(
          panelSurface,
          "pointer-events-auto flex w-full max-w-md flex-col gap-2 rounded-2xl p-3.5 shadow-2xl",
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#5ec79a]">
            {step.title}
          </span>
          <button
            type="button"
            onClick={() => onGoToStep(null, false)}
            className="font-mono text-[10px] text-white/55 hover:text-white"
          >
            Skip Tour
          </button>
        </div>
        <p className="min-h-[2.4rem] text-xs leading-relaxed text-white/85">
          {typedTourBody || step.body}
        </p>
        <div className="flex items-center justify-between gap-3 pt-1">
          <div className="flex flex-1 items-center" aria-label={`Step ${tourStep + 1} of ${GUIDED_TOUR_STEPS.length}`}>
            {GUIDED_TOUR_STEPS.map((_, idx) => {
              const done = idx < tourStep;
              const current = idx === tourStep;
              return (
                <div key={idx} className={cx("flex items-center", idx < GUIDED_TOUR_STEPS.length - 1 && "flex-1")}>
                  <button
                    type="button"
                    onClick={() => onGoToStep(idx)}
                    aria-label={`Jump to step ${idx + 1}`}
                    className={cx(
                      "flex size-4 shrink-0 items-center justify-center rounded-full border font-mono text-[8px] font-bold transition-all duration-300",
                      done
                        ? "border-[#5ec79a] bg-[#5ec79a] text-[#090b0e]"
                        : current
                          ? "scale-110 border-[#5ec79a] bg-[#5ec79a]/20 text-[#5ec79a] ring-2 ring-[#5ec79a]/30"
                          : "border-white/25 bg-white/5 text-white/45 hover:border-white/50",
                    )}
                  >
                    {done ? "✓" : idx + 1}
                  </button>
                  {idx < GUIDED_TOUR_STEPS.length - 1 && (
                    <div className="relative mx-1 h-0.5 flex-1 overflow-hidden rounded-full bg-white/15">
                      <div
                        className={cx(
                          "h-full origin-left bg-[#5ec79a] transition-transform duration-300 ease-out",
                          idx < tourStep ? "scale-x-100" : "scale-x-0",
                        )}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {tourStep > 0 && (
              <button
                type="button"
                onClick={() => onGoToStep(tourStep - 1)}
                className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 font-mono text-[10px] text-white/80 hover:text-white"
              >
                Back
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                tourStep < GUIDED_TOUR_STEPS.length - 1
                  ? onGoToStep(tourStep + 1)
                  : onGoToStep(null, true)
              }
              className="spring-pill rounded-lg bg-[#5ec79a] px-3 py-1 font-mono text-[10px] font-semibold text-[#090b0e]"
            >
              {tourStep < GUIDED_TOUR_STEPS.length - 1 ? "Next Step →" : "Done"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
