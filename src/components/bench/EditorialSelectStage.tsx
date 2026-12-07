import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { ArrowLeft, ArrowRight, Check, ChevronLeft, ChevronRight, Layers, Sparkles } from "lucide-react";

import type { BuildEvaluation } from "@/core/generated/BuildEvaluation";
import type { BuildState } from "@/core/generated/BuildState";
import type { Category } from "@/core/generated/Category";
import type { Component } from "@/core/generated/Component";
import type { CandidateEntry } from "@/core/useWorkshopBuilder";
import { Chip, StatusIcon, VERDICT_PRESENTATION } from "@/components/ui";
import { cx } from "@/lib/cx";
import { formatInr } from "@/lib/format";
import { useReducedMotion } from "@/lib/useReducedMotion";

import { ProcessionArt } from "./ProcessionArt";
import { SLOT_METADATA, verdictTone } from "./benchSpecimens";
import {
  centerScrollFor,
  clamp,
  focalIndexFromScroll,
  measurableStep,
  nearestIndex,
} from "./processionMath";

const SHORT_STEP_LABEL: Record<Category, string> = {
  cpu: "CPU",
  motherboard: "Board",
  memory: "RAM",
  gpu: "GPU",
  cooler: "Cooler",
  psu: "PSU",
  case: "Case",
};

const STEP_COPY: Record<Category, { headline: string; subtitle: string }> = {
  case: {
    headline: "Select the Chassis.",
    subtitle: "Choose the enclosure that defines every physical clearance boundary.",
  },
  gpu: {
    headline: "Select the Graphics Card.",
    subtitle: "Compare real manufacturer dimensions and see live fit verdicts instantly.",
  },
  motherboard: {
    headline: "Select the Motherboard.",
    subtitle: "Match socket, form factor, and PCIe interface against your chassis.",
  },
  cpu: {
    headline: "Select the Processor.",
    subtitle: "Verified socket compatibility and disclosed power budget.",
  },
  cooler: {
    headline: "Select the CPU Cooler.",
    subtitle: "Checked against active side-panel and vertical-mount ceilings.",
  },
  memory: {
    headline: "Select the Memory.",
    subtitle: "Checked for DIMM module height and cooler overhang clearance.",
  },
  psu: {
    headline: "Select the Power Supply.",
    subtitle: "Verified for form factor, bay depth, and manufacturer wattage floors.",
  },
};

function primarySpecLine(part: Component): string {
  switch (part.category) {
    case "case": {
      const gpu = part.specs.gpu_max_length_mm?.[0]?.value;
      const clr = part.specs.cooler_max_height_mm?.[0]?.value;
      return [
        gpu != null ? `GPU ≤ ${gpu} mm` : null,
        clr != null ? `Cooler ≤ ${clr} mm` : null,
      ]
        .filter(Boolean)
        .join(" · ");
    }
    case "gpu": {
      const l = part.specs.length_mm?.[0]?.value;
      const t = part.specs.thickness_mm?.[0]?.value;
      const w = part.specs.power_w?.[0]?.value;
      return [
        l != null ? `${l} mm L` : null,
        t != null ? `${t} mm W` : null,
        w != null ? `${w} W` : null,
      ]
        .filter(Boolean)
        .join(" · ");
    }
    case "cooler": {
      const h = part.specs.height_mm?.[0]?.value;
      return h != null ? `${h} mm tall` : "Height not published";
    }
    case "psu": {
      const w = part.specs.wattage_w?.[0]?.value;
      const l = part.specs.length_mm?.[0]?.value;
      return [
        part.attrs.form_factor ?? null,
        w != null ? `${w} W` : null,
        l != null ? `${l} mm deep` : null,
      ]
        .filter(Boolean)
        .join(" · ");
    }
    case "cpu":
      return [part.attrs.socket, part.specs.tdp_w?.[0]?.value ? `${part.specs.tdp_w[0].value} W TDP` : null]
        .filter(Boolean)
        .join(" · ");
    case "motherboard":
      return [part.attrs.form_factor, part.attrs.socket].filter(Boolean).join(" · ");
    case "memory": {
      const h = part.specs.height_mm?.[0]?.value;
      return h != null ? `${h} mm module height` : "DDR5 kit";
    }
  }
}

export interface EditorialSelectStageProps {
  build: BuildState;
  evaluation: BuildEvaluation | null;
  activeCategory: Category;
  onSelectCategory: (category: Category) => void;
  candidates: CandidateEntry[];
  focusedCandidateId: string | null;
  onFocusCandidate: (partId: string) => void;
  onInstallPart: (slot: Category, partId: string) => void;
  onEnterAssembly: (mode: "preplaced" | "step_by_step") => void;
  mutationsEnabled: boolean;
}

/**
 * Editorial Character-Select Carousel Stage ("Explore. Build. Understand.").
 *
 * Full-bleed gallery layout inspired by luxury lookbook selectors:
 * - Editorial headline top-left
 * - Depth-of-field interactive hero carousel in the center
 * - Minimal hairline step progress rail at the bottom
 * All compatibility badges come strictly from Rust/WASM `CandidateEntry` verdicts.
 */
export function EditorialSelectStage({
  build,
  evaluation,
  activeCategory,
  onSelectCategory,
  candidates,
  focusedCandidateId,
  onFocusCandidate,
  onInstallPart,
  onEnterAssembly,
  mutationsEnabled,
}: EditorialSelectStageProps) {
  const stepIndex = Math.max(
    0,
    SLOT_METADATA.findIndex((s) => s.category === activeCategory),
  );
  const copy = STEP_COPY[activeCategory];
  const installedId = build[activeCategory] ?? null;
  const reducedMotion = useReducedMotion();

  const trackRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<Array<HTMLElement | null>>([]);
  const frameRef = useRef<number | null>(null);

  const resolvedIndex = Math.max(
    0,
    candidates.findIndex((c) => c.part.id === (focusedCandidateId ?? installedId)),
  );
  const propIndex =
    candidates.length > 0 ? clamp(resolvedIndex, 0, candidates.length - 1) : 0;
  const candidatesSignature = candidates.map((entry) => entry.part.id).join("|");

  const [focal, setFocal] = useState(propIndex);
  const activeIndexRef = useRef(propIndex);
  const prevPropRef = useRef({
    category: activeCategory,
    focusedId: focusedCandidateId,
    installedId,
    propIndex,
  });

  if (
    prevPropRef.current.category !== activeCategory ||
    prevPropRef.current.focusedId !== focusedCandidateId ||
    prevPropRef.current.installedId !== installedId ||
    prevPropRef.current.propIndex !== propIndex
  ) {
    prevPropRef.current = { category: activeCategory, focusedId: focusedCandidateId, installedId, propIndex };
    activeIndexRef.current = propIndex;
  }

  const activeIndex =
    candidates.length > 0 ? clamp(activeIndexRef.current, 0, candidates.length - 1) : 0;
  const focalEntry = candidates[activeIndex] ?? candidates[0] ?? null;
  const verdictMeta = evaluation ? VERDICT_PRESENTATION[evaluation.verdict] : null;

  const readStep = useCallback(() => {
    const first = slideRefs.current[0];
    const track = trackRef.current;
    let gapPx = Number.NaN;
    if (track && typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
      const style = window.getComputedStyle(track);
      const parsed = parseFloat(style.columnGap || style.gap || "");
      if (Number.isFinite(parsed)) gapPx = parsed;
    }
    return measurableStep(first?.offsetWidth ?? 0, gapPx);
  }, []);

  const scrollToCandidate = useCallback(
    (targetIndex: number) => {
      if (candidates.length === 0) return;
      const clamped = clamp(Math.round(targetIndex), 0, candidates.length - 1);
      const target = candidates[clamped];
      if (!target) return;

      const track = trackRef.current;
      if (track) {
        const left = centerScrollFor(clamped, readStep(), candidates.length);
        if (typeof track.scrollTo === "function") {
          track.scrollTo({ left, behavior: reducedMotion ? "auto" : "smooth" });
        } else {
          track.scrollLeft = left;
        }
      }

      activeIndexRef.current = clamped;
      setFocal(clamped);
      onFocusCandidate(target.part.id);
    },
    [candidates, onFocusCandidate, readStep, reducedMotion],
  );

  // Jump (never animate) when the active slot or the candidate set changes.
  useLayoutEffect(() => {
    const track = trackRef.current;
    const target = activeIndexRef.current;
    if (track) {
      track.scrollLeft = centerScrollFor(target, readStep(), candidates.length);
    }
    setFocal(target);
  }, [activeCategory, candidatesSignature, candidates.length, readStep]);

  // Recenter when focus is changed from outside the carousel (install, slot
  // change, deep link). Skip when the track is already resting on that card so
  // momentum scrolling is never yanked backwards.
  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const step = readStep();
    const restingIndex = step > 0 ? Math.round(track.scrollLeft / step) : 0;
    if (restingIndex !== propIndex) {
      const left = centerScrollFor(propIndex, step, candidates.length);
      if (typeof track.scrollTo === "function") {
        track.scrollTo({ left, behavior: reducedMotion ? "auto" : "smooth" });
      } else {
        track.scrollLeft = left;
      }
    }
    setFocal(propIndex);
  }, [propIndex, readStep, reducedMotion, candidates.length]);

  // Keep the focal card centered across responsive breakpoint changes.
  useEffect(() => {
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === "undefined") return undefined;

    const observer = new ResizeObserver(() => {
      const target = activeIndexRef.current;
      track.scrollLeft = centerScrollFor(target, readStep(), candidates.length);
      setFocal(target);
    });
    observer.observe(track);
    return () => observer.disconnect();
  }, [candidates.length, readStep]);

  const handleScroll = useCallback(() => {
    if (frameRef.current !== null) return;
    frameRef.current = window.requestAnimationFrame(() => {
      frameRef.current = null;
      const track = trackRef.current;
      if (!track || candidates.length === 0) return;
      const nextFocal = focalIndexFromScroll(track.scrollLeft, readStep(), candidates.length);
      setFocal(nextFocal);
      const near = nearestIndex(nextFocal, candidates.length);
      if (near !== activeIndexRef.current) {
        activeIndexRef.current = near;
        const candidate = candidates[near];
        if (candidate) onFocusCandidate(candidate.part.id);
      }
    });
  }, [candidates, onFocusCandidate, readStep]);

  useEffect(
    () => () => {
      if (frameRef.current !== null) {
        window.cancelAnimationFrame(frameRef.current);
        // Reset the handle so the scroll coalescer still runs after a
        // StrictMode remount (a stale id would block every future scroll read).
        frameRef.current = null;
      }
    },
    [],
  );

  const handleTrackKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (candidates.length === 0) return;
    if (
      event.target instanceof HTMLInputElement ||
      event.target instanceof HTMLTextAreaElement
    ) {
      return;
    }

    const current = activeIndexRef.current;
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = Math.min(current + 1, candidates.length - 1);
    else if (event.key === "ArrowLeft") nextIndex = Math.max(current - 1, 0);
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = candidates.length - 1;

    if (nextIndex !== null && nextIndex !== current) {
      event.preventDefault();
      scrollToCandidate(nextIndex);
    }
  };

  const goStep = (delta: number) => {
    const nextIdx = (stepIndex + delta + SLOT_METADATA.length) % SLOT_METADATA.length;
    const nextSlot = SLOT_METADATA[nextIdx];
    if (nextSlot) onSelectCategory(nextSlot.category);
  };

  return (
    <section
      aria-label="Editorial Character-Select Stage"
      className="procession-stage relative flex min-h-[calc(100dvh-165px)] min-w-0 flex-col justify-between overflow-hidden rounded-[2px] border border-line px-5 py-6 sm:px-8 sm:py-8"
    >
      {/* Editorial Top Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-[46ch]">
          <p className="label-drafting text-accent">
            {String(stepIndex + 1).padStart(2, "0")} / {String(SLOT_METADATA.length).padStart(2, "0")} ·{" "}
            {SLOT_METADATA[stepIndex]?.label}
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-4xl">
            {copy.headline}
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-dim">{copy.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {verdictMeta ? (
            <Chip tone={verdictMeta.tone} showIcon>
              {verdictMeta.label}
            </Chip>
          ) : null}
          <button
            type="button"
            onClick={() => onEnterAssembly("step_by_step")}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-line bg-surface-panel px-4 text-xs font-medium text-ink transition-colors hover:border-line-strong hover:bg-surface-elevated xl:min-h-[36px]"
          >
            <Sparkles className="size-3.5 text-accent" aria-hidden="true" />
            <span>Place One by One</span>
          </button>
          <button
            type="button"
            onClick={() => onEnterAssembly("preplaced")}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-ink px-4 text-xs font-medium text-surface-panel transition-opacity hover:opacity-90 xl:min-h-[36px]"
          >
            <Layers className="size-3.5" aria-hidden="true" />
            <span>Place in Chassis</span>
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Center Character-Select Depth Stage */}
      <div className="relative my-6 flex min-h-[300px] items-stretch justify-center sm:my-8 sm:min-h-[350px]">
        <button
          type="button"
          aria-label={`Previous ${SHORT_STEP_LABEL[activeCategory]} candidate`}
          onClick={() => scrollToCandidate(activeIndex - 1)}
          disabled={activeIndex <= 0}
          className="absolute left-0 top-1/2 z-30 hidden size-9 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-surface-panel/90 text-ink-dim shadow-md backdrop-blur transition-colors hover:border-line-strong hover:text-ink disabled:opacity-0 sm:inline-flex"
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
        </button>

        <div
          ref={trackRef}
          role="group"
          aria-label={`${SHORT_STEP_LABEL[activeCategory]} candidate carousel`}
          onScroll={handleScroll}
          onKeyDown={handleTrackKeyDown}
          className="editorial-track flex w-full snap-x snap-mandatory items-center gap-4 overflow-x-auto overflow-y-hidden py-5 sm:gap-8"
        >
          {candidates.map((entry, idx) => {
            const offset = idx - focal;
            const isFocal = Math.abs(offset) < 0.5;
            const isInstalled = installedId === entry.part.id;
            const summary = entry.summary;
            const tone = summary ? verdictTone(summary.verdict) : "neutral";
            const summaryPresentation = summary ? VERDICT_PRESENTATION[summary.verdict] : null;
            const price = entry.part.price_inr?.value ?? null;

            return (
              <div
                key={entry.part.id}
                ref={(el) => {
                  slideRefs.current[idx] = el;
                }}
                onClick={() => {
                  if (!isFocal) scrollToCandidate(idx);
                }}
                style={{
                  width: "var(--specimen-w)",
                  transform: isFocal
                    ? "translate3d(0, 0, 0) scale(1)"
                    : `translate3d(${offset * 10}px, 12px, 0) scale(${Math.max(0.76, 1 - Math.abs(offset) * 0.14)})`,
                  opacity: isFocal ? 1 : Math.max(0.32, 0.72 - Math.abs(offset) * 0.2),
                  filter: isFocal ? "none" : "blur(0.6px)",
                }}
                className={cx(
                  "procession-slot relative flex shrink-0 snap-center flex-col rounded-[2px] border p-5",
                  isFocal
                    ? "z-20 border-line-strong bg-surface-panel shadow-xl"
                    : "z-10 cursor-pointer border-line bg-surface-panel/75 hover:opacity-85",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-faint">
                    {entry.part.brand}
                  </span>
                  {summaryPresentation ? (
                    <span
                      className={cx(
                        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px]",
                        tone === "pass" && "bg-pass-surface text-pass",
                        tone === "warn" && "bg-warn-surface text-warn",
                        tone === "fail" && "bg-fail-surface text-fail",
                        tone === "unknown" && "bg-unknown-surface text-unknown",
                      )}
                    >
                      <StatusIcon tone={tone} className="size-3" />
                      <span>{summaryPresentation.label}</span>
                    </span>
                  ) : null}
                </div>

                {/* Tactile Hardware Visual Specimen */}
                <div className="relative my-5 flex h-40 items-center justify-center rounded-[2px] bg-surface-recessed/65 p-3">
                  <ProcessionArt
                    part={entry.part}
                    tone={tone}
                    accented={isFocal}
                    idPrefix={`editorial-${entry.part.id}`}
                    className="h-32 w-full"
                  />
                </div>

                <h3 className="text-base font-semibold tracking-tight text-ink">
                  {entry.part.model}
                </h3>
                <p className="num-tech mt-1 font-mono text-[11px] text-ink-dim">
                  {primarySpecLine(entry.part)}
                </p>

                {summary?.primary_finding && summary.verdict !== "COMPATIBLE" ? (
                  <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-ink-faint">
                    {summary.primary_finding}
                  </p>
                ) : null}

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3">
                  <span className="num-tech font-mono text-xs text-ink-dim">
                    {price != null ? formatInr(price) : "Indicative"}
                  </span>

                  <button
                    type="button"
                    disabled={!mutationsEnabled || isInstalled}
                    onClick={(event) => {
                      event.stopPropagation();
                      onInstallPart(activeCategory, entry.part.id);
                    }}
                    className={cx(
                      "inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3.5 text-xs font-medium transition-colors xl:min-h-[32px]",
                      isInstalled
                        ? "border border-pass-border bg-pass-surface text-pass"
                        : "bg-ink text-surface-panel hover:opacity-90 disabled:opacity-40",
                    )}
                  >
                    {isInstalled ? (
                      <>
                        <Check className="size-3.5" aria-hidden="true" />
                        <span>Selected</span>
                      </>
                    ) : (
                      <span>Select Part</span>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          aria-label={`Next ${SHORT_STEP_LABEL[activeCategory]} candidate`}
          onClick={() => scrollToCandidate(activeIndex + 1)}
          disabled={activeIndex >= candidates.length - 1}
          className="absolute right-0 top-1/2 z-30 hidden size-9 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-surface-panel/90 text-ink-dim shadow-md backdrop-blur transition-colors hover:border-line-strong hover:text-ink disabled:opacity-0 sm:inline-flex"
        >
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
      </div>

      {/* Minimal Nike-Style Bottom Hairline Step Progress Rail */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line/80 pt-4">
        <div className="flex flex-1 flex-wrap items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => goStep(-1)}
            aria-label="Previous hardware step"
            className="inline-flex size-9 items-center justify-center rounded-full border border-line bg-surface-panel text-ink-dim transition-colors hover:border-line-strong hover:text-ink"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
          </button>

          <div className="flex flex-1 items-center gap-1.5 sm:gap-2.5">
            {SLOT_METADATA.map((slot, idx) => {
              const active = slot.category === activeCategory;
              const populated = Boolean(build[slot.category]);
              return (
                <button
                  key={slot.category}
                  type="button"
                  onClick={() => onSelectCategory(slot.category)}
                  className="group flex min-w-0 flex-1 flex-col items-start gap-1.5 overflow-hidden text-left"
                >
                  <span
                    className={cx(
                      "block h-[2px] w-full transition-all duration-300",
                      active
                        ? "bg-ink"
                        : populated
                          ? "bg-line-strong group-hover:bg-ink-dim"
                          : "bg-line group-hover:bg-line-strong",
                    )}
                  />
                  <span
                    className={cx(
                      "num-tech w-full truncate font-mono text-[10px] tracking-[0.04em] transition-colors",
                      active ? "font-medium text-ink" : "text-ink-faint group-hover:text-ink-dim",
                    )}
                  >
                    {String(idx + 1).padStart(2, "0")}{" "}
                    <span className="hidden sm:inline">{SHORT_STEP_LABEL[slot.category]}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => goStep(1)}
            aria-label="Next hardware step"
            className="inline-flex size-9 items-center justify-center rounded-full border border-line bg-surface-panel text-ink-dim transition-colors hover:border-line-strong hover:text-ink"
          >
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </button>
        </div>

        {focalEntry ? (
          <span className="hidden font-mono text-[11px] text-ink-faint lg:inline">
            {focalEntry.part.brand} {focalEntry.part.model}
          </span>
        ) : null}
      </div>
    </section>
  );
}
