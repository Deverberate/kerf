import type { BuildEvaluation } from "@/core/generated/BuildEvaluation";
import type { ValidationIssue } from "@/core/generated/ValidationIssue";
import { cx } from "@/lib/cx";
import { SLOT_LABEL } from "@/core/catalog";

import { SectionHead, StatusIcon, ToneDot } from "./ui";

/**
 * Everything the engine wants the user to know before trusting the verdict:
 * assumptions it made, inputs it could not find, slots left empty, and figures
 * whose sources disagree. All of it is engine output; none of it is authored
 * here.
 */
export function Disclosures({
  evaluation,
  dataIssues,
}: {
  evaluation: BuildEvaluation;
  dataIssues: ValidationIssue[];
}) {
  const disputed = evaluation.rules.filter((rule) => rule.evidence?.disputed);
  const empties = evaluation.missing_slots;
  const missingInputs = evaluation.power.missing;
  const caveats = evaluation.power.caveats;
  const notModelled = evaluation.not_modelled;

  const rows: { tone: "fail" | "warn" | "neutral"; label: string; text: string }[] = [];

  for (const issue of dataIssues) {
    rows.push({ tone: "fail", label: issue.component_id, text: issue.message });
  }
  for (const rule of disputed) {
    rows.push({
      tone: "warn",
      label: rule.rule_id,
      text: "Competing sources disagree on this figure. Both are kept and the more restrictive one is used.",
    });
  }
  for (const input of missingInputs) {
    rows.push({ tone: "warn", label: "missing input", text: input });
  }
  for (const notice of notModelled) {
    rows.push({ tone: "neutral", label: `not modelled · ${notice.scope}`, text: notice.message });
  }
  if (empties.length > 0) {
    rows.push({
      tone: "neutral",
      label: "empty slots",
      text: empties.map((slot) => SLOT_LABEL[slot]).join(", "),
    });
  }
  for (const caveat of caveats) {
    rows.push({ tone: "neutral", label: "assumption", text: caveat });
  }

  if (rows.length === 0) {
    return null;
  }

  return (
    <div className="border-t border-line">
      <SectionHead
        index="03"
        title="Disclosures"
        aside={<span className="label-drafting num-tech text-ink-faint">{rows.length}</span>}
      />

      <ul className="divide-y divide-line">
        {rows.map((row, index) => (
          <li key={`${row.label}-${index}`} className="flex items-start gap-2.5 px-4 py-2.5 sm:px-6">
            <span className={cx("pt-[4px]", row.tone === "fail" && "text-fail", row.tone === "warn" && "text-warn")}>
              {row.tone === "neutral" ? <ToneDot tone="neutral" /> : <StatusIcon tone={row.tone} className="size-3" />}
            </span>
            <p className="text-[13px] leading-relaxed text-ink-dim">
              <span
                className={cx(
                  "mr-2 font-mono text-[10px] uppercase tracking-[0.1em]",
                  row.tone === "fail" && "text-fail",
                  row.tone === "warn" && "text-warn",
                  row.tone === "neutral" && "text-ink-faint",
                )}
              >
                {row.label}
              </span>
              {row.text}
            </p>
          </li>
        ))}
      </ul>

      <p className="border-t border-line bg-surface-recessed/40 px-4 py-2.5 font-mono text-[11px] leading-relaxed text-ink-faint sm:px-6">
        Power figures are estimates, not measurements:{" "}
        <span className="num-tech text-ink-dim">{evaluation.power.basis}</span>.
      </p>
    </div>
  );
}
