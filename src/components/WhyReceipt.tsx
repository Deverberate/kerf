import type { BuildEvaluation } from "@/core/generated/BuildEvaluation";
import type { RuleEvaluation } from "@/core/generated/RuleEvaluation";
import type { Severity } from "@/core/generated/Severity";
import type { Verdict } from "@/core/generated/Verdict";
import { cx } from "@/lib/cx";
import { formatDelta, formatQuantity } from "@/lib/format";

import { Chip, SectionHead, VERDICT_TONE, ruleTitle } from "./ui";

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
          <span className="label-drafting text-ink-faint">
            {findings} {findings === 1 ? "finding" : "findings"}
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
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-2">
                <span className="num-tech text-[11px] text-ink-faint">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="text-sm font-medium text-ink">{ruleTitle(rule.rule_id)}</span>
                <Chip tone={VERDICT_TONE[rule.outcome]} showIcon>
                  {rule.outcome.replace(/_/g, " ")}
                </Chip>

                {evidence ? (
                  <span className="num-tech ml-auto text-[11px] text-ink-faint">
                    {formatQuantity(evidence.unit, evidence.actual)}
                    <span className="mx-1.5 text-line-strong">/</span>
                    {formatQuantity(evidence.unit, evidence.limit)}
                    <span className={cx("ml-2", wrong ? "text-fail" : "text-ink-dim")}>
                      {formatDelta(evidence.unit, evidence.delta)}
                    </span>
                  </span>
                ) : null}
              </div>

              {rule.findings.length > 0 ? (
                <ul className="mt-2 space-y-1.5">
                  {rule.findings.map((finding, findingIndex) => (
                    <li
                      key={`${rule.rule_id}-${findingIndex}`}
                      className="flex gap-2.5 text-[13px] leading-relaxed"
                    >
                      <span
                        className={cx(
                          "mt-[7px] size-1 shrink-0",
                          finding.severity === "blocker" && "bg-fail",
                          finding.severity === "warning" && "bg-warn",
                          finding.severity === "info" && "bg-line-strong",
                        )}
                        aria-hidden="true"
                      />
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
