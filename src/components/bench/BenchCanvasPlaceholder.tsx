import { useMemo, useState } from "react";
import { Box, Layers, RotateCcw, SlidersHorizontal } from "lucide-react";

import type { BiosPcieLinkSpeed } from "@/core/generated/BiosPcieLinkSpeed";
import type { BuildEvaluation } from "@/core/generated/BuildEvaluation";
import type { BuildState } from "@/core/generated/BuildState";
import type { Component } from "@/core/generated/Component";
import type { GpuOrientation } from "@/core/generated/GpuOrientation";
import type { PanelMode } from "@/core/generated/PanelMode";
import { Chip, VERDICT_PRESENTATION } from "@/components/ui";
import { cx } from "@/lib/cx";
import type { StudioTheme } from "@/lib/useStudioTheme";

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
  studioTheme?: StudioTheme;
  initialViewportMode?: "2d" | "3d";
}

const BIOS_OPTIONS: { value: BiosPcieLinkSpeed; label: string }[] = [
  { value: "unknown", label: "Unk" },
  { value: "auto", label: "Auto" },
  { value: "gen3", label: "Gen3" },
  { value: "gen4", label: "Gen4" },
  { value: "gen5", label: "Gen5" },
];

/**
 * Surfaces A + B: Minimal Editorial Proof Bench.
 *
 * Keeps the 3D/2D stage clean and full-bleed, with camera framing and 2D/3D
 * switch on one quiet top strip and chassis config (panel, mount, riser, BIOS)
 * tucked cleanly inside a toggleable panel.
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
  proofView,
  onSelectProofView,
  selectedRuleId,
  onSelectRule,
  studioTheme = "light",
  initialViewportMode = "2d",
}: BenchCanvasPlaceholderProps) {
  const [viewportMode, setViewportMode] = useState<"2d" | "3d">(initialViewportMode);
  const [shotRevision, setShotRevision] = useState(0);
  const [configOpen, setConfigOpen] = useState(false);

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
  const verdictMeta = evaluation ? VERDICT_PRESENTATION[evaluation.verdict] : null;

  return (
    <section
      aria-label="Persistent Construction Bench"
      className="cad-bench-grid relative flex min-w-0 flex-col overflow-hidden rounded-[2px] border border-line"
    >
      {/* Single Clean Studio Top Bar */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-panel/95 px-4 py-2.5">
        {/* Camera Shot Framing */}
        <div
          className="flex flex-wrap items-center gap-1"
          role="group"
          aria-label="Camera bay framing presets"
        >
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
                  "min-h-[44px] rounded-full px-3 text-[11px] font-medium transition-colors xl:min-h-[30px]",
                  selected
                    ? "bg-ink text-surface-panel"
                    : "text-ink-dim hover:bg-surface-recessed hover:text-ink",
                )}
              >
                {shot.label}
              </button>
            );
          })}
        </div>

        {/* Right: 2D/3D + Config Popover + Reset */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center rounded-full border border-line bg-surface-recessed p-0.5"
            role="group"
            aria-label="Bench viewport mode"
          >
            <button
              type="button"
              onClick={() => setViewportMode("2d")}
              aria-pressed={viewportMode === "2d"}
              className={cx(
                "inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3 text-[11px] font-medium transition-colors xl:min-h-[28px]",
                viewportMode === "2d"
                  ? "bg-surface-panel text-ink"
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
                "inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3 text-[11px] font-medium transition-colors xl:min-h-[28px]",
                viewportMode === "3d"
                  ? "bg-surface-panel text-ink"
                  : "text-ink-faint hover:text-ink-dim",
              )}
            >
              <Box className="size-3 text-accent" aria-hidden="true" />
              <span>3D Studio</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setConfigOpen((prev) => !prev)}
            aria-expanded={configOpen}
            className={cx(
              "inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3 text-[11px] font-medium transition-colors xl:min-h-[30px]",
              configOpen
                ? "border-accent-border bg-accent-surface text-accent"
                : "border-line bg-surface-recessed text-ink-dim hover:border-line-strong hover:text-ink",
            )}
          >
            <SlidersHorizontal className="size-3" aria-hidden="true" />
            <span>Chassis Config</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShotRevision((prev) => prev + 1);
              onResetBench();
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-line bg-surface-recessed px-3 text-[11px] font-medium text-ink-dim transition-colors hover:border-line-strong hover:text-ink xl:min-h-[30px]"
            aria-label="Reset camera shot and build state"
          >
            <RotateCcw className="size-3" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Collapsible Chassis Config Drawer (Panel, GPU Mount, Riser, BIOS) */}
      {configOpen ? (
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-recessed/90 px-4 py-2.5 text-[11px]">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-1.5" role="group" aria-label="Side panel configuration">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-faint">Panel</span>
              {(["steel", "tempered_glass"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onPanelModeChange(mode)}
                  aria-pressed={panelMode === mode}
                  className={cx(
                    "min-h-[36px] rounded-full border px-2.5 text-[11px] font-medium transition-colors xl:min-h-[26px]",
                    panelMode === mode
                      ? "border-ink bg-ink text-surface-panel"
                      : "border-line bg-surface-panel text-ink-dim hover:text-ink",
                  )}
                >
                  {mode === "steel" ? "Steel" : "Glass"}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center gap-1.5" role="group" aria-label="GPU mounting configuration">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-faint">Mount</span>
              {(["horizontal", "vertical"] as const).map((orientation) => (
                <button
                  key={orientation}
                  type="button"
                  onClick={() => onGpuOrientationChange(orientation)}
                  aria-pressed={gpuOrientation === orientation}
                  className={cx(
                    "min-h-[36px] rounded-full border px-2.5 text-[11px] font-medium transition-colors xl:min-h-[26px]",
                    gpuOrientation === orientation
                      ? "border-ink bg-ink text-surface-panel"
                      : "border-line bg-surface-panel text-ink-dim hover:text-ink",
                  )}
                >
                  {orientation === "horizontal" ? "Standard (Horiz.)" : "Vertical Mount"}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-1" role="group" aria-label="Riser cable installation">
              <span className="mr-1 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-faint">Riser</span>
              {(
                [
                  { value: null, label: "Unconfirmed" },
                  { value: true, label: "Installed" },
                  { value: false, label: "None" },
                ] as const
              ).map((option) => (
                <button
                  key={option.label}
                  type="button"
                  onClick={() => onUsesRiserChange(option.value)}
                  aria-pressed={usesRiser === option.value}
                  className={cx(
                    "min-h-[36px] rounded-full border px-2.5 text-[11px] font-medium transition-colors xl:min-h-[26px]",
                    usesRiser === option.value
                      ? "border-accent-border bg-accent-surface text-accent"
                      : "border-line bg-surface-panel text-ink-dim hover:text-ink",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center gap-1" role="group" aria-label="BIOS PCIe link speed">
              <span className="mr-1 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-faint">BIOS PCIe</span>
              {BIOS_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => onBiosPcieLinkSpeedChange(option.value)}
                  aria-pressed={biosSpeed === option.value}
                  className={cx(
                    "min-h-[36px] rounded-full border px-2.5 text-[11px] font-medium transition-colors xl:min-h-[26px]",
                    biosSpeed === option.value
                      ? "border-accent-border bg-accent-surface text-accent"
                      : "border-line bg-surface-panel text-ink-dim hover:text-ink",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {/* Full-Bleed Proof Viewport */}
      <div className="relative min-w-0 p-2 sm:p-3">
        {viewportMode === "3d" ? (
          <WorkshopStudioShell
            proof={caseProof}
            build={build}
            partsById={partsById}
            panelMode={panelMode}
            activeShot={activeShot}
            shotRevision={shotRevision}
            selectedRuleId={selectedRuleId}
            onSelectRule={onSelectRule}
            studioTheme={studioTheme}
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
          <div className="min-w-0 overflow-hidden rounded-[2px] border border-line bg-surface-panel/90 p-2 sm:p-3">
            <ProofProjections
              build={build}
              evaluation={evaluation}
              partsById={partsById}
              activeView={proofView}
              onSelectView={onSelectProofView}
              selectedRuleId={selectedRuleId}
              onSelectRule={onSelectRule}
            />
          </div>
        )}
      </div>

      {/* Quiet Single-Line Status Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface-panel/95 px-4 py-2">
        <div className="flex flex-wrap items-center gap-2.5 text-xs text-ink-dim">
          <span className="font-medium text-ink">{currentShot.label}</span>
          <span className="text-ink-muted">·</span>
          <span className="num-tech font-mono text-[11px]">
            Cooler limit {envelope.coolerLimitMm ?? "?"} mm
          </span>
          {evaluation ? (
            <>
              <span className="text-ink-muted">·</span>
              <span className="num-tech font-mono text-[11px]">
                Est. {Math.round(evaluation.totals.load_w)} W
                {evaluation.totals.psu_w != null ? ` / ${evaluation.totals.psu_w} W PSU` : ""}
              </span>
            </>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {evaluation && verdictMeta ? (
            <Chip tone={verdictMeta.tone} showIcon>
              {verdictMeta.label} · {evaluation.rules.length} rules
            </Chip>
          ) : (
            <Chip tone="neutral">Evaluating…</Chip>
          )}
          {evaluation && evaluation.not_modelled.length > 0 ? (
            <Chip tone="neutral">{evaluation.not_modelled.length} Not Modelled</Chip>
          ) : null}
          {selectedRuleId ? (
            <Chip tone={verdictTone(evaluation?.verdict ?? "COMPATIBLE")}>
              Selected: {selectedRuleId}
            </Chip>
          ) : null}
        </div>
      </div>
    </section>
  );
}
