import { Camera, Crosshair, Eye, EyeOff, Layers, RotateCcw } from "lucide-react";

import type { Category } from "@/core/generated/Category";
import { Chip } from "@/components/ui";
import { cx } from "@/lib/cx";

import {
  LOGICAL_PORT_NODES,
  NR200P_SPECS,
  SHOT_PRESETS,
  getActiveCoolerLimit,
  type AnchorId,
  type CameraShotId,
  type GpuOrientation,
  type SidePanelMode,
  type WhySectionId,
} from "./benchSpecimens";

interface BenchCanvasPlaceholderProps {
  activeShot: CameraShotId;
  onSelectShot: (shot: CameraShotId) => void;
  activeCategory: Category;
  panelMode: SidePanelMode;
  onPanelModeChange: (mode: SidePanelMode) => void;
  gpuOrientation: GpuOrientation;
  onGpuOrientationChange: (orientation: GpuOrientation) => void;
  fitOverlayVisible: boolean;
  onToggleFitOverlay: () => void;
  blueprint2DMode: boolean;
  onResetBench: () => void;
  onInspectAnchor: (anchorId: AnchorId, section: WhySectionId) => void;
}

/**
 * Surfaces A + B: Persistent Construction Bench & Always-Available Fit Overlay HUD.
 *
 * M3.4 visual shell using lightweight vector blueprint geometry and zero
 * Three.js / WebGL initialization. Renders the Original Cooler Master
 * MasterBox NR200P (MCB-NR200P-KGNN-S00) documented clearance envelope, empty
 * and occupied mounting anchors, active camera/shot framing controls, and
 * visual-only Fit Overlay indicators. Zero compatibility math or verdicts are
 * calculated here.
 */
export function BenchCanvasPlaceholder({
  activeShot,
  onSelectShot,
  activeCategory,
  panelMode,
  onPanelModeChange,
  gpuOrientation,
  onGpuOrientationChange,
  fitOverlayVisible,
  onToggleFitOverlay,
  blueprint2DMode,
  onResetBench,
  onInspectAnchor,
}: BenchCanvasPlaceholderProps) {
  const coolerLimit = getActiveCoolerLimit(panelMode, gpuOrientation);
  const currentShot = SHOT_PRESETS.find((s) => s.id === activeShot) ?? SHOT_PRESETS[0]!;
  const isVertical = gpuOrientation === "vertical";
  const highlightGpu = activeShot === "gpu_bay" || activeCategory === "gpu";
  const highlightCooler = activeShot === "cooler_bay" || activeCategory === "cooler" || activeCategory === "memory";
  const highlightPsu = activeShot === "psu_bay" || activeCategory === "psu";

  return (
    <section
      aria-label="Persistent Construction Bench"
      className="cad-bench-grid relative flex min-w-0 flex-1 flex-col justify-between overflow-hidden rounded-[2px] border border-line bg-carbon-950"
    >
      {/* Top Bench HUD Bar: Shot framing + Context config */}
      <div className="relative z-10 flex flex-col gap-2 border-b border-line bg-surface-panel/95 px-3 py-2.5 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-accent-border bg-accent-surface px-2 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-accent">
              <Layers className="size-3" aria-hidden="true" />
              {blueprint2DMode ? "2D CAD Elevation Blueprint" : "3D Bench Placeholder · M5 R3F"}
            </span>
            <span className="font-mono text-[11px] text-ink-dim">
              {NR200P_SPECS.name} <span className="text-ink-faint">({NR200P_SPECS.sku})</span>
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
              {fitOverlayVisible ? <Eye className="size-3.5" aria-hidden="true" /> : <EyeOff className="size-3.5" aria-hidden="true" />}
              <span>Fit: {fitOverlayVisible ? "ON" : "OFF"}</span>
            </button>
            <button
              type="button"
              onClick={onResetBench}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[2px] border border-line bg-surface-recessed px-2.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-dim transition-colors hover:border-line-strong hover:text-ink xl:min-h-[34px]"
              aria-label="Reset camera shot and bench configuration"
            >
              <RotateCcw className="size-3" aria-hidden="true" />
              <span>Reset Shot</span>
            </button>
          </div>
        </div>

        {/* Camera / Shot Framing + Context Configuration */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Camera bay framing presets">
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

          {/* Context-dependent envelope toggles (display-only context; zero calculated verdicts) */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-[2px] border border-line bg-surface-recessed p-0.5" role="group" aria-label="Side panel configuration">
              <button
                type="button"
                onClick={() => onPanelModeChange("steel")}
                aria-pressed={panelMode === "steel"}
                className={cx(
                  "min-h-[44px] rounded-[2px] px-2 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors xl:min-h-[30px]",
                  panelMode === "steel" ? "bg-surface-elevated text-ink" : "text-ink-faint hover:text-ink-dim",
                )}
              >
                Steel {isVertical ? "" : "(155 mm)"}
              </button>
              <button
                type="button"
                onClick={() => onPanelModeChange("glass")}
                aria-pressed={panelMode === "glass"}
                className={cx(
                  "min-h-[44px] rounded-[2px] px-2 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors xl:min-h-[30px]",
                  panelMode === "glass" ? "bg-surface-elevated text-ink" : "text-ink-faint hover:text-ink-dim",
                )}
              >
                Glass {isVertical ? "" : "(153 mm)"}
              </button>
            </div>

            <div className="inline-flex items-center rounded-[2px] border border-line bg-surface-recessed p-0.5" role="group" aria-label="GPU mounting orientation">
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
                Horiz. GPU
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
                Vertical (76 mm)
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Central Bench Envelope Viewport */}
      <div className="relative flex flex-1 flex-col justify-between gap-3 p-3 sm:p-4">
        {/* Coordinate Triad & Provisional Shell Indicator */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-ink-faint">
            <span className="num-tech rounded-[2px] border border-line bg-surface-panel px-2 py-0.5 text-ink-dim">
              chassis_world [0, 0, 0] mm
            </span>
            <span>+X Width · +Y Height · +Z Depth</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Chip tone="warn" showIcon>
              Provisional Shell · No Engine Verdict Computed
            </Chip>
          </div>
        </div>

        {/* Desktop & Tablet (>= 640px): Crisp Technical Blueprint Envelope SVG */}
        <div className="hidden sm:block">
          <div className="relative overflow-hidden rounded-[2px] border border-line bg-surface-panel/90 p-3">
            <svg
              viewBox="0 0 820 330"
              className="h-auto max-h-[340px] w-full"
              role="img"
              aria-label={`Documented clearance envelope for ${NR200P_SPECS.name}, active cooler ceiling ${coolerLimit.label}, GPU GFX L 330 mm`}
            >
              <defs>
                <pattern id="bench-hatch-provisional" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <line x1="0" y1="0" x2="0" y2="6" className="stroke-warn" strokeWidth="1.2" opacity="0.55" />
                </pattern>
                <pattern id="bench-hatch-notmodelled" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
                  <line x1="0" y1="0" x2="0" y2="8" className="stroke-line-strong" strokeWidth="1" opacity="0.65" />
                </pattern>
              </defs>

              {/* Active Shot Framing Brackets */}
              <path d="M18 32 V18 H32 M788 18 H802 V32 M802 298 V312 H788 M32 312 H18 V298" fill="none" className="stroke-accent" strokeWidth="1.25" opacity="0.7" />

              {/* NR200P Original Outer Documented Envelope */}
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
              <text x="54" y="50" className="fill-ink-dim font-mono" fontSize="11" letterSpacing="0.08em">
                NR200P ORIGINAL ENVELOPE · GFX L 330 MM (INCL. CONN.) · H 156 MM · W 60 MM
              </text>

              {/* PSU Bay (Front-top SFX / SFX-L bay, max 130mm) */}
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
                  SFX / SFX-L · max 130 mm
                </text>
                <rect x="518" y="109" width="152" height="55" fill="rgb(19 22 26 / 0.9)" className="stroke-line-strong" strokeWidth="1" />
                <text x="528" y="131" className="fill-ink font-mono" fontSize="10">
                  SF750 Specimen
                </text>
                <text x="528" y="147" className="fill-ink-faint font-mono" fontSize="9">
                  psu.modular_face (100 mm)
                </text>
              </g>

              {/* Motherboard Tray & CPU Socket + Empty Cooler Bay */}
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
                  case.mb_tray (Mini-ITX · B650E-I)
                </text>

                {/* CPU Socket + Empty Cooler Wireframe */}
                <rect
                  x="86"
                  y="96"
                  width="126"
                  height="80"
                  fill="rgb(15 17 20 / 0.75)"
                  className={highlightCooler ? "stroke-accent" : "stroke-line-strong"}
                  strokeWidth="1.2"
                  strokeDasharray="4 3"
                />
                <text x="94" y="114" className="fill-ink font-mono" fontSize="10">
                  mb.cpu_socket
                </text>
                <text x="94" y="129" className="fill-ink-faint font-mono" fontSize="9">
                  Ryzen 5 7600 (AM5)
                </text>
                <text x="94" y="156" className="fill-ink-dim font-mono" fontSize="9.5">
                  cooler_bay: EMPTY
                </text>

                {/* DIMM Bank */}
                <rect x="224" y="96" width="108" height="80" fill="rgb(15 17 20 / 0.7)" className="stroke-line-strong" strokeWidth="1" />
                <text x="232" y="114" className="fill-ink-dim font-mono" fontSize="10">
                  mb.dimm_bank
                </text>
                <text x="232" y="129" className="fill-ink-faint font-mono" fontSize="9">
                  Trident Z5 DDR5
                </text>
                <text x="232" y="144" className="fill-ink-faint font-mono" fontSize="9">
                  Keep-out zone
                </text>
              </g>

              {/* Context-dependent Cooler Ceiling Indicator when Fit Overlay is ON */}
              {fitOverlayVisible ? (
                <g>
                  <line
                    x1="362"
                    y1={isVertical ? 142 : 70}
                    x2="490"
                    y2={isVertical ? 142 : 70}
                    className={isVertical ? "stroke-warn" : "stroke-accent"}
                    strokeWidth="1.5"
                    strokeDasharray="4 2"
                  />
                  <line x1="362" y1="184" x2="490" y2="184" className="stroke-ink-muted" strokeWidth="1" />
                  <line
                    x1="426"
                    y1={isVertical ? 142 : 70}
                    x2="426"
                    y2="184"
                    className={isVertical ? "stroke-warn" : "stroke-accent"}
                    strokeWidth="1.2"
                  />
                  <text
                    x="362"
                    y={isVertical ? 132 : 62}
                    className={cx("font-mono", isVertical ? "fill-warn" : "fill-accent")}
                    fontSize="10"
                  >
                    {`COOLER CEILING: ${coolerLimit.mm} MM`}
                  </text>
                  <text x="362" y="198" className="fill-ink-faint font-mono" fontSize="9">
                    {coolerLimit.contextTag}
                  </text>
                </g>
              ) : null}

              {/* Primary GPU Bay Envelope + Provisional 4090 Body Specimen */}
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

                {/* 330mm Limit Plane inside bay */}
                <line x1="654" y1="202" x2="654" y2="288" className="stroke-accent" strokeWidth="1.4" strokeDasharray="3 3" />

                {/* Provisional RTX 4090 Specimen Proxy extending past 330mm limit */}
                <rect
                  x="78"
                  y="226"
                  width="576"
                  height="38"
                  fill="rgb(33 38 44 / 0.85)"
                  className="stroke-ink-dim"
                  strokeWidth="1.1"
                />
                <rect
                  x="654"
                  y="226"
                  width="56"
                  height="38"
                  fill="url(#bench-hatch-provisional)"
                  className="stroke-warn"
                  strokeWidth="1.2"
                  strokeDasharray="3 2"
                />

                <text x="90" y="242" className="fill-ink font-mono" fontSize="10.5">
                  {isVertical ? "case.gpu_bay.vertical · PCIe 3.0 Riser Active" : "case.gpu_bay.horizontal · Direct PCIe Slot"}
                </text>
                <text x="90" y="257" className="fill-ink-dim font-mono" fontSize="9.5">
                  Specimen: MSI RTX 4090 SUPRIM X (336 × 142 × 78 mm body · PROVISIONAL)
                </text>

                {/* NOT MODELLED boundary bracket at gpu.power_header */}
                <rect
                  x="448"
                  y="204"
                  width="162"
                  height="20"
                  fill="url(#bench-hatch-notmodelled)"
                  className="stroke-line-strong"
                  strokeWidth="1"
                  strokeDasharray="2 2"
                />
                <text x="456" y="217" className="fill-ink-faint font-mono" fontSize="9">
                  NOT MODELLED: 16-pin bend
                </text>
              </g>

              {/* Fit Overlay HUD Dimension Calipers */}
              {fitOverlayVisible ? (
                <g>
                  <line x1="70" y1="308" x2="654" y2="308" className="stroke-accent" strokeWidth="1.1" />
                  <line x1="70" y1="303" x2="70" y2="313" className="stroke-accent" strokeWidth="1.1" />
                  <line x1="654" y1="303" x2="654" y2="313" className="stroke-accent" strokeWidth="1.1" />
                  <text x="275" y="323" className="fill-accent font-mono" fontSize="10.5">
                    {NR200P_SPECS.gpu.lengthNote}
                  </text>
                  <line x1="712" y1="245" x2="720" y2="245" className="stroke-warn" strokeWidth="1" strokeDasharray="2 2" />
                  <text x="724" y="241" className="fill-warn font-mono" fontSize="9.2">
                    <tspan x="724" dy="0">Provisional · </tspan>
                    <tspan x="724" dy="12">M4 audit</tspan>
                  </text>
                </g>
              ) : null}
            </svg>

            {/* Interactive Anchor Pins Bar */}
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-faint">
                <Crosshair className="size-3 text-accent" aria-hidden="true" />
                <span>Inspect Bay Pin</span>
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onInspectAnchor(isVertical ? "case.gpu_bay.vertical" : "case.gpu_bay.horizontal", "spatial")}
                  className="min-h-[44px] rounded-[2px] border border-warn-border bg-warn-surface px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-warn transition-colors hover:border-warn xl:min-h-[32px]"
                >
                  Pin: GPU Bay (Provisional)
                </button>
                <button
                  type="button"
                  onClick={() => onInspectAnchor("case.cooler_bay", "spatial")}
                  className="min-h-[44px] rounded-[2px] border border-line-strong bg-surface-elevated px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-dim transition-colors hover:border-accent hover:text-ink xl:min-h-[32px]"
                >
                  Pin: Cooler Ceiling ({coolerLimit.mm} mm)
                </button>
                <button
                  type="button"
                  onClick={() => onInspectAnchor("mb.pcie_x16_primary", "logical")}
                  className="min-h-[44px] rounded-[2px] border border-line-strong bg-surface-elevated px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-dim transition-colors hover:border-accent hover:text-ink xl:min-h-[32px]"
                >
                  Pin: Riser & Power
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Mobile (< 640px): Crisp Legible CAD Elevation & Large Tap-to-Inspect Anchors */}
        <div className="space-y-2.5 sm:hidden">
          <div className="rounded-[2px] border border-line bg-surface-panel p-3">
            <div className="flex items-center justify-between gap-2 border-b border-line pb-2">
              <span className="label-drafting text-accent">NR200P Envelope Elevation</span>
              <span className="label-drafting text-ink-faint">{currentShot.label}</span>
            </div>

            {/* Simplified Mobile CAD Wireframe Graphic */}
            <svg
              viewBox="0 0 320 128"
              className="mt-2 h-auto w-full"
              role="img"
              aria-label={`Mobile CAD elevation of ${NR200P_SPECS.name}`}
            >
              <rect x="10" y="10" width="272" height="106" fill="none" className="stroke-line-strong" strokeWidth="1.2" strokeDasharray="4 3" />
              <rect x="20" y="20" width="128" height="44" fill="rgb(19 22 26 / 0.85)" className="stroke-ink-faint" strokeWidth="1" />
              <rect x="204" y="20" width="68" height="44" fill="rgb(23 27 32 / 0.85)" className="stroke-ink-faint" strokeWidth="1" />
              <rect x="20" y="72" width="252" height="32" fill="rgb(19 22 26 / 0.85)" className="stroke-accent" strokeWidth="1.2" />
              <rect x="24" y="78" width="268" height="20" fill="rgb(33 38 44 / 0.85)" className="stroke-warn" strokeWidth="1.1" strokeDasharray="3 2" />
              <line x1="272" y1="68" x2="272" y2="112" className="stroke-accent" strokeWidth="1.2" strokeDasharray="2 2" />
            </svg>

            {fitOverlayVisible ? (
              <dl className="num-tech mt-2.5 grid grid-cols-2 gap-2 border-t border-line pt-2.5 text-[11px]">
                <div className="rounded-[2px] border border-line bg-surface-recessed px-2.5 py-2">
                  <dt className="label-drafting text-ink-faint">GPU Bay (GFX L)</dt>
                  <dd className="mt-0.5 text-ink">330 mm (incl. conn.)</dd>
                  <dd className="text-[10px] text-warn">4090 body 336 · provis.</dd>
                </div>
                <div className="rounded-[2px] border border-line bg-surface-recessed px-2.5 py-2">
                  <dt className="label-drafting text-ink-faint">Cooler Ceiling</dt>
                  <dd className="mt-0.5 text-accent">{coolerLimit.mm} mm active</dd>
                  <dd className="text-[10px] text-ink-faint">{coolerLimit.contextTag}</dd>
                </div>
              </dl>
            ) : null}

            <div className="mt-2.5 grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => onInspectAnchor(isVertical ? "case.gpu_bay.vertical" : "case.gpu_bay.horizontal", "spatial")}
                className="flex min-h-[44px] items-center justify-between rounded-[2px] border border-warn-border bg-warn-surface px-3 text-left font-mono text-[11px] text-warn"
              >
                <span>Tap to Inspect: GPU & Bay Spec</span>
                <span aria-hidden="true">→</span>
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Bench Bar: Framing Caption + Logical/Electrical Port Nodes */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-line bg-surface-panel/95 px-3 py-2">
          <p className="font-mono text-[11px] text-ink-dim">
            <span className="mr-1.5 text-accent" aria-hidden="true">▸</span>
            {currentShot.framingNote}
          </p>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Logical and electrical port anchors">
            {LOGICAL_PORT_NODES.map((node) => (
              <button
                key={node.anchorId}
                type="button"
                onClick={() => onInspectAnchor(node.anchorId, node.targetSection)}
                className="min-h-[44px] rounded-[2px] border border-line bg-surface-recessed px-2 font-mono text-[10px] text-ink-dim transition-colors hover:border-accent-border hover:text-ink xl:min-h-[28px]"
              >
                <span className="text-ink-faint">{node.label}:</span>{" "}
                <span className="text-ink">{node.specText}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
