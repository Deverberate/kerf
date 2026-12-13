import { useState } from "react";
import { LayoutGrid, Ruler, Square, X } from "lucide-react";

import { cx } from "@/lib/cx";

import { APP_NAME } from "../brand";
import type { DeskLayoutTemplate } from "../core/layoutTemplates";
import type { DeskSpec } from "../core/types";

export const ENTRY_SEEN_KEY = "deskspace.entry-seen.v1";
export const LAYOUT_STORAGE_KEY_FOR_ENTRY = "deskspace.layout.v7";

/**
 * First-run gate: show the entry chooser only on the very first visit —
 * no seen marker, no saved layout, and no shared `#layout=` link.
 */
export function shouldShowEntryChooser(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (window.location.hash.startsWith("#layout=")) return false;
    if (window.localStorage.getItem(ENTRY_SEEN_KEY)) return false;
    if (window.localStorage.getItem(LAYOUT_STORAGE_KEY_FOR_ENTRY)) return false;
    return true;
  } catch {
    return false;
  }
}

export function markEntryChooserSeen(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ENTRY_SEEN_KEY, "1");
  } catch {
    // Ignore private-mode storage failures; chooser simply reappears next visit.
  }
}

interface FirstRunChooserProps {
  panelSurface: string;
  templates: readonly DeskLayoutTemplate[];
  deskPresets: readonly DeskSpec[];
  onPickTemplate: (tpl: DeskLayoutTemplate) => void;
  onPickGuided: (desk: DeskSpec) => void;
  onPickBlank: () => void;
  onSkip: () => void;
}

export function FirstRunChooser({
  panelSurface,
  templates,
  deskPresets,
  onPickTemplate,
  onPickGuided,
  onPickBlank,
  onSkip,
}: FirstRunChooserProps) {
  const [view, setView] = useState<"choose" | "templates" | "guided">("choose");

  const choiceClass =
    "flex min-h-12 w-full items-center gap-3 rounded-xl border border-white/15 bg-black/25 px-3.5 py-3 text-left text-white transition-colors hover:border-white/35 hover:bg-black/40";

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="How do you want to start?"
    >
      <div className={cx(panelSurface, "max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-2xl p-4 sm:p-5")}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-white/55">
              Welcome to {APP_NAME}
            </p>
            <h2 className="mt-1 text-lg font-semibold text-white">
              {view === "choose" && "How do you want to start?"}
              {view === "templates" && "Pick a starting layout"}
              {view === "guided" && "Pick your desk size"}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-white/65">
              Plan in true centimetres, check the fit, then share it. No account, ever.
            </p>
          </div>
          <button
            type="button"
            onClick={onSkip}
            aria-label="Skip — keep the demo desk"
            className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/80 hover:text-white"
          >
            <X className="size-4" />
          </button>
        </div>

        {view === "choose" && (
          <div className="mt-4 flex flex-col gap-2">
            <button type="button" onClick={() => setView("templates")} className={choiceClass}>
              <LayoutGrid className="size-5 shrink-0 text-[#5ec79a]" aria-hidden="true" />
              <span>
                <span className="block text-sm font-semibold">Start from a template</span>
                <span className="block text-xs text-white/60">A furnished example you can edit. Fastest first wow.</span>
              </span>
            </button>
            <button type="button" onClick={() => setView("guided")} className={choiceClass}>
              <Ruler className="size-5 shrink-0 text-[#7dd3fc]" aria-hidden="true" />
              <span>
                <span className="block text-sm font-semibold">Guided: pick my desk size</span>
                <span className="block text-xs text-white/60">Choose your desk in cm, then add gear step by step.</span>
              </span>
            </button>
            <button type="button" onClick={onPickBlank} className={choiceClass}>
              <Square className="size-5 shrink-0 text-[#e58f3c]" aria-hidden="true" />
              <span>
                <span className="block text-sm font-semibold">Blank desk</span>
                <span className="block text-xs text-white/60">Empty surface — drag in exactly what you own.</span>
              </span>
            </button>
          </div>
        )}

        {view === "templates" && (
          <div className="mt-4 flex flex-col gap-2">
            {templates.slice(0, 4).map((tpl) => {
              const isRecommended = tpl.id === "coding_studio";
              return (
                <button key={tpl.id} type="button" onClick={() => onPickTemplate(tpl)} className={choiceClass}>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold">{tpl.name}</span>
                      {isRecommended && (
                        <span className="shrink-0 rounded-full border border-[#5ec79a]/50 bg-[#5ec79a]/15 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-[#5ec79a]">
                          Recommended
                        </span>
                      )}
                    </span>
                    <span className="block truncate text-xs text-white/60">{tpl.tagline}</span>
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setView("choose")}
              className="min-h-11 text-xs font-medium text-white/60 hover:text-white"
            >
              ← Back
            </button>
          </div>
        )}

        {view === "guided" && (
          <div className="mt-4 flex flex-col gap-2">
            {deskPresets.map((preset) => (
              <button key={preset.id} type="button" onClick={() => onPickGuided(preset)} className={choiceClass}>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{preset.label}</span>
                  <span className="block text-xs text-white/60">
                    {preset.widthCm} × {preset.depthCm} × {preset.heightCm} cm · {preset.material}
                  </span>
                </span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => setView("choose")}
              className="min-h-11 text-xs font-medium text-white/60 hover:text-white"
            >
              ← Back
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={onSkip}
          className="mt-3 min-h-11 w-full text-xs font-medium text-white/55 hover:text-white"
        >
          Skip — keep the demo desk
        </button>
      </div>
    </div>
  );
}
