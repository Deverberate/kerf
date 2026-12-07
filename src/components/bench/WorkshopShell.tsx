import { useCallback, useEffect, useState } from "react";
import { Layers, PanelRightOpen, Play, RotateCcw, Sparkles } from "lucide-react";

import type { EngineFailure } from "@/core/engine";
import type { Category } from "@/core/generated/Category";
import type { EngineState } from "@/core/useEngine";
import { useWorkshopBuilder } from "@/core/useWorkshopBuilder";
import { cx } from "@/lib/cx";
import type { StudioTheme } from "@/lib/useStudioTheme";
import { isEditableUndoTarget } from "@/lib/undoTarget";

import { BenchCanvasPlaceholder } from "./BenchCanvasPlaceholder";
import { ComponentTray } from "./ComponentTray";
import { EditorialSelectStage } from "./EditorialSelectStage";
import { FirstRunBrief } from "./FirstRunBrief";
import { FixPreviewBanner } from "./FixPreview";
import { MutationLedger } from "./MutationLedger";
import { SPATIAL_RULE_IDS, WhyEvidenceDrawer } from "./WhyEvidenceDrawer";
import {
  SHOT_PRESETS,
  SLOT_METADATA,
  type AnchorId,
  type CameraShotId,
  type WhySectionId,
} from "./benchSpecimens";
import type { OrthographicViewId } from "./orthographicProof";
import { detectWebGLSupport } from "./studio/webglSupport";

interface WorkshopShellProps {
  engineState: EngineState;
  onRetryEngine: () => void;
  studioTheme?: StudioTheme;
}

/**
 * Persistent Construction Workshop (M4.2 Editable BuildState & Candidate Evaluation).
 *
 * Unites Surfaces A (Persistent Bench), B (Fit Overlay HUD), C (Docked Component
 * Tray backed by WASM `evaluateCandidates`), and D (Anchored WHY Evidence Drawer)
 * using the canonical Rust `BuildState` model.
 */
export function WorkshopShell({
  engineState,
  onRetryEngine,
  studioTheme = "light",
}: WorkshopShellProps) {
  const readyEngine = engineState.status === "ready" ? engineState.engine : null;
  const builder = useWorkshopBuilder(readyEngine);

  const [stageView, setStageView] = useState<"bench" | "select">("select");
  const [assemblyStep, setAssemblyStep] = useState<number | null>(null);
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
   * Selecting a rule anywhere (3D studio proof, 2D projection, or WHY row) sets
   * the canonical selection and activates the matching WHY drawer section.
   */
  const handleSelectRule = useCallback((ruleId: string) => {
    setSelectedRuleId(ruleId);
    setWhySection(SPATIAL_RULE_IDS.has(ruleId) ? "spatial" : "logical");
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

  const ASSEMBLY_STEPS: readonly { shot: CameraShotId; title: string; detail: string }[] = [
    { shot: "overview", title: "01 · Chassis Envelope", detail: "Inspecting case geometry and panel mode" },
    { shot: "cooler_bay", title: "02 · Cooler & RAM", detail: "Verifying CPU cooler ceiling and DIMM clearance" },
    { shot: "psu_bay", title: "03 · Power Supply Bay", detail: "Checking PSU depth, form factor, and wattage floor" },
    { shot: "gpu_bay", title: "04 · Graphics Card Bay", detail: "Validating length, height, and thickness envelope" },
  ];

  // Interactive one-by-one assembly camera tour.
  useEffect(() => {
    if (assemblyStep === null) return undefined;
    const step = ASSEMBLY_STEPS[assemblyStep];
    if (!step) {
      setAssemblyStep(null);
      return undefined;
    }
    handleSelectShot(step.shot);
  }, [assemblyStep, handleSelectShot]);

  const handleEnterAssembly = useCallback(
    (mode: "preplaced" | "step_by_step") => {
      setStageView("bench");
      if (mode === "step_by_step") {
        setAssemblyStep(0);
      } else {
        setAssemblyStep(null);
        handleSelectShot("gpu_bay");
      }
    },
    [handleSelectShot],
  );

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      {/* Editorial Title Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-panel px-4 py-3.5 sm:px-6">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
            {caseDisplayName}
          </h1>
          <span className="font-mono text-[10px] tracking-[0.08em] text-ink-faint">
            Canonical BuildState · Rust WASM v{readyEngine ? readyEngine.engineProtocolVersion : "—"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Workshop experience view"
            className="inline-flex items-center rounded-full border border-line bg-surface-recessed p-0.5"
          >
            <button
              type="button"
              onClick={() => {
                setAssemblyStep(null);
                setStageView("select");
              }}
              aria-pressed={stageView === "select"}
              className={cx(
                "inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3 text-[11px] font-medium transition-colors xl:min-h-[30px]",
                stageView === "select"
                  ? "bg-surface-panel text-ink"
                  : "text-ink-faint hover:text-ink-dim",
              )}
            >
              <Sparkles className="size-3 text-accent" aria-hidden="true" />
              <span>Character Select</span>
            </button>
            <button
              type="button"
              onClick={() => setStageView("bench")}
              aria-pressed={stageView === "bench"}
              className={cx(
                "inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3 text-[11px] font-medium transition-colors xl:min-h-[30px]",
                stageView === "bench"
                  ? "bg-surface-panel text-ink"
                  : "text-ink-faint hover:text-ink-dim",
              )}
            >
              <Layers className="size-3 text-accent" aria-hidden="true" />
              <span>Proof Bench</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => handleEnterAssembly("step_by_step")}
            className={cx(
              "inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3 text-[11px] font-medium transition-colors xl:min-h-[30px]",
              assemblyStep !== null
                ? "border-accent-border bg-accent-surface text-accent"
                : "border-line bg-surface-recessed text-ink hover:border-line-strong",
            )}
          >
            <Play className="size-3" aria-hidden="true" />
            <span>{assemblyStep !== null ? "Placing…" : "Place One by One"}</span>
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen((prev) => !prev)}
            aria-expanded={drawerOpen}
            className={cx(
              "inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 text-[11px] font-medium transition-colors xl:hidden",
              drawerOpen
                ? "border-accent-border bg-accent-surface text-accent"
                : "border-line bg-surface-recessed text-ink hover:border-line-strong",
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

      {builder.canUndo || builder.lastMutation ? (
        <MutationLedger
          lastMutation={builder.lastMutation}
          canUndo={builder.canUndo}
          undoLabel={builder.undoLabel}
          undoDepth={builder.undoDepth}
          historyLimit={builder.historyLimit}
          engineReady={Boolean(readyEngine)}
          onUndo={builder.undo}
        />
      ) : null}

      {stageView === "bench" ? (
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
      ) : null}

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

      {/* Interactive Step-by-Step Assembly HUD (active during Place One by One) */}
      {stageView === "bench" && assemblyStep !== null ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-accent-border/40 bg-accent-surface/50 px-4 py-2.5 sm:px-6">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <span className="font-mono text-[11px] font-semibold text-accent">
              {ASSEMBLY_STEPS[assemblyStep]?.title}
            </span>
            <span className="text-xs text-ink-dim">
              {ASSEMBLY_STEPS[assemblyStep]?.detail}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={assemblyStep <= 0}
              onClick={() => setAssemblyStep((prev) => (prev != null && prev > 0 ? prev - 1 : 0))}
              className="rounded-full border border-line bg-surface-panel px-3 py-1 text-[11px] font-medium text-ink disabled:opacity-35"
            >
              Prev
            </button>
            <button
              type="button"
              onClick={() =>
                setAssemblyStep((prev) =>
                  prev == null || prev >= ASSEMBLY_STEPS.length - 1 ? null : prev + 1,
                )
              }
              className="rounded-full bg-ink px-3.5 py-1 text-[11px] font-medium text-surface-panel"
            >
              {assemblyStep >= ASSEMBLY_STEPS.length - 1 ? "Done" : "Next Part →"}
            </button>
          </div>
        </div>
      ) : null}

      {/* Tri-Surface 75/25 Editorial Bench Layout */}
      <div className="flex min-h-0 flex-1 flex-col xl:flex-row">
        <div className="flex min-w-0 flex-1 flex-col gap-5 p-3 sm:p-5 lg:p-6">
          {stageView === "select" ? (
            <EditorialSelectStage
              build={builder.build}
              evaluation={builder.buildEvaluation}
              activeCategory={builder.activeCategory}
              onSelectCategory={handleSelectCategory}
              candidates={builder.candidatesForSlot}
              focusedCandidateId={builder.focusedCandidateId}
              onFocusCandidate={builder.setFocusedCandidateId}
              onInstallPart={builder.installPart}
              onEnterAssembly={handleEnterAssembly}
              mutationsEnabled={Boolean(readyEngine)}
            />
          ) : (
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
              studioTheme={studioTheme}
              initialViewportMode={detectWebGLSupport().supported ? "3d" : "2d"}
            />
          )}

          {stageView === "bench" ? (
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
          ) : null}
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
          compactBuildMode={stageView === "select"}
          onSelectBuildSlot={handleSelectCategory}
          onAssembleBuild={() => handleEnterAssembly("preplaced")}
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
