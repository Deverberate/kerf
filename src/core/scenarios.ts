import type { BuildRequest } from "./catalog";

/**
 * Four real builds, all evaluated by the engine. Nothing here decides a
 * verdict, and no price or dimension is restated: each entry only selects
 * component ids out of the embedded catalog.
 *
 * Every build is arranged to land on a different one of the four verdict states
 * so the interface's handling of each can be seen and checked.
 */

export interface Scenario {
  id: string;
  label: string;
  /** Shown under the tab label. Describes the build, not its verdict. */
  summary: string;
  build: BuildRequest;
}

export const SCENARIOS: readonly Scenario[] = [
  {
    id: "mid-tower",
    label: "Mid-tower",
    summary: "O11 Vision with a 4090 SUPRIM X and an ATX supply",
    build: {
      case: "case-lian-li-o11-vision",
      motherboard: "mb-msi-mag-b650-tomahawk",
      cpu: "cpu-amd-ryzen-5-7600",
      cooler: "cooler-noctua-nh-u12s",
      memory: "mem-gskill-trident-z5-32gb",
      gpu: "gpu-msi-rtx-4090-suprim-x",
      psu: "psu-corsair-rm1000x",
    },
  },
  {
    id: "q58-tight",
    label: "Q58 tight",
    summary: "A 65 mm cooler in a 67 mm space",
    build: {
      case: "case-lian-li-q58",
      motherboard: "mb-asus-rog-strix-b650e-i",
      cpu: "cpu-amd-ryzen-5-7600",
      cooler: "cooler-noctua-nh-l9x65",
      memory: "mem-gskill-trident-z5-32gb",
      gpu: "gpu-msi-rtx-4070-ti-super-ventus-3x",
      psu: "psu-corsair-sf750",
    },
  },
  {
    id: "q58-4090",
    label: "Q58 + 4090",
    summary: "The rejected build: a 336 mm card in a 320 mm case",
    build: {
      case: "case-lian-li-q58",
      motherboard: "mb-asus-rog-strix-b650e-i",
      cpu: "cpu-amd-ryzen-5-7600",
      cooler: "cooler-noctua-nh-l9x65",
      memory: "mem-gskill-trident-z5-32gb",
      gpu: "gpu-msi-rtx-4090-suprim-x",
      psu: "psu-corsair-sf750",
    },
  },
  {
    id: "a4-h2o",
    label: "A4-H2O",
    summary: "A case that publishes no PSU length, and no cooler chosen",
    build: {
      case: "case-lian-li-a4-h2o",
      motherboard: "mb-asus-rog-strix-b650e-i",
      cpu: "cpu-amd-ryzen-5-7600",
      memory: "mem-gskill-trident-z5-32gb",
      gpu: "gpu-msi-rtx-4070-ti-super-ventus-3x",
      psu: "psu-corsair-sf750",
    },
  },
];

export const DEFAULT_SCENARIO_ID = "q58-4090";

export function scenarioById(id: string): Scenario {
  return SCENARIOS.find((scenario) => scenario.id === id) ?? SCENARIOS[0]!;
}
