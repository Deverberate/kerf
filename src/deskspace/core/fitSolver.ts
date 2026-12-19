import { effectiveBaseDimensions, evaluateDeskFit, getItemCorners } from "./fitMath";
import { evaluateClearances } from "./clearanceMath";
import type { DeskItem, DeskItemKind, DeskPlacement, DeskSpec, RotationDeg } from "./types";

export interface FitCandidateInput {
  label: string;
  kind: DeskItemKind;
  widthCm: number;
  depthCm: number;
  heightCm: number;
  placement?: DeskPlacement;
}

export interface FitSpotResult {
  xCm: number;
  zCm: number;
  rotationDeg: RotationDeg;
  spareLeftCm: number;
  spareRightCm: number;
  spareBackCm: number;
  spareFrontCm: number;
  minMarginCm: number;
  onStandId?: string;
}

export interface FitSolverResult {
  fits: boolean;
  bestSpot: FitSpotResult | null;
  previewItem: DeskItem;
  verdict: string;
  neededMoreWidthCm: number;
  neededMoreDepthCm: number;
  validSpotCount: number;
}

export interface TightestMarginInfo {
  distanceCm: number;
  targetLabel: string;
}

const SHELF_STACKABLE_KINDS = new Set<DeskItemKind>([
  "monitor",
  "lamp",
  "speaker",
  "microphone",
  "mic_arm",
  "audio_interface",
  "notebook",
  "headphone_stand",
  "laptop",
  "phone",
  "mug",
  "pen",
]);

function itemAabb(item: DeskItem): { minX: number; maxX: number; minZ: number; maxZ: number } {
  const corners = getItemCorners(item);
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const c of corners) {
    if (c.x < minX) minX = c.x;
    if (c.x > maxX) maxX = c.x;
    if (c.z < minZ) minZ = c.z;
    if (c.z > maxZ) maxZ = c.z;
  }
  return { minX, maxX, minZ, maxZ };
}

/**
 * 1 cm grid sweep to find whether a candidate item fits cleanly on the desk
 * without overlapping existing items or overhanging desk edges.
 */
export function findBestFitSpot(
  desk: DeskSpec,
  items: readonly DeskItem[],
  candidate: FitCandidateInput,
): FitSolverResult {
  const placement: DeskPlacement =
    candidate.placement ??
    (candidate.kind === "chair" || candidate.kind === "drawer_unit" || candidate.kind === "side_extension"
      ? "under_desk"
      : "on_desk");

  const baseId = "__fit_preview__";
  const basePreview: DeskItem = {
    id: baseId,
    label: candidate.label || "Test Item",
    kind: candidate.kind,
    placement,
    widthCm: Math.max(1, candidate.widthCm),
    depthCm: Math.max(1, candidate.depthCm),
    heightCm: Math.max(1, candidate.heightCm),
    xCm: 0,
    zCm: 0,
    rotationDeg: 0,
  };

  // Non-desk items (chair / floor) don't need desk-surface containment, check directly
  if (candidate.kind === "chair") {
    const chairPreview: DeskItem = { ...basePreview, rotationDeg: 180 };
    const baseZ = Math.round(desk.depthCm / 2 + candidate.depthCm * 0.45);
    let best: { xCm: number; zCm: number } | null = null;
    let clearBest: { xCm: number; zCm: number } | null = null;
    let bestDist = Infinity;
    let clearDist = Infinity;
    let validSpotCount = 0;
    const stepX = Math.max(4, Math.round(candidate.widthCm / 8));
    const maxX = Math.max(0, desk.widthCm / 2 - candidate.widthCm / 2);
    for (let x = -maxX; x <= maxX; x += stepX) {
      for (let dz = 0; dz <= 30; dz += 10) {
        const xCm = Math.round(x);
        const zCm = baseZ + dz;
        const placed: DeskItem = { ...chairPreview, xCm, zCm };
        const report = evaluateDeskFit(desk, [...items, placed]);
        if (!report.items[baseId]?.fits) continue;
        validSpotCount++;
        const dist = Math.abs(xCm);
        if (dist < bestDist) {
          bestDist = dist;
          best = { xCm, zCm };
        }
        const clr = evaluateClearances(desk, [...items, placed], report);
        if (clr.conflictCount === 0 && dist < clearDist) {
          clearDist = dist;
          clearBest = { xCm, zCm };
        }
      }
    }
    best = clearBest ?? best;
    const placed: DeskItem = best
      ? { ...chairPreview, xCm: best.xCm, zCm: best.zCm }
      : { ...chairPreview, xCm: 0, zCm: baseZ };
    return {
      fits: Boolean(best),
      bestSpot: best
        ? {
            xCm: best.xCm,
            zCm: best.zCm,
            rotationDeg: 180,
            spareLeftCm: 10,
            spareRightCm: 10,
            spareBackCm: 10,
            spareFrontCm: 10,
            minMarginCm: 10,
          }
        : null,
      previewItem: placed,
      verdict: best
        ? `Fits cleanly beside/front of desk (${candidate.widthCm}×${candidate.depthCm} cm)`
        : "Conflicts with existing floor items — adjust placement or clear floor space.",
      neededMoreWidthCm: 0,
      neededMoreDepthCm: 0,
      validSpotCount,
    };
  }

  if (candidate.kind === "side_extension") {
    const testZ = 0;
    const testX = Math.round(desk.widthCm / 2 + candidate.widthCm / 2 + 4);
    const placed: DeskItem = { ...basePreview, xCm: testX, zCm: testZ };
    const report = evaluateDeskFit(desk, [...items, placed]);
    const fits = Boolean(report.items[baseId]?.fits);
    return {
      fits,
      bestSpot: fits
        ? {
            xCm: testX,
            zCm: testZ,
            rotationDeg: 0,
            spareLeftCm: 10,
            spareRightCm: 10,
            spareBackCm: 10,
            spareFrontCm: 10,
            minMarginCm: 10,
          }
        : null,
      previewItem: placed,
      verdict: fits
        ? `Fits cleanly beside/front of desk (${candidate.widthCm}×${candidate.depthCm} cm)`
        : "Conflicts with existing floor items — adjust placement or clear floor space.",
      neededMoreWidthCm: 0,
      neededMoreDepthCm: 0,
      validSpotCount: fits ? 1 : 0,
    };
  }

  const supportKinds = new Set<DeskItemKind>(["desk_shelf", "side_extension"]);
  const canStackOnShelf = SHELF_STACKABLE_KINDS.has(candidate.kind);

  const blockers = items
    .filter((it) => {
      if (it.placement !== placement) return false;
      if (candidate.kind === "mousepad" || it.kind === "mousepad") return false;
      if (canStackOnShelf && supportKinds.has(it.kind)) return false;
      if (candidate.kind === "laptop" && it.kind === "laptop_stand") return false;
      return true;
    })
    .map((it) => ({ item: it, box: itemAabb(it) }));

  const halfDeskW = desk.widthCm / 2;
  const halfDeskD = desk.depthCm / 2;
  const padCm = 0.2;

  let bestScore = -Infinity;
  let bestSpot: FitSpotResult | null = null;
  let validSpotCount = 0;

  const rotations: RotationDeg[] =
    Math.abs(basePreview.widthCm - basePreview.depthCm) < 0.5 ? [0] : [0, 90];

  // Adaptive step cuts sweep time 4x on large desks while keeping 1 cm precision on small desks.
  const gridStep = desk.widthCm * desk.depthCm > 9000 ? 2 : 1;

  for (const rot of rotations) {
    const w = rot === 90 ? basePreview.depthCm : basePreview.widthCm;
    const d = rot === 90 ? basePreview.widthCm : basePreview.depthCm;
    const hw = w / 2;
    const hd = d / 2;

    const minX = Math.ceil(-halfDeskW + hw);
    const maxX = Math.floor(halfDeskW - hw);
    const minZ = Math.ceil(-halfDeskD + hd);
    const maxZ = Math.floor(halfDeskD - hd);
    if (minX > maxX || minZ > maxZ) continue;

    for (let x = minX; x <= maxX; x += gridStep) {
      for (let z = minZ; z <= maxZ; z += gridStep) {
        const cMinX = x - hw;
        const cMaxX = x + hw;
        const cMinZ = z - hd;
        const cMaxZ = z + hd;

        let blocked = false;
        let nearestNeighborGapSq = Infinity;

        for (let i = 0; i < blockers.length; i++) {
          const b = blockers[i]!.box;
          const overlapX = Math.min(cMaxX, b.maxX) - Math.max(cMinX, b.minX);
          const overlapZ = Math.min(cMaxZ, b.maxZ) - Math.max(cMinZ, b.minZ);
          if (overlapX > -padCm && overlapZ > -padCm) {
            blocked = true;
            break;
          }
          const dx = Math.max(0, b.minX - cMaxX, cMinX - b.maxX);
          const dz = Math.max(0, b.minZ - cMaxZ, cMinZ - b.maxZ);
          const gapSq = dx * dx + dz * dz;
          if (gapSq < nearestNeighborGapSq) nearestNeighborGapSq = gapSq;
        }

        if (blocked) continue;
        validSpotCount++;
        const nearestNeighborGap = Math.sqrt(nearestNeighborGapSq);

        const spareLeft = cMinX - -halfDeskW;
        const spareRight = halfDeskW - cMaxX;
        const spareBack = cMinZ - -halfDeskD;
        const spareFront = halfDeskD - cMaxZ;
        const minEdge = Math.min(spareLeft, spareRight, spareBack, spareFront);
        const minMargin = Math.min(minEdge, nearestNeighborGap);

        // Prefer unrotated fit + generous clearance + gentle centering bias
        const rotBonus = rot === 0 ? 1.5 : 0;
        const score = minMargin * 3 + Math.min(nearestNeighborGap, 24) * 0.6 + rotBonus - Math.abs(x) * 0.02;

        if (score > bestScore) {
          bestScore = score;
          bestSpot = {
            xCm: x,
            zCm: z,
            rotationDeg: rot,
            spareLeftCm: Math.max(0, Math.round(spareLeft)),
            spareRightCm: Math.max(0, Math.round(spareRight)),
            spareBackCm: Math.max(0, Math.round(spareBack)),
            spareFrontCm: Math.max(0, Math.round(spareFront)),
            minMarginCm: Math.max(0, Math.round(minMargin)),
          };
        }
      }
    }
  }

  // Authoritative verification with evaluateDeskFit
  if (bestSpot) {
    const candidateItem: DeskItem = {
      ...basePreview,
      xCm: bestSpot.xCm,
      zCm: bestSpot.zCm,
      rotationDeg: bestSpot.rotationDeg,
    };
    const report = evaluateDeskFit(desk, [...items, candidateItem]);
    const st = report.items[baseId];
    if (st?.fits) {
      bestSpot.onStandId = st.onStandId ?? undefined;
      const rotNote = bestSpot.rotationDeg === 90 ? " (rotated 90°)" : "";
      const verdict = `Fits here${rotNote} — ${bestSpot.spareBackCm} cm spare at the back · ${bestSpot.minMarginCm} cm min margin`;
      return {
        fits: true,
        bestSpot,
        previewItem: candidateItem,
        verdict,
        neededMoreWidthCm: 0,
        neededMoreDepthCm: 0,
        validSpotCount,
      };
    }
  }

  // Did not fit — compute minimal deficit against empty desk bounds cleanly
  const { w, d } = effectiveBaseDimensions(basePreview);
  const directNeedW = Math.max(0, Math.ceil(w - desk.widthCm));
  const directNeedD = Math.max(0, Math.ceil(d - desk.depthCm));
  const deficitNote =
    directNeedW > 0 || directNeedD > 0
      ? `Desk needs ${[directNeedW > 0 ? `+${directNeedW} cm width` : "", directNeedD > 0 ? `+${directNeedD} cm depth` : ""].filter(Boolean).join(" & ")}.`
      : "No unobstructed 1 cm slot left — clear or shift nearby items to make room.";

  return {
    fits: false,
    bestSpot: null,
    previewItem: basePreview,
    verdict: `Does not fit — ${deficitNote}`,
    neededMoreWidthCm: directNeedW,
    neededMoreDepthCm: directNeedD,
    validSpotCount,
  };
}

/**
 * Computes tightest distance from `selectedItem` to any desk edge or neighboring item on the same layer.
 */
export function computeTightestMargin(
  desk: DeskSpec,
  items: readonly DeskItem[],
  selected: DeskItem,
): TightestMarginInfo | null {
  if (selected.placement !== "on_desk") return null;

  const box = itemAabb(selected);

  // If the item sits on an extra table / side extension (instead of the main desk),
  // measure margin against that supporting table's edges instead of flagging main-desk overhang.
  let supportSurface: { minX: number; maxX: number; minZ: number; maxZ: number; label: string } = {
    minX: -desk.widthCm / 2,
    maxX: desk.widthCm / 2,
    minZ: -desk.depthCm / 2,
    maxZ: desk.depthCm / 2,
    label: "desk edge",
  };

  for (const other of items) {
    if (other.kind !== "side_extension") continue;
    const wb = itemAabb(other);
    const ox = Math.min(box.maxX, wb.maxX) - Math.max(box.minX, wb.minX);
    const oz = Math.min(box.maxZ, wb.maxZ) - Math.max(box.minZ, wb.minZ);
    if (ox > 0.1 && oz > 0.1) {
      supportSurface = { ...wb, label: `${other.label} edge` };
      break;
    }
  }

  let minCm = Math.min(
    box.minX - supportSurface.minX,
    supportSurface.maxX - box.maxX,
    box.minZ - supportSurface.minZ,
    supportSurface.maxZ - box.maxZ,
  );
  let targetLabel = supportSurface.label;
  if (minCm < 0) {
    // Only report overhang against the main desk; on extra tables just hide the warning pill
    if (supportSurface.label !== "desk edge") return null;
    return { distanceCm: Math.round(minCm), targetLabel: "overhang" };
  }

  for (const other of items) {
    if (other.id === selected.id || other.placement !== selected.placement) continue;
    if (other.kind === "mousepad" || selected.kind === "mousepad") continue;
    const ob = itemAabb(other);
    const dx = Math.max(0, ob.minX - box.maxX, box.minX - ob.maxX);
    const dz = Math.max(0, ob.minZ - box.maxZ, box.minZ - ob.maxZ);
    const dist = Math.hypot(dx, dz);
    if (dist < minCm) {
      minCm = dist;
      targetLabel = other.label;
    }
  }

  return {
    distanceCm: Math.max(0, Math.round(minCm)),
    targetLabel,
  };
}

/**
 * Finds the best 1 cm slot for an item that already exists on the desk.
 * The item itself is excluded from the obstacle set, so "Place perfectly"
 * can relocate a mis-placed/overlapping item in one tap.
 */
export function relocateItemToBestFit(
  desk: DeskSpec,
  items: readonly DeskItem[],
  item: DeskItem,
): FitSolverResult {
  const others = items.filter((it) => it.id !== item.id);
  return findBestFitSpot(desk, others, {
    label: item.label,
    kind: item.kind,
    widthCm: item.widthCm,
    depthCm: item.depthCm,
    heightCm: item.heightCm,
    placement: item.placement,
  });
}
