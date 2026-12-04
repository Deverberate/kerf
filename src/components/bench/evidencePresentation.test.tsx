import { render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it } from "vitest";

import { loadEngine, type RigFitEngine } from "@/core/engine";
import { createInitialWorkshopBuildState } from "@/core/useWorkshopBuilder";
import type { BuildEvaluation } from "@/core/generated/BuildEvaluation";
import type { Finding } from "@/core/generated/Finding";
import type { RuleEvaluation } from "@/core/generated/RuleEvaluation";
import type { Unit } from "@/core/generated/Unit";
import type { Verdict } from "@/core/generated/Verdict";
import { WhyReceipt } from "@/components/WhyReceipt";

import { RuleReceiptCard } from "./WhyEvidenceDrawer";

/**
 * M4.4d evidence presentation.
 *
 * The engine's `evidence.delta` is always `actual - limit`, so its sign alone can
 * never imply failure: +50 W on the manufacturer PSU requirement is headroom over
 * a 700 W recommendation, while +6 mm on GPU length is 6 mm over the case limit.
 * Status must come from the engine's `outcome`.
 */

function rule(
  ruleId: string,
  outcome: Verdict,
  unit: Unit,
  actual: number,
  limit: number,
  findings: Finding[] = [],
): RuleEvaluation {
  return {
    rule_id: ruleId,
    outcome,
    reason_code: `${ruleId}_${outcome.toLowerCase()}`,
    evidence: {
      actual,
      limit,
      delta: actual - limit,
      unit,
      part_id: "part-fixture",
      slot: "gpu",
      disputed: false,
    },
    findings,
    demonstration: null,
  };
}

const PSU_MEETS_REQUIREMENT = rule("mfg_psu_requirement", "COMPATIBLE", "watt", 750, 700, [
  {
    severity: "info",
    message: "Corsair SF750 (750 W) meets the recommended 700 W PSU requirement.",
  },
]);

const PSU_BELOW_REQUIREMENT = rule("mfg_psu_requirement", "INCOMPATIBLE", "watt", 750, 850, [
  {
    severity: "blocker",
    message: "Corsair SF750 (750 W) is below the 850 W minimum PSU requirement.",
  },
]);

const GPU_LENGTH_OVER = rule("gpu_length", "INCOMPATIBLE", "mm", 336, 330, [
  { severity: "blocker", message: "336 mm against a 330 mm limit (6 mm over)." },
]);

const GPU_THICKNESS_OVER = rule("gpu_thickness", "INCOMPATIBLE", "mm", 78, 60, [
  { severity: "blocker", message: "78 mm against a 60 mm limit (18 mm over)." },
]);

const TIGHT_MARGIN = rule("gpu_height", "COMPATIBLE_WITH_DISCLAIMERS", "mm", 154, 156, [
  { severity: "warning", message: "154 mm against a 156 mm limit: 2 mm to spare." },
]);

function deltaSpan(container: HTMLElement, text: string): HTMLElement {
  const match = [...container.querySelectorAll("span")].find(
    (el) => el.textContent?.trim() === text && el.children.length === 0,
  );
  if (!match) throw new Error(`no span rendered the delta "${text}"`);
  return match;
}

describe("M4.4d WHY receipt card delta colouring", () => {
  it("shows a positive PSU margin as compatible, not as a failure", () => {
    const { container } = render(<RuleReceiptCard rule={PSU_MEETS_REQUIREMENT} />);

    const delta = deltaSpan(container, "(+50 W)");
    expect(delta.className).not.toMatch(/text-fail/);
    expect(delta.className).toMatch(/text-ink/);
    // The engine's outcome is still what the card leads with.
    expect(screen.getByText(/COMPATIBLE/i)).toBeTruthy();
  });

  it("keeps a genuine GPU length violation visibly a failure", () => {
    const { container } = render(<RuleReceiptCard rule={GPU_LENGTH_OVER} />);

    expect(deltaSpan(container, "(+6.0 mm)").className).toMatch(/text-fail/);
    expect(screen.getByText(/INCOMPATIBLE/i)).toBeTruthy();
  });

  it("keeps a genuine GPU thickness violation visibly a failure", () => {
    const { container } = render(<RuleReceiptCard rule={GPU_THICKNESS_OVER} />);

    expect(deltaSpan(container, "(+18.0 mm)").className).toMatch(/text-fail/);
  });

  it("still marks a real PSU shortfall as a failure", () => {
    const { container } = render(<RuleReceiptCard rule={PSU_BELOW_REQUIREMENT} />);

    expect(deltaSpan(container, "(−100 W)").className).toMatch(/text-fail/);
  });

  it("uses the warning tone for a disclaimer outcome", () => {
    const { container } = render(<RuleReceiptCard rule={TIGHT_MARGIN} />);

    expect(deltaSpan(container, "(−2.0 mm)").className).toMatch(/text-warn/);
  });
});

describe("verified-builds Why receipt delta colouring", () => {
  it("does not paint a compatible positive margin as a failure", () => {
    const evaluation = {
      verdict: "INCOMPATIBLE",
      primary_rule_id: "gpu_length",
      rules: [PSU_MEETS_REQUIREMENT, GPU_LENGTH_OVER, GPU_THICKNESS_OVER],
    } as unknown as BuildEvaluation;

    const { container } = render(<WhyReceipt evaluation={evaluation} />);

    const texts = [...container.querySelectorAll("span")].filter(
      (el) => el.children.length === 0,
    );
    const psuDelta = texts.find((el) => el.textContent?.trim() === "+50 W");
    const lengthDelta = texts.find((el) => el.textContent?.trim() === "+6.0 mm");
    const thicknessDelta = texts.find((el) => el.textContent?.trim() === "+18.0 mm");

    expect(psuDelta).toBeTruthy();
    expect(psuDelta?.className).not.toMatch(/text-fail/);
    expect(lengthDelta?.className).toMatch(/text-fail/);
    expect(thicknessDelta?.className).toMatch(/text-fail/);

    // The aggregate verdict is INCOMPATIBLE and the PSU row still states COMPATIBLE:
    // each rule is coloured from its own engine outcome, never from the build's.
    const psuRow = [...container.querySelectorAll("li")].find((li) =>
      /Manufacturer PSU requirement/.test(li.textContent || ""),
    );
    expect(psuRow?.textContent).toMatch(/COMPATIBLE/);
  });
});

/**
 * The integration question this file exists to answer: on a build the engine
 * rejects, does a *compatible* rule's positive delta stay neutral?
 *
 * Here the rules come from the real Rust/WASM evaluation of the real initial
 * build (DOES NOT FIT, GPU length 336 mm against 330 mm), with only the PSU
 * requirement replaced by a compatible +50 W margin.
 */
describe("per-rule outcome integration on a real engine evaluation", () => {
  let baseEvaluation: BuildEvaluation;

  beforeAll(async () => {
    const engine: RigFitEngine = await loadEngine();
    baseEvaluation = engine.evaluate({
      ...createInitialWorkshopBuildState(),
      gpu: "gpu-msi-rtx-4090-suprim-x",
    });
  });

  function withCompatiblePsuHeadroom(evaluation: BuildEvaluation): BuildEvaluation {
    return {
      ...evaluation,
      rules: evaluation.rules.map((existing) =>
        existing.rule_id === "mfg_psu_requirement" ? PSU_MEETS_REQUIREMENT : existing,
      ),
    };
  }

  it("keeps the real GPU length exceedance red", () => {
    const gpuLength = baseEvaluation.rules.find((entry) => entry.rule_id === "gpu_length");
    expect(gpuLength?.outcome).toBe("INCOMPATIBLE");
    expect(gpuLength?.evidence?.delta).toBeGreaterThan(0);

    const { container } = render(<RuleReceiptCard rule={gpuLength!} />);
    expect(deltaSpan(container, "(+6.0 mm)").className).toMatch(/text-fail/);
  });

  it("leaves a compatible +50 W margin neutral inside a DOES NOT FIT build", () => {
    const evaluation = withCompatiblePsuHeadroom(baseEvaluation);
    expect(evaluation.verdict).toBe("INCOMPATIBLE");

    const { container } = render(<WhyReceipt evaluation={evaluation} />);
    const spans = [...container.querySelectorAll("span")].filter((el) => el.children.length === 0);
    const gpuDelta = spans.find((el) => el.textContent?.trim() === "+6.0 mm");
    const psuDelta = spans.find((el) => el.textContent?.trim() === "+50 W");

    expect(gpuDelta?.className).toMatch(/text-fail/);
    expect(psuDelta).toBeTruthy();
    expect(psuDelta?.className).not.toMatch(/text-fail/);

    const psuRow = [...container.querySelectorAll("li")].find((li) =>
      /Manufacturer PSU requirement/.test(li.textContent || ""),
    );
    expect(psuRow?.textContent).toMatch(/COMPATIBLE/);
    expect(psuRow?.textContent).toContain("+50 W");
  });

  it("still marks the real PSU requirement red when the installed build falls short", () => {
    const psuRequirement = baseEvaluation.rules.find(
      (entry) => entry.rule_id === "mfg_psu_requirement",
    );
    expect(psuRequirement?.outcome).toBe("INCOMPATIBLE");

    const { container } = render(<RuleReceiptCard rule={psuRequirement!} />);
    expect(deltaSpan(container, "(−100 W)").className).toMatch(/text-fail/);
  });
});
