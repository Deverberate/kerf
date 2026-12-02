import type { Axis } from "@/core/generated/Axis";
import type { BuildEvaluation } from "@/core/generated/BuildEvaluation";
import type { BuildState } from "@/core/generated/BuildState";
import type { Category } from "@/core/generated/Category";
import type { Component } from "@/core/generated/Component";
import type { DemonstrationSpec } from "@/core/generated/DemonstrationSpec";
import type { GpuOrientation } from "@/core/generated/GpuOrientation";
import type { NotModelledDisclosure } from "@/core/generated/NotModelledDisclosure";
import type { PanelMode } from "@/core/generated/PanelMode";
import type { RuleEvaluation } from "@/core/generated/RuleEvaluation";
import type { Shot } from "@/core/generated/Shot";
import type { Verdict } from "@/core/generated/Verdict";

import { readCaseEnvelopeContext, type CaseEnvelopeContext } from "./benchSpecimens";

/**
 * M4.4a — Physical Placement Model.
 *
 * Translates canonical `BuildState`, catalog `Component` specifications,
 * `BuildEvaluation` (`RuleEvaluation`, `Evidence`, `DemonstrationSpec`), and
 * `NotModelledDisclosure` boundaries into typed per-bay placement descriptors.
 *
 * Coordinate conventions preserve `crates/rigfit-core/src/demo.rs`:
 * - X: width / thickness (left to right)
 * - Y: height (bottom to top)
 * - Z: depth / length (rear bracket / wall datum forward)
 *
 * Every coordinate acts solely as a local measurement datum for 1D clearance
 * rules. This module never invents physical chassis mounting coordinates,
 * exterior case dimensions, missing millimeter specs, or 3D mesh collisions.
 */

export const AXIS_CONVENTIONS: Record<
  Axis,
  { axis: Axis; label: string; physicalMeaning: string; datumNote: string }
> = {
  x: {
    axis: "x",
    label: "Width / Thickness (X)",
    physicalMeaning: "Lateral card or cooler thickness orthogonal to motherboard tray",
    datumNote: "Local bay X datum; not an absolute chassis origin",
  },
  y: {
    axis: "y",
    label: "Height (Y)",
    physicalMeaning: "Vertical clearance toward top or side panel / DIMM crown",
    datumNote: "Local bay Y datum from socket/PCIe slot baseline",
  },
  z: {
    axis: "z",
    label: "Depth / Length (Z)",
    physicalMeaning: "Longitudinal depth from rear PCIe or PSU bracket datum",
    datumNote: "Local bay Z datum from rear bracket plane",
  },
} as const;

export type PlacementBayId =
  | "gpu_bay"
  | "cooler_bay"
  | "psu_bay"
  | "motherboard_bay"
  | "memory_bay";

export type GeometryStatus =
  | "validated_mm"
  | "tight_margin"
  | "limit_exceeded_mm"
  | "qualitative_ok"
  | "qualitative_blocked"
  | "insufficient_data"
  | "not_modelled"
  | "empty";

export type ChassisTopology =
  | "standard_horizontal"
  | "convertible_dual"
  | "sandwich_riser"
  | "unknown";

export interface IllustrativeFramingMeta {
  /** Exterior chassis frame and non-measured visual guides are illustrative only. */
  readonly exteriorGeometryIsIllustrative: true;
  /** No unverified bay offsets or chassis dimensions were synthesized. */
  readonly inventedCoordinates: false;
  /** Positive millimeter deltas represent 1D limit exceedance, never 3D mesh intersection. */
  readonly multiAxisClaimedAs3DCollision: false;
  readonly framingNote: string;
}

export interface PlacementAxisMeasurement {
  ruleId: string;
  axis: Axis;
  axisLabel: string;
  datumReference: string;
  shot: Shot | null;
  status: GeometryStatus;
  outcome: Verdict | null;
  /** True only when both sourced actualMm and limitMm came from Rust numeric Evidence. */
  isQuantitative: boolean;
  /** Published component dimension in mm (null when unpublished/unknown — never 0). */
  actualMm: number | null;
  /** Context-aware case/cooler limit in mm (null when unmodelled/unknown — never 0). */
  limitMm: number | null;
  /** Signed Rust delta (`actual - limit`; positive = limit exceeded). Never null-coerced. */
  deltaMm: number | null;
  disputed: boolean;
  demonstration: DemonstrationSpec | null;
  qualitativeSummary: string | null;
  notModelledNotice: NotModelledDisclosure | null;
}

export interface PlacementComponentState {
  component: Component | null;
  isEmpty: boolean;
  /** Published catalog millimeter dimensions actually declared for this component. */
  catalogDimsMm: Record<string, number | null>;
  worstStatus: GeometryStatus;
  /** True when one or more spatial rules carry `INSUFFICIENT_DATA`. */
  hasInsufficientData: boolean;
  /** True when at least one bay axis is explicitly `NOT_MODELLED`. */
  partiallyModelled: boolean;
  unmodelledAxes: Axis[];
  axes: PlacementAxisMeasurement[];
  qualitativeRules: PlacementAxisMeasurement[];
  notModelled: NotModelledDisclosure[];
}

export interface PlacementBayDescriptor {
  bayId: PlacementBayId;
  slot: Category;
  label: string;
  topologyLabel: string;
  illustrativeFraming: IllustrativeFramingMeta;
  installed: PlacementComponentState;
  preview: PlacementComponentState | null;
  hasActivePreview: boolean;
}

export interface PlacementModel {
  caseComponent: Component | null;
  topology: ChassisTopology;
  gpuOrientation: GpuOrientation;
  panelMode: PanelMode;
  usesRiser: boolean | null;
  caseEnvelope: CaseEnvelopeContext;
  installedVerdict: Verdict | null;
  previewVerdict: Verdict | null;
  previewSlot: Category | null;
  hasActivePreview: boolean;
  bays: Record<PlacementBayId, PlacementBayDescriptor>;
  orderedBays: PlacementBayDescriptor[];
}

export interface BuildPlacementModelInput {
  build: BuildState;
  partsById: ReadonlyMap<string, Component>;
  evaluation: BuildEvaluation | null;
  previewSlot?: Category | null;
  previewPart?: Component | null;
  previewEvaluation?: BuildEvaluation | null;
}

const STATUS_SEVERITY: Record<GeometryStatus, number> = {
  empty: 0,
  qualitative_ok: 1,
  validated_mm: 2,
  not_modelled: 3,
  tight_margin: 4,
  insufficient_data: 5,
  qualitative_blocked: 6,
  limit_exceeded_mm: 7,
};

function readSpecNumber(part: Component | null, key: string): number | null {
  if (!part) return null;
  const entries = part.specs[key];
  if (!entries || entries.length === 0) return null;
  const nums = entries.map((e) => e.value).filter((v): v is number => v !== null && Number.isFinite(v));
  if (nums.length === 0) return null;
  return Math.min(...nums);
}

function verdictToQuantitativeStatus(verdict: Verdict, delta: number | null): GeometryStatus {
  if (verdict === "INCOMPATIBLE" || (delta !== null && delta > 0)) {
    return "limit_exceeded_mm";
  }
  if (verdict === "INSUFFICIENT_DATA") {
    return "insufficient_data";
  }
  if (verdict === "COMPATIBLE_WITH_DISCLAIMERS") {
    return "tight_margin";
  }
  return "validated_mm";
}

function verdictToQualitativeStatus(verdict: Verdict): GeometryStatus {
  switch (verdict) {
    case "INCOMPATIBLE":
      return "qualitative_blocked";
    case "INSUFFICIENT_DATA":
      return "insufficient_data";
    case "COMPATIBLE_WITH_DISCLAIMERS":
      return "tight_margin";
    case "COMPATIBLE":
      return "qualitative_ok";
  }
}

function worstOfStatuses(statuses: GeometryStatus[], emptyFallback: GeometryStatus): GeometryStatus {
  if (statuses.length === 0) return emptyFallback;
  return statuses.reduce((worst, current) =>
    STATUS_SEVERITY[current] > STATUS_SEVERITY[worst] ? current : worst,
  );
}

function findRule(evaluation: BuildEvaluation | null, ruleId: string): RuleEvaluation | null {
  if (!evaluation) return null;
  return evaluation.rules.find((rule) => rule.rule_id === ruleId) ?? null;
}

function findDisclosure(
  evaluation: BuildEvaluation | null,
  scope: string,
): NotModelledDisclosure | null {
  if (!evaluation) return null;
  return evaluation.not_modelled.find((notice) => notice.scope === scope) ?? null;
}

function deriveTopology(casePart: Component | null): ChassisTopology {
  if (!casePart) return "unknown";
  const layout = casePart.attrs.layout?.toLowerCase() ?? "";
  if (layout.includes("sandwich")) return "sandwich_riser";
  const standardRiser = casePart.facts.standard_mount_requires_riser?.value ?? null;
  const verticalRiser = casePart.facts.vertical_mount_requires_riser?.value ?? null;
  if (standardRiser === true) return "sandwich_riser";
  if (standardRiser === false && verticalRiser === true) return "convertible_dual";
  if (standardRiser === false) return "standard_horizontal";
  return "unknown";
}

function gpuTopologyLabel(
  topology: ChassisTopology,
  orientation: GpuOrientation,
  envelope: CaseEnvelopeContext,
): string {
  if (orientation === "vertical") {
    return "Vertical GPU Riser Bay";
  }
  if (topology === "sandwich_riser" || envelope.standardRequiresRiser === true) {
    return "Sandwich Spine Riser GPU Bay";
  }
  if (topology === "convertible_dual" || topology === "standard_horizontal") {
    return "Horizontal Direct-Slot GPU Bay";
  }
  return "GPU Clearance Envelope";
}

function createQuantitativeAxis({
  ruleId,
  axis,
  datumReference,
  fallbackShot,
  component,
  evaluation,
  fallbackActualKey,
  fallbackLimitMm,
}: {
  ruleId: string;
  axis: Axis;
  datumReference: string;
  fallbackShot: Shot | null;
  component: Component | null;
  evaluation: BuildEvaluation | null;
  fallbackActualKey: string;
  fallbackLimitMm: number | null;
}): PlacementAxisMeasurement {
  const rule = findRule(evaluation, ruleId);
  const disclosure = findDisclosure(evaluation, ruleId);
  const conv = AXIS_CONVENTIONS[axis];

  if (!component) {
    return {
      ruleId,
      axis,
      axisLabel: conv.label,
      datumReference,
      shot: fallbackShot,
      status: "empty",
      outcome: null,
      isQuantitative: false,
      actualMm: null,
      limitMm: fallbackLimitMm,
      deltaMm: null,
      disputed: false,
      demonstration: null,
      qualitativeSummary: null,
      notModelledNotice: null,
    };
  }

  if (disclosure) {
    return {
      ruleId,
      axis,
      axisLabel: conv.label,
      datumReference,
      shot: fallbackShot,
      status: "not_modelled",
      outcome: null,
      isQuantitative: false,
      actualMm: readSpecNumber(component, fallbackActualKey),
      limitMm: null,
      deltaMm: null,
      disputed: false,
      demonstration: null,
      qualitativeSummary: disclosure.message,
      notModelledNotice: disclosure,
    };
  }

  if (!rule) {
    return {
      ruleId,
      axis,
      axisLabel: conv.label,
      datumReference,
      shot: fallbackShot,
      status: "insufficient_data",
      outcome: null,
      isQuantitative: false,
      actualMm: readSpecNumber(component, fallbackActualKey),
      limitMm: fallbackLimitMm,
      deltaMm: null,
      disputed: false,
      demonstration: null,
      qualitativeSummary: "Rule evaluation unavailable without companion case context.",
      notModelledNotice: null,
    };
  }

  const ev = rule.evidence;
  const demo = rule.demonstration;
  if (!ev) {
    return {
      ruleId,
      axis,
      axisLabel: conv.label,
      datumReference,
      shot: demo?.shot ?? fallbackShot,
      status: rule.outcome === "INSUFFICIENT_DATA" ? "insufficient_data" : verdictToQualitativeStatus(rule.outcome),
      outcome: rule.outcome,
      isQuantitative: false,
      actualMm: readSpecNumber(component, fallbackActualKey),
      limitMm: fallbackLimitMm,
      deltaMm: null,
      disputed: false,
      demonstration: demo ?? null,
      qualitativeSummary: rule.findings[0]?.message ?? null,
      notModelledNotice: null,
    };
  }

  return {
    ruleId,
    axis: demo?.axis ?? axis,
    axisLabel: conv.label,
    datumReference,
    shot: demo?.shot ?? fallbackShot,
    status: verdictToQuantitativeStatus(rule.outcome, ev.delta),
    outcome: rule.outcome,
    isQuantitative: true,
    actualMm: ev.actual,
    limitMm: ev.limit,
    deltaMm: ev.delta,
    disputed: ev.disputed,
    demonstration: demo ?? null,
    qualitativeSummary: rule.findings[0]?.message ?? null,
    notModelledNotice: null,
  };
}

function createQualitativeRule({
  ruleId,
  axis,
  datumReference,
  component,
  evaluation,
  fallbackActualKey,
  emptySummary,
}: {
  ruleId: string;
  axis: Axis;
  datumReference: string;
  component: Component | null;
  evaluation: BuildEvaluation | null;
  fallbackActualKey?: string;
  emptySummary: string;
}): PlacementAxisMeasurement {
  const rule = findRule(evaluation, ruleId);
  const conv = AXIS_CONVENTIONS[axis];
  const rawActual = fallbackActualKey ? readSpecNumber(component, fallbackActualKey) : null;

  if (!component) {
    return {
      ruleId,
      axis,
      axisLabel: conv.label,
      datumReference,
      shot: null,
      status: "empty",
      outcome: null,
      isQuantitative: false,
      actualMm: null,
      limitMm: null,
      deltaMm: null,
      disputed: false,
      demonstration: null,
      qualitativeSummary: emptySummary,
      notModelledNotice: null,
    };
  }

  if (!rule) {
    return {
      ruleId,
      axis,
      axisLabel: conv.label,
      datumReference,
      shot: null,
      status: "insufficient_data",
      outcome: null,
      isQuantitative: false,
      actualMm: rawActual,
      limitMm: null,
      deltaMm: null,
      disputed: false,
      demonstration: null,
      qualitativeSummary: emptySummary,
      notModelledNotice: null,
    };
  }

  // If the Rust engine produced numeric evidence (e.g. finite RAM height limit), preserve it.
  if (rule.evidence) {
    return {
      ruleId,
      axis: rule.demonstration?.axis ?? axis,
      axisLabel: conv.label,
      datumReference,
      shot: rule.demonstration?.shot ?? null,
      status: verdictToQuantitativeStatus(rule.outcome, rule.evidence.delta),
      outcome: rule.outcome,
      isQuantitative: true,
      actualMm: rule.evidence.actual,
      limitMm: rule.evidence.limit,
      deltaMm: rule.evidence.delta,
      disputed: rule.evidence.disputed,
      demonstration: rule.demonstration ?? null,
      qualitativeSummary: rule.findings[0]?.message ?? null,
      notModelledNotice: null,
    };
  }

  return {
    ruleId,
    axis,
    axisLabel: conv.label,
    datumReference,
    shot: rule.demonstration?.shot ?? null,
    status: verdictToQualitativeStatus(rule.outcome),
    outcome: rule.outcome,
    isQuantitative: false,
    actualMm: rawActual,
    limitMm: null,
    deltaMm: null,
    disputed: false,
    demonstration: null,
    qualitativeSummary: rule.findings[0]?.message ?? null,
    notModelledNotice: null,
  };
}

function summarizeComponentState(
  component: Component | null,
  catalogDimsMm: Record<string, number | null>,
  axes: PlacementAxisMeasurement[],
  qualitativeRules: PlacementAxisMeasurement[],
): PlacementComponentState {
  if (!component) {
    return {
      component: null,
      isEmpty: true,
      catalogDimsMm,
      worstStatus: "empty",
      hasInsufficientData: false,
      partiallyModelled: false,
      unmodelledAxes: [],
      axes,
      qualitativeRules,
      notModelled: [],
    };
  }

  const allMeasurements = [...axes, ...qualitativeRules];
  const notModelled = axes
    .map((a) => a.notModelledNotice)
    .filter((notice): notice is NotModelledDisclosure => notice !== null);
  const unmodelledAxes = axes.filter((a) => a.status === "not_modelled").map((a) => a.axis);
  const statuses = allMeasurements.map((m) => m.status).filter((s) => s !== "empty");

  return {
    component,
    isEmpty: false,
    catalogDimsMm,
    worstStatus: worstOfStatuses(statuses, "validated_mm"),
    hasInsufficientData: allMeasurements.some((m) => m.status === "insufficient_data"),
    partiallyModelled: unmodelledAxes.length > 0,
    unmodelledAxes,
    axes,
    qualitativeRules,
    notModelled,
  };
}

function buildGpuState(
  gpuPart: Component | null,
  evaluation: BuildEvaluation | null,
  envelope: CaseEnvelopeContext,
): PlacementComponentState {
  const catalogDimsMm: Record<string, number | null> = {
    length_mm: readSpecNumber(gpuPart, "length_mm"),
    height_mm: readSpecNumber(gpuPart, "height_mm"),
    thickness_mm: readSpecNumber(gpuPart, "thickness_mm"),
  };

  const axes: PlacementAxisMeasurement[] = [
    createQuantitativeAxis({
      ruleId: "gpu_length",
      axis: "z",
      datumReference: "Rear PCIe bracket datum (Z = 0) -> GPU length ceiling",
      fallbackShot: "gpu_length",
      component: gpuPart,
      evaluation,
      fallbackActualKey: "length_mm",
      fallbackLimitMm: envelope.gpuMaxLengthMm,
    }),
    createQuantitativeAxis({
      ruleId: "gpu_height",
      axis: "y",
      datumReference: "PCIe slot baseline datum (Y = 0) -> GPU height ceiling",
      fallbackShot: "gpu_thickness",
      component: gpuPart,
      evaluation,
      fallbackActualKey: "height_mm",
      fallbackLimitMm: envelope.gpuMaxHeightMm,
    }),
    createQuantitativeAxis({
      ruleId: "gpu_thickness",
      axis: "x",
      datumReference: "PCIe slot plane datum (X = 0) -> GPU thickness ceiling",
      fallbackShot: "gpu_thickness",
      component: gpuPart,
      evaluation,
      fallbackActualKey: "thickness_mm",
      fallbackLimitMm: envelope.gpuMaxThicknessMm,
    }),
  ];

  const riserRule = createQualitativeRule({
    ruleId: "riser_generation",
    axis: "z",
    datumReference: "Electrical PCIe topology link (non-dimensional)",
    component: gpuPart,
    evaluation,
    emptySummary: "Install a GPU to evaluate riser generation compatibility.",
  });

  const qualitativeRules = findRule(evaluation, "riser_generation") ? [riserRule] : [];

  return summarizeComponentState(gpuPart, catalogDimsMm, axes, qualitativeRules);
}

function buildCoolerState(
  coolerPart: Component | null,
  evaluation: BuildEvaluation | null,
  envelope: CaseEnvelopeContext,
): PlacementComponentState {
  const catalogDimsMm: Record<string, number | null> = {
    height_mm: readSpecNumber(coolerPart, "height_mm"),
    width_mm: readSpecNumber(coolerPart, "width_mm"),
  };

  const axes: PlacementAxisMeasurement[] = [
    createQuantitativeAxis({
      ruleId: "cooler_height",
      axis: "y",
      datumReference: `CPU socket IHS crown (Y = 0) -> ${envelope.coolerLimitLabel}`,
      fallbackShot: "cooler_height",
      component: coolerPart,
      evaluation,
      fallbackActualKey: "height_mm",
      fallbackLimitMm: envelope.coolerLimitMm,
    }),
  ];

  const qualitativeRules: PlacementAxisMeasurement[] = [
    createQualitativeRule({
      ruleId: "cooler_socket",
      axis: "x",
      datumReference: "Mounting bracket kit compatibility (categorical)",
      component: coolerPart,
      evaluation,
      emptySummary: "Install CPU and cooler to verify bracket mounting support.",
    }),
  ];

  if (findRule(evaluation, "ram_clearance")) {
    qualitativeRules.push(
      createQualitativeRule({
        ruleId: "ram_clearance",
        axis: "y",
        datumReference: "Cooler fin overhang relative to DIMM bay (categorical unless mm overhang exists)",
        component: coolerPart,
        evaluation,
        emptySummary: "Install memory and cooler to inspect overhang clearance.",
      }),
    );
  }

  return summarizeComponentState(coolerPart, catalogDimsMm, axes, qualitativeRules);
}

function buildPsuState(
  psuPart: Component | null,
  evaluation: BuildEvaluation | null,
  envelope: CaseEnvelopeContext,
): PlacementComponentState {
  const catalogDimsMm: Record<string, number | null> = {
    length_mm: readSpecNumber(psuPart, "length_mm"),
    wattage_w: readSpecNumber(psuPart, "wattage_w"),
  };

  const axes: PlacementAxisMeasurement[] = [
    createQuantitativeAxis({
      ruleId: "psu_length",
      axis: "z",
      datumReference: "PSU mounting bracket datum (Z = 0) -> PSU bay length ceiling",
      fallbackShot: "psu_bay",
      component: psuPart,
      evaluation,
      fallbackActualKey: "length_mm",
      fallbackLimitMm: envelope.psuMaxLengthMm,
    }),
  ];

  const qualitativeRules: PlacementAxisMeasurement[] = [
    createQualitativeRule({
      ruleId: "psu_form_factor",
      axis: "x",
      datumReference: "PSU chassis mounting form factor (SFX / SFX-L / ATX)",
      component: psuPart,
      evaluation,
      emptySummary: "Install a PSU to verify form-factor bracket compatibility.",
    }),
  ];

  return summarizeComponentState(psuPart, catalogDimsMm, axes, qualitativeRules);
}

function buildMotherboardState(
  mbPart: Component | null,
  evaluation: BuildEvaluation | null,
): PlacementComponentState {
  // Catalog intentionally records motherboard form_factor/socket categorically without LxW mm bounds.
  const catalogDimsMm: Record<string, number | null> = {};

  const qualitativeRules: PlacementAxisMeasurement[] = [
    createQualitativeRule({
      ruleId: "mb_form_factor",
      axis: "x",
      datumReference: "Motherboard tray standoff compatibility (categorical)",
      component: mbPart,
      evaluation,
      emptySummary: "Install a motherboard to verify tray form-factor support.",
    }),
    createQualitativeRule({
      ruleId: "cpu_socket",
      axis: "x",
      datumReference: "Motherboard socket match against installed CPU (categorical)",
      component: mbPart,
      evaluation,
      emptySummary: "Install a CPU and motherboard to verify socket compatibility.",
    }),
  ];

  if (findRule(evaluation, "riser_generation")) {
    qualitativeRules.push(
      createQualitativeRule({
        ruleId: "riser_generation",
        axis: "z",
        datumReference: "PCIe link negotiation & BIOS downgrade capability (categorical)",
        component: mbPart,
        evaluation,
        emptySummary: "Riser link check runs when a riser mount applies.",
      }),
    );
  }

  return summarizeComponentState(mbPart, catalogDimsMm, [], qualitativeRules);
}

function buildMemoryState(
  memPart: Component | null,
  evaluation: BuildEvaluation | null,
): PlacementComponentState {
  const catalogDimsMm: Record<string, number | null> = {
    height_mm: readSpecNumber(memPart, "height_mm"),
  };

  const ramRule = findRule(evaluation, "ram_clearance");
  const isNumericOverhang = Boolean(ramRule?.evidence);

  const ramMeasurement = createQualitativeRule({
    ruleId: "ram_clearance",
    axis: "y",
    datumReference: "DIMM module height vs cooler overhang policy",
    component: memPart,
    evaluation,
    fallbackActualKey: "height_mm",
    emptySummary: "Cooler is not installed or DIMM clearance cannot be verified quantitatively.",
  });

  // Only treat ram_clearance as a quantitative dimensional axis when Rust supplies numeric Evidence.
  const axes = isNumericOverhang ? [ramMeasurement] : [];
  const qualitativeRules = isNumericOverhang ? [] : [ramMeasurement];

  return summarizeComponentState(memPart, catalogDimsMm, axes, qualitativeRules);
}

function framingMeta(note: string): IllustrativeFramingMeta {
  return {
    exteriorGeometryIsIllustrative: true,
    inventedCoordinates: false,
    multiAxisClaimedAs3DCollision: false,
    framingNote: note,
  };
}

/**
 * Pure M4.4a placement model factory.
 * Consumes canonical Rust `BuildState`, `BuildEvaluation`, and optional preview
 * state without mutating inputs or inventing unverified geometry.
 */
export function buildPlacementModel({
  build,
  partsById,
  evaluation,
  previewSlot = null,
  previewPart = null,
  previewEvaluation = null,
}: BuildPlacementModelInput): PlacementModel {
  const caseComponent = build.case ? (partsById.get(build.case) ?? null) : null;
  const gpuComponent = build.gpu ? (partsById.get(build.gpu) ?? null) : null;
  const coolerComponent = build.cooler ? (partsById.get(build.cooler) ?? null) : null;
  const psuComponent = build.psu ? (partsById.get(build.psu) ?? null) : null;
  const mbComponent = build.motherboard ? (partsById.get(build.motherboard) ?? null) : null;
  const memComponent = build.memory ? (partsById.get(build.memory) ?? null) : null;

  const gpuOrientation: GpuOrientation = build.gpu_orientation ?? "horizontal";
  const panelMode: PanelMode = build.panel_mode ?? "steel";
  const usesRiser = build.uses_riser ?? null;
  const topology = deriveTopology(caseComponent);
  const caseEnvelope = readCaseEnvelopeContext(caseComponent, panelMode, gpuOrientation);

  const hasPreview = Boolean(
    previewSlot && previewPart && previewEvaluation && (build[previewSlot] ?? null) !== previewPart.id,
  );
  const effectivePreviewEnvelope =
    hasPreview && previewSlot === "case"
      ? readCaseEnvelopeContext(previewPart, panelMode, gpuOrientation)
      : caseEnvelope;

  const gpuPreview =
    hasPreview && previewSlot === "gpu"
      ? buildGpuState(previewPart, previewEvaluation, caseEnvelope)
      : hasPreview && previewSlot === "case"
        ? buildGpuState(gpuComponent, previewEvaluation, effectivePreviewEnvelope)
        : null;

  const coolerPreview =
    hasPreview && previewSlot === "cooler"
      ? buildCoolerState(previewPart, previewEvaluation, caseEnvelope)
      : hasPreview && previewSlot === "case"
        ? buildCoolerState(coolerComponent, previewEvaluation, effectivePreviewEnvelope)
        : null;

  const psuPreview =
    hasPreview && previewSlot === "psu"
      ? buildPsuState(previewPart, previewEvaluation, caseEnvelope)
      : hasPreview && previewSlot === "case"
        ? buildPsuState(psuComponent, previewEvaluation, effectivePreviewEnvelope)
        : null;

  const mbPreview =
    hasPreview && (previewSlot === "motherboard" || previewSlot === "cpu" || previewSlot === "case")
      ? buildMotherboardState(
          previewSlot === "motherboard" ? previewPart : mbComponent,
          previewEvaluation,
        )
      : null;

  const memPreview =
    hasPreview && (previewSlot === "memory" || previewSlot === "cooler")
      ? buildMemoryState(
          previewSlot === "memory" ? previewPart : memComponent,
          previewEvaluation,
        )
      : null;

  const bays: Record<PlacementBayId, PlacementBayDescriptor> = {
    gpu_bay: {
      bayId: "gpu_bay",
      slot: "gpu",
      label: "GPU Bay",
      topologyLabel: gpuTopologyLabel(topology, gpuOrientation, caseEnvelope),
      illustrativeFraming: framingMeta(
        "GPU bay silhouette and rear PCIe datum are illustrative; clearance checks reflect 1D Rust evidence per modelled axis.",
      ),
      installed: buildGpuState(gpuComponent, evaluation, caseEnvelope),
      preview: gpuPreview,
      hasActivePreview: Boolean(gpuPreview),
    },
    cooler_bay: {
      bayId: "cooler_bay",
      slot: "cooler",
      label: "Cooler Bay",
      topologyLabel: `Cooler Tower Envelope · ${caseEnvelope.coolerLimitLabel}`,
      illustrativeFraming: framingMeta(
        "Socket center and tray enclosure framing are illustrative; Z-axis overhang beyond height_mm and bracket width is evaluated categorically.",
      ),
      installed: buildCoolerState(coolerComponent, evaluation, caseEnvelope),
      preview: coolerPreview,
      hasActivePreview: Boolean(coolerPreview),
    },
    psu_bay: {
      bayId: "psu_bay",
      slot: "psu",
      label: "PSU Bay",
      topologyLabel: "Power Supply Length & Bracket Bay",
      illustrativeFraming: framingMeta(
        "PSU shroud and modular cable room are illustrative; only published PSU length limits (psu_max_length_mm) and form factor are verified.",
      ),
      installed: buildPsuState(psuComponent, evaluation, caseEnvelope),
      preview: psuPreview,
      hasActivePreview: Boolean(psuPreview),
    },
    motherboard_bay: {
      bayId: "motherboard_bay",
      slot: "motherboard",
      label: "Motherboard Bay",
      topologyLabel: "Motherboard Standoff & Interface Tray",
      illustrativeFraming: framingMeta(
        "Board outline is illustrative; catalog validates form factor, socket, and riser downgrade support categorically without PCB L×W coordinates.",
      ),
      installed: buildMotherboardState(mbComponent, evaluation),
      preview: mbPreview,
      hasActivePreview: Boolean(mbPreview),
    },
    memory_bay: {
      bayId: "memory_bay",
      slot: "memory",
      label: "Memory Bay",
      topologyLabel: "DIMM Clearance Zone",
      illustrativeFraming: framingMeta(
        "DIMM position is illustrative; clearance remains qualitative whenever cooler overhang is non-numeric ('full') or absent.",
      ),
      installed: buildMemoryState(memComponent, evaluation),
      preview: memPreview,
      hasActivePreview: Boolean(memPreview),
    },
  };

  return {
    caseComponent,
    topology,
    gpuOrientation,
    panelMode,
    usesRiser,
    caseEnvelope,
    installedVerdict: evaluation?.verdict ?? null,
    previewVerdict: hasPreview ? (previewEvaluation?.verdict ?? null) : null,
    previewSlot: hasPreview ? previewSlot : null,
    hasActivePreview: hasPreview,
    bays,
    orderedBays: [
      bays.gpu_bay,
      bays.cooler_bay,
      bays.psu_bay,
      bays.memory_bay,
      bays.motherboard_bay,
    ],
  };
}
