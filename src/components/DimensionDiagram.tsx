import { useId } from "react";

import type { Evidence } from "@/core/generated/Evidence";
import { cx } from "@/lib/cx";
import { formatDelta, formatQuantity } from "@/lib/format";

/**
 * A dimension drawing, not a chart: the part's measured length laid against the
 * case's stated limit, with the overshoot hatched. Every number comes from the
 * engine's evidence; nothing is scaled by hand.
 *
 * Deliberately one-dimensional. The 3D proof stage comes later; this is the
 * receipt's own diagram and it must always agree with the text beside it.
 *
 * Two renderings, because a scaled-down technical drawing is unreadable on a
 * phone: below `sm` the same comparison is drawn as two stacked rulers, which
 * stay legible at any width.
 */

const W = 720;
const H = 168;
const PAD = 60;
const AXIS_Y = 106;
const BAR_Y = 56;
const BAR_H = 22;
const BRACKET_Y = H - 20;

function tickStep(span: number): number {
  if (span > 400) return 100;
  if (span > 200) return 50;
  if (span > 80) return 20;
  return 10;
}

export function DimensionDiagram({ evidence, ruleId }: { evidence: Evidence; ruleId: string }) {
  const rawId = useId();
  const hatchId = `hatch-${rawId.replace(/[^a-zA-Z0-9]/g, "")}`;

  const { actual, limit, delta } = evidence;
  const overshoot = delta > 0;

  const span = Math.max(actual, limit) * 1.16;
  const x = (value: number) => PAD + (value / span) * (W - PAD * 2);
  const step = tickStep(span);
  const ticks: number[] = [];
  for (let value = 0; value <= span; value += step) ticks.push(value);

  const barEnd = Math.min(actual, limit);
  const bracketStart = x(Math.min(actual, limit));
  const bracketEnd = x(Math.max(actual, limit));
  const limitX = x(limit);
  const limitAnchor = limitX > W - PAD - 26 ? "end" : "start";
  const limitTextX = limitAnchor === "end" ? limitX : Math.max(limitX - 4, PAD);

  const scale = Math.max(actual, limit);

  return (
    <figure className="mt-5 rounded-[2px] border border-line bg-surface-recessed/75 px-3.5 pt-4 pb-3">
      {/* Narrow screens: two rulers, same numbers, no illegible annotation. */}
      <div
        className="sm:hidden"
        role="img"
        aria-label={`${formatQuantity("mm", actual)} against a ${formatQuantity("mm", limit)} limit, a difference of ${formatDelta("mm", delta)}`}
      >
        <Ruler
          label="Actual"
          value={actual}
          scale={scale}
          fill={overshoot ? "bg-fail/75" : "bg-accent/70"}
        />
        <div className="mt-2.5">
          <Ruler label="Limit" value={limit} scale={scale} fill="bg-ink-faint/70" />
        </div>
        <div className="num-tech mt-3 flex items-baseline justify-between border-t border-line pt-2 text-[11px]">
          <span className={overshoot ? "text-fail" : "text-accent"}>{formatDelta("mm", delta)}</span>
          <span className="text-ink-faint">{overshoot ? "over the limit" : "spare"}</span>
        </div>
      </div>

      {/* Wide screens: the full drawing with ticks and a dimension bracket. */}
      <div className="hidden sm:block">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full"
          role="img"
          aria-label={`${formatQuantity("mm", actual)} against a ${formatQuantity("mm", limit)} limit, a difference of ${formatDelta("mm", delta)}`}
        >
          <defs>
            <pattern
              id={hatchId}
              width="5"
              height="5"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <line x1="0" y1="0" x2="0" y2="5" className="stroke-fail" strokeWidth="1.4" opacity="0.65" />
            </pattern>
          </defs>

          {/* Measurement axis with millimetre ticks. */}
          <line x1={PAD} y1={AXIS_Y} x2={W - PAD} y2={AXIS_Y} className="stroke-ink-muted" strokeWidth="1" />
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={x(tick)} y1={AXIS_Y} x2={x(tick)} y2={AXIS_Y + 4} className="stroke-ink-muted" strokeWidth="1" />
              <text x={x(tick)} y={AXIS_Y + 16} textAnchor="middle" className="fill-ink-faint font-mono" fontSize="11">
                {tick}
              </text>
            </g>
          ))}

          {/* The part body, and the part of it that will not go in. */}
          <rect
            x={x(0)}
            y={BAR_Y}
            width={Math.max(1, x(barEnd) - x(0))}
            height={BAR_H}
            className="fill-carbon-700 stroke-ink-faint/75"
            strokeWidth="1"
          />
          {overshoot ? (
            <rect
              x={x(limit)}
              y={BAR_Y}
              width={Math.max(1, x(actual) - x(limit))}
              height={BAR_H}
              fill={`url(#${hatchId})`}
              className="stroke-fail"
              strokeWidth="1"
            />
          ) : null}

          {/* The case's stated limit. */}
          <line
            x1={limitX}
            y1={BAR_Y - 18}
            x2={limitX}
            y2={AXIS_Y}
            className={overshoot ? "stroke-fail" : "stroke-accent"}
            strokeWidth="1"
            strokeDasharray="3 3"
          />

          <text x={PAD} y={BAR_Y - 24} textAnchor="start" className="fill-ink-dim font-mono" fontSize="11" letterSpacing="0.08em">
            {`ACTUAL ${formatQuantity("mm", actual)}`}
          </text>
          <text
            x={limitTextX}
            y={BAR_Y - 24}
            textAnchor={limitAnchor}
            className={cx("font-mono", overshoot ? "fill-fail" : "fill-accent")}
            fontSize="11"
            letterSpacing="0.08em"
          >
            {`LIMIT ${formatQuantity("mm", limit)}`}
          </text>

          {/* Architectural dimension bracket across the difference. */}
          <line x1={bracketStart} y1={BRACKET_Y} x2={bracketEnd} y2={BRACKET_Y} className={overshoot ? "stroke-fail" : "stroke-accent"} strokeWidth="1" />
          <line x1={bracketStart} y1={BRACKET_Y - 4} x2={bracketStart} y2={BRACKET_Y + 4} className={overshoot ? "stroke-fail" : "stroke-accent"} strokeWidth="1" />
          <line x1={bracketEnd} y1={BRACKET_Y - 4} x2={bracketEnd} y2={BRACKET_Y + 4} className={overshoot ? "stroke-fail" : "stroke-accent"} strokeWidth="1" />
          <text
            x={(bracketStart + bracketEnd) / 2}
            y={BRACKET_Y - 9}
            textAnchor="middle"
            className={cx("font-mono", overshoot ? "fill-fail" : "fill-accent")}
            fontSize="11"
          >
            {formatDelta("mm", delta)}
          </text>
        </svg>
      </div>

      <figcaption className="num-tech mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1 border-t border-line pt-2.5 text-[11px] text-ink-faint">
        <span className="text-ink-dim">{ruleId}</span>
        <span>actual {formatQuantity("mm", actual)}</span>
        <span>limit {formatQuantity("mm", limit)}</span>
        <span className={cx(overshoot ? "text-fail" : "text-accent")}>delta {formatDelta("mm", delta)}</span>
      </figcaption>
    </figure>
  );
}

function Ruler({
  label,
  value,
  scale,
  fill,
}: {
  label: string;
  value: number;
  scale: number;
  fill: string;
}) {
  const percent = Math.max(0, Math.min(100, (value / scale) * 100));
  return (
    <div className="flex items-center gap-2">
      <span className="w-12 shrink-0 label-drafting text-ink-faint">{label}</span>
      <span className="relative h-2 flex-1 overflow-hidden bg-carbon-800">
        <span className={cx("absolute inset-y-0 left-0", fill)} style={{ width: `${percent}%` }} />
      </span>
      <span className="w-[68px] shrink-0 text-right font-mono text-[11px] text-ink-dim">
        {formatQuantity("mm", value)}
      </span>
    </div>
  );
}
