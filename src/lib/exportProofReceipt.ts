import type { BuildEvaluation } from "@/core/generated/BuildEvaluation";
import type { BuildState } from "@/core/generated/BuildState";
import type { Component } from "@/core/generated/Component";
import { ruleTitle, VERDICT_PRESENTATION } from "@/components/ui";
import { formatDelta, formatInr, formatQuantity } from "@/lib/format";
import { SLOT_METADATA } from "@/components/bench/benchSpecimens";

function verdictAccentHex(verdict: BuildEvaluation["verdict"]): { fg: string; bg: string } {
  switch (verdict) {
    case "COMPATIBLE":
      return { fg: "#34d399", bg: "rgba(52, 211, 153, 0.14)" };
    case "COMPATIBLE_WITH_DISCLAIMERS":
      return { fg: "#f59e0b", bg: "rgba(245, 158, 11, 0.14)" };
    case "INCOMPATIBLE":
      return { fg: "#f87171", bg: "rgba(248, 113, 113, 0.16)" };
    case "INSUFFICIENT_DATA":
      return { fg: "#94a3b8", bg: "rgba(148, 163, 184, 0.16)" };
  }
}

/**
 * Generates and downloads an architectural PNG Proof Receipt containing only
 * Rust/WASM-verified verdicts, installed parts, and signed millimeter deltas.
 */
export function exportProofReceiptPng({
  build,
  evaluation,
  partsById,
}: {
  build: BuildState;
  evaluation: BuildEvaluation;
  partsById: Map<string, Component>;
}): void {
  if (typeof document === "undefined") return;

  const W = 1080;
  const H = 1360;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // Matte obsidian editorial paper
  ctx.fillStyle = "#0e1014";
  ctx.fillRect(0, 0, W, H);

  // Subtle architectural outer hairline
  ctx.strokeStyle = "rgba(255,255,255,0.1)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(36, 36, W - 72, H - 72);

  const padX = 76;
  const rightX = W - 76;
  let y = 96;

  // Header eyebrow
  ctx.fillStyle = "#e58f3c";
  ctx.font = "600 14px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("RIGFIT  ·  RUST WASM COMPATIBILITY PROOF", padX, y);

  ctx.fillStyle = "#7c8594";
  ctx.textAlign = "right";
  ctx.fillText("rigfit.embarko.app", rightX, y);
  ctx.textAlign = "left";

  // Verdict block
  y += 58;
  const verdictMeta = VERDICT_PRESENTATION[evaluation.verdict];
  const accent = verdictAccentHex(evaluation.verdict);

  ctx.fillStyle = "#f4f4f5";
  ctx.font = "600 44px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
  ctx.fillText(verdictMeta.label, padX, y);

  // Verdict badge pill on right
  const badgeText = `${evaluation.rules.length} RULES CHECKED`;
  ctx.font = "600 13px ui-monospace, SFMono-Regular, Menlo, monospace";
  const badgeW = ctx.measureText(badgeText).width + 32;
  ctx.fillStyle = accent.bg;
  ctx.beginPath();
  ctx.roundRect(rightX - badgeW, y - 30, badgeW, 34, 17);
  ctx.fill();
  ctx.fillStyle = accent.fg;
  ctx.textAlign = "center";
  ctx.fillText(badgeText, rightX - badgeW / 2, y - 9);
  ctx.textAlign = "left";

  // Divider
  y += 32;
  ctx.strokeStyle = "rgba(255,255,255,0.1)";
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(rightX, y);
  ctx.stroke();

  // Section 01: Installed Parts
  y += 42;
  ctx.fillStyle = "#7c8594";
  ctx.font = "600 12px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("01  ·  INSTALLED HARDWARE", padX, y);

  y += 28;
  for (const meta of SLOT_METADATA) {
    const id = build[meta.category];
    const part = id ? partsById.get(id) ?? null : null;

    ctx.fillStyle = "#7c8594";
    ctx.font = "500 12px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(meta.label.toUpperCase(), padX, y + 14);

    ctx.fillStyle = part ? "#f4f4f5" : "#525866";
    ctx.font = "500 18px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
    const name = part ? `${part.brand} ${part.model}` : "Not installed";
    ctx.fillText(name.length > 48 ? `${name.slice(0, 48)}…` : name, padX + 150, y + 15);

    if (part?.price_inr?.value != null) {
      ctx.fillStyle = "#a1a9b8";
      ctx.font = "500 15px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.textAlign = "right";
      ctx.fillText(formatInr(part.price_inr.value), rightX, y + 15);
      ctx.textAlign = "left";
    }

    y += 42;
    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.beginPath();
    ctx.moveTo(padX, y - 10);
    ctx.lineTo(rightX, y - 10);
    ctx.stroke();
  }

  // Section 02: Measured Proof Evidence (failing/insufficient first, then key spatial rules)
  y += 28;
  ctx.fillStyle = "#7c8594";
  ctx.font = "600 12px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("02  ·  ENGINE-COMPUTED EVIDENCE", padX, y);

  const sortedRules = [...evaluation.rules].sort((a, b) => {
    const rank = (o: string) =>
      o === "INCOMPATIBLE" ? 0 : o === "INSUFFICIENT_DATA" ? 1 : o === "COMPATIBLE_WITH_DISCLAIMERS" ? 2 : 3;
    return rank(a.outcome) - rank(b.outcome);
  });

  const shownRules = sortedRules.slice(0, 7);
  y += 30;
  for (const rule of shownRules) {
    const rAccent = verdictAccentHex(rule.outcome);
    ctx.fillStyle = rAccent.fg;
    ctx.beginPath();
    ctx.arc(padX + 5, y + 8, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#f4f4f5";
    ctx.font = "600 15px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
    ctx.fillText(ruleTitle(rule.rule_id), padX + 22, y + 13);

    if (rule.evidence) {
      const readout = `${formatQuantity(rule.evidence.unit, rule.evidence.actual)} / ${formatQuantity(rule.evidence.unit, rule.evidence.limit)} (${formatDelta(rule.evidence.unit, rule.evidence.delta)})`;
      ctx.fillStyle = rAccent.fg;
      ctx.font = "600 13px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.textAlign = "right";
      ctx.fillText(readout, rightX, y + 13);
      ctx.textAlign = "left";
    } else {
      ctx.fillStyle = rAccent.fg;
      ctx.font = "600 12px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.textAlign = "right";
      ctx.fillText(rule.outcome.replace(/_/g, " "), rightX, y + 13);
      ctx.textAlign = "left";
    }

    const msg = rule.findings[0]?.message ?? "";
    if (msg) {
      ctx.fillStyle = "#949eae";
      ctx.font = "400 13px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
      ctx.fillText(msg.length > 86 ? `${msg.slice(0, 86)}…` : msg, padX + 22, y + 34);
    }

    y += 56;
  }

  // Totals Footer
  const footerY = H - 155;
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.beginPath();
  ctx.moveTo(padX, footerY);
  ctx.lineTo(rightX, footerY);
  ctx.stroke();

  ctx.fillStyle = "#7c8594";
  ctx.font = "500 13px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(
    `INDICATIVE TOTAL  ·  EST. LOAD ${Math.round(evaluation.totals.load_w)} W`,
    padX,
    footerY + 42,
  );

  ctx.fillStyle = "#f4f4f5";
  ctx.font = "600 30px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textAlign = "right";
  ctx.fillText(formatInr(evaluation.totals.price_inr), rightX, footerY + 46);
  ctx.textAlign = "left";

  ctx.fillStyle = "#5f6877";
  ctx.font = "400 12px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(
    "Computed locally in Rust/WASM from manufacturer-published clearances. No fabricated specs.",
    padX,
    footerY + 86,
  );

  // Trigger download
  const caseSlug = (build.case ?? "build").replace(/^case-/, "");
  const verdictSlug = evaluation.verdict.toLowerCase();
  const link = document.createElement("a");
  link.download = `rigfit-proof-${caseSlug}-${verdictSlug}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}
