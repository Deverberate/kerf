import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { loadEngine, type RigFitEngine } from "@/core/engine";
import type { BuildEvaluation } from "@/core/generated/BuildEvaluation";
import type { BuildState } from "@/core/generated/BuildState";
import type { Category } from "@/core/generated/Category";
import {
  createInitialWorkshopBuildState,
  serializeBuildCacheKey,
  useWorkshopBuilder,
} from "@/core/useWorkshopBuilder";

/**
 * M4.4c evaluation-cache correctness audit.
 *
 * The canonical cache may only answer for the exact complete BuildState it was
 * filled from. These tests prove every compatibility-relevant field is part of
 * the key, that identical states reuse an engine result, and that each distinct
 * configuration carries the engine's own result for that exact state.
 */

const L9X65 = "cooler-noctua-nh-l9x65";

/** Counts engine evaluations without disturbing the reference engine's results. */
function countingEngine(realEngine: RigFitEngine) {
  const counts = { evaluate: 0, candidates: 0 };
  const evaluations: BuildEvaluation[] = [];
  const engine: RigFitEngine = {
    ...realEngine,
    parts: () => realEngine.parts(),
    evaluate: (target: BuildState) => {
      counts.evaluate += 1;
      const evaluation = realEngine.evaluate(target);
      evaluations.push(evaluation);
      return evaluation;
    },
    evaluateCandidates: (target: BuildState, slot) => {
      counts.candidates += 1;
      return realEngine.evaluateCandidates(target, slot);
    },
    validateCatalog: (json) => realEngine.validateCatalog(json),
  };
  return { engine, counts, evaluations };
}

describe("M4.4c canonical evaluation cache", () => {
  it("keys every compatibility-relevant canonical field", () => {
    const base = createInitialWorkshopBuildState();
    const variants: BuildState[] = [
      { ...base, case: null },
      { ...base, motherboard: null },
      { ...base, cpu: null },
      { ...base, cooler: null },
      { ...base, memory: null },
      { ...base, gpu: "gpu-msi-rtx-4090-suprim-x" },
      { ...base, psu: null },
      { ...base, gpu_orientation: "vertical" },
      { ...base, panel_mode: "steel" },
      { ...base, uses_riser: true },
      { ...base, uses_riser: null },
      { ...base, bios_pcie_link_speed: "gen3" },
    ];

    const keys = new Set([serializeBuildCacheKey(base)]);
    for (const variant of variants) {
      keys.add(serializeBuildCacheKey(variant));
    }

    // 12 hand-made variants plus the base — none may collide.
    expect(keys.size).toBe(variants.length + 1);
    // A structurally identical state shares the key.
    expect(serializeBuildCacheKey(structuredClone(base))).toBe(serializeBuildCacheKey(base));
    // Unset orientation/panel defaults normalise to the engine's own defaults.
    expect(
      serializeBuildCacheKey({ ...base, gpu_orientation: undefined, panel_mode: undefined }),
    ).toBe(
      serializeBuildCacheKey({
        ...base,
        gpu_orientation: "horizontal",
        panel_mode: "steel",
      }),
    );
  });

  it("reuses one engine result per identical state and the engine's own result per distinct state", async () => {
    const realEngine = await loadEngine();
    const { engine, counts, evaluations } = countingEngine(realEngine);

    const { result } = renderHook(() => useWorkshopBuilder(engine));
    await waitFor(() => expect(result.current.buildEvaluation).not.toBeNull());

    const reference = (build: BuildState) => realEngine.evaluate(structuredClone(build));
    const check = () => {
      // The verdict shown is the engine's result for this exact canonical state.
      expect(result.current.buildEvaluation).toEqual(reference(result.current.build));
    };

    expect(counts.evaluate).toBe(1);
    check();

    // New configuration -> one evaluation, and the engine's own result.
    act(() => {
      result.current.setPanelMode("steel");
    });
    expect(counts.evaluate).toBe(2);
    expect(evaluations.at(-1)).toEqual(reference(result.current.build));
    check();

    // Returning to an already-evaluated state reuses it: no extra engine call.
    act(() => {
      result.current.setPanelMode("tempered_glass");
    });
    expect(counts.evaluate).toBe(2);
    check();

    act(() => {
      result.current.setGpuOrientation("vertical");
    });
    expect(counts.evaluate).toBe(3);
    check();

    act(() => {
      result.current.setUsesRiser(true);
    });
    expect(counts.evaluate).toBe(4);
    check();

    act(() => {
      result.current.setBiosPcieLinkSpeed("gen3");
    });
    expect(counts.evaluate).toBe(5);
    check();

    act(() => {
      result.current.removePart("cooler");
    });
    expect(result.current.build.cooler).toBeNull();
    expect(counts.evaluate).toBe(6);
    check();

    // Re-installing the cooler restores the exact pre-removal state -> cache hit.
    act(() => {
      result.current.installPart("cooler", L9X65);
    });
    expect(result.current.build.cooler).toBe(L9X65);
    expect(counts.evaluate).toBe(6);
    check();

    // Candidate batches are keyed by canonical build AND bay.
    const candidatesBefore = counts.candidates;
    act(() => {
      result.current.setActiveCategory("cooler" as Category);
    });
    expect(counts.candidates).toBe(candidatesBefore + 1);
    act(() => {
      result.current.setActiveCategory("gpu" as Category);
    });
    expect(counts.candidates).toBe(candidatesBefore + 1);
  });
});
