import { useRef, type KeyboardEvent } from "react";
import { ArrowUpDown, Search, SlidersHorizontal, Trash2 } from "lucide-react";

import type { BuildEvaluation } from "@/core/generated/BuildEvaluation";
import type { BuildState } from "@/core/generated/BuildState";
import type { Category } from "@/core/generated/Category";
import type { Component } from "@/core/generated/Component";
import type { CandidateEntry } from "@/core/useWorkshopBuilder";
import { Chip, SectionHead, StatusIcon } from "@/components/ui";
import { cx } from "@/lib/cx";
import { formatInr } from "@/lib/format";

import { HardwareSchematic } from "./HardwareSchematic";
import {
  BENCH_VERDICT_BADGE,
  SLOT_METADATA,
  computeSlotStatus,
  formatPartKeySpecs,
  verdictTone,
  type SlotStatusSummary,
  type WhySectionId,
} from "./benchSpecimens";

interface ComponentTrayProps {
  build: BuildState;
  evaluation: BuildEvaluation | null;
  partsById: Map<string, Component>;
  activeCategory: Category;
  onSelectCategory: (category: Category) => void;
  candidates: CandidateEntry[];
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  focusedCandidateId: string | null;
  onFocusCandidate: (partId: string) => void;
  previewCandidateId: string | null;
  onPreviewCandidate: (partId: string) => void;
  onInstallPart: (slot: Category, partId: string) => void;
  onRemovePart: (slot: Category) => void;
  onJumpToSection: (section: WhySectionId) => void;
}

const CARD_TOP_ACCENT = {
  pass: "border-t-2 border-t-pass",
  warn: "border-t-2 border-t-warn",
  fail: "border-t-2 border-t-fail",
  unknown: "border-t-2 border-t-unknown",
  neutral: "border-t-2 border-t-line-strong",
} as const;

/**
 * Surface C: Docked Component Tray (M4.2 Editable Build & Candidate Browser).
 *
 * Strictly separates:
 * - browsing/focusing/previewing candidates (read-only UI interaction state)
 * - explicit Install / Replace / Remove actions mutating canonical `BuildState`.
 */
export function ComponentTray({
  build,
  evaluation,
  partsById,
  activeCategory,
  onSelectCategory,
  candidates,
  searchQuery,
  onSearchQueryChange,
  focusedCandidateId,
  onFocusCandidate,
  previewCandidateId,
  onPreviewCandidate,
  onInstallPart,
  onRemovePart,
  onJumpToSection,
}: ComponentTrayProps) {
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const slotStatuses = SLOT_METADATA.map((meta) =>
    computeSlotStatus(meta, build, partsById, evaluation),
  );
  const activeSlotStatus =
    slotStatuses.find((s) => s.meta.category === activeCategory) ?? slotStatuses[3]!;
  const populatedCount = slotStatuses.filter((s) => s.installedPart !== null).length;
  const installedInActiveSlot = build[activeCategory] ?? null;

  const handleTrackKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (candidates.length === 0) return;
    const currentIndex = Math.max(
      0,
      candidates.findIndex((c) => c.part.id === focusedCandidateId),
    );
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = Math.min(currentIndex + 1, candidates.length - 1);
    else if (event.key === "ArrowLeft") nextIndex = Math.max(currentIndex - 1, 0);
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = candidates.length - 1;

    if (nextIndex !== null && nextIndex !== currentIndex) {
      event.preventDefault();
      const target = candidates[nextIndex];
      if (target) {
        onFocusCandidate(target.part.id);
        cardRefs.current[nextIndex]?.focus();
      }
    }
  };

  return (
    <section
      aria-label="Docked Component Tray"
      className="min-w-0 overflow-hidden rounded-[2px] border border-line bg-surface-panel"
    >
      <SectionHead
        index="C"
        title="Component Tray · 7 Bays"
        aside={
          <span className="label-drafting num-tech text-ink-faint">
            {populatedCount}/{SLOT_METADATA.length} installed · live WASM evaluation
          </span>
        }
      />

      {/* 7-Category Slot Selector Strip */}
      <div className="min-w-0 overflow-hidden border-b border-line">
        <div
          className="flex snap-x snap-mandatory gap-px overflow-x-auto overscroll-x-contain bg-line lg:grid lg:grid-cols-7 lg:overflow-visible"
          role="group"
          aria-label="Hardware bay categories"
        >
          {slotStatuses.map((status) => (
            <TraySlotButton
              key={status.meta.category}
              status={status}
              selected={status.meta.category === activeCategory}
              onSelect={() => onSelectCategory(status.meta.category)}
            />
          ))}
        </div>
      </div>

      {/* Candidate Filter & Active Bay Actions Bar */}
      <div className="flex flex-col gap-2 border-b border-line bg-surface-recessed/50 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-4">
        <div className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2 rounded-[2px] border border-line bg-surface-panel px-2.5 sm:min-h-[34px] sm:max-w-[340px]">
          <Search className="size-3.5 shrink-0 text-ink-faint" aria-hidden="true" />
          <input
            type="text"
            aria-label={`Filter ${activeSlotStatus.meta.label} candidates`}
            value={searchQuery}
            onChange={(event) => onSearchQueryChange(event.target.value)}
            placeholder={`Search ${activeSlotStatus.meta.label} (${candidates.length})…`}
            className="min-h-[44px] min-w-0 flex-1 bg-transparent font-mono text-[11px] text-ink placeholder:text-ink-faint focus:outline-none sm:min-h-[34px]"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchQueryChange("")}
              className="font-mono text-[10px] uppercase text-ink-dim hover:text-ink"
            >
              Clear
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-faint">
            <SlidersHorizontal className="size-3" aria-hidden="true" />
            <span className="hidden sm:inline">All verdicts visible</span>
          </span>
          <span className="inline-flex min-h-[30px] items-center gap-1.5 rounded-[2px] border border-line bg-surface-panel px-2 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-dim">
            <ArrowUpDown className="size-3 text-accent" aria-hidden="true" />
            <span>{candidates.length} candidates</span>
          </span>
          {installedInActiveSlot ? (
            <button
              type="button"
              onClick={() => onRemovePart(activeCategory)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[2px] border border-line-strong bg-surface-panel px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-dim hover:border-fail-border hover:text-fail xl:min-h-[30px]"
            >
              <Trash2 className="size-3" aria-hidden="true" />
              <span>Remove {activeSlotStatus.meta.label}</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => onJumpToSection("fixes")}
            className="min-h-[44px] rounded-[2px] border border-dashed border-line-strong px-2 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-dim hover:border-accent-border hover:text-ink xl:min-h-[30px]"
          >
            Engine Fixes ({evaluation?.fixes.length ?? 0})
          </button>
        </div>
      </div>

      {/* Horizontal Candidate Track (Navigation & Preview never auto-install) */}
      <div className="min-w-0 overflow-hidden p-3 sm:p-4">
        {candidates.length === 0 ? (
          <div className="rounded-[2px] border border-dashed border-line-strong bg-surface-recessed/50 px-4 py-6 text-center">
            <p className="font-mono text-xs text-ink-dim">
              No {activeSlotStatus.meta.label} candidates match “{searchQuery}”.
            </p>
          </div>
        ) : (
          <div
            className="flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain pb-1"
            role="listbox"
            aria-label={`${activeSlotStatus.meta.label} hardware candidates`}
            onKeyDown={handleTrackKeyDown}
          >
            {candidates.map((entry, index) => {
              const isInstalled =
                entry.summary?.selected ?? installedInActiveSlot === entry.part.id;
              const isPreviewing = previewCandidateId === entry.part.id;
              const isFocused = focusedCandidateId === entry.part.id;
              const hasOccupiedOtherPart =
                installedInActiveSlot !== null && installedInActiveSlot !== entry.part.id;

              return (
                <CandidateCardTile
                  key={entry.part.id}
                  refCallback={(el) => {
                    cardRefs.current[index] = el;
                  }}
                  entry={entry}
                  isInstalled={isInstalled}
                  isPreviewing={isPreviewing}
                  isFocused={isFocused}
                  slotEmpty={!installedInActiveSlot}
                  canReplace={hasOccupiedOtherPart}
                  onFocus={() => onFocusCandidate(entry.part.id)}
                  onPreview={() => onPreviewCandidate(entry.part.id)}
                  onInstall={() => onInstallPart(activeCategory, entry.part.id)}
                  onRemove={() => onRemovePart(activeCategory)}
                />
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

function TraySlotButton({
  status,
  selected,
  onSelect,
}: {
  status: SlotStatusSummary;
  selected: boolean;
  onSelect: () => void;
}) {
  const isEmpty = status.installedPart === null;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cx(
        "flex min-h-[60px] w-[144px] shrink-0 snap-start flex-col justify-between border-b-2 px-3 py-2 text-left transition-colors lg:w-auto lg:min-w-0",
        selected
          ? "border-b-accent bg-surface-elevated"
          : "border-b-transparent bg-surface-panel hover:bg-surface-recessed",
      )}
    >
      <div className="flex w-full items-center justify-between gap-1.5">
        <span
          className={cx(
            "num-tech text-[10px] tracking-[0.12em]",
            selected ? "text-accent" : "text-ink-faint",
          )}
        >
          {status.meta.slotCode} {status.meta.label}
        </span>

        {isEmpty ? (
          <span
            className="rounded-[2px] border border-dashed border-line-strong px-1 py-0.5 font-mono text-[9px] uppercase text-ink-faint"
            title="Empty bay"
          >
            Empty
          </span>
        ) : (
          <StatusIcon tone={status.tone} className="size-3" />
        )}
      </div>

      <p
        className={cx(
          "mt-1 w-full truncate font-mono text-[10px]",
          isEmpty ? "text-ink-faint italic" : selected ? "text-ink" : "text-ink-dim",
        )}
      >
        {status.installedPart ? status.installedPart.model : "Empty bay"}
      </p>
    </button>
  );
}

function CandidateCardTile({
  entry,
  isInstalled,
  isPreviewing,
  isFocused,
  slotEmpty,
  canReplace,
  refCallback,
  onFocus,
  onPreview,
  onInstall,
  onRemove,
}: {
  entry: CandidateEntry;
  isInstalled: boolean;
  isPreviewing: boolean;
  isFocused: boolean;
  slotEmpty: boolean;
  canReplace: boolean;
  refCallback: (el: HTMLDivElement | null) => void;
  onFocus: () => void;
  onPreview: () => void;
  onInstall: () => void;
  onRemove: () => void;
}) {
  const { part, summary } = entry;
  const tone = summary ? verdictTone(summary.verdict) : "neutral";
  const badgeText = summary ? BENCH_VERDICT_BADGE[summary.verdict] : "Evaluating…";
  const keySpecs = formatPartKeySpecs(part);
  const price = part.price_inr?.value ?? summary?.price_inr ?? null;

  return (
    <div
      ref={refCallback}
      role="option"
      aria-selected={isInstalled}
      tabIndex={isFocused ? 0 : -1}
      onFocus={onFocus}
      className={cx(
        "flex w-[272px] shrink-0 snap-start flex-col rounded-[2px] border bg-surface-recessed sm:w-[296px]",
        CARD_TOP_ACCENT[tone],
        isPreviewing
          ? "border-accent-border ring-1 ring-accent/50"
          : isFocused
            ? "border-line-strong"
            : "border-line",
      )}
    >
      {/* Card Header: Distinct Compatibility Verdict vs Installation State */}
      <div className="flex items-center justify-between gap-2 border-b border-line bg-surface-panel px-3 py-1.5">
        <Chip tone={tone} showIcon>
          {badgeText}
        </Chip>

        <div className="flex items-center gap-1.5">
          {summary && summary.not_modelled_count > 0 ? (
            <span
              className="rounded-[2px] border border-line px-1.5 py-0.5 font-mono text-[9px] uppercase text-ink-faint"
              title="Some axes/specs are outside geometric modelling"
            >
              {summary.not_modelled_count} unmodelled
            </span>
          ) : null}
          {isInstalled ? (
            <span className="label-drafting rounded-[2px] border border-accent-border bg-accent-surface px-1.5 py-0.5 text-accent">
              Installed
            </span>
          ) : null}
        </div>
      </div>

      <div className="flex h-[64px] items-center justify-center border-b border-line bg-carbon-950/80 px-4 py-1.5">
        <HardwareSchematic category={part.category} accented={isPreviewing || isInstalled} />
      </div>

      <div className="flex flex-1 flex-col px-3 py-2.5">
        <p className="label-drafting text-ink-faint">{part.brand}</p>
        <h3 className="mt-0.5 text-[13px] font-medium leading-snug text-ink">{part.model}</h3>

        <ul className="num-tech mt-2 flex flex-wrap gap-1">
          {keySpecs.map((spec) => (
            <li
              key={spec}
              className="rounded-[2px] border border-line bg-surface-panel px-1.5 py-0.5 text-[10px] text-ink-dim"
            >
              {spec}
            </li>
          ))}
        </ul>

        <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-ink-dim">
          {summary?.primary_finding ?? part.notes[0] ?? "Evaluate against current build in WASM."}
        </p>

        <div className="mt-auto pt-2.5">
          <div className="flex items-center justify-between gap-2 border-t border-line pt-2">
            <div>
              <p className="num-tech text-xs font-medium text-ink">
                {price != null ? formatInr(price) : "Price omitted"}
              </p>
              <p className="label-drafting text-ink-faint">
                {summary?.delta_price_inr != null && summary.delta_price_inr !== 0 && !isInstalled
                  ? `${summary.delta_price_inr > 0 ? "+" : "−"}${formatInr(
                      Math.abs(summary.delta_price_inr),
                    )} vs current`
                  : "indicative INR"}
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onPreview}
                aria-pressed={isPreviewing}
                aria-label={`Preview ${part.brand} ${part.model}`}
                className={cx(
                  "min-h-[44px] rounded-[2px] border px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors xl:min-h-[32px]",
                  isPreviewing
                    ? "border-accent-border bg-accent-surface text-accent"
                    : "border-line bg-surface-panel text-ink-dim hover:border-line-strong hover:text-ink",
                )}
              >
                {isPreviewing ? "Previewing" : "Preview"}
              </button>

              {isInstalled ? (
                <button
                  type="button"
                  onClick={onRemove}
                  aria-label={`Remove ${part.brand} ${part.model}`}
                  className="min-h-[44px] rounded-[2px] border border-line-strong bg-surface-elevated px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-dim hover:border-fail-border hover:text-fail xl:min-h-[32px]"
                >
                  Remove
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onInstall}
                  aria-label={`${canReplace ? "Replace with" : "Install"} ${part.brand} ${part.model}`}
                  className="min-h-[44px] rounded-[2px] border border-accent-border bg-accent-surface px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-accent hover:bg-accent/20 xl:min-h-[32px]"
                >
                  {slotEmpty ? "Install" : "Replace"}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
