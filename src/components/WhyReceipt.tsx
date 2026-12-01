import type { BuildEvaluation } from "@/core/generated/BuildEvaluation";
import type { RuleEvaluation } from "@/core/generated/RuleEvaluation";
import type { Severity } from "@/core/generated/Severity";
import type { Verdict } from "@/core/generated/Verdict";
import { cx } from "@/lib/cx";
import { formatDelta, formatQuantity } from "@/lib/format";

import { Chip, SectionHead, ToneDot, VERDICT_TONE, ruleTitle, type Tone } from "./ui";

const RANK: Record<Verdict, number> = {
  COMPATIBLE: 0,
  COMPATIBLE_WITH_DISCLAIMERS: 1,
  INSUFFICIENT_DATA: 2,
  INCOMPATIBLE: 3,
};

const SEVERITY_LABEL: Record<Severity, string> = {
  blocker: "blocker",
  warning: "warning",
  info: "note",
};

const SEVERITY_TONE: Record<Severity, Tone> = {
  blocker: "fail",
  warning: "warn",
  info: "neutral",
};

/** Worst first, then by the size of the difference. Ordering only. */
function bySeverity(rules: RuleEvaluation[]): RuleEvaluation[] {
  return [...rules].sort((a, b) => {
    const rank = RANK[b.outcome] - RANK[a.outcome];
    if (rank !== 0) return rank;
    return Math.abs(b.evidence?.delta ?? 0) - Math.abs(a.evidence?.delta ?? 0);
  });
}

export function WhyReceipt({ evaluation }: { evaluation: BuildEvaluation }) {
  const ordered = bySeverity(evaluation.rules);
  const findings = ordered.reduce((total, rule) => total + rule.findings.length, 0);

  return (
    <div className="border-t border-line">
      <SectionHead
        index="02"
        title="Why"
        aside={
          <span className="label-drafting num-tech text-ink-faint">
            {ordered.length} rules · {findings} {findings === 1 ? "finding" : "findings"}
          </span>
        }
      />

      <ol className="divide-y divide-line">
        {ordered.map((rule, index) => {
          const evidence = rule.evidence;
          const wrong = evidence ? evidence.delta > 0 : false;

          return (
            <li
              key={rule.rule_id}
              className={cx(
                "px-4 py-3.5 transition-colors sm:px-6",
                rule.outcome === "INCOMPATIBLE" && "bg-fail-surface/50",
                rule.outcome === "INSUFFICIENT_DATA" && "bg-unknown-surface/50",
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                  <span className="num-tech text-[11px] text-ink-faint">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="text-sm font-medium text-ink">{ruleTitle(rule.rule_id)}</span>
                  <Chip tone={VERDICT_TONE[rule.outcome]} showIcon>
                    {rule.outcome.replace(/_/g, " ")}
                  </Chip>
                </div>

                {evidence ? (
                  <span className="num-tech text-[11px] text-ink-faint">
                    {formatQuantity(evidence.unit, evidence.actual)}
                    <span className="mx-1.5 text-line-strong">/</span>
                    {formatQuantity(evidence.unit, evidence.limit)}
                    <span className={cx("ml-2 font-medium", wrong ? "text-fail" : "text-ink-dim")}>
                      {formatDelta(evidence.unit, evidence.delta)}
                    </span>
                  </span>
                ) : null}
              </div>

              {rule.findings.length > 0 ? (
                <ul className="mt-2.5 space-y-1.5">
                  {rule.findings.map((finding, findingIndex) => (
                    <li
                      key={`${rule.rule_id}-${findingIndex}`}
                      className="flex gap-2.5 text-[13px] leading-relaxed"
                    >
                      <span className="pt-[7px]">
                        <ToneDot tone={SEVERITY_TONE[finding.severity]} />
                      </span>
                      <span>
                        <span className="mr-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-faint">
                          {SEVERITY_LABEL[finding.severity]}
                        </span>
                        <span className="text-ink-dim">{finding.message}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 font-mono text-[11px] text-ink-faint">
                  No findings recorded for this rule.
                </p>
              )}

              {evidence?.disputed ? (
                <p className="mt-2 font-mono text-[11px] text-warn">
                  Disputed: competing sources for this figure.
                </p>
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
