import { describe, expect, it } from "vitest";

import { loadEngine } from "@/core/engine";
import type { BuildState } from "@/core/generated/BuildState";
import type { Component } from "@/core/generated/Component";

import {
  PROOF_VIEWPORTS,
  PROJECTION_TOLERANCE_PX,
  buildOrthographicProofSheet,
  createUniformProjection,
} from "./orthographicProof";
import { buildPlacementModel } from "./placementModel";

function clonePartMap(parts: Component[]): Map<string, Component> {
  return new Map(parts.map((part) => [part.id, structuredClone(part)]));
}

const NR200P_REJECT: BuildState = {
  case: "case-cm-nr200p",
  motherboard: "mb-asus-rog-strix-b650e-i",
  cpu: "cpu-amd-ryzen-5-7600",
  cooler: "cooler-noctua-nh-u12s",
  memory: "mem-gskill-trident-z5-32gb",
  gpu: "gpu-msi-rtx-4090-suprim-x",
  psu: "psu-corsair-sf750",
  gpu_orientation: "horizontal",
  panel_mode: "steel",
  uses_riser: null,
  bios_pcie_link_speed: "unknown",
};

describe("M4.4b orthographicProof pure geometry, provenance & delta invariants", () => {
  it("computes exact uniform projection scale and preserves actual/limit/delta proportions across viewports", async () => {
    const engine = await loadEngine();
    const partsById = clonePartMap(engine.parts());
    const evaluation = engine.evaluate(NR200P_REJECT);
    const model = buildPlacementModel({ build: NR200P_REJECT, partsById, evaluation });

    for (const preset of ["desktop", "tablet", "mobile"] as const) {
      const vp = PROOF_VIEWPORTS[preset];
      const sheet = buildOrthographicProofSheet(model, vp);
      const side = sheet.views.side;

      const physW = side.projection.windowMm.maxU - side.projection.windowMm.minU;
      const physH = side.projection.windowMm.maxV - side.projection.windowMm.minV;
      const expectedScale = Math.min(
        (vp.width - vp.padding * 2) / physW,
        (vp.height - vp.padding * 2) / physH,
      );
      expect(side.projection.scale).toBeCloseTo(expectedScale, 8);
      expect(side.projection.isDegenerateInput).toBe(false);

      // Equal U and V scaling (never stretched independently):
      const u100 = side.projection.uPx(100) - side.projection.uPx(0);
      const v100 = side.projection.vPx(0) - side.projection.vPx(100);
      expect(Math.abs(u100 - v100)).toBeLessThan(PROJECTION_TOLERANCE_PX);

      // GPU length: 336 actual vs 330 limit -> delta +6 mm on Z (U-axis of Side Elevation)
      const gpuLen = side.installedDimensions.find((d) => d.ruleId === "gpu_length")!;
      expect(gpuLen.isQuantitative).toBe(true);
      expect(gpuLen.actualMm).toBe(336);
      expect(gpuLen.limitMm).toBe(330);
      expect(gpuLen.deltaMm).toBe(6);

      const projectedDeltaU = gpuLen.actualPx! - gpuLen.limitPx!;
      expect(Math.abs(projectedDeltaU - side.projection.scale * 6)).toBeLessThan(
        PROJECTION_TOLERANCE_PX,
      );
      expect(
        Math.abs(
          gpuLen.overshootSegmentPx!.lengthPx - side.projection.scale * 6,
        ),
      ).toBeLessThan(PROJECTION_TOLERANCE_PX);
      expect(gpuLen.bodyWithinLimitPx!.lengthPx / gpuLen.overshootSegmentPx!.lengthPx).toBeCloseTo(
        330 / 6,
        6,
      );
      expect(gpuLen.visualStyle.hatchKind).toBe("overshoot_diagonal");
      expect(gpuLen.visualStyle.statusBadge).toBe("LIMIT EXCEEDED (1D)");
      expect(gpuLen.visualStyle.excessCaption).toContain("1D limit exceedance");

      // Vertical V-axis check (cooler_height: 158 vs 155 -> +3 mm; vPx shrinks upward)
      const coolerH = side.installedDimensions.find((d) => d.ruleId === "cooler_height")!;
      const projectedDeltaV = coolerH.limitPx! - coolerH.actualPx!;
      expect(Math.abs(projectedDeltaV - side.projection.scale * 3)).toBeLessThan(
        PROJECTION_TOLERANCE_PX,
      );
      expect(coolerH.spareGapSegmentPx).toBeNull();
    }
  });

  it("maps Front (X-Y), Side (Z-Y), and Top (X-Z) axes accurately including zero and negative deltas", async () => {
    const engine = await loadEngine();
    const partsById = clonePartMap(engine.parts());

    const fitBuild: BuildState = {
      ...NR200P_REJECT,
      cooler: "cooler-noctua-nh-l9x65",
      gpu: "gpu-msi-rtx-4070-ti-super-ventus-3x",
    };
    const model = buildPlacementModel({
      build: fitBuild,
      partsById,
      evaluation: engine.evaluate(fitBuild),
    });
    const sheet = buildOrthographicProofSheet(model, PROOF_VIEWPORTS.desktop);

    // Front (X-Y): gpu_thickness (X), gpu_height (Y), cooler_height (Y)
    const frontRules = sheet.views.front.installedDimensions.map((d) => d.ruleId);
    expect(frontRules).toContain("gpu_thickness");
    expect(frontRules).toContain("gpu_height");
    expect(frontRules).toContain("cooler_height");
    expect(frontRules).not.toContain("gpu_length");

    // Side (Z-Y): gpu_length (Z), psu_length (Z), gpu_height (Y), cooler_height (Y)
    const sideRules = sheet.views.side.installedDimensions.map((d) => d.ruleId);
    expect(sideRules).toContain("gpu_length");
    expect(sideRules).toContain("psu_length");
    expect(sideRules).toContain("cooler_height");
    expect(sideRules).not.toContain("gpu_thickness");

    // Top (X-Z): gpu_thickness (X), gpu_length (Z), psu_length (Z)
    const topRules = sheet.views.top.installedDimensions.map((d) => d.ruleId);
    expect(topRules).toContain("gpu_thickness");
    expect(topRules).toContain("gpu_length");
    expect(topRules).toContain("psu_length");
    expect(topRules).not.toContain("cooler_height");

    // Negative delta (-22 mm spare on 4070 Ti SUPER length 308 vs 330)
    const gpuLen = sheet.views.side.installedDimensions.find((d) => d.ruleId === "gpu_length")!;
    expect(gpuLen.deltaMm).toBe(-22);
    expect(gpuLen.overshootSegmentPx).toBeNull();
    expect(
      Math.abs(gpuLen.spareGapSegmentPx!.lengthPx - sheet.views.side.projection.scale * 22),
    ).toBeLessThan(PROJECTION_TOLERANCE_PX);
    expect(gpuLen.visualStyle.lineStyle).toBe("solid");
    expect(gpuLen.visualStyle.statusBadge).toBe("VERIFIED CLEARANCE");

    // Zero delta check (cooler actual 155 vs NR200P 155 -> 0 mm spare, no overshoot)
    const zeroMap = clonePartMap(engine.parts());
    const exactCooler = structuredClone(zeroMap.get("cooler-noctua-nh-u12s")!);
    exactCooler.specs.height_mm![0]!.value = 155;
    zeroMap.set(exactCooler.id, exactCooler);
    const zeroEval = structuredClone(engine.evaluate(fitBuild));
    const coolerRule = zeroEval.rules.find((r) => r.rule_id === "cooler_height")!;
    coolerRule.outcome = "COMPATIBLE";
    coolerRule.evidence!.actual = 155;
    coolerRule.evidence!.limit = 155;
    coolerRule.evidence!.delta = 0;

    const zeroModel = buildPlacementModel({ build: fitBuild, partsById: zeroMap, evaluation: zeroEval });
    const zeroSheet = buildOrthographicProofSheet(zeroModel, PROOF_VIEWPORTS.desktop);
    const zeroCooler = zeroSheet.views.front.installedDimensions.find(
      (d) => d.ruleId === "cooler_height",
    )!;
    expect(zeroCooler.deltaMm).toBe(0);
    expect(zeroCooler.overshootSegmentPx).toBeNull();
    expect(zeroCooler.spareGapSegmentPx?.lengthPx).toBe(0);
  });

  it("represents tight margins, disputed claims, estimated/derived confidence, insufficient data, NOT_MODELLED, and qualitative RAM", async () => {
    const engine = await loadEngine();
    const partsById = clonePartMap(engine.parts());

    // 1. Q58 tight cooler margin (65 vs 67 -> -2 mm disclaimer) + NOT_MODELLED GPU height/thickness
    const q58Build: BuildState = {
      ...NR200P_REJECT,
      case: "case-lian-li-q58",
      cooler: "cooler-noctua-nh-l9x65",
      gpu: "gpu-msi-rtx-4070-ti-super-ventus-3x",
      uses_riser: true,
      bios_pcie_link_speed: "gen3",
    };
    const q58Model = buildPlacementModel({
      build: q58Build,
      partsById,
      evaluation: engine.evaluate(q58Build),
    });
    const q58Sheet = buildOrthographicProofSheet(q58Model, PROOF_VIEWPORTS.desktop);

    const tightCooler = q58Sheet.views.side.installedDimensions.find(
      (d) => d.ruleId === "cooler_height",
    )!;
    expect(tightCooler.status).toBe("tight_margin");
    expect(tightCooler.visualStyle.lineStyle).toBe("long_dash");
    expect(tightCooler.visualStyle.markerKind).toBe("warning_ticks");
    expect(
      Math.abs(tightCooler.spareGapSegmentPx!.lengthPx - q58Sheet.views.side.projection.scale * 2),
    ).toBeLessThan(PROJECTION_TOLERANCE_PX);

    // NOT_MODELLED hatch bands & absence of numeric pass bar
    expect(q58Sheet.views.front.unmodelledBands.length).toBe(2);
    for (const band of q58Sheet.views.front.unmodelledBands) {
      expect(band.hatchKind).toBe("not_modelled_diagonal");
      expect(band.showsPassingIndicator).toBe(false);
    }
    const q58GpuHeight = q58Sheet.views.front.installedDimensions.find(
      (d) => d.ruleId === "gpu_height",
    )!;
    expect(q58GpuHeight.status).toBe("not_modelled");
    expect(q58GpuHeight.actualPx).toBeNull();
    expect(q58GpuHeight.limitPx).toBeNull();

    // Qualitative RAM clearance ("full") stays separated cleanly from quantitative dims
    const ramCallout = q58Sheet.qualitativeSummary.find((q) => q.ruleId === "ram_clearance")!;
    expect(ramCallout.isQuantitative).toBe(false);
    expect(ramCallout.status).toBe("qualitative_ok");
    expect(ramCallout.summary).toContain("does not overhang");

    // 2. A4-H2O insufficient_data PSU ceiling (psu_max_length_mm is null -> never 0, no bar drawn)
    const a4Build: BuildState = { ...q58Build, case: "case-lian-li-a4-h2o" };
    const a4Model = buildPlacementModel({
      build: a4Build,
      partsById,
      evaluation: engine.evaluate(a4Build),
    });
    const a4Sheet = buildOrthographicProofSheet(a4Model, PROOF_VIEWPORTS.desktop);
    const a4Psu = a4Sheet.views.side.installedDimensions.find((d) => d.ruleId === "psu_length")!;
    expect(a4Psu.status).toBe("insufficient_data");
    expect(a4Psu.actualPx).toBeNull();
    expect(a4Psu.limitPx).toBeNull();
    expect(a4Psu.bodyWithinLimitPx).toBeNull();
    expect(a4Psu.visualStyle.markerKind).toBe("question_mark");
    expect(a4Psu.provenance.caseConfidence).toBe("unknown");

    // 3. Disputed & Estimated confidence preservation (never silently upgraded)
    const disputedParts = clonePartMap(engine.parts());
    const disputedGpu = structuredClone(disputedParts.get("gpu-msi-rtx-4070-ti-super-ventus-3x")!);
    disputedGpu.specs.length_mm!.push({
      value: 325,
      unit: "mm",
      provenance: {
        source_kind: "press_article",
        source_url: "https://example.com/review",
        confidence: "estimated",
        verification: "unverified",
        last_checked: "2026-12-03",
        note: "Measured incl. bracket variant",
      },
    });
    disputedParts.set(disputedGpu.id, disputedGpu);

    const disputedEval = structuredClone(engine.evaluate(q58Build));
    const lenRule = disputedEval.rules.find((r) => r.rule_id === "gpu_length")!;
    lenRule.evidence!.disputed = true;
    const disputedModel = buildPlacementModel({
      build: q58Build,
      partsById: disputedParts,
      evaluation: disputedEval,
    });
    const disputedSheet = buildOrthographicProofSheet(disputedModel, PROOF_VIEWPORTS.desktop);
    const dispGpuDim = disputedSheet.views.side.installedDimensions.find(
      (d) => d.ruleId === "gpu_length",
    )!;
    expect(dispGpuDim.provenance.disputed).toBe(true);
    expect(dispGpuDim.provenance.partClaims).toHaveLength(2);
    expect(dispGpuDim.provenance.partConfidence).toBe("estimated");
    expect(dispGpuDim.provenance.aggregateConfidence).toBe("estimated");
    expect(dispGpuDim.provenance.aggregateVerification).toBe("unverified");
    expect(dispGpuDim.visualStyle.disputedFlag).toBe(true);
    expect(dispGpuDim.visualStyle.lineStyle).toBe("double_dashed");
    expect(dispGpuDim.visualStyle.markerKind).toBe("dual_claim_ticks");
  });

  it("computes installed-vs-preview comparisons without mutating BuildState and handles non-comparable preview axes", async () => {
    const engine = await loadEngine();
    const partsById = clonePartMap(engine.parts());

    const previewPart = partsById.get("gpu-msi-rtx-4070-ti-super-ventus-3x")!;
    const previewBuild: BuildState = { ...NR200P_REJECT, gpu: previewPart.id };
    const snapBefore = structuredClone(NR200P_REJECT);

    const model = buildPlacementModel({
      build: NR200P_REJECT,
      partsById,
      evaluation: engine.evaluate(NR200P_REJECT),
      previewSlot: "gpu",
      previewPart,
      previewEvaluation: engine.evaluate(previewBuild),
    });

    const sheet = buildOrthographicProofSheet(model, PROOF_VIEWPORTS.desktop);
    expect(NR200P_REJECT).toEqual(snapBefore);
    expect(sheet.hasActivePreview).toBe(true);

    const lenComp = sheet.views.side.comparisons.find((c) => c.ruleId === "gpu_length")!;
    expect(lenComp.view).toBe("side");
    expect(lenComp.comparable).toBe(true);
    expect(lenComp.installedActualMm).toBe(336);
    expect(lenComp.previewActualMm).toBe(308);
    expect(lenComp.actualDeltaMm).toBe(-28);
    expect(lenComp.clearanceDeltaMm).toBe(-28);
    expect(
      Math.abs(lenComp.actualDeltaPx! - sheet.views.side.projection.scale * -28),
    ).toBeLessThan(PROJECTION_TOLERANCE_PX);

    // Top view carries the exact same -28 mm diff projected at top.projection.scale
    const topComp = sheet.views.top.comparisons.find((c) => c.ruleId === "gpu_length")!;
    expect(topComp.view).toBe("top");
    expect(
      Math.abs(topComp.actualDeltaPx! - sheet.views.top.projection.scale * -28),
    ).toBeLessThan(PROJECTION_TOLERANCE_PX);

    // Null GPU spec on preview makes gpu_length non-comparable rather than fabricating 0 mm delta
    const nullParts = clonePartMap(engine.parts());
    const nullGpu = structuredClone(previewPart);
    nullGpu.specs.length_mm = [
      {
        value: null,
        unit: "mm",
        provenance: {
          source_kind: "manufacturer_page",
          source_url: null,
          confidence: "unknown",
          verification: "unverified",
          last_checked: "2026-12-03",
          note: "Missing spec",
        },
      },
    ];
    nullParts.set(nullGpu.id, nullGpu);

    const nullPrevEval = structuredClone(engine.evaluate(previewBuild));
    const nullLenRule = nullPrevEval.rules.find((r) => r.rule_id === "gpu_length")!;
    nullLenRule.outcome = "INSUFFICIENT_DATA";
    nullLenRule.evidence = null;
    nullLenRule.demonstration = null;

    const nonCompModel = buildPlacementModel({
      build: NR200P_REJECT,
      partsById: nullParts,
      evaluation: engine.evaluate(NR200P_REJECT),
      previewSlot: "gpu",
      previewPart: nullGpu,
      previewEvaluation: nullPrevEval,
    });
    const nonCompSheet = buildOrthographicProofSheet(nonCompModel, PROOF_VIEWPORTS.desktop);
    const nonComp = nonCompSheet.comparisons.find((c) => c.ruleId === "gpu_length")!;
    expect(nonComp.comparable).toBe(false);
    expect(nonComp.actualDeltaMm).toBeNull();
    expect(nonComp.clearanceDeltaMm).toBeNull();
  });

  it("keeps part actual provenance separate from case limit provenance and detects disputes strictly on conflicting same-spec claims or Evidence.disputed", async () => {
    const engine = await loadEngine();
    const partsById = clonePartMap(engine.parts());

    // 1. One GPU source (336 mm manufacturer) + one Case limit source (330 mm manufacturer)
    //    must NEVER imply a dispute despite having two provenance records.
    const cleanEval = engine.evaluate(NR200P_REJECT);
    const cleanModel = buildPlacementModel({
      build: NR200P_REJECT,
      partsById,
      evaluation: cleanEval,
    });
    const cleanSheet = buildOrthographicProofSheet(cleanModel, PROOF_VIEWPORTS.desktop);
    const cleanGpuLen = cleanSheet.views.side.installedDimensions.find(
      (d) => d.ruleId === "gpu_length",
    )!;
    expect(cleanGpuLen.provenance.engineDisputed).toBe(false);
    expect(cleanGpuLen.provenance.caseDisputed).toBe(false);
    expect(cleanGpuLen.provenance.partDisputed).toBe(false);
    expect(cleanGpuLen.provenance.disputed).toBe(false);
    expect(cleanGpuLen.provenance.partClaims).toHaveLength(1);
    expect(cleanGpuLen.provenance.caseClaims).toHaveLength(1);
    expect(cleanGpuLen.provenance.partClaims[0]?.valueMm).toBe(336);
    expect(cleanGpuLen.provenance.caseClaims[0]?.valueMm).toBe(330);
    expect(cleanGpuLen.visualStyle.disputedFlag).toBe(false);

    // 2. Two MATCHING sources for the same GPU dimension (308 & 308) do NOT automatically imply dispute.
    const agreeParts = clonePartMap(engine.parts());
    const fitGpu = structuredClone(agreeParts.get("gpu-msi-rtx-4070-ti-super-ventus-3x")!);
    fitGpu.specs.length_mm!.push({
      value: 308,
      unit: "mm",
      provenance: {
        source_kind: "datasheet_pdf",
        source_url: "https://example.com/datasheet.pdf",
        confidence: "verified",
        verification: "cross_checked",
        last_checked: "2026-12-03",
        note: "Corroborating datasheet",
      },
    });
    agreeParts.set(fitGpu.id, fitGpu);

    const fitBuild: BuildState = {
      ...NR200P_REJECT,
      cooler: "cooler-noctua-nh-l9x65",
      gpu: fitGpu.id,
    };
    const fitEvalClean = structuredClone(engine.evaluate(fitBuild));
    fitEvalClean.rules.find((r) => r.rule_id === "gpu_length")!.evidence!.disputed = false;
    const agreeModel = buildPlacementModel({
      build: fitBuild,
      partsById: agreeParts,
      evaluation: fitEvalClean,
    });
    const agreeSheet = buildOrthographicProofSheet(agreeModel, PROOF_VIEWPORTS.desktop);
    const agreeDim = agreeSheet.views.side.installedDimensions.find(
      (d) => d.ruleId === "gpu_length",
    )!;
    expect(agreeDim.provenance.partClaims).toHaveLength(2);
    expect(agreeDim.provenance.partDisputed).toBe(false);
    expect(agreeDim.provenance.caseDisputed).toBe(false);
    expect(agreeDim.provenance.disputed).toBe(false);
    // Aggregate confidence never upgrades verified < manufacturer
    expect(agreeDim.provenance.partConfidence).toBe("verified");
    expect(agreeDim.provenance.caseConfidence).toBe("manufacturer");
    expect(agreeDim.provenance.aggregateConfidence).toBe("verified");

    // 3. Two CONFLICTING sources for the same GPU dimension (308 vs 325, both manufacturer)
    //    sets partDisputed & disputed while keeping aggregateConfidence = "manufacturer" (separate!).
    const conflictParts = clonePartMap(engine.parts());
    const conflictGpu = structuredClone(conflictParts.get(fitGpu.id)!);
    conflictGpu.specs.length_mm!.push({
      value: 325,
      unit: "mm",
      provenance: {
        source_kind: "manufacturer_page",
        source_url: "https://example.com/regional-spec",
        confidence: "manufacturer",
        verification: "source_accessed",
        last_checked: "2026-12-03",
        note: "Competing SKU sheet",
      },
    });
    conflictParts.set(conflictGpu.id, conflictGpu);

    const conflictEval = structuredClone(engine.evaluate(fitBuild));
    conflictEval.rules.find((r) => r.rule_id === "gpu_length")!.evidence!.disputed = false;
    const conflictModel = buildPlacementModel({
      build: fitBuild,
      partsById: conflictParts,
      evaluation: conflictEval,
    });
    const conflictSheet = buildOrthographicProofSheet(conflictModel, PROOF_VIEWPORTS.desktop);
    const conflictDim = conflictSheet.views.side.installedDimensions.find(
      (d) => d.ruleId === "gpu_length",
    )!;
    expect(conflictDim.provenance.partDisputed).toBe(true);
    expect(conflictDim.provenance.caseDisputed).toBe(false);
    expect(conflictDim.provenance.disputed).toBe(true);
    expect(conflictDim.provenance.partClaims.map((c) => c.valueMm)).toEqual([308, 325]);
    expect(conflictDim.provenance.aggregateConfidence).toBe("manufacturer");

    // 4. Authoritative Evidence.disputed is preserved even when frontend claims match/single.
    const engineDisputedEval = structuredClone(engine.evaluate(NR200P_REJECT));
    engineDisputedEval.rules.find((r) => r.rule_id === "gpu_length")!.evidence!.disputed = true;
    const engineDisputedModel = buildPlacementModel({
      build: NR200P_REJECT,
      partsById,
      evaluation: engineDisputedEval,
    });
    const engineDisputedSheet = buildOrthographicProofSheet(
      engineDisputedModel,
      PROOF_VIEWPORTS.desktop,
    );
    const engDispDim = engineDisputedSheet.views.side.installedDimensions.find(
      (d) => d.ruleId === "gpu_length",
    )!;
    expect(engDispDim.provenance.engineDisputed).toBe(true);
    expect(engDispDim.provenance.partDisputed).toBe(false);
    expect(engDispDim.provenance.caseDisputed).toBe(false);
    expect(engDispDim.provenance.disputed).toBe(true);
  });

  it("handles degenerate and out-of-bounds projection windows cleanly without NaN or non-positive scales", () => {
    const deg1 = createUniformProjection(
      "side",
      { minU: 100, maxU: 100, minV: 50, maxV: -10 },
      { width: 400, height: 300, padding: 20 },
    );
    expect(deg1.isDegenerateInput).toBe(true);
    expect(Number.isFinite(deg1.scale)).toBe(true);
    expect(deg1.scale).toBeGreaterThan(0);

    const deg2 = createUniformProjection(
      "front",
      { minU: Number.NaN, maxU: 200, minV: 0, maxV: Number.POSITIVE_INFINITY },
      { width: 80, height: 60, padding: 500 },
    );
    expect(deg2.isDegenerateInput).toBe(true);
    expect(Number.isFinite(deg2.scale)).toBe(true);
    expect(deg2.scale).toBeGreaterThan(0);
    expect(Number.isFinite(deg2.uPx(50))).toBe(true);
    expect(Number.isFinite(deg2.vPx(50))).toBe(true);
  });
});
