/**
 * Pure procession coordinate & depth mathematics for the M4.3 Component Procession.
 *
 * The carousel uses one scalar coordinate: `focal`, expressed in card indices
 * (0 = first candidate, 1.5 = halfway between second and third, etc.).
 *
 * Keeping layout/pose calculation pure makes every geometric invariant (symmetry,
 * monotonicity, clamping, scroll roundtrip, reduced-motion flattening) trivially
 * testable with zero DOM dependencies.
 */

export const PROCESSION_DEPTH = {
  /** Y-axis rotation per slot step away from center (deg). */
  tiltPerStepDeg: 20,
  /** Maximum rotational clamp in card steps (~40 deg at distance >= 2). */
  tiltClampSteps: 2,
  /** Z-axis depth recession per slot step away from center (px). */
  recedePerStepPx: 145,
  /** Maximum depth recession clamp in card steps. */
  recedeClampSteps: 3,
  /** Vertical lift at the focal specimen slot (px). */
  focalLiftPx: 10,
  /** Rate at which Y-lift drops off as distance increases (px/step). */
  liftPerStepPx: 5,
  /** Opacity dropoff per step away from focal center. */
  dimPerStep: 0.22,
  /** Floor opacity so neighbor specimens always stay legible. */
  minOpacity: 0.36,
  /** Distance threshold inside which a card takes the focal frame. */
  focalThreshold: 0.5,
  /** Fallback slab width used before DOM measurements resolve. */
  fallbackCardWidthPx: 320,
  /** Fallback column gap used before DOM measurements resolve. */
  fallbackGapPx: 20,
} as const;

export interface ProcessionPose {
  /** Signed distance in slots relative to the center focal point (`index - focal`). */
  offset: number;
  /** Y rotation in degrees (`-rotateY` turns right neighbors inward toward the stage). */
  rotateY: number;
  /** Depth recession along Z axis (`<= 0`, 0 at exact focal center). */
  recedePx: number;
  /** Slight upward elevation (`>= 0`, peaks at `focalLiftPx`). */
  liftPx: number;
  /** Clamped legibility opacity (`[minOpacity, 1]`). */
  opacity: number;
  /** True when `|offset| < focalThreshold`. */
  isFocal: boolean;
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/**
 * Combined horizontal stride from one specimen center to the next (`cardWidth + gap`).
 * Falls back cleanly if either rendered dimension is missing or zero (e.g., jsdom).
 */
export function measurableStep(cardWidthPx: number, gapPx: number): number {
  const safeWidth =
    Number.isFinite(cardWidthPx) && cardWidthPx > 0
      ? cardWidthPx
      : PROCESSION_DEPTH.fallbackCardWidthPx;
  const safeGap =
    Number.isFinite(gapPx) && gapPx >= 0 ? gapPx : PROCESSION_DEPTH.fallbackGapPx;
  return safeWidth + safeGap;
}

/**
 * Converts a horizontal scroll offset (`scrollLeft`) into a continuous focal index.
 */
export function focalIndexFromScroll(
  scrollLeft: number,
  stepPx: number,
  count: number,
): number {
  if (count <= 1 || !Number.isFinite(stepPx) || stepPx <= 0) return 0;
  if (!Number.isFinite(scrollLeft)) return 0;
  return clamp(scrollLeft / stepPx, 0, count - 1);
}

/**
 * Snaps a continuous focal coordinate to the nearest integer specimen index.
 */
export function nearestIndex(focal: number, count: number): number {
  if (count <= 0) return 0;
  if (!Number.isFinite(focal)) return 0;
  return clamp(Math.round(focal), 0, count - 1);
}

/**
 * Target `scrollLeft` that centers specimen `index` in a symmetrically padded track.
 */
export function centerScrollFor(index: number, stepPx: number, count: number): number {
  if (count <= 1 || !Number.isFinite(stepPx) || stepPx <= 0) return 0;
  const clamped = clamp(Math.round(index), 0, count - 1);
  return clamped * stepPx;
}

/**
 * Symmetric depth pose for a specimen at signed slot distance `offset = index - focal`.
 */
export function poseForOffset(offset: number): ProcessionPose {
  const safe = Number.isFinite(offset) ? offset : 0;
  const distance = Math.abs(safe);

  const tiltSteps = clamp(
    safe,
    -PROCESSION_DEPTH.tiltClampSteps,
    PROCESSION_DEPTH.tiltClampSteps,
  );
  const recedeSteps = clamp(distance, 0, PROCESSION_DEPTH.recedeClampSteps);

  return {
    offset: safe,
    rotateY: -tiltSteps * PROCESSION_DEPTH.tiltPerStepDeg,
    recedePx: -recedeSteps * PROCESSION_DEPTH.recedePerStepPx,
    liftPx: Math.max(0, PROCESSION_DEPTH.focalLiftPx - distance * PROCESSION_DEPTH.liftPerStepPx),
    opacity: clamp(
      1 - distance * PROCESSION_DEPTH.dimPerStep,
      PROCESSION_DEPTH.minOpacity,
      1,
    ),
    isFocal: distance < PROCESSION_DEPTH.focalThreshold,
  };
}

/**
 * Produces the CSS transform string for a pose.
 * Perspective is applied per-specimen so centered symmetry holds at every width.
 * When `reducedMotion` is enabled, 3D transforms collapse cleanly to `"none"`.
 */
export function transformForPose(
  pose: ProcessionPose,
  reducedMotion = false,
  perspectivePx = 1000,
): string {
  if (reducedMotion) return "none";

  return [
    `perspective(${perspectivePx}px)`,
    `rotateY(${pose.rotateY.toFixed(2)}deg)`,
    `translate3d(0, ${pose.liftPx.toFixed(2)}px, ${pose.recedePx.toFixed(2)}px)`,
  ].join(" ");
}
