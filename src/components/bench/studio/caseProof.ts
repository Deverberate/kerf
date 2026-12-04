import type { Axis } from "@/core/generated/Axis";
import type { BuildEvaluation } from "@/core/generated/BuildEvaluation";
import type { Category } from "@/core/generated/Category";
import type { Component } from "@/core/generated/Component";
import type { DemoKind } from "@/core/generated/DemoKind";
import type { Evidence } from "@/core/generated/Evidence";
import type { Finding } from "@/core/generated/Finding";
import type { NotModelledDisclosure } from "@/core/generated/NotModelledDisclosure";
import type { Provenance } from "@/core/generated/Provenance";
import type { RuleEvaluation } from "@/core/generated/RuleEvaluation";
import type { Verdict } from "@/core/generated/Verdict";

/**
 * M5.3 — Engine-Backed Case Proof System.
 *
 * Pure translation layer:
 *   Catalog Components + Rust BuildEvaluation -> Spatial & Textual Proof Model
 *
 * Rules enforced:
 * - Rust owns verdict and rule outcomes. This module never evaluates fit.
 * - Full `Component` records supply manufacturer specs and provenance (not `PartEcho`).
 * - Authoritative axis comes from `demonstration.axis` (never `demonstration.shot`).
 * - Signed difference comes from `evidence.delta` (`actual - limit`, never `gap_mm`).
 * - Unknown, disputed, unquantified, or datumless rules stay textual and never
 *   generate 3D boxes or invented coordinates.
 */

const MM_TO_M = 0.001;

export type SupportedSpatialRuleId =
  | "gpu_length"
  | "gpu_height"
  | "gpu_thickness"
  | "cooler_height"
  | "psu_length";

export interface SpatialDatumSpec {
  readonly ruleId: SupportedSpatialRuleId;
  readonly slot: Category;
  readonly datum: string;
  readonly expectedAxis: Axis;
}

export const SPATIAL_DATUM_POLICY: Record<SupportedSpatialRuleId, SpatialDatumSpec> = {
  gpu_length: {
    ruleId: "gpu_length",
    slot: "gpu",
    datum: "GPU rear mounting plane / PCIe bracket",
    expectedAxis: "z",
  },
  gpu_height: {
    ruleId: "gpu_height",
    slot: "gpu",
    datum: "PCIe slot bottom / bracket lower edge",
    expectedAxis: "y",
  },
  gpu_thickness: {
    ruleId: "gpu_thickness",
    slot: "gpu",
    datum: "Motherboard / PCIe surface",
    expectedAxis: "x",
  },
  cooler_height: {
    ruleId: "cooler_height",
    slot: "cooler",
    datum: "CPU socket / board surface",
    expectedAxis: "y",
  },
  psu_length: {
    ruleId: "psu_length",
    slot: "psu",
    datum: "PSU bay rear plane",
    expectedAxis: "z",
  },
};

export interface BuildCaseProofInput {
  casePart: Component | null;
  gpuPart: Component | null;
  coolerPart: Component | null;
  psuPart: Component | null;
  evaluation: BuildEvaluation | null;
}

export interface ProofLimitPlane {
  axis: Axis;
  limitMm: number;
  offsetM: number;
  datum: string;
}

export interface ProofAxisBreach {
  axis: Axis;
  startMm: number;
  endMm: number;
  startM: number;
  endM: number;
  excessMm: number;
  excessM: number;
}

export interface SpatialRuleProof {
  ruleId: SupportedSpatialRuleId;
  slot: Category;
  partId: string;
  /** Strictly sourced from `demonstration.axis`, never `demonstration.shot`. */
  axis: Axis;
  datum: string;
  outcome: Verdict;
  state: DemoKind;
  actualMm: number;
  limitMm: number;
  /** Signed Rust delta (`actual - limit`; positive = exceeds limit). */
  deltaMm: number;
  exceeds: boolean;
  disputed: boolean;
  limitPlane: ProofLimitPlane;
  /** Non-null only when `outcome === "INCOMPATIBLE"` and `deltaMm > 0`. */
  breach: ProofAxisBreach | null;
  /** Label text strings preserved cleanly; `labels[].at_mm` anchors are not used for geometry. */
  labelTexts: string[];
  partProvenance: Provenance | null;
  caseProvenance: Provenance | null;
}

export type NonSpatialReason =
  | "unsupported_datum"
  | "missing_evidence"
  | "insufficient_data"
  | "disputed_evidence"
  | "non_mm_unit"
  | "no_demonstration"
  | "stale_component_mismatch";

export interface TextualRuleProof {
  ruleId: string;
  outcome: Verdict;
  reasonCode: string;
  reasonNonSpatial: NonSpatialReason;
  evidence: Evidence | null;
  findings: Finding[];
}

export type Vec3 = [number, number, number];

export interface ProofBox3D {
  /** Width (+X), Height (+Y), Depth (+Z) in scene metres. */
  sizeM: Vec3;
  /** Minimum corner in local GPU datum coordinates `[0..x, 0..y, 0..z]`. */
  minM: Vec3;
  /** Maximum corner in local GPU datum coordinates. */
  maxM: Vec3;
  /** Box center in local GPU datum coordinates (`minM + sizeM / 2`). */
  centerM: Vec3;
}

export interface GpuOverhangSlab3D {
  ruleId: "gpu_length" | "gpu_height" | "gpu_thickness";
  axis: Axis;
  excessMm: number;
  box: ProofBox3D;
}

export interface GpuAssemblyProof {
  partId: string;
  caseId: string;
  datumNote: string;
  /** Measured GPU bounds `(x=thickness, y=height, z=length)` strictly from supported rules & specs. */
  gpuBox: ProofBox3D;
  /** Documented case clearance envelope `(x=maxThickness, y=maxHeight, z=maxLength)`. */
  clearanceEnvelopeBox: ProofBox3D;
  /** Limit planes along each modeled axis. */
  limitPlanes: {
    x: ProofLimitPlane;
    y: ProofLimitPlane;
    z: ProofLimitPlane;
  };
  /** Independent breach slabs per exceeded axis; empty when GPU fits cleanly. */
  overhangs: GpuOverhangSlab3D[];
}

export interface CaseProofModel {
  verdict: Verdict | null;
  primaryRuleId: string | null;
  partIds: {
    caseId: string | null;
    gpuId: string | null;
    coolerId: string | null;
    psuId: string | null;
  };
  spatialFindings: SpatialRuleProof[];
  textualFindings: TextualRuleProof[];
  gpuAssembly: GpuAssemblyProof | null;
  notModelled: NotModelledDisclosure[];
}

function roundM(metres: number): number {
  return Math.round(metres * 1e9) / 1e9;
}

function makeBoxFromBounds(minM: Vec3, maxM: Vec3): ProofBox3D {
  const sizeM: Vec3 = [
    roundM(maxM[0] - minM[0]),
    roundM(maxM[1] - minM[1]),
    roundM(maxM[2] - minM[2]),
  ];
  const centerM: Vec3 = [
    roundM(minM[0] + sizeM[0] / 2),
    roundM(minM[1] + sizeM[1] / 2),
    roundM(minM[2] + sizeM[2] / 2),
  ];
  return { sizeM, minM: [...minM], maxM: [...maxM], centerM };
}

function isSupportedSpatialRuleId(ruleId: string): ruleId is SupportedSpatialRuleId {
  return Object.prototype.hasOwnProperty.call(SPATIAL_DATUM_POLICY, ruleId);
}

function readSingleSpecValue(part: Component | null, key: string): number | null {
  if (!part) return null;
  const entries = part.specs[key];
  if (!entries || entries.length !== 1) return null;
  const val = entries[0]?.value ?? null;
  return typeof val === "number" && Number.isFinite(val) ? val : null;
}

function resolvePartForSlot(
  slot: Category,
  parts: Pick<BuildCaseProofInput, "casePart" | "gpuPart" | "coolerPart" | "psuPart">,
): Component | null {
  switch (slot) {
    case "case":
      return parts.casePart;
    case "gpu":
      return parts.gpuPart;
    case "cooler":
      return parts.coolerPart;
    case "psu":
      return parts.psuPart;
    default:
      return null;
  }
}

function classifyNonSpatialReason(
  rule: RuleEvaluation,
  parts: Pick<BuildCaseProofInput, "casePart" | "gpuPart" | "coolerPart" | "psuPart">,
  evaluatedCaseId: string | null,
): NonSpatialReason | null {
  if (!isSupportedSpatialRuleId(rule.rule_id)) {
    return "unsupported_datum";
  }
  if (!rule.evidence) {
    return "missing_evidence";
  }
  if (rule.outcome === "INSUFFICIENT_DATA") {
    return "insufficient_data";
  }
  if (rule.evidence.disputed) {
    return "disputed_evidence";
  }
  if (rule.evidence.unit !== "mm") {
    return "non_mm_unit";
  }
  if (!rule.demonstration) {
    return "no_demonstration";
  }
  const partForRule = resolvePartForSlot(rule.evidence.slot, parts);
  if (!partForRule || partForRule.id !== rule.evidence.part_id) {
    return "stale_component_mismatch";
  }
  if (evaluatedCaseId && (!parts.casePart || parts.casePart.id !== evaluatedCaseId)) {
    return "stale_component_mismatch";
  }
  return null;
}

function buildSpatialRuleProof(
  rule: RuleEvaluation,
  parts: Pick<BuildCaseProofInput, "casePart" | "gpuPart" | "coolerPart" | "psuPart">,
  evaluatedCaseId: string | null,
): SpatialRuleProof | null {
  if (!isSupportedSpatialRuleId(rule.rule_id)) return null;
  if (rule.outcome === "INSUFFICIENT_DATA") return null;
  const evidence = rule.evidence;
  const demonstration = rule.demonstration;
  if (!evidence || !demonstration || evidence.disputed || evidence.unit !== "mm") {
    return null;
  }

  const partForRule = resolvePartForSlot(evidence.slot, parts);
  if (!partForRule || partForRule.id !== evidence.part_id) {
    return null;
  }
  if (evaluatedCaseId && (!parts.casePart || parts.casePart.id !== evaluatedCaseId)) {
    return null;
  }

  const datumSpec = SPATIAL_DATUM_POLICY[rule.rule_id];
  // Authoritative axis always comes from `demonstration.axis` — never `demonstration.shot`.
  const axis: Axis = demonstration.axis;
  const actualMm = evidence.actual;
  const limitMm = evidence.limit;
  // Signed delta strictly from Rust `evidence.delta` (`actual - limit`), never `gap_mm`.
  const deltaMm = evidence.delta;
  const exceeds = rule.outcome === "INCOMPATIBLE" && deltaMm > 0;

  const limitOffsetM = roundM(limitMm * MM_TO_M);
  const actualM = roundM(actualMm * MM_TO_M);

  return {
    ruleId: rule.rule_id,
    slot: evidence.slot,
    partId: evidence.part_id,
    axis,
    datum: datumSpec.datum,
    outcome: rule.outcome,
    state: demonstration.kind,
    actualMm,
    limitMm,
    deltaMm,
    exceeds,
    disputed: evidence.disputed,
    limitPlane: {
      axis,
      limitMm,
      offsetM: limitOffsetM,
      datum: datumSpec.datum,
    },
    breach: exceeds
      ? {
          axis,
          startMm: limitMm,
          endMm: actualMm,
          startM: limitOffsetM,
          endM: actualM,
          excessMm: deltaMm,
          excessM: roundM(deltaMm * MM_TO_M),
        }
      : null,
    labelTexts: demonstration.labels.map((label) => label.text),
    partProvenance: partForRule.provenance,
    caseProvenance: parts.casePart?.provenance ?? null,
  };
}

function buildGpuAssemblyProof(
  casePart: Component | null,
  gpuPart: Component | null,
  spatialFindings: SpatialRuleProof[],
): GpuAssemblyProof | null {
  if (!casePart || !gpuPart) return null;

  const thicknessRule = spatialFindings.find(
    (f) => f.ruleId === "gpu_thickness" && f.axis === "x",
  );
  const heightRule = spatialFindings.find(
    (f) => f.ruleId === "gpu_height" && f.axis === "y",
  );
  const lengthRule = spatialFindings.find(
    (f) => f.ruleId === "gpu_length" && f.axis === "z",
  );

  // Do not invent missing GPU axes or use mismatched GPU/case evidence if absent/disputed.
  if (!thicknessRule || !heightRule || !lengthRule) {
    return null;
  }
  if (
    thicknessRule.partId !== gpuPart.id ||
    heightRule.partId !== gpuPart.id ||
    lengthRule.partId !== gpuPart.id
  ) {
    return null;
  }

  // Verify catalog `Component` specs are declared without falling back to guessed sizes.
  const catalogLength = readSingleSpecValue(gpuPart, "length_mm");
  const catalogHeight = readSingleSpecValue(gpuPart, "height_mm");
  const catalogThickness = readSingleSpecValue(gpuPart, "thickness_mm");
  if (catalogLength === null || catalogHeight === null || catalogThickness === null) {
    return null;
  }

  const xActualM = roundM(thicknessRule.actualMm * MM_TO_M);
  const yActualM = roundM(heightRule.actualMm * MM_TO_M);
  const zActualM = roundM(lengthRule.actualMm * MM_TO_M);

  const xLimitM = thicknessRule.limitPlane.offsetM;
  const yLimitM = heightRule.limitPlane.offsetM;
  const zLimitM = lengthRule.limitPlane.offsetM;

  const gpuBox = makeBoxFromBounds([0, 0, 0], [xActualM, yActualM, zActualM]);
  const clearanceEnvelopeBox = makeBoxFromBounds([0, 0, 0], [xLimitM, yLimitM, zLimitM]);

  const overhangs: GpuOverhangSlab3D[] = [];

  if (lengthRule.breach) {
    overhangs.push({
      ruleId: "gpu_length",
      axis: "z",
      excessMm: lengthRule.breach.excessMm,
      box: makeBoxFromBounds(
        [0, 0, lengthRule.breach.startM],
        [xActualM, yActualM, lengthRule.breach.endM],
      ),
    });
  }

  if (thicknessRule.breach) {
    overhangs.push({
      ruleId: "gpu_thickness",
      axis: "x",
      excessMm: thicknessRule.breach.excessMm,
      box: makeBoxFromBounds(
        [thicknessRule.breach.startM, 0, 0],
        [thicknessRule.breach.endM, yActualM, zActualM],
      ),
    });
  }

  if (heightRule.breach) {
    overhangs.push({
      ruleId: "gpu_height",
      axis: "y",
      excessMm: heightRule.breach.excessMm,
      box: makeBoxFromBounds(
        [0, heightRule.breach.startM, 0],
        [xActualM, heightRule.breach.endM, zActualM],
      ),
    });
  }

  return {
    partId: gpuPart.id,
    caseId: casePart.id,
    datumNote:
      "Local GPU bay datum origin [0, 0, 0]: motherboard/PCIe surface (X=0), PCIe slot/bracket bottom (Y=0), rear PCIe bracket plane (Z=0).",
    gpuBox,
    clearanceEnvelopeBox,
    limitPlanes: {
      x: thicknessRule.limitPlane,
      y: heightRule.limitPlane,
      z: lengthRule.limitPlane,
    },
    overhangs,
  };
}

/**
 * Builds the engine-backed 3D/spatial & textual proof representation from
 * full catalog `Component` records and an authoritative Rust `BuildEvaluation`.
 */
export function buildCaseProof({
  casePart,
  gpuPart,
  coolerPart,
  psuPart,
  evaluation,
}: BuildCaseProofInput): CaseProofModel {
  const partIds = {
    caseId: casePart?.id ?? null,
    gpuId: gpuPart?.id ?? null,
    coolerId: coolerPart?.id ?? null,
    psuId: psuPart?.id ?? null,
  };

  if (!evaluation) {
    return {
      verdict: null,
      primaryRuleId: null,
      partIds,
      spatialFindings: [],
      textualFindings: [],
      gpuAssembly: null,
      notModelled: [],
    };
  }

  const spatialFindings: SpatialRuleProof[] = [];
  const textualFindings: TextualRuleProof[] = [];
  const partMap = { casePart, gpuPart, coolerPart, psuPart };
  const evaluatedCaseId =
    evaluation.parts.find((part) => part.category === "case")?.id ?? null;

  for (const rule of evaluation.rules) {
    const nonSpatialReason = classifyNonSpatialReason(rule, partMap, evaluatedCaseId);
    if (nonSpatialReason === null) {
      const spatial = buildSpatialRuleProof(rule, partMap, evaluatedCaseId);
      if (spatial) {
        spatialFindings.push(spatial);
        continue;
      }
    }

    textualFindings.push({
      ruleId: rule.rule_id,
      outcome: rule.outcome,
      reasonCode: rule.reason_code,
      reasonNonSpatial: nonSpatialReason ?? "no_demonstration",
      evidence: rule.evidence ? { ...rule.evidence } : null,
      findings: rule.findings.map((finding) => ({ ...finding })),
    });
  }

  const gpuAssembly = buildGpuAssemblyProof(casePart, gpuPart, spatialFindings);

  return {
    verdict: evaluation.verdict,
    primaryRuleId: evaluation.primary_rule_id,
    partIds,
    spatialFindings,
    textualFindings,
    gpuAssembly,
    notModelled: evaluation.not_modelled.map((notice) => ({ ...notice })),
  };
}
