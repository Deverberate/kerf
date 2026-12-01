import type { Category } from "./generated/Category";

/**
 * Shapes for the catalog payload the wasm module hands over verbatim.
 *
 * These mirror `crates/rigfit-core/data/catalog.json`. They are read-only
 * display data: nothing here is used to compute a verdict, because the engine
 * has already done that. The interface only needs the provenance to show its
 * work.
 */

export type Confidence = "manufacturer" | "verified" | "derived" | "estimated" | "unknown";
export type Verification = "unverified" | "source_accessed" | "cross_checked";

export interface SpecProvenance {
  source_url: string | null;
  source_kind: string;
  confidence: Confidence;
  verification: Verification;
  last_checked: string;
  note?: string | null;
}

export interface CatalogSpec {
  value: number | null;
  unit: string;
  provenance: SpecProvenance;
}

export interface CatalogPart {
  id: string;
  category: Category;
  brand: string;
  model: string;
  provenance: SpecProvenance;
  price_inr?: CatalogSpec | null;
  specs: Record<string, CatalogSpec[]>;
  attrs: Record<string, string>;
  ports: { id: string; kind: string; capacity: number }[];
  notes: string[];
}

/** The payload accepted by `evaluate`: a component id per slot. */
export interface BuildRequest {
  case?: string;
  motherboard?: string;
  cpu?: string;
  cooler?: string;
  memory?: string;
  gpu?: string;
  psu?: string;
}

export const SLOT_ORDER: readonly Category[] = [
  "case",
  "motherboard",
  "cpu",
  "cooler",
  "memory",
  "gpu",
  "psu",
];

export const SLOT_LABEL: Record<Category, string> = {
  case: "Case",
  motherboard: "Board",
  cpu: "CPU",
  cooler: "Cooler",
  memory: "Memory",
  gpu: "GPU",
  psu: "PSU",
};
