import { describe, expect, it } from "vitest";

import { isLowEndSignals } from "./devicePerf";

const desktop = {
  cores: 8,
  deviceMemoryGb: 8,
  coarsePointer: false,
  mobileUserAgent: false,
  smallScreen: false,
};

describe("devicePerf low-end detection", () => {
  it("treats a capable desktop as not low-end", () => {
    expect(isLowEndSignals(desktop)).toBe(false);
  });

  it("lets mobile devices without telemetry start in full quality", () => {
    expect(
      isLowEndSignals({ cores: null, deviceMemoryGb: null, coarsePointer: true, mobileUserAgent: false, smallScreen: false }),
    ).toBe(false);
  });

  it("lets 4-core desktops start in full quality and flags ultra-constrained hardware", () => {
    expect(isLowEndSignals({ ...desktop, cores: 4 })).toBe(false);
    expect(isLowEndSignals({ ...desktop, cores: 2 })).toBe(true);
    expect(isLowEndSignals({ ...desktop, cores: 4, deviceMemoryGb: 2 })).toBe(true);
    expect(isLowEndSignals({ ...desktop, cores: 8, deviceMemoryGb: 1 })).toBe(true);
  });

  it("does not flag narrow screens on a capable fine-pointer desktop", () => {
    expect(isLowEndSignals({ ...desktop, smallScreen: true })).toBe(false);
  });

  it("does not flag unknown signals on a fine pointer", () => {
    expect(
      isLowEndSignals({ cores: null, deviceMemoryGb: null, coarsePointer: false, mobileUserAgent: false, smallScreen: false }),
    ).toBe(false);
  });

  it("allows modern multi-core phones to start in full quality", () => {
    expect(
      isLowEndSignals({ cores: 6, deviceMemoryGb: null, coarsePointer: true, mobileUserAgent: true, smallScreen: true }),
    ).toBe(false);
  });
});
