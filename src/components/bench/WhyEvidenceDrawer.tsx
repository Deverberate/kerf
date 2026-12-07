import { useEffect, useRef, useState } from "react";
import { ArrowRight, Crosshair, ExternalLink, ShieldAlert, Wrench, X } from "lucide-react";

import type { BuildEvaluation } from "@/core/generated/BuildEvaluation";
import type { BuildState } from "@/core/generated/BuildState";
import type { Category } from "@/core/generated/Category";
import type { Component } from "@/core/generated/Component";
import type { Fix } from "@/core/generated/Fix";
import type { RuleEvaluation } from "@/core/generated/RuleEvaluation";
import type { Verdict } from "@/core/generated/Verdict";
import type { FixPreviewFailure, PendingFixPreview } from "@/core/useWorkshopBuilder";
import {
  Chip,
  InsetFrame,
  ToneDot,
  VERDICT_PRESENTATION,
  evidenceDeltaClass,
  ruleTitle,
} from "@/components/ui";
import { cx } from "@/lib/cx";
import { formatDelta, formatInr, formatQuantity, hostOf, humaniseKey } from "@/lib/format";

import {
  SLOT_METADATA,
  computeSlotStatus,
  readCaseEnvelopeContext,
  verdictTone,
  type AnchorId,
  type WhySectionId,
} from "./benchSpecimens";
import { FixPreviewPanel } from "./FixPreview";

interface WhyEvidenceDrawerProps {
  open: boolean;
  onClose: () => void;
  activeSection: WhySectionId;
  onSelectSection: (section: WhySectionId) => void;
  activeAnchor: AnchorId | null;
  build: BuildState;
  evaluation: BuildEvaluation | null;
  isPreviewingUninstalled: boolean;
  previewPart: Component | null;
  partsById: Map<string, Component>;
  activeCategory: Category;
  onClearPreview: () => void;
  onInstallPart: (slot: Category, partId: string) => void;
  /** False while the engine is unavailable; fix confirmation stays disabled. */
  mutationsEnabled: boolean;
  /** The same pending fix the bench banner renders — one shared preview state. */
  pendingFix: PendingFixPreview | null;
  pendingFixIsStale: boolean;
  fixPreviewFailure: FixPreviewFailure | null;
  onPreviewFix: (fix: Fix) => void;
  onConfirmFix: () => void;
  onCancelFix: () => void;
  /** M4.4e: the rule currently selected in the orthographic proof, if any. */
  selectedRuleId?: string | null;
  onSelectRule?: (ruleId: string) => void;
  /** When true (Character Select), defaults the rail to the calm 'In this build' lookbook summary. */
  compactBuildMode?: boolean;
  onSelectBuildSlot?: (category: Category) => void;
  onAssembleBuild?: () => void;
}

const SECTION_TABS: readonly { id: WhySectionId; label: string }[] = [
  { id: "spatial", label: "Spatial" },
  { id: "logical", label: "Logical / Elec" },
  { id: "fixes", label: "Fixes" },
  { id: "provenance", label: "Provenance" },
];

const OUTCOME_ORDER: Record<Verdict, number> = {
  INCOMPATIBLE: 0,
  INSUFFICIENT_DATA: 1,
  COMPATIBLE_WITH_DISCLAIMERS: 2,
  COMPATIBLE: 3,
};

export const SPATIAL_RULE_IDS = new Set([
  "gpu_length",
  "gpu_height",
  "gpu_thickness",
  "cooler_height",
  "psu_length",
  "ram_clearance",
]);

function sortRules(rules: RuleEvaluation[]): RuleEvaluation[] {
  return [...rules].sort((a, b) => OUTCOME_ORDER[a.outcome] - OUTCOME_ORDER[b.outcome]);
}

/**
 * Surface D: Anchored WHY Evidence Drawer.
 *
 * Displays live canonical Rust `BuildEvaluation` results (verdict, rule findings,
 * NOT_MODELLED boundary notices, power caveats, fix recommendations, and catalog
 * specs/BoolFacts/provenance) for either the installed build or an explicitly
 * previewed candidate without mutating `BuildState`.
 */
export function WhyEvidenceDrawer({
  open,
  onClose,
  activeSection,
  onSelectSection,
  activeAnchor,
  build,
  evaluation,
  isPreviewingUninstalled,
  previewPart,
  partsById,
  activeCategory,
  onClearPreview,
  onInstallPart,
  mutationsEnabled,
  pendingFix,
  pendingFixIsStale,
  fixPreviewFailure,
  onPreviewFix,
  onConfirmFix,
  onCancelFix,
  selectedRuleId = null,
  onSelectRule,
  compactBuildMode = false,
  onSelectBuildSlot,
  onAssembleBuild,
}: WhyEvidenceDrawerProps) {
  const [railTab, setRailTab] = useState<"build" | "why">(compactBuildMode ? "build" : "why");
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setRailTab(compactBuildMode ? "build" : "why");
  }, [compactBuildMode]);

  useEffect(() => {
    if (selectedRuleId || isPreviewingUninstalled) {
      setRailTab("why");
    }
  }, [selectedRuleId, isPreviewingUninstalled]);
  const prevSelectedRuleIdRef = useRef<string | null>(null);
  const prevOpenRef = useRef<boolean>(open);
  const prevActiveSectionRef = useRef<WhySectionId>(activeSection);

  useEffect(() => {
    const prevSelected = prevSelectedRuleIdRef.current;
    const prevOpen = prevOpenRef.current;
    const prevSection = prevActiveSectionRef.current;

    prevSelectedRuleIdRef.current = selectedRuleId;
    prevOpenRef.current = open;
    prevActiveSectionRef.current = activeSection;

    if (!selectedRuleId) return;

    const expectedSection: WhySectionId = SPATIAL_RULE_IDS.has(selectedRuleId)
      ? "spatial"
      : "logical";
    const selectionChanged = prevSelected !== selectedRuleId;
    const drawerJustOpened = !prevOpen && open;
    const switchedToMatchingSection =
      prevSection !== activeSection &&
      (activeSection === expectedSection ||
        (expectedSection === "logical" && activeSection === "electrical"));

    if (!selectionChanged && !drawerJustOpened && !switchedToMatchingSection) {
      return;
    }

    const container = scrollContainerRef.current;
    if (!container) return;

    const escapedId =
      typeof CSS !== "undefined" && typeof CSS.escape === "function"
        ? CSS.escape(selectedRuleId)
        : selectedRuleId.replace(/"/g, '\\"');
    const card = container.querySelector<HTMLElement>(`[data-why-rule="${escapedId}"]`);
    if (!card) return;

    const containerRect = container.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    const hasLayout = containerRect.height > 0 && cardRect.height > 0;
    const alreadyVisible =
      hasLayout &&
      cardRect.top >= containerRect.top &&
      cardRect.bottom <= containerRect.bottom;

    if (alreadyVisible) return;

    if (typeof card.scrollIntoView === "function") {
      card.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [selectedRuleId, open, activeSection, evaluation]);

  const casePart = build.case ? (partsById.get(build.case) ?? null) : null;
  const envelope = readCaseEnvelopeContext(
    casePart,
    build.panel_mode ?? "steel",
    build.gpu_orientation ?? "horizontal",
  );

  const verdictInfo = evaluation ? VERDICT_PRESENTATION[evaluation.verdict] : null;
  const sortedRules = evaluation ? sortRules(evaluation.rules) : [];
  const spatialRules = sortedRules.filter((r) => SPATIAL_RULE_IDS.has(r.rule_id));
  const logicalElecRules = sortedRules.filter((r) => !SPATIAL_RULE_IDS.has(r.rule_id));
  const inspectedPart = previewPart;

  return (
    <>
      {open ? (
        <div
          className="fixed inset-0 z-30 bg-carbon-950/80 xl:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      ) : null}

      <aside
        aria-label="Anchored WHY Evidence Drawer"
        className={cx(
          "flex flex-col bg-surface-panel",
          "xl:static xl:z-auto xl:flex xl:w-[360px] xl:shrink-0 xl:border-l xl:border-line",
          open
            ? "fixed inset-x-0 bottom-0 z-40 h-[72dvh] max-h-[76dvh] rounded-t-[2px] border-t-2 border-accent-border sm:inset-x-auto sm:inset-y-0 sm:right-0 sm:h-auto sm:max-h-none sm:w-full sm:max-w-[360px] sm:rounded-none sm:border-l sm:border-t-0"
            : "hidden xl:flex",
        )}
      >
        {/* Sticky Drawer Header */}
        <div className="shrink-0 border-b border-line bg-surface-recessed">
          <div className="flex justify-center pt-2 sm:hidden" aria-hidden="true">
            <span className="h-1 w-10 rounded-[1px] bg-line-strong" />
          </div>

          <div className="flex items-center justify-between gap-2 px-4 py-3">
            <div className="flex min-w-0 items-center gap-2">
              <div className="inline-flex items-center rounded-full border border-line bg-surface-panel p-0.5">
                <button
                  type="button"
                  onClick={() => setRailTab("build")}
                  aria-pressed={railTab === "build"}
                  className={cx(
                    "rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors",
                    railTab === "build"
                      ? "bg-ink text-surface-panel"
                      : "text-ink-faint hover:text-ink",
                  )}
                >
                  In this build
                </button>
                <button
                  type="button"
                  onClick={() => setRailTab("why")}
                  aria-pressed={railTab === "why"}
                  className={cx(
                    "rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors",
                    railTab === "why"
                      ? "bg-ink text-surface-panel"
                      : "text-ink-faint hover:text-ink",
                  )}
                >
                  Why Proof
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close WHY evidence drawer"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-line bg-surface-panel text-ink-dim hover:border-line-strong hover:text-ink xl:hidden"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>

          {isPreviewingUninstalled && inspectedPart ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-accent-border/40 bg-accent-surface/60 px-4 py-2">
              <span className="font-mono text-[10px] text-accent">
                Previewing swap (build unchanged)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onInstallPart(activeCategory, inspectedPart.id)}
                  className="rounded-[2px] border border-accent-border bg-accent-surface px-2 py-1 font-mono text-[10px] uppercase text-accent hover:bg-accent/20"
                >
                  Install into build
                </button>
                <button
                  type="button"
                  onClick={onClearPreview}
                  className="rounded-[2px] border border-line bg-surface-panel px-2 py-1 font-mono text-[10px] uppercase text-ink-dim hover:text-ink"
                >
                  Clear
                </button>
              </div>
            </div>
          ) : null}

          {railTab === "why" ? (
            <div className="flex flex-wrap gap-1 border-t border-line px-3 py-2">
              {SECTION_TABS.map((tab) => {
                const active =
                  activeSection === tab.id ||
                  (tab.id === "logical" && activeSection === "electrical");
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      onSelectSection(tab.id);
                      const headingId =
                        tab.id === "spatial"
                          ? "why-spatial-heading"
                          : tab.id === "logical"
                            ? "why-logical-heading"
                            : tab.id === "fixes"
                              ? "why-fixes-heading"
                              : "why-provenance-heading";
                      const el = scrollContainerRef.current?.querySelector<HTMLElement>(
                        `[aria-labelledby="${headingId}"]`,
                      );
                      if (el && typeof el.scrollIntoView === "function") {
                        el.scrollIntoView({ block: "start", behavior: "smooth" });
                      }
                    }}
                    aria-pressed={active}
                    data-why-fixes-tab={tab.id === "fixes" ? "true" : undefined}
                    className={cx(
                      "min-h-[36px] rounded-full border px-2.5 text-[11px] font-medium transition-colors xl:min-h-[28px]",
                      active
                        ? "border-accent-border bg-accent-surface text-accent"
                        : "border-line bg-surface-panel text-ink-faint hover:text-ink-dim",
                    )}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        {railTab === "build" ? (
          <div className="flex min-h-0 flex-1 flex-col justify-between">
            <div className="min-h-0 flex-1 divide-y divide-line overflow-y-auto px-4">
              {SLOT_METADATA.map((meta) => {
                const status = computeSlotStatus(meta, build, partsById, evaluation);
                const isActive = meta.category === activeCategory;
                return (
                  <button
                    key={meta.category}
                    type="button"
                    onClick={() => onSelectBuildSlot?.(meta.category)}
                    className={cx(
                      "flex w-full items-center justify-between gap-3 py-3 text-left transition-colors",
                      isActive ? "text-ink" : "text-ink-dim hover:text-ink",
                    )}
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-faint">
                        {meta.label}
                      </p>
                      <p className="mt-0.5 truncate text-xs font-medium text-ink">
                        {status.installedPart
                          ? `${status.installedPart.brand} ${status.installedPart.model}`
                          : "Empty slot"}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {status.installedPart?.price_inr?.value != null ? (
                        <span className="num-tech font-mono text-[11px] text-ink-faint">
                          {formatInr(status.installedPart.price_inr.value)}
                        </span>
                      ) : null}
                      <ToneDot tone={status.tone} />
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="shrink-0 border-t border-line bg-surface-panel p-4">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs text-ink-dim">Indicative total</span>
                <span className="num-tech font-mono text-base font-semibold text-ink">
                  {evaluation ? formatInr(evaluation.totals.price_inr) : "—"}
                </span>
              </div>
              {evaluation && verdictInfo ? (
                <div className="mt-2 flex items-center justify-between gap-2">
                  <Chip tone={verdictInfo.tone} showIcon>
                    {verdictInfo.label}
                  </Chip>
                  <button
                    type="button"
                    onClick={() => setRailTab("why")}
                    className="font-mono text-[10px] uppercase tracking-[0.08em] text-accent underline underline-offset-2"
                  >
                    Inspect proof
                  </button>
                </div>
              ) : null}
              {onAssembleBuild ? (
                <button
                  type="button"
                  onClick={onAssembleBuild}
                  className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-ink px-4 text-xs font-medium text-surface-panel transition-opacity hover:opacity-90"
                >
                  <span>Place in Chassis</span>
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Scrollable Evidence Receipt Stack */}
        <div
          ref={scrollContainerRef}
          hidden={railTab !== "why"}
          className={cx(
            "min-h-0 flex-1 divide-y divide-line overflow-y-auto overscroll-contain",
            railTab !== "why" && "hidden",
          )}
        >
          {/* 01 VERDICT */}
          <section
            aria-labelledby="why-verdict-heading"
            className={cx("border-l-2 p-4", verdictInfo?.rule ?? "border-l-line")}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="label-drafting num-tech text-accent">01 · Verdict</span>
              {evaluation && verdictInfo ? (
                <Chip tone={verdictInfo.tone} showIcon>
                  {verdictInfo.code}
                </Chip>
              ) : (
                <Chip tone="neutral">Waiting for WASM</Chip>
              )}
            </div>

            <h2
              id="why-verdict-heading"
              className={cx(
                "mt-2.5 text-base font-semibold tracking-tight",
                verdictInfo?.text ?? "text-ink",
              )}
            >
              {verdictInfo?.label ?? "Loading Engine…"}
            </h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-ink-dim">
              {verdictInfo?.headline ?? "Verdict computed by rigfit-core WASM."}
            </p>
            {evaluation?.primary_rule_id ? (
              <p className="mt-2 font-mono text-[10px] text-ink-dim">
                Lead rule: <span className="text-ink">{ruleTitle(evaluation.primary_rule_id)}</span>
              </p>
            ) : null}
            {activeAnchor ? (
              <p className="mt-1 font-mono text-[10px] text-accent">
                Focused anchor: {activeAnchor}
              </p>
            ) : null}

            {/* Separate Non-Verdict NOT_MODELLED Boundary Disclosures */}
            {evaluation && evaluation.not_modelled.length > 0 ? (
              <div className="mt-3 rounded-[2px] border border-dashed border-line-strong bg-surface-recessed p-2.5">
                <p className="label-drafting text-ink-dim">
                  NOT_MODELLED Boundaries ({evaluation.not_modelled.length})
                </p>
                <ul className="mt-1.5 space-y-1.5">
                  {evaluation.not_modelled.map((notice) => (
                    <li key={`${notice.scope}-${notice.component_id ?? "none"}`} className="text-[11px] leading-relaxed text-ink-dim">
                      <span className="mr-1.5 font-mono text-[10px] uppercase text-ink-faint">
                        {notice.scope}:
                      </span>
                      {notice.message}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

          {/* 02 SPATIAL EVIDENCE */}
          <section
            aria-labelledby="why-spatial-heading"
            className={cx("p-4", activeSection === "spatial" && "bg-surface-recessed/35")}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="label-drafting num-tech text-accent">02 · Spatial Rules</span>
              <span className="label-drafting text-ink-faint">{spatialRules.length} rules</span>
            </div>

            <h3 id="why-spatial-heading" className="sr-only">
              Spatial rule evaluations
            </h3>

            <InsetFrame className="mt-3 p-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="label-spec text-ink-dim">Active Cooler Ceiling</span>
                <span className="num-tech font-mono text-sm font-medium text-accent">
                  {envelope.coolerLimitMm != null ? `${envelope.coolerLimitMm} mm` : "?"}
                </span>
              </div>
              <p className="mt-1 font-mono text-[10px] text-ink-faint">{envelope.coolerLimitLabel}</p>
            </InsetFrame>

            <div className="mt-3 space-y-2">
              {spatialRules.length === 0 ? (
                <p className="font-mono text-[11px] text-ink-faint">
                  No spatial rule triggered for the current slot combination.
                </p>
              ) : (
                spatialRules.map((rule) => (
                  <RuleReceiptCard
                    key={rule.rule_id}
                    rule={rule}
                    selected={selectedRuleId === rule.rule_id}
                    onSelect={onSelectRule}
                  />
                ))
              )}
            </div>
          </section>

          {/* 03 LOGICAL & ELECTRICAL RULES */}
          <section
            aria-labelledby="why-logical-heading"
            className={cx(
              "p-4",
              (activeSection === "logical" || activeSection === "electrical") &&
                "bg-surface-recessed/35",
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="label-drafting num-tech text-accent">03 · Logical & Electrical</span>
              <span className="label-drafting text-ink-faint">{logicalElecRules.length} rules</span>
            </div>

            <h3 id="why-logical-heading" className="sr-only">
              Logical and electrical evaluations
            </h3>

            <div className="mt-3 space-y-2">
              {logicalElecRules.map((rule) => (
                <RuleReceiptCard
                  key={rule.rule_id}
                  rule={rule}
                  selected={selectedRuleId === rule.rule_id}
                  onSelect={onSelectRule}
                />
              ))}
            </div>

            {evaluation ? (
              <div className="mt-3 rounded-[2px] border border-line bg-surface-recessed p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="label-spec text-ink">Power Estimate Basis</span>
                  <span className="label-drafting text-ink-faint">is_estimate</span>
                </div>
                <p className="mt-1 font-mono text-[10px] leading-relaxed text-ink-dim">
                  {evaluation.power.basis}
                </p>
                {evaluation.power.caveats.map((caveat, i) => (
                  <p key={i} className="mt-1 text-[11px] leading-relaxed text-ink-faint">
                    • {caveat}
                  </p>
                ))}
                {evaluation.power.missing.map((missing, i) => (
                  <p key={i} className="mt-1 font-mono text-[10px] text-warn">
                    Missing power input: {missing}
                  </p>
                ))}
              </div>
            ) : null}
          </section>

          {/* 04 FIX RECOMMENDATIONS */}
          <section
            aria-labelledby="why-fixes-heading"
            className={cx("p-4", activeSection === "fixes" && "bg-surface-recessed/35")}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="label-drafting num-tech text-accent">04 · Fix Recommendations</span>
              <span className="label-drafting text-ink-faint">
                {evaluation?.fixes.length ?? 0} verified fixes
              </span>
            </div>

            <h3 id="why-fixes-heading" className="sr-only">
              Engine fix recommendations
            </h3>

            {pendingFix ? (
              <FixPreviewPanel
                pendingFix={pendingFix}
                isStale={pendingFixIsStale}
                failure={fixPreviewFailure}
                engineReady={mutationsEnabled}
                proposedPart={partsById.get(pendingFix.toPartId) ?? null}
                onConfirm={onConfirmFix}
                onCancel={onCancelFix}
              />
            ) : null}

            {evaluation && evaluation.fixes.length > 0 ? (
              <div className="mt-3 space-y-2">
                {evaluation.fixes.map((fix) => {
                  const isPending =
                    pendingFix?.ruleId === fix.rule_id && pendingFix?.toPartId === fix.to_part_id;
                  return (
                    <div
                      key={`${fix.rule_id}-${fix.to_part_id}`}
                      className={cx(
                        "rounded-[2px] border bg-surface-recessed p-3",
                        isPending ? "border-accent-border" : "border-line",
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[12px] font-medium text-ink">{fix.to_model}</p>
                          <p className="mt-1 font-mono text-[10px] text-ink-dim">{fix.message}</p>
                          <p className="mt-1 font-mono text-[10px] text-ink-faint">
                            Engine-declared result:{" "}
                            <span className="text-ink-dim">
                              {VERDICT_PRESENTATION[fix.resulting_verdict].code}
                            </span>
                          </p>
                          {fix.price_delta_inr != null ? (
                            <p className="num-tech mt-1 text-[10px] text-ink-faint">
                              Δ {fix.price_delta_inr > 0 ? "+" : "−"}
                              {formatInr(Math.abs(fix.price_delta_inr))}
                            </p>
                          ) : null}
                        </div>
                        {!isPreviewingUninstalled ? (
                          <button
                            type="button"
                            onClick={() => onPreviewFix(fix)}
                            aria-pressed={isPending}
                            aria-label={`Preview fix · ${ruleTitle(fix.rule_id)}`}
                            data-fix-preview-trigger={`${fix.rule_id}::${fix.slot}::${fix.to_part_id}`}
                            title="Evaluate this fix's resulting build without installing it"
                            className={cx(
                              "inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-[2px] border px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent xl:min-h-[32px]",
                              isPending
                                ? "border-accent-border bg-accent-surface text-accent"
                                : "border-line-strong bg-surface-panel text-ink-dim hover:border-accent-border hover:text-ink",
                            )}
                          >
                            <Wrench className="size-3" aria-hidden="true" />
                            {isPending ? "Previewing" : "Preview fix"}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="mt-2 font-mono text-[11px] text-ink-faint">
                {isPreviewingUninstalled
                  ? "Fix suggestions compute on full evaluations of the installed build."
                  : "No incompatible fix replacements available or needed."}
              </p>
            )}
          </section>

          {/* 05 PROVENANCE & CATALOG FACTS */}
          <section
            aria-labelledby="why-provenance-heading"
            className={cx("p-4", activeSection === "provenance" && "bg-surface-recessed/35")}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="label-drafting num-tech text-accent">05 · Provenance & Specs</span>
              <Chip tone="neutral">Catalog v2</Chip>
            </div>

            <h3 id="why-provenance-heading" className="sr-only">
              Part specifications, boolean facts and provenance
            </h3>

            {inspectedPart ? (
              <div className="mt-3 space-y-2.5 text-[11px]">
                <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                  <span className="text-ink-faint">{inspectedPart.id}</span>
                  {inspectedPart.provenance.source_url ? (
                    <a
                      href={inspectedPart.provenance.source_url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex items-center gap-1 text-accent underline underline-offset-2"
                    >
                      <span>{hostOf(inspectedPart.provenance.source_url)}</span>
                      <ExternalLink className="size-3" aria-hidden="true" />
                    </a>
                  ) : null}
                </div>

                <ul className="space-y-1.5 rounded-[2px] border border-line bg-surface-recessed p-2.5 font-mono text-[10px]">
                  {Object.entries(inspectedPart.specs).flatMap(([key, specs]) =>
                    specs.map((spec, idx) => (
                      <li key={`${key}-${idx}`} className="flex items-baseline justify-between gap-2">
                        <span className="text-ink-faint">{humaniseKey(key)}</span>
                        <span className={spec.value == null ? "text-warn" : "text-ink"}>
                          {spec.value == null
                            ? "not published"
                            : `${spec.value} ${spec.unit}`}{" "}
                          <span className="text-ink-faint">({spec.provenance.confidence})</span>
                        </span>
                      </li>
                    )),
                  )}
                  {Object.entries(inspectedPart.facts).map(([key, fact]) => (
                    <li key={key} className="flex items-baseline justify-between gap-2">
                      <span className="text-ink-faint">{key}</span>
                      <span className={fact.value == null ? "text-warn" : "text-ink"}>
                        {fact.value === null ? "unknown" : String(fact.value)}{" "}
                        <span className="text-ink-faint">
                          ({fact.provenance.verification})
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>

                {inspectedPart.notes.length > 0 ? (
                  <div className="rounded-[2px] border border-line bg-surface-recessed p-2.5">
                    <div className="flex items-center gap-1.5 font-mono text-[10px] text-ink-dim">
                      <ShieldAlert className="size-3 text-accent" aria-hidden="true" />
                      <span>Audit Notes</span>
                    </div>
                    <ul className="mt-1 space-y-1 text-[11px] leading-relaxed text-ink-faint">
                      {inspectedPart.notes.map((note, idx) => (
                        <li key={idx}>• {note}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="mt-2 font-mono text-[11px] text-ink-faint">
                Select or preview a hardware candidate to inspect its catalog provenance.
              </p>
            )}
          </section>
        </div>
      </aside>
    </>
  );
}

export function RuleReceiptCard({
  rule,
  selected = false,
  onSelect,
}: {
  rule: RuleEvaluation;
  /** True while the orthographic proof is highlighting this rule. */
  selected?: boolean;
  onSelect?: (ruleId: string) => void;
}) {
  const tone = verdictTone(rule.outcome);
  const evidence = rule.evidence;

  return (
    <div
      data-why-rule={rule.rule_id}
      className={cx(
        "rounded-[2px] border border-line bg-surface-recessed p-3",
        rule.outcome === "INCOMPATIBLE" && "border-fail-border/70 bg-fail-surface/40",
        rule.outcome === "INSUFFICIENT_DATA" && "border-unknown-border/70 bg-unknown-surface/40",
        selected && "border-accent-border bg-accent-surface/40",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium text-ink">{ruleTitle(rule.rule_id)}</span>
        <div className="flex items-center gap-1.5">
          {onSelect ? (
            <button
              type="button"
              onClick={() => onSelect(rule.rule_id)}
              aria-pressed={selected}
              aria-label={`Select ${ruleTitle(rule.rule_id)} finding`}
              title="Select this finding in WHY and the active proof viewport"
              className={cx(
                "inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[2px] border transition-colors sm:min-h-[26px] sm:min-w-[26px]",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                selected
                  ? "border-accent-border bg-accent-surface text-accent"
                  : "border-line bg-surface-panel text-ink-faint hover:border-accent-border hover:text-ink",
              )}
            >
              <Crosshair className="size-3" aria-hidden="true" />
            </button>
          ) : null}
          <Chip tone={tone} showIcon>
            {rule.outcome.replace(/_/g, " ")}
          </Chip>
        </div>
      </div>

      {evidence ? (
        <p className="num-tech mt-1.5 font-mono text-[11px] text-ink-dim">
          {formatQuantity(evidence.unit, evidence.actual)} / {formatQuantity(evidence.unit, evidence.limit)}{" "}
          <span className={evidenceDeltaClass(rule.outcome, "text-ink")}>
            ({formatDelta(evidence.unit, evidence.delta)})
          </span>
        </p>
      ) : null}

      {rule.findings.map((finding, idx) => (
        <p key={idx} className="mt-1.5 flex items-start gap-2 text-[11px] leading-relaxed text-ink-dim">
          <span className="pt-[5px]">
            <ToneDot tone={finding.severity === "blocker" ? "fail" : finding.severity === "warning" ? "warn" : "neutral"} />
          </span>
          <span>{finding.message}</span>
        </p>
      ))}
    </div>
  );
}
