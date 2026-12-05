import { useMemo, useState } from "react";
import { Box, Camera, Crosshair, Layers, RotateCcw } from "lucide-react";

import type { BiosPcieLinkSpeed } from "@/core/generated/BiosPcieLinkSpeed";
import type { BuildEvaluation } from "@/core/generated/BuildEvaluation";
import type { BuildState } from "@/core/generated/BuildState";
import type { Component } from "@/core/generated/Component";
import type { GpuOrientation } from "@/core/generated/GpuOrientation";
import type { PanelMode } from "@/core/generated/PanelMode";
import { Chip, VERDICT_PRESENTATION } from "@/components/ui";
import { cx } from "@/lib/cx";

import {
  SHOT_PRESETS,
  readCaseEnvelopeContext,
  verdictTone,
  type AnchorId,
  type CameraShotId,
  type WhySectionId,
} from "./benchSpecimens";
import { ProofProjections } from "./ProofProjections";
import type { OrthographicViewId } from "./orthographicProof";
import { buildCaseProof } from "./studio/caseProof";
import { WorkshopStudioShell } from "./studio/WorkshopStudioShell";

interface BenchCanvasPlaceholderProps {
  build: BuildState;
  evaluation: BuildEvaluation | null;
  partsById: Map<string, Component>;
  activeShot: CameraShotId;
  onSelectShot: (shot: CameraShotId) => void;
  onPanelModeChange: (mode: PanelMode) => void;
  onGpuOrientationChange: (orientation: GpuOrientation) => void;
  onUsesRiserChange: (usesRiser: boolean | null) => void;
  onBiosPcieLinkSpeedChange: (speed: BiosPcieLinkSpeed) => void;
  onResetBench: () => void;
  onInspectAnchor: (anchorId: AnchorId, section: WhySectionId) => void;
  proofView: OrthographicViewId;
  onSelectProofView: (view: OrthographicViewId) => void;
  selectedRuleId: string | null;
  onSelectRule: (ruleId: string) => void;
}

const BIOS_OPTIONS: { value: BiosPcieLinkSpeed; label: string }[] = [
  { value: "unknown", label: "Unk" },
  { value: "auto", label: "Auto" },
  { value: "gen3", label: "Gen3" },
  { value: "gen4", label: "Gen4" },
  { value: "gen5", label: "Gen5" },
];

/**
 * Surfaces A + B: Persistent Construction Bench & Fit Overlay HUD.
 *
 * Displays the canonical `BuildState` configuration (panel mode, GPU mount,
 * riser, BIOS PCIe link speed) and, since M4.4e, the orthographic physical proof
 * of every modelled clearance. All geometry comes from the M4.4a/4.4b placement
 * and projection layers, which read Rust `Evidence` and catalog specs only.
 */
export function BenchCanvasPlaceholder({
  build,
  evaluation,
  partsById,
  activeShot,
  onSelectShot,
  onPanelModeChange,
  onGpuOrientationChange,
  onUsesRiserChange,
  onBiosPcieLinkSpeedChange,
  onResetBench,
  onInspectAnchor,
  proofView,
  onSelectProofView,
  selectedRuleId,
  onSelectRule,
}: BenchCanvasPlaceholderProps) {
  const [viewportMode, setViewportMode] = useState<"2d" | "3d">("2d");
  const [shotRevision, setShotRevision] = useState(0);
  const casePart = build.case ? (partsById.get(build.case) ?? null) : null;
  const gpuPart = build.gpu ? (partsById.get(build.gpu) ?? null) : null;
  const coolerPart = build.cooler ? (partsById.get(build.cooler) ?? null) : null;
  const psuPart = build.psu ? (partsById.get(build.psu) ?? null) : null;

  const caseProof = useMemo(
    () =>
      buildCaseProof({
        casePart,
        gpuPart,
        coolerPart,
        psuPart,
        evaluation,
      }),
    [casePart, gpuPart, coolerPart, psuPart, evaluation],
  );

  const panelMode: PanelMode = build.panel_mode ?? "steel";
  const gpuOrientation: GpuOrientation = build.gpu_orientation ?? "horizontal";
  const usesRiser = build.uses_riser ?? null;
  const biosSpeed: BiosPcieLinkSpeed = build.bios_pcie_link_speed ?? "unknown";

  const envelope = readCaseEnvelopeContext(casePart, panelMode, gpuOrientation);
  const currentShot = SHOT_PRESETS.find((shot) => shot.id === activeShot) ?? SHOT_PRESETS[0]!;
  const isVertical = gpuOrientation === "vertical";

  const gpuLenRule = evaluation?.rules.find((rule) => rule.rule_id === "gpu_length");
  const riserRule = evaluation?.rules.find((rule) => rule.rule_id === "riser_generation");
  const verdictMeta = evaluation ? VERDICT_PRESENTATION[evaluation.verdict] : null;

  return (
    <section
      aria-label="Persistent Construction Bench"
      className="cad-bench-grid relative flex min-w-0 flex-col overflow-hidden rounded-[2px] border border-line bg-carbon-950"
    >
      {/* Top Bench HUD Bar: Shot framing + Canonical BuildState configuration */}
      <div className="relative z-10 flex flex-col gap-2 border-b border-line bg-surface-panel/95 px-3 py-2.5 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-accent-border bg-accent-surface px-2 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-accent">
              <Layers className="size-3" aria-hidden="true" />
              Live Engine Bench · WASM v4
            </span>
            <span className="truncate font-mono text-[11px] text-ink-dim">
              {envelope.caseName}
              {envelope.skuNote ? (
                <span className="ml-1 text-ink-faint">({envelope.skuNote})</span>
              ) : null}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div
              className="inline-flex items-center rounded-[2px] border border-line bg-surface-recessed p-0.5"
              role="group"
              aria-label="Bench viewport mode"
            >
              <button
                type="button"
                onClick={() => setViewportMode("2d")}
                aria-pressed={viewportMode === "2d"}
                className={cx(
                  "inline-flex min-h-[44px] items-center gap-1.5 rounded-[2px] px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors xl:min-h-[30px]",
                  viewportMode === "2d"
                    ? "bg-surface-elevated text-ink"
                    : "text-ink-faint hover:text-ink-dim",
                )}
              >
                <Layers className="size-3 text-accent" aria-hidden="true" />
                <span>2D Proof</span>
              </button>
              <button
                type="button"
                onClick={() => setViewportMode("3d")}
                aria-pressed={viewportMode === "3d"}
                className={cx(
                  "inline-flex min-h-[44px] items-center gap-1.5 rounded-[2px] px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors xl:min-h-[30px]",
                  viewportMode === "3d"
                    ? "bg-surface-elevated text-ink"
                    : "text-ink-faint hover:text-ink-dim",
                )}
              >
                <Box className="size-3 text-accent" aria-hidden="true" />
                <span>3D Studio</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setShotRevision((prev) => prev + 1);
                onResetBench();
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[2px] border border-line bg-surface-recessed px-2.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-dim transition-colors hover:border-line-strong hover:text-ink xl:min-h-[34px]"
              aria-label="Reset camera shot and build state"
            >
              <RotateCcw className="size-3" aria-hidden="true" />
              <span>Reset Build</span>
            </button>
          </div>
        </div>

        {/* Camera Shot Framing + Canonical BuildState Toggles */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Camera bay framing presets"
          >
            <span className="mr-1 inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-faint">
              <Camera className="size-3 text-accent" aria-hidden="true" />
              <span>Shot</span>
            </span>
            {SHOT_PRESETS.map((shot) => {
              const selected = activeShot === shot.id;
              return (
                <button
                  key={shot.id}
                  type="button"
                  onClick={() => {
                    setShotRevision((prev) => prev + 1);
                    onSelectShot(shot.id);
                  }}
                  aria-pressed={selected}
                  className={cx(
                    "min-h-[44px] rounded-[2px] border px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors xl:min-h-[32px]",
                    selected
                      ? "border-accent-border bg-accent-surface text-ink"
                      : "border-line bg-surface-recessed text-ink-dim hover:border-line-strong hover:text-ink",
                  )}
                >
                  {shot.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Panel Mode */}
            <div
              className="inline-flex items-center rounded-[2px] border border-line bg-surface-recessed p-0.5"
              role="group"
              aria-label="Side panel configuration"
            >
              <button
                type="button"
                onClick={() => onPanelModeChange("steel")}
                aria-pressed={panelMode === "steel"}
                className={cx(
                  "min-h-[44px] rounded-[2px] px-2 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors xl:min-h-[30px]",
                  panelMode === "steel"
                    ? "bg-surface-elevated text-ink"
                    : "text-ink-faint hover:text-ink-dim",
                )}
              >
                Steel
              </button>
              <button
                type="button"
                onClick={() => onPanelModeChange("tempered_glass")}
                aria-pressed={panelMode === "tempered_glass"}
                className={cx(
                  "min-h-[44px] rounded-[2px] px-2 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors xl:min-h-[30px]",
                  panelMode === "tempered_glass"
                    ? "bg-surface-elevated text-ink"
                    : "text-ink-faint hover:text-ink-dim",
                )}
              >
                Glass
              </button>
            </div>

            {/* GPU Mount Configuration */}
            <div
              className="inline-flex items-center rounded-[2px] border border-line bg-surface-recessed p-0.5"
              role="group"
              aria-label="GPU mounting configuration"
            >
              <button
                type="button"
                onClick={() => onGpuOrientationChange("horizontal")}
                aria-pressed={gpuOrientation === "horizontal"}
                className={cx(
                  "min-h-[44px] rounded-[2px] px-2 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors xl:min-h-[30px]",
                  gpuOrientation === "horizontal"
                    ? "bg-surface-elevated text-ink"
                    : "text-ink-faint hover:text-ink-dim",
                )}
              >
                Standard (Horiz.)
              </button>
              <button
                type="button"
                onClick={() => onGpuOrientationChange("vertical")}
                aria-pressed={gpuOrientation === "vertical"}
                className={cx(
                  "min-h-[44px] rounded-[2px] px-2 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors xl:min-h-[30px]",
                  gpuOrientation === "vertical"
                    ? "bg-accent-surface text-accent"
                    : "text-ink-faint hover:text-ink-dim",
                )}
              >
                Vertical Mount
              </button>
            </div>
          </div>
        </div>

        {/* Riser Installation & BIOS PCIe Link Speed Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
          <div
            className="inline-flex flex-wrap items-center gap-1"
            role="group"
            aria-label="Riser cable installation"
          >
            <span className="mr-1 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-faint">
              Riser:
            </span>
            {(
              [
                { value: null, label: "Unconfirmed" },
                { value: true, label: "Installed" },
                { value: false, label: "None" },
              ] as const
            ).map((option) => {
              const active = usesRiser === option.value;
              return (
                <button
                  key={option.label}
                  type="button"
                  onClick={() => onUsesRiserChange(option.value)}
                  aria-pressed={active}
                  className={cx(
                    "min-h-[44px] min-w-[44px] rounded-[2px] border px-2.5 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors xl:min-h-[28px] xl:min-w-0 xl:px-2",
                    active
                      ? "border-accent-border bg-accent-surface text-accent"
                      : "border-line bg-surface-recessed text-ink-dim hover:text-ink",
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <div
            className="inline-flex flex-wrap items-center gap-1"
            role="group"
            aria-label="BIOS PCIe link speed"
          >
            <span className="mr-1 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-faint">
              BIOS PCIe:
            </span>
            {BIOS_OPTIONS.map((option) => {
              const active = biosSpeed === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => onBiosPcieLinkSpeedChange(option.value)}
                  aria-pressed={active}
                  className={cx(
                    "min-h-[44px] min-w-[44px] rounded-[2px] border px-2.5 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors xl:min-h-[28px] xl:min-w-0 xl:px-2",
                    active
                      ? "border-accent-border bg-accent-surface text-accent"
                      : "border-line bg-surface-recessed text-ink-dim hover:text-ink",
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Central Bench Envelope Viewport */}
      <div className="relative flex min-w-0 flex-col justify-start gap-3 p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-ink-faint">
            <span className="num-tech rounded-[2px] border border-line bg-surface-panel px-2 py-0.5 text-ink-dim">
              chassis_world [0, 0, 0] mm
            </span>
            <span>+X Width · +Y Height · +Z Depth</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {evaluation && verdictMeta ? (
              <Chip tone={verdictMeta.tone} showIcon>
                {verdictMeta.label} · {evaluation.rules.length} rules
              </Chip>
            ) : (
              <Chip tone="neutral">Initialising Rust Engine…</Chip>
            )}
            {evaluation && evaluation.not_modelled.length > 0 ? (
              <Chip tone="neutral">{evaluation.not_modelled.length} Not Modelled</Chip>
            ) : null}
          </div>
        </div>

        <div className="min-w-0 overflow-hidden rounded-[2px] border border-line bg-surface-panel/90 p-1.5 sm:p-3">
          {viewportMode === "3d" ? (
            <WorkshopStudioShell
              proof={caseProof}
              partsById={partsById}
              panelMode={panelMode}
              activeShot={activeShot}
              shotRevision={shotRevision}
              selectedRuleId={selectedRuleId}
              onSelectRule={onSelectRule}
              onSwitchTo2D={() => setViewportMode("2d")}
              renderFallbackProof={() => (
                <ProofProjections
                  build={build}
                  evaluation={evaluation}
                  partsById={partsById}
                  activeView={proofView}
                  onSelectView={onSelectProofView}
                  selectedRuleId={selectedRuleId}
                  onSelectRule={onSelectRule}
                />
              )}
            />
          ) : (
            <ProofProjections
              build={build}
              evaluation={evaluation}
              partsById={partsById}
              activeView={proofView}
              onSelectView={onSelectProofView}
              selectedRuleId={selectedRuleId}
              onSelectRule={onSelectRule}
            />
          )}
        </div>

        {/* Interactive Anchor Pins */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-faint">
            <Crosshair className="size-3 text-accent" aria-hidden="true" />
            <span>Inspect Bay Pin</span>
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onInspectAnchor(
                  isVertical ? "case.gpu_bay.vertical" : "case.gpu_bay.horizontal",
                  "spatial",
                )
              }
              className={cx(
                "min-h-[44px] rounded-[2px] border px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors xl:min-h-[32px]",
                gpuLenRule?.outcome === "INCOMPATIBLE"
                  ? "border-fail-border bg-fail-surface text-fail"
                  : "border-line-strong bg-surface-elevated text-ink-dim hover:border-accent hover:text-ink",
              )}
            >
              Pin: GPU Bay ({gpuLenRule?.outcome ?? "PENDING"})
            </button>
            <button
              type="button"
              onClick={() => onInspectAnchor("case.cooler_bay", "spatial")}
              className="min-h-[44px] rounded-[2px] border border-line-strong bg-surface-elevated px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-dim transition-colors hover:border-accent hover:text-ink xl:min-h-[32px]"
            >
              Pin: Cooler Ceiling ({envelope.coolerLimitMm ?? "?"} mm)
            </button>
            <button
              type="button"
              onClick={() => onInspectAnchor("mb.pcie_x16_primary", "logical")}
              className="min-h-[44px] rounded-[2px] border border-line-strong bg-surface-elevated px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-dim transition-colors hover:border-accent hover:text-ink xl:min-h-[32px]"
            >
              Pin: Riser &amp; Power {riserRule ? `(${riserRule.outcome})` : ""}
            </button>
            <button
              type="button"
              onClick={() =>
                onInspectAnchor(
                  isVertical ? "case.gpu_bay.vertical" : "case.gpu_bay.horizontal",
                  "verdict",
                )
              }
              className="flex min-h-[44px] items-center justify-between gap-2 rounded-[2px] border border-accent-border bg-accent-surface px-3 font-mono text-[11px] text-accent sm:hidden"
            >
              <span>Open WHY Evidence Drawer</span>
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>

        {/* Bottom Bench Bar: Framing + Active Totals */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-line bg-surface-panel/95 px-3 py-2">
          <p className="font-mono text-[11px] text-ink-dim">
            <span className="mr-1.5 text-accent" aria-hidden="true">
              ▸
            </span>
            {currentShot.label} ·{" "}
            {evaluation
              ? `Est. load ${Math.round(evaluation.totals.load_w)} W${
                  evaluation.totals.psu_w != null ? ` / ${evaluation.totals.psu_w} W PSU` : ""
                }`
              : "Awaiting WASM evaluation"}
          </p>

          <div className="flex flex-wrap items-center gap-1.5">
            {evaluation?.primary_rule_id ? (
              <Chip tone={verdictTone(evaluation.verdict)} showIcon>
                Lead: {evaluation.primary_rule_id}
              </Chip>
            ) : null}
            {selectedRuleId ? (
              <Chip tone="neutral">
                Selected: {selectedRuleId}
              </Chip>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
