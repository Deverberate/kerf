import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { EngineFailure, loadEngine, type RigFitEngine } from "@/core/engine";
import { useWorkshopBuilder } from "@/core/useWorkshopBuilder";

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

    // Canonical BuildState matches initial NR200P starter showcase (empty cooler bay).
    expect(result.current.build).toEqual({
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
    });

    expect(result.current.buildEvaluation?.verdict).toBe("INCOMPATIBLE");
    expect(result.current.buildEvaluation?.primary_rule_id).toBe("gpu_length");
    expect(result.current.candidatesForSlot.length).toBe(2);

    const suprimSummary = result.current.candidatesForSlot.find(
      (c) => c.part.id === "gpu-msi-rtx-4090-suprim-x",
    )?.summary;
    const ventusSummary = result.current.candidatesForSlot.find(
      (c) => c.part.id === "gpu-msi-rtx-4070-ti-super-ventus-3x",
    )?.summary;
    expect(suprimSummary?.selected).toBe(true);
    expect(suprimSummary?.verdict).toBe("INCOMPATIBLE");
    expect(ventusSummary?.selected).toBe(false);
    expect(ventusSummary?.verdict).toBe("COMPATIBLE");

    const evalCountBeforeFilter = evalSpy.mock.calls.length;
    const batchCountBeforeFilter = batchSpy.mock.calls.length;

    // Search filtering & keyboard focus happen purely in UI without invoking WASM.
    act(() => {
      result.current.setSearchQuery("Ventus");
      result.current.setFocusedCandidateId("gpu-msi-rtx-4070-ti-super-ventus-3x");
    });

    expect(result.current.filteredCandidates).toHaveLength(1);
    expect(result.current.filteredCandidates[0]?.part.id).toBe(
      "gpu-msi-rtx-4070-ti-super-ventus-3x",
    );
    expect(evalSpy.mock.calls.length).toBe(evalCountBeforeFilter);
    expect(batchSpy.mock.calls.length).toBe(batchCountBeforeFilter);
    // Installed GPU did NOT change.
    expect(result.current.build.gpu).toBe("gpu-msi-rtx-4090-suprim-x");

    evalSpy.mockRestore();
    batchSpy.mockRestore();
  });

  it("previews candidates without mutating BuildState, then supports install, replace, remove, and config transitions", async () => {
    const engine = await loadEngine();
    const { result } = renderHook(() => useWorkshopBuilder(engine));

    await waitFor(() => expect(result.current.buildEvaluation).not.toBeNull());

    // Previewing 4070 Ti SUPER inspects a COMPATIBLE preview verdict without altering build.gpu.
    act(() => {
      result.current.previewCandidate("gpu-msi-rtx-4070-ti-super-ventus-3x");
    });

    await waitFor(() => expect(result.current.previewEvaluation).not.toBeNull());
    expect(result.current.isPreviewingUninstalled).toBe(true);
    expect(result.current.build.gpu).toBe("gpu-msi-rtx-4090-suprim-x");
    expect(result.current.buildEvaluation?.verdict).toBe("INCOMPATIBLE");
    expect(result.current.inspectedEvaluation?.verdict).toBe("COMPATIBLE");

    // Replacing GPU slot mutates ONLY build.gpu and clears uninstalled preview status.
    act(() => {
      result.current.installPart("gpu", "gpu-msi-rtx-4070-ti-super-ventus-3x");
    });
    expect(result.current.build.gpu).toBe("gpu-msi-rtx-4070-ti-super-ventus-3x");
    expect(result.current.build.psu).toBe("psu-corsair-sf750");
    expect(result.current.buildEvaluation?.verdict).toBe("COMPATIBLE");
    expect(result.current.isPreviewingUninstalled).toBe(false);

    // Selecting empty cooler bay & installing NH-U12S (158 mm > 155 mm Steel) rejects cleanly.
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
      succeeded = result.current.installPart("gpu", "gpu-msi-rtx-4070-ti-super-ventus-3x");
    });

    expect(succeeded).toBe(false);
    expect(result.current.mutationError?.kind).toBe("evaluate");
    expect(result.current.build).toEqual(buildBefore);
    expect(result.current.buildEvaluation).toBe(evalBefore);
  });
});
