import { beforeAll, describe, expect, it } from "vitest";

import { loadEngine, type RigFitEngine } from "@/core/engine";
import type { BuildEvaluation } from "@/core/generated/BuildEvaluation";
import type { BuildState } from "@/core/generated/BuildState";
import type { Component } from "@/core/generated/Component";

import { SPATIAL_DATUM_POLICY, buildCaseProof } from "./caseProof";

/**
 * M5.3 — Engine-Backed Case Proof tests against real Rust/WASM output.
 *
 * Every spec, delta, axis, and verdict below is produced dynamically from
 * `catalog.json` via `loadEngine()`. Nothing in `caseProof.ts` hardcodes
 * hardware specs or evaluates compatibility independently.
 */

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

const VENTUS_GLASS_BASELINE: BuildState = {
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

const SUPRIM_GLASS_SWAP: BuildState = {
  ...VENTUS_GLASS_BASELINE,
  gpu: SUPRIM_X_ID,
};

function partsInputFor(build: BuildState) {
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

describe("M5.3 engine-backed caseProof", () => {
  it("constructs a pass-only spatial proof with signed negative deltas for the compatible VENTUS baseline", () => {
    const evaluation = engine.evaluate(VENTUS_GLASS_BASELINE);
    const proof = buildCaseProof({
      ...partsInputFor(VENTUS_GLASS_BASELINE),
      evaluation,
    });

    expect(proof.verdict).toBe("COMPATIBLE");
    expect(proof.primaryRuleId).toBeNull();
    expect(proof.partIds).toEqual({
      caseId: NR200P_ID,
      gpuId: VENTUS_ID,
      coolerId: L9X65_ID,
      psuId: SF750_ID,
    });

    const gpuLength = proof.spatialFindings.find((f) => f.ruleId === "gpu_length")!;
    const gpuHeight = proof.spatialFindings.find((f) => f.ruleId === "gpu_height")!;
    const gpuThickness = proof.spatialFindings.find((f) => f.ruleId === "gpu_thickness")!;
    const coolerHeight = proof.spatialFindings.find((f) => f.ruleId === "cooler_height")!;
    const psuLength = proof.spatialFindings.find((f) => f.ruleId === "psu_length")!;

    expect(gpuLength).toMatchObject({
      axis: "z",
      actualMm: 308,
      limitMm: 330,
      deltaMm: -22,
      exceeds: false,
      breach: null,
      state: "seat",
    });
    expect(gpuHeight).toMatchObject({
      axis: "y",
      actualMm: 120,
      limitMm: 156,
      deltaMm: -36,
      exceeds: false,
      breach: null,
    });
    expect(gpuThickness).toMatchObject({
      axis: "x",
      actualMm: 50,
      limitMm: 60,
      deltaMm: -10,
      exceeds: false,
      breach: null,
    });
    expect(coolerHeight).toMatchObject({
      axis: "y",
      actualMm: 65,
      limitMm: 153,
      deltaMm: -88,
      exceeds: false,
      breach: null,
    });
    expect(psuLength).toMatchObject({
      axis: "z",
      actualMm: 100,
      limitMm: 130,
      deltaMm: -30,
      exceeds: false,
      breach: null,
    });

    expect(proof.gpuAssembly).not.toBeNull();
    expect(proof.gpuAssembly!.gpuBox.sizeM).toEqual([0.05, 0.12, 0.308]);
    expect(proof.gpuAssembly!.clearanceEnvelopeBox.sizeM).toEqual([0.06, 0.156, 0.33]);
    expect(proof.gpuAssembly!.overhangs).toHaveLength(0);
    expect(gpuLength.partProvenance?.source_url).toContain("msi.com");
    expect(gpuLength.caseProvenance?.source_url).toContain("coolermaster.com");
  });

  it("constructs independent GPU length and thickness breaches while reading gpu_height from demonstration.axis (not shot)", () => {
    const evaluation = engine.evaluate(SUPRIM_GLASS_SWAP);

    // Precondition in real Rust output: gpu_height has misleading shot="gpu_thickness"
    // while demonstration.axis="y".
    const rawHeightRule = evaluation.rules.find((r) => r.rule_id === "gpu_height")!;
    expect(rawHeightRule.demonstration?.shot).toBe("gpu_thickness");
    expect(rawHeightRule.demonstration?.axis).toBe("y");

    const proof = buildCaseProof({
      ...partsInputFor(SUPRIM_GLASS_SWAP),
      evaluation,
    });

    expect(proof.verdict).toBe("INCOMPATIBLE");
    expect(proof.primaryRuleId).toBe("gpu_length");

    const gpuLength = proof.spatialFindings.find((f) => f.ruleId === "gpu_length")!;
    const gpuThickness = proof.spatialFindings.find((f) => f.ruleId === "gpu_thickness")!;
    const gpuHeight = proof.spatialFindings.find((f) => f.ruleId === "gpu_height")!;

    expect(gpuLength).toMatchObject({
      axis: "z",
      actualMm: 336,
      limitMm: 330,
      deltaMm: 6,
      exceeds: true,
      state: "reject",
    });
    expect(gpuLength.breach).toMatchObject({
      axis: "z",
      startMm: 330,
      endMm: 336,
      excessMm: 6,
      startM: 0.33,
      endM: 0.336,
      excessM: 0.006,
    });

    expect(gpuThickness).toMatchObject({
      axis: "x",
      actualMm: 78,
      limitMm: 60,
      deltaMm: 18,
      exceeds: true,
      state: "reject",
    });
    expect(gpuThickness.breach).toMatchObject({
      axis: "x",
      startMm: 60,
      endMm: 78,
      excessMm: 18,
      startM: 0.06,
      endM: 0.078,
      excessM: 0.018,
    });

    // Authoritative axis uses demonstration.axis ("y"), NOT shot ("gpu_thickness").
    // Signed delta matches evidence.delta (-14 mm, NOT inverted gap_mm +14).
    expect(gpuHeight.axis).toBe("y");
    expect(gpuHeight.datum).toBe(SPATIAL_DATUM_POLICY.gpu_height.datum);
    expect(gpuHeight.deltaMm).toBe(-14);
    expect(gpuHeight.exceeds).toBe(false);
    expect(gpuHeight.limitPlane.offsetM).toBe(0.156);

    // 3D assembly contains measured SUPRIM X box + NR200P limits + two separate overhangs.
    expect(proof.gpuAssembly!.gpuBox.sizeM).toEqual([0.078, 0.142, 0.336]);
    expect(proof.gpuAssembly!.clearanceEnvelopeBox.sizeM).toEqual([0.06, 0.156, 0.33]);
    expect(proof.gpuAssembly!.overhangs).toHaveLength(2);

    const zOverhang = proof.gpuAssembly!.overhangs.find((o) => o.ruleId === "gpu_length")!;
    const xOverhang = proof.gpuAssembly!.overhangs.find((o) => o.ruleId === "gpu_thickness")!;
    expect(zOverhang.box.sizeM).toEqual([0.078, 0.142, 0.006]);
    expect(zOverhang.box.minM).toEqual([0, 0, 0.33]);
    expect(zOverhang.box.maxM).toEqual([0.078, 0.142, 0.336]);

    expect(xOverhang.box.sizeM).toEqual([0.018, 0.142, 0.336]);
    expect(xOverhang.box.minM).toEqual([0.06, 0, 0]);
    expect(xOverhang.box.maxM).toEqual([0.078, 0.142, 0.336]);
  });

  it("keeps PSU requirement, power estimate, sockets, form factor, and RAM clearance strictly textual", () => {
    const evaluation = engine.evaluate(SUPRIM_GLASS_SWAP);
    const proof = buildCaseProof({
      ...partsInputFor(SUPRIM_GLASS_SWAP),
      evaluation,
    });

    const spatialIds = new Set(proof.spatialFindings.map((f) => f.ruleId));
    expect(spatialIds).toEqual(
      new Set(["gpu_length", "gpu_height", "gpu_thickness", "cooler_height", "psu_length"]),
    );

    const mfgPsu = proof.textualFindings.find((f) => f.ruleId === "mfg_psu_requirement")!;
    expect(mfgPsu).toMatchObject({
      outcome: "INCOMPATIBLE",
      reasonNonSpatial: "unsupported_datum",
      evidence: { actual: 750, limit: 850, delta: -100, unit: "watt" },
    });

    for (const ruleId of [
      "cpu_socket",
      "cooler_socket",
      "mb_form_factor",
      "psu_form_factor",
      "ram_clearance",
      "psu_load_estimate",
      "gpu_power",
    ]) {
      expect(proof.textualFindings.some((f) => f.ruleId === ruleId)).toBe(true);
    }
  });

  it("tracks NH-U12S cooler clearance difference between vented steel (+3 mm) and tempered glass (+5 mm)", () => {
    const steelBuild: BuildState = {
      ...VENTUS_GLASS_BASELINE,
      cooler: U12S_ID,
      panel_mode: "steel",
    };
    const glassBuild: BuildState = {
      ...VENTUS_GLASS_BASELINE,
      cooler: U12S_ID,
      panel_mode: "tempered_glass",
    };

    const steelProof = buildCaseProof({
      ...partsInputFor(steelBuild),
      evaluation: engine.evaluate(steelBuild),
    });
    const glassProof = buildCaseProof({
      ...partsInputFor(glassBuild),
      evaluation: engine.evaluate(glassBuild),
    });

    const steelCooler = steelProof.spatialFindings.find((f) => f.ruleId === "cooler_height")!;
    const glassCooler = glassProof.spatialFindings.find((f) => f.ruleId === "cooler_height")!;

    expect(steelCooler).toMatchObject({
      axis: "y",
      actualMm: 158,
      limitMm: 155,
      deltaMm: 3,
      exceeds: true,
    });
    expect(steelCooler.breach?.excessMm).toBe(3);

    expect(glassCooler).toMatchObject({
      axis: "y",
      actualMm: 158,
      limitMm: 153,
      deltaMm: 5,
      exceeds: true,
    });
    expect(glassCooler.breach?.excessMm).toBe(5);
  });

  it("refuses spatial geometry when evidence is disputed and handles null evaluation cleanly", () => {
    const evaluation = structuredClone(engine.evaluate(SUPRIM_GLASS_SWAP)) as BuildEvaluation;
    const gpuLenRule = evaluation.rules.find((r) => r.rule_id === "gpu_length")!;
    gpuLenRule.evidence!.disputed = true;

    const disputedProof = buildCaseProof({
      ...partsInputFor(SUPRIM_GLASS_SWAP),
      evaluation,
    });

    expect(disputedProof.spatialFindings.some((f) => f.ruleId === "gpu_length")).toBe(false);
    const textualGpuLen = disputedProof.textualFindings.find((f) => f.ruleId === "gpu_length")!;
    expect(textualGpuLen.reasonNonSpatial).toBe("disputed_evidence");
    expect(disputedProof.gpuAssembly).toBeNull();

    const emptyProof = buildCaseProof({
      casePart: null,
      gpuPart: null,
      coolerPart: null,
      psuPart: null,
      evaluation: null,
    });
    expect(emptyProof.verdict).toBeNull();
    expect(emptyProof.spatialFindings).toEqual([]);
    expect(emptyProof.textualFindings).toEqual([]);
    expect(emptyProof.gpuAssembly).toBeNull();
  });

  it("rejects mismatched GPU/case Component vs evaluation evidence and refuses INSUFFICIENT_DATA with partial demonstration", () => {
    const suprimEval = engine.evaluate(SUPRIM_GLASS_SWAP);
    const ventusParts = partsInputFor(VENTUS_GLASS_BASELINE);

    // Mismatched GPU: VENTUS component paired with SUPRIM X evaluation.
    const mismatchedGpuProof = buildCaseProof({
      ...ventusParts,
      evaluation: suprimEval,
    });
    expect(mismatchedGpuProof.gpuAssembly).toBeNull();
    for (const gpuRuleId of ["gpu_length", "gpu_height", "gpu_thickness"]) {
      expect(mismatchedGpuProof.spatialFindings.some((f) => f.ruleId === gpuRuleId)).toBe(false);
      const textual = mismatchedGpuProof.textualFindings.find((f) => f.ruleId === gpuRuleId)!;
      expect(textual.reasonNonSpatial).toBe("stale_component_mismatch");
    }

    // Mismatched case: O11 Vision case paired with NR200P evaluation.
    const o11Case = partsById.get("case-lian-li-o11-vision") ?? null;
    expect(o11Case).not.toBeNull();
    const mismatchedCaseProof = buildCaseProof({
      ...partsInputFor(SUPRIM_GLASS_SWAP),
      casePart: o11Case,
      evaluation: suprimEval,
    });
    expect(mismatchedCaseProof.spatialFindings).toHaveLength(0);
    expect(mismatchedCaseProof.gpuAssembly).toBeNull();
    expect(
      mismatchedCaseProof.textualFindings.find((f) => f.ruleId === "gpu_length")!
        .reasonNonSpatial,
    ).toBe("stale_component_mismatch");

    // INSUFFICIENT_DATA with partial evidence + demonstration must stay strictly textual.
    const insufficientEval = structuredClone(suprimEval) as BuildEvaluation;
    const coolerRule = insufficientEval.rules.find((r) => r.rule_id === "cooler_height")!;
    coolerRule.outcome = "INSUFFICIENT_DATA";
    expect(coolerRule.evidence).not.toBeNull();
    expect(coolerRule.demonstration).not.toBeNull();

    const insufficientProof = buildCaseProof({
      ...partsInputFor(SUPRIM_GLASS_SWAP),
      evaluation: insufficientEval,
    });
    expect(insufficientProof.spatialFindings.some((f) => f.ruleId === "cooler_height")).toBe(
      false,
    );
    const textualCooler = insufficientProof.textualFindings.find(
      (f) => f.ruleId === "cooler_height",
    )!;
    expect(textualCooler.outcome).toBe("INSUFFICIENT_DATA");
    expect(textualCooler.reasonNonSpatial).toBe("insufficient_data");
  });
});
