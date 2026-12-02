import { describe, expect, it } from "vitest";

import {
  PROCESSION_DEPTH,
  centerScrollFor,
  clamp,
  focalIndexFromScroll,
  measurableStep,
  nearestIndex,
  poseForOffset,
  transformForPose,
} from "./processionMath";

describe("M4.3 processionMath coordinate & pose invariants", () => {
  it("combines rendered card width + gap and falls back cleanly on missing DOM sizes", () => {
    expect(measurableStep(264, 20)).toBe(284);
    expect(measurableStep(320, 24)).toBe(344);
    expect(measurableStep(312, 0)).toBe(312);

    // jsdom / unmeasured fallback
    expect(measurableStep(0, Number.NaN)).toBe(
      PROCESSION_DEPTH.fallbackCardWidthPx + PROCESSION_DEPTH.fallbackGapPx,
    );
  });

  it("round-trips scrollLeft <-> focal index across breakpoints and clamps bounds", () => {
    const step = measurableStep(320, 24);
    const count = 4;

    expect(centerScrollFor(0, step, count)).toBe(0);
    expect(centerScrollFor(2, step, count)).toBe(2 * step);
    expect(centerScrollFor(99, step, count)).toBe(3 * step);
    expect(centerScrollFor(-5, step, count)).toBe(0);

    expect(focalIndexFromScroll(centerScrollFor(2, step, count), step, count)).toBe(2);
    expect(focalIndexFromScroll(-100, step, count)).toBe(0);
    expect(focalIndexFromScroll(10_000, step, count)).toBe(3);

    expect(nearestIndex(1.49, count)).toBe(1);
    expect(nearestIndex(1.51, count)).toBe(2);
    expect(nearestIndex(-2, count)).toBe(0);
    expect(nearestIndex(9, count)).toBe(3);
  });

  it("preserves exact symmetry, focal threshold, rotation/recession clamping, and min opacity", () => {
    const center = poseForOffset(0);
    expect(center.isFocal).toBe(true);
    expect(center.rotateY).toBe(-0);
    expect(center.recedePx).toBe(-0);
    expect(center.liftPx).toBe(PROCESSION_DEPTH.focalLiftPx);
    expect(center.opacity).toBe(1);

    const right1 = poseForOffset(1);
    const left1 = poseForOffset(-1);
    expect(right1.isFocal).toBe(false);
    expect(left1.isFocal).toBe(false);
    expect(right1.rotateY).toBe(-left1.rotateY);
    expect(right1.recedePx).toBe(left1.recedePx);
    expect(right1.liftPx).toBe(left1.liftPx);
    expect(right1.opacity).toBe(left1.opacity);

    // Rotation saturates at tiltClampSteps (2) and opacity never falls below minOpacity
    const far2 = poseForOffset(2);
    const far10 = poseForOffset(10);
    expect(far10.rotateY).toBe(far2.rotateY);
    expect(far10.recedePx).toBe(-PROCESSION_DEPTH.recedeClampSteps * PROCESSION_DEPTH.recedePerStepPx);
    expect(far10.opacity).toBe(PROCESSION_DEPTH.minOpacity);

    expect(poseForOffset(0.49).isFocal).toBe(true);
    expect(poseForOffset(0.5).isFocal).toBe(false);
  });

  it("flattens 3D transform to 'none' under reduced motion and validates clamp", () => {
    const offCenter = poseForOffset(1);
    expect(transformForPose(offCenter, false)).toContain("perspective(1000px)");
    expect(transformForPose(offCenter, false)).toContain("rotateY(-20.00deg)");
    expect(transformForPose(offCenter, true)).toBe("none");

    expect(clamp(Number.NaN, 1, 5)).toBe(1);
  });
});
