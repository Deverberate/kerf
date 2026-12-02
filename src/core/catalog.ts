import type { BoolFact } from "./generated/BoolFact";
import type { BuildState } from "./generated/BuildState";
import type { Category } from "./generated/Category";
import type { Component } from "./generated/Component";
import type { Confidence } from "./generated/Confidence";
import type { Port } from "./generated/Port";
import type { Provenance } from "./generated/Provenance";
import type { SourceKind } from "./generated/SourceKind";
import type { Spec } from "./generated/Spec";
import type { VerificationStatus } from "./generated/VerificationStatus";

export type {
  BoolFact,
  BuildState,
  Category,
  Component,
  Confidence,
  Port,
  Provenance,
  SourceKind,
  Spec,
  VerificationStatus,
};

/** Canonical catalog part type generated from Rust `rigfit_core::model::Component`. */
export type CatalogPart = Component;
/** Canonical spec type generated from Rust `rigfit_core::model::Spec`. */
export type CatalogSpec = Spec;
/** Canonical provenance type generated from Rust `rigfit_core::model::Provenance`. */
export type SpecProvenance = Provenance;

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
