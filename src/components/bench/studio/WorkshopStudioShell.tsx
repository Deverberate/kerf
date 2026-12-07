import {
  Suspense,
  lazy,
  useCallback,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import { AlertTriangle, Expand, Layers, RotateCcw, Sparkles } from "lucide-react";

import type { BuildState } from "@/core/generated/BuildState";
import type { Component } from "@/core/generated/Component";
import type { PanelMode } from "@/core/generated/PanelMode";
import { Chip, VERDICT_PRESENTATION, ruleTitle } from "@/components/ui";
import { cx } from "@/lib/cx";
import { formatDelta, formatQuantity, hostOf } from "@/lib/format";
import type { StudioTheme } from "@/lib/useStudioTheme";

import type { CameraShotId } from "../benchSpecimens";
import type { CaseProofModel, NonSpatialReason, SpatialRuleProof } from "./caseProof";
import { FORMA_RGB_PRESETS, hasFormaCaseModel, type FormaRgbPresetId } from "./formaMountAnchors";
import { NR200P_EXTERIOR_DISCLOSURE } from "./nr200pGeometry";
import { StudioErrorBoundary } from "./StudioErrorBoundary";
import type {
  StudioFoundationCanvasProps,
  StudioPresentationMode,
} from "./StudioFoundationCanvas";
import {
  detectWebGLSupport,
  invalidateWebGLSupportCache,
  type WebGLCapability,
} from "./webglSupport";

const LazyStudioFoundationCanvas = lazy(() => import("./StudioFoundationCanvas"));

interface WorkshopStudioShellProps {
  /** Authoritative engine-backed proof model (optional during bare stage mode). */
  proof?: CaseProofModel | null;
  /** Canonical BuildState driving modular 3D part placement. */
  build?: BuildState | null;
  /** Catalog map used strictly for displaying part names in the studio HUD. */
  partsById?: Map<string, Component>;
  panelMode?: PanelMode;
  activeShot?: CameraShotId;
  shotRevision?: number;
  selectedRuleId?: string | null;
  onSelectRule?: (ruleId: string) => void;
  studioTheme?: StudioTheme;
  /** Renders the live interactive 2D orthographic proof as functional fallback. */
  renderFallbackProof: () => ReactNode;
  /** Returns the bench mode explicitly to 2D Orthographic Proof. */
  onSwitchTo2D: () => void;
  /** Optional test hook overriding pre-flight WebGL detection. */
  webglCheck?: () => WebGLCapability;
  /** Optional test hook overriding the lazy canvas component. */
  StudioCanvasComponent?: ComponentType<StudioFoundationCanvasProps>;
}

const PRESENTATION_MODES: readonly { id: StudioPresentationMode; label: string }[] = [
  { id: "cutaway", label: "Cutaway" },
  { id: "assembled", label: "Assembled" },
  { id: "proof_only", label: "Proof Only" },
];

const NON_SPATIAL_REASON_TEXT: Record<NonSpatialReason, string> = {
  unsupported_datum: "rule has no calibrated 3D bay datum",
  missing_evidence: "engine reported no quantitative dimension",
  insufficient_data: "insufficient or unknown dimensional data",
  disputed_evidence: "disputed catalog evidence",
  non_mm_unit: "measured in non-millimetre units",
  no_demonstration: "no spatial demonstration available",
  stale_component_mismatch: "component mismatch suppressed geometry",
};

function hasRendered3DGeometry(
  finding: SpatialRuleProof,
  proof: CaseProofModel,
): boolean {
  if (
    finding.ruleId === "gpu_length" ||
    finding.ruleId === "gpu_height" ||
    finding.ruleId === "gpu_thickness"
  ) {
    return proof.gpuAssembly !== null;
  }
  if (finding.ruleId === "cooler_height") {
    return finding.axis === "y";
  }
  if (finding.ruleId === "psu_length") {
    return finding.axis === "z";
  }
  return false;
}

/**
 * M5.1 Rendering Foundation container.
 *
 * Gates 3D loading behind pre-flight WebGL capability checks, isolates Three.js
 * + `@react-three/fiber` behind `React.lazy` + `Suspense`, catches runtime init
 * failures and `webglcontextlost` events, and guarantees a functional 2D
 * orthographic fallback at every failure state.
 */
export function WorkshopStudioShell({
  proof = null,
  build = null,
  partsById,
  panelMode = "tempered_glass",
  activeShot = "overview",
  shotRevision = 0,
  selectedRuleId = null,
  onSelectRule,
  studioTheme = "light",
  renderFallbackProof,
  onSwitchTo2D,
  webglCheck = detectWebGLSupport,
  StudioCanvasComponent = LazyStudioFoundationCanvas,
}: WorkshopStudioShellProps) {
  const [attemptKey, setAttemptKey] = useState(0);
  const [contextLost, setContextLost] = useState(false);
  const [canvasReady, setCanvasReady] = useState(false);
  const [presentationMode, setPresentationMode] = useState<StudioPresentationMode>("cutaway");
  const [explodeFactor, setExplodeFactor] = useState(0);
  const [rgbPresetId, setRgbPresetId] = useState<FormaRgbPresetId>("amber");
  const contextLostRef = useRef(false);

  const activeCaseId = build?.case ?? proof?.partIds.caseId ?? null;
  const hasNr200pExterior = proof?.partIds.caseId === "case-cm-nr200p";
  const hasInteractiveExterior = hasNr200pExterior || Boolean(build && hasFormaCaseModel(activeCaseId));
  const showExteriorShell = hasNr200pExterior && presentationMode !== "proof_only";

  const capability = useMemo(() => {
    void attemptKey;
    return webglCheck();
  }, [webglCheck, attemptKey]);

  const handleRetry = useCallback(() => {
    invalidateWebGLSupportCache();
    contextLostRef.current = false;
    setContextLost(false);
    setCanvasReady(false);
    setAttemptKey((prev) => prev + 1);
  }, []);

  const handleBoundaryError = useCallback(() => {
    invalidateWebGLSupportCache();
    contextLostRef.current = false;
    setContextLost(false);
    setCanvasReady(false);
  }, []);

  const handleContextLost = useCallback(() => {
    if (contextLostRef.current) {
      return;
    }
    contextLostRef.current = true;
    invalidateWebGLSupportCache();
    setContextLost(true);
    setCanvasReady(false);
  }, []);

  const handleContextRestored = useCallback(() => {
    if (!contextLostRef.current) {
      return;
    }
    contextLostRef.current = false;
    setContextLost(false);
    setCanvasReady(false);
    // Cleanly remount the 3D scene so PMREM/CanvasTexture/renderer targets rebuild on the restored context.
    setAttemptKey((prev) => prev + 1);
  }, []);

  const handleCanvasReady = useCallback(() => {
    setCanvasReady(true);
  }, []);

  const evaluatedCase =
    proof?.partIds.caseId && partsById ? (partsById.get(proof.partIds.caseId) ?? null) : null;
  const evaluatedGpu =
    proof?.partIds.gpuId && partsById ? (partsById.get(proof.partIds.gpuId) ?? null) : null;
  const verdictMeta = proof?.verdict ? VERDICT_PRESENTATION[proof.verdict] : null;
  const selectedSpatial =
    proof && selectedRuleId
      ? (proof.spatialFindings.find((f) => f.ruleId === selectedRuleId) ?? null)
      : null;
  const selectedTextual =
    proof && selectedRuleId
      ? (proof.textualFindings.find((f) => f.ruleId === selectedRuleId) ?? null)
      : null;
  const selectedHas3D = Boolean(
    proof && selectedSpatial && hasRendered3DGeometry(selectedSpatial, proof),
  );
  const selectedOutcome = selectedSpatial?.outcome ?? selectedTextual?.outcome ?? null;
  const primarySpatial = proof?.spatialFindings[0] ?? null;
  const provenanceHosts = Array.from(
    new Set(
      [
        primarySpatial?.caseProvenance?.source_url
          ? hostOf(primarySpatial.caseProvenance.source_url)
          : null,
        primarySpatial?.partProvenance?.source_url
          ? hostOf(primarySpatial.partProvenance.source_url)
          : null,
      ].filter((h): h is string => Boolean(h)),
    ),
  );

  // Pre-flight gate: avoid importing/initializing Three.js when WebGL is absent.
  if (!capability.supported) {
    return (
      <section
        aria-label="3D Studio fallback"
        className="flex flex-col gap-3"
      >
        <FallbackNoticeBanner
          title="WebGL unavailable — 2D Orthographic Proof active"
          detail={
            capability.reason ??
            "This browser or device could not allocate a WebGL context. RigFit's 2D physical proof remains authoritative."
          }
          onRetry={handleRetry}
          onSwitchTo2D={onSwitchTo2D}
        />
        {renderFallbackProof()}
      </section>
    );
  }

  return (
    <section
      aria-label="3D Studio foundation"
      className="flex flex-col gap-3"
    >
      {contextLost ? (
        <FallbackNoticeBanner
          title="WebGL context lost — 2D Orthographic Proof active"
          detail="The GPU/browser reclaimed the WebGL context. Your build state is preserved and all orthographic clearance checks remain active below."
          onRetry={handleRetry}
          onSwitchTo2D={onSwitchTo2D}
        />
      ) : null}

      <StudioErrorBoundary
        key={attemptKey}
        onError={handleBoundaryError}
        onRetry={handleRetry}
        onFallbackTo2D={onSwitchTo2D}
        fallbackContent={renderFallbackProof()}
      >
        {contextLost ? renderFallbackProof() : null}

        {/* Keep the lost canvas subtree mounted (hidden) so webglcontextrestored can fire when the browser recovers the context; explicit Retry 3D increments attemptKey to remount cleanly. */}
        <div
          hidden={contextLost}
          aria-hidden={contextLost}
          className={cx(
            "relative overflow-hidden rounded-[2px] border border-line bg-carbon-950",
            contextLost && "hidden",
          )}
        >
            <div
              role="region"
              aria-label="Interactive 3D case clearance viewport"
              className="relative h-[440px] w-full sm:h-[520px] lg:h-[580px]"
            >
              {/* Floating Minimal Top-Left Part Label */}
              <div className="pointer-events-none absolute left-4 top-4 z-10 flex flex-wrap items-center gap-2">
                {evaluatedCase || evaluatedGpu ? (
                  <span className="rounded-full border border-line/80 bg-surface-panel/90 px-3 py-1 text-[11px] font-medium text-ink">
                    {evaluatedCase ? evaluatedCase.model : "No case"} ·{" "}
                    {evaluatedGpu ? evaluatedGpu.model : "No GPU"}
                  </span>
                ) : null}
                {verdictMeta ? (
                  <Chip tone={verdictMeta.tone} showIcon>
                    {verdictMeta.label}
                  </Chip>
                ) : null}
              </div>

              {/* Floating Minimal Top-Right Presentation Mode Pill */}
              {hasInteractiveExterior ? (
                <div
                  role="group"
                  aria-label="3D exterior presentation mode"
                  className="absolute right-4 top-4 z-10 inline-flex items-center rounded-full border border-line/80 bg-surface-panel/90 p-0.5"
                >
                  {PRESENTATION_MODES.map((mode) => {
                    const active = presentationMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setPresentationMode(mode.id)}
                        aria-pressed={active}
                        className={cx(
                          "min-h-[44px] rounded-full px-3 text-[11px] font-medium transition-colors xl:min-h-[26px]",
                          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                          active
                            ? "bg-ink text-surface-panel"
                            : "text-ink-faint hover:text-ink",
                        )}
                      >
                        {mode.label}
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {/* Floating Bottom-Left Interactive Explode & RGB Lighting Controls */}
              {build && hasFormaCaseModel(activeCaseId) && presentationMode !== "proof_only" ? (
                <div className="absolute bottom-3 left-4 z-10 flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center gap-2 rounded-full border border-line/80 bg-surface-panel/90 px-3 py-1">
                    <button
                      type="button"
                      onClick={() => setExplodeFactor((prev) => (prev > 0.1 ? 0 : 1))}
                      aria-pressed={explodeFactor > 0.1}
                      className={cx(
                        "inline-flex items-center gap-1.5 text-[11px] font-medium transition-colors",
                        explodeFactor > 0.1 ? "text-accent" : "text-ink-dim hover:text-ink",
                      )}
                    >
                      <Expand className="size-3" aria-hidden="true" />
                      <span>{explodeFactor > 0.1 ? "Exploded" : "Explode"}</span>
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={explodeFactor}
                      onChange={(e) => setExplodeFactor(Number(e.target.value))}
                      aria-label="Explode view separation"
                      className="h-1 w-16 cursor-pointer accent-accent sm:w-20"
                    />
                  </div>

                  <div
                    role="group"
                    aria-label="Interior RGB lighting preset"
                    className="inline-flex items-center gap-1.5 rounded-full border border-line/80 bg-surface-panel/90 px-2.5 py-1"
                  >
                    <Sparkles className="size-3 text-ink-faint" aria-hidden="true" />
                    {FORMA_RGB_PRESETS.map((preset) => {
                      const active = rgbPresetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setRgbPresetId(preset.id)}
                          aria-pressed={active}
                          aria-label={`Set interior lighting to ${preset.label}`}
                          title={preset.label}
                          className={cx(
                            "size-4 rounded-full border transition-transform",
                            active ? "scale-110 border-ink ring-1 ring-ink/50" : "border-line/80 opacity-75 hover:opacity-100",
                          )}
                          style={{ backgroundColor: preset.swatch }}
                        />
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {/* Quiet Bottom-Right Orbit Hint */}
              <span className="pointer-events-none absolute bottom-3 right-4 z-10 hidden text-[10px] tracking-wide text-ink-faint sm:inline">
                {canvasReady ? "Drag to orbit · Scroll to zoom" : "Initializing 3D Studio…"}
              </span>
              <Suspense fallback={<StudioLoadingState />}>
                <StudioCanvasComponent
                  proof={proof}
                  build={build}
                  panelMode={panelMode}
                  activeShot={activeShot}
                  shotRevision={shotRevision}
                  presentationMode={presentationMode}
                  selectedRuleId={selectedRuleId}
                  onSelectRule={onSelectRule}
                  studioTheme={studioTheme}
                  explodeFactor={explodeFactor}
                  rgbPresetId={rgbPresetId}
                  onContextLost={handleContextLost}
                  onContextRestored={handleContextRestored}
                  onReady={handleCanvasReady}
                />
              </Suspense>
            </div>

            {/* M5.4b + M5.6b Spatial vs Textual & Illustrative Exterior Disclosures */}
            <div
              aria-label="3D studio proof disclosures"
              className="flex flex-col gap-2 border-t border-line bg-surface-panel/90 px-3 py-2 font-mono text-[10px] text-ink-faint"
            >
              {proof ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-ink-dim">
                      Datum: Local GPU bay [0, 0, 0] · Manufacturer specs (not OEM CAD)
                      {provenanceHosts.length > 0 ? ` · Sources: ${provenanceHosts.join(", ")}` : ""}
                    </span>
                    <span>
                      Breach volumes show measured clearance excess, not confirmed chassis collision.
                    </span>
                  </div>

                  {showExteriorShell ? (
                    <p className="rounded-[2px] border border-line bg-surface-recessed px-2.5 py-1.5 text-ink-dim">
                      {NR200P_EXTERIOR_DISCLOSURE.summary}{" "}
                      {presentationMode === "assembled"
                        ? "Assembled view is visual presentation only — not a compatibility or physical-fit verdict."
                        : panelMode === "steel"
                          ? "Cutaway removes the opaque steel panel so internal proof geometry remains unobstructed."
                          : "Cutaway renders the smoked glass panel over internal proof geometry."}
                    </p>
                  ) : null}

                  {!proof.gpuAssembly ? (
                    <p className="rounded-[2px] border border-dashed border-line-strong bg-surface-recessed px-2.5 py-1.5 text-ink-dim">
                      3D GPU envelope omitted: incomplete, disputed, stale, or unavailable axis evidence (no dimensions invented).
                    </p>
                  ) : null}

                  {selectedRuleId ? (
                    <div
                      role="status"
                      aria-label="Selected finding status"
                      className={cx(
                        "flex flex-wrap items-center justify-between gap-2 rounded-[2px] border px-2.5 py-1.5",
                        selectedOutcome === "INCOMPATIBLE"
                          ? "border-fail-border/70 bg-fail-surface/40 text-ink"
                          : selectedOutcome === "INSUFFICIENT_DATA"
                            ? "border-unknown-border/70 bg-unknown-surface/40 text-ink"
                            : "border-accent-border bg-accent-surface/50 text-ink",
                      )}
                    >
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <span className="uppercase tracking-[0.1em] text-accent">Selected</span>
                        <span className="font-semibold text-ink">{ruleTitle(selectedRuleId)}</span>
                        {selectedOutcome ? (
                          <Chip tone={VERDICT_PRESENTATION[selectedOutcome].tone}>
                            {VERDICT_PRESENTATION[selectedOutcome].code}
                          </Chip>
                        ) : null}
                      </div>
                      <span className="text-ink-dim">
                        {selectedSpatial && selectedHas3D
                          ? `Highlighted in 3D proof (${selectedSpatial.axis.toUpperCase()} axis · ${selectedSpatial.datum}) and WHY drawer.`
                          : `Available in WHY drawer; no supported 3D proof geometry (${
                              selectedTextual
                                ? NON_SPATIAL_REASON_TEXT[selectedTextual.reasonNonSpatial]
                                : "GPU assembly omitted"
                            }).`}
                      </span>
                    </div>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="uppercase tracking-[0.1em] text-ink-dim">
                      Spatial ({proof.spatialFindings.length}):
                    </span>
                    {proof.spatialFindings.length === 0 ? (
                      <span>None plotted</span>
                    ) : (
                      proof.spatialFindings.map((finding) => {
                        const isSelected = selectedRuleId === finding.ruleId;
                        return (
                          <button
                            key={finding.ruleId}
                            type="button"
                            onClick={() => onSelectRule?.(finding.ruleId)}
                            aria-pressed={isSelected}
                            aria-label={`Select spatial finding ${ruleTitle(finding.ruleId)}`}
                            disabled={!onSelectRule}
                            className={cx(
                              "num-tech inline-flex min-h-[44px] items-center rounded-[2px] border px-2.5 py-1.5 text-left transition-colors xl:min-h-0 xl:px-1.5 xl:py-0.5",
                              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                              finding.exceeds
                                ? "border-fail-border bg-fail-surface text-fail"
                                : "border-line bg-surface-recessed text-ink-dim",
                              onSelectRule && "cursor-pointer hover:border-accent-border",
                              isSelected && "ring-1 ring-accent",
                            )}
                          >
                            {ruleTitle(finding.ruleId)} ({finding.axis.toUpperCase()}):{" "}
                            {formatQuantity("mm", finding.actualMm)}/
                            {formatQuantity("mm", finding.limitMm)}{" "}
                            ({formatDelta("mm", finding.deltaMm)})
                          </button>
                        );
                      })
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="uppercase tracking-[0.1em] text-ink-dim">
                      Textual-only ({proof.textualFindings.length}):
                    </span>
                    {proof.textualFindings.map((finding) => {
                      const isSelected = selectedRuleId === finding.ruleId;
                      return (
                        <button
                          key={finding.ruleId}
                          type="button"
                          onClick={() => onSelectRule?.(finding.ruleId)}
                          aria-pressed={isSelected}
                          aria-label={`Select textual finding ${ruleTitle(finding.ruleId)}`}
                          disabled={!onSelectRule}
                          className={cx(
                            "inline-flex min-h-[44px] items-center rounded-[2px] border px-2.5 py-1.5 text-left transition-colors xl:min-h-0 xl:px-1.5 xl:py-0.5",
                            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                            finding.outcome === "INCOMPATIBLE"
                              ? "border-fail-border bg-fail-surface"
                              : finding.outcome === "INSUFFICIENT_DATA"
                                ? "border-unknown-border bg-unknown-surface"
                                : "border-line bg-surface-recessed",
                            isSelected
                              ? "ring-1 ring-accent text-ink"
                              : finding.outcome === "INCOMPATIBLE"
                                ? "text-fail"
                                : finding.outcome === "INSUFFICIENT_DATA"
                                  ? "text-unknown"
                                  : "text-ink-faint",
                            onSelectRule && "cursor-pointer hover:border-accent-border",
                          )}
                        >
                          {ruleTitle(finding.ruleId)}
                          {finding.evidence
                            ? `: ${formatQuantity(finding.evidence.unit, finding.evidence.actual)}/${formatQuantity(finding.evidence.unit, finding.evidence.limit)}`
                            : ""}
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>Stage Datum: chassis_world [0, 0, 0] mm · Empty Bench Foundation (M5.1)</span>
                  <span>2D Proof remains authoritative and interactively synchronized.</span>
                </div>
              )}
            </div>
          </div>
      </StudioErrorBoundary>
    </section>
  );
}

function StudioLoadingState() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex h-full w-full flex-col items-center justify-center gap-2 bg-carbon-950 px-4 text-center"
    >
      <div className="h-5 w-5 animate-spin rounded-full border-2 border-line-strong border-t-accent" />
      <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-dim">
        Loading 3D Studio Engine…
      </p>
      <p className="max-w-sm text-xs text-ink-faint">
        Fetching WebGL viewport module on demand while preserving Rust evaluation state.
      </p>
    </div>
  );
}

function FallbackNoticeBanner({
  title,
  detail,
  onRetry,
  onSwitchTo2D,
}: {
  title: string;
  detail: string;
  onRetry: () => void;
  onSwitchTo2D: () => void;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col gap-3 rounded-[2px] border border-warn-border bg-warn-surface px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden="true" />
        <div className="min-w-0">
          <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink">{title}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-ink-dim">{detail}</p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[2px] border border-line bg-surface-recessed px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-ink transition-colors hover:border-line-strong xl:min-h-[32px]"
        >
          <RotateCcw className="size-3" aria-hidden="true" />
          <span>Retry 3D</span>
        </button>
        <button
          type="button"
          onClick={onSwitchTo2D}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[2px] border border-accent-border bg-accent-surface px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-ink transition-colors hover:border-accent xl:min-h-[32px]"
        >
          <Layers className="size-3 text-accent" aria-hidden="true" />
          <span>Use 2D Proof</span>
        </button>
      </div>
    </div>
  );
}
