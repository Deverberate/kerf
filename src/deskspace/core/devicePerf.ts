export const LITE_MODE_STORAGE_KEY = "deskspace.lite.v1";

export interface DevicePerfSignals {
  cores: number | null;
  deviceMemoryGb: number | null;
  coarsePointer: boolean;
  mobileUserAgent: boolean;
  smallScreen: boolean;
}

export function isLowEndSignals(signals: DevicePerfSignals): boolean {
  if (signals.cores !== null && signals.cores <= 4) return true;
  if (signals.deviceMemoryGb !== null && signals.deviceMemoryGb <= 4) return true;
  // Modern phones/tablets (>4 cores) get full quality + FpsGuardrail fallback;
  // only fall back immediately on mobile when hardware telemetry is unavailable.
  if (
    (signals.coarsePointer || signals.mobileUserAgent) &&
    signals.cores === null &&
    signals.deviceMemoryGb === null
  ) {
    return true;
  }
  return false;
}

export function detectLowEndDevice(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  const nav = navigator as Navigator & { deviceMemory?: number };
  return isLowEndSignals({
    cores: nav.hardwareConcurrency ?? null,
    deviceMemoryGb: nav.deviceMemory ?? null,
    coarsePointer:
      typeof window.matchMedia === "function" &&
      window.matchMedia("(pointer: coarse)").matches,
    mobileUserAgent: /Mobi|Android|iPhone|iPad|iPod/i.test(nav.userAgent ?? ""),
    smallScreen: window.innerWidth < 900,
  });
}

export function loadLiteModePreference(): boolean | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LITE_MODE_STORAGE_KEY);
    if (raw === "1") return true;
    if (raw === "0") return false;
    return null;
  } catch {
    return null;
  }
}

export function saveLiteModePreference(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LITE_MODE_STORAGE_KEY, enabled ? "1" : "0");
  } catch {
    // Ignore quota / private-mode errors.
  }
}
