import { describe, expect, it } from "vitest";

import { DESK_PRESETS, ITEM_TEMPLATES } from "./presets";
import type { DeskItem } from "./types";
import { computeLayoutDiff } from "./versionHistory";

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
    placement: "on_desk",
  };
}

describe("versionHistory computeLayoutDiff", () => {
  const baseDesk = DESK_PRESETS[1]!;

  it("reports zero changes for identical layouts", () => {
    const items = [makeItem("m1", "monitor", 0, -20)];
    const diff = computeLayoutDiff({ desk: baseDesk, items }, { desk: { ...baseDesk }, items });
    expect(diff.totalChanges).toBe(0);
    expect(diff.deskChanges).toHaveLength(0);
  });

  it("detects desk resize, added, removed, and moved items", () => {
    const baseItems = [
      makeItem("m1", "monitor", 0, -20),
      makeItem("l1", "lamp", -40, -15),
    ];
    const curItems = [
      makeItem("m1", "monitor", 12, -20),
      makeItem("k1", "keyboard", 0, 10),
    ];
    const curDesk = { ...baseDesk, widthCm: 180 };

    const diff = computeLayoutDiff(
      { desk: baseDesk, items: baseItems },
      { desk: curDesk, items: curItems },
    );

    expect(diff.deskChanges[0]).toContain("180");
    expect(diff.added.map((a) => a.id)).toEqual(["k1"]);
    expect(diff.removed.map((r) => r.id)).toEqual(["l1"]);
    expect(diff.modified[0]?.detail).toContain("+12X");
    expect(diff.totalChanges).toBe(4);
  });
});
