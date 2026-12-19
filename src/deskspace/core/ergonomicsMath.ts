import { effectiveBaseDimensions } from "./fitMath";
import type { DeskItem, DeskSpec } from "./types";

export type ErgoGrade = "A+" | "A" | "B" | "C";

export interface SeatedErgoReport {
  hasScreen: boolean;
  screenLabel: string | null;
  eyeHeightCm: number;
  screenTargetYCm: number;
  eyeOffsetCm: number;
  eyeStatus: "optimal" | "high" | "low";
  viewDistanceCm: number;
  distanceStatus: "optimal" | "close" | "far";
  reachOk: boolean;
  deskHeightOk: boolean;
  grade: ErgoGrade;
  summary: string;
}

export function evaluateSeatedErgonomics(
  desk: DeskSpec,
  items: readonly DeskItem[],
): SeatedErgoReport {
  const byId = new Map(items.map((it) => [it.id, it]));
  const chair = items.find((it) => it.kind === "chair");

  const rawEyeY = chair
    ? chair.chairStyle === "stool"
      ? chair.heightCm + 54
      : chair.heightCm + 6
    : desk.heightCm + 48;
  const eyeHeightCm = Math.round(Math.max(85, Math.min(175, rawEyeY)));

  const chairRad = chair ? (-chair.rotationDeg * Math.PI) / 180 : 0;
  const eyeX = chair ? chair.xCm - Math.sin(chairRad) * 12 : 0;
  const eyeZ = chair ? chair.zCm - Math.cos(chairRad) * 12 : desk.depthCm / 2 + 28;

  const screens = items.filter(
    (it) =>
      (it.kind === "monitor" || (it.kind === "laptop" && (it.lidOpen ?? true))) &&
      it.screenMode !== "off" &&
      it.screenPattern !== "off",
  );

  // Prefer primary monitor closest to horizontal center, else laptop
  const primaryScreen =
    screens
      .filter((s) => s.kind === "monitor")
      .sort((a, b) => Math.abs(a.xCm) - Math.abs(b.xCm))[0] ?? screens[0];

  const deskHeightOk = desk.heightCm >= 66 && desk.heightCm <= 78;

  const inputDevice =
    items.find((it) => it.kind === "keyboard") ??
    items.find((it) => it.kind === "laptop");
  const frontEdgeZ = desk.depthCm / 2;
  const reachOk = inputDevice
    ? frontEdgeZ - inputDevice.zCm <= 46 && Math.abs(inputDevice.xCm - eyeX) <= 45
    : true;

  if (!primaryScreen) {
    return {
      hasScreen: false,
      screenLabel: null,
      eyeHeightCm,
      screenTargetYCm: desk.heightCm + 32,
      eyeOffsetCm: eyeHeightCm - (desk.heightCm + 32),
      eyeStatus: "optimal",
      viewDistanceCm: 0,
      distanceStatus: "optimal",
      reachOk,
      deskHeightOk,
      grade: "C",
      summary: "Add a monitor or open laptop to measure sightlines",
    };
  }

  const eff = effectiveBaseDimensions(primaryScreen);
  // Check if resting on a desk_shelf or laptop_stand
  let standElevCm = 0;
  for (const cand of byId.values()) {
    if (cand.kind !== "desk_shelf" && cand.kind !== "laptop_stand") continue;
    const ceff = effectiveBaseDimensions(cand);
    if (
      Math.abs(primaryScreen.xCm - cand.xCm) <= ceff.w / 2 + 2 &&
      Math.abs(primaryScreen.zCm - cand.zCm) <= ceff.d / 2 + 2
    ) {
      standElevCm = Math.max(standElevCm, cand.heightCm);
    }
  }

  // Ergonomic target is top third of active display panel
  const screenTopCm = desk.heightCm + standElevCm + eff.h;
  const panelPortion = primaryScreen.kind === "monitor" ? eff.h * 0.72 : eff.h;
  const screenTargetYCm = Math.round(screenTopCm - panelPortion * 0.22);
  const eyeOffsetCm = Math.round(eyeHeightCm - screenTargetYCm);
  const eyeStatus: SeatedErgoReport["eyeStatus"] =
    Math.abs(eyeOffsetCm) <= 9 ? "optimal" : eyeOffsetCm > 9 ? "high" : "low";

  const distRaw = Math.hypot(primaryScreen.xCm - eyeX, primaryScreen.zCm - eyeZ);
  const viewDistanceCm = Math.round(distRaw);
  const distanceStatus: SeatedErgoReport["distanceStatus"] =
    viewDistanceCm < 50 ? "close" : viewDistanceCm > 75 ? "far" : "optimal";

  let penalties = 0;
  if (distanceStatus !== "optimal") penalties += 1;
  if (eyeStatus !== "optimal") penalties += 1;
  if (!reachOk) penalties += 1;
  if (!deskHeightOk) penalties += 1;

  const grade: ErgoGrade =
    penalties === 0 ? "A+" : penalties === 1 ? "A" : penalties === 2 ? "B" : "C";

  const distText = `${viewDistanceCm} cm view`;
  const eyeText =
    eyeOffsetCm === 0
      ? "Eye-level"
      : `Eye ${eyeOffsetCm > 0 ? `+${eyeOffsetCm}` : eyeOffsetCm} cm`;

  return {
    hasScreen: true,
    screenLabel: primaryScreen.label,
    eyeHeightCm,
    screenTargetYCm,
    eyeOffsetCm,
    eyeStatus,
    viewDistanceCm,
    distanceStatus,
    reachOk,
    deskHeightOk,
    grade,
    summary: `${distText} · ${eyeText}`,
  };
}
