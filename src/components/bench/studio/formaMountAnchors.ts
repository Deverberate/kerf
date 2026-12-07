import type { Category } from "@/core/generated/Category";
import type { Vec3 } from "./caseProof";

/**
 * Forma-authored 1:1 mm modular GLB asset registry and visual mount anchors.
 *
 * ARCHITECTURAL & PROVENANCE BOUNDARY:
 * - All GLB files under `public/models/` are authored 1:1 millimetre-scale
 *   visual silhouettes exported from Forma (not OEM CAD).
 * - Mount anchors control visual stage placement only and NEVER feed into
 *   Rust compatibility rules or `CaseProofModel` clearance calculations.
 */

export type FormaRgbPresetId = "amber" | "ice" | "violet" | "emerald" | "off";

export interface FormaRgbPreset {
  readonly id: FormaRgbPresetId;
  readonly label: string;
  readonly swatch: string;
  readonly ledColor: string;
  readonly emissiveColor: string;
  readonly emissiveIntensity: number;
  readonly lightColor: string;
  readonly lightIntensity: number;
}

/**
 * Tasteful Hybrid Realism lighting presets.
 * Pure red is intentionally excluded so red remains reserved strictly for
 * authoritative Rust compatibility breaches.
 */
export const FORMA_RGB_PRESETS: readonly FormaRgbPreset[] = [
  {
    id: "amber",
    label: "Amber",
    swatch: "#e58f3c",
    ledColor: "#f29538",
    emissiveColor: "#e58f3c",
    emissiveIntensity: 1.55,
    lightColor: "#ffb870",
    lightIntensity: 0.42,
  },
  {
    id: "ice",
    label: "Studio Ice",
    swatch: "#60c5ff",
    ledColor: "#7dd3fc",
    emissiveColor: "#38bdf8",
    emissiveIntensity: 1.5,
    lightColor: "#bae6fd",
    lightIntensity: 0.48,
  },
  {
    id: "violet",
    label: "Violet",
    swatch: "#a78bfa",
    ledColor: "#c4b5fd",
    emissiveColor: "#8b5cf6",
    emissiveIntensity: 1.55,
    lightColor: "#ddd6fe",
    lightIntensity: 0.44,
  },
  {
    id: "emerald",
    label: "Emerald",
    swatch: "#34d399",
    ledColor: "#6ee7b7",
    emissiveColor: "#10b981",
    emissiveIntensity: 1.45,
    lightColor: "#a7f3d0",
    lightIntensity: 0.4,
  },
  {
    id: "off",
    label: "Lights Off",
    swatch: "#475569",
    ledColor: "#334155",
    emissiveColor: "#000000",
    emissiveIntensity: 0,
    lightColor: "#ffffff",
    lightIntensity: 0,
  },
] as const;

export const FORMA_CASE_MODELS: Record<string, string> = {
  "case-cm-nr200p": "/models/cases/case-cm-nr200p.glb",
  "case-lian-li-q58": "/models/cases/case-lian-li-q58.glb",
  "case-lian-li-a4-h2o": "/models/cases/case-lian-li-a4-h2o.glb",
  "case-lian-li-o11-vision": "/models/cases/case-lian-li-o11-vision.glb",
  "case-fractal-north": "/models/cases/case-fractal-north.glb",
};

export const FORMA_PART_MODELS: Record<string, string> = {
  "gpu-msi-rtx-4070-ti-super-ventus-3x": "/models/parts/gpu-msi-rtx-4070-ti-super-ventus-3x.glb",
  "gpu-msi-rtx-4090-suprim-x": "/models/parts/gpu-msi-rtx-4090-suprim-x.glb",
  "gpu-nvidia-rtx-4080-super-fe": "/models/parts/gpu-nvidia-rtx-4080-super-fe.glb",
  "gpu-asus-proart-rtx-4070-super": "/models/parts/gpu-asus-proart-rtx-4070-super.glb",
  "gpu-amd-rx-7900-xtx-ref": "/models/parts/gpu-amd-rx-7900-xtx-ref.glb",
  "mb-asus-rog-strix-b650e-i": "/models/parts/mb-asus-rog-strix-b650e-i.glb",
  "mb-msi-mag-b650-tomahawk": "/models/parts/mb-msi-mag-b650-tomahawk.glb",
  "mb-asus-rog-strix-b760-i": "/models/parts/mb-asus-rog-strix-b760-i.glb",
  "mb-msi-mag-z790-tomahawk": "/models/parts/mb-msi-mag-z790-tomahawk.glb",
  "cooler-noctua-nh-l9x65": "/models/parts/cooler-noctua-nh-l9x65.glb",
  "cooler-noctua-nh-u12s": "/models/parts/cooler-noctua-nh-u12s.glb",
  "cooler-thermalright-axp90-x47": "/models/parts/cooler-thermalright-axp90-x47.glb",
  "cooler-noctua-nh-d12l": "/models/parts/cooler-noctua-nh-d12l.glb",
  "psu-corsair-sf750": "/models/parts/psu-corsair-sf750.glb",
  "psu-corsair-rm1000x": "/models/parts/psu-corsair-rm1000x.glb",
  "psu-corsair-sf1000": "/models/parts/psu-corsair-sf1000.glb",
  "psu-msi-mag-a850gl": "/models/parts/psu-msi-mag-a850gl.glb",
  "mem-gskill-trident-z5-32gb": "/models/parts/mem-gskill-trident-z5-32gb.glb",
  "mem-corsair-vengeance-32gb": "/models/parts/mem-corsair-vengeance-32gb.glb",
  "mem-kingston-fury-beast-rgb-32gb": "/models/parts/mem-kingston-fury-beast-rgb-32gb.glb",
  "cpu-amd-ryzen-5-7600": "/models/parts/cpu-amd-ryzen-5-7600.glb",
  "cpu-intel-i5-14600k": "/models/parts/cpu-intel-i5-14600k.glb",
  "cpu-amd-ryzen-7-7800x3d": "/models/parts/cpu-amd-ryzen-7-7800x3d.glb",
  "cpu-intel-i7-14700k": "/models/parts/cpu-intel-i7-14700k.glb",
};

export interface MountTransform {
  readonly position: Vec3;
  readonly rotation: Vec3;
  readonly explodeOffset: Vec3;
}

export interface CaseAnchorProfile {
  /** Stage grounding offset so chassis feet rest cleanly on the studio floor. */
  readonly stagePosition: Vec3;
  readonly interiorLightPosition: Vec3;
  readonly panelExplodeOffsets: Record<string, Vec3>;
  readonly slots: Record<Exclude<Category, "case">, MountTransform>;
  readonly gpuVertical?: MountTransform;
}

/** Converts Forma Z-up millimetre coordinates into glTF/Three.js Y-up metres. */
function mm(x: number, y: number, z: number): Vec3 {
  return [x * 0.001, z * 0.001, -y * 0.001];
}

export const FORMA_CASE_ANCHORS: Record<string, CaseAnchorProfile> = {
  "case-cm-nr200p": {
    stagePosition: [0, -0.022, 0],
    interiorLightPosition: mm(20, 0, 230),
    panelExplodeOffsets: {
      panel_glass: [0.16, 0, 0],
      panel_back: [-0.14, 0, 0],
      panel_top: [0, 0.13, 0],
      panel_front: [0, 0, -0.15],
    },
    slots: {
      motherboard: { position: mm(-71.2, -180, 94), rotation: [0, 0, 0], explodeOffset: [0.02, 0, 0] },
      cpu: { position: mm(-64.2, -98, 192), rotation: [0, 0, 0], explodeOffset: [0.045, 0, 0] },
      cooler: { position: mm(-67, -98, 192), rotation: [0, 0, 0], explodeOffset: [0.10, 0.02, 0] },
      memory: { position: mm(-69, -28.5, 192), rotation: [0, 0, 0], explodeOffset: [0.085, 0.015, 0] },
      psu: { position: mm(-40, 108, 204), rotation: [0, 0, 0], explodeOffset: [0.09, 0.04, -0.03] },
      gpu: { position: mm(-62, -178, 92), rotation: [0, 0, 0], explodeOffset: [0.11, -0.025, 0] },
    },
    gpuVertical: {
      position: mm(12, -178, 42),
      rotation: [0, 0, Math.PI / 2],
      explodeOffset: [0.12, 0, 0],
    },
  },
  "case-lian-li-q58": {
    stagePosition: [0, -0.022, 0],
    interiorLightPosition: mm(45, 0, 195),
    panelExplodeOffsets: {
      panel_glass: [0.15, 0, 0],
      panel_back: [-0.15, 0, 0],
      panel_top: [0, 0.12, 0],
      panel_front: [0, 0, -0.14],
    },
    slots: {
      motherboard: { position: mm(8.8, -161, 31), rotation: [0, 0, 0], explodeOffset: [0.02, 0, 0] },
      cpu: { position: mm(15.8, -79, 129), rotation: [0, 0, 0], explodeOffset: [0.045, 0, 0] },
      cooler: { position: mm(11, -78, 128), rotation: [0, 0, 0], explodeOffset: [0.095, 0.02, 0] },
      memory: { position: mm(11, -12.5, 124), rotation: [0, 0, 0], explodeOffset: [0.085, 0.015, 0] },
      psu: { position: mm(42, 86, 126), rotation: [0, 0, 0], explodeOffset: [0.09, 0.03, -0.02] },
      gpu: {
        position: mm(-7, -162, 178),
        rotation: [0, 0, -Math.PI / 2],
        explodeOffset: [-0.10, 0, 0],
      },
    },
  },
  "case-lian-li-a4-h2o": {
    stagePosition: [0, -0.022, 0],
    interiorLightPosition: mm(35, 0, 200),
    panelExplodeOffsets: {
      panel_glass: [0.14, 0, 0],
      panel_back: [-0.14, 0, 0],
      panel_top: [0, 0.11, 0],
      panel_front: [0, 0, -0.13],
    },
    slots: {
      motherboard: { position: mm(8.8, -155, 14), rotation: [0, 0, 0], explodeOffset: [0.02, 0, 0] },
      cpu: { position: mm(15.8, -73, 112), rotation: [0, 0, 0], explodeOffset: [0.045, 0, 0] },
      cooler: { position: mm(11, -72, 112), rotation: [0, 0, 0], explodeOffset: [0.09, 0.02, 0] },
      memory: { position: mm(11, -8.5, 102), rotation: [0, 0, 0], explodeOffset: [0.08, 0.015, 0] },
      psu: { position: mm(36, 86, 102), rotation: [0, 0, 0], explodeOffset: [0.085, 0.02, -0.02] },
      gpu: {
        position: mm(-5, -156, 158),
        rotation: [0, 0, -Math.PI / 2],
        explodeOffset: [-0.10, 0, 0],
      },
    },
  },
  "case-lian-li-o11-vision": {
    stagePosition: [0, -0.022, 0],
    interiorLightPosition: mm(55, 0, 340),
    panelExplodeOffsets: {
      panel_glass: [0.19, 0, 0],
      panel_back: [-0.18, 0, 0],
      panel_top: [0, 0.16, 0],
      panel_front: [0, 0, -0.19],
    },
    slots: {
      motherboard: { position: mm(-41.2, -228, 113.5), rotation: [0, 0, 0], explodeOffset: [0.025, 0, 0] },
      cpu: { position: mm(-34.2, -124, 326), rotation: [0, 0, 0], explodeOffset: [0.05, 0, 0] },
      cooler: { position: mm(-38, -124, 326), rotation: [0, 0, 0], explodeOffset: [0.12, 0.02, 0] },
      memory: { position: mm(-36, -35, 326), rotation: [0, 0, 0], explodeOffset: [0.09, 0.015, 0] },
      psu: { position: mm(-100, -148, 166), rotation: [0, Math.PI, 0], explodeOffset: [-0.12, 0, 0.03] },
      gpu: { position: mm(-37, -230, 227), rotation: [0, 0, 0], explodeOffset: [0.13, -0.02, 0] },
    },
    gpuVertical: {
      position: mm(20, -230, 120),
      rotation: [0, 0, Math.PI / 2],
      explodeOffset: [0.14, 0, 0],
    },
  },
  "case-fractal-north": {
    stagePosition: [0, -0.022, 0],
    interiorLightPosition: mm(30, 10, 340),
    panelExplodeOffsets: {
      panel_glass: [0.17, 0, 0],
      panel_back: [-0.16, 0, 0],
      panel_top: [0, 0.14, 0],
      panel_front: [0, 0, -0.17],
    },
    slots: {
      motherboard: { position: mm(-37, -214, 128), rotation: [0, 0, 0], explodeOffset: [0.025, 0, 0] },
      cpu: { position: mm(-30, -110, 340.5), rotation: [0, 0, 0], explodeOffset: [0.05, 0, 0] },
      cooler: { position: mm(-34, -110, 340.5), rotation: [0, 0, 0], explodeOffset: [0.12, 0.02, 0] },
      memory: { position: mm(-31.8, -21, 340.5), rotation: [0, 0, 0], explodeOffset: [0.09, 0.015, 0] },
      psu: { position: mm(-18, -140, 64), rotation: [0, 0, -Math.PI / 2], explodeOffset: [-0.11, 0, 0.03] },
      gpu: { position: mm(-32.8, -216, 241.5), rotation: [0, 0, 0], explodeOffset: [0.13, -0.02, 0] },
    },
    gpuVertical: {
      position: mm(24, -216, 148),
      rotation: [0, 0, Math.PI / 2],
      explodeOffset: [0.14, 0, 0],
    },
  },
};

export function hasFormaCaseModel(caseId: string | null | undefined): boolean {
  return Boolean(caseId && caseId in FORMA_CASE_MODELS && caseId in FORMA_CASE_ANCHORS);
}

export function getFormaRgbPreset(id: FormaRgbPresetId): FormaRgbPreset {
  return FORMA_RGB_PRESETS.find((p) => p.id === id) ?? FORMA_RGB_PRESETS[0]!;
}
