import { describe, expect, it } from "vitest";

import {
  assertProtocolHandshake,
  EngineFailure,
  EXPECTED_CATALOG_SCHEMA_VERSION,
  EXPECTED_ENGINE_PROTOCOL_VERSION,
  loadEngine,
} from "@/core/engine";
import type { BuildState } from "@/core/generated/BuildState";
import { SCENARIOS, scenarioById } from "@/core/scenarios";
import {
  catalog_schema_version,
  engine_protocol_version,
  evaluate as evaluateWasmRaw,
  evaluate_candidates as evaluateCandidatesWasmRaw,
} from "@/core/wasm/rigfit_wasm";

/**
 * M4.1d WASM + TypeScript integration & parity test suite.
 */

describe("M4.1d WASM & TypeScript integration", () => {
  it("1. enforces protocol v4 handshake and independent catalog schema v2", async () => {
    const engine = await loadEngine();
    expect(EXPECTED_ENGINE_PROTOCOL_VERSION).toBe(4);
    expect(EXPECTED_CATALOG_SCHEMA_VERSION).toBe(2);
    expect(engine.engineProtocolVersion).toBe(4);
    expect(engine.schemaVersion).toBe(4);
    expect(engine.catalogSchemaVersion).toBe(2);
    expect(engine_protocol_version()).toBe(4);
    expect(catalog_schema_version()).toBe(2);

    expect(engine.parts().length).toBeGreaterThan(0);
    expect(engine.dataIssues).toEqual([]);

    // Catalog JSON carries typed BoolFacts across every case and motherboard.
    const nr200p = engine.parts().find((p) => p.id === "case-cm-nr200p");
    expect(nr200p?.facts.riser_included?.value).toBe(true);
    expect(nr200p?.facts.standard_mount_requires_riser?.value).toBe(false);
    expect(nr200p?.facts.vertical_mount_requires_riser?.value).toBe(true);
    expect(nr200p?.facts.gpu_horiz_height_mm_modelled?.provenance.confidence).toBe("derived");

    const b650ei = engine.parts().find((p) => p.id === "mb-asus-rog-strix-b650e-i");
    expect(b650ei?.facts.supports_pcie_link_downgrade?.value).toBeNull();
    expect(b650ei?.facts.supports_pcie_link_downgrade?.provenance.verification).toBe("unverified");

    // Version mismatch raises explicit schema EngineFailure.
    expect(() => assertProtocolHandshake(3, 2)).toThrowError(EngineFailure);
    expect(() => assertProtocolHandshake(4, 1)).toThrowError(/catalog reports schema v1/i);
  });

  it("2. validates catalog schema v2 independently and rejects unsupported future versions", async () => {
    const engine = await loadEngine();

    const validEnvelope = JSON.stringify({
      catalog_schema_version: 2,
      components: engine.parts(),
    });
    expect(engine.validateCatalog(validEnvelope)).toEqual([]);

    // Future unsupported catalog schema v99 fails cleanly.
    const unsupportedEnvelope = JSON.stringify({
      catalog_schema_version: 99,
      components: [],
    });
    expect(() => engine.validateCatalog(unsupportedEnvelope)).toThrowError(
      /Catalog validation rejected/i,
    );

    // Malformed catalog JSON fails cleanly.
    expect(() => engine.validateCatalog("{bad json")).toThrowError(EngineFailure);
  });

  it("3. evaluates M1/M2 scenarios honestly with M4.1c rule IDs, PSU checks & NOT_MODELLED boundaries", async () => {
    const engine = await loadEngine();

    const results = SCENARIOS.map((s) => engine.evaluate(s.build));
    const verdicts = results.map((r) => r.verdict);
    expect(verdicts).toEqual([
      "COMPATIBLE",
      "INSUFFICIENT_DATA",
      "INCOMPATIBLE",
      "INSUFFICIENT_DATA",
    ]);

    // Legacy psu_headroom is retired; new M4.1c rules are emitted cleanly.
    const mid = results[0]!;
    expect(mid.schema_version).toBe(4);
    expect(mid.rules.some((r) => r.rule_id === "psu_headroom")).toBe(false);
    expect(mid.rules.find((r) => r.rule_id === "psu_load_estimate")?.outcome).toBe("COMPATIBLE");
    expect(mid.rules.find((r) => r.rule_id === "mfg_psu_requirement")?.outcome).toBe("COMPATIBLE");
    expect(mid.not_modelled.map((n) => n.scope)).toEqual(["gpu_height", "gpu_thickness"]);

    // Q58 tight still reports 2 mm cooler clearance tight-fit + 700 W PSU recommendation pass.
    const q58Tight = results[1]!;
    expect(q58Tight.primary_rule_id).toBe("riser_generation");
    expect(q58Tight.rules.find((r) => r.rule_id === "cooler_height")?.outcome).toBe(
      "COMPATIBLE_WITH_DISCLAIMERS",
    );
    expect(q58Tight.rules.find((r) => r.rule_id === "mfg_psu_requirement")?.outcome).toBe(
      "COMPATIBLE",
    );

    // Q58 + 4090 leads with gpu_length (+16 mm) and also catches 850 W OEM PSU minimum failure on SF750.
    const rejected = results[2]!;
    expect(rejected.primary_rule_id).toBe("gpu_length");
    expect(
      rejected.rules.find((r) => r.rule_id === "gpu_length")?.evidence,
    ).toMatchObject({ actual: 336, limit: 320, delta: 16, unit: "mm" });
    expect(rejected.rules.find((r) => r.rule_id === "mfg_psu_requirement")?.outcome).toBe(
      "INCOMPATIBLE",
    );
    expect(rejected.rules.find((r) => r.rule_id === "psu_load_estimate")?.outcome).toBe(
      "COMPATIBLE",
    );
  });

  it("4. evaluates riser topology, optional vertical mounts, PCIe downgrade cases & optional BuildState configs", async () => {
    const engine = await loadEngine();

    // Direct NR200P horizontal: no riser rule runs, mm gpu_height + gpu_thickness pass -> Seat demos, empty not_modelled array.
    const nr200pDirect: BuildState = {
      case: "case-cm-nr200p",
      motherboard: "mb-asus-rog-strix-b650e-i",
      cpu: "cpu-amd-ryzen-5-7600",
      cooler: "cooler-noctua-nh-l9x65",
      memory: "mem-gskill-trident-z5-32gb",
      gpu: "gpu-msi-rtx-4070-ti-super-ventus-3x",
      psu: "psu-corsair-sf750",
    };
    const directEval = engine.evaluate(nr200pDirect);
    expect(directEval.verdict).toBe("COMPATIBLE");
    expect(directEval.not_modelled).toEqual([]);
    expect(directEval.rules.some((r) => r.rule_id === "riser_generation")).toBe(false);
    expect(directEval.rules.find((r) => r.rule_id === "gpu_length")?.demonstration).toMatchObject({
      kind: "seat",
      overshoot_mm: 0,
      travel_mm: 308,
    });
    expect(directEval.rules.find((r) => r.rule_id === "cooler_height")?.demonstration).toMatchObject(
      { kind: "seat", overshoot_mm: 0, travel_mm: 65 },
    );

    // NR200P Vertical with Gen3 BIOS on unverified catalog MB -> INSUFFICIENT_DATA, vertical not_modelled disclosed.
    const nr200pVert = engine.evaluate({
      ...nr200pDirect,
      gpu_orientation: "vertical",
      panel_mode: "tempered_glass",
      uses_riser: true,
      bios_pcie_link_speed: "gen3",
    });
    expect(nr200pVert.verdict).toBe("INSUFFICIENT_DATA");
    expect(nr200pVert.rules.find((r) => r.rule_id === "riser_generation")?.outcome).toBe(
      "INSUFFICIENT_DATA",
    );
    expect(nr200pVert.not_modelled.map((n) => n.scope)).toEqual(["gpu_height", "gpu_thickness"]);

    // Missing/unknown uses_riser (null) on riser topology -> INSUFFICIENT_DATA; explicit false -> INCOMPATIBLE.
    const nr200pVertUnknownRiser = engine.evaluate({
      ...nr200pDirect,
      gpu_orientation: "vertical",
      uses_riser: null,
    });
    expect(nr200pVertUnknownRiser.rules.find((r) => r.rule_id === "riser_generation")?.outcome).toBe(
      "INSUFFICIENT_DATA",
    );

    const nr200pVertNoRiser = engine.evaluate({
      ...nr200pDirect,
      gpu_orientation: "vertical",
      uses_riser: false,
    });
    expect(nr200pVertNoRiser.rules.find((r) => r.rule_id === "riser_generation")?.outcome).toBe(
      "INCOMPATIBLE",
    );
  });

  it("5. serializes Tight & Reject demo geometry faithfully and preserves fix re-evaluations", async () => {
    const engine = await loadEngine();
    const q58Tight = engine.evaluate(scenarioById("q58-tight").build);
    expect(q58Tight.rules.find((r) => r.rule_id === "cooler_height")?.demonstration).toMatchObject({
      kind: "tight",
      travel_mm: 65,
      overshoot_mm: 0,
      gap_mm: 2,
    });

    const rejected = engine.evaluate(scenarioById("q58-4090").build);
    expect(rejected.rules.find((r) => r.rule_id === "gpu_length")?.demonstration).toMatchObject({
      kind: "reject",
      travel_mm: 320,
      overshoot_mm: 16,
      gap_mm: -16,
    });

    expect(rejected.fixes.length).toBeGreaterThan(0);
    for (const fix of rejected.fixes) {
      expect(engine.parts().some((part) => part.id === fix.to_part_id)).toBe(true);
      expect(fix.to_part_id).not.toBe(fix.from_part_id);
      expect(fix.resulting_verdict).not.toBe("INCOMPATIBLE");
    }
    expect(
      rejected.fixes.some(
        (f) => f.slot === "gpu" && f.to_part_id === "gpu-msi-rtx-4070-ti-super-ventus-3x",
      ),
    ).toBe(true);
  });

  it("6. runs batch candidate evaluation in Rust without mutating build and matches direct evaluate()", async () => {
    const engine = await loadEngine();
    const build: BuildState = { ...scenarioById("q58-4090").build };
    const snapshot = structuredClone(build);

    const batch = engine.evaluateCandidates(build, "gpu");
    expect(build).toEqual(snapshot);
    expect(batch.schema_version).toBe(4);
    expect(batch.slot).toBe("gpu");
    expect(batch.current_part_id).toBe("gpu-msi-rtx-4090-suprim-x");

    const gpuParts = engine.parts().filter((p) => p.category === "gpu");
    expect(batch.candidates).toHaveLength(gpuParts.length);

    for (const candidate of batch.candidates) {
      const direct = engine.evaluate({ ...build, gpu: candidate.part_id });
      expect(candidate.verdict).toBe(direct.verdict);
      expect(candidate.primary_rule_id).toBe(direct.primary_rule_id);
      expect(candidate.not_modelled_count).toBe(direct.not_modelled.length);
      expect(candidate.selected).toBe(candidate.part_id === "gpu-msi-rtx-4090-suprim-x");
    }
  });

  it("7. matches Rust/WASM parity and rejects malformed JSON or invalid build configurations", async () => {
    const engine = await loadEngine();
    const build = scenarioById("mid-tower").build;
    const viaAdapter = engine.evaluate(build);
    const viaRawWasm = JSON.parse(evaluateWasmRaw(JSON.stringify(build))) as typeof viaAdapter;
    expect(viaAdapter).toEqual(viaRawWasm);

    // Invalid component ID, wrong-slot component ID, invalid enum, malformed JSON.
    expect(() => engine.evaluate({ case: "case-does-not-exist" })).toThrowError(
      /The engine rejected this build/i,
    );
    expect(() => engine.evaluate({ case: "gpu-msi-rtx-4090-suprim-x" })).toThrowError(
      /The engine rejected this build/i,
    );
    expect(() => engine.evaluateCandidates({ case: "case-does-not-exist" }, "gpu")).toThrowError(
      /rejected the candidate evaluation request/i,
    );
    expect(() => evaluateWasmRaw("{bad json")).toThrowError(/invalid build payload/i);
    expect(() => evaluateWasmRaw(JSON.stringify({ gpu_orientation: "diagonal" }))).toThrowError(
      /invalid build payload/i,
    );
    expect(() =>
      evaluateCandidatesWasmRaw(JSON.stringify({ build: {}, slot: "nonexistent_slot" })),
    ).toThrowError(/invalid candidate request/i);
  });
});
