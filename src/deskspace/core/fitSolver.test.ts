import { describe, expect, it } from "vitest";

import { DEFAULT_DEMO_DESK, DEFAULT_DEMO_ITEMS } from "./presets";
import { computeTightestMargin, findBestFitSpot, relocateItemToBestFit } from "./fitSolver";

describe("fitSolver (Will It Fit? 1 cm grid)", () => {
  it("finds a valid spot on the default desk for a small accessory", () => {
    const res = findBestFitSpot(DEFAULT_DEMO_DESK, DEFAULT_DEMO_ITEMS, {
      label: "Audio Hub",
      kind: "audio_interface",
      widthCm: 16,
      depthCm: 11,
      heightCm: 5,
      placement: "on_desk",
    });

    expect(res.fits).toBe(true);
    expect(res.bestSpot).not.toBeNull();
    expect(res.validSpotCount).toBeGreaterThan(0);
    expect(res.verdict).toMatch(/Fits here/i);
  });

  it("reports exact deficit when an item is deeper than the desk", () => {
    const res = findBestFitSpot(DEFAULT_DEMO_DESK, DEFAULT_DEMO_ITEMS, {
      label: "Oversized Gear",
      kind: "monitor",
      widthCm: 60,
      depthCm: 92,
      heightCm: 40,
      placement: "on_desk",
    });

    expect(res.fits).toBe(false);
    expect(res.bestSpot).toBeNull();
    expect(res.neededMoreDepthCm).toBe(12);
    expect(res.verdict).toMatch(/\+12 cm depth/i);
  });

  it("rotates 90 degrees automatically when that unlocks an otherwise impossible fit", () => {
    const emptyDesk = { ...DEFAULT_DEMO_DESK, widthCm: 120, depthCm: 60 };
    const res = findBestFitSpot(emptyDesk, [], {
      label: "Long Rack",
      kind: "desk_shelf",
      widthCm: 50,
      depthCm: 90,
      heightCm: 10,
      placement: "on_desk",
    });

    expect(res.fits).toBe(true);
    expect(res.bestSpot?.rotationDeg).toBe(90);
  });

  it("computes tightest margin badge distance for an on-desk item", () => {
    const desk = { ...DEFAULT_DEMO_DESK, widthCm: 200, depthCm: 80 };
    const item = {
      ...DEFAULT_DEMO_ITEMS[0]!,
      id: "solo",
      kind: "keyboard" as const,
      widthCm: 36,
      depthCm: 14,
      xCm: 0,
      zCm: 29,
      rotationDeg: 0,
      placement: "on_desk" as const,
    };
    const margin = computeTightestMargin(desk, [item], item);
    expect(margin?.distanceCm).toBe(4);
    expect(margin?.targetLabel).toBe("desk edge");
  });

  it("relocates an overlapping existing item to a fitting spot (Place perfectly)", () => {
    const desk = { ...DEFAULT_DEMO_DESK, widthCm: 160, depthCm: 80 };
    const blocker = {
      id: "blocker",
      kind: "monitor" as const,
      label: "Monitor",
      widthCm: 61,
      depthCm: 21,
      heightCm: 44,
      xCm: 0,
      zCm: -20,
      rotationDeg: 0,
      placement: "on_desk" as const,
    };
    const overlapping = {
      ...blocker,
      id: "kb",
      kind: "keyboard" as const,
      label: "Keyboard",
      widthCm: 36,
      depthCm: 14,
      heightCm: 3.5,
      zCm: -20,
    };
    const res = relocateItemToBestFit(desk, [blocker, overlapping], overlapping);
    expect(res.fits).toBe(true);
    expect(res.bestSpot).not.toBeNull();
    const moved = {
      ...overlapping,
      xCm: res.bestSpot!.xCm,
      zCm: res.bestSpot!.zCm,
      rotationDeg: res.bestSpot!.rotationDeg,
    };
    const after = relocateItemToBestFit(desk, [blocker, moved], moved);
    expect(after.bestSpot).not.toBeNull();
  });
});
