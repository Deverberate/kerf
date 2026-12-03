import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { EngineFailure, RigFitEngine } from "@/core/engine";
import { EngineFailure as EngineFailureError } from "@/core/engine";
import type { BiosPcieLinkSpeed } from "@/core/generated/BiosPcieLinkSpeed";
import type { BuildEvaluation } from "@/core/generated/BuildEvaluation";
import type { BuildState } from "@/core/generated/BuildState";
import type { CandidateBatchEvaluation } from "@/core/generated/CandidateBatchEvaluation";
import type { CandidateVerdictSummary } from "@/core/generated/CandidateVerdictSummary";
import type { Category } from "@/core/generated/Category";
import type { Component } from "@/core/generated/Component";
import type { GpuOrientation } from "@/core/generated/GpuOrientation";
import type { PanelMode } from "@/core/generated/PanelMode";

const MAX_CACHE_ENTRIES = 64;

/**
 * Bounded undo depth. Each entry stores only the ~11 canonical `BuildState`
 * fields needed to reverse one mutation — never an evaluation, verdict or
 * evidence snapshot (those are always re-derived by the engine).
 */
export const MUTATION_HISTORY_LIMIT = 20;

export type MutationKind = "install" | "replace" | "remove" | "configure" | "reset";

/**
 * Receipt for the most recent mutation attempt. `applied` and `restored` only
 * exist once the engine accepted the resulting canonical BuildState; `rejected`
 * means nothing was committed and no undo entry was created.
 */
export interface MutationReceipt {
  kind: MutationKind;
  slot: Category | null;
  label: string;
  status: "applied" | "restored" | "rejected";
  sequence: number;
}

/** One successful mutation, recording exactly what is needed to reverse it. */
export interface MutationHistoryEntry {
  id: number;
  kind: MutationKind;
  slot: Category | null;
  label: string;
  previousBuild: BuildState;
}

interface MutationSpec {
  kind: MutationKind;
  slot: Category | null;
  label: string;
}

/**
 * Authoritative initial workshop BuildState using verified catalog IDs.
 * Cooler bay intentionally begins empty (`null`) so users can test empty-slot
 * installation cleanly alongside populated slots.
 */
export function createInitialWorkshopBuildState(): BuildState {
  return {
    case: "case-cm-nr200p",
    motherboard: "mb-asus-rog-strix-b650e-i",
    cpu: "cpu-amd-ryzen-5-7600",
    cooler: null,
    memory: "mem-gskill-trident-z5-32gb",
    gpu: "gpu-msi-rtx-4090-suprim-x",
    psu: "psu-corsair-sf750",
    gpu_orientation: "horizontal",
    panel_mode: "steel",
    uses_riser: null,
    bios_pcie_link_speed: "unknown",
  };
}

/** Deterministic canonical cache key so logically equivalent BuildStates share entries. */
export function serializeBuildCacheKey(build: BuildState): string {
  return JSON.stringify({
    case: build.case ?? null,
    motherboard: build.motherboard ?? null,
    cpu: build.cpu ?? null,
    cooler: build.cooler ?? null,
    memory: build.memory ?? null,
    gpu: build.gpu ?? null,
    psu: build.psu ?? null,
    gpu_orientation: build.gpu_orientation ?? "horizontal",
    panel_mode: build.panel_mode ?? "steel",
    uses_riser: build.uses_riser ?? null,
    bios_pcie_link_speed: build.bios_pcie_link_speed ?? "unknown",
  });
}

function setBoundedCache<V>(cache: Map<string, V>, key: string, value: V): void {
  if (cache.has(key)) {
    cache.delete(key);
  } else if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, value);
}

function toEngineFailure(cause: unknown): EngineFailure {
  if (cause instanceof EngineFailureError) return cause;
  const detail = cause instanceof Error ? cause.message : String(cause);
  return new EngineFailureError(
    "evaluate",
    "The compatibility engine rejected this change; the previous build was preserved.",
    detail,
  );
}

export interface CandidateEntry {
  part: Component;
  summary: CandidateVerdictSummary | null;
}

export interface WorkshopBuilderController {
  /** Authoritative canonical BuildState (mutated only by explicit actions). */
  build: BuildState;
  /** Latest Rust/WASM evaluation of the installed `build`. */
  buildEvaluation: BuildEvaluation | null;
  /** Preview evaluation for `{ ...build, [activeCategory]: previewCandidateId }` if previewing an uninstalled part. */
  previewEvaluation: BuildEvaluation | null;
  /** Active evaluation rendered in WHY drawer (`previewEvaluation ?? buildEvaluation`). */
  inspectedEvaluation: BuildEvaluation | null;
  /** True when WHY drawer is displaying an uninstalled preview candidate. */
  isPreviewingUninstalled: boolean;
  /** Batch verdict summaries for all parts in `activeCategory`. */
  batchEvaluation: CandidateBatchEvaluation | null;
  /** All parts belonging to `activeCategory` paired with their Rust candidate summary. */
  candidatesForSlot: CandidateEntry[];
  /** Search-filtered candidates for `activeCategory` (pure UI filter; zero WASM calls). */
  filteredCandidates: CandidateEntry[];
  /** Map of all catalog components by ID. */
  partsById: Map<string, Component>;
  /** UI interaction state kept strictly separate from `BuildState`. */
  activeCategory: Category;
  searchQuery: string;
  focusedCandidateId: string | null;
  previewCandidateId: string | null;
  previewPart: Component | null;
  mutationError: EngineFailure | null;
  clearMutationError: () => void;
  setActiveCategory: (category: Category) => void;
  setSearchQuery: (query: string) => void;
  setFocusedCandidateId: (partId: string | null) => void;
  previewCandidate: (partId: string) => void;
  clearPreview: () => void;
  installPart: (slot: Category, partId: string) => boolean;
  removePart: (slot: Category) => boolean;
  setGpuOrientation: (orientation: GpuOrientation) => boolean;
  setPanelMode: (panelMode: PanelMode) => boolean;
  setUsesRiser: (usesRiser: boolean | null) => boolean;
  setBiosPcieLinkSpeed: (speed: BiosPcieLinkSpeed) => boolean;
  resetBuild: () => void;
  /** Most recent mutation attempt and whether the engine accepted it. */
  lastMutation: MutationReceipt | null;
  /** Number of successful mutations currently reversible, in reverse order. */
  undoDepth: number;
  historyLimit: number;
  /** True only when a successful mutation can be reversed. */
  canUndo: boolean;
  /** `Undo Remove <part>` — the exact mutation the undo action would reverse. */
  undoLabel: string | null;
  /** Reverses the newest successful mutation once the engine accepts the prior build. */
  undo: () => boolean;
}

export function useWorkshopBuilder(engine: RigFitEngine | null): WorkshopBuilderController {
  const [build, setBuild] = useState<BuildState>(createInitialWorkshopBuildState);
  const [buildEvaluation, setBuildEvaluation] = useState<BuildEvaluation | null>(null);
  const [batchEvaluation, setBatchEvaluation] = useState<CandidateBatchEvaluation | null>(null);
  const [previewEvaluation, setPreviewEvaluation] = useState<BuildEvaluation | null>(null);

  const [activeCategory, setActiveCategoryState] = useState<Category>("gpu");
  const [searchQuery, setSearchQuery] = useState("");
  const [focusedCandidateId, setFocusedCandidateId] = useState<string | null>(
    "gpu-msi-rtx-4090-suprim-x",
  );
  const [previewCandidateId, setPreviewCandidateId] = useState<string | null>(null);
  const [mutationError, setMutationError] = useState<EngineFailure | null>(null);
  const [lastMutation, setLastMutation] = useState<MutationReceipt | null>(null);
  const [history, setHistory] = useState<MutationHistoryEntry[]>([]);

  const buildRef = useRef<BuildState>(build);
  buildRef.current = build;

  const historyRef = useRef<MutationHistoryEntry[]>(history);
  historyRef.current = history;

  /** Monotonic counter so receipts and history entries stay distinguishable. */
  const sequenceRef = useRef(0);

  const revisionRef = useRef(0);
  const evalCacheRef = useRef<Map<string, BuildEvaluation>>(new Map());
  const batchCacheRef = useRef<Map<string, CandidateBatchEvaluation>>(new Map());
  const lastEngineRef = useRef<RigFitEngine | null>(null);

  if (lastEngineRef.current !== engine) {
    lastEngineRef.current = engine;
    evalCacheRef.current.clear();
    batchCacheRef.current.clear();
  }

  const evaluateCached = useCallback(
    (eng: RigFitEngine, target: BuildState, fresh = false): BuildEvaluation => {
      const key = serializeBuildCacheKey(target);
      if (!fresh) {
        const cached = evalCacheRef.current.get(key);
        if (cached) return cached;
      }
      const result = eng.evaluate(target);
      setBoundedCache(evalCacheRef.current, key, result);
      return result;
    },
    [],
  );

  const evaluateCandidatesCached = useCallback(
    (eng: RigFitEngine, target: BuildState, slot: Category, fresh = false): CandidateBatchEvaluation => {
      const key = `${serializeBuildCacheKey(target)}::${slot}`;
      if (!fresh) {
        const cached = batchCacheRef.current.get(key);
        if (cached) return cached;
      }
      const result = eng.evaluateCandidates(target, slot);
      setBoundedCache(batchCacheRef.current, key, result);
      return result;
    },
    [],
  );

  // Sync installed build & candidate batch whenever engine, build, or active slot changes.
  useEffect(() => {
    if (!engine) {
      setBuildEvaluation(null);
      setBatchEvaluation(null);
      return;
    }

    const revision = ++revisionRef.current;
    try {
      const nextEval = evaluateCached(engine, build);
      const nextBatch = evaluateCandidatesCached(engine, build, activeCategory);
      if (revision !== revisionRef.current) return;
      setBuildEvaluation(nextEval);
      setBatchEvaluation(nextBatch);
    } catch (cause) {
      if (revision !== revisionRef.current) return;
      setMutationError(toEngineFailure(cause));
    }
  }, [engine, build, activeCategory, evaluateCached, evaluateCandidatesCached]);

  // Evaluate preview candidate lazily only when previewing a different part than installed.
  useEffect(() => {
    if (!engine || !previewCandidateId) {
      setPreviewEvaluation(null);
      return;
    }

    const installedInSlot = build[activeCategory] ?? null;
    if (installedInSlot === previewCandidateId) {
      setPreviewEvaluation(null);
      return;
    }

    const revision = revisionRef.current;
    try {
      const previewBuild: BuildState = {
        ...build,
        [activeCategory]: previewCandidateId,
      };
      const nextPreview = evaluateCached(engine, previewBuild);
      if (revision !== revisionRef.current) return;
      setPreviewEvaluation(nextPreview);
    } catch (cause) {
      if (revision !== revisionRef.current) return;
      setMutationError(toEngineFailure(cause));
      setPreviewEvaluation(null);
    }
  }, [engine, build, activeCategory, previewCandidateId, evaluateCached]);

  const parts = useMemo(() => (engine ? engine.parts() : []), [engine]);

  const partsById = useMemo(() => {
    const map = new Map<string, Component>();
    for (const part of parts) {
      map.set(part.id, part);
    }
    return map;
  }, [parts]);

  const rejectMutation = useCallback((spec: MutationSpec, message: string, detail: string) => {
    setMutationError(new EngineFailureError("evaluate", message, detail));
    setLastMutation({
      kind: spec.kind,
      slot: spec.slot,
      label: spec.label,
      status: "rejected",
      sequence: ++sequenceRef.current,
    });
    return false;
  }, []);

  /**
   * Single transactional write path for canonical `BuildState`.
   *
   * The mutated build is evaluated by the Rust engine BEFORE it is committed, so
   * the installed state, the visible verdict and the undo history can never claim
   * a build the engine did not accept. Only an accepted mutation earns an undo
   * entry; preview/focus/search never reach this function at all.
   */
  const applyMutation = useCallback(
    (mutator: (current: BuildState) => BuildState, spec: MutationSpec): boolean => {
      const current = buildRef.current;
      const nextBuild = mutator(current);
      if (serializeBuildCacheKey(current) === serializeBuildCacheKey(nextBuild)) {
        return true;
      }

      if (!engine) {
        return rejectMutation(
          spec,
          "The compatibility engine is not ready; no change was applied.",
          "WASM engine unavailable.",
        );
      }

      const nextRev = ++revisionRef.current;
      try {
        const nextEval = evaluateCached(engine, nextBuild);
        const nextBatch = evaluateCandidatesCached(engine, nextBuild, activeCategory);
        if (nextRev !== revisionRef.current) return false;

        const nextHistory = [
          ...historyRef.current,
          {
            id: ++sequenceRef.current,
            kind: spec.kind,
            slot: spec.slot,
            label: spec.label,
            previousBuild: current,
          },
        ].slice(-MUTATION_HISTORY_LIMIT);

        historyRef.current = nextHistory;
        buildRef.current = nextBuild;
        setHistory(nextHistory);
        setBuild(nextBuild);
        setBuildEvaluation(nextEval);
        setBatchEvaluation(nextBatch);
        setMutationError(null);
        setLastMutation({
          kind: spec.kind,
          slot: spec.slot,
          label: spec.label,
          status: "applied",
          sequence: sequenceRef.current,
        });
        return true;
      } catch (cause) {
        if (nextRev !== revisionRef.current) return false;
        setMutationError(toEngineFailure(cause));
        setLastMutation({
          kind: spec.kind,
          slot: spec.slot,
          label: spec.label,
          status: "rejected",
          sequence: ++sequenceRef.current,
        });
        return false;
      }
    },
    [engine, activeCategory, evaluateCached, evaluateCandidatesCached, rejectMutation],
  );

  const installPart = useCallback(
    (slot: Category, partId: string) => {
      const part = partsById.get(partId) ?? null;
      if (!part) {
        return rejectMutation(
          { kind: "install", slot, label: `Install ${partId}` },
          "That component is not in the catalog; no change was applied.",
          `Unknown component id "${partId}".`,
        );
      }

      // Slot identity is enforced before any state can change, so a component can
      // never appear in a bay it does not belong to.
      if (part.category !== slot) {
        return rejectMutation(
          { kind: "install", slot, label: `Install ${part.brand} ${part.model}` },
          `That component cannot be installed into the ${slot} bay; no change was applied.`,
          `Catalog category "${part.category}" does not match slot "${slot}".`,
        );
      }

      const installedId = buildRef.current[slot] ?? null;
      const installedPart = installedId ? (partsById.get(installedId) ?? null) : null;

      if (installedPart && installedId !== partId) {
        return applyMutation((current) => ({ ...current, [slot]: partId }), {
          kind: "replace",
          slot,
          label: `Replace ${installedPart.brand} ${installedPart.model} with ${part.brand} ${part.model}`,
        });
      }

      return applyMutation((current) => ({ ...current, [slot]: partId }), {
        kind: "install",
        slot,
        label: `Install ${part.brand} ${part.model}`,
      });
    },
    [applyMutation, partsById, rejectMutation],
  );

  const removePart = useCallback(
    (slot: Category) => {
      const installedId = buildRef.current[slot] ?? null;
      const installedPart = installedId ? (partsById.get(installedId) ?? null) : null;
      return applyMutation((current) => ({ ...current, [slot]: null }), {
        kind: "remove",
        slot,
        label: installedPart
          ? `Remove ${installedPart.brand} ${installedPart.model}`
          : `Clear ${slot} bay`,
      });
    },
    [applyMutation, partsById],
  );

  const setGpuOrientation = useCallback(
    (gpu_orientation: GpuOrientation) =>
      applyMutation((current) => ({ ...current, gpu_orientation }), {
        kind: "configure",
        slot: null,
        label: `Set GPU mount to ${gpu_orientation}`,
      }),
    [applyMutation],
  );

  const setPanelMode = useCallback(
    (panel_mode: PanelMode) =>
      applyMutation((current) => ({ ...current, panel_mode }), {
        kind: "configure",
        slot: null,
        label: `Set side panel to ${panel_mode === "tempered_glass" ? "tempered glass" : "steel"}`,
      }),
    [applyMutation],
  );

  const setUsesRiser = useCallback(
    (uses_riser: boolean | null) =>
      applyMutation((current) => ({ ...current, uses_riser }), {
        kind: "configure",
        slot: null,
        label: `Set riser installation to ${
          uses_riser === true ? "installed" : uses_riser === false ? "none" : "unconfirmed"
        }`,
      }),
    [applyMutation],
  );

  const setBiosPcieLinkSpeed = useCallback(
    (bios_pcie_link_speed: BiosPcieLinkSpeed) =>
      applyMutation((current) => ({ ...current, bios_pcie_link_speed }), {
        kind: "configure",
        slot: null,
        label: `Set BIOS PCIe link speed to ${bios_pcie_link_speed}`,
      }),
    [applyMutation],
  );

  const setActiveCategory = useCallback(
    (category: Category) => {
      setActiveCategoryState(category);
      setPreviewCandidateId(null);
      setSearchQuery("");
      const installed = buildRef.current[category] ?? null;
      const firstForSlot = parts.find((p) => p.category === category)?.id ?? null;
      setFocusedCandidateId(installed ?? firstForSlot);
    },
    [parts],
  );

  const previewCandidate = useCallback((partId: string) => {
    setFocusedCandidateId(partId);
    setPreviewCandidateId(partId);
  }, []);

  const clearPreview = useCallback(() => {
    setPreviewCandidateId(null);
  }, []);

  const resetBuild = useCallback(() => {
    const initial = createInitialWorkshopBuildState();
    applyMutation(() => initial, {
      kind: "reset",
      slot: null,
      label: "Reset build to the workshop baseline",
    });
    setPreviewCandidateId(null);
    setSearchQuery("");
    setActiveCategoryState("gpu");
    setFocusedCandidateId(initial.gpu ?? null);
  }, [applyMutation]);

  /**
   * Reverses the newest accepted mutation.
   *
   * The restored canonical build is evaluated first; a rejected undo leaves the
   * current build, verdict and undo history exactly as they were.
   */
  const undo = useCallback((): boolean => {
    const entry = historyRef.current[historyRef.current.length - 1];
    if (!entry) return false;

    if (!engine) {
      return rejectMutation(
        { kind: entry.kind, slot: entry.slot, label: `Undo ${entry.label}` },
        "The compatibility engine is not ready; undo did not run.",
        "WASM engine unavailable.",
      );
    }

    const nextRev = ++revisionRef.current;
    try {
      // Force a real re-evaluation of the restored build: undo must be accepted
      // by the engine now, not merely replayed from a cached envelope.
      const restoredEval = evaluateCached(engine, entry.previousBuild, true);
      const restoredBatch = evaluateCandidatesCached(
        engine,
        entry.previousBuild,
        activeCategory,
        true,
      );
      if (nextRev !== revisionRef.current) return false;

      const nextHistory = historyRef.current.slice(0, -1);
      historyRef.current = nextHistory;
      buildRef.current = entry.previousBuild;
      setHistory(nextHistory);
      setBuild(entry.previousBuild);
      setBuildEvaluation(restoredEval);
      setBatchEvaluation(restoredBatch);
      setMutationError(null);
      setLastMutation({
        kind: entry.kind,
        slot: entry.slot,
        label: entry.label,
        status: "restored",
        sequence: ++sequenceRef.current,
      });
      return true;
    } catch (cause) {
      if (nextRev !== revisionRef.current) return false;
      return rejectMutation(
        { kind: entry.kind, slot: entry.slot, label: `Undo ${entry.label}` },
        "The compatibility engine rejected the undo; the current build was preserved.",
        cause instanceof Error ? cause.message : String(cause),
      );
    }
  }, [engine, activeCategory, evaluateCached, evaluateCandidatesCached, rejectMutation]);

  const clearMutationError = useCallback(() => setMutationError(null), []);

  const candidatesForSlot: CandidateEntry[] = useMemo(() => {
    const summaryMap = new Map<string, CandidateVerdictSummary>();
    if (batchEvaluation && batchEvaluation.slot === activeCategory) {
      for (const item of batchEvaluation.candidates) {
        summaryMap.set(item.part_id, item);
      }
    }
    return parts
      .filter((part) => part.category === activeCategory)
      .map((part) => ({
        part,
        summary: summaryMap.get(part.id) ?? null,
      }));
  }, [parts, activeCategory, batchEvaluation]);

  const filteredCandidates: CandidateEntry[] = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    if (!needle) return candidatesForSlot;
    return candidatesForSlot.filter(({ part }) => {
      const hay = `${part.brand} ${part.model} ${part.id}`.toLowerCase();
      return hay.includes(needle);
    });
  }, [candidatesForSlot, searchQuery]);

  const previewPart = useMemo(() => {
    if (previewCandidateId) {
      return partsById.get(previewCandidateId) ?? null;
    }
    const installedId = build[activeCategory] ?? null;
    if (installedId) {
      return partsById.get(installedId) ?? null;
    }
    return candidatesForSlot[0]?.part ?? null;
  }, [previewCandidateId, build, activeCategory, partsById, candidatesForSlot]);

  const isPreviewingUninstalled = Boolean(
    previewCandidateId && previewCandidateId !== (build[activeCategory] ?? null),
  );

  const inspectedEvaluation =
    isPreviewingUninstalled && previewEvaluation ? previewEvaluation : buildEvaluation;

  const undoLabel =
    history.length > 0 ? `Undo ${history[history.length - 1]!.label}` : null;

  return {
    build,
    buildEvaluation,
    previewEvaluation,
    inspectedEvaluation,
    isPreviewingUninstalled,
    batchEvaluation,
    candidatesForSlot,
    filteredCandidates,
    partsById,
    activeCategory,
    searchQuery,
    focusedCandidateId,
    previewCandidateId,
    previewPart,
    mutationError,
    clearMutationError,
    setActiveCategory,
    setSearchQuery,
    setFocusedCandidateId,
    previewCandidate,
    clearPreview,
    installPart,
    removePart,
    setGpuOrientation,
    setPanelMode,
    setUsesRiser,
    setBiosPcieLinkSpeed,
    resetBuild,
    lastMutation,
    undoDepth: history.length,
    historyLimit: MUTATION_HISTORY_LIMIT,
    canUndo: history.length > 0,
    undoLabel,
    undo,
  };
}
