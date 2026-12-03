import { type CSSProperties, type RefCallback } from "react";

import type { CandidateEntry } from "@/core/useWorkshopBuilder";
import { Chip } from "@/components/ui";
import { cx } from "@/lib/cx";
import { formatInr } from "@/lib/format";

import { BENCH_VERDICT_BADGE, formatPartKeySpecs, verdictTone } from "./benchSpecimens";
import { ConfirmRemoveButton } from "./ConfirmRemoveButton";
import { ProcessionArt } from "./ProcessionArt";

export interface SpecimenSlabProps {
  entry: CandidateEntry;
  index: number;
  total: number;
  poseStyle: CSSProperties;
  isFocal: boolean;
  isInstalled: boolean;
  isPreviewing: boolean;
  slotEmpty: boolean;
  canReplace: boolean;
  /** Truthful bay name used by the removal confirmation copy. */
  slotLabel: string;
  /** False while the engine is unavailable: no mutation can be requested. */
  mutationsEnabled: boolean;
  slideRef: RefCallback<HTMLElement>;
  onFocusWithinSlide: () => void;
  onCenterNeighbor: () => void;
  onPreview: () => void;
  onInstall: () => void;
  onRemove: () => void;
}

const VERDICT_TOP_BAR = {
  pass: "bg-pass",
  warn: "bg-warn",
  fail: "bg-fail",
  unknown: "bg-unknown",
  neutral: "bg-line-strong",
} as const;

/**
 * Physical specimen slab on the Component Procession stage.
 *
 * Keeps compatibility verdict strictly distinct from installation and preview
 * status, exposes semantic `<article aria-roledescription="slide">` structure so
 * screen readers independently discover and activate heading, metadata, and
 * action buttons, and separates read-only centering/previewing from explicit
 * BuildState mutation (Install / Replace / Remove).
 */
export function SpecimenSlab({
  entry,
  index,
  total,
  poseStyle,
  isFocal,
  isInstalled,
  isPreviewing,
  slotEmpty,
  canReplace,
  slotLabel,
  mutationsEnabled,
  slideRef,
  onFocusWithinSlide,
  onCenterNeighbor,
  onPreview,
  onInstall,
  onRemove,
}: SpecimenSlabProps) {
  const { part, summary } = entry;
  const tone = summary ? verdictTone(summary.verdict) : "neutral";
  const badgeText = summary ? BENCH_VERDICT_BADGE[summary.verdict] : "Evaluating…";
  const keySpecs = formatPartKeySpecs(part);
  const price = part.price_inr?.value ?? summary?.price_inr ?? null;

  return (
    <article
      ref={slideRef}
      aria-roledescription="slide"
      aria-label={`${part.brand} ${part.model} (${index + 1} of ${total})`}
      aria-current={isInstalled ? "true" : undefined}
      tabIndex={isFocal ? 0 : -1}
      onFocus={onFocusWithinSlide}
      onClick={!isFocal ? onCenterNeighbor : undefined}
      data-focal={isFocal ? "true" : undefined}
      data-previewing={isPreviewing ? "true" : undefined}
      className={cx(
        "procession-slot relative shrink-0 snap-center outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent",
        !isFocal ? "cursor-pointer" : "",
      )}
      style={{
        ...poseStyle,
        width: "var(--specimen-w)",
      }}
    >
      {/* Ground contact plinth */}
      <div
        className="specimen-plinth pointer-events-none absolute inset-x-3 bottom-1 h-9"
        aria-hidden="true"
      />

      {/* Focal amber viewfinder reticle */}
      {isFocal ? (
        <span aria-hidden="true" className="pointer-events-none absolute -inset-1.5 z-20">
          <span className="absolute left-0 top-0 size-3 border-l border-t border-accent" />
          <span className="absolute right-0 top-0 size-3 border-r border-t border-accent" />
          <span className="absolute bottom-0 left-0 size-3 border-b border-l border-accent" />
          <span className="absolute bottom-0 right-0 size-3 border-b border-r border-accent" />
        </span>
      ) : null}

      {/* Cut-corner industrial specimen slab */}
      <div
        data-focal={isFocal ? "true" : undefined}
        data-previewing={isPreviewing ? "true" : undefined}
        className="specimen-slab relative flex h-full flex-col justify-between pb-3.5"
      >
        {/* Top semantic hairline bar */}
        <span aria-hidden="true" className={cx("block h-[2px] w-full", VERDICT_TOP_BAR[tone])} />

        {/* Header Row: Slot Counter + Verdict Chip + Distinct Installation/Preview Tags */}
        <div className="flex items-start justify-between gap-2 px-3.5 pt-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Chip tone={tone} showIcon>
              {badgeText}
            </Chip>
            {isInstalled ? (
              <span className="label-drafting rounded-[2px] border border-accent-border bg-accent-surface px-1.5 py-0.5 text-accent">
                Installed
              </span>
            ) : null}
            {isPreviewing && !isInstalled ? (
              <span className="label-drafting rounded-[2px] border border-accent px-1.5 py-0.5 text-ink">
                Preview
              </span>
            ) : null}
          </div>

          <span className="num-tech shrink-0 font-mono text-[10px] tracking-[0.14em] text-ink-faint">
            {String(index + 1).padStart(2, "0")}/{String(total).padStart(2, "0")}
          </span>
        </div>

        {/* Illustrative Silhouette Plinth Stage */}
        <div className="relative mx-3 mt-2 flex h-[112px] items-center justify-center border border-line/70 bg-carbon-950/75 px-2 py-1.5">
          <ProcessionArt
            part={part}
            tone={tone}
            accented={isFocal || isPreviewing || isInstalled}
            idPrefix={`proc-${part.category}-${part.id}`}
          />
          {summary && summary.not_modelled_count > 0 ? (
            <span
              className="label-drafting absolute bottom-1.5 right-1.5 rounded-[2px] border border-line bg-surface-panel/90 px-1.5 py-0.5 text-[9px] text-ink-faint"
              title="Some axes or specs lie outside geometric modelling"
            >
              {summary.not_modelled_count} unmodelled
            </span>
          ) : null}
        </div>

        {/* Nameplate, Real Key Specs & WASM Primary Finding */}
        <div className="flex flex-1 flex-col px-3.5 pt-2.5">
          <p className="label-drafting text-ink-faint">{part.brand}</p>
          <h3 className="mt-0.5 text-[13.5px] font-medium leading-snug text-ink">{part.model}</h3>

          <ul className="num-tech mt-2 flex flex-wrap gap-1">
            {keySpecs.map((spec) => (
              <li
                key={spec}
                className="rounded-[2px] border border-line bg-surface-panel/90 px-1.5 py-0.5 text-[10px] text-ink-dim"
              >
                {spec}
              </li>
            ))}
          </ul>

          <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-ink-dim">
            {summary?.primary_finding ?? part.notes[0] ?? "Evaluate against current build in WASM."}
          </p>

          {/* Footer: Price Delta & Explicit Non-Nested Actions */}
          <div className="mt-auto pt-3">
            <div className="flex items-center justify-between gap-2 border-t border-line pt-2.5">
              <div className="min-w-0">
                <p className="num-tech truncate text-xs font-medium text-ink">
                  {price != null ? formatInr(price) : "Price omitted"}
                </p>
                <p className="label-drafting truncate text-ink-faint">
                  {summary?.delta_price_inr != null &&
                  summary.delta_price_inr !== 0 &&
                  !isInstalled
                    ? `${summary.delta_price_inr > 0 ? "+" : "−"}${formatInr(
                        Math.abs(summary.delta_price_inr),
                      )} vs current`
                    : "indicative INR"}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onPreview();
                  }}
                  aria-pressed={isPreviewing}
                  aria-label={`Preview ${part.brand} ${part.model}`}
                  className={cx(
                    "min-h-[44px] rounded-[2px] border px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent xl:min-h-[32px]",
                    isPreviewing
                      ? "border-accent-border bg-accent-surface text-accent"
                      : "border-line-strong bg-surface-panel text-ink-dim hover:border-line-strong hover:text-ink",
                  )}
                >
                  {isPreviewing ? "Previewing" : "Preview"}
                </button>

                {isInstalled ? (
                  <ConfirmRemoveButton
                    partName={`${part.brand} ${part.model}`}
                    slotLabel={slotLabel}
                    disabled={!mutationsEnabled}
                    onConfirm={onRemove}
                    className="min-h-[44px] rounded-[2px] border border-line-strong bg-surface-elevated px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-dim hover:border-fail-border hover:text-fail focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent xl:min-h-[32px]"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      onInstall();
                    }}
                    disabled={!mutationsEnabled}
                    aria-label={`${canReplace ? "Replace with" : "Install"} ${part.brand} ${part.model}`}
                    title={
                      mutationsEnabled ? undefined : "Waiting for the Rust/WASM engine"
                    }
                    className="min-h-[44px] rounded-[2px] border border-accent-border bg-accent-surface px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-accent hover:bg-accent/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-45 xl:min-h-[32px]"
                  >
                    {slotEmpty ? "Install" : "Replace"}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
