import init, {
  catalog_issues as catalogIssuesRaw,
  catalog_json as catalogJsonRaw,
  catalog_schema_version as catalogSchemaVersionRaw,
  engine_protocol_version as engineProtocolVersionRaw,
  evaluate as evaluateRaw,
  evaluate_candidates as evaluateCandidatesRaw,
  validate_catalog as validateCatalogRaw,
} from "./wasm/rigfit_wasm";

import type { BuildEvaluation } from "./generated/BuildEvaluation";
import type { BuildState } from "./generated/BuildState";
import type { CandidateBatchEvaluation } from "./generated/CandidateBatchEvaluation";
import type { CandidateBatchRequest } from "./generated/CandidateBatchRequest";
import type { Category } from "./generated/Category";
import type { Component } from "./generated/Component";
import type { ValidationIssue } from "./generated/ValidationIssue";

/**
 * The canonical TypeScript adapter over the Rust/WASM engine.
 *
 * Three jobs, and nothing else:
 *  1. load the WebAssembly module once and verify both engine protocol & catalog schema versions,
 *  2. validate inputs/outputs across the thin JSON boundary without reimplementing rules,
 *  3. expose canonical generated Rust types to callers.
 */

/** Must match `rigfit_core::ENGINE_PROTOCOL_VERSION`. */
export const EXPECTED_ENGINE_PROTOCOL_VERSION = 4;

/** Must match `rigfit_core::CATALOG_SCHEMA_VERSION`. */
export const EXPECTED_CATALOG_SCHEMA_VERSION = 2;

export type DataIssue = ValidationIssue;

export type EngineFailureKind = "init" | "schema" | "evaluate";

export class EngineFailure extends Error {
  readonly kind: EngineFailureKind;
  /** A second line the interface can show under the headline. */
  readonly detail: string | null;

  constructor(kind: EngineFailureKind, message: string, detail: string | null = null) {
    super(message);
    this.name = "EngineFailure";
    this.kind = kind;
    this.detail = detail;
  }
}

export interface RigFitEngine {
  readonly engineProtocolVersion: number;
  readonly catalogSchemaVersion: number;
  /** Alias for `engineProtocolVersion` used by existing shell chrome. */
  readonly schemaVersion: number;
  readonly dataIssues: ValidationIssue[];
  /** Every component in the embedded catalog, with specs, attrs, and typed BoolFacts. */
  parts(): Component[];
  evaluate(build: BuildState): BuildEvaluation;
  evaluateCandidates(build: BuildState, slot: Category): CandidateBatchEvaluation;
  validateCatalog(catalogJson: string): ValidationIssue[];
}

function describe(cause: unknown): string {
  if (cause instanceof Error) return cause.message;
  if (typeof cause === "string") return cause;
  return String(cause);
}

/** Verifies runtime WASM protocol and catalog schema versions against expected constants. */
export function assertProtocolHandshake(
  protocolVersion: number,
  catalogSchemaVersion: number,
): void {
  if (protocolVersion !== EXPECTED_ENGINE_PROTOCOL_VERSION) {
    throw new EngineFailure(
      "schema",
      `The engine bundle reports protocol v${protocolVersion}, but this interface requires v${EXPECTED_ENGINE_PROTOCOL_VERSION}.`,
      "The WebAssembly core is out of date. Run `npm run build:wasm`, then reload.",
    );
  }
  if (catalogSchemaVersion !== EXPECTED_CATALOG_SCHEMA_VERSION) {
    throw new EngineFailure(
      "schema",
      `The catalog reports schema v${catalogSchemaVersion}, but this interface requires v${EXPECTED_CATALOG_SCHEMA_VERSION}.`,
      "The hardware catalog schema is mismatched. Regenerate the WASM bundle and bindings.",
    );
  }
}

function runEvaluate(build: BuildState): BuildEvaluation {
  let raw: string;
  try {
    raw = evaluateRaw(JSON.stringify(build));
  } catch (cause) {
    throw new EngineFailure(
      "evaluate",
      "The engine rejected this build and returned no verdict.",
      describe(cause),
    );
  }

  try {
    return JSON.parse(raw) as BuildEvaluation;
  } catch (cause) {
    throw new EngineFailure(
      "evaluate",
      "The engine's answer could not be read.",
      describe(cause),
    );
  }
}

function runEvaluateCandidates(build: BuildState, slot: Category): CandidateBatchEvaluation {
  const request: CandidateBatchRequest = { build, slot };
  let raw: string;
  try {
    raw = evaluateCandidatesRaw(JSON.stringify(request));
  } catch (cause) {
    throw new EngineFailure(
      "evaluate",
      "The engine rejected the candidate evaluation request.",
      describe(cause),
    );
  }

  try {
    return JSON.parse(raw) as CandidateBatchEvaluation;
  } catch (cause) {
    throw new EngineFailure(
      "evaluate",
      "The engine's candidate batch response could not be read.",
      describe(cause),
    );
  }
}

function runValidateCatalog(catalogJson: string): ValidationIssue[] {
  let raw: string;
  try {
    raw = validateCatalogRaw(catalogJson);
  } catch (cause) {
    throw new EngineFailure(
      "evaluate",
      "Catalog validation rejected the payload.",
      describe(cause),
    );
  }

  try {
    return JSON.parse(raw) as ValidationIssue[];
  } catch (cause) {
    throw new EngineFailure(
      "evaluate",
      "Catalog validation output could not be read.",
      describe(cause),
    );
  }
}

async function boot(): Promise<RigFitEngine> {
  try {
    await init();
  } catch (cause) {
    throw new EngineFailure(
      "init",
      "The compatibility engine could not be loaded.",
      describe(cause),
    );
  }

  let protocolVersion: number;
  let catalogVersion: number;
  try {
    protocolVersion = engineProtocolVersionRaw();
    catalogVersion = catalogSchemaVersionRaw();
  } catch (cause) {
    throw new EngineFailure(
      "init",
      "The engine loaded but did not report protocol and catalog schema versions.",
      describe(cause),
    );
  }

  assertProtocolHandshake(protocolVersion, catalogVersion);

  let dataIssues: ValidationIssue[] = [];
  try {
    dataIssues = JSON.parse(catalogIssuesRaw()) as ValidationIssue[];
  } catch (cause) {
    throw new EngineFailure(
      "init",
      "The embedded hardware catalog issues could not be read.",
      describe(cause),
    );
  }

  let parts: Component[] = [];
  try {
    parts = JSON.parse(catalogJsonRaw()) as Component[];
  } catch (cause) {
    throw new EngineFailure(
      "init",
      "The embedded hardware catalog could not be read.",
      describe(cause),
    );
  }

  return {
    engineProtocolVersion: protocolVersion,
    catalogSchemaVersion: catalogVersion,
    schemaVersion: protocolVersion,
    dataIssues,
    parts: () => parts,
    evaluate: runEvaluate,
    evaluateCandidates: runEvaluateCandidates,
    validateCatalog: runValidateCatalog,
  };
}

let pending: Promise<RigFitEngine> | null = null;

/** Loads the engine once per page. Safe to call from several components. */
export function loadEngine(): Promise<RigFitEngine> {
  pending ??= boot();
  return pending;
}

/** Discards a failed load so the retry button can try again honestly. */
export function resetEngine(): void {
  pending = null;
}
