import { Camera, Crosshair, Eye, EyeOff, Layers, RotateCcw } from "lucide-react";

import type { BiosPcieLinkSpeed } from "@/core/generated/BiosPcieLinkSpeed";
import type { BuildEvaluation } from "@/core/generated/BuildEvaluation";
import type { BuildState } from "@/core/generated/BuildState";
import type { Category } from "@/core/generated/Category";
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

interface BenchCanvasPlaceholderProps {
  build: BuildState;
  evaluation: BuildEvaluation | null;
  partsById: Map<string, Component>;
  activeShot: CameraShotId;
  onSelectShot: (shot: CameraShotId) => void;
  activeCategory: Category;
  onPanelModeChange: (mode: PanelMode) => void;
  onGpuOrientationChange: (orientation: GpuOrientation) => void;
  onUsesRiserChange: (usesRiser: boolean | null) => void;
  onBiosPcieLinkSpeedChange: (speed: BiosPcieLinkSpeed) => void;
  fitOverlayVisible: boolean;
  onToggleFitOverlay: () => void;
  blueprint2DMode: boolean;
  onResetBench: () => void;
  onInspectAnchor: (anchorId: AnchorId, section: WhySectionId) => void;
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
 * Displays the active canonical `BuildState` configuration (panel mode, GPU mount
 * configuration, riser installation state, BIOS PCIe link speed), real Rust
 * case envelope measurements, and live WASM evaluation status without inventing
 * compatibility math in TypeScript.
 */
export function BenchCanvasPlaceholder({
  build,
  evaluation,
  partsById,
  activeShot,
  onSelectShot,
  activeCategory,
  onPanelModeChange,
  onGpuOrientationChange,
  onUsesRiserChange,
  onBiosPcieLinkSpeedChange,
  fitOverlayVisible,
  onToggleFitOverlay,
  blueprint2DMode,
  onResetBench,
  onInspectAnchor,
}: BenchCanvasPlaceholderProps) {
  const casePart = build.case ? (partsById.get(build.case) ?? null) : null;
  const gpuPart = build.gpu ? (partsById.get(build.gpu) ?? null) : null;
  const coolerPart = build.cooler ? (partsById.get(build.cooler) ?? null) : null;
  const psuPart = build.psu ? (partsById.get(build.psu) ?? null) : null;
  const cpuPart = build.cpu ? (partsById.get(build.cpu) ?? null) : null;
  const mbPart = build.motherboard ? (partsById.get(build.motherboard) ?? null) : null;
  const memPart = build.memory ? (partsById.get(build.memory) ?? null) : null;

  const panelMode: PanelMode = build.panel_mode ?? "steel";
  const gpuOrientation: GpuOrientation = build.gpu_orientation ?? "horizontal";
  const usesRiser = build.uses_riser ?? null;
  const biosSpeed: BiosPcieLinkSpeed = build.bios_pcie_link_speed ?? "unknown";

  const envelope = readCaseEnvelopeContext(casePart, panelMode, gpuOrientation);
  const currentShot = SHOT_PRESETS.find((s) => s.id === activeShot) ?? SHOT_PRESETS[0]!;
  const isVertical = gpuOrientation === "vertical";

  const highlightGpu = activeShot === "gpu_bay" || activeCategory === "gpu";
  const highlightCooler =
    activeShot === "cooler_bay" || activeCategory === "cooler" || activeCategory === "memory";
  const highlightPsu = activeShot === "psu_bay" || activeCategory === "psu";

  const gpuLenRule = evaluation?.rules.find((r) => r.rule_id === "gpu_length");
  const riserRule = evaluation?.rules.find((r) => r.rule_id === "riser_generation");
  const verdictMeta = evaluation ? VERDICT_PRESENTATION[evaluation.verdict] : null;

  const gpuActualLen = gpuPart?.specs.length_mm?.[0]?.value ?? null;
  const gpuLimitLen = envelope.gpuMaxLengthMm;
  const gpuRatio =
    gpuActualLen != null && gpuLimitLen != null && gpuLimitLen > 0
      ? Math.min(gpuActualLen / gpuLimitLen, 1.18)
      : 0.72;
  const gpuFillPx = Math.round(576 * Math.min(gpuRatio, 1));
  const gpuOvershootPx = gpuRatio > 1 ? Math.round(576 * (gpuRatio - 1)) : 0;

  return (
    <section
      aria-label="Persistent Construction Bench"
      className="cad-bench-grid relative flex min-w-0 flex-1 flex-col justify-between overflow-hidden rounded-[2px] border border-line bg-carbon-950"
    >
      {/* Top Bench HUD Bar: Shot framing + Canonical BuildState configuration */}
      <div className="relative z-10 flex flex-col gap-2 border-b border-line bg-surface-panel/95 px-3 py-2.5 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-accent-border bg-accent-surface px-2 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-accent">
              <Layers className="size-3" aria-hidden="true" />
              {blueprint2DMode ? "2D CAD Orthographic Blueprint" : "Live Engine Bench · WASM v4"}
            </span>
            <span className="truncate font-mono text-[11px] text-ink-dim">
              {envelope.caseName}
              {envelope.skuNote ? (
                <span className="ml-1 text-ink-faint">({envelope.skuNote})</span>
              ) : null}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleFitOverlay}
              aria-pressed={fitOverlayVisible}
              className={cx(
                "inline-flex min-h-[44px] items-center gap-1.5 rounded-[2px] border px-2.5 font-mono text-[10px] uppercase tracking-[0.12em] transition-colors xl:min-h-[34px]",
                fitOverlayVisible
                  ? "border-accent-border bg-accent-surface text-accent"
                  : "border-line bg-surface-recessed text-ink-dim hover:border-line-strong hover:text-ink",
              )}
            >
              {fitOverlayVisible ? (
                <Eye className="size-3.5" aria-hidden="true" />
              ) : (
                <EyeOff className="size-3.5" aria-hidden="true" />
              )}
              <span>Fit: {fitOverlayVisible ? "ON" : "OFF"}</span>
            </button>
            <button
              type="button"
              onClick={onResetBench}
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
                  onClick={() => onSelectShot(shot.id)}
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
                    "min-h-[36px] rounded-[2px] border px-2 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors xl:min-h-[28px]",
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
                    "min-h-[36px] rounded-[2px] border px-2 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors xl:min-h-[28px]",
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
      <div className="relative flex flex-1 flex-col justify-between gap-3 p-3 sm:p-4">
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
              <Chip tone="neutral">
                {evaluation.not_modelled.length} Not Modelled
              </Chip>
            ) : null}
          </div>
        </div>

        {/* Desktop & Tablet (>= 640px): Live Technical Blueprint Envelope */}
        <div className="hidden sm:block">
          <div className="relative overflow-hidden rounded-[2px] border border-line bg-surface-panel/90 p-3">
            <svg
              viewBox="0 0 820 330"
              className="h-auto max-h-[340px] w-full"
              role="img"
              aria-label={`Live clearance schematic for ${envelope.caseName}, cooler ceiling ${envelope.coolerLimitLabel}`}
            >
              <defs>
                <pattern
                  id="bench-hatch-reject"
                  width="6"
                  height="6"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(45)"
                >
                  <line x1="0" y1="0" x2="0" y2="6" className="stroke-fail" strokeWidth="1.2" opacity="0.65" />
                </pattern>
                <pattern
                  id="bench-hatch-notmodelled"
                  width="8"
                  height="8"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(-45)"
                >
                  <line x1="0" y1="0" x2="0" y2="8" className="stroke-line-strong" strokeWidth="1" opacity="0.65" />
                </pattern>
              </defs>

              {/* Framing Brackets */}
              <path
                d="M18 32 V18 H32 M788 18 H802 V32 M802 298 V312 H788 M32 312 H18 V298"
                fill="none"
                className="stroke-accent"
                strokeWidth="1.25"
                opacity="0.7"
              />

              {/* Case Outer Envelope */}
              <rect
                x="44"
                y="34"
                width="650"
                height="262"
                fill="none"
                className={blueprint2DMode ? "stroke-ink-dim" : "stroke-line-strong"}
                strokeWidth="1.5"
                strokeDasharray={blueprint2DMode ? undefined : "6 3"}
              />
              <text x="54" y="50" className="fill-ink-dim font-mono" fontSize="10.5" letterSpacing="0.06em">
                {`${envelope.caseName.toUpperCase()} · GPU ${gpuLimitLen ?? "?"} MM${
                  envelope.gpuMaxHeightMm ? ` × H ${envelope.gpuMaxHeightMm} MM` : ""
                }${envelope.gpuMaxThicknessMm ? ` × W ${envelope.gpuMaxThicknessMm} MM` : ""}`}
              </text>

              {/* PSU Bay */}
              <g>
                <rect
                  x="508"
                  y="66"
                  width="172"
                  height="112"
                  fill="rgb(23 27 32 / 0.72)"
                  className={highlightPsu ? "stroke-accent" : "stroke-ink-faint"}
                  strokeWidth={highlightPsu ? 1.5 : 1}
                />
                <text x="518" y="83" className="fill-ink-dim font-mono" fontSize="10">
                  case.psu_bay
                </text>
                <text x="518" y="98" className="fill-ink-faint font-mono" fontSize="9.5">
                  {envelope.psuMaxLengthMm != null
                    ? `Max length ${envelope.psuMaxLengthMm} mm`
                    : "PSU max length: not published"}
                </text>
                <rect
                  x="518"
                  y="109"
                  width="152"
                  height="55"
                  fill="rgb(19 22 26 / 0.9)"
                  className="stroke-line-strong"
                  strokeWidth="1"
                />
                <text x="528" y="131" className="fill-ink font-mono" fontSize="10">
                  {psuPart ? `${psuPart.brand} ${psuPart.model}` : "EMPTY BAY"}
                </text>
                <text x="528" y="147" className="fill-ink-faint font-mono" fontSize="9">
                  {psuPart?.specs.length_mm?.[0]?.value != null
                    ? `${psuPart.specs.length_mm[0].value} mm · ${psuPart.specs.wattage_w?.[0]?.value ?? "?"} W`
                    : "Select PSU in tray"}
                </text>
              </g>

              {/* Motherboard Tray & CPU / Cooler / DIMM */}
              <g>
                <rect
                  x="70"
                  y="66"
                  width="274"
                  height="128"
                  fill="rgb(19 22 26 / 0.8)"
                  className={highlightCooler ? "stroke-accent" : "stroke-ink-faint"}
                  strokeWidth={highlightCooler ? 1.5 : 1}
                />
                <text x="80" y="83" className="fill-ink-dim font-mono" fontSize="10">
                  {mbPart ? `case.mb_tray (${mbPart.brand} ${mbPart.model})` : "case.mb_tray (EMPTY)"}
                </text>

                <rect
                  x="86"
                  y="96"
                  width="126"
                  height="80"
                  fill="rgb(15 17 20 / 0.75)"
                  className={highlightCooler ? "stroke-accent" : "stroke-line-strong"}
                  strokeWidth="1.2"
                  strokeDasharray={coolerPart ? undefined : "4 3"}
                />
                <text x="94" y="114" className="fill-ink font-mono" fontSize="10">
                  {cpuPart ? cpuPart.model : "cpu: empty"}
                </text>
                <text x="94" y="132" className="fill-ink-dim font-mono" fontSize="9.5">
                  {coolerPart ? coolerPart.model : "cooler_bay: EMPTY"}
                </text>
                <text x="94" y="148" className="fill-ink-faint font-mono" fontSize="9">
                  {coolerPart?.specs.height_mm?.[0]?.value != null
                    ? `${coolerPart.specs.height_mm[0].value} mm cooler`
                    : "Install cooler in bay 05"}
                </text>

                <rect
                  x="224"
                  y="96"
                  width="108"
                  height="80"
                  fill="rgb(15 17 20 / 0.7)"
                  className="stroke-line-strong"
                  strokeWidth="1"
                />
                <text x="232" y="114" className="fill-ink-dim font-mono" fontSize="10">
                  mb.dimm_bank
                </text>
                <text x="232" y="130" className="fill-ink-faint font-mono" fontSize="9">
                  {memPart ? memPart.model : "EMPTY"}
                </text>
                <text x="232" y="146" className="fill-ink-faint font-mono" fontSize="9">
                  {memPart?.specs.height_mm?.[0]?.value != null
                    ? `${memPart.specs.height_mm[0].value} mm height`
                    : "No modules"}
                </text>
              </g>

              {/* Context-dependent Cooler Ceiling Indicator */}
              {fitOverlayVisible ? (
                <g>
                  <line
                    x1="362"
                    y1={isVertical && envelope.hasVerticalCoolerVariant ? 142 : 70}
                    x2="490"
                    y2={isVertical && envelope.hasVerticalCoolerVariant ? 142 : 70}
                    className={isVertical ? "stroke-warn" : "stroke-accent"}
                    strokeWidth="1.5"
                    strokeDasharray="4 2"
                  />
                  <line x1="362" y1="184" x2="490" y2="184" className="stroke-ink-muted" strokeWidth="1" />
                  <line
                    x1="426"
                    y1={isVertical && envelope.hasVerticalCoolerVariant ? 142 : 70}
                    x2="426"
                    y2="184"
                    className={isVertical ? "stroke-warn" : "stroke-accent"}
                    strokeWidth="1.2"
                  />
                  <text
                    x="362"
                    y={isVertical && envelope.hasVerticalCoolerVariant ? 132 : 62}
                    className={cx("font-mono", isVertical ? "fill-warn" : "fill-accent")}
                    fontSize="10"
                  >
                    {`COOLER LIMIT: ${envelope.coolerLimitMm ?? "?"} MM`}
                  </text>
                  <text x="362" y="198" className="fill-ink-faint font-mono" fontSize="9">
                    {envelope.coolerLimitLabel}
                  </text>
                </g>
              ) : null}

              {/* GPU Bay Envelope */}
              <g>
                <rect
                  x="70"
                  y="210"
                  width="610"
                  height="68"
                  fill="rgb(19 22 26 / 0.85)"
                  className={highlightGpu ? "stroke-accent" : "stroke-ink-faint"}
                  strokeWidth={highlightGpu ? 1.5 : 1.1}
                />

                <line
                  x1="654"
                  y1="202"
                  x2="654"
                  y2="288"
                  className="stroke-accent"
                  strokeWidth="1.4"
                  strokeDasharray="3 3"
                />

                {gpuPart ? (
                  <>
                    <rect
                      x="78"
                      y="226"
                      width={gpuFillPx}
                      height="38"
                      fill="rgb(33 38 44 / 0.85)"
                      className="stroke-ink-dim"
                      strokeWidth="1.1"
                    />
                    {gpuOvershootPx > 0 ? (
                      <rect
                        x="654"
                        y="226"
                        width={Math.max(gpuOvershootPx, 18)}
                        height="38"
                        fill="url(#bench-hatch-reject)"
                        className="stroke-fail"
                        strokeWidth="1.2"
                        strokeDasharray="3 2"
                      />
                    ) : null}
                  </>
                ) : null}

                <text x="90" y="242" className="fill-ink font-mono" fontSize="10.5">
                  {isVertical
                    ? `case.gpu_bay.vertical · Riser ${usesRiser === true ? "Installed" : usesRiser === false ? "Missing" : "Unconfirmed"}`
                    : envelope.standardRequiresRiser
                      ? `case.gpu_bay.standard · Sandwich Riser ${usesRiser === true ? "Installed" : usesRiser === false ? "Missing" : "Unconfirmed"}`
                      : "case.gpu_bay.horizontal · Direct PCIe Slot"}
                </text>
                <text x="90" y="257" className="fill-ink-dim font-mono" fontSize="9.5">
                  {gpuPart
                    ? `${gpuPart.brand} ${gpuPart.model} (${gpuActualLen ?? "?"} mm · ${gpuLenRule?.outcome ?? "PENDING"})`
                    : "GPU bay: EMPTY — install a card from Tray"}
                </text>

                {evaluation && evaluation.not_modelled.length > 0 ? (
                  <g>
                    <rect
                      x="448"
                      y="204"
                      width="210"
                      height="20"
                      fill="url(#bench-hatch-notmodelled)"
                      className="stroke-line-strong"
                      strokeWidth="1"
                      strokeDasharray="2 2"
                    />
                    <text x="456" y="217" className="fill-ink-faint font-mono" fontSize="9">
                      {`NOT MODELLED: ${evaluation.not_modelled.map((n) => n.scope).join(", ")}`}
                    </text>
                  </g>
                ) : null}
              </g>

              {fitOverlayVisible ? (
                <g>
                  <line x1="70" y1="308" x2="654" y2="308" className="stroke-accent" strokeWidth="1.1" />
                  <line x1="70" y1="303" x2="70" y2="313" className="stroke-accent" strokeWidth="1.1" />
                  <line x1="654" y1="303" x2="654" y2="313" className="stroke-accent" strokeWidth="1.1" />
                  <text x="240" y="323" className="fill-accent font-mono" fontSize="10.5">
                    {`Case GPU max: ${gpuLimitLen ?? "?"} mm · ${gpuPart ? `Installed: ${gpuActualLen ?? "?"} mm` : "Bay open"}`}
                  </text>
                </g>
              ) : null}
            </svg>

            {/* Interactive Anchor Pins */}
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5">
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
                  Pin: Riser & Power {riserRule ? `(${riserRule.outcome})` : ""}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Mobile (< 640px): Crisp Legible CAD Summary */}
        <div className="space-y-2.5 sm:hidden">
          <div className="rounded-[2px] border border-line bg-surface-panel p-3">
            <div className="flex items-center justify-between gap-2 border-b border-line pb-2">
              <span className="truncate label-drafting text-accent">{envelope.caseName}</span>
              <span className="label-drafting text-ink-faint">{currentShot.label}</span>
            </div>

            {fitOverlayVisible ? (
              <dl className="num-tech mt-2.5 grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-[2px] border border-line bg-surface-recessed px-2.5 py-2">
                  <dt className="label-drafting text-ink-faint">GPU Bay</dt>
                  <dd className="mt-0.5 text-ink">Max {gpuLimitLen ?? "?"} mm</dd>
                  <dd className="text-[10px] text-ink-dim">
                    {gpuPart ? `${gpuPart.model} (${gpuActualLen ?? "?"} mm)` : "Empty bay"}
                  </dd>
                </div>
                <div className="rounded-[2px] border border-line bg-surface-recessed px-2.5 py-2">
                  <dt className="label-drafting text-ink-faint">Cooler Ceiling</dt>
                  <dd className="mt-0.5 text-accent">{envelope.coolerLimitMm ?? "?"} mm</dd>
                  <dd className="text-[10px] text-ink-faint">{envelope.coolerLimitLabel}</dd>
                </div>
              </dl>
            ) : null}

            <div className="mt-2.5 grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() =>
                  onInspectAnchor(
                    isVertical ? "case.gpu_bay.vertical" : "case.gpu_bay.horizontal",
                    "verdict",
                  )
                }
                className="flex min-h-[44px] items-center justify-between rounded-[2px] border border-accent-border bg-accent-surface px-3 text-left font-mono text-[11px] text-accent"
              >
                <span>Open WHY Evidence Drawer</span>
                <span aria-hidden="true">→</span>
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Bench Bar: Framing + Active Totals */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-line bg-surface-panel/95 px-3 py-2">
          <p className="font-mono text-[11px] text-ink-dim">
            <span className="mr-1.5 text-accent" aria-hidden="true">▸</span>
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
          </div>
        </div>
      </div>
    </section>
  );
}
