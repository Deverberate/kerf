import { describe, expect, it } from "vitest";

import { loadEngine } from "@/core/engine";
import type { BuildState } from "@/core/generated/BuildState";
import type { Component } from "@/core/generated/Component";

import { AXIS_CONVENTIONS, buildPlacementModel } from "./placementModel";

function clonePartMap(parts: Component[]): Map<string, Component> {
  return new Map(parts.map((part) => [part.id, structuredClone(part)]));
}

const NR200P_BASE: BuildState = {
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

describe("M4.4a physical placement model (canonical BuildState + Rust WASM)", () => {
  it("preserves Rust coordinate axis conventions (X=thickness, Y=height, Z=length) without inventing origins", () => {
    expect(AXIS_CONVENTIONS.x.axis).toBe("x");
    expect(AXIS_CONVENTIONS.x.label).toContain("Width / Thickness");
    expect(AXIS_CONVENTIONS.y.axis).toBe("y");
    expect(AXIS_CONVENTIONS.y.label).toContain("Height");
    expect(AXIS_CONVENTIONS.z.axis).toBe("z");
    expect(AXIS_CONVENTIONS.z.label).toContain("Depth / Length");
  });

  it("models NR200P horizontal steel vs tempered glass and vertical GPU orientation accurately", async () => {
    const engine = await loadEngine();
    const partsById = clonePartMap(engine.parts());

    // 1. Horizontal steel + 4090 + NH-U12S (158 mm cooler vs 155 mm ceiling -> +3 mm exceeded;
    //    4090 length 336 vs 330 -> +6 mm exceeded; thickness 78 vs 60 -> +18 mm exceeded; height 142 vs 156 -> fits)
    const steelEval = engine.evaluate(NR200P_BASE);
    const steelModel = buildPlacementModel({
      build: NR200P_BASE,
      partsById,
      evaluation: steelEval,
    });

    expect(steelModel.topology).toBe("convertible_dual");
    expect(steelModel.bays.gpu_bay.installed.worstStatus).toBe("limit_exceeded_mm");
    expect(steelModel.bays.gpu_bay.illustrativeFraming.multiAxisClaimedAs3DCollision).toBe(false);
    expect(steelModel.bays.gpu_bay.illustrativeFraming.inventedCoordinates).toBe(false);

    const gpuLen = steelModel.bays.gpu_bay.installed.axes.find((a) => a.ruleId === "gpu_length")!;
    const gpuHeight = steelModel.bays.gpu_bay.installed.axes.find((a) => a.ruleId === "gpu_height")!;
    const gpuThick = steelModel.bays.gpu_bay.installed.axes.find(
      (a) => a.ruleId === "gpu_thickness",
    )!;
    expect(gpuLen).toMatchObject({
      axis: "z",
      status: "limit_exceeded_mm",
      isQuantitative: true,
      actualMm: 336,
      limitMm: 330,
      deltaMm: 6,
    });
    expect(gpuHeight).toMatchObject({
      axis: "y",
      status: "validated_mm",
      isQuantitative: true,
      actualMm: 142,
      limitMm: 156,
      deltaMm: -14,
    });
    expect(gpuThick).toMatchObject({
      axis: "x",
      status: "limit_exceeded_mm",
      isQuantitative: true,
      actualMm: 78,
      limitMm: 60,
      deltaMm: 18,
    });

    const coolerSteel = steelModel.bays.cooler_bay.installed.axes[0]!;
    expect(coolerSteel).toMatchObject({
      axis: "y",
      status: "limit_exceeded_mm",
      actualMm: 158,
      limitMm: 155,
      deltaMm: 3,
    });

    // Qualitative RAM clearance ("full") stays non-quantitative with null limitMm.
    expect(steelModel.bays.memory_bay.installed.worstStatus).toBe("qualitative_ok");
    expect(steelModel.bays.memory_bay.installed.axes).toHaveLength(0);
    expect(steelModel.bays.memory_bay.installed.qualitativeRules[0]).toMatchObject({
      ruleId: "ram_clearance",
      status: "qualitative_ok",
      isQuantitative: false,
      actualMm: 44,
      limitMm: null,
      deltaMm: null,
    });

    // 2. Tempered glass changes cooler ceiling to 153 mm (+5 mm excess for NH-U12S).
    const glassBuild: BuildState = { ...NR200P_BASE, panel_mode: "tempered_glass" };
    const glassModel = buildPlacementModel({
      build: glassBuild,
      partsById,
      evaluation: engine.evaluate(glassBuild),
    });
    expect(glassModel.bays.cooler_bay.installed.axes[0]).toMatchObject({
      status: "limit_exceeded_mm",
      limitMm: 153,
      actualMm: 158,
      deltaMm: 5,
    });

    // 3. Vertical GPU orientation lowers cooler ceiling to 76 mm and marks GPU H/W as not_modelled.
    const vertBuild: BuildState = {
      ...NR200P_BASE,
      cooler: "cooler-noctua-nh-l9x65",
      gpu: "gpu-msi-rtx-4070-ti-super-ventus-3x",
      gpu_orientation: "vertical",
      uses_riser: null,
    };
    const vertModel = buildPlacementModel({
      build: vertBuild,
      partsById,
      evaluation: engine.evaluate(vertBuild),
    });
    expect(vertModel.bays.cooler_bay.installed.axes[0]).toMatchObject({
      status: "validated_mm",
      actualMm: 65,
      limitMm: 76,
      deltaMm: -11,
    });
    expect(vertModel.bays.gpu_bay.installed.partiallyModelled).toBe(true);
    expect(vertModel.bays.gpu_bay.installed.unmodelledAxes).toEqual(["y", "x"]);
    expect(
      vertModel.bays.gpu_bay.installed.axes.find((a) => a.ruleId === "gpu_height"),
    ).toMatchObject({
      status: "not_modelled",
      limitMm: null,
      deltaMm: null,
      isQuantitative: false,
    });
    expect(
      vertModel.bays.gpu_bay.installed.qualitativeRules.find(
        (r) => r.ruleId === "riser_generation",
      )?.status,
    ).toBe("insufficient_data");
  });

  it("models Q58 tight cooler margin, A4-H2O unknown PSU ceiling, and O11 Vision configurations cleanly", async () => {
    const engine = await loadEngine();
    const partsById = clonePartMap(engine.parts());

    // Q58 sandwich tight fit: NH-L9x65 (65 mm) vs 67 mm limit -> tight_margin (-2 mm) + not_modelled GPU H/W
    const q58Build: BuildState = {
      ...NR200P_BASE,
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
    expect(q58Model.topology).toBe("sandwich_riser");
    expect(q58Model.bays.cooler_bay.installed.axes[0]).toMatchObject({
      status: "tight_margin",
      actualMm: 65,
      limitMm: 67,
      deltaMm: -2,
    });
    expect(q58Model.bays.psu_bay.installed.axes[0]).toMatchObject({
      status: "validated_mm",
      actualMm: 100,
      limitMm: 160,
      deltaMm: -60,
    });
    expect(q58Model.bays.gpu_bay.installed.unmodelledAxes).toEqual(["y", "x"]);

    // A4-H2O sandwich: psu_max_length_mm is null -> insufficient_data with null limit (never 0)
    const a4Build: BuildState = {
      ...q58Build,
      case: "case-lian-li-a4-h2o",
    };
    const a4Model = buildPlacementModel({
      build: a4Build,
      partsById,
      evaluation: engine.evaluate(a4Build),
    });
    expect(a4Model.topology).toBe("sandwich_riser");
    expect(a4Model.bays.cooler_bay.installed.axes[0]).toMatchObject({
      status: "limit_exceeded_mm",
      actualMm: 65,
      limitMm: 55,
      deltaMm: 10,
    });
    expect(a4Model.bays.psu_bay.installed.axes[0]).toMatchObject({
      ruleId: "psu_length",
      status: "insufficient_data",
      actualMm: 100,
      limitMm: null,
      deltaMm: null,
      isQuantitative: false,
    });

    // O11 Vision direct horizontal ATX vs optional vertical mount
    const o11Direct: BuildState = {
      ...NR200P_BASE,
      case: "case-lian-li-o11-vision",
      motherboard: "mb-msi-mag-b650-tomahawk",
      psu: "psu-corsair-rm1000x",
    };
    const o11Model = buildPlacementModel({
      build: o11Direct,
      partsById,
      evaluation: engine.evaluate(o11Direct),
    });
    expect(o11Model.topology).toBe("convertible_dual");
    expect(o11Model.bays.gpu_bay.installed.axes[0]).toMatchObject({
      status: "validated_mm",
      actualMm: 336,
      limitMm: 430,
      deltaMm: -94,
    });
    expect(o11Model.bays.gpu_bay.installed.unmodelledAxes).toEqual(["y", "x"]);
    expect(o11Model.bays.psu_bay.installed.axes[0]).toMatchObject({
      status: "validated_mm",
      actualMm: 160,
      limitMm: 232,
      deltaMm: -72,
    });

    const o11Vertical: BuildState = { ...o11Direct, gpu_orientation: "vertical", uses_riser: null };
    const o11VertModel = buildPlacementModel({
      build: o11Vertical,
      partsById,
      evaluation: engine.evaluate(o11Vertical),
    });
    expect(o11VertModel.bays.gpu_bay.topologyLabel).toBe("Vertical GPU Riser Bay");
    expect(
      o11VertModel.bays.gpu_bay.installed.qualitativeRules.find(
        (r) => r.ruleId === "riser_generation",
      )?.status,
    ).toBe("insufficient_data");
  });

  it("handles empty slots, isolated previews, and missing specifications without coercing nulls to zero", async () => {
    const engine = await loadEngine();
    const partsById = clonePartMap(engine.parts());

    // 1. Empty GPU + Empty Cooler + Empty Memory
    const emptyBuild: BuildState = {
      ...NR200P_BASE,
      gpu: null,
      cooler: null,
      psu: null,
    };
    const emptyModel = buildPlacementModel({
      build: emptyBuild,
      partsById,
      evaluation: engine.evaluate(emptyBuild),
    });
    expect(emptyModel.bays.gpu_bay.installed.isEmpty).toBe(true);
    expect(emptyModel.bays.gpu_bay.installed.worstStatus).toBe("empty");
    expect(emptyModel.bays.gpu_bay.installed.axes[0]?.actualMm).toBeNull();
    expect(emptyModel.bays.gpu_bay.installed.axes[0]?.limitMm).toBe(330);
    expect(emptyModel.bays.gpu_bay.installed.axes[0]?.isQuantitative).toBe(false);
    // Memory has no cooler -> qualitative rule reports insufficient_data rather than pretending fit.
    expect(emptyModel.bays.memory_bay.installed.worstStatus).toBe("insufficient_data");

    // 2. Preview vs Installed isolation: installed stays RTX 4090 (limit_exceeded_mm), preview shows 4070 Ti SUPER (validated_mm)
    const previewCandidate = partsById.get("gpu-msi-rtx-4070-ti-super-ventus-3x")!;
    const previewBuild: BuildState = { ...NR200P_BASE, gpu: previewCandidate.id };
    const snapBefore = structuredClone(NR200P_BASE);

    const modelWithPreview = buildPlacementModel({
      build: NR200P_BASE,
      partsById,
      evaluation: engine.evaluate(NR200P_BASE),
      previewSlot: "gpu",
      previewPart: previewCandidate,
      previewEvaluation: engine.evaluate(previewBuild),
    });

    expect(NR200P_BASE).toEqual(snapBefore);
    expect(modelWithPreview.hasActivePreview).toBe(true);
    expect(modelWithPreview.bays.gpu_bay.installed.worstStatus).toBe("limit_exceeded_mm");
    expect(modelWithPreview.bays.gpu_bay.installed.component?.id).toBe("gpu-msi-rtx-4090-suprim-x");
    expect(modelWithPreview.bays.gpu_bay.preview?.component?.id).toBe(
      "gpu-msi-rtx-4070-ti-super-ventus-3x",
    );
    expect(modelWithPreview.bays.gpu_bay.preview?.worstStatus).toBe("validated_mm");
    expect(modelWithPreview.bays.gpu_bay.preview?.axes[0]).toMatchObject({
      actualMm: 308,
      limitMm: 330,
      deltaMm: -22,
    });
    // Non-previewed cooler bay remains preview: null
    expect(modelWithPreview.bays.cooler_bay.preview).toBeNull();

    // 3. Synthetic catalog entry missing gpu length_mm (null): never defaults to 0 or passing!
    const mutatedMap = clonePartMap(engine.parts());
    const mysteryGpu = structuredClone(partsById.get("gpu-msi-rtx-4070-ti-super-ventus-3x")!);
    mysteryGpu.specs.length_mm = [
      {
        value: null,
        unit: "mm",
        provenance: {
          source_kind: "manufacturer_page",
          source_url: null,
          confidence: "unknown",
          verification: "unverified",
          last_checked: "2026-12-03",
          note: "Unpublished test fixture",
        },
      },
    ];
    mutatedMap.set(mysteryGpu.id, mysteryGpu);

    // Feed null-length GPU alongside baseline NR200P evaluation missing evidence for gpu_length
    const insufficientEval = structuredClone(engine.evaluate(NR200P_BASE));
    const lenRule = insufficientEval.rules.find((r) => r.rule_id === "gpu_length")!;
    lenRule.outcome = "INSUFFICIENT_DATA";
    lenRule.evidence = null;
    lenRule.demonstration = null;

    const missingDimModel = buildPlacementModel({
      build: { ...NR200P_BASE, gpu: mysteryGpu.id },
      partsById: mutatedMap,
      evaluation: insufficientEval,
    });
    const missingLenAxis = missingDimModel.bays.gpu_bay.installed.axes.find(
      (a) => a.ruleId === "gpu_length",
    )!;
    expect(missingLenAxis.status).toBe("insufficient_data");
    expect(missingLenAxis.actualMm).toBeNull();
    expect(missingLenAxis.deltaMm).toBeNull();
    expect(missingLenAxis.isQuantitative).toBe(false);
  });
});
