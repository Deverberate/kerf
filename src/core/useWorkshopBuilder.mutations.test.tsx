import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { buildPlacementModel } from "@/components/bench/placementModel";
import { EngineFailure, loadEngine, type RigFitEngine } from "@/core/engine";
import type { BuildState } from "@/core/generated/BuildState";
import {
  MUTATION_HISTORY_LIMIT,
  useWorkshopBuilder,
  type WorkshopBuilderController,
} from "@/core/useWorkshopBuilder";

/**
 * M4.4c — placement, swapping, removal and undo against the real Rust/WASM engine.
 *
 * Every assertion here is about a state transition, not about a control existing:
 * what the canonical BuildState became, what the engine returned for it, and what
 * the undo ledger recorded. No verdict in this file is authored in TypeScript.
 */

const SUPRIM = "gpu-msi-rtx-4090-suprim-x";
const VENTUS = "gpu-msi-rtx-4070-ti-super-ventus-3x";
const L9X65 = "cooler-noctua-nh-l9x65";

/** Real engine, with a switch that makes the next evaluation fail like a bad WASM call. */
function guardedEngine(realEngine: RigFitEngine) {
  let failing = false;
  const engine: RigFitEngine = {
    ...realEngine,
    parts: () => realEngine.parts(),
    evaluate: (target: BuildState) => {
      if (failing) {
        throw new EngineFailure("evaluate", "Simulated WASM rejection", "invalid build state");
      }
      return realEngine.evaluate(target);
    },
    evaluateCandidates: (target: BuildState, slot) => realEngine.evaluateCandidates(target, slot),
    validateCatalog: (json) => realEngine.validateCatalog(json),
  };
  return {
    engine,
    fail: () => {
      failing = true;
    },
    recover: () => {
      failing = false;
    },
  };
}

async function renderBuilder(engine?: RigFitEngine) {
  const resolved = engine ?? (await loadEngine());
  const rendered = renderHook(() => useWorkshopBuilder(resolved));
  await waitFor(() => expect(rendered.result.current.buildEvaluation).not.toBeNull());
  return { ...rendered, engine: resolved };
}

function snapshot(result: { current: WorkshopBuilderController }): BuildState {
  return structuredClone(result.current.build);
}

describe("M4.4c placement into an empty slot", () => {
  it("installs only on explicit action, then reports the engine's own verdict and history", async () => {
    const { result, engine } = await renderBuilder();

    expect(result.current.build.cooler).toBeNull();
    expect(result.current.canUndo).toBe(false);
    expect(result.current.undoLabel).toBeNull();
    expect(result.current.lastMutation).toBeNull();

    let installed = false;
    act(() => {
      installed = result.current.installPart("cooler", L9X65);
    });

    expect(installed).toBe(true);
    expect(result.current.build.cooler).toBe(L9X65);
    // The installed 4090 still leads the envelope; the cooler rule itself passes,
    // and the verdict shown is exactly the engine's evaluation of the new build.
    expect(result.current.buildEvaluation?.primary_rule_id).toBe("gpu_length");
    expect(
      result.current.buildEvaluation?.rules.find((rule) => rule.rule_id === "cooler_height")
        ?.outcome,
    ).toBe("COMPATIBLE");
    expect(result.current.buildEvaluation).toEqual(engine.evaluate(result.current.build));
    expect(result.current.canUndo).toBe(true);
    expect(result.current.undoDepth).toBe(1);
    expect(result.current.lastMutation).toMatchObject({
      kind: "install",
      slot: "cooler",
      status: "applied",
    });
    expect(result.current.undoLabel).toMatch(/^Undo Install .*NH-L9x65$/);
  });
});

describe("M4.4c preview is never a mutation", () => {
  it("previews and cancels without touching canonical BuildState or the undo ledger", async () => {
    const { result } = await renderBuilder();

    act(() => {
      result.current.setActiveCategory("gpu");
    });
    act(() => {
      result.current.previewCandidate(VENTUS);
    });

    await waitFor(() => expect(result.current.previewEvaluation).not.toBeNull());
    expect(result.current.build.gpu).toBe(SUPRIM);
    expect(result.current.isPreviewingUninstalled).toBe(true);
    expect(result.current.inspectedEvaluation?.verdict).toBe("COMPATIBLE");
    expect(result.current.undoDepth).toBe(0);
    expect(result.current.canUndo).toBe(false);
    expect(result.current.lastMutation).toBeNull();

    act(() => {
      result.current.clearPreview();
    });

    expect(result.current.previewEvaluation).toBeNull();
    expect(result.current.isPreviewingUninstalled).toBe(false);
    expect(result.current.build.gpu).toBe(SUPRIM);
    expect(result.current.buildEvaluation?.verdict).toBe("INCOMPATIBLE");
    expect(result.current.undoDepth).toBe(0);
    expect(result.current.lastMutation).toBeNull();
  });
});

describe("M4.4c swapping", () => {
  it("keeps the installed part until confirmation, then changes exactly that slot", async () => {
    const { result } = await renderBuilder();

    act(() => {
      result.current.previewCandidate(VENTUS);
    });
    await waitFor(() => expect(result.current.previewEvaluation).not.toBeNull());
    expect(result.current.build.gpu).toBe(SUPRIM);

    const before = snapshot(result);

    let replaced = false;
    act(() => {
      replaced = result.current.installPart("gpu", VENTUS);
    });

    expect(replaced).toBe(true);
    expect(result.current.build.gpu).toBe(VENTUS);
    expect(result.current.isPreviewingUninstalled).toBe(false);
    expect(result.current.buildEvaluation?.verdict).toBe("COMPATIBLE");
    expect(result.current.lastMutation).toMatchObject({
      kind: "replace",
      slot: "gpu",
      status: "applied",
    });
    expect(result.current.undoLabel).toMatch(/^Undo Replace .*4090.* with .*4070 Ti SUPER/);

    // Slot identity: only the GPU changed; no other bay, config or duplicate.
    const after = result.current.build;
    expect(after.case).toBe(before.case);
    expect(after.motherboard).toBe(before.motherboard);
    expect(after.cpu).toBe(before.cpu);
    expect(after.cooler).toBe(before.cooler);
    expect(after.memory).toBe(before.memory);
    expect(after.psu).toBe(before.psu);
    expect(after.gpu_orientation).toBe(before.gpu_orientation);
    expect(after.panel_mode).toBe(before.panel_mode);
    expect(after.uses_riser).toBe(before.uses_riser);
    expect(after.bios_pcie_link_speed).toBe(before.bios_pcie_link_speed);
    expect(result.current.undoDepth).toBe(1);
  });
});

describe("M4.4c transactional failure", () => {
  it("leaves build, verdict and history untouched when an installation is rejected", async () => {
    const guard = guardedEngine(await loadEngine());
    const { result, engine } = await renderBuilder(guard.engine);
    const before = snapshot(result);
    const evaluationBefore = result.current.buildEvaluation;

    guard.fail();
    let installed = true;
    act(() => {
      installed = result.current.installPart("cooler", L9X65);
    });

    expect(installed).toBe(false);
    expect(result.current.build).toEqual(before);
    expect(result.current.buildEvaluation).toBe(evaluationBefore);
    expect(result.current.undoDepth).toBe(0);
    expect(result.current.canUndo).toBe(false);
    expect(result.current.mutationError?.kind).toBe("evaluate");
    expect(result.current.lastMutation).toMatchObject({ kind: "install", status: "rejected" });

    guard.recover();
    expect(result.current.buildEvaluation).toEqual(engine.evaluate(before));
    // A rejected attempt is not silently retried into history.
    expect(result.current.undoDepth).toBe(0);
  });

  it("keeps the original component installed when a replacement is rejected", async () => {
    const guard = guardedEngine(await loadEngine());
    const { result } = await renderBuilder(guard.engine);

    // A cooler is installed first so the rejected swap targets a BuildState the
    // engine has not evaluated yet: the canonical evaluation cache can never
    // stand in for the failing engine call.
    act(() => {
      result.current.installPart("gpu", VENTUS);
    });
    act(() => {
      result.current.installPart("cooler", L9X65);
    });
    expect(result.current.build.gpu).toBe(VENTUS);
    expect(result.current.build.cooler).toBe(L9X65);
    const depth = result.current.undoDepth;

    guard.fail();
    let replaced = true;
    act(() => {
      replaced = result.current.installPart("gpu", SUPRIM);
    });

    expect(replaced).toBe(false);
    expect(result.current.build.gpu).toBe(VENTUS);
    expect(result.current.build.cooler).toBe(L9X65);
    expect(result.current.buildEvaluation?.verdict).toBe("COMPATIBLE");
    expect(result.current.undoDepth).toBe(depth);
  });

  it("refuses a component that does not belong to the target slot", async () => {
    const { result } = await renderBuilder();
    const before = snapshot(result);

    let installed = true;
    act(() => {
      installed = result.current.installPart("cooler", SUPRIM);
    });

    expect(installed).toBe(false);
    expect(result.current.build).toEqual(before);
    expect(result.current.build.cooler).toBeNull();
    expect(result.current.build.gpu).toBe(SUPRIM);
    expect(result.current.undoDepth).toBe(0);
    expect(result.current.mutationError?.detail).toMatch(/does not match slot/);
    expect(result.current.lastMutation).toMatchObject({ status: "rejected" });
  });

  it("refuses an unknown component id without mutating the build", async () => {
    const { result } = await renderBuilder();
    const before = snapshot(result);

    let installed = true;
    act(() => {
      installed = result.current.installPart("gpu", "gpu-does-not-exist");
    });

    expect(installed).toBe(false);
    expect(result.current.build).toEqual(before);
    expect(result.current.undoDepth).toBe(0);
    expect(result.current.mutationError?.detail).toMatch(/Unknown component id/);
  });
});

describe("M4.4c removal", () => {
  it("clears only the chosen bay, re-evaluates, and stops describing the part as installed", async () => {
    const { result, engine } = await renderBuilder();

    act(() => {
      result.current.setActiveCategory("gpu");
    });

    let removed = false;
    act(() => {
      removed = result.current.removePart("gpu");
    });

    expect(removed).toBe(true);
    expect(result.current.build.gpu).toBeNull();
    expect(result.current.build.psu).toBe("psu-corsair-sf750");
    expect(result.current.build.motherboard).toBe("mb-asus-rog-strix-b650e-i");
    expect(result.current.buildEvaluation).toEqual(engine.evaluate(result.current.build));

    const model = buildPlacementModel({
      build: result.current.build,
      partsById: result.current.partsById,
      evaluation: result.current.buildEvaluation,
    });
    expect(model.bays.gpu_bay.installed.isEmpty).toBe(true);
    expect(model.bays.gpu_bay.installed.component).toBeNull();
    expect(model.bays.gpu_bay.installed.axes.every((axis) => axis.status === "empty")).toBe(true);
    expect(model.bays.psu_bay.installed.isEmpty).toBe(false);

    expect(result.current.lastMutation).toMatchObject({
      kind: "remove",
      slot: "gpu",
      status: "applied",
    });
    expect(result.current.undoDepth).toBe(1);
  });

  it("keeps the previous build when removal is rejected", async () => {
    const guard = guardedEngine(await loadEngine());
    const { result } = await renderBuilder(guard.engine);
    const before = snapshot(result);

    guard.fail();
    let removed = true;
    act(() => {
      removed = result.current.removePart("gpu");
    });

    expect(removed).toBe(false);
    expect(result.current.build).toEqual(before);
    expect(result.current.undoDepth).toBe(0);
    expect(result.current.mutationError).not.toBeNull();
  });
});

describe("M4.4c undo", () => {
  it("reverses an installation, re-running the engine before updating", async () => {
    const { result, engine } = await renderBuilder();
    const baseline = snapshot(result);
    const evalSpy = vi.spyOn(engine, "evaluate");

    act(() => {
      result.current.installPart("cooler", L9X65);
    });
    expect(result.current.build.cooler).toBe(L9X65);

    let undone = false;
    act(() => {
      undone = result.current.undo();
    });

    expect(undone).toBe(true);
    expect(evalSpy).toHaveBeenCalledWith(baseline);
    expect(result.current.build).toEqual(baseline);
    expect(result.current.buildEvaluation).toEqual(engine.evaluate(baseline));
    expect(result.current.buildEvaluation?.verdict).toBe("INCOMPATIBLE");
    expect(result.current.undoDepth).toBe(0);
    expect(result.current.canUndo).toBe(false);
    expect(result.current.lastMutation).toMatchObject({ kind: "install", status: "restored" });
    evalSpy.mockRestore();
  });

  it("reverses a replacement to the exact prior component and verdict", async () => {
    const { result, engine } = await renderBuilder();

    act(() => {
      result.current.installPart("gpu", VENTUS);
    });
    expect(result.current.build.gpu).toBe(VENTUS);

    act(() => {
      result.current.undo();
    });

    expect(result.current.build.gpu).toBe(SUPRIM);
    expect(result.current.build.psu).toBe("psu-corsair-sf750");
    expect(result.current.buildEvaluation?.verdict).toBe("INCOMPATIBLE");
    expect(result.current.buildEvaluation).toEqual(engine.evaluate(result.current.build));
    expect(result.current.undoDepth).toBe(0);
  });

  it("reverses a removal and restores the engine evidence for the removed part", async () => {
    const { result } = await renderBuilder();
    const before = snapshot(result);
    const baselineEvaluation = result.current.buildEvaluation;
    const baselineEvidence = baselineEvaluation?.rules.find(
      (rule) => rule.rule_id === "gpu_length",
    )?.evidence;

    act(() => {
      result.current.removePart("gpu");
    });
    expect(result.current.build.gpu).toBeNull();

    act(() => {
      result.current.undo();
    });

    expect(result.current.build).toEqual(before);
    expect(result.current.buildEvaluation).toEqual(baselineEvaluation);
    expect(
      result.current.buildEvaluation?.rules.find((rule) => rule.rule_id === "gpu_length")
        ?.evidence,
    ).toEqual(baselineEvidence);
    expect(result.current.undoDepth).toBe(0);
    expect(result.current.lastMutation).toMatchObject({ status: "restored", kind: "remove" });
  });

  it("unwinds several mutations in reverse order", async () => {
    const { result } = await renderBuilder();
    const b0 = snapshot(result);

    act(() => {
      result.current.installPart("cooler", L9X65);
    });
    const b1 = snapshot(result);

    act(() => {
      result.current.installPart("gpu", VENTUS);
    });
    const b2 = snapshot(result);

    act(() => {
      result.current.removePart("psu");
    });
    const b3 = snapshot(result);

    expect(b1).not.toEqual(b0);
    expect(b2).not.toEqual(b1);
    expect(b3).not.toEqual(b2);
    expect(result.current.undoDepth).toBe(3);

    act(() => {
      result.current.undo();
    });
    expect(result.current.build).toEqual(b2);
    expect(result.current.build.psu).toBe("psu-corsair-sf750");
    expect(result.current.build.gpu).toBe(VENTUS);

    act(() => {
      result.current.undo();
    });
    expect(result.current.build).toEqual(b1);
    expect(result.current.build.gpu).toBe(SUPRIM);

    act(() => {
      result.current.undo();
    });
    expect(result.current.build).toEqual(b0);
    expect(result.current.build.cooler).toBeNull();
    expect(result.current.canUndo).toBe(false);

    let extra = true;
    act(() => {
      extra = result.current.undo();
    });
    expect(extra).toBe(false);
    expect(result.current.build).toEqual(b0);
  });

  it("keeps the current build and history when the engine rejects the undo", async () => {
    const guard = guardedEngine(await loadEngine());
    const { result } = await renderBuilder(guard.engine);

    act(() => {
      result.current.installPart("gpu", VENTUS);
    });
    const current = snapshot(result);

    guard.fail();
    let undone = true;
    act(() => {
      undone = result.current.undo();
    });

    expect(undone).toBe(false);
    expect(result.current.build).toEqual(current);
    expect(result.current.build.gpu).toBe(VENTUS);
    expect(result.current.undoDepth).toBe(1);
    expect(result.current.canUndo).toBe(true);
    expect(result.current.mutationError?.message).toMatch(/undo/i);
    expect(result.current.lastMutation).toMatchObject({ status: "rejected" });

    guard.recover();
    act(() => {
      undone = result.current.undo();
    });
    expect(undone).toBe(true);
    expect(result.current.build.gpu).toBe(SUPRIM);
    expect(result.current.undoDepth).toBe(0);
  });

  it("bounds history and treats configuration changes as reversible mutations", async () => {
    const { result } = await renderBuilder();

    act(() => {
      result.current.setPanelMode("tempered_glass");
    });
    expect(result.current.build.panel_mode).toBe("tempered_glass");
    expect(result.current.lastMutation).toMatchObject({ kind: "configure", slot: null });
    expect(result.current.undoLabel).toBe("Undo Set side panel to tempered glass");

    act(() => {
      result.current.undo();
    });
    expect(result.current.build.panel_mode).toBe("steel");
    expect(result.current.undoDepth).toBe(0);

    for (let index = 0; index < 30; index += 1) {
      act(() => {
        result.current.setPanelMode(index % 2 === 0 ? "tempered_glass" : "steel");
      });
    }

    expect(result.current.undoDepth).toBe(MUTATION_HISTORY_LIMIT);
    expect(result.current.undoDepth).toBeLessThan(31);
  });
});
