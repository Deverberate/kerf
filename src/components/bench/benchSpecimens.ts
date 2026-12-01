import type { Category } from "@/core/generated/Category";
import type { Tone } from "@/components/ui";

/**
 * Static visual-shell specimens for M3.4 (grounded verbatim in docs/M3-3-BENCH-DESIGN.md).
 *
 * Strictly presentational: zero compatibility math, zero fabricated collision
 * deltas, and zero simulated Rust verdicts. All manufacturer numbers cited
 * here carry explicit provisional/unverified shell tags until M4 catalog
 * auditing and `rigfit-core` rule execution are wired.
 */

export type CameraShotId = "overview" | "gpu_bay" | "cooler_bay" | "psu_bay";
export type SidePanelMode = "steel" | "glass";
export type GpuOrientation = "horizontal" | "vertical";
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
  framingNote: string;
}

export const SHOT_PRESETS: readonly ShotPreset[] = [
  {
    id: "overview",
    label: "Envelope Overview",
    anchorFocus: null,
    categoryFocus: "case",
    framingNote: "NR200P Original chassis clearance frame (chassis_world [0, 0, 0])",
  },
  {
    id: "gpu_bay",
    label: "GPU Bay",
    anchorFocus: "case.gpu_bay.horizontal",
    categoryFocus: "gpu",
    framingNote: "GFX L 330 mm (incl. conn.) · GFX H 156 mm (incl. conn.) · GFX W 60 mm",
  },
  {
    id: "cooler_bay",
    label: "Cooler & RAM",
    anchorFocus: "case.cooler_bay",
    categoryFocus: "cooler",
    framingNote: "CPU socket & DIMM keep-out zone · panel/mount ceiling depends on config",
  },
  {
    id: "psu_bay",
    label: "PSU & Riser",
    anchorFocus: "case.psu_bay",
    categoryFocus: "psu",
    framingNote: "SFX / SFX-L bay max 130 mm · included PCIe 3.0 x16 riser path",
  },
];

export const NR200P_SPECS = {
  id: "case-cm-nr200p",
  sku: "MCB-NR200P-KGNN-S00",
  name: "Cooler Master MasterBox NR200P (Original)",
  distinction: "Explicitly distinct from NR200P V2 and NR200P V3",
  sourceHost: "coolermaster.com",
  gpu: {
    lengthLabel: "330 mm",
    lengthNote: "GFX L: 330 mm (incl. power connector)",
    heightLabel: "156 mm",
    heightNote: "GFX H: 156 mm (incl. power connector)",
    widthLabel: "60 mm",
    widthNote: "GFX W: 60 mm (triple-slot clearance)",
  },
  coolerLimits: {
    steel: {
      mm: 155,
      label: "155 mm (Vented Steel Side Panel)",
    },
    glass: {
      mm: 153,
      label: "153 mm (Tempered Glass Side Panel)",
    },
    verticalGpu: {
      mm: 76,
      label: "76 mm (GPU Mounted Vertically)",
    },
  },
  psuMaxLengthMm: 130,
  psuSupport: "SFX, SFX-L (max 130 mm)",
  mbSupport: "Mini-ITX, Mini-DTX (max 244 × 226 mm)",
  expansionSlots: "3 expansion slots",
  includedRiser: "PCIe 3.0 x16 riser cable included (Gen3 BIOS setting documented)",
} as const;

export function getActiveCoolerLimit(
  panelMode: SidePanelMode,
  gpuOrientation: GpuOrientation,
): { mm: number; label: string; contextTag: string } {
  if (gpuOrientation === "vertical") {
    return {
      ...NR200P_SPECS.coolerLimits.verticalGpu,
      contextTag: "Vertical GPU mount active",
    };
  }
  if (panelMode === "glass") {
    return {
      ...NR200P_SPECS.coolerLimits.glass,
      contextTag: "Tempered glass panel active",
    };
  }
  return {
    ...NR200P_SPECS.coolerLimits.steel,
    contextTag: "Vented steel panel active",
  };
}

export interface TraySlotSpecimen {
  category: Category;
  slotCode: string;
  label: string;
  state: "populated" | "empty";
  anchorId: AnchorId;
  populatedName: string | null;
  statusTag: string;
  tone: Tone;
}

export const TRAY_SLOTS: readonly TraySlotSpecimen[] = [
  {
    category: "cpu",
    slotCode: "01",
    label: "CPU",
    state: "populated",
    anchorId: "mb.cpu_socket",
    populatedName: "Ryzen 5 7600",
    statusTag: "Specimen",
    tone: "neutral",
  },
  {
    category: "motherboard",
    slotCode: "02",
    label: "Motherboard",
    state: "populated",
    anchorId: "case.mb_tray",
    populatedName: "ROG Strix B650E-I",
    statusTag: "Specimen",
    tone: "neutral",
  },
  {
    category: "memory",
    slotCode: "03",
    label: "Memory",
    state: "populated",
    anchorId: "mb.dimm_bank",
    populatedName: "Trident Z5 32GB",
    statusTag: "Specimen",
    tone: "neutral",
  },
  {
    category: "gpu",
    slotCode: "04",
    label: "GPU",
    state: "populated",
    anchorId: "case.gpu_bay.horizontal",
    populatedName: "RTX 4090 SUPRIM X",
    statusTag: "Provisional",
    tone: "warn",
  },
  {
    category: "cooler",
    slotCode: "05",
    label: "Cooler",
    state: "empty",
    anchorId: "case.cooler_bay",
    populatedName: null,
    statusTag: "Empty bay",
    tone: "neutral",
  },
  {
    category: "psu",
    slotCode: "06",
    label: "PSU",
    state: "populated",
    anchorId: "case.psu_bay",
    populatedName: "Corsair SF750",
    statusTag: "Specimen",
    tone: "neutral",
  },
  {
    category: "case",
    slotCode: "07",
    label: "Case",
    state: "populated",
    anchorId: "case.mb_tray",
    populatedName: "MasterBox NR200P",
    statusTag: "Hero shell",
    tone: "neutral",
  },
];

export interface SpecimenCard {
  id: string;
  category: Category;
  brand: string;
  model: string;
  keySpecs: readonly string[];
  priceInr: number | null;
  shellStatusLabel: string;
  tone: Tone;
  inBenchSlot?: boolean;
  specimenNote: string;
  targetWhySection: WhySectionId;
}

export const TRAY_SPECIMENS: Record<Category, readonly SpecimenCard[]> = {
  gpu: [
    {
      id: "gpu-msi-rtx-4090-suprim-x",
      category: "gpu",
      brand: "MSI",
      model: "RTX 4090 SUPRIM X 24G",
      keySpecs: ["336 × 142 × 78 mm body", "480 W max", "850 W min / 1000 W rec PSU", "16-pin × 1"],
      priceInr: 199000,
      shellStatusLabel: "Provisional · Pending M4 audit",
      tone: "warn",
      inBenchSlot: true,
      specimenNote:
        "Published card body exceeds 330 mm GFX L & 60 mm GFX W figures; axis/datum audit pending in M4 before Rust delta pin.",
      targetWhySection: "spatial",
    },
    {
      id: "gpu-msi-rtx-4070-ti-super-ventus-3x",
      category: "gpu",
      brand: "MSI",
      model: "RTX 4070 Ti SUPER VENTUS 3X",
      keySpecs: ["308 mm body", "285 W max", "PCIe 4.0 x16", "16-pin × 1"],
      priceInr: 86500,
      shellStatusLabel: "Provisional candidate",
      tone: "neutral",
      specimenNote:
        "Provisional shorter candidate queued for M4 NR200P evaluation; unverified here (no JS calculation).",
      targetWhySection: "fixes",
    },
    {
      id: "gpu-unverified-reference",
      category: "gpu",
      brand: "Specimen",
      model: "Unpublished Bay Envelope Card",
      keySpecs: ["thickness_mm: unknown", "psu_min_w: unknown"],
      priceInr: null,
      shellStatusLabel: "Insufficient data pattern",
      tone: "unknown",
      specimenNote:
        "Demonstrates honest dashed grey shell state when a manufacturer omits required CAD or electrical specs.",
      targetWhySection: "provenance",
    },
  ],
  case: [
    {
      id: "case-cm-nr200p",
      category: "case",
      brand: "Cooler Master",
      model: "MasterBox NR200P (Original S00)",
      keySpecs: ["GFX L 330 mm (conn.)", "155 / 153 / 76 mm cooler", "PCIe 3.0 riser incl."],
      priceInr: 8900,
      shellStatusLabel: "Hero Envelope Specimen",
      tone: "neutral",
      inBenchSlot: true,
      specimenNote:
        "Distinct from NR200P V2/V3. Serves as the provisional documented envelope wireframe on the M3.4 bench.",
      targetWhySection: "spatial",
    },
    {
      id: "case-lian-li-q58",
      category: "case",
      brand: "Lian Li",
      model: "Q58",
      keySpecs: ["320 mm GPU", "67 mm cooler limit", "Verified M1/M2"],
      priceInr: 12900,
      shellStatusLabel: "Retained warning ref",
      tone: "warn",
      specimenNote:
        "Retained M1/M2 tight-clearance benchmark (65 mm cooler in 67 mm bay). Inspect live result in Verified Builds.",
      targetWhySection: "spatial",
    },
    {
      id: "case-lian-li-a4-h2o",
      category: "case",
      brand: "Lian Li",
      model: "A4-H2O",
      keySpecs: ["psu_max_length_mm: not published", "Verified M1/M2"],
      priceInr: 14500,
      shellStatusLabel: "Retained unknown ref",
      tone: "unknown",
      specimenNote:
        "Retained M1/M2 honest INSUFFICIENT_DATA benchmark where PSU max length is omitted by the OEM.",
      targetWhySection: "provenance",
    },
  ],
  cooler: [
    {
      id: "cooler-empty-bay",
      category: "cooler",
      brand: "Bay 05",
      model: "No Cooler Installed (Empty Bay)",
      keySpecs: ["Active bay: case.cooler_bay", "Socket target: mb.cpu_socket"],
      priceInr: null,
      shellStatusLabel: "Empty bay state",
      tone: "neutral",
      specimenNote:
        "Demonstrates the empty bay state; active cooler ceiling updates with side-panel & GPU orientation context.",
      targetWhySection: "spatial",
    },
    {
      id: "cooler-noctua-nh-l9x65",
      category: "cooler",
      brand: "Noctua",
      model: "NH-L9x65",
      keySpecs: ["65 mm height", "AM5 / LGA1700", "Retained Q58 tight specimen"],
      priceInr: 5800,
      shellStatusLabel: "Specimen · Selection in M4",
      tone: "neutral",
      specimenNote:
        "Compact low-profile specimen compatible with both 76 mm vertical GPU mode and 67 mm Q58 envelope.",
      targetWhySection: "spatial",
    },
    {
      id: "cooler-noctua-nh-u12s",
      category: "cooler",
      brand: "Noctua",
      model: "NH-U12S",
      keySpecs: ["158 mm height", "Tower air", "Pending NR200P M4 check"],
      priceInr: 6800,
      shellStatusLabel: "Provisional specimen",
      tone: "warn",
      specimenNote:
        "Published 158 mm height illustrates context sensitivity against 155 mm steel / 153 mm glass / 76 mm vertical ceilings.",
      targetWhySection: "spatial",
    },
  ],
  psu: [
    {
      id: "psu-corsair-sf750",
      category: "psu",
      brand: "Corsair",
      model: "SF750",
      keySpecs: ["750 W SFX", "100 mm length", "Max bay: 130 mm"],
      priceInr: 15900,
      shellStatusLabel: "Specimen · Pending M4 power split",
      tone: "warn",
      inBenchSlot: true,
      specimenNote:
        "Contrasts Check A (system wattage estimate) against Check B (MSI 4090 SUPRIM X 850 W minimum / 1000 W rec PSU).",
      targetWhySection: "electrical",
    },
    {
      id: "psu-corsair-rm1000x",
      category: "psu",
      brand: "Corsair",
      model: "RM1000x",
      keySpecs: ["1000 W ATX", "180 mm length", "ATX vs NR200P SFX"],
      priceInr: 17500,
      shellStatusLabel: "Specimen · Form factor ref",
      tone: "neutral",
      specimenNote:
        "Specimen used in M1/M2 Mid-tower build; illustrates SFX/SFX-L bay form-factor constraint in NR200P.",
      targetWhySection: "electrical",
    },
  ],
  cpu: [
    {
      id: "cpu-amd-ryzen-5-7600",
      category: "cpu",
      brand: "AMD",
      model: "Ryzen 5 7600",
      keySpecs: ["AM5", "65 W TDP", "DDR5"],
      priceInr: 18500,
      shellStatusLabel: "Specimen",
      tone: "neutral",
      inBenchSlot: true,
      specimenNote:
        "Starter bench specimen paired with AM5 Mini-ITX board; 65 W TDP input feeds M4 estimated load check assumptions.",
      targetWhySection: "logical",
    },
  ],
  motherboard: [
    {
      id: "mb-asus-rog-strix-b650e-i",
      category: "motherboard",
      brand: "ASUS",
      model: "ROG Strix B650E-I Gaming WiFi",
      keySpecs: ["Mini-ITX", "AM5", "DDR5", "PCIe 5.0 x16"],
      priceInr: 31500,
      shellStatusLabel: "Specimen",
      tone: "neutral",
      inBenchSlot: true,
      specimenNote:
        "Parents `mb.cpu_socket`, `mb.dimm_bank`, and `mb.pcie_x16_primary`; Gen4/Gen5 capability pairs with NR200P Gen3 riser check.",
      targetWhySection: "logical",
    },
  ],
  memory: [
    {
      id: "mem-gskill-trident-z5-32gb",
      category: "memory",
      brand: "G.Skill",
      model: "Trident Z5 32 GB (2×16)",
      keySpecs: ["DDR5", "44 mm height", "mb.dimm_bank"],
      priceInr: 11200,
      shellStatusLabel: "Specimen",
      tone: "neutral",
      inBenchSlot: true,
      specimenNote: "Seated in `mb.dimm_bank`; keep-out zone overlaps cooler overhang envelope.",
      targetWhySection: "spatial",
    },
  ],
};

export interface LogicalPortNode {
  anchorId: AnchorId;
  label: string;
  specText: string;
  targetSection: WhySectionId;
}

export const LOGICAL_PORT_NODES: readonly LogicalPortNode[] = [
  {
    anchorId: "mb.cpu_socket",
    label: "mb.cpu_socket",
    specText: "AM5 Specimen",
    targetSection: "logical",
  },
  {
    anchorId: "mb.pcie_x16_primary",
    label: "mb.pcie_x16_primary",
    specText: "Riser Gen Policy",
    targetSection: "logical",
  },
  {
    anchorId: "gpu.power_header",
    label: "gpu.power_header",
    specText: "16-pin × 1",
    targetSection: "electrical",
  },
  {
    anchorId: "psu.modular_face",
    label: "psu.modular_face",
    specText: "SF750 · Check A/B",
    targetSection: "electrical",
  },
];
