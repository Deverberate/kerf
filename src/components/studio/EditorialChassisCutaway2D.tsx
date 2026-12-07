import { useMemo } from "react";

import type { BuildState } from "@/core/generated/BuildState";
import type { Category } from "@/core/generated/Category";
import type { Component } from "@/core/generated/Component";
import type { BuildEvaluation } from "@/core/generated/BuildEvaluation";
import type { RuleEvaluation } from "@/core/generated/RuleEvaluation";
import { cx } from "@/lib/cx";
import { formatDelta } from "@/lib/format";

import type { CameraShotId } from "../bench/benchSpecimens";

export interface EditorialChassisCutaway2DProps {
  build: BuildState;
  evaluation: BuildEvaluation | null;
  partsById: Map<string, Component>;
  activeShot: CameraShotId;
  selectedRuleId: string | null;
  onSelectRule: (ruleId: string | null) => void;
  onSelectSlot?: (category: Category) => void;
}

function toneStroke(outcome: RuleEvaluation["outcome"] | undefined): string {
  switch (outcome) {
    case "INCOMPATIBLE":
      return "var(--color-fail)";
    case "COMPATIBLE_WITH_DISCLAIMERS":
      return "var(--color-warn)";
    case "INSUFFICIENT_DATA":
      return "var(--color-unknown)";
    case "COMPATIBLE":
      return "var(--color-pass)";
    default:
      return "var(--color-ink-faint)";
  }
}

function toneFill(outcome: RuleEvaluation["outcome"] | undefined): string {
  switch (outcome) {
    case "INCOMPATIBLE":
      return "var(--color-fail-surface)";
    case "COMPATIBLE_WITH_DISCLAIMERS":
      return "var(--color-warn-surface)";
    case "INSUFFICIENT_DATA":
      return "var(--color-unknown-surface)";
    case "COMPATIBLE":
      return "var(--color-pass-surface)";
    default:
      return "var(--color-surface-recessed)";
  }
}

/**
 * Borderless, editorial 2D side-cutaway chassis proof.
 *
 * Renders manufacturer-published bay limits and installed component envelopes
 * on a unified millimeter scale with smooth CSS transitions when parts swap
 * or Rust fixes are applied. Compatibility authority stays 100% in Rust/WASM.
 */
export function EditorialChassisCutaway2D({
  build,
  evaluation,
  partsById,
  activeShot,
  selectedRuleId,
  onSelectRule,
  onSelectSlot,
}: EditorialChassisCutaway2DProps) {
  const rulesById = useMemo(() => {
    const map = new Map<string, RuleEvaluation>();
    for (const r of evaluation?.rules ?? []) {
      map.set(r.rule_id, r);
    }
    return map;
  }, [evaluation]);

  const casePart = build.case ? partsById.get(build.case) ?? null : null;
  const gpuPart = build.gpu ? partsById.get(build.gpu) ?? null : null;
  const coolerPart = build.cooler ? partsById.get(build.cooler) ?? null : null;
  const psuPart = build.psu ? partsById.get(build.psu) ?? null : null;

  const gpuLenRule = rulesById.get("gpu_length");
  const gpuThickRule = rulesById.get("gpu_thickness");
  const coolerRule = rulesById.get("cooler_height");
  const psuRule = rulesById.get("psu_length");

  // Physical millimeter figures directly from Rust rule evidence (or catalog specs when no rule ran).
  const gpuLimitMm =
    gpuLenRule?.evidence?.limit ?? casePart?.specs.gpu_max_length_mm?.[0]?.value ?? 330;
  const gpuActualMm =
    gpuLenRule?.evidence?.actual ?? gpuPart?.specs.length_mm?.[0]?.value ?? 0;
  const gpuDeltaMm = gpuLenRule?.evidence?.delta ?? gpuActualMm - gpuLimitMm;

  const coolerLimitMm =
    coolerRule?.evidence?.limit ?? casePart?.specs.cooler_max_height_mm?.[0]?.value ?? 153;
  const coolerActualMm =
    coolerRule?.evidence?.actual ?? coolerPart?.specs.height_mm?.[0]?.value ?? 0;
  const coolerDeltaMm = coolerRule?.evidence?.delta ?? coolerActualMm - coolerLimitMm;

  const psuLimitMm =
    psuRule?.evidence?.limit ?? casePart?.specs.psu_max_length_mm?.[0]?.value ?? null;
  const psuActualMm =
    psuRule?.evidence?.actual ?? psuPart?.specs.length_mm?.[0]?.value ?? 0;
  const psuDeltaMm =
    psuRule?.evidence?.delta ?? (psuLimitMm != null ? psuActualMm - psuLimitMm : null);

  // Unified interior geometry in SVG coordinates (viewBox 0 0 880 480).
  const chassisX = 165;
  const chassisY = 92;
  const chassisW = 470;
  const chassisH = 274;
  const wallInset = 18;

  const bayX = chassisX + wallInset;
  const bayW = chassisW - wallInset * 2; // Represents gpuLimitMm
  const pxPerMm = bayW / Math.max(200, gpuLimitMm);

  // GPU bar geometry (bottom bay, mounted from rear PCIe wall on the left).
  const gpuY = chassisY + chassisH - 96;
  const gpuH = 66;
  const gpuFullPx = gpuPart ? Math.max(48, gpuActualMm * pxPerMm) : 0;
  const gpuInsidePx = Math.min(gpuFullPx, bayW);
  const gpuOverflowPx = Math.max(0, gpuFullPx - bayW);
  const gpuBreach = gpuLenRule?.outcome === "INCOMPATIBLE" && gpuOverflowPx > 0;
  const gpuClearancePx = Math.max(0, bayW - gpuFullPx);

  // Cooler zone (upper-left above motherboard).
  const coolerZoneX = bayX + 26;
  const coolerZoneY = chassisY + 26;
  const coolerZoneW = 148;
  const coolerZoneH = 114;
  const coolerFillRatio = Math.min(1.18, coolerActualMm / Math.max(60, coolerLimitMm));
  const coolerBarH = coolerPart ? Math.max(26, coolerZoneH * Math.min(1, coolerFillRatio)) : 0;
  const coolerOverflowH =
    coolerPart && coolerFillRatio > 1 ? (coolerFillRatio - 1) * coolerZoneH : 0;
  const coolerBreach = coolerRule?.outcome === "INCOMPATIBLE";

  // PSU zone (upper-right bay).
  const psuZoneW = 166;
  const psuZoneX = bayX + bayW - psuZoneW - 14;
  const psuZoneY = chassisY + 26;
  const psuZoneH = 104;
  const psuRefLimit = psuLimitMm ?? 140;
  const psuRatio = psuPart ? Math.min(1.22, psuActualMm / Math.max(80, psuRefLimit)) : 0;
  const psuBarW = psuPart ? Math.max(36, psuZoneW * Math.min(1, psuRatio)) : 0;
  const psuOverflowW =
    psuPart && psuLimitMm != null && psuRatio > 1 ? (psuRatio - 1) * psuZoneW : 0;
  const psuBreach = psuRule?.outcome === "INCOMPATIBLE";

  const gpuDimmed = activeShot !== "overview" && activeShot !== "gpu_bay";
  const coolerDimmed = activeShot !== "overview" && activeShot !== "cooler_bay";
  const psuDimmed = activeShot !== "overview" && activeShot !== "psu_bay";

  const smoothTransition = {
    transition: "all 520ms cubic-bezier(0.22, 1, 0.36, 1)",
  } as const;

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center px-6 pb-20 pt-20 sm:px-12">
      <svg
        viewBox="0 0 880 480"
        role="img"
        aria-label={`2D cutaway clearance blueprint for ${casePart?.model ?? "chassis"}`}
        className="h-full max-h-[500px] w-full max-w-[900px] select-none overflow-visible"
      >
        <defs>
          {/* Subtle architectural breach hatch pattern */}
          <pattern
            id="cutaway-breach-hatch"
            width="8"
            height="8"
            patternTransform="rotate(45 0 0)"
            patternUnits="userSpaceOnUse"
          >
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="8"
              stroke="var(--color-fail)"
              strokeWidth="2"
              strokeOpacity="0.45"
            />
          </pattern>

          {/* Soft floor shadow under chassis */}
          <radialGradient id="cutaway-floor-shadow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="var(--color-ink)" stopOpacity="0.16" />
            <stop offset="100%" stopColor="var(--color-ink)" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Soft Studio Floor Shadow */}
        <ellipse
          cx={chassisX + chassisW / 2}
          cy={chassisY + chassisH + 20}
          rx={chassisW * 0.54}
          ry={14}
          fill="url(#cutaway-floor-shadow)"
        />

        {/* CHASSIS OUTER SHELL — Clean Side Elevation Cutaway */}
        <g>
          {/* Rubber feet */}
          <rect
            x={chassisX + 26}
            y={chassisY + chassisH - 2}
            width={34}
            height={12}
            rx={3}
            fill="var(--color-ink)"
            fillOpacity="0.82"
          />
          <rect
            x={chassisX + chassisW - 60}
            y={chassisY + chassisH - 2}
            width={34}
            height={12}
            rx={3}
            fill="var(--color-ink)"
            fillOpacity="0.82"
          />

          {/* Outer aluminum/steel shell */}
          <rect
            x={chassisX}
            y={chassisY}
            width={chassisW}
            height={chassisH}
            rx={10}
            fill="var(--color-surface-recessed)"
            stroke="var(--color-ink)"
            strokeOpacity="0.22"
            strokeWidth="1.5"
          />

          {/* Top panel subtle vent line */}
          <line
            x1={chassisX + 36}
            y1={chassisY + 8}
            x2={chassisX + chassisW - 36}
            y2={chassisY + 8}
            stroke="var(--color-ink)"
            strokeOpacity="0.18"
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray="18 10"
          />

          {/* Interior cavity */}
          <rect
            x={bayX}
            y={chassisY + 18}
            width={bayW}
            height={chassisH - 36}
            rx={4}
            fill="var(--color-surface-panel)"
            stroke="var(--color-line-strong)"
            strokeWidth="1"
          />

          {/* Subtle motherboard tray reference outline (positioned above GPU bay) */}
          <rect
            x={bayX + 12}
            y={chassisY + 22}
            width={182}
            height={146}
            rx={3}
            fill="none"
            stroke="var(--color-line)"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          <text
            x={bayX + 20}
            y={chassisY + 158}
            fill="var(--color-ink-dim)"
            fontSize="9.5"
            fontWeight="600"
            fontFamily="var(--font-mono)"
            letterSpacing="0.1em"
          >
            MOTHERBOARD TRAY
          </text>

          {/* Front Chassis Wall Limit Hairline (Right edge of GPU bay) */}
          <line
            x1={bayX + bayW}
            y1={chassisY - 12}
            x2={bayX + bayW}
            y2={chassisY + chassisH + 14}
            stroke={gpuBreach ? "var(--color-fail)" : "var(--color-line-strong)"}
            strokeWidth={gpuBreach ? "1.5" : "1"}
            strokeDasharray="4 4"
            style={smoothTransition}
          />
          <text
            x={bayX + bayW}
            y={chassisY - 18}
            textAnchor="middle"
            fill={gpuBreach ? "var(--color-fail)" : "var(--color-ink-faint)"}
            fontSize="9.5"
            fontFamily="var(--font-mono)"
            letterSpacing="0.1em"
          >
            FRONT WALL · {gpuLimitMm} MM MAX
          </text>
        </g>

        {/* 1. CPU COOLER BAY (UPPER LEFT) */}
        <g
          role="button"
          tabIndex={0}
          aria-label={`CPU Cooler bay: ${coolerPart?.model ?? "Empty"}`}
          onClick={() => {
            onSelectRule(selectedRuleId === "cooler_height" ? null : "cooler_height");
            onSelectSlot?.("cooler");
          }}
          style={{
            ...smoothTransition,
            opacity: coolerDimmed ? 0.24 : 1,
            cursor: "pointer",
          }}
        >
          {/* Active cooler ceiling frame */}
          <rect
            x={coolerZoneX}
            y={coolerZoneY}
            width={coolerZoneW}
            height={coolerZoneH}
            rx={4}
            fill="none"
            stroke={toneStroke(coolerRule?.outcome)}
            strokeOpacity="0.4"
            strokeWidth="1"
            strokeDasharray="4 3"
          />

          {/* Installed cooler silhouette */}
          {coolerPart ? (
            <g style={smoothTransition}>
              <rect
                x={coolerZoneX + 18}
                y={coolerZoneY + coolerZoneH - coolerBarH}
                width={coolerZoneW - 36}
                height={coolerBarH}
                rx={4}
                fill={toneFill(coolerRule?.outcome)}
                stroke={toneStroke(coolerRule?.outcome)}
                strokeWidth={selectedRuleId === "cooler_height" ? "2" : "1.25"}
                style={smoothTransition}
              />
              {/* Subtle fin stack lines */}
              {[0.25, 0.5, 0.75].map((f) => (
                <line
                  key={f}
                  x1={coolerZoneX + 26}
                  y1={coolerZoneY + coolerZoneH - coolerBarH * f}
                  x2={coolerZoneX + coolerZoneW - 26}
                  y2={coolerZoneY + coolerZoneH - coolerBarH * f}
                  stroke={toneStroke(coolerRule?.outcome)}
                  strokeOpacity="0.3"
                  strokeWidth="1"
                />
              ))}
              <text
                x={coolerZoneX + coolerZoneW / 2}
                y={coolerZoneY + coolerZoneH - coolerBarH / 2 + 4}
                textAnchor="middle"
                fill="var(--color-ink)"
                fontSize="10"
                fontWeight="600"
                fontFamily="var(--font-mono)"
              >
                CPU COOLER
              </text>
              {coolerBreach && coolerOverflowH > 0 ? (
                <rect
                  x={coolerZoneX + 18}
                  y={coolerZoneY - coolerOverflowH}
                  width={coolerZoneW - 36}
                  height={coolerOverflowH}
                  rx={2}
                  fill="url(#cutaway-breach-hatch)"
                  stroke="var(--color-fail)"
                  strokeWidth="1.25"
                />
              ) : null}
            </g>
          ) : null}

          {/* Cooler callout on left margin */}
          <g style={smoothTransition}>
            <line
              x1={chassisX - 18}
              y1={coolerZoneY + coolerZoneH / 2}
              x2={coolerZoneX + 12}
              y2={coolerZoneY + coolerZoneH / 2}
              stroke={toneStroke(coolerRule?.outcome)}
              strokeOpacity="0.55"
              strokeWidth="1"
            />
            <circle
              cx={coolerZoneX + 12}
              cy={coolerZoneY + coolerZoneH / 2}
              r={3}
              fill={toneStroke(coolerRule?.outcome)}
            />
            <text
              x={chassisX - 24}
              y={coolerZoneY + coolerZoneH / 2 - 6}
              textAnchor="end"
              fill="var(--color-ink-faint)"
              fontSize="9"
              fontFamily="var(--font-mono)"
              letterSpacing="0.12em"
            >
              COOLER CEILING
            </text>
            <text
              x={chassisX - 24}
              y={coolerZoneY + coolerZoneH / 2 + 10}
              textAnchor="end"
              fill={coolerBreach ? "var(--color-fail)" : "var(--color-ink)"}
              fontSize="11.5"
              fontWeight="600"
              fontFamily="var(--font-mono)"
            >
              {coolerActualMm} / {coolerLimitMm} mm
            </text>
            <text
              x={chassisX - 24}
              y={coolerZoneY + coolerZoneH / 2 + 24}
              textAnchor="end"
              fill={toneStroke(coolerRule?.outcome)}
              fontSize="9.5"
              fontFamily="var(--font-mono)"
            >
              {formatDelta("mm", coolerDeltaMm)}
            </text>
          </g>
        </g>

        {/* 2. PSU BAY (UPPER RIGHT) */}
        <g
          role="button"
          tabIndex={0}
          aria-label={`PSU bay: ${psuPart?.model ?? "Empty"}`}
          onClick={() => {
            onSelectRule(selectedRuleId === "psu_length" ? null : "psu_length");
            onSelectSlot?.("psu");
          }}
          style={{
            ...smoothTransition,
            opacity: psuDimmed ? 0.24 : 1,
            cursor: "pointer",
          }}
        >
          {/* Bay limit outline */}
          <rect
            x={psuZoneX}
            y={psuZoneY}
            width={psuZoneW}
            height={psuZoneH}
            rx={4}
            fill="none"
            stroke={toneStroke(psuRule?.outcome)}
            strokeOpacity="0.4"
            strokeWidth="1"
            strokeDasharray="4 3"
          />

          {/* Installed PSU silhouette */}
          {psuPart ? (
            <g style={smoothTransition}>
              <rect
                x={psuZoneX + 4}
                y={psuZoneY + 14}
                width={psuBarW - 4}
                height={psuZoneH - 28}
                rx={4}
                fill={toneFill(psuRule?.outcome)}
                stroke={toneStroke(psuRule?.outcome)}
                strokeWidth={selectedRuleId === "psu_length" ? "2" : "1.25"}
                style={smoothTransition}
              />
              {/* Subtle fan circle */}
              <circle
                cx={psuZoneX + Math.min(psuBarW * 0.5, psuZoneW * 0.48)}
                cy={psuZoneY + psuZoneH / 2}
                r={20}
                fill="none"
                stroke={toneStroke(psuRule?.outcome)}
                strokeOpacity="0.38"
                strokeWidth="1.25"
              />
              <text
                x={psuZoneX + Math.min(psuBarW * 0.5, psuZoneW * 0.48)}
                y={psuZoneY + psuZoneH / 2 + 4}
                textAnchor="middle"
                fill="var(--color-ink)"
                fontSize="10"
                fontWeight="600"
                fontFamily="var(--font-mono)"
              >
                PSU
              </text>
              {psuBreach && psuOverflowW > 0 ? (
                <rect
                  x={psuZoneX + psuZoneW}
                  y={psuZoneY + 14}
                  width={psuOverflowW}
                  height={psuZoneH - 28}
                  rx={2}
                  fill="url(#cutaway-breach-hatch)"
                  stroke="var(--color-fail)"
                  strokeWidth="1.25"
                />
              ) : null}
            </g>
          ) : null}

          {/* PSU Callout on right margin */}
          <g style={smoothTransition}>
            <line
              x1={psuZoneX + psuZoneW - 6}
              y1={psuZoneY + psuZoneH / 2}
              x2={chassisX + chassisW + 26}
              y2={psuZoneY + psuZoneH / 2}
              stroke={toneStroke(psuRule?.outcome)}
              strokeOpacity="0.55"
              strokeWidth="1"
            />
            <circle
              cx={psuZoneX + psuZoneW - 6}
              cy={psuZoneY + psuZoneH / 2}
              r={3}
              fill={toneStroke(psuRule?.outcome)}
            />
            <text
              x={chassisX + chassisW + 32}
              y={psuZoneY + psuZoneH / 2 - 6}
              textAnchor="start"
              fill="var(--color-ink-faint)"
              fontSize="9"
              fontFamily="var(--font-mono)"
              letterSpacing="0.12em"
            >
              PSU BAY
            </text>
            <text
              x={chassisX + chassisW + 32}
              y={psuZoneY + psuZoneH / 2 + 10}
              textAnchor="start"
              fill={psuBreach ? "var(--color-fail)" : "var(--color-ink)"}
              fontSize="11.5"
              fontWeight="600"
              fontFamily="var(--font-mono)"
            >
              {psuLimitMm != null ? `${psuActualMm} / ${psuLimitMm} mm` : `${psuActualMm} mm · ?`}
            </text>
            <text
              x={chassisX + chassisW + 32}
              y={psuZoneY + psuZoneH / 2 + 24}
              textAnchor="start"
              fill={toneStroke(psuRule?.outcome)}
              fontSize="9.5"
              fontFamily="var(--font-mono)"
            >
              {psuDeltaMm != null ? formatDelta("mm", psuDeltaMm) : "Limit unpublished"}
            </text>
          </g>
        </g>

        {/* 3. GPU BAY (LOWER FULL-SPAN HERO PROOF) */}
        <g
          role="button"
          tabIndex={0}
          aria-label={`GPU bay: ${gpuPart?.model ?? "Empty"}`}
          onClick={() => {
            onSelectRule(selectedRuleId === "gpu_length" ? null : "gpu_length");
            onSelectSlot?.("gpu");
          }}
          style={{
            ...smoothTransition,
            opacity: gpuDimmed ? 0.24 : 1,
            cursor: "pointer",
          }}
        >
          {/* GPU bay envelope outline */}
          <rect
            x={bayX}
            y={gpuY - 8}
            width={bayW}
            height={gpuH + 16}
            rx={4}
            fill="none"
            stroke={gpuBreach ? "var(--color-fail)" : "var(--color-line-strong)"}
            strokeOpacity="0.45"
            strokeWidth="1"
            strokeDasharray="4 3"
          />

          {/* Installed GPU Body (smoothly slides/resizes on swap!) */}
          {gpuPart ? (
            <g style={smoothTransition}>
              {/* Rear PCIe I/O bracket */}
              <rect
                x={bayX - 6}
                y={gpuY + 4}
                width={6}
                height={gpuH - 8}
                rx={1}
                fill="var(--color-ink)"
                fillOpacity="0.55"
              />

              {/* Main card body inside the chassis bay — matte anodized charcoal in both themes */}
              <rect
                x={bayX}
                y={gpuY}
                width={gpuInsidePx}
                height={gpuH}
                rx={5}
                fill={gpuBreach ? "var(--color-fail-surface)" : "#1e232a"}
                stroke={gpuBreach ? "var(--color-fail)" : "#3c4450"}
                strokeWidth={selectedRuleId === "gpu_length" ? "2" : "1.25"}
                style={smoothTransition}
              />

              {/* Anodized top accent strip along GPU shroud */}
              <line
                x1={bayX + 18}
                y1={gpuY + 12}
                x2={bayX + Math.max(24, gpuInsidePx - 18)}
                y2={gpuY + 12}
                stroke={gpuBreach ? "var(--color-fail)" : "var(--color-accent)"}
                strokeWidth="2.5"
                strokeLinecap="round"
                style={smoothTransition}
              />

              {/* Card label etched inside GPU shroud */}
              <text
                x={bayX + 18}
                y={gpuY + 41}
                fill={gpuBreach ? "var(--color-fail)" : "#edf1f5"}
                fontSize="11"
                fontWeight="500"
                fontFamily="var(--font-mono)"
                letterSpacing="0.04em"
              >
                {gpuPart.model.length > 34 ? `${gpuPart.model.slice(0, 34)}…` : gpuPart.model}
              </text>

              {/* VISIBLE BREACH OVERHANG PAST FRONT WALL */}
              {gpuBreach && gpuOverflowPx > 0 ? (
                <g style={smoothTransition}>
                  <rect
                    x={bayX + bayW}
                    y={gpuY}
                    width={Math.max(14, gpuOverflowPx)}
                    height={gpuH}
                    rx={2}
                    fill="url(#cutaway-breach-hatch)"
                    stroke="var(--color-fail)"
                    strokeWidth="1.75"
                  />
                  {/* Breach badge pointing directly at overhang */}
                  <line
                    x1={bayX + bayW + Math.max(14, gpuOverflowPx) + 4}
                    y1={gpuY + gpuH / 2}
                    x2={bayX + bayW + Math.max(14, gpuOverflowPx) + 28}
                    y2={gpuY + gpuH / 2}
                    stroke="var(--color-fail)"
                    strokeWidth="1.25"
                  />
                  <text
                    x={bayX + bayW + Math.max(14, gpuOverflowPx) + 34}
                    y={gpuY + gpuH / 2 - 4}
                    fill="var(--color-fail)"
                    fontSize="11.5"
                    fontWeight="600"
                    fontFamily="var(--font-mono)"
                  >
                    {formatDelta("mm", gpuDeltaMm)} BREACH
                  </text>
                  <text
                    x={bayX + bayW + Math.max(14, gpuOverflowPx) + 34}
                    y={gpuY + gpuH / 2 + 12}
                    fill="var(--color-ink-dim)"
                    fontSize="9.5"
                    fontFamily="var(--font-mono)"
                  >
                    {gpuActualMm} / {gpuLimitMm} mm
                  </text>
                </g>
              ) : gpuClearancePx > 6 ? (
                /* Clean clearance gap highlight when it fits */
                <g style={smoothTransition}>
                  <rect
                    x={bayX + gpuInsidePx}
                    y={gpuY + 6}
                    width={gpuClearancePx}
                    height={gpuH - 12}
                    fill="var(--color-pass)"
                    fillOpacity="0.14"
                  />
                  <line
                    x1={bayX + gpuInsidePx + gpuClearancePx / 2}
                    y1={gpuY + gpuH / 2}
                    x2={chassisX + chassisW + 26}
                    y2={gpuY + gpuH / 2}
                    stroke="var(--color-pass)"
                    strokeOpacity="0.65"
                    strokeWidth="1"
                  />
                  <text
                    x={chassisX + chassisW + 32}
                    y={gpuY + gpuH / 2 - 4}
                    fill="var(--color-pass)"
                    fontSize="11"
                    fontWeight="600"
                    fontFamily="var(--font-mono)"
                  >
                    {Math.abs(gpuDeltaMm).toFixed(0)} mm CLEAR
                  </text>
                  <text
                    x={chassisX + chassisW + 32}
                    y={gpuY + gpuH / 2 + 11}
                    fill="var(--color-ink-faint)"
                    fontSize="9.5"
                    fontFamily="var(--font-mono)"
                  >
                    {gpuActualMm} / {gpuLimitMm} mm
                  </text>
                </g>
              ) : null}
            </g>
          ) : null}

          {/* Bottom Caliper Dimension Line for GPU Length */}
          <g style={smoothTransition}>
            <line
              x1={bayX}
              y1={chassisY + chassisH + 44}
              x2={bayX + Math.max(gpuFullPx, bayW)}
              y2={chassisY + chassisH + 44}
              stroke={gpuBreach ? "var(--color-fail)" : "var(--color-ink)"}
              strokeOpacity="0.55"
              strokeWidth="1"
            />
            <line
              x1={bayX}
              y1={chassisY + chassisH + 38}
              x2={bayX}
              y2={chassisY + chassisH + 50}
              stroke={gpuBreach ? "var(--color-fail)" : "var(--color-ink)"}
              strokeOpacity="0.55"
              strokeWidth="1"
            />
            <line
              x1={bayX + gpuFullPx}
              y1={chassisY + chassisH + 38}
              x2={bayX + gpuFullPx}
              y2={chassisY + chassisH + 50}
              stroke={gpuBreach ? "var(--color-fail)" : "var(--color-ink)"}
              strokeWidth="1.5"
            />
            <text
              x={bayX + bayW / 2}
              y={chassisY + chassisH + 64}
              textAnchor="middle"
              fill={gpuBreach ? "var(--color-fail)" : "var(--color-ink-dim)"}
              fontSize="10.5"
              fontFamily="var(--font-mono)"
              letterSpacing="0.06em"
            >
              GPU LENGTH · {gpuActualMm} MM ACTUAL / {gpuLimitMm} MM LIMIT
              {gpuThickRule?.evidence
                ? ` · THICKNESS ${gpuThickRule.evidence.actual}/${gpuThickRule.evidence.limit} MM`
                : ""}
            </text>
          </g>
        </g>
      </svg>

      {/* Quiet Editorial Provenance Footnote */}
      <p className={cx("mt-2 font-mono text-[10px] tracking-[0.08em] text-ink-faint")}>
        Proportional side elevation · Manufacturer published clearances · Verified live by Rust WASM
      </p>
    </div>
  );
}
