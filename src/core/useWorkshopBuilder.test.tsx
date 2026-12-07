import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { buildCaseProof } from "@/components/bench/studio/caseProof";
import { EngineFailure, loadEngine, type RigFitEngine } from "@/core/engine";
import { createInitialWorkshopBuildState, useWorkshopBuilder } from "@/core/useWorkshopBuilder";

describe("M4.2 useWorkshopBuilder (canonical BuildState + WASM batch evaluation)", () => {
  it("initializes canonical BuildState, runs real WASM evaluateCandidates, and caches by build+slot", async () => {
    const engine = await loadEngine();
    const evalSpy = vi.spyOn(engine, "evaluate");
    const batchSpy = vi.spyOn(engine, "evaluateCandidates");

    const { result } = renderHook(() => useWorkshopBuilder(engine));

    await waitFor(() => {
      expect(result.current.buildEvaluation).not.toBeNull();
      expect(result.current.batchEvaluation).not.toBeNull();
    });

    // Canonical BuildState matches compatible NR200P tempered-glass hero starter build.
    expect(result.current.build).toEqual({
      case: "case-cm-nr200p",
      motherboard: "mb-asus-rog-strix-b650e-i",
      cpu: "cpu-amd-ryzen-5-7600",
      cooler: "cooler-noctua-nh-l9x65",
      memory: "mem-gskill-trident-z5-32gb",
      gpu: "gpu-msi-rtx-4070-ti-super-ventus-3x",
      psu: "psu-corsair-sf750",
      gpu_orientation: "horizontal",
      panel_mode: "tempered_glass",
      uses_riser: false,
      bios_pcie_link_speed: "unknown",
    });
    expect(result.current.focusedCandidateId).toBe("gpu-msi-rtx-4070-ti-super-ventus-3x");

    expect(result.current.buildEvaluation?.verdict).toBe("COMPATIBLE");
    expect(result.current.buildEvaluation?.primary_rule_id).toBeNull();
    expect(result.current.candidatesForSlot.length).toBe(5);

    const suprimSummary = result.current.candidatesForSlot.find(
      (c) => c.part.id === "gpu-msi-rtx-4090-suprim-x",
    )?.summary;
    const ventusSummary = result.current.candidatesForSlot.find(
      (c) => c.part.id === "gpu-msi-rtx-4070-ti-super-ventus-3x",
    )?.summary;
    expect(suprimSummary?.selected).toBe(false);
    expect(suprimSummary?.verdict).toBe("INCOMPATIBLE");
    expect(ventusSummary?.selected).toBe(true);
    expect(ventusSummary?.verdict).toBe("COMPATIBLE");

    const evalCountBeforeFilter = evalSpy.mock.calls.length;
    const batchCountBeforeFilter = batchSpy.mock.calls.length;

    // Search filtering & keyboard focus happen purely in UI without invoking WASM.
    act(() => {
      result.current.setSearchQuery("SUPRIM");
      result.current.setFocusedCandidateId("gpu-msi-rtx-4090-suprim-x");
    });

    expect(result.current.filteredCandidates).toHaveLength(1);
    expect(result.current.filteredCandidates[0]?.part.id).toBe("gpu-msi-rtx-4090-suprim-x");
    expect(evalSpy.mock.calls.length).toBe(evalCountBeforeFilter);
    expect(batchSpy.mock.calls.length).toBe(batchCountBeforeFilter);
    // Installed GPU did NOT change.
    expect(result.current.build.gpu).toBe("gpu-msi-rtx-4070-ti-super-ventus-3x");

    evalSpy.mockRestore();
    batchSpy.mockRestore();
  });

  it("previews candidates without mutating BuildState, then supports install, replace, remove, and config transitions", async () => {
    const engine = await loadEngine();
    const { result } = renderHook(() => useWorkshopBuilder(engine));

    await waitFor(() => expect(result.current.buildEvaluation).not.toBeNull());

    // Previewing 4090 SUPRIM X inspects an INCOMPATIBLE preview verdict without altering build.gpu.
    act(() => {
      result.current.previewCandidate("gpu-msi-rtx-4090-suprim-x");
    });

    await waitFor(() => expect(result.current.previewEvaluation).not.toBeNull());
    expect(result.current.isPreviewingUninstalled).toBe(true);
    expect(result.current.build.gpu).toBe("gpu-msi-rtx-4070-ti-super-ventus-3x");
    expect(result.current.buildEvaluation?.verdict).toBe("COMPATIBLE");
    expect(result.current.inspectedEvaluation?.verdict).toBe("INCOMPATIBLE");

    // Replacing GPU slot mutates ONLY build.gpu and clears uninstalled preview status.
    act(() => {
      result.current.installPart("gpu", "gpu-msi-rtx-4090-suprim-x");
    });
    expect(result.current.build.gpu).toBe("gpu-msi-rtx-4090-suprim-x");
    expect(result.current.build.psu).toBe("psu-corsair-sf750");
    expect(result.current.buildEvaluation?.verdict).toBe("INCOMPATIBLE");
    expect(result.current.isPreviewingUninstalled).toBe(false);

    // Switching back to VENTUS restores COMPATIBLE cleanly.
    act(() => {
      result.current.installPart("gpu", "gpu-msi-rtx-4070-ti-super-ventus-3x");
    });
    expect(result.current.buildEvaluation?.verdict).toBe("COMPATIBLE");

    // Selecting cooler bay & installing NH-U12S (158 mm > 153 mm Glass) rejects cleanly.
    act(() => {
      result.current.setActiveCategory("cooler");
    });
    act(() => {
      result.current.installPart("cooler", "cooler-noctua-nh-u12s");
    });
    expect(result.current.build.cooler).toBe("cooler-noctua-nh-u12s");
    expect(result.current.buildEvaluation?.verdict).toBe("INCOMPATIBLE");
    expect(result.current.buildEvaluation?.primary_rule_id).toBe("cooler_height");

    // Replacing cooler with 65 mm NH-L9x65 passes, while removing restores empty bay cleanly.
    act(() => {
      result.current.installPart("cooler", "cooler-noctua-nh-l9x65");
    });
    expect(result.current.buildEvaluation?.verdict).toBe("COMPATIBLE");

    act(() => {
      result.current.removePart("cooler");
    });
    expect(result.current.build.cooler).toBeNull();
    expect(result.current.build.gpu).toBe("gpu-msi-rtx-4070-ti-super-ventus-3x");

    // Switching configuration (panel_mode, gpu_orientation, uses_riser, bios_pcie_link_speed)
    // re-evaluates honestly including INSUFFICIENT_DATA & NOT_MODELLED disclosures.
    act(() => {
      result.current.setPanelMode("tempered_glass");
      result.current.setGpuOrientation("vertical");
      result.current.setUsesRiser(true);
      result.current.setBiosPcieLinkSpeed("gen3");
    });
    expect(result.current.build.panel_mode).toBe("tempered_glass");
    expect(result.current.build.gpu_orientation).toBe("vertical");
    expect(result.current.build.uses_riser).toBe(true);
    expect(result.current.build.bios_pcie_link_speed).toBe("gen3");
    // Unverified B650E-I downgrade -> INSUFFICIENT_DATA, and vertical GPU height/thickness -> not_modelled.
    expect(result.current.buildEvaluation?.verdict).toBe("INSUFFICIENT_DATA");
    expect(result.current.buildEvaluation?.primary_rule_id).toBe("riser_generation");
    expect(result.current.buildEvaluation?.not_modelled.map((d) => d.scope)).toEqual([
      "gpu_height",
      "gpu_thickness",
    ]);
  });

  it("does not corrupt the installed BuildState when WASM evaluation rejects a mutation", async () => {
    const realEngine = await loadEngine();
    let failNext = false;
    const guardedEngine: RigFitEngine = {
      ...realEngine,
      parts: () => realEngine.parts(),
      evaluate: (b) => {
        if (failNext) {
          throw new EngineFailure("evaluate", "Simulated WASM rejection", "invalid build config");
        }
        return realEngine.evaluate(b);
      },
      evaluateCandidates: (b, slot) => realEngine.evaluateCandidates(b, slot),
      validateCatalog: (json) => realEngine.validateCatalog(json),
    };

    const { result } = renderHook(() => useWorkshopBuilder(guardedEngine));
    await waitFor(() => expect(result.current.buildEvaluation).not.toBeNull());

    const buildBefore = structuredClone(result.current.build);
    const evalBefore = result.current.buildEvaluation;

    failNext = true;
    let succeeded = true;
    act(() => {
      succeeded = result.current.installPart("gpu", "gpu-msi-rtx-4090-suprim-x");
    });

    expect(succeeded).toBe(false);
    expect(result.current.mutationError?.kind).toBe("evaluate");
    expect(result.current.build).toEqual(buildBefore);
    expect(result.current.buildEvaluation).toBe(evalBefore);
  });

  it("M5.5 hero regression: evaluates verified NR200P baseline as COMPATIBLE with exact measurements, swaps cleanly to SUPRIM X and back, and restores on resetBuild", async () => {
    const engine = await loadEngine();
    const { result } = renderHook(() => useWorkshopBuilder(engine));

    await waitFor(() => expect(result.current.buildEvaluation).not.toBeNull());

    const initialBuild = createInitialWorkshopBuildState();
    expect(result.current.build).toEqual(initialBuild);
    expect(result.current.build.gpu).toBe("gpu-msi-rtx-4070-ti-super-ventus-3x");
    expect(result.current.build.cooler).toBe("cooler-noctua-nh-l9x65");
    expect(result.current.build.panel_mode).toBe("tempered_glass");
    expect(result.current.build.uses_riser).toBe(false);

    const evalInitial = result.current.buildEvaluation!;
    expect(evalInitial.verdict).toBe("COMPATIBLE");
    expect(evalInitial.not_modelled).toEqual([]);

    const checkRule = (ruleId: string, actual: number, limit: number) => {
      const r = evalInitial.rules.find((entry) => entry.rule_id === ruleId);
      expect(r?.outcome).toBe("COMPATIBLE");
      expect(r?.evidence?.actual).toBe(actual);
      expect(r?.evidence?.limit).toBe(limit);
    };

    checkRule("gpu_length", 308, 330);
    checkRule("gpu_height", 120, 156);
    checkRule("gpu_thickness", 50, 60);
    checkRule("cooler_height", 65, 153);
    checkRule("psu_length", 100, 130);

    const heroProof = buildCaseProof({
      casePart: result.current.partsById.get(result.current.build.case!)!,
      gpuPart: result.current.partsById.get(result.current.build.gpu!)!,
      coolerPart: result.current.partsById.get(result.current.build.cooler!)!,
      psuPart: result.current.partsById.get(result.current.build.psu!)!,
      evaluation: evalInitial,
    });
    expect(heroProof.spatialFindings).toHaveLength(5);
    expect(heroProof.gpuAssembly?.overhangs).toEqual([]);
    expect(heroProof.notModelled).toEqual([]);

    // Swap to SUPRIM X -> independent length (+6 mm) and thickness (+18 mm) breaches.
    act(() => {
      result.current.installPart("gpu", "gpu-msi-rtx-4090-suprim-x");
    });
    expect(result.current.buildEvaluation?.verdict).toBe("INCOMPATIBLE");
    const suprimProof = buildCaseProof({
      casePart: result.current.partsById.get(result.current.build.case!)!,
      gpuPart: result.current.partsById.get(result.current.build.gpu!)!,
      coolerPart: result.current.partsById.get(result.current.build.cooler!)!,
      psuPart: result.current.partsById.get(result.current.build.psu!)!,
      evaluation: result.current.buildEvaluation!,
    });
    expect(suprimProof.gpuAssembly?.overhangs.map((o) => [o.ruleId, o.excessMm])).toEqual([
      ["gpu_length", 6],
      ["gpu_thickness", 18],
    ]);

    // Switching back to VENTUS 3X restores COMPATIBLE with zero overhangs.
    act(() => {
      result.current.installPart("gpu", "gpu-msi-rtx-4070-ti-super-ventus-3x");
    });
    expect(result.current.buildEvaluation?.verdict).toBe("COMPATIBLE");

    // Mutate multiple fields then verify resetBuild() restores the exact hero starter state & focus.
    act(() => {
      result.current.installPart("gpu", "gpu-msi-rtx-4090-suprim-x");
      result.current.setPanelMode("steel");
      result.current.removePart("cooler");
      result.current.setActiveCategory("cooler");
    });
    expect(result.current.build.gpu).toBe("gpu-msi-rtx-4090-suprim-x");

    act(() => {
      result.current.resetBuild();
    });
    expect(result.current.build).toEqual(initialBuild);
    expect(result.current.activeCategory).toBe("gpu");
    expect(result.current.focusedCandidateId).toBe("gpu-msi-rtx-4070-ti-super-ventus-3x");
    expect(result.current.buildEvaluation?.verdict).toBe("COMPATIBLE");
  });
});
