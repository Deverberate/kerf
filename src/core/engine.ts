import init, {
  catalog_issues as catalogIssuesRaw,
  catalog_json as catalogJsonRaw,
  evaluate as evaluateRaw,
  schema_version as schemaVersionRaw,
} from "./wasm/rigfit_wasm";

import type { BuildEvaluation } from "./generated/BuildEvaluation";
import type { BuildRequest, CatalogPart } from "./catalog";

/**
 * The TypeScript façade over the Rust core.
 *
 * Three jobs, and nothing else:
 *  1. load the WebAssembly module once and share it,
 *  2. refuse to run against a bundle built from a different schema,
 *  3. hand back the engine's payload as a typed object.
 *
 * No compatibility logic lives here. If a number appears on screen, it came out
 * of `evaluate` in this file's return value.
 */

/** Must match `rigfit_core::SCHEMA_VERSION`. */
export const EXPECTED_SCHEMA_VERSION = 3;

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

export interface DataIssue {
  component_id: string;
  message: string;
}

export interface RigFitEngine {
  readonly schemaVersion: number;
  readonly dataIssues: DataIssue[];
  /** Every component in the embedded catalog, with its provenance. */
  parts(): CatalogPart[];
  evaluate(build: BuildRequest): BuildEvaluation;
}

function describe(cause: unknown): string {
  if (cause instanceof Error) return cause.message;
  if (typeof cause === "string") return cause;
  return String(cause);
}

function runEvaluate(build: BuildRequest): BuildEvaluation {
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

  let version: number;
  try {
    version = schemaVersionRaw();
  } catch (cause) {
    throw new EngineFailure(
      "init",
      "The engine loaded but did not report a schema version.",
      describe(cause),
    );
  }

  // A mismatched bundle is the one failure that would be invisible and wrong:
  // the page would render, using a payload shape the engine no longer produces.
  if (version !== EXPECTED_SCHEMA_VERSION) {
    throw new EngineFailure(
      "schema",
      `The engine bundle reports schema v${version}, but this interface was built for v${EXPECTED_SCHEMA_VERSION}.`,
      "The WebAssembly core is out of date. Run `npm run build:wasm`, then reload.",
    );
  }

  let dataIssues: DataIssue[] = [];
  try {
    dataIssues = JSON.parse(catalogIssuesRaw()) as DataIssue[];
  } catch (cause) {
    throw new EngineFailure(
      "init",
      "The embedded hardware catalog could not be read.",
      describe(cause),
    );
  }

  let parts: CatalogPart[] = [];
  try {
    parts = JSON.parse(catalogJsonRaw()) as CatalogPart[];
  } catch (cause) {
    throw new EngineFailure(
      "init",
      "The embedded hardware catalog could not be read.",
      describe(cause),
    );
  }

  return {
    schemaVersion: version,
    dataIssues,
    parts: () => parts,
    evaluate: runEvaluate,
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
