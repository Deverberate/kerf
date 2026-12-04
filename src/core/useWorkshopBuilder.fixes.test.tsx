import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { EngineFailure, loadEngine, type RigFitEngine } from "@/core/engine";
import type { BuildState } from "@/core/generated/BuildState";
import type { Fix } from "@/core/generated/Fix";
import { useWorkshopBuilder, type WorkshopBuilderController } from "@/core/useWorkshopBuilder";

/**
 * M4.4d — engine-supported fix preview, confirmation and cancellation.
 *
 * Everything runs against the real Rust/WASM engine. The point of each test is a
 * state transition: whether the canonical build moved, whose evaluation the
 * interface holds, and what the undo ledger recorded. No verdict here is authored
 * in TypeScript.
 */

const SUPRIM = "gpu-msi-rtx-4090-suprim-x";
const VENTUS = "gpu-msi-rtx-4070-ti-super-ventus-3x";
const L9X65 = "cooler-noctua-nh-l9x65";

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

/** Stages the rejected SUPRIM X build explicitly so real Rust fixes are emitted. */
async function renderRejectedBuilder(engine?: RigFitEngine) {
  const rendered = await renderBuilder(engine);
  act(() => {
    rendered.result.current.installPart("gpu", SUPRIM);
  });
  expect(rendered.result.current.build.gpu).toBe(SUPRIM);
  expect(rendered.result.current.buildEvaluation?.verdict).toBe("INCOMPATIBLE");
  return rendered;
}

function snapshot(result: { current: WorkshopBuilderController }): BuildState {
  return structuredClone(result.current.build);
}

/** The engine's own GPU recommendation for the rejected baseline build. */
function engineGpuFix(result: { current: WorkshopBuilderController }): Fix {
  const fix = result.current.buildEvaluation?.fixes.find(
    (candidate) => candidate.slot === "gpu" && candidate.to_part_id === VENTUS,
  );
  if (!fix) {
    throw new Error("the engine did not recommend the Ventus GPU for this build");
  }
  return fix;
}

describe("M4.4d preview never mutates", () => {
  it("stages the engine's proposed build while the installed build, verdict and ledger stay put", async () => {
    const { result } = await renderRejectedBuilder();
    const fix = engineGpuFix(result);
    const before = snapshot(result);
    const evaluationBefore = result.current.buildEvaluation;
    const depthBefore = result.current.undoDepth;
    const mutationBefore = result.current.lastMutation;

    let staged = false;
    act(() => {
      staged = result.current.previewFix(fix);
    });

    expect(staged).toBe(true);
    expect(result.current.build).toEqual(before);
    expect(result.current.build.gpu).toBe(SUPRIM);
    expect(result.current.buildEvaluation).toEqual(evaluationBefore);
    expect(result.current.buildEvaluation?.verdict).toBe("INCOMPATIBLE");
    expect(result.current.undoDepth).toBe(depthBefore);
    expect(result.current.lastMutation).toEqual(mutationBefore);
    expect(result.current.pendingFixIsStale).toBe(false);

    const pending = result.current.pendingFix;
    expect(pending).not.toBeNull();
    expect(pending?.toPartId).toBe(VENTUS);
    expect(pending?.fromPartId).toBe(SUPRIM);
    // The staged build differs from the installed one only in that bay.
    expect(pending?.proposedBuild.gpu).toBe(VENTUS);
    expect(pending?.proposedBuild.psu).toBe(before.psu);
    expect(pending?.proposedBuild.case).toBe(before.case);
    // Both verdicts come from Rust, and they are not interchangeable.
    expect(pending?.baseEvaluation.verdict).toBe("INCOMPATIBLE");
    expect(pending?.proposedEvaluation.verdict).toBe("COMPATIBLE");
    expect(result.current.inspectedEvaluation?.verdict).toBe("INCOMPATIBLE");
  });

  it("keeps the installed verdict and evidence visible while a proposal is staged", async () => {
    const { result } = await renderRejectedBuilder();
    const fix = engineGpuFix(result);
    const rulesBefore = result.current.buildEvaluation?.rules;
    const primaryBefore = result.current.buildEvaluation?.primary_rule_id;

    act(() => {
      result.current.previewFix(fix);
    });

    expect(result.current.buildEvaluation?.primary_rule_id).toBe(primaryBefore);
    expect(result.current.buildEvaluation?.rules).toEqual(rulesBefore);
    expect(result.current.buildEvaluation?.verdict).toBe("INCOMPATIBLE");
  });

  it("does not preview at all when the engine refuses to evaluate the proposal", async () => {
    const guard = guardedEngine(await loadEngine());
    const { result } = await renderRejectedBuilder(guard.engine);
    // Toggle panel mode so the engine-proposed GPU fix targets a fresh uncached BuildState.
    act(() => {
      result.current.setPanelMode("steel");
    });
    const fix = engineGpuFix(result);
    const before = snapshot(result);
    const depthBefore = result.current.undoDepth;

    guard.fail();
    let staged = true;
    act(() => {
      staged = result.current.previewFix(fix);
    });

    expect(staged).toBe(false);
    expect(result.current.pendingFix).toBeNull();
    expect(result.current.build).toEqual(before);
    expect(result.current.undoDepth).toBe(depthBefore);
    expect(result.current.fixPreviewFailure?.reason).toBe("engine");
    expect(result.current.mutationError?.kind).toBe("evaluate");
  });

  it("refuses a recommendation whose replaced component is no longer installed", async () => {
    const { result } = await renderRejectedBuilder();
    const fix = engineGpuFix(result);

    act(() => {
      result.current.installPart("gpu", VENTUS);
    });

    let staged = true;
    act(() => {
      staged = result.current.previewFix(fix);
    });

    expect(staged).toBe(false);
    expect(result.current.pendingFix).toBeNull();
    expect(result.current.fixPreviewFailure?.reason).toBe("stale");
    expect(result.current.build.gpu).toBe(VENTUS);
  });
});

describe("M4.4d confirmation is explicit and transactional", () => {
  it("commits exactly the previewed build, re-accepted by the engine, as one undo entry", async () => {
    const { result, engine } = await renderRejectedBuilder();
    const fix = engineGpuFix(result);
    const depthBefore = result.current.undoDepth;

    act(() => {
      result.current.previewFix(fix);
    });
    const proposed = structuredClone(result.current.pendingFix!.proposedBuild);
    const proposedVerdict = result.current.pendingFix!.proposedEvaluation.verdict;

    let applied = false;
    act(() => {
      applied = result.current.confirmFix();
    });

    expect(applied).toBe(true);
    expect(result.current.build).toEqual(proposed);
    expect(result.current.build.gpu).toBe(VENTUS);
    expect(result.current.buildEvaluation).toEqual(engine.evaluate(proposed));
    expect(result.current.buildEvaluation?.verdict).toBe(proposedVerdict);
    expect(result.current.buildEvaluation?.verdict).toBe("COMPATIBLE");
    expect(result.current.pendingFix).toBeNull();
    expect(result.current.fixPreviewFailure).toBeNull();
    expect(result.current.undoDepth).toBe(depthBefore + 1);
    expect(result.current.lastMutation).toMatchObject({
      kind: "fix",
      slot: "gpu",
      status: "applied",
    });
    expect(result.current.undoLabel).toMatch(/^Undo Apply engine fix: MSI/);
  });

  it("undo restores the exact pre-fix build, verdict and evidence", async () => {
    const { result } = await renderRejectedBuilder();
    const fix = engineGpuFix(result);
    const baseline = snapshot(result);
    const baselineEvaluation = result.current.buildEvaluation;
    const depthBefore = result.current.undoDepth;

    act(() => {
      result.current.previewFix(fix);
    });
    act(() => {
      result.current.confirmFix();
    });
    expect(result.current.undoDepth).toBe(depthBefore + 1);

    let undone = false;
    act(() => {
      undone = result.current.undo();
    });

    expect(undone).toBe(true);
    expect(result.current.build).toEqual(baseline);
    expect(result.current.build.gpu).toBe(SUPRIM);
    expect(result.current.buildEvaluation).toEqual(baselineEvaluation);
    expect(result.current.buildEvaluation?.verdict).toBe("INCOMPATIBLE");
    expect(result.current.undoDepth).toBe(depthBefore);
    expect(result.current.lastMutation).toMatchObject({ kind: "fix", status: "restored" });
  });

  it("cancelling leaves the build, its verdict, the ledger and history untouched", async () => {
    const { result } = await renderRejectedBuilder();
    const fix = engineGpuFix(result);
    const before = snapshot(result);
    const evaluationBefore = result.current.buildEvaluation;
    const depthBefore = result.current.undoDepth;
    const mutationBefore = result.current.lastMutation;

    act(() => {
      result.current.previewFix(fix);
    });
    act(() => {
      result.current.cancelFix();
    });

    expect(result.current.pendingFix).toBeNull();
    expect(result.current.pendingFixIsStale).toBe(false);
    expect(result.current.fixPreviewFailure).toBeNull();
    expect(result.current.build).toEqual(before);
    expect(result.current.buildEvaluation).toEqual(evaluationBefore);
    expect(result.current.buildEvaluation?.verdict).toBe("INCOMPATIBLE");
    expect(result.current.undoDepth).toBe(depthBefore);
    expect(result.current.lastMutation).toEqual(mutationBefore);
  });

  it("refuses a stale confirmation after the build changes, creating no history entry", async () => {
    const { result } = await renderRejectedBuilder();
    const fix = engineGpuFix(result);
    const depthBefore = result.current.undoDepth;

    act(() => {
      result.current.previewFix(fix);
    });

    // A different mutation lands while the fix is pending (remove installed cooler).
    act(() => {
      result.current.removePart("cooler");
    });
    expect(result.current.pendingFixIsStale).toBe(true);

    const afterChange = snapshot(result);
    const depth = result.current.undoDepth;
    expect(depth).toBe(depthBefore + 1);

    let applied = true;
    act(() => {
      applied = result.current.confirmFix();
    });

    expect(applied).toBe(false);
    expect(result.current.build).toEqual(afterChange);
    expect(result.current.build.gpu).toBe(SUPRIM);
    expect(result.current.build.cooler).toBeNull();
    expect(result.current.undoDepth).toBe(depth);
    expect(result.current.pendingFix).not.toBeNull();
    expect(result.current.fixPreviewFailure?.reason).toBe("stale");
    expect(result.current.lastMutation).toMatchObject({ kind: "remove", status: "applied" });
  });

  it("keeps the build and ledger intact when the engine rejects the confirmation", async () => {
    const guard = guardedEngine(await loadEngine());
    const { result } = await renderRejectedBuilder(guard.engine);
    const fix = engineGpuFix(result);
    const depthBefore = result.current.undoDepth;
    const mutationBefore = result.current.lastMutation;

    act(() => {
      result.current.previewFix(fix);
    });
    const before = snapshot(result);

    guard.fail();
    let applied = true;
    act(() => {
      applied = result.current.confirmFix();
    });

    expect(applied).toBe(false);
    expect(result.current.build).toEqual(before);
    expect(result.current.build.gpu).toBe(SUPRIM);
    expect(result.current.undoDepth).toBe(depthBefore);
    expect(result.current.lastMutation).toEqual(mutationBefore);
    expect(result.current.pendingFix).not.toBeNull();
    expect(result.current.fixPreviewFailure?.reason).toBe("engine");
    expect(result.current.mutationError?.kind).toBe("evaluate");

    guard.recover();
    act(() => {
      applied = result.current.confirmFix();
    });
    expect(applied).toBe(true);
    expect(result.current.build.gpu).toBe(VENTUS);
    expect(result.current.undoDepth).toBe(depthBefore + 1);
  });

  it("holds only one pending preview, replacing the previous proposal", async () => {
    const { result, engine } = await renderRejectedBuilder();
    const fix = engineGpuFix(result);
    const depthBefore = result.current.undoDepth;

    act(() => {
      result.current.previewFix(fix);
    });
    const firstId = result.current.pendingFix?.id;

    // Install a conflicting taller cooler while the GPU fix is pending, then stage the cooler fix.
    const otherCooler = engine
      .parts()
      .find((part) => part.category === "cooler" && part.id !== L9X65)!;
    act(() => {
      result.current.installPart("cooler", otherCooler.id);
    });
    const secondFix: Fix = {
      rule_id: "cooler_height",
      slot: "cooler",
      from_part_id: otherCooler.id,
      to_part_id: L9X65,
      to_model: "Noctua NH-L9x65",
      price_delta_inr: null,
      resulting_verdict: "INCOMPATIBLE",
      message: "test fixture: second engine-shaped recommendation",
    };

    act(() => {
      result.current.previewFix(secondFix);
    });

    expect(result.current.pendingFix?.toPartId).toBe(L9X65);
    expect(result.current.pendingFix?.id).not.toBe(firstId);
    expect(result.current.pendingFixIsStale).toBe(false);
    // Only the cooler installation is reversible; staging a preview never is.
    expect(result.current.undoDepth).toBe(depthBefore + 1);
    expect(result.current.build.gpu).toBe(SUPRIM);
    expect(result.current.pendingFix?.proposedBuild.cooler).toBe(L9X65);
  });
});
