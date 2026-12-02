import type { Axis } from "@/core/generated/Axis";
import type { Category } from "@/core/generated/Category";
import type { Component } from "@/core/generated/Component";
import type { Confidence } from "@/core/generated/Confidence";
import type { DemonstrationSpec } from "@/core/generated/DemonstrationSpec";
import type { NotModelledDisclosure } from "@/core/generated/NotModelledDisclosure";
import type { SourceKind } from "@/core/generated/SourceKind";
import type { Spec } from "@/core/generated/Spec";
import type { VerificationStatus } from "@/core/generated/VerificationStatus";
import type { Verdict } from "@/core/generated/Verdict";

import type {
  GeometryStatus,
  PlacementAxisMeasurement,
  PlacementBayDescriptor,
  PlacementBayId,
  PlacementComponentState,
  PlacementModel,
} from "./placementModel";

/**
 * M4.4b — Orthographic Clearance & Measurement Mapping.
 *
 * Pure TypeScript projection and instrumentation geometry layer converting M4.4a
 * `PlacementModel` descriptors, Rust `Evidence`, `DemonstrationSpec`, catalog
 * `Provenance`, and `NOT_MODELLED` disclosures into drawable projection primitives.
 *
 * Strictly preserves:
 * - One uniform scale per view: `scale = min(availW / physW, availH / physH)`
 * - Rust signed delta convention: `delta = actual - limit` (+ = limit exceeded)
 * - Disputed, estimated, derived, and unknown provenance without upgrading trust
 * - Qualitative RAM / structural findings separate from mm bars
 * - Preview overlays strictly separate from installed baseline
 */

export const PROJECTION_TOLERANCE_PX = 1e-6;
export const DEFAULT_DEGENERATE_SPAN_MM = 100;

export type OrthographicViewId = "front" | "side" | "top";
export type ProofViewportPreset = "desktop" | "tablet" | "mobile";

export interface ProofViewportBox {
  width: number;
  height: number;
  padding: number;
}

export const PROOF_VIEWPORTS: Record<ProofViewportPreset, ProofViewportBox> = {
  desktop: { width: 720, height: 420, padding: 36 },
  tablet: { width: 640, height: 380, padding: 32 },
  mobile: { width: 344, height: 260, padding: 24 },
} as const;

export interface MillimetreWindow {
  minU: number;
  maxU: number;
  minV: number;
  maxV: number;
}

export interface UniformProjection {
  readonly view: OrthographicViewId;
  readonly viewport: ProofViewportBox;
  readonly windowMm: MillimetreWindow;
  /** Pixels per millimetre, uniform across U and V axes. */
  readonly scale: number;
  readonly originPx: { x: number; y: number };
  readonly isDegenerateInput: boolean;
  uPx(mm: number): number;
  vPx(mm: number): number;
  lengthPx(mm: number): number;
}

export interface SpecClaimRecord {
  valueMm: number | null;
  confidence: Confidence;
  verification: VerificationStatus;
  sourceUrl: string | null;
  sourceKind: SourceKind;
  lastChecked: string;
  note: string | null;
}

export interface MeasurementProvenance {
  ruleId: string;
  /** Authoritative dispute flag computed by the Rust engine (`Evidence.disputed`). */
  engineDisputed: boolean;
  /** True when multiple claims for the case clearance key disagree on value. */
  caseDisputed: boolean;
  /** True when multiple claims for the part measurement key disagree on value. */
  partDisputed: boolean;
  /** Combined dispute indicator (`engineDisputed || caseDisputed || partDisputed`). */
  disputed: boolean;
  caseSpecKey: string | null;
  caseConfidence: Confidence | null;
  caseVerification: VerificationStatus | null;
  caseClaims: SpecClaimRecord[];
  partSpecKey: string | null;
  partConfidence: Confidence | null;
  partVerification: VerificationStatus | null;
  partClaims: SpecClaimRecord[];
  /** Conservatively tracks the weakest non-empty claim confidence across case and part; independent of `disputed`. */
  aggregateConfidence: Confidence | null;
  aggregateVerification: VerificationStatus | null;
}

export type ProofLineStyle =
  | "solid"
  | "long_dash"
  | "double_dashed"
  | "dotted_leader"
  | "dashed_boundary"
  | "dashed_outline";

export type ProofMarkerKind =
  | "filled_arrows"
  | "warning_ticks"
  | "overshoot_bracket"
  | "dual_claim_ticks"
  | "question_mark"
  | "limit_only"
  | "none";

export type ProofHatchKind = "none" | "overshoot_diagonal" | "not_modelled_diagonal";

export interface ProofVisualStyle {
  lineStyle: ProofLineStyle;
  markerKind: ProofMarkerKind;
  hatchKind: ProofHatchKind;
  disputedFlag: boolean;
  /** Semantic non-color status text explaining line geometry directly. */
  statusBadge: string;
  excessCaption: string;
}

export interface ProjectedSpanSegment {
  startPx: number;
  endPx: number;
  lengthPx: number;
}

export interface ProjectedDimension {
  bayId: PlacementBayId;
  slot: Category;
  componentId: string | null;
  componentRole: "installed" | "preview";
  ruleId: string;
  axis: Axis;
  axisRoleInView: "u" | "v";
  datumReference: string;
  status: GeometryStatus;
  outcome: Verdict | null;
  isQuantitative: boolean;
  actualMm: number | null;
  limitMm: number | null;
  deltaMm: number | null;
  datumPx: number;
  actualPx: number | null;
  limitPx: number | null;
  /** Matches `scale * evidence.delta` when quantitative. */
  deltaPx: number | null;
  bodyWithinLimitPx: ProjectedSpanSegment | null;
  overshootSegmentPx: ProjectedSpanSegment | null;
  spareGapSegmentPx: ProjectedSpanSegment | null;
  demonstration: DemonstrationSpec | null;
  provenance: MeasurementProvenance;
  visualStyle: ProofVisualStyle;
}

export interface ProjectedUnmodelledBand {
  bayId: PlacementBayId;
  slot: Category;
  axis: Axis;
  scope: string;
  message: string;
  hatchKind: "not_modelled_diagonal";
  lineStyle: "dashed_boundary";
  showsPassingIndicator: false;
}

export interface QualitativeProofCallout {
  bayId: PlacementBayId;
  slot: Category;
  ruleId: string;
  status: GeometryStatus;
  outcome: Verdict | null;
  summary: string;
  isQuantitative: false;
  provenance: MeasurementProvenance;
}

export interface PreviewDeltaComparison {
  view: OrthographicViewId;
  bayId: PlacementBayId;
  slot: Category;
  ruleId: string;
  axis: Axis;
  installedComponentId: string | null;
  previewComponentId: string | null;
  installedStatus: GeometryStatus;
  previewStatus: GeometryStatus;
  comparable: boolean;
  nonComparableReason: string | null;
  installedActualMm: number | null;
  previewActualMm: number | null;
  actualDeltaMm: number | null;
  actualDeltaPx: number | null;
  installedLimitMm: number | null;
  previewLimitMm: number | null;
  limitDeltaMm: number | null;
  installedDeltaMm: number | null;
  previewDeltaMm: number | null;
  clearanceDeltaMm: number | null;
  clearanceDeltaPx: number | null;
}

export interface OrthographicViewSheet {
  view: OrthographicViewId;
  title: string;
  uAxis: Axis;
  vAxis: Axis;
  projection: UniformProjection;
  installedDimensions: ProjectedDimension[];
  previewDimensions: ProjectedDimension[];
  unmodelledBands: ProjectedUnmodelledBand[];
  qualitativeCallouts: QualitativeProofCallout[];
  comparisons: PreviewDeltaComparison[];
}

export interface OrthographicProofSheet {
  viewport: ProofViewportBox;
  hasActivePreview: boolean;
  previewSlot: Category | null;
  views: Record<OrthographicViewId, OrthographicViewSheet>;
  comparisons: PreviewDeltaComparison[];
  unmodelledSummary: NotModelledDisclosure[];
  qualitativeSummary: QualitativeProofCallout[];
  limitations: string[];
}

const CONFIDENCE_TRUST_RANK: Record<Confidence, number> = {
  unknown: 0,
  estimated: 1,
  derived: 2,
  verified: 3,
  manufacturer: 4,
};

const VERIFICATION_TRUST_RANK: Record<VerificationStatus, number> = {
  unverified: 0,
  source_accessed: 1,
  cross_checked: 2,
};

function weakestConfidence(list: Confidence[]): Confidence | null {
  if (list.length === 0) return null;
  return list.reduce((min, item) =>
    CONFIDENCE_TRUST_RANK[item] < CONFIDENCE_TRUST_RANK[min] ? item : min,
  );
}

function weakestVerification(list: VerificationStatus[]): VerificationStatus | null {
  if (list.length === 0) return null;
  return list.reduce((min, item) =>
    VERIFICATION_TRUST_RANK[item] < VERIFICATION_TRUST_RANK[min] ? item : min,
  );
}

/**
 * Calculates a uniform millimetre-to-pixel projection for an orthographic view.
 * Guarantees equal scaling across both axes and clamps degenerate inputs cleanly
 * without returning NaN, Infinity, or non-positive scales.
 */
export function createUniformProjection(
  view: OrthographicViewId,
  rawWindow: MillimetreWindow,
  rawViewport: ProofViewportBox,
): UniformProjection {
  let degenerate = false;

  const width =
    Number.isFinite(rawViewport.width) && rawViewport.width > 0
      ? rawViewport.width
      : PROOF_VIEWPORTS.desktop.width;
  const height =
    Number.isFinite(rawViewport.height) && rawViewport.height > 0
      ? rawViewport.height
      : PROOF_VIEWPORTS.desktop.height;

  if (width !== rawViewport.width || height !== rawViewport.height) {
    degenerate = true;
  }

  const maxPad = Math.max(0, Math.min(width, height) / 2 - 1);
  const padding = Number.isFinite(rawViewport.padding)
    ? Math.max(0, Math.min(rawViewport.padding, maxPad))
    : Math.min(24, maxPad);

  if (!Number.isFinite(rawViewport.padding) || rawViewport.padding < 0 || rawViewport.padding > maxPad) {
    degenerate = true;
  }

  let minU = Number.isFinite(rawWindow.minU) ? rawWindow.minU : 0;
  let maxU = Number.isFinite(rawWindow.maxU) ? rawWindow.maxU : DEFAULT_DEGENERATE_SPAN_MM;
  let minV = Number.isFinite(rawWindow.minV) ? rawWindow.minV : 0;
  let maxV = Number.isFinite(rawWindow.maxV) ? rawWindow.maxV : DEFAULT_DEGENERATE_SPAN_MM;

  if (maxU <= minU) {
    minU = 0;
    maxU = DEFAULT_DEGENERATE_SPAN_MM;
    degenerate = true;
  }
  if (maxV <= minV) {
    minV = 0;
    maxV = DEFAULT_DEGENERATE_SPAN_MM;
    degenerate = true;
  }

  const physW = maxU - minU;
  const physH = maxV - minV;
  const availW = Math.max(1, width - padding * 2);
  const availH = Math.max(1, height - padding * 2);

  const scale = Math.min(availW / physW, availH / physH);
  const ox = padding + (availW - physW * scale) / 2;
  const oy = padding + (availH - physH * scale) / 2;

  return {
    view,
    viewport: { width, height, padding },
    windowMm: { minU, maxU, minV, maxV },
    scale,
    originPx: { x: ox, y: oy },
    isDegenerateInput: degenerate,
    uPx(mm: number): number {
      return ox + (mm - minU) * scale;
    },
    vPx(mm: number): number {
      return oy + (maxV - mm) * scale;
    },
    lengthPx(mm: number): number {
      return mm * scale;
    },
  };
}

function toClaimRecords(specs: Spec[] | undefined): SpecClaimRecord[] {
  if (!specs || specs.length === 0) return [];
  return specs.map((spec) => ({
    valueMm: spec.value ?? null,
    confidence: spec.provenance.confidence,
    verification: spec.provenance.verification,
    sourceUrl: spec.provenance.source_url ?? null,
    sourceKind: spec.provenance.source_kind,
    lastChecked: spec.provenance.last_checked,
    note: spec.provenance.note ?? null,
  }));
}

function specKeysForRule(
  ruleId: string,
  casePart: Component | null,
  model: PlacementModel,
): { caseKey: string | null; partKey: string | null } {
  switch (ruleId) {
    case "gpu_length":
      return { caseKey: "gpu_max_length_mm", partKey: "length_mm" };
    case "gpu_height":
      return { caseKey: "gpu_max_height_mm", partKey: "height_mm" };
    case "gpu_thickness":
      return { caseKey: "gpu_max_thickness_mm", partKey: "thickness_mm" };
    case "cooler_height": {
      let caseKey = "cooler_max_height_mm";
      if (model.gpuOrientation === "vertical" && casePart?.specs.cooler_max_height_vertical_gpu_mm) {
        caseKey = "cooler_max_height_vertical_gpu_mm";
      } else if (model.panelMode === "tempered_glass" && casePart?.specs.cooler_max_height_glass_mm) {
        caseKey = "cooler_max_height_glass_mm";
      }
      return { caseKey, partKey: "height_mm" };
    }
    case "psu_length":
      return { caseKey: "psu_max_length_mm", partKey: "length_mm" };
    case "ram_clearance":
      return { caseKey: null, partKey: "height_mm" };
    default:
      return { caseKey: null, partKey: null };
  }
}

/**
 * True only when multiple claims for the SAME component/case specification key
 * genuinely disagree (distinct numeric values, or published vs null). Two agreeing
 * claims for the same property, or two independent specs (GPU length vs Case limit),
 * never count as a dispute.
 */
function hasConflictingClaims(claims: SpecClaimRecord[]): boolean {
  if (claims.length <= 1) return false;
  const distinctNumbers = new Set(
    claims.map((c) => c.valueMm).filter((v): v is number => v !== null && Number.isFinite(v)),
  );
  const hasNull = claims.some((c) => c.valueMm === null);
  return distinctNumbers.size > 1 || (distinctNumbers.size >= 1 && hasNull);
}

function extractProvenance(
  measurement: PlacementAxisMeasurement,
  casePart: Component | null,
  partComponent: Component | null,
  model: PlacementModel,
): MeasurementProvenance {
  const { caseKey, partKey } = specKeysForRule(measurement.ruleId, casePart, model);
  const caseClaims = caseKey ? toClaimRecords(casePart?.specs[caseKey]) : [];
  const partClaims = partKey ? toClaimRecords(partComponent?.specs[partKey]) : [];

  const caseConfs = caseClaims.map((c) => c.confidence);
  const partConfs = partClaims.map((c) => c.confidence);
  const caseVerifs = caseClaims.map((c) => c.verification);
  const partVerifs = partClaims.map((c) => c.verification);

  const engineDisputed = measurement.disputed;
  const caseDisputed = hasConflictingClaims(caseClaims);
  const partDisputed = hasConflictingClaims(partClaims);
  const disputed = engineDisputed || caseDisputed || partDisputed;

  return {
    ruleId: measurement.ruleId,
    engineDisputed,
    caseDisputed,
    partDisputed,
    disputed,
    caseSpecKey: caseKey,
    caseConfidence: weakestConfidence(caseConfs),
    caseVerification: weakestVerification(caseVerifs),
    caseClaims,
    partSpecKey: partKey,
    partConfidence: weakestConfidence(partConfs),
    partVerification: weakestVerification(partVerifs),
    partClaims,
    aggregateConfidence: weakestConfidence([...caseConfs, ...partConfs]),
    aggregateVerification: weakestVerification([...caseVerifs, ...partVerifs]),
  };
}

function visualStyleForMeasurement(
  measurement: PlacementAxisMeasurement,
  provenance: MeasurementProvenance,
): ProofVisualStyle {
  const delta = measurement.deltaMm;
  const disputedFlag = provenance.disputed;

  if (measurement.status === "empty") {
    return {
      lineStyle: "dashed_outline",
      markerKind: measurement.limitMm != null ? "limit_only" : "none",
      hatchKind: "none",
      disputedFlag,
      statusBadge: "EMPTY BAY",
      excessCaption:
        measurement.limitMm != null
          ? `Ceiling ${measurement.limitMm.toFixed(0)} mm (no component installed)`
          : "Empty bay",
    };
  }

  if (measurement.status === "not_modelled") {
    return {
      lineStyle: "dashed_boundary",
      markerKind: "none",
      hatchKind: "not_modelled_diagonal",
      disputedFlag: false,
      statusBadge: "NOT MODELLED",
      excessCaption: measurement.notModelledNotice?.message ?? "Axis not modelled in mm",
    };
  }

  if (measurement.status === "insufficient_data") {
    return {
      lineStyle: "dotted_leader",
      markerKind: "question_mark",
      hatchKind: "none",
      disputedFlag,
      statusBadge: "INSUFFICIENT DATA",
      excessCaption: "Unpublished measurement (?) — no verification bar fabricated",
    };
  }

  if (measurement.status === "limit_exceeded_mm") {
    const excess = delta != null ? Math.abs(delta).toFixed(0) : "?";
    return {
      lineStyle: disputedFlag ? "double_dashed" : "solid",
      markerKind: "overshoot_bracket",
      hatchKind: "overshoot_diagonal",
      disputedFlag,
      statusBadge: disputedFlag ? "LIMIT EXCEEDED · DISPUTED" : "LIMIT EXCEEDED (1D)",
      excessCaption: `+${excess} mm over ${measurement.axis.toUpperCase()} limit (1D limit exceedance)`,
    };
  }

  if (measurement.status === "tight_margin") {
    const remaining = delta != null ? Math.abs(delta).toFixed(0) : "?";
    return {
      lineStyle: disputedFlag ? "double_dashed" : "long_dash",
      markerKind: disputedFlag ? "dual_claim_ticks" : "warning_ticks",
      hatchKind: "none",
      disputedFlag,
      statusBadge: disputedFlag ? "TIGHT MARGIN · DISPUTED" : "TIGHT MARGIN · DISCLAIMER",
      excessCaption: `${remaining} mm margin remaining`,
    };
  }

  if (disputedFlag) {
    const spare = delta != null ? Math.abs(delta).toFixed(0) : "?";
    return {
      lineStyle: "double_dashed",
      markerKind: "dual_claim_ticks",
      hatchKind: "none",
      disputedFlag: true,
      statusBadge: "DISPUTED CLAIMS",
      excessCaption: `${spare} mm apparent margin under competing source claims`,
    };
  }

  if (measurement.status === "qualitative_ok" || measurement.status === "qualitative_blocked") {
    return {
      lineStyle: measurement.status === "qualitative_blocked" ? "long_dash" : "solid",
      markerKind: "none",
      hatchKind: "none",
      disputedFlag: false,
      statusBadge: measurement.status === "qualitative_blocked" ? "CATEGORICAL MISMATCH" : "QUALITATIVE PASS",
      excessCaption: measurement.qualitativeSummary ?? "",
    };
  }

  const spare = delta != null ? Math.abs(delta).toFixed(0) : "?";
  const confPrefix =
    provenance.aggregateConfidence === "estimated"
      ? "ESTIMATED · "
      : provenance.aggregateConfidence === "derived"
        ? "DERIVED · "
        : "";
  return {
    lineStyle: provenance.aggregateConfidence === "estimated" ? "long_dash" : "solid",
    markerKind: "filled_arrows",
    hatchKind: "none",
    disputedFlag: false,
    statusBadge: `${confPrefix}VERIFIED CLEARANCE`,
    excessCaption: `${spare} mm clearance spare`,
  };
}

function projectMeasurement(
  measurement: PlacementAxisMeasurement,
  bayId: PlacementBayId,
  slot: Category,
  component: Component | null,
  casePart: Component | null,
  role: "installed" | "preview",
  uAxis: Axis,
  projection: UniformProjection,
  model: PlacementModel,
): ProjectedDimension {
  const provenance = extractProvenance(measurement, casePart, component, model);
  const visualStyle = visualStyleForMeasurement(measurement, provenance);
  const axisRoleInView: "u" | "v" = measurement.axis === uAxis ? "u" : "v";
  const projectCoord = axisRoleInView === "u" ? projection.uPx : projection.vPx;

  const datumPx = projectCoord(0);

  if (
    !measurement.isQuantitative ||
    measurement.actualMm === null ||
    measurement.limitMm === null ||
    measurement.deltaMm === null
  ) {
    return {
      bayId,
      slot,
      componentId: component?.id ?? null,
      componentRole: role,
      ruleId: measurement.ruleId,
      axis: measurement.axis,
      axisRoleInView,
      datumReference: measurement.datumReference,
      status: measurement.status,
      outcome: measurement.outcome,
      isQuantitative: false,
      actualMm: measurement.actualMm,
      limitMm: measurement.limitMm,
      deltaMm: measurement.deltaMm,
      datumPx,
      actualPx: null,
      limitPx:
        measurement.status === "empty" && measurement.limitMm !== null
          ? projectCoord(measurement.limitMm)
          : null,
      deltaPx: null,
      bodyWithinLimitPx: null,
      overshootSegmentPx: null,
      spareGapSegmentPx: null,
      demonstration: measurement.demonstration,
      provenance,
      visualStyle,
    };
  }

  const actualPx = projectCoord(measurement.actualMm);
  const limitPx = projectCoord(measurement.limitMm);
  const deltaPx = projection.lengthPx(measurement.deltaMm);

  const absLimitLenPx = projection.lengthPx(measurement.limitMm);
  const absActualLenPx = projection.lengthPx(measurement.actualMm);
  const isExceeded = measurement.deltaMm > 0;

  // For V-axis (`y` growing up), SVG Y shrinks as mm increases (`vPx(mm) < datumPx`).
  // Preserve signed startPx/endPx coordinates AND positive geometric `lengthPx`.
  const bodyEndPx = isExceeded ? limitPx : actualPx;
  const bodyWithinLimitPx: ProjectedSpanSegment = {
    startPx: datumPx,
    endPx: bodyEndPx,
    lengthPx: isExceeded ? absLimitLenPx : absActualLenPx,
  };

  const overshootSegmentPx: ProjectedSpanSegment | null = isExceeded
    ? {
        startPx: limitPx,
        endPx: actualPx,
        lengthPx: projection.lengthPx(measurement.deltaMm),
      }
    : null;

  const spareGapSegmentPx: ProjectedSpanSegment | null = !isExceeded
    ? {
        startPx: actualPx,
        endPx: limitPx,
        lengthPx: projection.lengthPx(Math.abs(measurement.deltaMm)),
      }
    : null;

  return {
    bayId,
    slot,
    componentId: component?.id ?? null,
    componentRole: role,
    ruleId: measurement.ruleId,
    axis: measurement.axis,
    axisRoleInView,
    datumReference: measurement.datumReference,
    status: measurement.status,
    outcome: measurement.outcome,
    isQuantitative: true,
    actualMm: measurement.actualMm,
    limitMm: measurement.limitMm,
    deltaMm: measurement.deltaMm,
    datumPx,
    actualPx,
    limitPx,
    deltaPx,
    bodyWithinLimitPx,
    overshootSegmentPx,
    spareGapSegmentPx,
    demonstration: measurement.demonstration,
    provenance,
    visualStyle,
  };
}

function maxCoordForAxis(
  axis: Axis,
  bays: PlacementBayDescriptor[],
): number {
  let maxMm = 0;
  for (const bay of bays) {
    for (const state of [bay.installed, bay.preview]) {
      if (!state) continue;
      for (const m of state.axes) {
        if (m.axis !== axis) continue;
        if (m.actualMm !== null && Number.isFinite(m.actualMm)) {
          maxMm = Math.max(maxMm, m.actualMm);
        }
        if (m.limitMm !== null && Number.isFinite(m.limitMm)) {
          maxMm = Math.max(maxMm, m.limitMm);
        }
      }
    }
  }
  return maxMm > 0 ? Math.ceil(maxMm * 1.12) : 180;
}

function buildWindowForAxes(
  uAxis: Axis,
  vAxis: Axis,
  bays: PlacementBayDescriptor[],
): MillimetreWindow {
  return {
    minU: -16,
    maxU: maxCoordForAxis(uAxis, bays),
    minV: -16,
    maxV: maxCoordForAxis(vAxis, bays),
  };
}

function collectQualitativeCallouts(
  bays: PlacementBayDescriptor[],
  casePart: Component | null,
  model: PlacementModel,
): QualitativeProofCallout[] {
  const out: QualitativeProofCallout[] = [];
  for (const bay of bays) {
    for (const q of bay.installed.qualitativeRules) {
      if (q.status === "empty") continue;
      out.push({
        bayId: bay.bayId,
        slot: bay.slot,
        ruleId: q.ruleId,
        status: q.status,
        outcome: q.outcome,
        summary: q.qualitativeSummary ?? q.datumReference,
        isQuantitative: false,
        provenance: extractProvenance(q, casePart, bay.installed.component, model),
      });
    }
  }
  return out;
}

function compareBayStates(
  view: OrthographicViewId,
  bay: PlacementBayDescriptor,
  installed: PlacementComponentState,
  preview: PlacementComponentState,
  uAxis: Axis,
  vAxis: Axis,
  projection: UniformProjection,
): PreviewDeltaComparison[] {
  const comparisons: PreviewDeltaComparison[] = [];

  for (const instAxis of installed.axes) {
    if (instAxis.axis !== uAxis && instAxis.axis !== vAxis) continue;
    const prevAxis = preview.axes.find((a) => a.ruleId === instAxis.ruleId);
    if (!prevAxis) continue;

    if (
      !instAxis.isQuantitative ||
      !prevAxis.isQuantitative ||
      instAxis.actualMm === null ||
      prevAxis.actualMm === null ||
      instAxis.limitMm === null ||
      prevAxis.limitMm === null ||
      instAxis.deltaMm === null ||
      prevAxis.deltaMm === null
    ) {
      const reason =
        instAxis.status === "not_modelled" || prevAxis.status === "not_modelled"
          ? "Axis is NOT_MODELLED in millimetres."
          : instAxis.status === "insufficient_data" || prevAxis.status === "insufficient_data"
            ? "Dimension is missing/unknown on baseline or preview candidate."
            : "One or both sides have no installed component.";
      comparisons.push({
        view,
        bayId: bay.bayId,
        slot: bay.slot,
        ruleId: instAxis.ruleId,
        axis: instAxis.axis,
        installedComponentId: installed.component?.id ?? null,
        previewComponentId: preview.component?.id ?? null,
        installedStatus: instAxis.status,
        previewStatus: prevAxis.status,
        comparable: false,
        nonComparableReason: reason,
        installedActualMm: instAxis.actualMm,
        previewActualMm: prevAxis.actualMm,
        actualDeltaMm: null,
        actualDeltaPx: null,
        installedLimitMm: instAxis.limitMm,
        previewLimitMm: prevAxis.limitMm,
        limitDeltaMm: null,
        installedDeltaMm: instAxis.deltaMm,
        previewDeltaMm: prevAxis.deltaMm,
        clearanceDeltaMm: null,
        clearanceDeltaPx: null,
      });
      continue;
    }

    const actualDeltaMm = prevAxis.actualMm - instAxis.actualMm;
    const limitDeltaMm = prevAxis.limitMm - instAxis.limitMm;
    const clearanceDeltaMm = prevAxis.deltaMm - instAxis.deltaMm;

    comparisons.push({
      view,
      bayId: bay.bayId,
      slot: bay.slot,
      ruleId: instAxis.ruleId,
      axis: instAxis.axis,
      installedComponentId: installed.component?.id ?? null,
      previewComponentId: preview.component?.id ?? null,
      installedStatus: instAxis.status,
      previewStatus: prevAxis.status,
      comparable: true,
      nonComparableReason: null,
      installedActualMm: instAxis.actualMm,
      previewActualMm: prevAxis.actualMm,
      actualDeltaMm,
      actualDeltaPx: projection.lengthPx(actualDeltaMm),
      installedLimitMm: instAxis.limitMm,
      previewLimitMm: prevAxis.limitMm,
      limitDeltaMm,
      installedDeltaMm: instAxis.deltaMm,
      previewDeltaMm: prevAxis.deltaMm,
      clearanceDeltaMm,
      clearanceDeltaPx: projection.lengthPx(clearanceDeltaMm),
    });
  }

  return comparisons;
}

function buildViewSheet(
  view: OrthographicViewId,
  title: string,
  uAxis: Axis,
  vAxis: Axis,
  viewport: ProofViewportBox,
  model: PlacementModel,
  previewCasePart: Component | null,
  qualitativeAll: QualitativeProofCallout[],
): OrthographicViewSheet {
  const windowMm = buildWindowForAxes(uAxis, vAxis, model.orderedBays);
  const projection = createUniformProjection(view, windowMm, viewport);

  const installedDimensions: ProjectedDimension[] = [];
  const previewDimensions: ProjectedDimension[] = [];
  const unmodelledBands: ProjectedUnmodelledBand[] = [];
  const comparisons: PreviewDeltaComparison[] = [];

  for (const bay of model.orderedBays) {
    for (const m of bay.installed.axes) {
      if (m.axis !== uAxis && m.axis !== vAxis) continue;

      if (m.status === "not_modelled" && m.notModelledNotice) {
        unmodelledBands.push({
          bayId: bay.bayId,
          slot: bay.slot,
          axis: m.axis,
          scope: m.notModelledNotice.scope,
          message: m.notModelledNotice.message,
          hatchKind: "not_modelled_diagonal",
          lineStyle: "dashed_boundary",
          showsPassingIndicator: false,
        });
      }

      installedDimensions.push(
        projectMeasurement(
          m,
          bay.bayId,
          bay.slot,
          bay.installed.component,
          model.caseComponent,
          "installed",
          uAxis,
          projection,
          model,
        ),
      );
    }

    if (bay.preview) {
      for (const m of bay.preview.axes) {
        if (m.axis !== uAxis && m.axis !== vAxis) continue;
        previewDimensions.push(
          projectMeasurement(
            m,
            bay.bayId,
            bay.slot,
            bay.preview.component,
            previewCasePart ?? model.caseComponent,
            "preview",
            uAxis,
            projection,
            model,
          ),
        );
      }

      comparisons.push(
        ...compareBayStates(view, bay, bay.installed, bay.preview, uAxis, vAxis, projection),
      );
    }
  }

  const qualitativeCallouts = qualitativeAll.filter((q) => {
    const axisForRule = q.ruleId === "riser_generation" ? "z" : "y";
    return axisForRule === uAxis || axisForRule === vAxis || view === "front";
  });

  return {
    view,
    title,
    uAxis,
    vAxis,
    projection,
    installedDimensions,
    previewDimensions,
    unmodelledBands,
    qualitativeCallouts,
    comparisons,
  };
}

/**
 * Pure M4.4b orthographic proof builder.
 * Generates synchronized Front (`X–Y`), Side (`Z–Y`), and Top (`X–Z`) drafting
 * sheets from M4.4a `PlacementModel` with full provenance and zero fabricated data.
 */
export function buildOrthographicProofSheet(
  model: PlacementModel,
  viewport: ProofViewportBox = PROOF_VIEWPORTS.desktop,
  previewCasePart: Component | null = null,
): OrthographicProofSheet {
  const qualitativeSummary = collectQualitativeCallouts(
    model.orderedBays,
    model.caseComponent,
    model,
  );

  const front = buildViewSheet(
    "front",
    "Front Elevation (X–Y)",
    "x",
    "y",
    viewport,
    model,
    previewCasePart,
    qualitativeSummary,
  );
  const side = buildViewSheet(
    "side",
    "Side Elevation (Z–Y)",
    "z",
    "y",
    viewport,
    model,
    previewCasePart,
    qualitativeSummary,
  );
  const top = buildViewSheet(
    "top",
    "Top Plan (X–Z)",
    "x",
    "z",
    viewport,
    model,
    previewCasePart,
    qualitativeSummary,
  );

  // Deduplicate summary comparisons preserving primary-view order (side -> front -> top).
  const comparisonMap = new Map<string, PreviewDeltaComparison>();
  for (const c of [...side.comparisons, ...front.comparisons, ...top.comparisons]) {
    const key = `${c.bayId}:${c.ruleId}`;
    if (!comparisonMap.has(key)) {
      comparisonMap.set(key, c);
    }
  }

  const unmodelledMap = new Map<string, NotModelledDisclosure>();
  for (const bay of model.orderedBays) {
    for (const notice of bay.installed.notModelled) {
      unmodelledMap.set(`${notice.scope}:${notice.component_id ?? "none"}`, notice);
    }
  }

  const limitations: string[] = [
    "Each dimensional axis reflects an independent 1D bay limit check; passing checks do not assert full 3D mesh collision clearance.",
    "Exterior chassis outlines and bay positions use illustrative datums because chassis outer L×W×H and mounting origins are not published in the catalog.",
  ];

  return {
    viewport,
    hasActivePreview: model.hasActivePreview,
    previewSlot: model.previewSlot,
    views: { front, side, top },
    comparisons: Array.from(comparisonMap.values()),
    unmodelledSummary: Array.from(unmodelledMap.values()),
    qualitativeSummary,
    limitations,
  };
}
