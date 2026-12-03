import type { BuildEvaluation } from "@/core/generated/BuildEvaluation";
import type { RuleEvaluation } from "@/core/generated/RuleEvaluation";
import type { Verdict } from "@/core/generated/Verdict";

/**
 * Presentation-only comparison of two Rust evaluations.
 *
 * Nothing here decides compatibility: every outcome, measurement and disclosure
 * already comes from `rigfit-core`. This module only reports what changed between
 * the installed build's evaluation and the evaluation of a proposed fix so the
 * interface can describe the consequence of a change without inventing one.
 */

const VERDICT_RANK: Record<Verdict, number> = {
  INCOMPATIBLE: 0,
  INSUFFICIENT_DATA: 1,
  COMPATIBLE_WITH_DISCLAIMERS: 2,
  COMPATIBLE: 3,
};

export interface RuleOutcomeChange {
  ruleId: string;
  base: RuleEvaluation;
  proposed: RuleEvaluation;
  /** True when the engine's outcome moved toward compatible. */
  improved: boolean;
}

export interface RuleMarginChange {
  ruleId: string;
  base: RuleEvaluation;
  proposed: RuleEvaluation;
}

export interface FixRuleDiff {
  /** Rules the engine reports with a different outcome for the proposed build. */
  changed: RuleOutcomeChange[];
  /** Rules that appear only in the proposed evaluation. */
  introduced: RuleEvaluation[];
  /** Rules that appear only in the installed evaluation. */
  cleared: RuleEvaluation[];
  /** Same outcome, different measured margin — the numbers moved, the verdict did not. */
  marginsChanged: RuleMarginChange[];
}

function sameEvidence(a: RuleEvaluation, b: RuleEvaluation): boolean {
  if (a.evidence == null && b.evidence == null) return true;
  if (a.evidence == null || b.evidence == null) return false;
  return (
    a.evidence.actual === b.evidence.actual &&
    a.evidence.limit === b.evidence.limit &&
    a.evidence.delta === b.evidence.delta
  );
}

export function diffRuleOutcomes(
  base: BuildEvaluation,
  proposed: BuildEvaluation,
): FixRuleDiff {
  const baseById = new Map(base.rules.map((rule) => [rule.rule_id, rule]));
  const proposedById = new Map(proposed.rules.map((rule) => [rule.rule_id, rule]));

  const changed: RuleOutcomeChange[] = [];
  const marginsChanged: RuleMarginChange[] = [];
  const introduced: RuleEvaluation[] = [];

  for (const rule of proposed.rules) {
    const before = baseById.get(rule.rule_id);
    if (!before) {
      introduced.push(rule);
      continue;
    }
    if (before.outcome !== rule.outcome) {
      changed.push({
        ruleId: rule.rule_id,
        base: before,
        proposed: rule,
        improved: VERDICT_RANK[rule.outcome] > VERDICT_RANK[before.outcome],
      });
      continue;
    }
    if (!sameEvidence(before, rule)) {
      marginsChanged.push({ ruleId: rule.rule_id, base: before, proposed: rule });
    }
  }

  const cleared = base.rules.filter((rule) => !proposedById.has(rule.rule_id));

  return { changed, introduced, cleared, marginsChanged };
}
