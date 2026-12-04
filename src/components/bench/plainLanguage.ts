import type { Category } from "@/core/generated/Category";
import type { RuleEvaluation } from "@/core/generated/RuleEvaluation";
import type { Verdict } from "@/core/generated/Verdict";
import { formatQuantity } from "@/lib/format";

/**
 * M4.4e — plain-language vocabulary.
 *
 * Beginners need the meaning of a result before its terminology. These strings
 * explain *concepts*; every number they carry comes from the engine's own
 * `RuleEvaluation.evidence`, never from a table here.
 */

export const COMPONENT_GLOSS: Record<Category, string> = {
  gpu: "The graphics card. It draws the screen and needs enough room inside the case.",
  psu: "The power supply. It turns wall power into what every other part uses.",
  cooler: "The CPU cooler. It keeps the processor from overheating.",
  case: "The case. It holds the parts and sets the space each one gets.",
  memory: "Memory (RAM). It holds what your programs are working on right now.",
  motherboard: "The motherboard. Every part connects through it.",
  cpu: "The processor. It does the actual computing.",
};

export const CLEARANCE_GLOSS =
  "Clearance is the physical space a part has inside the case.";

export const PCIE_GLOSS =
  "PCIe is the slot standard graphics cards use to connect to the motherboard.";

/**
 * Why a measurement matters, in one sentence, using the engine's own delta.
 * Only millimetre rules get a sentence: a watt rule is not a physical fit.
 */
const MM_ISSUE_SENTENCES: Record<string, (mm: string) => string> = {
  gpu_length: (mm) =>
    `The graphics card is ${mm} longer than the documented case limit. It may not physically fit in this case.`,
  gpu_height: (mm) =>
    `The graphics card is ${mm} taller than the documented limit. The side panel may not close.`,
  gpu_thickness: (mm) =>
    `The graphics card is ${mm} too thick for the documented clearance beside the motherboard tray.`,
  cooler_height: (mm) =>
    `The CPU cooler is ${mm} taller than the documented ceiling. The side panel may not close.`,
  psu_length: (mm) => `The power supply is ${mm} longer than the documented bay limit.`,
  ram_clearance: (mm) => `The cooler overhangs the memory modules by ${mm}.`,
};

export interface RuleExplanation {
  /** One sentence a beginner can act on. */
  plain: string;
  /** Vocabulary used by the sentence, when the rule has a component. */
  gloss: string | null;
  /** True when the sentence came from an explicit `delta`-driven template. */
  fromDelta: boolean;
}

export function explainRule(rule: RuleEvaluation | null, verdict: Verdict): RuleExplanation {
  if (!rule) {
    return {
      plain:
        verdict === "INCOMPATIBLE"
          ? "At least one constraint physically fails."
          : verdict === "INSUFFICIENT_DATA"
            ? "A constraint cannot be checked from published data, so RigFit will not call this fit."
            : verdict === "COMPATIBLE_WITH_DISCLAIMERS"
              ? "Nothing is violated, but part of this fit is a compromise worth knowing about."
              : "Every constraint RigFit checked passes on published data.",
      gloss: null,
      fromDelta: false,
    };
  }

  const evidence = rule.evidence;
  const template =
    evidence && evidence.unit === "mm" ? MM_ISSUE_SENTENCES[rule.rule_id] : undefined;

  if (template && evidence && evidence.delta > 0) {
    return {
      plain: template(formatQuantity("mm", Math.abs(evidence.delta))),
      gloss: COMPONENT_GLOSS[evidence.slot] ?? null,
      fromDelta: true,
    };
  }

  if (!evidence) {
    return {
      plain:
        rule.outcome === "INSUFFICIENT_DATA"
          ? "One figure this check needs is not published, so RigFit will not call it a pass."
          : (rule.findings[0]?.message ??
            "The engine recorded no measurement for this rule."),
      gloss: null,
      fromDelta: false,
    };
  }

  if (rule.outcome === "INCOMPATIBLE") {
    return {
      plain:
        rule.findings[0]?.message ??
        `${rule.rule_id.replace(/_/g, " ")} fails on the engine's measurement.`,
      gloss: COMPONENT_GLOSS[evidence.slot] ?? null,
      fromDelta: false,
    };
  }

  if (rule.outcome === "COMPATIBLE_WITH_DISCLAIMERS") {
    return {
      plain:
        rule.findings[0]?.message ??
        `This part fits, with ${formatQuantity(evidence.unit, Math.abs(evidence.delta))} left over.`,
      gloss: COMPONENT_GLOSS[evidence.slot] ?? null,
      fromDelta: false,
    };
  }

  if (rule.outcome === "INSUFFICIENT_DATA") {
    return {
      plain: "One figure this check needs is not published, so RigFit will not call it a pass.",
      gloss: COMPONENT_GLOSS[evidence.slot] ?? null,
      fromDelta: false,
    };
  }

  return {
    plain: `This check passes with ${formatQuantity(evidence.unit, Math.abs(evidence.delta))} to spare.`,
    gloss: COMPONENT_GLOSS[evidence.slot] ?? null,
    fromDelta: false,
  };
}
