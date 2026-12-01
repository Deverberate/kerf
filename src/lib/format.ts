import type { Unit } from "@/core/generated/Unit";

/** Indian digit grouping, because the catalog's prices are in rupees. */
const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export function formatInr(value: number): string {
  return inr.format(value);
}

/** Renders an engine number with the unit the engine attached to it. */
export function formatQuantity(unit: Unit, value: number): string {
  switch (unit) {
    case "mm":
      return `${value.toFixed(1)} mm`;
    case "watt":
      return `${Math.round(value)} W`;
    case "count":
      return `${value}`;
    case "rupee":
      return formatInr(value);
  }
}

/**
 * A signed difference. The engine's convention is `delta = actual - limit`, so
 * a positive number is always "too big" and a negative one is always "spare".
 */
export function formatDelta(unit: Unit, delta: number): string {
  if (delta === 0) return formatQuantity(unit, 0);
  const sign = delta > 0 ? "+" : "−";
  return `${sign}${formatQuantity(unit, Math.abs(delta))}`;
}

/** `gpu_max_length_mm` → `GPU max length`, used only for data-sheet headings. */
export function humaniseKey(key: string): string {
  const words = key.replace(/_mm$|_w$/, "").replace(/_/g, " ");
  const label = words.charAt(0).toUpperCase() + words.slice(1);
  if (key.endsWith("_mm")) return `${label} (mm)`;
  if (key.endsWith("_w")) return `${label} (W)`;
  return label;
}

export function hostOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}
