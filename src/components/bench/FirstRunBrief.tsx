import { ArrowRight, Compass } from "lucide-react";

import { Chip, VERDICT_PRESENTATION, ruleTitle } from "@/components/ui";
import type { BuildEvaluation } from "@/core/generated/BuildEvaluation";
import { formatDelta, formatQuantity } from "@/lib/format";

import { explainRule } from "./plainLanguage";

/**
 * M4.4e — first-run brief.
 *
 * The first screen has to be understandable without PC-building vocabulary, and
 * without inventing a problem: every number below is the engine's own evidence
 * for the currently installed build. The technical proof stays one click away.
 */
export function FirstRunBrief({
  evaluation,
  engineReady,
  onInspect,
}: {
  evaluation: BuildEvaluation | null;
  engineReady: boolean;
  onInspect: (ruleId: string | null) => void;
}) {
  if (!evaluation) {
    return (
      <section
        aria-label="First run brief"
        className="border-b border-line bg-surface-recessed/50 px-3 py-2.5 sm:px-4"
      >
        <p className="label-drafting text-accent">First run</p>
        <p className="mt-1 text-[13px] leading-relaxed text-ink">
          Build a PC. Test whether the parts fit. See the evidence.
        </p>
        <p className="mt-1 font-mono text-[10px] text-ink-faint">
          {engineReady ? "Evaluating the installed build…" : "Starting the Rust/WASM engine…"}
        </p>
      </section>
    );
  }

  const presentation = VERDICT_PRESENTATION[evaluation.verdict];
  const leadingRule =
    evaluation.rules.find((rule) => rule.rule_id === evaluation.primary_rule_id) ?? null;
  const explanation = explainRule(leadingRule, evaluation.verdict);
  const evidence = leadingRule?.evidence ?? null;

  return (
    <section
      aria-label="First run brief"
      className="border-b border-line bg-surface-recessed/50 px-3 py-2.5 sm:px-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 max-w-[44ch]">
          <p className="label-drafting text-accent">First run</p>
          <p className="mt-1 text-[13px] font-medium leading-relaxed text-ink">
            Build a PC. Test whether the parts fit. See the evidence.
          </p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-ink-faint">
            {explanation.gloss ?? presentation.headline}
          </p>
        </div>

        <div className="min-w-0 max-w-[60ch]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="label-drafting text-ink-faint">This build</span>
            <Chip tone={presentation.tone} showIcon>
              {presentation.code}
            </Chip>
            <span className="num-tech font-mono text-[10px] text-ink-faint">
              {evaluation.rules.length} rules
            </span>
          </div>

          {leadingRule ? (
            <div className="mt-1">
              <p className="font-mono text-[11px] text-ink">
                {ruleTitle(leadingRule.rule_id)}
                {evidence ? (
                  <span className="num-tech ml-1.5 text-ink-dim">
                    {formatQuantity(evidence.unit, evidence.actual)}
                    <span className="mx-1 text-ink-muted">/</span>
                    {formatQuantity(evidence.unit, evidence.limit)} limit
                    <span className="ml-1.5 text-ink">{formatDelta(evidence.unit, evidence.delta)}</span>
                  </span>
                ) : (
                  <span className="ml-1.5 text-unknown">no numeric measurement</span>
                )}
              </p>
              <p className="mt-0.5 max-w-[52ch] text-[11px] leading-relaxed text-ink-dim">
                {explanation.plain}
              </p>
            </div>
          ) : (
            <p className="mt-1 max-w-[52ch] text-[11px] leading-relaxed text-ink-dim">
              {presentation.headline}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => onInspect(leadingRule?.rule_id ?? null)}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[2px] border border-accent-border bg-accent-surface px-3 font-mono text-[10px] uppercase tracking-[0.1em] text-accent transition-colors hover:bg-accent/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent xl:min-h-[34px]"
        >
          <Compass className="size-3.5" aria-hidden="true" />
          <span>Inspect the evidence</span>
          <ArrowRight className="size-3" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
