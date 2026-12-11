import type { ClearanceEvaluation } from "./clearanceMath";
import { effectiveBaseDimensions } from "./fitMath";
import { drawQrToCanvas } from "./qrCode";
import type { DeskFitReport, DeskItem, DeskSpec, RenderStyle } from "./types";
import { formatLen, type LengthUnit } from "./units";

export interface PlanSheetExportOptions {
  srcCanvas: HTMLCanvasElement;
  desk: DeskSpec;
  items: readonly DeskItem[];
  fitReport: DeskFitReport;
  clearanceReport: ClearanceEvaluation;
  renderStyle: RenderStyle;
  lightingLabel: string;
  unit: LengthUnit;
  shareUrl: string;
}

/** Ellipsize a single text line so it can never run under the QR block. */
function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 4 && ctx.measureText(`${cut}…`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return `${cut.trimEnd()}…`;
}

/**
 * Generates and downloads a 1920x1080 architectural Plan Sheet PNG containing:
 * - Hero 3D render
 * - Scaled 2D top-down plan schematic with rotated footprints & fit indicators
 * - Dimensioned item inventory list + knee clearance summary
 * - Live URL + deterministic scannable QR code
 */
export function exportPlanSheetPng(opts: PlanSheetExportOptions): void {
  const {
    srcCanvas,
    desk,
    items,
    fitReport,
    clearanceReport,
    renderStyle,
    lightingLabel,
    unit,
    shareUrl,
  } = opts;

  const width = 1920;
  const height = 1080;
  const out = document.createElement("canvas");
  out.width = width;
  out.height = height;
  const ctx = out.getContext("2d");
  if (!ctx) return;

  const isBp = renderStyle === "blueprint";
  ctx.fillStyle = isBp ? "#061836" : "#080b11";
  ctx.fillRect(0, 0, width, height);

  // Outer drafting border
  ctx.strokeStyle = isBp ? "rgba(125,211,252,0.35)" : "rgba(255,255,255,0.14)";
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, width - 48, height - 48);

  // Header strip
  ctx.fillStyle = "#edf1f5";
  ctx.font = "700 30px Georgia, serif";
  ctx.fillText("DESKSPACE · PLAN SHEET", 52, 74);

  ctx.fillStyle = "#9fb0c4";
  ctx.font = "500 18px ui-monospace, Menlo, monospace";
  ctx.fillText(
    `Desk ${formatLen(desk.widthCm, unit)} W × ${formatLen(desk.depthCm, unit)} D × ${formatLen(desk.heightCm, unit)} H · ${items.length} items · ${fitReport.freeAreaPct}% free`,
    52,
    106,
  );

  const totalIssues = fitReport.issueCount + clearanceReport.conflictCount;
  ctx.textAlign = "right";
  ctx.fillStyle = totalIssues === 0 ? "#5ec79a" : "#e58f3c";
  ctx.font = "700 18px ui-monospace, Menlo, monospace";
  ctx.fillText(
    `${renderStyle.toUpperCase()} · ${lightingLabel.toUpperCase()} · ${
      totalIssues === 0 ? "VERIFIED FIT" : `${totalIssues} ISSUE${totalIssues === 1 ? "" : "S"}`
    }`,
    width - 52,
    82,
  );
  ctx.textAlign = "left";

  // Left: Hero 3D Viewport Frame
  const heroX = 52;
  const heroY = 132;
  const heroW = 1130;
  const heroH = 660;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(heroX, heroY, heroW, heroH, 14);
  ctx.clip();

  ctx.fillStyle = isBp ? "#071b3b" : "#070a10";
  ctx.fillRect(heroX, heroY, heroW, heroH);

  const srcAspect = srcCanvas.width / Math.max(1, srcCanvas.height);
  const dstAspect = heroW / heroH;
  let dw = heroW;
  let dh = heroH;
  let dx = heroX;
  let dy = heroY;
  if (srcAspect < 1.15) {
    // Letterbox narrow/portrait captures cleanly so top monitors & chairs never crop.
    const containScale = Math.min(heroW / Math.max(1, srcCanvas.width), heroH / Math.max(1, srcCanvas.height));
    dw = srcCanvas.width * containScale;
    dh = srcCanvas.height * containScale;
    dx = heroX + (heroW - dw) * 0.5;
    dy = heroY + (heroH - dh) * 0.5;
  } else if (srcAspect > dstAspect) {
    dh = heroH;
    dw = heroH * srcAspect;
    dx = heroX - (dw - heroW) / 2;
  } else {
    dw = heroW;
    dh = heroW / srcAspect;
    dy = heroY - (dh - heroH) / 2;
  }

  ctx.drawImage(srcCanvas, dx, dy, dw, dh);
  ctx.restore();

  ctx.strokeStyle = isBp ? "rgba(56,189,248,0.45)" : "rgba(255,255,255,0.16)";
  ctx.strokeRect(heroX, heroY, heroW, heroH);

  // Right Top: Scaled 2D Top-Down Plan Diagram
  const planX = 1208;
  const planY = 132;
  const planW = 660;
  const planH = 420;
  ctx.fillStyle = isBp ? "#082047" : "#0e131c";
  ctx.fillRect(planX, planY, planW, planH);
  ctx.strokeStyle = isBp ? "rgba(56,189,248,0.45)" : "rgba(255,255,255,0.16)";
  ctx.strokeRect(planX, planY, planW, planH);

  ctx.fillStyle = "#7dd3fc";
  ctx.font = "600 13px ui-monospace, Menlo, monospace";
  ctx.fillText("2D TOP-DOWN SCHEMATIC PLAN (SCALED)", planX + 18, planY + 26);

  const pad = 48;
  const availW = planW - pad * 2;
  const availH = planH - pad * 2 - 20;

  // Fit the schematic to every footprint (chair, side wing, pedestal), not just
  // the desk slab, so nothing clips at the panel edges.
  let minX = -desk.widthCm / 2;
  let maxX = desk.widthCm / 2;
  let minZ = -desk.depthCm / 2;
  let maxZ = desk.depthCm / 2;
  const footprints = items.map((item) => {
    const { w, d } = effectiveBaseDimensions(item);
    const rad = (item.rotationDeg * Math.PI) / 180;
    const hx = Math.abs((w / 2) * Math.cos(rad)) + Math.abs((d / 2) * Math.sin(rad));
    const hz = Math.abs((w / 2) * Math.sin(rad)) + Math.abs((d / 2) * Math.cos(rad));
    minX = Math.min(minX, item.xCm - hx);
    maxX = Math.max(maxX, item.xCm + hx);
    minZ = Math.min(minZ, item.zCm - hz);
    maxZ = Math.max(maxZ, item.zCm + hz);
    return { item, w, d };
  });

  const spanX = Math.max(40, maxX - minX);
  const spanZ = Math.max(40, maxZ - minZ);
  const scale = Math.min(availW / spanX, availH / spanZ);
  const deskPxW = desk.widthCm * scale;
  const deskPxD = desk.depthCm * scale;
  const deskOx = planX + planW / 2 - ((minX + maxX) / 2) * scale - deskPxW / 2;
  const deskOy =
    planY + 40 + availH / 2 - ((minZ + maxZ) / 2) * scale - deskPxD / 2;

  ctx.fillStyle = isBp ? "rgba(19, 59, 118, 0.72)" : "rgba(255, 255, 255, 0.06)";
  ctx.fillRect(deskOx, deskOy, deskPxW, deskPxD);
  ctx.strokeStyle = "#e58f3c";
  ctx.lineWidth = 2;
  ctx.strokeRect(deskOx, deskOy, deskPxW, deskPxD);

  // Width / Depth dimension tags on schematic
  ctx.fillStyle = "#fbbf77";
  ctx.font = "600 12px ui-monospace, Menlo, monospace";
  ctx.textAlign = "center";
  ctx.fillText(formatLen(desk.widthCm, unit), deskOx + deskPxW / 2, deskOy - 10);
  ctx.textAlign = "left";
  ctx.fillText(formatLen(desk.depthCm, unit), deskOx + deskPxW + 8, deskOy + deskPxD / 2 + 4);

  // Draw items in scaled schematic
  for (const { item, w, d } of footprints) {
    const st = fitReport.items[item.id];
    const clr = clearanceReport.items[item.id];
    const hasWarn = (st && !st.fits) || Boolean(clr?.hasConflict);

    const cx = deskOx + (desk.widthCm / 2 + item.xCm) * scale;
    const cy = deskOy + (desk.depthCm / 2 + item.zCm) * scale;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((item.rotationDeg * Math.PI) / 180);
    const iw = Math.max(4, w * scale);
    const id = Math.max(4, d * scale);
    ctx.fillStyle = hasWarn ? "rgba(235,115,102,0.34)" : "rgba(94,199,154,0.22)";
    ctx.fillRect(-iw / 2, -id / 2, iw, id);
    ctx.strokeStyle = hasWarn ? "#eb7366" : item.placement === "under_desk" ? "#38bdf8" : "#93c5fd";
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-iw / 2, -id / 2, iw, id);
    ctx.restore();
  }

  // Right Bottom: Item Inventory List
  const listX = 1208;
  const listY = 574;
  const listW = 660;
  const listH = 448;
  ctx.fillStyle = isBp ? "#082047" : "#0e131c";
  ctx.fillRect(listX, listY, listW, listH);
  ctx.strokeStyle = isBp ? "rgba(56,189,248,0.45)" : "rgba(255,255,255,0.16)";
  ctx.strokeRect(listX, listY, listW, listH);

  ctx.fillStyle = "#e58f3c";
  ctx.font = "600 13px ui-monospace, Menlo, monospace";
  ctx.fillText("ITEM INVENTORY & CLEARANCE AUDIT", listX + 18, listY + 26);

  const visibleItems = items.slice(0, 12);
  let rowY = listY + 54;
  for (const item of visibleItems) {
    const st = fitReport.items[item.id];
    const clr = clearanceReport.items[item.id];
    const ok = (!st || st.fits) && !clr?.hasConflict;

    ctx.fillStyle = ok ? "#5ec79a" : "#eb7366";
    ctx.beginPath();
    ctx.arc(listX + 24, rowY - 4, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#edf1f5";
    ctx.font = "600 14px system-ui, sans-serif";
    ctx.fillText(item.label.slice(0, 26), listX + 38, rowY);

    ctx.fillStyle = "#9fb0c4";
    ctx.textAlign = "right";
    ctx.font = "500 13px ui-monospace, Menlo, monospace";
    ctx.fillText(
      `${formatLen(item.widthCm, unit, false)}×${formatLen(item.depthCm, unit, false)}×${formatLen(item.heightCm, unit)}`,
      listX + listW - 18,
      rowY,
    );
    ctx.textAlign = "left";
    rowY += 28;
  }
  if (items.length > 12) {
    ctx.fillStyle = "#64748b";
    ctx.font = "500 12px ui-monospace, Menlo, monospace";
    ctx.fillText(`+ ${items.length - 12} more items in layout`, listX + 38, rowY);
  }

  // Bottom Left Strip: Fit Stats + Live URL + QR Code
  const footX = 52;
  const footY = 816;
  const footW = 1130;
  const footH = 206;
  ctx.fillStyle = isBp ? "#082047" : "#0e131c";
  ctx.fillRect(footX, footY, footW, footH);
  ctx.strokeStyle = isBp ? "rgba(56,189,248,0.45)" : "rgba(255,255,255,0.16)";
  ctx.strokeRect(footX, footY, footW, footH);

  ctx.fillStyle = "#5ec79a";
  ctx.font = "700 15px ui-monospace, Menlo, monospace";
  ctx.fillText("SUMMARY & ERGONOMIC AUDIT", footX + 22, footY + 32);

  ctx.fillStyle = "#edf1f5";
  ctx.font = "600 18px system-ui, sans-serif";
  ctx.fillText(
    fitText(ctx, fitReport.summary, footW - 44 - 200),
    footX + 22,
    footY + 66,
  );

  ctx.fillStyle = "#9fb0c4";
  ctx.font = "500 14px ui-monospace, Menlo, monospace";
  ctx.fillText(
    fitText(
      ctx,
      `Knee Bay: ${Math.round(clearanceReport.kneeZone.widthCm)}×${Math.round(clearanceReport.kneeZone.depthCm)} cm (${
        clearanceReport.kneeZone.comfortable ? "Clear" : "Tight"
      }) · Clearance issues: ${clearanceReport.conflictCount}`,
      footW - 44 - 200,
    ),
    footX + 22,
    footY + 96,
  );
  ctx.fillText(
    fitText(
      ctx,
      "Presets labeled 'Example — editable'. Verify against real gear specs before drilling.",
      footW - 44 - 200,
    ),
    footX + 22,
    footY + 124,
  );

  ctx.fillStyle = "#7dd3fc";
  ctx.font = "600 15px ui-monospace, Menlo, monospace";
  ctx.fillText(fitText(ctx, shareUrl, footW - 44 - 200), footX + 22, footY + 172);

  // Scannable QR Code on bottom right of summary box
  const qrUrl = shareUrl.length > 100 ? new URL(shareUrl).origin : shareUrl;
  drawQrToCanvas(ctx, qrUrl, footX + footW - 184, footY + 22, 162);

  const link = document.createElement("a");
  link.download = `deskspace-plan-${desk.widthCm}x${desk.depthCm}.png`;
  link.href = out.toDataURL("image/png");
  link.click();
}
