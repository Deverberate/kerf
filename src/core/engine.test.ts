import { describe, expect, it } from "vitest";

import { EXPECTED_SCHEMA_VERSION, loadEngine } from "@/core/engine";
import { SCENARIOS, scenarioById } from "@/core/scenarios";

/**
 * Façade tests.
 *
 * These cover the two things the interface depends on but never computes: the
 * schema the wasm bundle must report, and the fix recommendations the engine
 * already produces (documented in `docs/FIXES.md`, rendered in a later
 * milestone).
 */

describe("engine façade", () => {
  it("loads a bundle built for the schema this interface expects", async () => {
    const engine = await loadEngine();
    expect(engine.schemaVersion).toBe(EXPECTED_SCHEMA_VERSION);
    expect(engine.parts().length).toBeGreaterThan(0);
    expect(engine.dataIssues).toEqual([]);
  });

  it("evaluates every scenario without falling back to a default verdict", async () => {
    const engine = await loadEngine();
    const verdicts = SCENARIOS.map((s) => engine.evaluate(s.build).verdict);

    expect(verdicts).toEqual([
      "COMPATIBLE",
      "COMPATIBLE_WITH_DISCLAIMERS",
      "INCOMPATIBLE",
      "INSUFFICIENT_DATA",
    ]);
  });

  it("names the rule the receipt should lead with", async () => {
    const engine = await loadEngine();
    const rejected = engine.evaluate(scenarioById("q58-4090").build);

    expect(rejected.primary_rule_id).toBe("gpu_length");
    const primary = rejected.rules.find((r) => r.rule_id === rejected.primary_rule_id);
    expect(primary?.evidence).toMatchObject({ actual: 336, limit: 320, delta: 16, unit: "mm" });
  });

  it("hands the fix recommendations to the interface", async () => {
    const engine = await loadEngine();
    const evaluation = engine.evaluate(scenarioById("q58-4090").build);

    expect(evaluation.fixes.length).toBeGreaterThan(0);

    for (const fix of evaluation.fixes) {
      expect(typeof fix.rule_id).toBe("string");
      expect(typeof fix.slot).toBe("string");
      expect(typeof fix.from_part_id).toBe("string");
      expect(typeof fix.to_part_id).toBe("string");
      expect(typeof fix.to_model).toBe("string");
      expect(typeof fix.message).toBe("string");
      expect(fix.price_delta_inr === null || Number.isFinite(fix.price_delta_inr)).toBe(true);

      // A recommendation is a re-evaluation, not a guess: it must be a real
      // catalog part and it must not leave the build worse than it found it.
      expect(engine.parts().some((part) => part.id === fix.to_part_id)).toBe(true);
      expect(fix.to_part_id).not.toBe(fix.from_part_id);
    }

    const shortest = evaluation.fixes[0]!;
    expect(["COMPATIBLE", "COMPATIBLE_WITH_DISCLAIMERS"]).toContain(shortest.resulting_verdict);
    expect(evaluation.fixes.some((fix) => fix.slot === "gpu")).toBe(true);
  });
});
