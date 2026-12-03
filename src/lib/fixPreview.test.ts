import { describe, expect, it } from "vitest";

import type { BuildEvaluation } from "@/core/generated/BuildEvaluation";
import type { RuleEvaluation } from "@/core/generated/RuleEvaluation";
import { diffRuleOutcomes } from "@/lib/fixPreview";

function rule(
  ruleId: string,
  outcome: RuleEvaluation["outcome"],
  evidence: RuleEvaluation["evidence"] = null,
): RuleEvaluation {
  return {
    rule_id: ruleId,
    outcome,
    findings: [],
    evidence,
    not_modelled: [],
  } as unknown as RuleEvaluation;
}

function evaluation(rules: RuleEvaluation[]): BuildEvaluation {
  return { rules } as unknown as BuildEvaluation;
}

const mm = (actual: number, limit: number) =>
  ({
    unit: "mm",
    actual,
    limit,
    delta: actual - limit,
  }) as unknown as RuleEvaluation["evidence"];

describe("fix preview rule diff (presentation only)", () => {
  it("reports outcome changes with direction taken from the engine's own outcomes", () => {
    const base = evaluation([rule("gpu_length", "INCOMPATIBLE", mm(336, 330))]);
    const proposed = evaluation([rule("gpu_length", "COMPATIBLE", mm(322, 330))]);

    const diff = diffRuleOutcomes(base, proposed);

    expect(diff.changed).toHaveLength(1);
    expect(diff.changed[0]).toMatchObject({ ruleId: "gpu_length", improved: true });
    expect(diff.changed[0]?.base.outcome).toBe("INCOMPATIBLE");
    expect(diff.changed[0]?.proposed.outcome).toBe("COMPATIBLE");
    expect(diff.marginsChanged).toHaveLength(0);
  });

  it("keeps measurement-only movement separate from verdict changes", () => {
    const base = evaluation([rule("cooler_height", "COMPATIBLE", mm(37, 155))]);
    const proposed = evaluation([rule("cooler_height", "COMPATIBLE", mm(45, 155))]);

    const diff = diffRuleOutcomes(base, proposed);

    expect(diff.changed).toHaveLength(0);
    expect(diff.marginsChanged).toHaveLength(1);
    expect(diff.marginsChanged[0]?.proposed.evidence?.actual).toBe(45);
  });

  it("does not treat INSUFFICIENT_DATA as compatible and keeps added rules visible", () => {
    const base = evaluation([rule("gpu_length", "COMPATIBLE", mm(300, 330))]);
    const proposed = evaluation([
      rule("gpu_length", "COMPATIBLE", mm(300, 330)),
      rule("riser_generation", "INSUFFICIENT_DATA"),
    ]);

    const diff = diffRuleOutcomes(base, proposed);

    expect(diff.changed).toHaveLength(0);
    expect(diff.introduced.map((r) => r.rule_id)).toEqual(["riser_generation"]);
    expect(diff.cleared).toHaveLength(0);
  });
});
