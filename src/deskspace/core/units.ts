export type LengthUnit = "cm" | "in";

const CM_PER_INCH = 2.54;

export function cmToDisplay(cm: number, unit: LengthUnit): number {
  if (unit === "in") {
    return Number((cm / CM_PER_INCH).toFixed(1));
  }
  return Number(cm.toFixed(1));
}

export function displayToCm(value: number, unit: LengthUnit): number {
  if (unit === "in") {
    return Number((value * CM_PER_INCH).toFixed(1));
  }
  return Number(value.toFixed(1));
}

export function formatLen(cm: number, unit: LengthUnit, withUnit = true): string {
  const num = cmToDisplay(cm, unit);
  const str = Number.isInteger(num) ? String(num) : num.toFixed(1);
  return withUnit ? `${str} ${unit}` : str;
}

export function formatDims(
  wCm: number,
  dCm: number,
  hCm: number | undefined,
  unit: LengthUnit,
): string {
  const w = formatLen(wCm, unit, false);
  const d = formatLen(dCm, unit, false);
  if (typeof hCm === "number") {
    const h = formatLen(hCm, unit, false);
    return `${w}×${d}×${h} ${unit}`;
  }
  return `${w}×${d} ${unit}`;
}
