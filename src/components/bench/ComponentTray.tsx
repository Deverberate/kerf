import { ArrowUpDown, Search, SlidersHorizontal } from "lucide-react";

import type { BuildEvaluation } from "@/core/generated/BuildEvaluation";
import type { BuildState } from "@/core/generated/BuildState";
import type { Category } from "@/core/generated/Category";
import type { Component } from "@/core/generated/Component";
import type { CandidateEntry } from "@/core/useWorkshopBuilder";
import { SectionHead, StatusIcon } from "@/components/ui";
import { cx } from "@/lib/cx";

import { ComponentProcession } from "./ComponentProcession";
import { ConfirmRemoveButton } from "./ConfirmRemoveButton";
import {
  SLOT_METADATA,
  computeSlotStatus,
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
  /** False while the engine is unavailable; mutation controls stay disabled. */
  mutationsEnabled: boolean;
  onJumpToSection: (section: WhySectionId) => void;
}

/**
 * Surface C: Docked Component Tray (M4.3 Component Procession).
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
  mutationsEnabled,
  onJumpToSection,
}: ComponentTrayProps) {
  const slotStatuses = SLOT_METADATA.map((meta) =>
    computeSlotStatus(meta, build, partsById, evaluation),
  );
  const activeSlotStatus =
    slotStatuses.find((s) => s.meta.category === activeCategory) ?? slotStatuses[3]!;
  const populatedCount = slotStatuses.filter((s) => s.installedPart !== null).length;
  const installedInActiveSlot = build[activeCategory] ?? null;
  const installedPartInActiveSlot = installedInActiveSlot
    ? (partsById.get(installedInActiveSlot) ?? null)
    : null;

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
          {installedPartInActiveSlot ? (
            <ConfirmRemoveButton
              partName={`${installedPartInActiveSlot.brand} ${installedPartInActiveSlot.model}`}
              slotLabel={activeSlotStatus.meta.label}
              identify="slot"
              showIcon
              disabled={!mutationsEnabled}
              onConfirm={() => onRemovePart(activeCategory)}
              className="min-h-[44px] rounded-[2px] border border-line-strong bg-surface-panel px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-dim hover:border-fail-border hover:text-fail xl:min-h-[30px]"
            />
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

      {/* M4.3 Component Procession Stage */}
      <ComponentProcession
        activeCategory={activeCategory}
        categoryLabel={activeSlotStatus.meta.label}
        candidates={candidates}
        searchQuery={searchQuery}
        focusedCandidateId={focusedCandidateId}
        previewCandidateId={previewCandidateId}
        installedPartId={installedInActiveSlot}
        mutationsEnabled={mutationsEnabled}
        onClearSearch={() => onSearchQueryChange("")}
        onFocusCandidate={onFocusCandidate}
        onPreviewCandidate={onPreviewCandidate}
        onInstallPart={onInstallPart}
        onRemovePart={onRemovePart}
      />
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
