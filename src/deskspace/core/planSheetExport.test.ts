import { describe, expect, it } from "vitest";

import { planSheetSize } from "./planSheetExport";

describe("planSheetSize", () => {
  it("defaults to landscape 1920x1080", () => {
    expect(planSheetSize()).toEqual({ width: 1920, height: 1080 });
    expect(planSheetSize("landscape")).toEqual({ width: 1920, height: 1080 });
  });

  it("portrait is 1080x1350 (4:5 feed shape)", () => {
    const size = planSheetSize("portrait");
    expect(size).toEqual({ width: 1080, height: 1350 });
    expect(size.width / size.height).toBeCloseTo(4 / 5);
  });
});
