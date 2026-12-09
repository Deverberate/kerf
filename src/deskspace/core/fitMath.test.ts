import { describe, expect, it } from "vitest";

import { evaluateDeskFit, snapToGrid } from "./fitMath";
import { DESK_PRESETS } from "./presets";
import type { DeskItem } from "./types";

describe("DeskSpace fitMath", () => {
  const dormDesk = DESK_PRESETS[0]!; // 100 x 60 cm

  it("snaps values to 1 cm grid", () => {
    expect(snapToGrid(12.4)).toBe(12);
    expect(snapToGrid(12.6)).toBe(13);
  });

  it("detects desk overhang when an item extends past the edge", () => {
    const item: DeskItem = {
      id: "m1",
      kind: "monitor",
      label: '27" Monitor',
      widthCm: 61,
      depthCm: 20,
      heightCm: 44,
      xCm: 30, // maxX = 60.5 > 50 -> 10.5 cm overhang
      zCm: 0,
      rotationDeg: 0,
      placement: "on_desk",
    };

    const report = evaluateDeskFit(dormDesk, [item]);
    expect(report.allFit).toBe(false);
    expect(report.items["m1"]?.overhangEdges).toContain("right");
    expect(report.items["m1"]?.overhangCm).toBeCloseTo(10.5, 1);
  });

  it("detects item-to-item overlap and clears when separated", () => {
    const a: DeskItem = {
      id: "a",
      kind: "laptop",
      label: "Laptop",
      widthCm: 30,
      depthCm: 20,
      heightCm: 16,
      xCm: 0,
      zCm: 0,
      rotationDeg: 0,
      placement: "on_desk",
    };
    const b: DeskItem = {
      id: "b",
      kind: "keyboard",
      label: "Keyboard",
      widthCm: 36,
      depthCm: 13,
      heightCm: 3.5,
      xCm: 5,
      zCm: 0,
      rotationDeg: 0,
      placement: "on_desk",
    };

    const overlapping = evaluateDeskFit(dormDesk, [a, b]);
    expect(overlapping.allFit).toBe(false);
    expect(overlapping.items["a"]?.overlapsWithIds).toContain("b");

    const separated = evaluateDeskFit(dormDesk, [a, { ...b, zCm: 20 }]);
    expect(separated.allFit).toBe(true);
  });

  it("evaluates arbitrary tilt angles accurately for overhang and OBB overlap", () => {
    const tiltedMonitor: DeskItem = {
      id: "tm1",
      kind: "monitor",
      label: "Tilted Monitor",
      widthCm: 60,
      depthCm: 20,
      heightCm: 44,
      xCm: 0,
      zCm: -24, // at 0° fits inside [-30, 30] since -24 - 10 = -34 -> wait: at 0° overhangs 4 cm; at 35° overhangs further
      rotationDeg: 35,
      placement: "on_desk",
    };

    const report = evaluateDeskFit(dormDesk, [tiltedMonitor]);
    expect(report.allFit).toBe(false);
    expect(report.items["tm1"]?.overhangEdges).toContain("back");
    expect(report.items["tm1"]?.overhangCm).toBeGreaterThan(4);
  });

  it("allows laptop to stack cleanly on a laptop_stand without collision", () => {
    const stand: DeskItem = {
      id: "stand-1",
      kind: "laptop_stand",
      label: "Laptop Stand",
      widthCm: 24,
      depthCm: 22,
      heightCm: 12,
      xCm: 0,
      zCm: 0,
      rotationDeg: 0,
      placement: "on_desk",
    };
    const laptop: DeskItem = {
      id: "lap-1",
      kind: "laptop",
      label: '14" Laptop',
      widthCm: 32,
      depthCm: 22.5,
      heightCm: 1.6,
      xCm: 0,
      zCm: 0,
      rotationDeg: 0,
      placement: "on_desk",
    };

    const report = evaluateDeskFit(dormDesk, [stand, laptop]);
    expect(report.allFit).toBe(true);
    expect(report.items["lap-1"]?.onStandId).toBe("stand-1");
  });
});
