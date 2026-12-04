import { useEffect, useMemo, useState } from "react";
import { Crosshair, Ruler } from "lucide-react";

import { Chip, ruleTitle, type Tone } from "@/components/ui";
import type { BuildEvaluation } from "@/core/generated/BuildEvaluation";
import type { BuildState } from "@/core/generated/BuildState";
import type { Component } from "@/core/generated/Component";
import { cx } from "@/lib/cx";
import { formatDelta, formatQuantity } from "@/lib/format";

import {
  PROOF_VIEWPORTS,
  buildOrthographicProofSheet,
  type OrthographicViewId,
  type OrthographicViewSheet,
  type ProjectedDimension,
  type ProofViewportBox,
} from "./orthographicProof";
import { buildPlacementModel, type GeometryStatus } from "./placementModel";

/**
 * M4.4e — the physical proof experience.
 *
 * Renders the M4.4b projection sheets: one hero view plus two synchronised
 * companions on desktop, one selected view on mobile. Every number, limit,
 * delta, hatch and status comes from the M4.4a placement model (Rust `Evidence`
 * and catalog specs); this file only positions them.
 *
 * The chassis frame is explicitly illustrative. A bar that exceeds a 1D limit is
 * labelled as a 1D exceedance, never as a 3D collision volume.
 */

export const PROOF_VIEW_LIST: readonly {
  id: OrthographicViewId;
  label: string;
  axes: string;
  uAxis: string;
  vAxis: string;
  title: string;
}[] = [
  { id: "front", label: "Front", axes: "X–Y", uAxis: "X", vAxis: "Y", title: "Front elevation" },
  { id: "side", label: "Side", axes: "Z–Y", uAxis: "Z", vAxis: "Y", title: "Side elevation" },
  { id: "top", label: "Top", axes: "X–Z", uAxis: "X", vAxis: "Z", title: "Top plan" },
];

const HERO_VIEWPORT: ProofViewportBox = { width: 780, height: 430, padding: 34 };
const COMPANION_VIEWPORT: ProofViewportBox = { width: 440, height: 290, padding: 24 };

const STATUS_TONE: Record<GeometryStatus, Tone> = {
  empty: "neutral",
  qualitative_ok: "pass",
  validated_mm: "pass",
  not_modelled: "neutral",
  tight_margin: "warn",
  insufficient_data: "unknown",
  qualitative_blocked: "fail",
  limit_exceeded_mm: "fail",
};

/** Worst-first lane order, so a failure is never hidden behind a passing bar. */
const STATUS_RANK: Record<GeometryStatus, number> = {
  limit_exceeded_mm: 7,
  qualitative_blocked: 6,
  insufficient_data: 5,
  tight_margin: 4,
  not_modelled: 3,
  validated_mm: 2,
  qualitative_ok: 1,
  empty: 0,
};

const STATUS_STROKE: Record<GeometryStatus, string> = {
  limit_exceeded_mm: "stroke-fail",
  qualitative_blocked: "stroke-fail",
  tight_margin: "stroke-warn",
  insufficient_data: "stroke-unknown",
  not_modelled: "stroke-line-strong",
  validated_mm: "stroke-pass",
  qualitative_ok: "stroke-ink-faint",
  empty: "stroke-line-strong",
};

const STATUS_TEXT: Record<GeometryStatus, string> = {
  limit_exceeded_mm: "text-fail",
  qualitative_blocked: "text-fail",
  tight_margin: "text-warn",
  insufficient_data: "text-unknown",
  not_modelled: "text-ink-faint",
  validated_mm: "text-pass",
  qualitative_ok: "text-ink-dim",
  empty: "text-ink-faint",
};

function badgeLabel(dim: ProjectedDimension): string {
  return dim.visualStyle.statusBadge;
}

/** One-line evidence summary. Never invents a figure: unknown renders as "?". */
function evidenceSummary(dim: ProjectedDimension): string {
  if (!dim.isQuantitative || dim.actualMm === null || dim.limitMm === null) {
    return "measurement unavailable";
  }
  return `${formatQuantity("mm", dim.actualMm)} / ${formatQuantity("mm", dim.limitMm)} limit`;
}

export interface ProofProjectionsProps {
  build: BuildState;
  evaluation: BuildEvaluation | null;
  partsById: Map<string, Component>;
  activeView: OrthographicViewId;
  onSelectView: (view: OrthographicViewId) => void;
  selectedRuleId: string | null;
  onSelectRule: (ruleId: string) => void;
  /** Test seam: jsdom has no media queries, so tests state the composition. */
  layout?: "desktop" | "mobile";
}

function useProofLayout(): "desktop" | "mobile" {
  const read = (): "desktop" | "mobile" =>
    typeof window !== "undefined" && typeof window.innerWidth === "number"
      ? window.innerWidth >= 640
        ? "desktop"
        : "mobile"
      : "desktop";

  const [layout, setLayout] = useState<"desktop" | "mobile">(read);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    // Both signals: a resize event fires even where MediaQueryList change does not.
    const query = typeof window.matchMedia === "function" ? window.matchMedia("(min-width: 640px)") : null;
    const onChange = () => setLayout(read());
    onChange();
    window.addEventListener("resize", onChange);
    query?.addEventListener?.("change", onChange);
    return () => {
      window.removeEventListener("resize", onChange);
      query?.removeEventListener?.("change", onChange);
    };
  }, []);

  return layout;
}

export function ProofProjections({
  build,
  evaluation,
  partsById,
  activeView,
  onSelectView,
  selectedRuleId,
  onSelectRule,
  layout,
}: ProofProjectionsProps) {
  const detected = useProofLayout();
  const composition = layout ?? detected;

  const model = useMemo(
    () => buildPlacementModel({ build, partsById, evaluation }),
    [build, partsById, evaluation],
  );

  const desktopSheet = useMemo(
    () => (composition === "desktop" ? buildOrthographicProofSheet(model, HERO_VIEWPORT) : null),
    [composition, model],
  );
  const companionSheet = useMemo(
    () =>
      composition === "desktop" ? buildOrthographicProofSheet(model, COMPANION_VIEWPORT) : null,
    [composition, model],
  );
  const mobileSheet = useMemo(
    () =>
      composition === "mobile"
        ? buildOrthographicProofSheet(model, PROOF_VIEWPORTS.mobile)
        : null,
    [composition, model],
  );

  const sheet = desktopSheet ?? mobileSheet;
  const selectedRule = useMemo(
    () => evaluation?.rules.find((rule) => rule.rule_id === selectedRuleId) ?? null,
    [evaluation, selectedRuleId],
  );

  const annotatedRuleIds = useMemo(() => {
    if (!sheet) return new Set<string>();
    const ids = new Set<string>();
    for (const view of Object.values(sheet.views)) {
      for (const dim of view.installedDimensions) ids.add(dim.ruleId);
    }
    return ids;
  }, [sheet]);

  if (!evaluation || !sheet) {
    return (
      <div className="rounded-[2px] border border-dashed border-line-strong bg-surface-recessed/60 p-4 font-mono text-[11px] text-ink-dim">
        Waiting for the Rust engine to evaluate the installed build. No projection is drawn
        before there is evidence to project.
      </div>
    );
  }

  const hero = sheet.views[activeView];
  const companions = PROOF_VIEW_LIST.filter((view) => view.id !== activeView);

  const selectedWithoutAnnotation = selectedRule !== null && !annotatedRuleIds.has(selectedRule.rule_id);
  const selectedReason = selectedRule
    ? selectedRule.evidence === null
      ? "the engine reports no numeric measurement for this rule"
      : selectedRule.evidence.unit !== "mm"
        ? `its engine measurement is in ${selectedRule.evidence.unit === "watt" ? "watts" : selectedRule.evidence.unit}, not millimetres, so it has no orthographic length`
        : "it is not attached to a modelled millimetre axis for an installed bay"
    : null;

  return (
    <section aria-label="Orthographic physical proof" className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-accent">
            <Ruler className="size-3" aria-hidden="true" />
            Physical proof · orthographic
          </span>
          <span className="label-drafting text-ink-faint">
            1D limits from published specs · illustrative frame
          </span>
        </div>

        <div
          role="group"
          aria-label="Projection view"
          className="inline-flex flex-wrap items-center rounded-[2px] border border-line bg-surface-recessed p-0.5"
        >
          {PROOF_VIEW_LIST.map((view) => {
            const active = view.id === activeView;
            return (
              <button
                key={view.id}
                type="button"
                data-proof-view={view.id}
                aria-pressed={active}
                onClick={() => onSelectView(view.id)}
                className={cx(
                  "inline-flex min-h-[44px] items-center gap-1 rounded-[2px] px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors sm:min-h-[32px]",
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                  active
                    ? "bg-surface-elevated text-ink ring-1 ring-accent-border"
                    : "text-ink-faint hover:text-ink-dim",
                )}
              >
                <span>{view.label}</span>
                <span className={cx("num-tech text-[9px]", active ? "text-accent" : "text-ink-muted")}>
                  {view.axes}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {composition === "desktop" ? (
        <div className="grid min-w-0 gap-2 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <ProjectionPanel
            sheet={hero}
            role="hero"
            selectedRuleId={selectedRuleId}
            onSelectRule={onSelectRule}
            meta={`COOLER LIMIT: ${model.caseEnvelope.coolerLimitMm ?? "?"} MM`}
          />
          <div className="flex min-w-0 flex-col gap-2">
            {companions.map((view) => (
              <ProjectionPanel
                key={view.id}
                sheet={(companionSheet ?? sheet).views[view.id]}
                role="companion"
                selectedRuleId={selectedRuleId}
                onSelectRule={onSelectRule}
              />
            ))}
          </div>
        </div>
      ) : (
        <ProjectionPanel
          sheet={sheet.views[activeView]}
          role="hero"
          selectedRuleId={selectedRuleId}
          onSelectRule={onSelectRule}
          meta={`COOLER LIMIT: ${model.caseEnvelope.coolerLimitMm ?? "?"} MM`}
        />
      )}

      {selectedWithoutAnnotation ? (
        <p className="flex items-start gap-1.5 rounded-[2px] border border-dashed border-line-strong bg-surface-recessed/70 px-2.5 py-2 font-mono text-[10px] leading-relaxed text-ink-dim">
          <Crosshair className="mt-0.5 size-3 shrink-0 text-accent" aria-hidden="true" />
          <span>
            <span className="text-ink">{ruleTitle(selectedRule!.rule_id)}</span> has no projection:{" "}
            {selectedReason}. No marker is drawn for it.
          </span>
        </p>
      ) : null}

      <ProofLegend />
    </section>
  );
}

function ProjectionPanel({
  sheet,
  role,
  selectedRuleId,
  onSelectRule,
  meta,
}: {
  sheet: OrthographicViewSheet;
  role: "hero" | "companion";
  selectedRuleId: string | null;
  onSelectRule: (ruleId: string) => void;
  meta?: string;
}) {
  const viewMeta = PROOF_VIEW_LIST.find((view) => view.id === sheet.view)!;
  const dims = sheet.installedDimensions;
  const hero = role === "hero";

  return (
    <figure
      aria-label={`${viewMeta.title} projection (${viewMeta.axes})`}
      className={cx(
        "flex min-w-0 flex-col rounded-[2px] border bg-surface-panel/90",
        hero ? "border-line-strong p-2.5" : "border-line p-2",
      )}
    >
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 border-b border-line pb-1.5">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
          <span className={cx("label-drafting", hero ? "text-accent" : "text-ink-dim")}>
            {hero ? "Hero" : "Companion"} · {viewMeta.label}
          </span>
          <span className="font-mono text-[10px] text-ink-faint">
            {viewMeta.uAxis}–{viewMeta.vAxis}
          </span>
        </div>
        {meta ? (
          <span className="num-tech font-mono text-[10px] text-ink-dim">{meta}</span>
        ) : null}
      </figcaption>

      <ProjectionDrawing
        sheet={sheet}
        hero={hero}
        selectedRuleId={selectedRuleId}
        onSelectRule={onSelectRule}
      />

      <DimensionChain
        dims={dims}
        hero={hero}
        selectedRuleId={selectedRuleId}
        onSelectRule={onSelectRule}
      />

      {hero && sheet.qualitativeCallouts.length > 0 ? (
        <ul className="mt-1.5 space-y-1 border-t border-line pt-1.5">
          {sheet.qualitativeCallouts.map((callout) => (
            <li
              key={`${callout.bayId}-${callout.ruleId}`}
              className="flex flex-wrap items-baseline justify-between gap-x-2 font-mono text-[10px] text-ink-faint"
            >
              <span className="text-ink-dim">{ruleTitle(callout.ruleId)}</span>
              <span className={STATUS_TEXT[callout.status]}>{callout.status.replace(/_/g, " ")}</span>
            </li>
          ))}
        </ul>
      ) : null}

      <p className="mt-1.5 font-mono text-[9.5px] leading-relaxed text-ink-muted">
        Dashed frame is illustrative. Bars are independent 1D checks, not a 3D collision volume.
      </p>
    </figure>
  );
}

function ProjectionDrawing({
  sheet,
  hero,
  selectedRuleId,
  onSelectRule,
}: {
  sheet: OrthographicViewSheet;
  hero: boolean;
  selectedRuleId: string | null;
  onSelectRule: (ruleId: string) => void;
}) {
  const { width, height } = sheet.projection.viewport;
  const { minU, maxU, minV, maxV } = sheet.projection.windowMm;
  const projection = sheet.projection;

  // The dashed frame is this projection's millimetre window, not a chassis claim:
  // it is what makes the uniform scale legible.
  const frame = {
    x: projection.uPx(minU),
    y: projection.vPx(maxV),
    w: projection.uPx(maxU) - projection.uPx(minU),
    h: projection.vPx(minV) - projection.vPx(maxV),
  };

  const uDims = sheet.installedDimensions
    .filter((dim) => dim.axisRoleInView === "u")
    .sort((a, b) => STATUS_RANK[b.status] - STATUS_RANK[a.status])
    .slice(0, 4);
  const vDims = sheet.installedDimensions
    .filter((dim) => dim.axisRoleInView === "v")
    .sort((a, b) => STATUS_RANK[b.status] - STATUS_RANK[a.status])
    .slice(0, 4);

  const labelFont = hero ? 9.5 : 8.5;
  const overshootFill = `proof-overshoot-${sheet.view}`;
  const notModelledFill = `proof-not-modelled-${sheet.view}`;

  const tickStep = maxU <= 120 ? 20 : maxU <= 320 ? 50 : 100;
  const ticks: number[] = [];
  for (let mm = tickStep; mm <= maxU; mm += tickStep) ticks.push(mm);

  /** Engine numbers only; integers stay integers rather than gaining precision. */
  const mm = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(1));

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-auto w-full"
      role="img"
      aria-label={`${sheet.title}: ${uDims.length + vDims.length} measurements, ${
        sheet.unmodelledBands.length
      } not-modelled bands`}
    >
      <defs>
        <pattern
          id={overshootFill}
          width="6"
          height="6"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <line x1="0" y1="0" x2="0" y2="6" className="stroke-fail" strokeWidth="1.2" />
        </pattern>
        <pattern
          id={notModelledFill}
          width="8"
          height="8"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-45)"
        >
          <line x1="0" y1="0" x2="0" y2="8" className="stroke-line-strong" strokeWidth="1.1" />
        </pattern>
      </defs>

      <rect
        x={frame.x}
        y={frame.y}
        width={frame.w}
        height={frame.h}
        fill="none"
        className="stroke-line-strong"
        strokeWidth="1"
        strokeDasharray="6 4"
      />
      <text
        x={Math.min(Math.max(frame.x + frame.w / 2, 118), width - 118)}
        y={frame.y - 6}
        textAnchor="middle"
        className="fill-ink-muted font-mono"
        fontSize={8.5}
        letterSpacing="0.08em"
      >
        {`${sheet.title.toUpperCase()} · PROJECTION WINDOW`}
      </text>

      {/* Millimetre scale, derived from this projection's own window. */}
      {ticks.map((value) => {
        const x = projection.uPx(value);
        return (
          <g key={`tick-${value}`}>
            <line
              x1={x}
              y1={frame.y + frame.h}
              x2={x}
              y2={frame.y + frame.h + 4}
              className="stroke-line"
              strokeWidth="0.8"
            />
            {value % (tickStep * 2) === 0 ? (
              <text
                x={x}
                y={frame.y + frame.h + 13}
                textAnchor="middle"
                className="fill-ink-muted font-mono"
                fontSize={7.5}
              >
                {value}
              </text>
            ) : null}
          </g>
        );
      })}
      <text
        x={projection.uPx(0)}
        y={frame.y + frame.h + 22}
        textAnchor="middle"
        className="fill-ink-muted font-mono"
        fontSize={7.5}
      >
        mm
      </text>

      {/* NOT_MODELLED regions: hatch + label, never a passing indicator. */}
      {sheet.unmodelledBands.map((band, index) => {
        const y = frame.y + 6 + index * 14;
        return (
          <g key={`${band.bayId}-${band.scope}`} data-proof-band={band.scope}>
            <rect
              x={frame.x + 6}
              y={y}
              width={Math.min(frame.w - 12, 168)}
              height="10"
              fill={`url(#${notModelledFill})`}
              className="stroke-line-strong"
              strokeWidth="0.8"
            />
            <text
              x={frame.x + 9}
              y={y + 7.5}
              className="fill-ink-dim font-mono"
              fontSize={7.5}
              letterSpacing="0.04em"
            >
              {`NOT MODELLED · ${band.scope}`}
            </text>
          </g>
        );
      })}

      {/* V-axis lanes: vertical bars from each bay's datum. */}
      {vDims.map((dim, lane) => {
        const x = frame.x + 24 + lane * 24;
        const selected = dim.ruleId === selectedRuleId;
        const baseY = dim.datumPx;
        const actualY = dim.actualPx;
        const limitY = dim.limitPx;

        return (
          <g
            key={`v-${dim.ruleId}`}
            data-proof-rule={dim.ruleId}
            className="cursor-pointer"
            onClick={() => onSelectRule(dim.ruleId)}
          >
            <title>{`${ruleTitle(dim.ruleId)} · ${evidenceSummary(dim)}`}</title>
            {selected ? (
              <rect
                x={x - 5}
                y={frame.y + 3}
                width={22}
                height={frame.h - 6}
                className="fill-accent/10 stroke-accent-border"
                strokeWidth="0.8"
              />
            ) : null}
            <line
              x1={x}
              y1={frame.y + frame.h}
              x2={x}
              y2={frame.y + 4}
              className="stroke-line"
              strokeWidth="0.7"
              strokeDasharray="2 4"
            />

            {dim.isQuantitative && actualY !== null ? (
              <>
                <line
                  x1={x}
                  y1={baseY}
                  x2={x}
                  y2={actualY}
                  className={STATUS_STROKE[dim.status]}
                  strokeWidth={selected ? 2.8 : 1.8}
                />
                {dim.overshootSegmentPx ? (
                  <rect
                    x={x - 3}
                    y={Math.min(dim.overshootSegmentPx.startPx, dim.overshootSegmentPx.endPx)}
                    width="6"
                    height={Math.abs(dim.overshootSegmentPx.lengthPx)}
                    fill={`url(#${overshootFill})`}
                    className="stroke-fail"
                    strokeWidth="0.9"
                  />
                ) : null}
                {limitY !== null ? (
                  <line
                    x1={x - 8}
                    y1={limitY}
                    x2={x + 8}
                    y2={limitY}
                    className="stroke-ink-muted"
                    strokeWidth="1"
                    strokeDasharray="3 2"
                  />
                ) : null}
                <circle cx={x} cy={actualY} r={2} className="fill-ink" />
                <text
                  x={x + 5}
                  y={Math.max(actualY + 3 + (lane % 2 === 0 ? 0 : 9), frame.y + 12)}
                  className={cx("font-mono", STATUS_TEXT[dim.status])}
                  fontSize={labelFont}
                >
                  {hero && dim.overshootSegmentPx && dim.deltaMm !== null
                    ? `${mm(dim.actualMm!)} (+${mm(Math.abs(dim.deltaMm))})`
                    : mm(dim.actualMm!)}
                </text>
              </>
            ) : dim.status === "empty" ? (
              <>
                <line
                  x1={x}
                  y1={baseY}
                  x2={x}
                  y2={limitY ?? baseY - 16}
                  className="stroke-line-strong"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <text x={x + 5} y={(limitY ?? baseY - 16) + 3} className="fill-ink-faint font-mono" fontSize={7.5}>
                  empty
                </text>
              </>
            ) : (
              <>
                <line
                  x1={x}
                  y1={baseY}
                  x2={x}
                  y2={baseY - 16}
                  className="stroke-unknown"
                  strokeWidth="1"
                  strokeDasharray="1 3"
                />
                <text x={x + 5} y={baseY - 18} className="fill-unknown font-mono" fontSize={9}>
                  ?
                </text>
                <text x={x + 5} y={baseY - 8} className="fill-ink-faint font-mono" fontSize={7.5}>
                  {dim.status === "not_modelled" ? "not modelled" : "no data"}
                </text>
              </>
            )}
          </g>
        );
      })}

      {/* U-axis lanes: horizontal bars along the frame floor. */}
      {uDims.map((dim, lane) => {
        const y = frame.y + frame.h - 24 - lane * 20;
        const selected = dim.ruleId === selectedRuleId;
        const baseX = dim.datumPx;
        const actualX = dim.actualPx;
        const limitX = dim.limitPx;

        return (
          <g
            key={`u-${dim.ruleId}`}
            data-proof-rule={dim.ruleId}
            className="cursor-pointer"
            onClick={() => onSelectRule(dim.ruleId)}
          >
            <title>{`${ruleTitle(dim.ruleId)} · ${evidenceSummary(dim)}`}</title>
            {selected ? (
              <rect
                x={frame.x + 2}
                y={y - 12}
                width={frame.w - 4}
                height="20"
                className="fill-accent/10 stroke-accent-border"
                strokeWidth="0.8"
              />
            ) : null}

            {dim.isQuantitative && actualX !== null ? (
              <>
                <line
                  x1={baseX}
                  y1={y}
                  x2={actualX}
                  y2={y}
                  className={STATUS_STROKE[dim.status]}
                  strokeWidth={selected ? 2.8 : 1.8}
                />
                {dim.overshootSegmentPx ? (
                  <rect
                    x={Math.min(dim.overshootSegmentPx.startPx, dim.overshootSegmentPx.endPx)}
                    y={y - 4}
                    width={Math.abs(dim.overshootSegmentPx.lengthPx)}
                    height="8"
                    fill={`url(#${overshootFill})`}
                    className="stroke-fail"
                    strokeWidth="0.9"
                  />
                ) : null}
                {limitX !== null ? (
                  <line
                    x1={limitX}
                    y1={y - 6}
                    x2={limitX}
                    y2={y + 6}
                    className="stroke-ink-muted"
                    strokeWidth="1"
                    strokeDasharray="3 2"
                  />
                ) : null}
                <line
                  x1={baseX}
                  y1={y - 4}
                  x2={baseX}
                  y2={y + 4}
                  className="stroke-ink-muted"
                  strokeWidth="0.9"
                />
                <text
                  x={baseX + 3}
                  y={y - 5}
                  className={cx("font-mono", STATUS_TEXT[dim.status])}
                  fontSize={labelFont}
                >
                  {frame.w < 160 && hero && dim.overshootSegmentPx && dim.deltaMm !== null
                    ? `${mm(dim.actualMm!)} (+${mm(Math.abs(dim.deltaMm))})`
                    : mm(dim.actualMm!)}
                </text>
                {frame.w >= 160 && hero && dim.overshootSegmentPx && dim.deltaMm !== null ? (
                  <text
                    x={Math.max(actualX, limitX ?? actualX)}
                    y={y - 5}
                    textAnchor="end"
                    className="fill-fail font-mono"
                    fontSize={8}
                  >
                    {`EXCEEDS ${formatDelta("mm", Math.abs(dim.deltaMm))}`}
                  </text>
                ) : null}
              </>
            ) : dim.status === "empty" ? (
              <>
                <line
                  x1={baseX}
                  y1={y}
                  x2={limitX ?? baseX + 16}
                  y2={y}
                  className="stroke-line-strong"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <text x={baseX + 3} y={y - 5} className="fill-ink-faint font-mono" fontSize={7.5}>
                  {limitX !== null && dim.limitMm !== null ? `empty · lim ${mm(dim.limitMm)}` : "empty"}
                </text>
              </>
            ) : (
              <>
                <line
                  x1={baseX}
                  y1={y}
                  x2={baseX + 16}
                  y2={y}
                  className="stroke-unknown"
                  strokeWidth="1"
                  strokeDasharray="1 3"
                />
                <text x={baseX + 20} y={y + 3} className="fill-unknown font-mono" fontSize={8}>
                  ? {dim.status === "not_modelled" ? "not modelled" : "no measurement"}
                </text>
              </>
            )}
          </g>
        );
      })}

      {sheet.installedDimensions.length === 0 ? (
        <text
          x={frame.x + frame.w / 2}
          y={frame.y + frame.h / 2}
          textAnchor="middle"
          className="fill-ink-faint font-mono"
          fontSize={10}
        >
          No millimetre clearance applies to this projection.
        </text>
      ) : null}
    </svg>
  );
}

function DimensionChain({
  dims,
  hero,
  selectedRuleId,
  onSelectRule,
}: {
  dims: ProjectedDimension[];
  hero: boolean;
  selectedRuleId: string | null;
  onSelectRule: (ruleId: string) => void;
}) {
  if (dims.length === 0) return null;

  return (
    <ul className="mt-2 space-y-1">
      {dims.map((dim) => {
        const selected = dim.ruleId === selectedRuleId;
        const tone = STATUS_TONE[dim.status];
        const delta =
          dim.isQuantitative && dim.deltaMm !== null ? formatDelta("mm", dim.deltaMm) : null;

        return (
          <li key={dim.ruleId}>
            <button
              type="button"
              data-proof-annotation={dim.ruleId}
              aria-pressed={selected}
              aria-label={`${ruleTitle(dim.ruleId)}: ${evidenceSummary(dim)}${
                dim.isQuantitative && dim.deltaMm !== null
                  ? `, ${formatDelta("mm", dim.deltaMm)}`
                  : ""
              }. ${badgeLabel(dim)}`}
              onClick={() => onSelectRule(dim.ruleId)}
              className={cx(
                "flex w-full flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 rounded-[2px] border px-2 py-1 text-left transition-colors",
                "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent",
                selected
                  ? "border-accent-border bg-accent-surface/70"
                  : "border-transparent bg-transparent hover:border-line hover:bg-surface-recessed/70",
              )}
            >
              <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                <span className={cx("font-mono uppercase tracking-[0.08em]", hero ? "text-[10px]" : "text-[9.5px]", "text-ink-dim")}>
                  {ruleTitle(dim.ruleId)}
                </span>
                {dim.isQuantitative && dim.actualMm !== null && dim.limitMm !== null ? (
                  <span className="num-tech font-mono text-[10px] text-ink">
                    {formatQuantity("mm", dim.actualMm)}
                    <span className="mx-1 text-ink-muted">/</span>
                    <span className="text-ink-faint">{formatQuantity("mm", dim.limitMm)}</span>
                    {delta ? (
                      <span
                        className={cx("ml-1.5 font-medium", STATUS_TEXT[dim.status])}
                      >
                        {delta}
                      </span>
                    ) : null}
                  </span>
                ) : (
                  <span className="num-tech font-mono text-[10px] text-unknown">? mm</span>
                )}
              </span>
              <Chip tone={tone} className="text-[9px]">
                {badgeLabel(dim)}
              </Chip>
            </button>
            {selected && hero ? (
              <p className="mt-0.5 px-2 font-mono text-[9px] leading-relaxed text-ink-faint">
                {dim.datumReference}
                {dim.provenance.aggregateConfidence
                  ? ` · ${dim.provenance.aggregateConfidence} confidence`
                  : ""}
                {dim.provenance.aggregateVerification
                  ? ` · ${dim.provenance.aggregateVerification.replace(/_/g, " ")}`
                  : ""}
                {dim.provenance.disputed ? " · disputed sources" : ""}
              </p>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

function ProofLegend() {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-1.5 font-mono text-[9px] uppercase tracking-[0.08em] text-ink-faint">
      <span className="inline-flex items-center gap-1">
        <svg width="26" height="8" aria-hidden="true">
          <line x1="1" y1="4" x2="25" y2="4" className="stroke-pass" strokeWidth="1.6" />
        </svg>
        measured
      </span>
      <span className="inline-flex items-center gap-1">
        <svg width="22" height="8" aria-hidden="true">
          <line x1="1" y1="4" x2="21" y2="4" className="stroke-ink-muted" strokeWidth="1" strokeDasharray="3 2" />
        </svg>
        limit
      </span>
      <span className="inline-flex items-center gap-1">
        <svg width="18" height="10" aria-hidden="true">
          <defs>
            <pattern id="legend-overshoot" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="5" className="stroke-fail" strokeWidth="1.4" />
            </pattern>
          </defs>
          <rect x="1" y="1" width="16" height="8" fill="url(#legend-overshoot)" className="stroke-fail" strokeWidth="0.8" />
        </svg>
        1D exceeded
      </span>
      <span className="inline-flex items-center gap-1">
        <svg width="18" height="10" aria-hidden="true">
          <defs>
            <pattern id="legend-notmodelled" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
              <line x1="0" y1="0" x2="0" y2="6" className="stroke-line-strong" strokeWidth="1.2" />
            </pattern>
          </defs>
          <rect x="1" y="1" width="16" height="8" fill="url(#legend-notmodelled)" className="stroke-line-strong" strokeWidth="0.8" />
        </svg>
        not modelled
      </span>
      <span className="inline-flex items-center gap-1">
        <svg width="22" height="8" aria-hidden="true">
          <line x1="1" y1="4" x2="21" y2="4" className="stroke-unknown" strokeWidth="1" strokeDasharray="1 3" />
        </svg>
        unknown
      </span>
      <span className="inline-flex items-center gap-1">
        <svg width="22" height="8" aria-hidden="true">
          <line x1="1" y1="4" x2="21" y2="4" className="stroke-ink-dim" strokeWidth="1" strokeDasharray="5 2 1 2" />
        </svg>
        disputed
      </span>
    </div>
  );
}


