import { beforeAll, describe, expect, it, vi } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import * as THREE from "three";

import { loadEngine, type RigFitEngine } from "@/core/engine";
import type { BuildEvaluation } from "@/core/generated/BuildEvaluation";
import type { BuildState } from "@/core/generated/BuildState";
import type { Component } from "@/core/generated/Component";

import { buildCaseProof } from "./caseProof";

const invalidateSpy = vi.fn();
vi.mock("@react-three/fiber", async () => {
  const actual = await vi.importActual<typeof import("@react-three/fiber")>("@react-three/fiber");
  return {
    ...actual,
    useThree: () => ({ invalidate: invalidateSpy }),
  };
});

import {
  MAX_CLICK_DRAG_PX,
  ProofScene,
  createBoxEdgesGeometry,
  deriveProofVisuals,
  isDragInteraction,
} from "./ProofScene";

const NR200P_ID = "case-cm-nr200p";
const MB_ID = "mb-asus-rog-strix-b650e-i";
const CPU_ID = "cpu-amd-ryzen-5-7600";
const RAM_ID = "mem-gskill-trident-z5-32gb";
const L9X65_ID = "cooler-noctua-nh-l9x65";
const U12S_ID = "cooler-noctua-nh-u12s";
const VENTUS_ID = "gpu-msi-rtx-4070-ti-super-ventus-3x";
const SUPRIM_X_ID = "gpu-msi-rtx-4090-suprim-x";
const SF750_ID = "psu-corsair-sf750";

let engine: RigFitEngine;
let partsById: Map<string, Component>;

const VENTUS_BASELINE: BuildState = {
  case: NR200P_ID,
  motherboard: MB_ID,
  cpu: CPU_ID,
  cooler: L9X65_ID,
  memory: RAM_ID,
  gpu: VENTUS_ID,
  psu: SF750_ID,
  gpu_orientation: "horizontal",
  panel_mode: "tempered_glass",
  uses_riser: false,
  bios_pcie_link_speed: "auto",
};

const SUPRIM_SWAP: BuildState = {
  ...VENTUS_BASELINE,
  gpu: SUPRIM_X_ID,
};

function partsFor(build: BuildState) {
  return {
    casePart: build.case ? (partsById.get(build.case) ?? null) : null,
    gpuPart: build.gpu ? (partsById.get(build.gpu) ?? null) : null,
    coolerPart: build.cooler ? (partsById.get(build.cooler) ?? null) : null,
    psuPart: build.psu ? (partsById.get(build.psu) ?? null) : null,
  };
}

beforeAll(async () => {
  engine = await loadEngine();
  partsById = new Map(engine.parts().map((part) => [part.id, structuredClone(part)]));
});

describe("M5.4a ProofScene geometry & invariants", () => {
  it("renders compatible VENTUS envelope, oriented limit planes, zero overhangs, and 1D gauges only", () => {
    const proof = buildCaseProof({
      ...partsFor(VENTUS_BASELINE),
      evaluation: engine.evaluate(VENTUS_BASELINE),
    });

    const visual = deriveProofVisuals(proof);

    expect(visual.hasGpuAssembly).toBe(true);
    expect(visual.gpuBox!.sizeM).toEqual([0.05, 0.12, 0.308]);
    expect(visual.clearanceEnvelopeBox!.sizeM).toEqual([0.06, 0.156, 0.33]);
    expect(visual.overhangs).toHaveLength(0);

    const planeX = visual.limitPlanes.find((p) => p.ruleId === "gpu_thickness")!;
    const planeY = visual.limitPlanes.find((p) => p.ruleId === "gpu_height")!;
    const planeZ = visual.limitPlanes.find((p) => p.ruleId === "gpu_length")!;

    expect(planeX).toMatchObject({
      axis: "x",
      rotationEuler: [0, Math.PI / 2, 0],
      exceeds: false,
    });
    expect(planeY).toMatchObject({
      axis: "y",
      rotationEuler: [-Math.PI / 2, 0, 0],
      exceeds: false,
    });
    expect(planeZ).toMatchObject({
      axis: "z",
      rotationEuler: [0, 0, 0],
      exceeds: false,
    });

    // Only cooler_height (Y) and psu_length (Z) appear as 1D gauges; no 3D boxes are fabricated.
    expect(visual.gauges1D.map((g) => g.ruleId)).toEqual(["cooler_height", "psu_length"]);
    expect(visual.gauges1D[0]).toMatchObject({
      ruleId: "cooler_height",
      axis: "y",
      exceeds: false,
      breachSegment: null,
    });
    expect(visual.gauges1D[1]).toMatchObject({
      ruleId: "psu_length",
      axis: "z",
      exceeds: false,
      breachSegment: null,
    });
  });

  it("renders SUPRIM X independent Z/X overhangs and oriented Y height limit cleanly without coordinate alteration", () => {
    const evaluation = engine.evaluate(SUPRIM_SWAP);
    const proof = buildCaseProof({
      ...partsFor(SUPRIM_SWAP),
      evaluation,
    });

    const visual = deriveProofVisuals(proof);

    expect(visual.hasGpuAssembly).toBe(true);
    expect(visual.overhangs).toHaveLength(2);

    const zOverhang = visual.overhangs.find((o) => o.ruleId === "gpu_length")!;
    const xOverhang = visual.overhangs.find((o) => o.ruleId === "gpu_thickness")!;

    // Faithful coordinates match CaseProofModel identically (no hardcoded offsets).
    expect(zOverhang).toMatchObject({
      axis: "z",
      excessMm: 6,
    });
    expect(zOverhang.box.sizeM).toEqual([0.078, 0.142, 0.006]);
    expect(zOverhang.box.centerM).toEqual([0.039, 0.071, 0.333]);

    expect(xOverhang).toMatchObject({
      axis: "x",
      excessMm: 18,
    });
    expect(xOverhang.box.sizeM).toEqual([0.018, 0.142, 0.336]);
    expect(xOverhang.box.centerM).toEqual([0.069, 0.071, 0.168]);

    // Height limit plane clears cleanly along Y while length & thickness limit planes mark breach.
    expect(visual.limitPlanes.find((p) => p.ruleId === "gpu_height")!.exceeds).toBe(false);
    expect(visual.limitPlanes.find((p) => p.ruleId === "gpu_length")!.exceeds).toBe(true);
    expect(visual.limitPlanes.find((p) => p.ruleId === "gpu_thickness")!.exceeds).toBe(true);
  });

  it("represents NH-U12S tempered-glass height excess as a 1D Y breach segment rather than a 3D box", () => {
    const build: BuildState = { ...VENTUS_BASELINE, cooler: U12S_ID };
    const proof = buildCaseProof({
      ...partsFor(build),
      evaluation: engine.evaluate(build),
    });

    const visual = deriveProofVisuals(proof);
    const coolerGauge = visual.gauges1D.find((g) => g.ruleId === "cooler_height")!;

    expect(coolerGauge).toMatchObject({
      axis: "y",
      actualMm: 158,
      limitMm: 153,
      deltaMm: 5,
      exceeds: true,
    });
    expect(coolerGauge.breachSegment).not.toBeNull();
    expect(coolerGauge.breachSegment!.endM[1] - coolerGauge.breachSegment!.startM[1]).toBeCloseTo(
      0.005,
      6,
    );
  });

  it("produces no GPU geometry for disputed, stale, or INSUFFICIENT_DATA evidence and handles null proof cleanly", () => {
    expect(deriveProofVisuals(null)).toEqual({
      hasGpuAssembly: false,
      gpuDatumOriginM: [0, 0.005, 0],
      gpuBox: null,
      clearanceEnvelopeBox: null,
      limitPlanes: [],
      overhangs: [],
      gauges1D: [],
    });

    // Disputed GPU evidence suppresses GPU assembly.
    const disputedEval = structuredClone(engine.evaluate(SUPRIM_SWAP)) as BuildEvaluation;
    disputedEval.rules.find((r) => r.rule_id === "gpu_thickness")!.evidence!.disputed = true;
    const disputedProof = buildCaseProof({
      ...partsFor(SUPRIM_SWAP),
      evaluation: disputedEval,
    });
    const disputedVisual = deriveProofVisuals(disputedProof);
    expect(disputedVisual.hasGpuAssembly).toBe(false);
    expect(disputedVisual.overhangs).toHaveLength(0);
    expect(disputedVisual.limitPlanes).toHaveLength(0);

    // INSUFFICIENT_DATA on cooler omits the 1D gauge cleanly.
    const insufficientEval = structuredClone(engine.evaluate(SUPRIM_SWAP)) as BuildEvaluation;
    insufficientEval.rules.find((r) => r.rule_id === "cooler_height")!.outcome =
      "INSUFFICIENT_DATA";
    const insufficientProof = buildCaseProof({
      ...partsFor(SUPRIM_SWAP),
      evaluation: insufficientEval,
    });
    expect(
      deriveProofVisuals(insufficientProof).gauges1D.some((g) => g.ruleId === "cooler_height"),
    ).toBe(false);

    // Mismatched component ID produces no GPU proof.
    const staleProof = buildCaseProof({
      ...partsFor(VENTUS_BASELINE),
      evaluation: engine.evaluate(SUPRIM_SWAP),
    });
    expect(deriveProofVisuals(staleProof).hasGpuAssembly).toBe(false);
  });

  it("disposes temporary BoxGeometry during edge construction and cleans up scene buffers on unmount + invalidates on demand", () => {
    const boxDisposeSpy = vi.spyOn(THREE.BoxGeometry.prototype, "dispose");
    const edges = createBoxEdgesGeometry([0.078, 0.142, 0.336]);
    expect(boxDisposeSpy).toHaveBeenCalledTimes(1);
    edges.dispose();
    boxDisposeSpy.mockRestore();

    invalidateSpy.mockClear();
    const bufferDisposeSpy = vi.spyOn(THREE.BufferGeometry.prototype, "dispose");
    const proof = buildCaseProof({
      ...partsFor(SUPRIM_SWAP),
      evaluation: engine.evaluate(SUPRIM_SWAP),
    });

    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { rerender, unmount } = render(
      <ProofScene proof={proof} selectedRuleId={null} />,
    );

    expect(invalidateSpy).toHaveBeenCalledTimes(1);
    rerender(<ProofScene proof={proof} selectedRuleId="gpu_length" />);
    expect(invalidateSpy).toHaveBeenCalledTimes(2);

    const disposalsBeforeUnmount = bufferDisposeSpy.mock.calls.length;
    unmount();
    // 4 BoxOutlineMesh EdgesGeometries + cooler/psu rail/tick BufferGeometries disposed.
    expect(bufferDisposeSpy.mock.calls.length).toBeGreaterThan(disposalsBeforeUnmount);

    bufferDisposeSpy.mockRestore();
    consoleErrorSpy.mockRestore();
  });

  it("ignores orbit-drag pointer releases (> 4 px) while preserving ordinary clicks on proof elements and gauges", () => {
    expect(MAX_CLICK_DRAG_PX).toBe(4);
    expect(isDragInteraction(undefined)).toBe(false);
    expect(isDragInteraction(0)).toBe(false);
    expect(isDragInteraction(4)).toBe(false);
    expect(isDragInteraction(4.1)).toBe(true);
    expect(isDragInteraction(24)).toBe(true);

    const proof = buildCaseProof({
      ...partsFor(SUPRIM_SWAP),
      evaluation: engine.evaluate(SUPRIM_SWAP),
    });
    const onSelectRule = vi.fn();
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const { container } = render(
      <ProofScene proof={proof} selectedRuleId={null} onSelectRule={onSelectRule} />,
    );

    const breachMesh = container.querySelector('group[name="limit-breach-gpu_length"] mesh')!;
    const gaugeGroup = container.querySelector('group[name="datum-gauge-psu_length"]')!;
    const gpuMesh = container.querySelector('mesh[name="gpu-measured-volume"]')!;
    expect(breachMesh).toBeTruthy();
    expect(gaugeGroup).toBeTruthy();
    expect(gpuMesh).toBeTruthy();

    // Verify rendering-only polygonOffset separation is configured without modifying coordinates.
    expect(gpuMesh.getAttribute("renderOrder")).toBe("1");
    expect(breachMesh.getAttribute("renderOrder")).toBe("3");

    // Ordinary click (no drag) on overhang and 1D PSU gauge selects the respective rule.
    fireEvent.click(breachMesh);
    expect(onSelectRule).toHaveBeenCalledWith("gpu_length");

    fireEvent.click(gaugeGroup);
    expect(onSelectRule).toHaveBeenCalledWith("psu_length");
    expect(onSelectRule).toHaveBeenCalledTimes(2);

    // Simulated R3F drag-release (event.delta = 18 > 4 px) must NOT trigger selection.
    const invokeWithDelta = (el: Element, delta: number) => {
      const reactPropsKey = Object.keys(el).find((k) => k.startsWith("__reactProps$"));
      const props = reactPropsKey
        ? ((el as unknown as Record<string, { onClick?: (e: unknown) => void }>)[reactPropsKey])
        : undefined;
      expect(props?.onClick).toBeTypeOf("function");
      props?.onClick?.({ delta, stopPropagation: vi.fn() });
    };

    invokeWithDelta(gaugeGroup, 18);
    invokeWithDelta(breachMesh, 32);
    expect(onSelectRule).toHaveBeenCalledTimes(2);

    // Micro-jitter <= 4 px still counts as a click.
    invokeWithDelta(breachMesh, 3);
    expect(onSelectRule).toHaveBeenCalledTimes(3);

    consoleErrorSpy.mockRestore();
  });

  it("maps GPU X/Y/Z rules and 1D cooler/PSU gauges cleanly without fabricating geometry for textual-only selection", () => {
    const proof = buildCaseProof({
      ...partsFor(SUPRIM_SWAP),
      evaluation: engine.evaluate(SUPRIM_SWAP),
    });
    const onSelectRule = vi.fn();
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const { container, rerender } = render(
      <ProofScene proof={proof} selectedRuleId={null} onSelectRule={onSelectRule} />,
    );

    const thicknessPlane = container.querySelector('mesh[name="limit-plane-gpu_thickness"]')!;
    const heightPlane = container.querySelector('mesh[name="limit-plane-gpu_height"]')!;
    const lengthPlane = container.querySelector('mesh[name="limit-plane-gpu_length"]')!;
    const thicknessBreach = container.querySelector('group[name="limit-breach-gpu_thickness"] mesh')!;
    const coolerGauge = container.querySelector('group[name="datum-gauge-cooler_height"]')!;
    const psuGauge = container.querySelector('group[name="datum-gauge-psu_length"]')!;

    expect(thicknessPlane).toBeTruthy();
    expect(heightPlane).toBeTruthy();
    expect(lengthPlane).toBeTruthy();
    expect(thicknessBreach).toBeTruthy();
    expect(coolerGauge).toBeTruthy();
    expect(psuGauge).toBeTruthy();

    fireEvent.click(thicknessBreach);
    fireEvent.click(heightPlane);
    fireEvent.click(lengthPlane);
    fireEvent.click(coolerGauge);
    fireEvent.click(psuGauge);

    expect(onSelectRule.mock.calls.map((c) => c[0])).toEqual([
      "gpu_thickness",
      "gpu_height",
      "gpu_length",
      "cooler_height",
      "psu_length",
    ]);

    // Selecting GPU Y height highlights only gpu_height limit plane opacity (0.24 vs 0.14 / 0.05).
    rerender(<ProofScene proof={proof} selectedRuleId="gpu_height" onSelectRule={onSelectRule} />);
    expect(
      container
        .querySelector('mesh[name="limit-plane-gpu_height"] meshBasicMaterial')!
        .getAttribute("opacity"),
    ).toBe("0.24");
    expect(
      container
        .querySelector('mesh[name="limit-plane-gpu_length"] meshBasicMaterial')!
        .getAttribute("opacity"),
    ).toBe("0.14");

    // Selecting cooler_height highlights cooler gauge rail/tick in #edf1f5.
    rerender(<ProofScene proof={proof} selectedRuleId="cooler_height" onSelectRule={onSelectRule} />);
    const coolerMaterials = Array.from(coolerGauge.querySelectorAll("lineBasicMaterial")).map((el) =>
      el.getAttribute("color"),
    );
    expect(coolerMaterials).toContain("#edf1f5");

    // Selecting a textual-only rule (mfg_psu_requirement) leaves all spatial planes/gauges unhighlighted and adds zero meshes.
    const countBeforeTextual = container.querySelectorAll("mesh, group").length;
    rerender(
      <ProofScene proof={proof} selectedRuleId="mfg_psu_requirement" onSelectRule={onSelectRule} />,
    );
    expect(container.querySelectorAll("mesh, group").length).toBe(countBeforeTextual);
    expect(
      container
        .querySelector('mesh[name="limit-plane-gpu_height"] meshBasicMaterial')!
        .getAttribute("opacity"),
    ).toBe("0.05");
    expect(
      Array.from(coolerGauge.querySelectorAll("lineBasicMaterial")).map((el) =>
        el.getAttribute("color"),
      ),
    ).not.toContain("#edf1f5");

    consoleErrorSpy.mockRestore();
  });
});
