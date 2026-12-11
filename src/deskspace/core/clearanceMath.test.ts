import { describe, expect, it } from "vitest";

import { evaluateClearances, evaluateUnderDeskKneeZone } from "./clearanceMath";
import { evaluateDeskFit } from "./fitMath";
import { DEFAULT_DEMO_DESK, DEFAULT_DEMO_ITEMS } from "./presets";
import type { DeskItem } from "./types";

describe("clearanceMath", () => {
  it("keeps default demo layout clear without unexpected drawer/laptop/pc conflicts", () => {
    const fit = evaluateDeskFit(DEFAULT_DEMO_DESK, DEFAULT_DEMO_ITEMS);
    const evalRes = evaluateClearances(DEFAULT_DEMO_DESK, DEFAULT_DEMO_ITEMS, fit);
    expect(evalRes.kneeZone.comfortable).toBe(true);
    expect(evalRes.items["item-drawer-1"]?.mechanismMaxRatio).toBe(1);
    // The demo layout is the first impression: it must open with zero clearance
    // alerts, or the status pill contradicts the scene on load.
    expect(evalRes.conflictCount).toBe(0);
  });

  it("clamps drawer pull-out ratio when an obstacle blocks its front axis", () => {
    const drawer: DeskItem = {
      id: "d1",
      kind: "drawer_unit",
      label: "3-Drawer Pedestal",
      widthCm: 40,
      depthCm: 50,
      heightCm: 60,
      xCm: 0,
      zCm: 0,
      rotationDeg: 0,
      placement: "under_desk",
      drawerStyle: "3_drawer",
      clearance: { frontCm: 45 },
    };
    const chair: DeskItem = {
      id: "c1",
      kind: "chair",
      label: "Blocker Chair",
      widthCm: 60,
      depthCm: 40,
      heightCm: 100,
      xCm: 0,
      zCm: 65, // edge starts at z=45 -> 20 cm in front of drawer front edge (z=25)
      rotationDeg: 0,
      placement: "under_desk",
    };
    const fit = evaluateDeskFit(DEFAULT_DEMO_DESK, [drawer, chair]);
    const evalRes = evaluateClearances(DEFAULT_DEMO_DESK, [drawer, chair], fit);
    const dStatus = evalRes.items["d1"]!;
    expect(dStatus.hasConflict).toBe(true);
    expect(dStatus.mechanismMaxRatio).toBeLessThan(0.6);
    expect(dStatus.mechanismLabel).toBe("20 / 45 cm");
  });

  it("computes under-desk knee legroom width between left drawer and desk right leg", () => {
    const knee = evaluateUnderDeskKneeZone(DEFAULT_DEMO_DESK, DEFAULT_DEMO_ITEMS);
    expect(knee.widthCm).toBeGreaterThan(100);
    expect(knee.comfortable).toBe(true);
  });
});
