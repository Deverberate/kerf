import type {
  AdjustmentSuggestion,
  DeskEdge,
  DeskFitReport,
  DeskItem,
  DeskSpec,
  ItemFitStatus,
} from "./types";

interface Vec2 {
  x: number;
  z: number;
}

/**
 * Computes effective footprint dimensions (w, d) before rotation, accounting for
 * flat orientation (PC/console), keyboard wrist rest (+7 cm), and speaker pair.
 */
export function effectiveBaseDimensions(item: DeskItem): { w: number; d: number; h: number } {
  let w = item.widthCm;
  let d = item.depthCm;
  let h = item.heightCm;

  if (item.kind === "monitor" && item.monitorOrientation === "portrait") {
    w = Math.max(18, Math.round(item.heightCm * 0.72));
    h = Math.max(item.heightCm, Math.round(item.widthCm + item.heightCm * 0.28));
  }
  if ((item.kind === "pc_case" || item.kind === "console") && item.orientation === "flat") {
    w = item.heightCm;
    h = item.widthCm;
  }
  if (item.kind === "keyboard" && item.wristRest) {
    d = item.depthCm + 7;
  }
  if (item.kind === "speaker" && item.speakerPair) {
    w = item.widthCm * 2 + 6;
  }

  return { w, d, h };
}

/**
 * Returns the 4 world-space desk-local XZ corners of an arbitrarily rotated desk item.
 */
export function getItemCorners(item: DeskItem): [Vec2, Vec2, Vec2, Vec2] {
  const rad = (item.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const { w, d } = effectiveBaseDimensions(item);
  const hw = w / 2;
  const hd = d / 2;

  const transform = (lx: number, lz: number): Vec2 => ({
    x: item.xCm + lx * cos - lz * sin,
    z: item.zCm + lx * sin + lz * cos,
  });

  return [
    transform(-hw, -hd),
    transform(hw, -hd),
    transform(hw, hd),
    transform(-hw, hd),
  ];
}

export function effectiveFootprint(item: DeskItem): { w: number; d: number } {
  const rad = (item.rotationDeg * Math.PI) / 180;
  const c = Math.abs(Math.cos(rad));
  const s = Math.abs(Math.sin(rad));
  const { w, d } = effectiveBaseDimensions(item);
  return {
    w: w * c + d * s,
    d: w * s + d * c,
  };
}

export function snapToGrid(valueCm: number, stepCm = 1): number {
  if (stepCm <= 0) return valueCm;
  return Math.round(valueCm / stepCm) * stepCm;
}

function obbOverlapCm(a: DeskItem, b: DeskItem): number {
  const cornersA = getItemCorners(a);
  const cornersB = getItemCorners(b);

  const axes: Vec2[] = [];
  for (const corners of [cornersA, cornersB]) {
    for (let i = 0; i < 2; i++) {
      const p0 = corners[i]!;
      const p1 = corners[i + 1]!;
      const ex = p1.x - p0.x;
      const ez = p1.z - p0.z;
      const len = Math.hypot(ex, ez) || 1;
      axes.push({ x: -ez / len, z: ex / len });
    }
  }

  let minOverlap = Infinity;
  for (const axis of axes) {
    let minA = Infinity;
    let maxA = -Infinity;
    for (const p of cornersA) {
      const proj = p.x * axis.x + p.z * axis.z;
      if (proj < minA) minA = proj;
      if (proj > maxA) maxA = proj;
    }

    let minB = Infinity;
    let maxB = -Infinity;
    for (const p of cornersB) {
      const proj = p.x * axis.x + p.z * axis.z;
      if (proj < minB) minB = proj;
      if (proj > maxB) maxB = proj;
    }

    const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
    if (overlap <= 0.1) return 0;
    if (overlap < minOverlap) minOverlap = overlap;
  }

  return Number.isFinite(minOverlap) ? minOverlap : 0;
}

/**
 * Evaluates desk bounds (rotated corner overhang) and SAT OBB item-to-item overlaps.
 * - Mousepads define movement zones underneath keyboards/mice without colliding.
 * - Laptops placed over a laptop_stand stack cleanly on top of the stand.
 */
export function evaluateDeskFit(desk: DeskSpec, items: readonly DeskItem[]): DeskFitReport {
  const halfW = desk.widthCm / 2;
  const halfD = desk.depthCm / 2;

  const statuses: Record<string, ItemFitStatus> = {};
  for (const item of items) {
    statuses[item.id] = {
      fits: true,
      overhangCm: 0,
      overhangEdges: [],
      overlapsWithIds: [],
      maxOverlapCm: 0,
      onStandId: null,
    };
  }

  // 1. Bounds / overhang check using rotated corners (skip floor furniture placed around the desk)
  for (const item of items) {
    if (
      item.kind === "chair" ||
      item.kind === "side_extension" ||
      (item.kind === "drawer_unit" && item.placement === "under_desk")
    ) {
      continue;
    }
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

    const edges: DeskEdge[] = [];
    let maxOverhang = 0;

    if (minX < -halfW - 0.05) {
      edges.push("left");
      maxOverhang = Math.max(maxOverhang, -halfW - minX);
    }
    if (maxX > halfW + 0.05) {
      edges.push("right");
      maxOverhang = Math.max(maxOverhang, maxX - halfW);
    }
    if (minZ < -halfD - 0.05) {
      edges.push("back");
      maxOverhang = Math.max(maxOverhang, -halfD - minZ);
    }
    if (maxZ > halfD + 0.05) {
      edges.push("front");
      maxOverhang = Math.max(maxOverhang, maxZ - halfD);
    }

    if (edges.length > 0) {
      const st = statuses[item.id];
      if (st) {
        st.fits = false;
        st.overhangEdges = edges;
        st.overhangCm = Number(maxOverhang.toFixed(1));
      }
    }
  }

  // 2. Pairwise OBB collision on the same placement layer
  for (let i = 0; i < items.length; i++) {
    const a = items[i];
    if (!a || a.kind === "mousepad") continue;

    for (let j = i + 1; j < items.length; j++) {
      const b = items[j];
      if (!b || b.kind === "mousepad") continue;
      const placementMismatch = a.placement !== b.placement;
      // Desk wings/extensions can support on-desk items even if stored as under_desk furniture.
      const crossPlacementSupport =
        placementMismatch &&
        ((a.kind === "side_extension" && b.placement === "on_desk") ||
         (b.kind === "side_extension" && a.placement === "on_desk"));
      if (placementMismatch && !crossPlacementSupport) continue;

      const overlap = obbOverlapCm(a, b);
      if (overlap > 0.1) {
        // Allow laptop + laptop_stand stacking!
        if (
          (a.kind === "laptop" && b.kind === "laptop_stand") ||
          (b.kind === "laptop" && a.kind === "laptop_stand")
        ) {
          const laptopId = a.kind === "laptop" ? a.id : b.id;
          const standId = a.kind === "laptop_stand" ? a.id : b.id;
          if (statuses[laptopId]) {
            statuses[laptopId]!.onStandId = standId;
          }
          continue;
        }

        // Allow common desk gear to sit on a desk_shelf, and any on-desk item to sit on a side_extension wing
        const shelfStackKinds = new Set([
          "monitor",
          "speaker",
          "lamp",
          "audio_interface",
          "notebook",
          "laptop",
          "phone",
          "mug",
          "pen",
        ]);
        const aIsWing = a.kind === "side_extension" && b.placement === "on_desk";
        const bIsWing = b.kind === "side_extension" && a.placement === "on_desk";
        const aIsShelf = a.kind === "desk_shelf" && shelfStackKinds.has(b.kind);
        const bIsShelf = b.kind === "desk_shelf" && shelfStackKinds.has(a.kind);
        if (aIsWing || bIsWing || aIsShelf || bIsShelf) {
          const aIsSupport = aIsWing || aIsShelf;
          const topId = aIsSupport ? b.id : a.id;
          const shelfId = aIsSupport ? a.id : b.id;
          const topSt = statuses[topId];
          if (topSt) {
            topSt.onStandId = shelfId;
            if (aIsWing || bIsWing) {
              topSt.overhangEdges = [];
              topSt.overhangCm = 0;
              if (topSt.overlapsWithIds.length === 0) {
                topSt.fits = true;
              }
            }
          }
          continue;
        }

        const minOverlap = Number(overlap.toFixed(1));
        const stA = statuses[a.id];
        const stB = statuses[b.id];
        if (stA && stB) {
          stA.fits = false;
          stB.fits = false;
          stA.overlapsWithIds.push(b.id);
          stB.overlapsWithIds.push(a.id);
          stA.maxOverlapCm = Math.max(stA.maxOverlapCm, minOverlap);
          stB.maxOverlapCm = Math.max(stB.maxOverlapCm, minOverlap);
        }
      }
    }
  }

  // 2b. Check mousepads & any remaining on-desk items sitting on a side_extension / extra table
  const sideExtensions = items.filter((it) => it.kind === "side_extension");
  if (sideExtensions.length > 0) {
    for (const item of items) {
      if (item.placement !== "on_desk") continue;
      const st = statuses[item.id];
      if (!st || st.onStandId) continue;
      for (const wing of sideExtensions) {
        if (obbOverlapCm(item, wing) > 0.1) {
          st.onStandId = wing.id;
          st.overhangEdges = [];
          st.overhangCm = 0;
          if (st.overlapsWithIds.length === 0) st.fits = true;
          break;
        }
      }
    }
  }

  // 2c. Propagate extra-table/wing support through nested stacks (e.g. laptop -> stand -> table, monitor -> shelf -> table)
  const itemsById = new Map(items.map((it) => [it.id, it]));
  for (const item of items) {
    const st = statuses[item.id];
    if (!st || !st.onStandId) continue;
    let curId: string | null = st.onStandId;
    let depth = 0;
    let supportedByWing = false;
    while (curId && depth < 6) {
      const sup = itemsById.get(curId);
      if (!sup) break;
      if (sup.kind === "side_extension") {
        supportedByWing = true;
        break;
      }
      curId = statuses[sup.id]?.onStandId ?? null;
      depth++;
    }
    if (supportedByWing) {
      st.overhangEdges = [];
      st.overhangCm = 0;
      if (st.overlapsWithIds.length === 0) st.fits = true;
    }
  }

  // 3. Free desk surface percentage
  const deskArea = Math.max(1, desk.widthCm * desk.depthCm);
  let usedArea = 0;
  for (const item of items) {
    if (item.placement !== "on_desk" || item.kind === "mousepad") continue;
    if (statuses[item.id]?.onStandId) continue;
    const { w, d } = effectiveBaseDimensions(item);
    usedArea += w * d;
  }

  // 4. Under-desk chassis shelf support: PC case can be placed on an enabled shelf.
  for (const pc of items) {
    if (pc.kind !== "pc_case" || pc.placement !== "under_desk") continue;
    if (pc.caseShelfEnabled) {
      const st = statuses[pc.id];
      if (st) st.onStandId = `shelf:${pc.id}`;
      continue;
    }
    // Without a shelf, a floor-standing PC case should be treated as supported by floor (no overhang issues).
    // Overlaps are still reported by OBB checks.
    const st = statuses[pc.id];
    if (st) {
      st.overhangCm = 0;
      st.overhangEdges = [];
      // keep overlaps as-is; if only overhang was causing failure, clear it
      if (st.overlapsWithIds.length === 0) st.fits = true;
    }
  }
  const freeAreaPct = Math.max(
    0,
    Math.min(100, Math.round(((deskArea - usedArea) / deskArea) * 100)),
  );

  const failing = Object.values(statuses).filter((s) => !s.fits);
  const allFit = failing.length === 0;
  const summary = allFit
    ? `All ${items.length} items fit · ${freeAreaPct}% free surface`
    : `${failing.length} ${failing.length === 1 ? "item" : "items"} need adjustment`;

  return {
    allFit,
    issueCount: failing.length,
    freeAreaPct,
    items: statuses,
    summary,
  };
}

export function getAdjustmentSuggestions(
  desk: DeskSpec,
  items: readonly DeskItem[],
  report: DeskFitReport,
): AdjustmentSuggestion[] {
  const byId = new Map(items.map((it) => [it.id, it]));
  const suggestions: AdjustmentSuggestion[] = [];

  for (const item of items) {
    const st = report.items[item.id];
    if (!st || st.fits) continue;

    const reasons: string[] = [];
    if (st.overhangEdges.length > 0) {
      reasons.push(`Overhangs ${st.overhangEdges.join(" & ")} edge by ${st.overhangCm} cm`);
    }
    if (st.overlapsWithIds.length > 0) {
      const names = st.overlapsWithIds
        .map((id) => byId.get(id)?.label ?? "another item")
        .slice(0, 2)
        .join(", ");
      reasons.push(`Overlaps ${names} (${st.maxOverlapCm} cm)`);
    }

    let bestX: number | null = null;
    let bestZ: number | null = null;
    let bestDist = Infinity;

    const halfW = desk.widthCm / 2;
    const halfD = desk.depthCm / 2;
    const hasSideWing = items.some((it) => it.kind === "side_extension");
    const itemIdx = items.findIndex((it) => it.id === item.id);
    const testItems = [...items];
    const candidate: DeskItem = { ...item };
    if (itemIdx >= 0) testItems[itemIdx] = candidate;

    const testCandidate = (cx: number, cz: number) => {
      const dist = Math.hypot(cx - item.xCm, cz - item.zCm);
      if (dist >= bestDist) return;
      candidate.xCm = cx;
      candidate.zCm = cz;
      const testStatus = evaluateDeskFit(desk, testItems).items[item.id];
      if (testStatus?.fits) {
        bestDist = dist;
        bestX = cx;
        bestZ = cz;
      }
    };

    if (item.kind === "side_extension") {
      const { w: wingW, d: wingD } = effectiveFootprint(item);
      const minX = -halfW - wingW - 20;
      const maxX = halfW + wingW + 20;
      const minZ = -halfD - wingD - 20;
      const maxZ = halfD + wingD + 20;
      for (let dx = minX; dx <= maxX; dx += 4) {
        for (let dz = minZ; dz <= maxZ; dz += 4) {
          // Never place a side wing inside the main desk footprint
          if (Math.abs(dx) < halfW + wingW * 0.45 && Math.abs(dz) < halfD + wingD * 0.45) {
            continue;
          }
          testCandidate(Math.round(dx), Math.round(dz));
        }
      }
    } else {
      const { w: effW, d: effD } = effectiveFootprint(item);
      const canClampToDesk =
        item.placement === "on_desk" &&
        !hasSideWing &&
        item.rotationDeg % 90 === 0;
      const minX = canClampToDesk ? -halfW + effW / 2 : -halfW;
      const maxX = canClampToDesk ? halfW - effW / 2 : halfW;
      const minZ = canClampToDesk ? -halfD + effD / 2 : -halfD;
      const maxZ = canClampToDesk ? halfD - effD / 2 : halfD;

      if (minX <= maxX && minZ <= maxZ) {
        for (let dx = minX; dx <= maxX; dx += 4) {
          for (let dz = minZ; dz <= maxZ; dz += 4) {
            testCandidate(Math.round(dx), Math.round(dz));
          }
        }
        // Always check clamped boundaries in case step=4 stepped past the edge
        testCandidate(Math.round(minX), Math.round(Math.max(minZ, Math.min(maxZ, item.zCm))));
        testCandidate(Math.round(maxX), Math.round(Math.max(minZ, Math.min(maxZ, item.zCm))));
        if (bestX !== null && bestZ !== null) {
          const rMinX = Math.max(minX, bestX - 3);
          const rMaxX = Math.min(maxX, bestX + 3);
          const rMinZ = Math.max(minZ, bestZ - 3);
          const rMaxZ = Math.min(maxZ, bestZ + 3);
          for (let dx = rMinX; dx <= rMaxX; dx += 1) {
            for (let dz = rMinZ; dz <= rMaxZ; dz += 1) {
              testCandidate(Math.round(dx), Math.round(dz));
            }
          }
        }
      }
    }

    let actionLabel = "Resize desk or item to fit";
    if (bestX !== null && bestZ !== null) {
      const dx = Number((bestX - item.xCm).toFixed(1));
      const dz = Number((bestZ - item.zCm).toFixed(1));
      const parts: string[] = [];
      if (dx !== 0) parts.push(`${Math.abs(dx)} cm ${dx > 0 ? "right" : "left"}`);
      if (dz !== 0) parts.push(`${Math.abs(dz)} cm ${dz > 0 ? "forward" : "back"}`);
      actionLabel = parts.length > 0 ? `Move ${parts.join(", ")}` : "Snap to fit";
    }

    suggestions.push({
      itemId: item.id,
      itemLabel: item.label,
      reasons,
      actionLabel,
      suggestedXCm: bestX,
      suggestedZCm: bestZ,
    });
  }

  return suggestions;
}
