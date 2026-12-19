import { describe, expect, it } from "vitest";

import { evaluateSeatedErgonomics } from "./ergonomicsMath";
import { DESK_PRESETS, ITEM_TEMPLATES } from "./presets";
import type { DeskItem } from "./types";

function makeItem(id: string, kind: DeskItem["kind"], xCm = 0, zCm = 0): DeskItem {
  const tpl = ITEM_TEMPLATES.find((t) => t.kind === kind)!;
  return {
    id,
    kind,
    label: tpl.label,
    widthCm: tpl.widthCm,
    depthCm: tpl.depthCm,
    heightCm: tpl.heightCm,
    xCm,
    zCm,
    rotationDeg: 0,
    placement: kind === "chair" ? "under_desk" : "on_desk",
  };
}

describe("evaluateSeatedErgonomics", () => {
  const desk = DESK_PRESETS[2]!; // Studio 160x80x75

  it("grades A+ when monitor distance, eye level, and keyboard reach are optimal", () => {
    const chair = { ...makeItem("c1", "chair", 0, 56), heightCm: 112 };
    const monitor = makeItem("m1", "monitor", 0, -10);
    const kb = makeItem("k1", "keyboard", 0, 22);
    const report = evaluateSeatedErgonomics(desk, [chair, monitor, kb]);

    expect(report.hasScreen).toBe(true);
    expect(report.distanceStatus).toBe("optimal");
    expect(report.eyeStatus).toBe("optimal");
    expect(report.reachOk).toBe(true);
    expect(report.grade).toBe("A+");
  });

  it("detects too-close monitor and returns C when no screen exists", () => {
    const chair = { ...makeItem("c1", "chair", 0, 35), heightCm: 112 };
    const monitor = makeItem("m1", "monitor", 0, 10);
    const closeReport = evaluateSeatedErgonomics(desk, [chair, monitor]);
    expect(closeReport.distanceStatus).toBe("close");

    const emptyReport = evaluateSeatedErgonomics(desk, [chair]);
    expect(emptyReport.hasScreen).toBe(false);
    expect(emptyReport.grade).toBe("C");
  });
});
