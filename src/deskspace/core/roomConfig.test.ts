import { describe, expect, it } from "vitest";

import {
  ROOM_SCENE_MODE_ORDER,
  ROOM_SCENE_PRESETS,
  buildRoomItemsForSetup,
  resolveRoomDimensions,
} from "./roomConfig";
import type { DeskItem, DeskSpec, RoomItem } from "./types";

interface Box2D {
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const WALL_KINDS = new Set(["door", "window", "mirror", "slat_panel", "wall_art"]);

function halfExtents(w: number, d: number, rotDeg: number) {
  const r = (rotDeg * Math.PI) / 180;
  return {
    hw: (w * Math.abs(Math.cos(r)) + d * Math.abs(Math.sin(r))) / 2,
    hd: (w * Math.abs(Math.sin(r)) + d * Math.abs(Math.cos(r))) / 2,
  };
}

function overlaps(a: Box2D, b: Box2D): boolean {
  return a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
}

function assertNoOverlaps(
  desk: DeskSpec,
  deskItems: DeskItem[],
  roomItems: RoomItem[],
  dims: { widthCm: number; depthCm: number },
) {
  const wallBackZ = -Math.max(desk.depthCm / 2 + 55, dims.depthCm * 0.42);
  const wallFrontZ = wallBackZ + dims.depthCm;
  const wallLeftX = -dims.widthCm / 2;
  const wallRightX = dims.widthCm / 2;

  const deskRot = desk.rotationDeg ?? 0;
  const rotY = (-deskRot * Math.PI) / 180;
  const deskExt = halfExtents(desk.widthCm, desk.depthCm, deskRot);
  const obstacles: Box2D[] = [
    {
      name: "desk",
      minX: desk.xCm - deskExt.hw,
      maxX: desk.xCm + deskExt.hw,
      minZ: desk.zCm - deskExt.hd,
      maxZ: desk.zCm + deskExt.hd,
    },
  ];

  for (const di of deskItems) {
    const wx = desk.xCm + di.xCm * Math.cos(rotY) + di.zCm * Math.sin(rotY);
    const wz = desk.zCm - di.xCm * Math.sin(rotY) + di.zCm * Math.cos(rotY);
    const ext = halfExtents(di.widthCm, di.depthCm, deskRot + (di.rotationDeg ?? 0));
    obstacles.push({
      name: `deskItem:${di.id}`,
      minX: wx - ext.hw,
      maxX: wx + ext.hw,
      minZ: wz - ext.hd,
      maxZ: wz + ext.hd,
    });
  }

  const floorRoomBoxes: Box2D[] = [];
  for (const ri of roomItems) {
    if (ri.kind === "rug" || WALL_KINDS.has(ri.kind)) continue;
    const ext = halfExtents(ri.widthCm, ri.depthCm, ri.rotationDeg);
    const box: Box2D = {
      name: `roomItem:${ri.id}(${ri.kind})`,
      minX: ri.xCm - ext.hw,
      maxX: ri.xCm + ext.hw,
      minZ: ri.zCm - ext.hd,
      maxZ: ri.zCm + ext.hd,
    };

    expect(box.minX, `${box.name} left wall`).toBeGreaterThanOrEqual(wallLeftX);
    expect(box.maxX, `${box.name} right wall`).toBeLessThanOrEqual(wallRightX);
    expect(box.minZ, `${box.name} back wall`).toBeGreaterThanOrEqual(wallBackZ);
    expect(box.maxZ, `${box.name} front wall`).toBeLessThanOrEqual(wallFrontZ);

    for (const obs of obstacles) {
      expect(overlaps(box, obs), `${box.name} overlaps ${obs.name}`).toBe(false);
    }
    for (const other of floorRoomBoxes) {
      expect(overlaps(box, other), `${box.name} overlaps ${other.name}`).toBe(false);
    }
    floorRoomBoxes.push(box);
  }
}

const BASE_DESK: DeskSpec = {
  id: "test-desk",
  label: "Test Desk",
  widthCm: 235,
  depthCm: 80,
  heightCm: 74,
  xCm: 0,
  zCm: 0,
  rotationDeg: 0,
  material: "walnut",
  cableTray: true,
};

const SIDE_EXT: DeskItem = {
  id: "side-ext-1",
  kind: "side_extension",
  label: "Side Extension",
  widthCm: 80,
  depthCm: 60,
  heightCm: 74,
  xCm: 158,
  zCm: 10,
  rotationDeg: 0,
  placement: "under_desk",
};

const CHAIR: DeskItem = {
  id: "chair-1",
  kind: "chair",
  label: "Task Chair",
  widthCm: 66,
  depthCm: 66,
  heightCm: 112,
  xCm: 0,
  zCm: 78,
  rotationDeg: 0,
  placement: "under_desk",
};

describe("buildRoomItemsForSetup collision-free room modes", () => {
  const scenarios: Array<{ label: string; desk: DeskSpec; items: DeskItem[] }> = [
    {
      label: "default 160x80 desk",
      desk: { ...BASE_DESK, widthCm: 160, depthCm: 80, xCm: 0, zCm: 0 },
      items: [CHAIR],
    },
    {
      label: "wide 235x80 desk + right side extension + chair",
      desk: BASE_DESK,
      items: [SIDE_EXT, CHAIR],
    },
    {
      label: "moved-back-right 235x80 desk + right side extension + chair",
      desk: { ...BASE_DESK, xCm: 65, zCm: -75 },
      items: [SIDE_EXT, CHAIR],
    },
    {
      label: "moved-left 180x80 desk + left side extension + chair",
      desk: { ...BASE_DESK, widthCm: 180, xCm: -95, zCm: 40 },
      items: [{ ...SIDE_EXT, xCm: -130, zCm: 10 }, CHAIR],
    },
  ];

  for (const scenario of scenarios) {
    for (const mode of ROOM_SCENE_MODE_ORDER) {
      it(`${mode} has zero overlaps for ${scenario.label}`, () => {
        const preset = ROOM_SCENE_PRESETS[mode];
        const dims = resolveRoomDimensions(
          {
            mood: preset.mood,
            sceneMode: mode,
            wallColor: preset.wallColor,
            floorColor: preset.floorColor,
            accentColor: preset.accentColor,
            dimensions: preset.dimensions,
          },
          scenario.desk,
        );
        const items = buildRoomItemsForSetup(mode, scenario.desk, scenario.items, dims);
        assertNoOverlaps(scenario.desk, scenario.items, items, dims);
      });
    }
  }
});
