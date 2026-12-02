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

  const buildRef = useRef<BuildState>(build);
  buildRef.current = build;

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
    (eng: RigFitEngine, target: BuildState): BuildEvaluation => {
      const key = serializeBuildCacheKey(target);
      const cached = evalCacheRef.current.get(key);
      if (cached) return cached;
      const fresh = eng.evaluate(target);
      setBoundedCache(evalCacheRef.current, key, fresh);
      return fresh;
    },
    [],
  );

  const evaluateCandidatesCached = useCallback(
    (eng: RigFitEngine, target: BuildState, slot: Category): CandidateBatchEvaluation => {
      const key = `${serializeBuildCacheKey(target)}::${slot}`;
      const cached = batchCacheRef.current.get(key);
      if (cached) return cached;
      const fresh = eng.evaluateCandidates(target, slot);
      setBoundedCache(batchCacheRef.current, key, fresh);
      return fresh;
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

  const applyMutation = useCallback(
    (mutator: (current: BuildState) => BuildState): boolean => {
      const current = buildRef.current;
      const nextBuild = mutator(current);
      if (serializeBuildCacheKey(current) === serializeBuildCacheKey(nextBuild)) {
        return true;
      }

      if (!engine) {
        return false;
      }

      const nextRev = ++revisionRef.current;
      try {
        // Validate + evaluate candidate build BEFORE committing state so failed
        // WASM evaluations never corrupt the installed build.
        const nextEval = evaluateCached(engine, nextBuild);
        const nextBatch = evaluateCandidatesCached(engine, nextBuild, activeCategory);
        if (nextRev !== revisionRef.current) return false;

        buildRef.current = nextBuild;
        setBuild(nextBuild);
        setBuildEvaluation(nextEval);
        setBatchEvaluation(nextBatch);
        setMutationError(null);
        return true;
      } catch (cause) {
        if (nextRev !== revisionRef.current) return false;
        setMutationError(toEngineFailure(cause));
        return false;
      }
    },
    [engine, activeCategory, evaluateCached, evaluateCandidatesCached],
  );

  const installPart = useCallback(
    (slot: Category, partId: string) =>
      applyMutation((current) => ({
        ...current,
        [slot]: partId,
      })),
    [applyMutation],
  );

  const removePart = useCallback(
    (slot: Category) =>
      applyMutation((current) => ({
        ...current,
        [slot]: null,
      })),
    [applyMutation],
  );

  const setGpuOrientation = useCallback(
    (gpu_orientation: GpuOrientation) =>
      applyMutation((current) => ({
        ...current,
        gpu_orientation,
      })),
    [applyMutation],
  );

  const setPanelMode = useCallback(
    (panel_mode: PanelMode) =>
      applyMutation((current) => ({
        ...current,
        panel_mode,
      })),
    [applyMutation],
  );

  const setUsesRiser = useCallback(
    (uses_riser: boolean | null) =>
      applyMutation((current) => ({
        ...current,
        uses_riser,
      })),
    [applyMutation],
  );

  const setBiosPcieLinkSpeed = useCallback(
    (bios_pcie_link_speed: BiosPcieLinkSpeed) =>
      applyMutation((current) => ({
        ...current,
        bios_pcie_link_speed,
      })),
    [applyMutation],
  );

  const parts = useMemo(() => (engine ? engine.parts() : []), [engine]);

  const partsById = useMemo(() => {
    const map = new Map<string, Component>();
    for (const part of parts) {
      map.set(part.id, part);
    }
    return map;
  }, [parts]);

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
    applyMutation(() => initial);
    setPreviewCandidateId(null);
    setSearchQuery("");
    setActiveCategoryState("gpu");
    setFocusedCandidateId(initial.gpu ?? null);
  }, [applyMutation]);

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
  };
}
