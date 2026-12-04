import { useCallback, useEffect, useState } from "react";
import { PanelRightOpen, RotateCcw } from "lucide-react";

import type { EngineFailure } from "@/core/engine";
import type { Category } from "@/core/generated/Category";
import type { EngineState } from "@/core/useEngine";
import { useWorkshopBuilder } from "@/core/useWorkshopBuilder";
import { cx } from "@/lib/cx";
import { isEditableUndoTarget } from "@/lib/undoTarget";

import { BenchCanvasPlaceholder } from "./BenchCanvasPlaceholder";
import { ComponentTray } from "./ComponentTray";
import { FirstRunBrief } from "./FirstRunBrief";
import { FixPreviewBanner } from "./FixPreview";
import { MutationLedger } from "./MutationLedger";
import { WhyEvidenceDrawer } from "./WhyEvidenceDrawer";
import {
  SHOT_PRESETS,
  SLOT_METADATA,
  type AnchorId,
  type CameraShotId,
  type WhySectionId,
} from "./benchSpecimens";
import type { OrthographicViewId } from "./orthographicProof";

interface WorkshopShellProps {
  engineState: EngineState;
  onRetryEngine: () => void;
}

/**
 * Persistent Construction Workshop (M4.2 Editable BuildState & Candidate Evaluation).
 *
 * Unites Surfaces A (Persistent Bench), B (Fit Overlay HUD), C (Docked Component
 * Tray backed by WASM `evaluateCandidates`), and D (Anchored WHY Evidence Drawer)
 * using the canonical Rust `BuildState` model.
 */
export function WorkshopShell({ engineState, onRetryEngine }: WorkshopShellProps) {
  const readyEngine = engineState.status === "ready" ? engineState.engine : null;
  const builder = useWorkshopBuilder(readyEngine);

  const [activeShot, setActiveShot] = useState<CameraShotId>("overview");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [whySection, setWhySection] = useState<WhySectionId>("spatial");
  const [activeAnchor, setActiveAnchor] = useState<AnchorId | null>("case.gpu_bay.horizontal");
  // M4.4e: one shared proof selection, owned here so the projection and WHY
  // always name the same rule of the same canonical build.
  const [proofView, setProofView] = useState<OrthographicViewId>("front");
  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(null);

  const activeCase = builder.build.case
    ? (builder.partsById.get(builder.build.case) ?? null)
    : null;
  const caseDisplayName = activeCase
    ? `${activeCase.brand} ${activeCase.model}`
    : "No Case Selected";

  const handleSelectShot = useCallback(
    (shotId: CameraShotId) => {
      setActiveShot(shotId);
      const preset = SHOT_PRESETS.find((s) => s.id === shotId);
      if (preset) {
        setActiveAnchor(preset.anchorFocus);
        builder.setActiveCategory(preset.categoryFocus);
      }
    },
    [builder],
  );

  const handleSelectCategory = useCallback(
    (category: Category) => {
      builder.setActiveCategory(category);
      const slot = SLOT_METADATA.find((s) => s.category === category);
      if (slot) {
        setActiveAnchor(slot.anchorId);
      }
      if (category === "gpu") setActiveShot("gpu_bay");
      else if (category === "cooler" || category === "memory" || category === "cpu") {
        setActiveShot("cooler_bay");
      } else if (category === "psu") setActiveShot("psu_bay");
      else setActiveShot("overview");
    },
    [builder],
  );

  const handleInspectAnchor = useCallback((anchorId: AnchorId, section: WhySectionId) => {
    setActiveAnchor(anchorId);
    setWhySection(section);
    setDrawerOpen(true);
  }, []);

  const handlePreviewCandidate = useCallback(
    (partId: string) => {
      builder.previewCandidate(partId);
      const slot = SLOT_METADATA.find((s) => s.category === builder.activeCategory);
      setWhySection(slot?.targetWhySection ?? "spatial");
      setDrawerOpen(true);
    },
    [builder],
  );

  const handleJumpToSection = useCallback((section: WhySectionId) => {
    setWhySection(section);
    setDrawerOpen(true);
  }, []);

  /**
   * Selecting a rule anywhere (projection annotation or WHY row) sets the same
   * state; the engine evaluation itself is never touched.
   */
  const handleSelectRule = useCallback((ruleId: string) => {
    setSelectedRuleId(ruleId);
    const slot = SLOT_METADATA.find((entry) => entry.ruleIds.includes(ruleId));
    setWhySection(slot?.targetWhySection ?? "spatial");
    setDrawerOpen(true);
  }, []);

  const handleResetBench = useCallback(() => {
    builder.resetBuild();
    setActiveShot("overview");
    setActiveAnchor("case.gpu_bay.horizontal");
    setWhySection("spatial");
    setProofView("front");
    setSelectedRuleId(null);
  }, [builder]);

  // A canonical change that removes the selected rule drops the selection rather
  // than leaving an annotation that no longer points at anything.
  useEffect(() => {
    if (!selectedRuleId) return;
    const rules = builder.buildEvaluation?.rules ?? [];
    if (!rules.some((rule) => rule.rule_id === selectedRuleId)) {
      setSelectedRuleId(null);
    }
  }, [builder.buildEvaluation, selectedRuleId]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  // ⌘/Ctrl+Z reverses the newest accepted mutation, except inside text fields
  // where the browser's own undo must keep working.
  const { undo, canUndo } = builder;
  useEffect(() => {
    if (!canUndo) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey) return;
      if (event.key.toLowerCase() !== "z") return;
      // Text fields keep their own editing undo; never intercept it.
      if (isEditableUndoTarget(event.target)) return;
      event.preventDefault();
      undo();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [canUndo, undo]);

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      {/* Studio Sub-bar: Canonical Build Context + Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-panel px-3 py-2 sm:px-4">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-ink">
            Bench: {caseDisplayName}
          </h1>
          <span className="label-drafting text-ink-faint">
            Canonical BuildState · Rust WASM v{readyEngine ? readyEngine.engineProtocolVersion : "—"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setDrawerOpen((prev) => !prev)}
            aria-expanded={drawerOpen}
            className={cx(
              "inline-flex min-h-[44px] items-center gap-1.5 rounded-[2px] border px-2.5 font-mono text-[10px] uppercase tracking-[0.12em] transition-colors xl:hidden",
              drawerOpen
                ? "border-accent-border bg-accent-surface text-accent"
                : "border-line bg-surface-elevated text-ink hover:border-line-strong",
            )}
          >
            <PanelRightOpen className="size-3.5" aria-hidden="true" />
            <span>WHY Drawer</span>
          </button>
        </div>
      </div>

      {/* Engine Boot Error or Mutation Rejection Banner (preserves prior valid build) */}
      {engineState.status === "error" ? (
        <FailureBanner failure={engineState.failure} onAction={onRetryEngine} actionLabel="Retry WASM" />
      ) : null}
      {builder.mutationError ? (
        <FailureBanner
          failure={builder.mutationError}
          onAction={builder.clearMutationError}
          actionLabel="Dismiss"
        />
      ) : null}

      <MutationLedger
        lastMutation={builder.lastMutation}
        canUndo={builder.canUndo}
        undoLabel={builder.undoLabel}
        undoDepth={builder.undoDepth}
        historyLimit={builder.historyLimit}
        engineReady={Boolean(readyEngine)}
        onUndo={builder.undo}
      />

      {/* M4.4e: beginner-readable answer first; the technical proof stays below. */}
      <FirstRunBrief
        evaluation={builder.buildEvaluation}
        engineReady={Boolean(readyEngine)}
        onInspect={(ruleId) => {
          if (ruleId) {
            handleSelectRule(ruleId);
          } else {
            setWhySection("verdict");
            setDrawerOpen(true);
          }
        }}
      />

      {/* M4.4d: one persistent bench-level fix preview, shared with the WHY drawer. */}
      <FixPreviewBanner
        pendingFix={builder.pendingFix}
        isStale={builder.pendingFixIsStale}
        failure={builder.fixPreviewFailure}
        engineReady={Boolean(readyEngine)}
        onConfirm={builder.confirmFix}
        onCancel={builder.cancelFix}
        onInspect={() => {
          setWhySection("fixes");
          setDrawerOpen(true);
        }}
      />

      {/* Tri-Surface Persistent Bench Layout */}
      <div className="flex min-h-0 flex-1 flex-col xl:flex-row">
        <div className="flex min-w-0 flex-1 flex-col gap-3 p-2.5 sm:p-3.5">
          <BenchCanvasPlaceholder
            build={builder.build}
            evaluation={builder.buildEvaluation}
            partsById={builder.partsById}
            activeShot={activeShot}
            onSelectShot={handleSelectShot}
            onPanelModeChange={(mode) => {
              builder.setPanelMode(mode);
            }}
            onGpuOrientationChange={(orientation) => {
              builder.setGpuOrientation(orientation);
            }}
            onUsesRiserChange={(usesRiser) => {
              builder.setUsesRiser(usesRiser);
            }}
            onBiosPcieLinkSpeedChange={(speed) => {
              builder.setBiosPcieLinkSpeed(speed);
            }}
            onResetBench={handleResetBench}
            onInspectAnchor={handleInspectAnchor}
            proofView={proofView}
            onSelectProofView={setProofView}
            selectedRuleId={selectedRuleId}
            onSelectRule={handleSelectRule}
          />

          <ComponentTray
            build={builder.build}
            evaluation={builder.buildEvaluation}
            partsById={builder.partsById}
            activeCategory={builder.activeCategory}
            onSelectCategory={handleSelectCategory}
            candidates={builder.filteredCandidates}
            searchQuery={builder.searchQuery}
            onSearchQueryChange={builder.setSearchQuery}
            focusedCandidateId={builder.focusedCandidateId}
            onFocusCandidate={builder.setFocusedCandidateId}
            previewCandidateId={builder.previewCandidateId}
            onPreviewCandidate={handlePreviewCandidate}
            onInstallPart={builder.installPart}
            onRemovePart={builder.removePart}
            mutationsEnabled={Boolean(readyEngine)}
            onJumpToSection={handleJumpToSection}
          />
        </div>

        <WhyEvidenceDrawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          activeSection={whySection}
          onSelectSection={setWhySection}
          activeAnchor={activeAnchor}
          build={builder.build}
          evaluation={builder.inspectedEvaluation}
          isPreviewingUninstalled={builder.isPreviewingUninstalled}
          previewPart={builder.previewPart}
          partsById={builder.partsById}
          activeCategory={builder.activeCategory}
          onClearPreview={builder.clearPreview}
          onInstallPart={(slot, partId) => {
            builder.installPart(slot, partId);
          }}
          mutationsEnabled={Boolean(readyEngine)}
          pendingFix={builder.pendingFix}
          pendingFixIsStale={builder.pendingFixIsStale}
          fixPreviewFailure={builder.fixPreviewFailure}
          onPreviewFix={builder.previewFix}
          onConfirmFix={builder.confirmFix}
          onCancelFix={builder.cancelFix}
          selectedRuleId={selectedRuleId}
          onSelectRule={handleSelectRule}
        />
      </div>
    </div>
  );
}

function FailureBanner({
  failure,
  onAction,
  actionLabel,
}: {
  failure: EngineFailure;
  onAction: () => void;
  actionLabel: string;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-2 border-b border-fail-border bg-fail-surface px-4 py-2 font-mono text-[11px] text-fail"
    >
      <div className="min-w-0">
        <span className="font-semibold">{failure.message}</span>
        {failure.detail ? <span className="ml-2 text-ink-dim">{failure.detail}</span> : null}
      </div>
      <button
        type="button"
        onClick={onAction}
        className="inline-flex min-h-[32px] items-center gap-1 rounded-[2px] border border-fail-border bg-surface-panel px-2.5 text-[10px] uppercase text-ink hover:text-fail"
      >
        <RotateCcw className="size-3" aria-hidden="true" />
        <span>{actionLabel}</span>
      </button>
    </div>
  );
}
