import { effectiveBaseDimensions } from "./fitMath";
import { getItemClearance } from "./presets";
import type { DeskFitReport, DeskItem, DeskSpec } from "./types";

export interface ClearanceZoneResult {
  kind: "front" | "rear" | "top" | "swing" | "knee";
  requiredCm: number;
  availableCm: number;
  blocked: boolean;
  blockedById?: string;
  blockedByLabel?: string;
  /** Center of zone in desk-local cm [x, yCenter, z] */
  centerCm: [number, number, number];
  /** Box dimensions in world-aligned/item-aligned cm [w, h, d] */
  sizeCm: [number, number, number];
  /** Bottom of the zone in desk-local cm (floor for under-desk, desk top for on-desk) */
  bottomYCm: number;
  /** Rotation around Y in degrees for rendering the box */
  rotationDeg: number;
}

export interface ItemClearanceStatus {
  itemId: string;
  hasConflict: boolean;
  zones: ClearanceZoneResult[];
  /** 0..1 clamp ratio for live mechanism animation (drawer pull-out, lid arc, chair roll) */
  mechanismMaxRatio: number;
  mechanismLabel?: string;
}

export interface KneeZoneResult {
  centerXCm: number;
  centerZCm: number;
  widthCm: number;
  depthCm: number;
  heightCm: number;
  comfortable: boolean;
  blockedByIds: string[];
}

export interface ClearanceEvaluation {
  items: Record<string, ItemClearanceStatus>;
  conflictCount: number;
  kneeZone: KneeZoneResult;
}

function getWorldAabb2D(item: DeskItem): { minX: number; maxX: number; minZ: number; maxZ: number } {
  const { w, d } = effectiveBaseDimensions(item);
  const rad = (item.rotationDeg * Math.PI) / 180;
  const hw = w * 0.5;
  const hd = d * 0.5;
  const rx = Math.abs(hw * Math.cos(rad)) + Math.abs(hd * Math.sin(rad));
  const rz = Math.abs(hw * Math.sin(rad)) + Math.abs(hd * Math.cos(rad));
  return {
    minX: item.xCm - rx,
    maxX: item.xCm + rx,
    minZ: item.zCm - rz,
    maxZ: item.zCm + rz,
  };
}

/**
 * Computes maximum unobstructed travel along unit direction (dirX, dirZ) starting from a box edge
 * in desk-local cm, testing candidate blockers and optional room back wall boundary.
 */
function sweepAvailableAlongDir(
  originX: number,
  originZ: number,
  dirX: number,
  dirZ: number,
  halfWidthSpan: number,
  requiredCm: number,
  blockers: Array<{
    id: string;
    label: string;
    aabb: ReturnType<typeof getWorldAabb2D>;
    bottomYCm: number;
    topYCm: number;
  }>,
  backWallZCm: number | null,
  /** Vertical band the sweep cares about: taller/lower obstacles outside it are ignored. */
  zoneBottomCm = 0,
  zoneTopCm = Number.POSITIVE_INFINITY,
): { availableCm: number; blockedById?: string; blockedByLabel?: string } {
  let availableCm = requiredCm;
  let blockedById: string | undefined;
  let blockedByLabel: string | undefined;

  if (backWallZCm !== null && dirZ < -0.5) {
    const gapToWall = originZ - backWallZCm;
    if (gapToWall < availableCm) {
      availableCm = Math.max(0, gapToWall);
      blockedByLabel = "Back Wall";
    }
  }

  // Orthogonal unit vector to measure lateral overlap
  const orthoX = -dirZ;
  const orthoZ = dirX;

  for (const b of blockers) {
    // Items entirely below or above the swept band cannot physically block it.
    if (b.topYCm <= zoneBottomCm + 0.5 || b.bottomYCm >= zoneTopCm - 0.5) continue;
    const bcx = (b.aabb.minX + b.aabb.maxX) * 0.5;
    const bcz = (b.aabb.minZ + b.aabb.maxZ) * 0.5;
    const bHalfW = (b.aabb.maxX - b.aabb.minX) * 0.5;
    const bHalfD = (b.aabb.maxZ - b.aabb.minZ) * 0.5;

    const lateralDist = Math.abs((bcx - originX) * orthoX + (bcz - originZ) * orthoZ);
    const bOrthoRadius = Math.abs(orthoX) * bHalfW + Math.abs(orthoZ) * bHalfD;
    if (lateralDist >= halfWidthSpan + bOrthoRadius - 0.5) continue;

    const forwardRadius = Math.abs(dirX) * bHalfW + Math.abs(dirZ) * bHalfD;
    const distToCenter = (bcx - originX) * dirX + (bcz - originZ) * dirZ;
    const gap = distToCenter - forwardRadius;
    if (gap >= -8 && gap < availableCm) {
      availableCm = Math.max(0, gap);
      blockedById = b.id;
      blockedByLabel = b.label;
    }
  }

  return {
    availableCm: Number(availableCm.toFixed(1)),
    blockedById,
    blockedByLabel,
  };
}

export function evaluateUnderDeskKneeZone(
  desk: DeskSpec,
  items: readonly DeskItem[],
): KneeZoneResult {
  const deskHalfW = desk.widthCm * 0.5 - 6;
  let leftBound = -deskHalfW;
  let rightBound = deskHalfW;
  const blockedByIds: string[] = [];

  for (const it of items) {
    if (it.placement !== "under_desk") continue;
    if (it.kind === "chair" || it.kind === "side_extension") continue;
    if (it.kind === "drawer_unit" && it.drawerStyle === "under_tray") continue;
    const box = getWorldAabb2D(it);
    if (box.maxX <= 0 && box.maxX > leftBound) {
      leftBound = box.maxX;
      blockedByIds.push(it.id);
    } else if (box.minX >= 0 && box.minX < rightBound) {
      rightBound = box.minX;
      blockedByIds.push(it.id);
    } else if (box.minX < 0 && box.maxX > 0) {
      blockedByIds.push(it.id);
    }
  }

  const widthCm = Math.max(0, Math.round(rightBound - leftBound));
  const depthCm = Math.max(30, Math.round(desk.depthCm - 12));
  const heightCm = Math.max(40, Math.round(desk.heightCm - 4));
  const comfortable = widthCm >= 58 && depthCm >= 45 && heightCm >= 62;

  return {
    centerXCm: (leftBound + rightBound) * 0.5,
    centerZCm: 4,
    widthCm,
    depthCm,
    heightCm,
    comfortable,
    blockedByIds,
  };
}

export function evaluateClearances(
  desk: DeskSpec,
  items: readonly DeskItem[],
  fitReport: DeskFitReport,
): ClearanceEvaluation {
  const result: Record<string, ItemClearanceStatus> = {};
  let conflictCount = 0;

  // Back wall sits 55 cm behind the rear edge of the desk
  const backWallZCm = -(desk.depthCm * 0.5) - 55;
  const itemsById = new Map(items.map((it) => [it.id, it]));

  for (const item of items) {
    const spec = getItemClearance(item);
    const { w, d, h } = effectiveBaseDimensions(item);
    const zones: ClearanceZoneResult[] = [];
    const rad = (-item.rotationDeg * Math.PI) / 180;
    // In Three.js rotation.y = -deg * PI/180 -> local +Z points to (-sin(rad), cos(rad)) in world?
    // Wait: rotating vector (0, 0, 1) around +Y by theta gives (sin(theta), 0, cos(theta)).
    // For theta = -item.rotationDeg * PI/180:
    const frontX = Math.sin(rad);
    const frontZ = Math.cos(rad);
    const rearX = -frontX;
    const rearZ = -frontZ;

    const standId = fitReport.items[item.id]?.onStandId;
    const stand = standId ? itemsById.get(standId) : undefined;
    const baseYCm =
      item.placement === "under_desk"
        ? item.kind === "drawer_unit" && item.drawerStyle === "under_tray"
          ? Math.max(5, desk.heightCm - 3.2 - h)
          : 0
        : desk.heightCm + (stand ? stand.heightCm : 0);

    // A laptop with its lid open occupies far more vertical space than its closed body.
    // Using the closed height made the lid sweep graze low risers/shelves behind it.
    const clearanceH = item.kind === "laptop" && item.lidOpen ? Math.max(h, 24) : h;
    const bandBottomCm = baseYCm;
    const bandTopCm = baseYCm + Math.max(8, clearanceH * 0.85);

    // Collect relevant 2D blockers on same height horizon
    const blockers = items
      .filter((other) => {
        if (other.id === item.id || other.kind === "mousepad") return false;
        if (other.id === standId) return false;
        if (item.placement === "under_desk") {
          if (other.placement !== "under_desk") return false;
          if (item.kind === "drawer_unit" && other.kind === "chair") {
            return true;
          }
          return true;
        }
        if (other.placement !== "on_desk") return false;
        // Skip tiny flat accessories under elevated zones like laptop rear lid
        if (other.kind === "pen" || other.kind === "phone") return false;
        return true;
      })
      .map((other) => {
        const otherH = effectiveBaseDimensions(other).h;
        const otherBottom =
          other.placement === "under_desk"
            ? other.kind === "drawer_unit" && other.drawerStyle === "under_tray"
              ? Math.max(0, desk.heightCm - 3.2 - otherH)
              : 0
            : desk.heightCm;
        return {
          id: other.id,
          label: other.label,
          aabb: getWorldAabb2D(other),
          bottomYCm: otherBottom,
          topYCm: otherBottom + otherH,
        };
      });

    let mechanismMaxRatio = 1;
    let mechanismLabel: string | undefined;

    if (spec?.frontCm && spec.frontCm > 0) {
      const originX = item.xCm + frontX * (d * 0.5);
      const originZ = item.zCm + frontZ * (d * 0.5);
      const sweep = sweepAvailableAlongDir(
        originX,
        originZ,
        frontX,
        frontZ,
        w * 0.42,
        spec.frontCm,
        blockers,
        null,
        bandBottomCm,
        bandTopCm,
      );
      const zoneLen = spec.frontCm;
      const blocked = sweep.availableCm < spec.frontCm - 0.5;
      zones.push({
        kind: "front",
        requiredCm: spec.frontCm,
        availableCm: sweep.availableCm,
        blocked,
        blockedById: sweep.blockedById,
        blockedByLabel: sweep.blockedByLabel,
        centerCm: [
          item.xCm + frontX * (d * 0.5 + zoneLen * 0.5),
          baseYCm + clearanceH * 0.5,
          item.zCm + frontZ * (d * 0.5 + zoneLen * 0.5),
        ],
        sizeCm: [Math.max(8, w * 0.9), Math.max(8, clearanceH * 0.85), zoneLen],
        bottomYCm: baseYCm,
        rotationDeg: item.rotationDeg,
      });
      if (item.kind === "drawer_unit") {
        mechanismMaxRatio = Math.max(0.08, Math.min(1, sweep.availableCm / spec.frontCm));
        mechanismLabel = `${Math.round(sweep.availableCm)} / ${Math.round(spec.frontCm)} cm`;
      }
    }

    if (spec?.rearCm && spec.rearCm > 0) {
      const originX = item.xCm + rearX * (d * 0.5);
      const originZ = item.zCm + rearZ * (d * 0.5);
      const sweep = sweepAvailableAlongDir(
        originX,
        originZ,
        rearX,
        rearZ,
        w * 0.42,
        spec.rearCm,
        blockers,
        backWallZCm,
        bandBottomCm,
        bandTopCm,
      );
      const blocked = sweep.availableCm < spec.rearCm - 0.5;
      zones.push({
        kind: "rear",
        requiredCm: spec.rearCm,
        availableCm: sweep.availableCm,
        blocked,
        blockedById: sweep.blockedById,
        blockedByLabel: sweep.blockedByLabel,
        centerCm: [
          item.xCm + rearX * (d * 0.5 + spec.rearCm * 0.5),
          baseYCm + clearanceH * 0.5,
          item.zCm + rearZ * (d * 0.5 + spec.rearCm * 0.5),
        ],
        sizeCm: [Math.max(8, w * 0.9), Math.max(8, clearanceH * 0.85), spec.rearCm],
        bottomYCm: baseYCm,
        rotationDeg: item.rotationDeg,
      });
      if (item.kind === "laptop" || item.kind === "chair") {
        const ratio = Math.max(0.1, Math.min(1, sweep.availableCm / spec.rearCm));
        mechanismMaxRatio = Math.min(mechanismMaxRatio, ratio);
        mechanismLabel = `${Math.round(sweep.availableCm)} / ${Math.round(spec.rearCm)} cm`;
      }
    }

    if (spec?.topCm && spec.topCm > 0) {
      const itemTopY = baseYCm + h;
      let availableTop = spec.topCm;
      let blockedByLabel: string | undefined;
      if (item.placement === "under_desk") {
        availableTop = Math.max(0, desk.heightCm - 3.2 - h);
        if (availableTop < spec.topCm) {
          blockedByLabel = "Desk Underside";
        }
      } else {
        // Overhead obstacles (a raised shelf or shelf wing above this item).
        const footprint = getWorldAabb2D(item);
        for (const b of blockers) {
          if (b.bottomYCm < itemTopY - 0.5) continue;
          const overlapsX =
            b.aabb.maxX > footprint.minX + 0.5 && b.aabb.minX < footprint.maxX - 0.5;
          const overlapsZ =
            b.aabb.maxZ > footprint.minZ + 0.5 && b.aabb.minZ < footprint.maxZ - 0.5;
          if (!overlapsX || !overlapsZ) continue;
          const gap = b.bottomYCm - itemTopY;
          if (gap < availableTop) {
            availableTop = Math.max(0, gap);
            blockedByLabel = b.label;
          }
        }
      }
      const blocked = availableTop < spec.topCm - 0.5;
      zones.push({
        kind: "top",
        requiredCm: spec.topCm,
        availableCm: Number(availableTop.toFixed(1)),
        blocked,
        blockedByLabel,
        centerCm: [item.xCm, itemTopY + spec.topCm * 0.5, item.zCm],
        sizeCm: [Math.max(10, w * 0.92), spec.topCm, Math.max(10, d * 0.92)],
        bottomYCm: itemTopY,
        rotationDeg: item.rotationDeg,
      });
    }

    if (spec?.swingCm && spec.swingCm > 0) {
      let minEdgeDist = spec.swingCm;
      let blockedById: string | undefined;
      let blockedByLabel: string | undefined;
      for (const b of blockers) {
        if (b.topYCm <= baseYCm + 0.5 || b.bottomYCm >= baseYCm + h - 0.5) continue;
        const dx = Math.max(b.aabb.minX - item.xCm, 0, item.xCm - b.aabb.maxX);
        const dz = Math.max(b.aabb.minZ - item.zCm, 0, item.zCm - b.aabb.maxZ);
        const dist = Math.hypot(dx, dz);
        if (dist < minEdgeDist) {
          minEdgeDist = dist;
          blockedById = b.id;
          blockedByLabel = b.label;
        }
      }
      zones.push({
        kind: "swing",
        requiredCm: spec.swingCm,
        availableCm: Number(minEdgeDist.toFixed(1)),
        blocked: minEdgeDist < spec.swingCm - 0.5,
        blockedById,
        blockedByLabel,
        centerCm: [item.xCm, baseYCm + h * 0.65, item.zCm],
        sizeCm: [spec.swingCm * 2, Math.max(10, h * 0.6), spec.swingCm * 2],
        bottomYCm: baseYCm,
        rotationDeg: 0,
      });
    }

    const hasConflict = zones.some((z) => z.blocked);
    if (hasConflict) conflictCount++;
    result[item.id] = {
      itemId: item.id,
      hasConflict,
      zones,
      mechanismMaxRatio,
      mechanismLabel,
    };
  }

  return {
    items: result,
    conflictCount,
    kneeZone: evaluateUnderDeskKneeZone(desk, items),
  };
}
