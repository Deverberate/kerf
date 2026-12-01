import type { BuildEvaluation } from "@/core/generated/BuildEvaluation";
import type { RuleEvaluation } from "@/core/generated/RuleEvaluation";
import { cx } from "@/lib/cx";
import { formatDelta, formatQuantity } from "@/lib/format";

import { DimensionDiagram } from "./DimensionDiagram";
import { Chip, InsetFrame, VERDICT_PRESENTATION, ruleTitle } from "./ui";

/**
 * The verdict, and the one measurement the engine chose to lead with.
 *
 * The drawing is drawn from `primary_rule_id` and from nothing else. If that
 * rule carries no evidence — missing data, or a categorical check — no drawing
 * appears. It must never borrow a passing measurement from another rule: a
 * green 308 mm bar under "Cannot determine" reads as compatibility, which is
 * exactly the claim the engine refused to make.
 */
export function VerdictSection({ evaluation }: { evaluation: BuildEvaluation }) {
  const presentation = VERDICT_PRESENTATION[evaluation.verdict];

  const primaryRule = evaluation.primary_rule_id
    ? (evaluation.rules.find((rule) => rule.rule_id === evaluation.primary_rule_id) ?? null)
    : null;
  const primaryEvidence = primaryRule?.evidence ?? null;
  const drawable = primaryEvidence && primaryEvidence.unit === "mm" ? primaryEvidence : null;

  const overshoot = drawable ? drawable.delta > 0 : false;

  const counts = {
    fail: evaluation.rules.filter((r) => r.outcome === "INCOMPATIBLE").length,
    unknown: evaluation.rules.filter((r) => r.outcome === "INSUFFICIENT_DATA").length,
    warn: evaluation.rules.filter((r) => r.outcome === "COMPATIBLE_WITH_DISCLAIMERS").length,
    pass: evaluation.rules.filter((r) => r.outcome === "COMPATIBLE").length,
  };
  const emptyCount = evaluation.missing_slots.length;

  return (
    <div className={cx("border-l-2 px-4 py-5 sm:px-6 sm:py-6", presentation.rule)}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="label-drafting num-tech text-accent">01</span>
        <span className="h-3 w-px bg-line" aria-hidden="true" />
        <span className="label-drafting text-ink-dim">Verdict</span>
        <span className="h-px flex-1 bg-line" aria-hidden="true" />
        <span className="label-drafting num-tech text-ink-faint">
          {evaluation.rules.length} rules run
        </span>
      </div>

      <div className="mt-3.5 flex flex-wrap items-center gap-3">
        <h1
          className={cx(
            "text-[26px] font-semibold leading-tight tracking-tight sm:text-[34px]",
            presentation.text,
          )}
        >
          {presentation.label}
        </h1>
        <Chip tone={presentation.tone} showIcon>
          {presentation.code}
        </Chip>
      </div>
      <p className="mt-2 max-w-[56ch] text-sm leading-relaxed text-ink-dim">
        {presentation.headline}
      </p>

      <div className="num-tech mt-3.5 flex flex-wrap items-center gap-2">
        {counts.fail > 0 ? (
          <Chip tone="fail" showIcon>
            {counts.fail} {counts.fail === 1 ? "failure" : "failures"}
          </Chip>
        ) : null}
        {counts.unknown > 0 ? (
          <Chip tone="unknown" showIcon>
            {counts.unknown} unknown
          </Chip>
        ) : null}
        {counts.warn > 0 ? (
          <Chip tone="warn" showIcon>
            {counts.warn} {counts.warn === 1 ? "disclaimer" : "disclaimers"}
          </Chip>
        ) : null}
        {counts.pass > 0 ? (
          <Chip tone="pass" showIcon>
            {counts.pass} passed
          </Chip>
        ) : null}
        {emptyCount > 0 ? (
          <Chip tone="neutral">
            {emptyCount} {emptyCount === 1 ? "slot empty" : "slots empty"}
          </Chip>
        ) : null}
      </div>

      {primaryRule ? (
        <InsetFrame className="mt-5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line px-3.5 py-2">
            <span className="label-spec text-ink-dim">{ruleTitle(primaryRule.rule_id)}</span>
            <span className="label-drafting text-ink-faint">{primaryRule.reason_code}</span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 px-3.5 py-3.5">
            {primaryEvidence ? (
              <>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="num-tech text-2xl font-medium text-ink sm:text-[28px]">
                    {formatQuantity(primaryEvidence.unit, primaryEvidence.actual)}
                  </span>
                  <span className="font-mono text-sm text-ink-faint">vs</span>
                  <span className="num-tech text-base text-ink-dim">
                    {formatQuantity(primaryEvidence.unit, primaryEvidence.limit)} limit
                  </span>
                </div>
                <span
                  className={cx(
                    "num-tech rounded-[2px] border px-2.5 py-1 text-sm font-medium",
                    overshoot
                      ? "border-fail-border bg-fail-surface text-fail"
                      : "border-line-strong bg-surface-elevated text-ink-dim",
                  )}
                >
                  {formatDelta(primaryEvidence.unit, primaryEvidence.delta)}
                </span>
              </>
            ) : (
              <span className="font-mono text-sm text-ink-dim">
                {primaryRule.outcome === "INSUFFICIENT_DATA"
                  ? "No measurement: the figure this rule needs is not published."
                  : "No measurement to show — this comparison is categorical."}
              </span>
            )}
          </div>

          {primaryEvidence?.disputed ? (
            <p className="border-t border-line bg-warn-surface px-3.5 py-2 font-mono text-[11px] text-warn">
              Sources disagree on this figure. Both claims are kept; the most restrictive one is used.
            </p>
          ) : null}
        </InsetFrame>
      ) : null}

      {drawable && primaryRule ? (
        <DimensionDiagram evidence={drawable} ruleId={primaryRule.rule_id} />
      ) : null}
      {!drawable && primaryRule ? <UnavailableMeasurement rule={primaryRule} /> : null}
    </div>
  );
}

/**
 * Shown instead of a drawing when the leading rule has nothing to plot.
 *
 * Deliberately an empty frame rather than a substitute measurement: the absence
 * is the finding, and the receipt below names the missing value.
 */
function UnavailableMeasurement({ rule }: { rule: RuleEvaluation }) {
  const missing = rule.outcome === "INSUFFICIENT_DATA";

  return (
    <figure className="mt-5 rounded-[2px] border border-dashed border-line-strong bg-surface-recessed/50 px-3.5 pt-3 pb-2.5">
      <div className="flex items-center gap-3">
        <span className={cx("label-drafting", missing ? "text-unknown" : "text-ink-faint")}>
          Measurement unavailable
        </span>
        <span className="h-px flex-1 bg-line" aria-hidden="true" />
        <span className="label-drafting text-ink-faint">{rule.reason_code}</span>
      </div>

      <div className="mt-3 flex items-start gap-4 rounded-[2px] border border-dashed border-line bg-surface-panel/60 px-3.5 py-4">
        <svg
          width="44"
          height="28"
          viewBox="0 0 44 28"
          aria-hidden="true"
          className="mt-0.5 shrink-0"
        >
          <line
            x1="1"
            y1="1"
            x2="43"
            y2="27"
            className="stroke-line-strong"
            strokeWidth="1"
            strokeDasharray="2 3"
          />
          <line
            x1="43"
            y1="1"
            x2="1"
            y2="27"
            className="stroke-line-strong"
            strokeWidth="1"
            strokeDasharray="2 3"
          />
        </svg>
        <p className="max-w-[52ch] text-sm leading-relaxed text-ink-dim">
          {missing
            ? "No drawing: this rule compares a figure the catalog does not publish. There is nothing to plot, and no passing measurement from another rule is shown in its place."
            : "No drawing: this rule is a categorical check — socket, form factor or connector count — not a dimension."}
        </p>
      </div>

      <figcaption className="mt-2.5 flex flex-wrap items-baseline gap-x-4 gap-y-1 border-t border-line pt-2 font-mono text-[11px] text-ink-faint">
        <span className="text-ink-dim">{rule.rule_id}</span>
        <span>{missing ? "no published figure" : "no dimension to draw"}</span>
      </figcaption>
    </figure>
  );
}
