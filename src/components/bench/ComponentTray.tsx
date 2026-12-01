import { ArrowUpDown, Search, SlidersHorizontal } from "lucide-react";

import type { Category } from "@/core/generated/Category";
import { Chip, SectionHead, StatusIcon } from "@/components/ui";
import { cx } from "@/lib/cx";
import { formatInr } from "@/lib/format";

import { HardwareSchematic } from "./HardwareSchematic";
import {
  TRAY_SLOTS,
  TRAY_SPECIMENS,
  type SpecimenCard,
  type TraySlotSpecimen,
  type WhySectionId,
} from "./benchSpecimens";

interface ComponentTrayProps {
  activeCategory: Category;
  onSelectCategory: (category: Category) => void;
  inspectedId: string;
  onInspectSpecimen: (specimen: SpecimenCard) => void;
  onJumpToSection: (section: WhySectionId) => void;
}

const CARD_TOP_ACCENT: Record<SpecimenCard["tone"], string> = {
  pass: "border-t-2 border-t-pass",
  warn: "border-t-2 border-t-warn",
  fail: "border-t-2 border-t-fail",
  unknown: "border-t-2 border-t-unknown",
  neutral: "border-t-2 border-t-line-strong",
};

/**
 * Surface C: Docked Component Tray.
 *
 * Selectively adapts the CategoryRail, ControlsBar, ProductCarousel, and
 * ProductCard patterns from archive/m3-3-selection-wip directly beneath the
 * Persistent Construction Bench. Renders static candidate specimens only
 * (no placement/swapping, no live search filtering, no verdict math).
 */
export function ComponentTray({
  activeCategory,
  onSelectCategory,
  inspectedId,
  onInspectSpecimen,
  onJumpToSection,
}: ComponentTrayProps) {
  const activeSlot = TRAY_SLOTS.find((s) => s.category === activeCategory) ?? TRAY_SLOTS[3]!;
  const cards = TRAY_SPECIMENS[activeCategory] ?? [];
  const populatedCount = TRAY_SLOTS.filter((s) => s.state === "populated").length;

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
            {populatedCount}/{TRAY_SLOTS.length} populated · static specimens
          </span>
        }
      />

      {/* 7-Category Slot Selector Strip (Selected, Populated & Empty states) */}
      <div className="min-w-0 overflow-hidden border-b border-line">
        <div
          className="flex snap-x snap-mandatory gap-px overflow-x-auto overscroll-x-contain bg-line lg:grid lg:grid-cols-7 lg:overflow-visible"
          role="group"
          aria-label="Hardware bay categories"
        >
          {TRAY_SLOTS.map((slot) => (
            <TraySlotButton
              key={slot.category}
              slot={slot}
              selected={slot.category === activeCategory}
              onSelect={() => onSelectCategory(slot.category)}
            />
          ))}
        </div>
      </div>

      {/* Static Controls Strip (M4 Search/Filter/Sort Spec Placeholder) */}
      <div className="flex flex-col gap-2 border-b border-line bg-surface-recessed/50 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-4">
        <div className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2 rounded-[2px] border border-line bg-surface-panel px-2.5 sm:min-h-[34px] sm:max-w-[340px]">
          <Search className="size-3.5 shrink-0 text-ink-faint" aria-hidden="true" />
          <input
            type="text"
            readOnly
            aria-label={`Search ${activeSlot.label} specimens (M4 placeholder)`}
            value=""
            placeholder={`Search ${activeSlot.label}… (filter active in M4)`}
            className="min-h-[44px] min-w-0 flex-1 bg-transparent font-mono text-[11px] text-ink placeholder:text-ink-faint focus:outline-none sm:min-h-[34px]"
          />
          <span className="label-drafting shrink-0 rounded-[2px] border border-dashed border-line-strong px-1.5 py-0.5 text-ink-faint">
            M4
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-faint">
            <SlidersHorizontal className="size-3" aria-hidden="true" />
            <span className="hidden sm:inline">Keep rejected visible</span>
          </span>
          <span className="inline-flex min-h-[30px] items-center gap-1.5 rounded-[2px] border border-line bg-surface-panel px-2 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-dim">
            <ArrowUpDown className="size-3 text-accent" aria-hidden="true" />
            <span>Sort: M4</span>
          </span>
          <button
            type="button"
            onClick={() => onJumpToSection("fixes")}
            className="min-h-[44px] rounded-[2px] border border-dashed border-line-strong px-2 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-dim hover:border-accent-border hover:text-ink xl:min-h-[30px]"
          >
            Fix Slot Spec
          </button>
        </div>
      </div>

      {/* Horizontal Snap-Scroll Static Specimen Track */}
      <div className="min-w-0 overflow-hidden p-3 sm:p-4">
        <div
          className="flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain pb-1"
          role="region"
          aria-label={`${activeSlot.label} static hardware specimens`}
        >
          {cards.map((card) => {
            const isInspected = card.id === inspectedId;
            return (
              <SpecimenCardTile
                key={card.id}
                specimen={card}
                isInspected={isInspected}
                onInspect={() => onInspectSpecimen(card)}
              />
            );
          })}
        </div>
      </div>
    </section>
  );
}

function TraySlotButton({
  slot,
  selected,
  onSelect,
}: {
  slot: TraySlotSpecimen;
  selected: boolean;
  onSelect: () => void;
}) {
  const isEmpty = slot.state === "empty";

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
          {slot.slotCode} {slot.label}
        </span>

        {isEmpty ? (
          <span
            className="rounded-[2px] border border-dashed border-line-strong px-1 py-0.5 font-mono text-[9px] uppercase text-ink-faint"
            title="Empty bay"
          >
            Empty
          </span>
        ) : (
          <StatusIcon tone={slot.tone} className="size-3" />
        )}
      </div>

      <p
        className={cx(
          "mt-1 w-full truncate font-mono text-[10px]",
          isEmpty ? "text-ink-faint italic" : selected ? "text-ink" : "text-ink-dim",
        )}
      >
        {slot.populatedName ?? "No part installed"}
      </p>
    </button>
  );
}

function SpecimenCardTile({
  specimen,
  isInspected,
  onInspect,
}: {
  specimen: SpecimenCard;
  isInspected: boolean;
  onInspect: () => void;
}) {
  return (
    <article
      className={cx(
        "flex w-[272px] shrink-0 snap-start flex-col rounded-[2px] border bg-surface-recessed sm:w-[296px]",
        CARD_TOP_ACCENT[specimen.tone],
        isInspected ? "border-accent-border ring-1 ring-accent/40" : "border-line",
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-line bg-surface-panel px-3 py-1.5">
        <Chip tone={specimen.tone} showIcon>
          {specimen.shellStatusLabel}
        </Chip>
        {specimen.inBenchSlot ? (
          <span className="label-drafting text-accent">In bay</span>
        ) : null}
      </div>

      <div className="flex h-[68px] items-center justify-center border-b border-line bg-carbon-950/80 px-4 py-1.5">
        <HardwareSchematic category={specimen.category} accented={isInspected} />
      </div>

      <div className="flex flex-1 flex-col px-3 py-2.5">
        <p className="label-drafting text-ink-faint">{specimen.brand}</p>
        <h3 className="mt-0.5 text-[13px] font-medium leading-snug text-ink">{specimen.model}</h3>

        <ul className="num-tech mt-2 flex flex-wrap gap-1">
          {specimen.keySpecs.map((spec) => (
            <li
              key={spec}
              className="rounded-[2px] border border-line bg-surface-panel px-1.5 py-0.5 text-[10px] text-ink-dim"
            >
              {spec}
            </li>
          ))}
        </ul>

        <p className="mt-2 text-[11px] leading-relaxed text-ink-dim">{specimen.specimenNote}</p>

        <div className="mt-auto pt-2.5">
          <div className="flex items-center justify-between gap-2 border-t border-line pt-2">
            <div>
              <p className="num-tech text-xs font-medium text-ink">
                {specimen.priceInr != null ? formatInr(specimen.priceInr) : "Price omitted"}
              </p>
              <p className="label-drafting text-ink-faint">indicative · M4 swap</p>
            </div>

            <button
              type="button"
              onClick={onInspect}
              className={cx(
                "min-h-[44px] rounded-[2px] border px-3 font-mono text-[10px] uppercase tracking-[0.12em] transition-colors xl:min-h-[34px]",
                isInspected
                  ? "border-accent-border bg-accent-surface text-accent"
                  : "border-line bg-surface-elevated text-ink hover:border-line-strong",
              )}
            >
              {isInspected ? "Inspecting WHY" : "Inspect"}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
