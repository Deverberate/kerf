import { effectiveBaseDimensions } from "./fitMath";
import type {
  AnimatedWallpaperKind,
  DeskItem,
  ItemFitStatus,
  ScreenModeKind,
  ScreenPatternKind,
} from "./types";

export interface SpanSlice {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}

export interface SharedScreenSource {
  screenMode: ScreenModeKind;
  screenPattern?: ScreenPatternKind;
  animatedWallpaper?: AnimatedWallpaperKind;
  screenColor?: string;
  screenMediaUrl?: string;
  screenMediaKind?: "image" | "video";
}

export interface ScreenSpanPlan {
  slices: Record<string, SpanSlice>;
  sharedSource: SharedScreenSource | null;
  activeIds: string[];
}

export function computeScreenSpanPlan(
  items: readonly DeskItem[],
  fitItems: Record<string, ItemFitStatus>,
  deskHeightCm: number,
  hasPcCase: boolean,
): ScreenSpanPlan {
  const byId = new Map(items.map((it) => [it.id, it]));

  const active = items
    .filter((it) => {
      if (!it.screenSpan) return false;
      if (it.kind !== "monitor" && it.kind !== "laptop") return false;
      if (it.screenMode === "off" || it.screenPattern === "off") return false;
      if (it.kind === "laptop" && it.lidOpen === false) return false;
      if (it.kind === "monitor" && !hasPcCase) return false;
      return true;
    })
    .sort((a, b) => (a.xCm !== b.xCm ? a.xCm - b.xCm : a.id.localeCompare(b.id)));

  const activeIds = active.map((it) => it.id);
  if (active.length < 2) {
    return { slices: {}, sharedSource: null, activeIds };
  }

  const bounds = active.map((it) => {
    const eff = effectiveBaseDimensions(it);
    const fit = fitItems[it.id];
    const stand = fit?.onStandId ? byId.get(fit.onStandId) : undefined;
    const standElevCm = stand ? stand.heightCm : 0;

    let panelW: number;
    let panelH: number;
    let centerY: number;

    if (it.kind === "monitor") {
      panelW = Math.max(1, eff.w - 1.4);
      const rawPanelH = it.heightCm * 0.72;
      panelH = Math.max(1, rawPanelH - 1.6);
      const standH = it.heightCm * 0.28;
      centerY = deskHeightCm + standElevCm + standH + rawPanelH * 0.45;
    } else {
      const onLaptopStand = stand?.kind === "laptop_stand" && standElevCm > 0;
      panelW = Math.max(1, eff.w * 0.92);
      panelH = Math.max(1, eff.d * 0.88);
      const deckH = Math.min(1.2, Math.max(0.8, it.heightCm * 0.58));
      centerY =
        deskHeightCm +
        (onLaptopStand ? standElevCm * 0.55 : standElevCm) +
        deckH +
        panelH / 2;
    }

    return {
      id: it.id,
      leftX: it.xCm - panelW / 2,
      rightX: it.xCm + panelW / 2,
      bottomY: centerY - panelH / 2,
      topY: centerY + panelH / 2,
    };
  });

  const minX = Math.min(...bounds.map((b) => b.leftX));
  const maxX = Math.max(...bounds.map((b) => b.rightX));
  const minY = Math.min(...bounds.map((b) => b.bottomY));
  const maxY = Math.max(...bounds.map((b) => b.topY));
  const totalW = Math.max(1, maxX - minX);
  const totalH = Math.max(1, maxY - minY);

  const slices: Record<string, SpanSlice> = {};
  for (const b of bounds) {
    slices[b.id] = {
      u0: (b.leftX - minX) / totalW,
      u1: (b.rightX - minX) / totalW,
      v0: (b.bottomY - minY) / totalH,
      v1: (b.topY - minY) / totalH,
    };
  }

  const localOwner = active.find((it) => it.screenMode === "local" && Boolean(it.screenMediaUrl));
  const sourceItem = localOwner ?? active[0]!;
  const sharedSource: SharedScreenSource = {
    screenMode: sourceItem.screenMode ?? "animated",
    screenPattern: sourceItem.screenPattern,
    animatedWallpaper: sourceItem.animatedWallpaper,
    screenColor: sourceItem.screenColor ?? sourceItem.accentColor,
    screenMediaUrl: sourceItem.screenMediaUrl,
    screenMediaKind: sourceItem.screenMediaKind,
  };

  return { slices, sharedSource, activeIds };
}
