import type { Tone } from "@/components/ui";
import type { BuildEvaluation } from "@/core/generated/BuildEvaluation";
import type { BuildState } from "@/core/generated/BuildState";
import type { Category } from "@/core/generated/Category";
import type { Component } from "@/core/generated/Component";
import type { GpuOrientation } from "@/core/generated/GpuOrientation";
import type { PanelMode } from "@/core/generated/PanelMode";
import type { Verdict } from "@/core/generated/Verdict";
import { VERDICT_PRESENTATION, VERDICT_TONE } from "@/components/ui";

export type CameraShotId = "overview" | "gpu_bay" | "cooler_bay" | "psu_bay";
export type WhySectionId = "verdict" | "spatial" | "logical" | "electrical" | "fixes" | "provenance";

export type AnchorId =
  | "case.gpu_bay.horizontal"
  | "case.gpu_bay.vertical"
  | "case.cooler_bay"
  | "case.psu_bay"
  | "case.mb_tray"
  | "mb.cpu_socket"
  | "mb.dimm_bank"
  | "mb.pcie_x16_primary"
  | "gpu.power_header"
  | "psu.modular_face";

export interface ShotPreset {
  id: CameraShotId;
  label: string;
  anchorFocus: AnchorId | null;
  categoryFocus: Category;
}

export const SHOT_PRESETS: readonly ShotPreset[] = [
  {
    id: "overview",
    label: "Envelope Overview",
    anchorFocus: null,
    categoryFocus: "case",
  },
  {
    id: "gpu_bay",
    label: "GPU Bay",
    anchorFocus: "case.gpu_bay.horizontal",
    categoryFocus: "gpu",
  },
  {
    id: "cooler_bay",
    label: "Cooler & RAM",
    anchorFocus: "case.cooler_bay",
    categoryFocus: "cooler",
  },
  {
    id: "psu_bay",
    label: "PSU & Riser",
    anchorFocus: "case.psu_bay",
    categoryFocus: "psu",
  },
];

export interface SlotMetadata {
  category: Category;
  slotCode: string;
  label: string;
  anchorId: AnchorId;
  targetWhySection: WhySectionId;
  ruleIds: readonly string[];
}

export const SLOT_METADATA: readonly SlotMetadata[] = [
  {
    category: "cpu",
    slotCode: "01",
    label: "CPU",
    anchorId: "mb.cpu_socket",
    targetWhySection: "logical",
    ruleIds: ["cpu_socket", "psu_load_estimate"],
  },
  {
    category: "motherboard",
    slotCode: "02",
    label: "Motherboard",
    anchorId: "case.mb_tray",
    targetWhySection: "logical",
    ruleIds: ["cpu_socket", "mb_form_factor", "riser_generation"],
  },
  {
    category: "memory",
    slotCode: "03",
    label: "Memory",
    anchorId: "mb.dimm_bank",
    targetWhySection: "spatial",
    ruleIds: ["ram_clearance"],
  },
  {
    category: "gpu",
    slotCode: "04",
    label: "GPU",
    anchorId: "case.gpu_bay.horizontal",
    targetWhySection: "spatial",
    ruleIds: [
      "gpu_length",
      "gpu_height",
      "gpu_thickness",
      "riser_generation",
      "gpu_power",
      "mfg_psu_requirement",
    ],
  },
  {
    category: "cooler",
    slotCode: "05",
    label: "Cooler",
    anchorId: "case.cooler_bay",
    targetWhySection: "spatial",
    ruleIds: ["cooler_height", "cooler_socket", "ram_clearance"],
  },
  {
    category: "psu",
    slotCode: "06",
    label: "PSU",
    anchorId: "case.psu_bay",
    targetWhySection: "electrical",
    ruleIds: [
      "psu_length",
      "psu_form_factor",
      "psu_load_estimate",
      "mfg_psu_requirement",
      "gpu_power",
    ],
  },
  {
    category: "case",
    slotCode: "07",
    label: "Case",
    anchorId: "case.mb_tray",
    targetWhySection: "spatial",
    ruleIds: [
      "gpu_length",
      "gpu_height",
      "gpu_thickness",
      "cooler_height",
      "psu_length",
      "mb_form_factor",
      "psu_form_factor",
      "riser_generation",
    ],
  },
];

export const BENCH_VERDICT_BADGE: Record<Verdict, string> = {
  COMPATIBLE: "Fits",
  COMPATIBLE_WITH_DISCLAIMERS: "Disclaimer",
  INSUFFICIENT_DATA: "Unknown",
  INCOMPATIBLE: "Reject",
};

export function verdictTone(verdict: Verdict | null | undefined): Tone {
  if (!verdict) return "neutral";
  return VERDICT_TONE[verdict];
}

export function verdictHeadline(verdict: Verdict): string {
  return VERDICT_PRESENTATION[verdict].label;
}

function readSpecValue(part: Component | null, key: string): number | null {
  if (!part) return null;
  const values = part.specs[key]?.map((s) => s.value).filter((v): v is number => v !== null) ?? [];
  if (values.length === 0) return null;
  return Math.min(...values);
}

export interface CaseEnvelopeContext {
  caseName: string;
  skuNote: string | null;
  gpuMaxLengthMm: number | null;
  gpuMaxHeightMm: number | null;
  gpuMaxThicknessMm: number | null;
  psuMaxLengthMm: number | null;
  coolerLimitMm: number | null;
  coolerLimitLabel: string;
  hasGlassVariant: boolean;
  hasVerticalCoolerVariant: boolean;
  standardRequiresRiser: boolean | null;
  verticalRequiresRiser: boolean | null;
  riserIncluded: boolean | null;
  riserGen: string | null;
  riserPossibleGens: string | null;
}

/** Extracts display bounds purely from the active Rust Catalog `Component` (never inventing figures). */
export function readCaseEnvelopeContext(
  casePart: Component | null,
  panelMode: PanelMode,
  gpuOrientation: GpuOrientation,
): CaseEnvelopeContext {
  const caseName = casePart ? `${casePart.brand} ${casePart.model}` : "No Case Installed";
  const steelCooler = readSpecValue(casePart, "cooler_max_height_mm");
  const glassCooler = readSpecValue(casePart, "cooler_max_height_glass_mm");
  const verticalCooler = readSpecValue(casePart, "cooler_max_height_vertical_gpu_mm");

  let coolerLimitMm = steelCooler;
  let coolerLimitLabel = steelCooler != null ? `${steelCooler} mm (Standard / Steel)` : "Not declared";

  if (gpuOrientation === "vertical" && verticalCooler != null) {
    coolerLimitMm = verticalCooler;
    coolerLimitLabel = `${verticalCooler} mm (GPU Mounted Vertically)`;
  } else if (panelMode === "tempered_glass" && glassCooler != null) {
    coolerLimitMm = glassCooler;
    coolerLimitLabel = `${glassCooler} mm (Tempered Glass Side Panel)`;
  } else if (steelCooler != null) {
    coolerLimitLabel =
      panelMode === "tempered_glass"
        ? `${steelCooler} mm (Case Max Height)`
        : `${steelCooler} mm (Vented Steel Side Panel)`;
  }

  return {
    caseName,
    skuNote: casePart?.id === "case-cm-nr200p" ? "MCB-NR200P-KGNN-S00" : null,
    gpuMaxLengthMm: readSpecValue(casePart, "gpu_max_length_mm"),
    gpuMaxHeightMm: readSpecValue(casePart, "gpu_max_height_mm"),
    gpuMaxThicknessMm: readSpecValue(casePart, "gpu_max_thickness_mm"),
    psuMaxLengthMm: readSpecValue(casePart, "psu_max_length_mm"),
    coolerLimitMm,
    coolerLimitLabel,
    hasGlassVariant: glassCooler != null,
    hasVerticalCoolerVariant: verticalCooler != null,
    standardRequiresRiser: casePart?.facts.standard_mount_requires_riser?.value ?? null,
    verticalRequiresRiser: casePart?.facts.vertical_mount_requires_riser?.value ?? null,
    riserIncluded: casePart?.facts.riser_included?.value ?? null,
    riserGen: casePart?.attrs.riser_pcie_gen ?? null,
    riserPossibleGens: casePart?.attrs.riser_possible_pcie_gens ?? null,
  };
}

/** Derives concise spec badges strictly from catalog `specs` and `attrs`. */
export function formatPartKeySpecs(part: Component): string[] {
  const tags: string[] = [];

  const length = readSpecValue(part, "length_mm");
  const height = readSpecValue(part, "height_mm");
  const thickness = readSpecValue(part, "thickness_mm");
  if (part.category === "gpu" && length != null) {
    tags.push(
      height != null && thickness != null
        ? `${length} × ${height} × ${thickness} mm`
        : `${length} mm length`,
    );
  } else if (height != null) {
    tags.push(`${height} mm tall`);
  } else if (length != null) {
    tags.push(`${length} mm length`);
  }

  const maxGpuLen = readSpecValue(part, "gpu_max_length_mm");
  if (maxGpuLen != null) tags.push(`GPU ≤ ${maxGpuLen} mm`);
  const maxCooler = readSpecValue(part, "cooler_max_height_mm");
  if (maxCooler != null) tags.push(`Cooler ≤ ${maxCooler} mm`);
  const maxPsu = readSpecValue(part, "psu_max_length_mm");
  if (part.category === "case") {
    tags.push(maxPsu != null ? `PSU ≤ ${maxPsu} mm` : "PSU length: not published");
  }

  const watts = readSpecValue(part, "wattage_w");
  if (watts != null) tags.push(`${watts} W`);
  const power = readSpecValue(part, "power_w");
  if (power != null) tags.push(`${power} W`);
  const psuMin = readSpecValue(part, "psu_min_w");
  const psuRec = readSpecValue(part, "psu_rec_w");
  if (psuMin != null && psuRec != null) {
    tags.push(`${psuMin}W min / ${psuRec}W rec`);
  } else if (psuRec != null) {
    tags.push(`${psuRec}W rec PSU`);
  }

  const tdp = readSpecValue(part, "tdp_w");
  if (tdp != null) tags.push(`${tdp} W TDP`);
  if (part.category === "cpu" && readSpecValue(part, "max_power_w") == null) {
    tags.push("max_power_w: unpublished");
  }

  if (part.attrs.socket) tags.push(part.attrs.socket.toUpperCase());
  if (part.attrs.form_factor) tags.push(part.attrs.form_factor.toUpperCase());
  if (part.attrs.pcie_gen) tags.push(`PCIe ${part.attrs.pcie_gen}`);
  if (part.attrs.pcie_x16_gen) tags.push(`PCIe ${part.attrs.pcie_x16_gen} x16`);
  if (part.attrs.power_connector_label) tags.push(part.attrs.power_connector_label);
  if (part.attrs.riser_pcie_gen) tags.push(`PCIe ${part.attrs.riser_pcie_gen} riser incl.`);
  else if (part.attrs.riser_possible_pcie_gens) {
    tags.push(`Riser ${part.attrs.riser_possible_pcie_gens} (SKU unpinned)`);
  }

  return tags;
}

const OUTCOME_RANK: Record<Verdict, number> = {
  COMPATIBLE: 0,
  COMPATIBLE_WITH_DISCLAIMERS: 1,
  INSUFFICIENT_DATA: 2,
  INCOMPATIBLE: 3,
};

export interface SlotStatusSummary {
  meta: SlotMetadata;
  installedPart: Component | null;
  worstVerdict: Verdict | null;
  tone: Tone;
}

export function computeSlotStatus(
  meta: SlotMetadata,
  build: BuildState,
  partsById: Map<string, Component>,
  evaluation: BuildEvaluation | null,
): SlotStatusSummary {
  const installedId = build[meta.category] ?? null;
  const installedPart = installedId ? (partsById.get(installedId) ?? null) : null;

  if (!installedPart) {
    return {
      meta,
      installedPart: null,
      worstVerdict: null,
      tone: "neutral",
    };
  }

  let worst: Verdict | null = null;
  if (evaluation) {
    for (const rule of evaluation.rules) {
      if (!meta.ruleIds.includes(rule.rule_id)) continue;
      if (!worst || OUTCOME_RANK[rule.outcome] > OUTCOME_RANK[worst]) {
        worst = rule.outcome;
      }
    }
  }

  return {
    meta,
    installedPart,
    worstVerdict: worst,
    tone: worst ? verdictTone(worst) : "neutral",
  };
}
