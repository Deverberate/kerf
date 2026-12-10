import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

const roundedBoxCache = new Map<string, RoundedBoxGeometry>();

/**
 * Returns a shared RoundedBoxGeometry keyed by millimeter-quantized dimensions
 * so hero furniture/hardware bevels never churn GPU buffers during drags or resizes.
 */
export function getRoundedBoxGeometry(
  width: number,
  height: number,
  depth: number,
  radius = 0.004,
  segments = 2,
): RoundedBoxGeometry {
  const qw = Math.max(0.004, Math.round(width * 1000) / 1000);
  const qh = Math.max(0.004, Math.round(height * 1000) / 1000);
  const qd = Math.max(0.004, Math.round(depth * 1000) / 1000);
  const maxR = Math.min(qw, qh, qd) * 0.42;
  const qr = Math.min(maxR, Math.max(0.001, Math.round(radius * 1000) / 1000));
  const key = `${qw}:${qh}:${qd}:${qr}:${segments}`;

  let geo = roundedBoxCache.get(key);
  if (!geo) {
    geo = new RoundedBoxGeometry(qw, qh, qd, segments, qr);
    // Preserve sharp box dimensions so Toon mode draws clean single-line ink outlines.
    geo.userData.sharpSize = [qw, qh, qd];
    roundedBoxCache.set(key, geo);
  }
  return geo;
}
