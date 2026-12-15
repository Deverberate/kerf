import type { DeskItem, DeskSpec } from "./types";

export const VERSION_HISTORY_KEY = "deskspace.versions.v1";
const MAX_VERSIONS = 15;

export interface DeskVersionEntry {
  id: string;
  label: string;
  createdAt: number;
  desk: DeskSpec;
  items: DeskItem[];
}

export interface LayoutDiffResult {
  deskChanges: string[];
  added: Array<{ id: string; label: string }>;
  removed: Array<{ id: string; label: string }>;
  modified: Array<{ id: string; label: string; detail: string }>;
  totalChanges: number;
}

export function loadVersionHistory(): DeskVersionEntry[] {
  try {
    const raw = localStorage.getItem(VERSION_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (v): v is DeskVersionEntry =>
        Boolean(v) &&
        typeof v.id === "string" &&
        typeof v.label === "string" &&
        typeof v.createdAt === "number" &&
        Boolean(v.desk) &&
        Array.isArray(v.items),
    );
  } catch {
    return [];
  }
}

export function persistVersionHistory(entries: readonly DeskVersionEntry[]): void {
  try {
    localStorage.setItem(VERSION_HISTORY_KEY, JSON.stringify(entries.slice(0, MAX_VERSIONS)));
  } catch {
    // ignore storage quota errors
  }
}

export function createVersionEntry(
  desk: DeskSpec,
  items: readonly DeskItem[],
  customLabel?: string,
): DeskVersionEntry {
  const trimmed = customLabel?.trim();
  const label = trimmed || `${desk.widthCm}×${desk.depthCm} · ${items.length} items`;
  return {
    id: `ver_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    label,
    createdAt: Date.now(),
    desk: { ...desk },
    items: items.map((it) => ({ ...it })),
  };
}

export function computeLayoutDiff(
  base: { desk: DeskSpec; items: readonly DeskItem[] },
  current: { desk: DeskSpec; items: readonly DeskItem[] },
): LayoutDiffResult {
  const deskChanges: string[] = [];
  if (
    base.desk.widthCm !== current.desk.widthCm ||
    base.desk.depthCm !== current.desk.depthCm ||
    base.desk.heightCm !== current.desk.heightCm
  ) {
    deskChanges.push(
      `Desk ${base.desk.widthCm}×${base.desk.depthCm} → ${current.desk.widthCm}×${current.desk.depthCm} cm`,
    );
  }
  if (base.desk.material !== current.desk.material) {
    deskChanges.push(`Finish ${base.desk.material} → ${current.desk.material}`);
  }

  const baseById = new Map(base.items.map((it) => [it.id, it]));
  const curById = new Map(current.items.map((it) => [it.id, it]));

  const added: Array<{ id: string; label: string }> = [];
  const removed: Array<{ id: string; label: string }> = [];
  const modified: Array<{ id: string; label: string; detail: string }> = [];

  for (const cur of current.items) {
    const prev = baseById.get(cur.id);
    if (!prev) {
      added.push({ id: cur.id, label: cur.label });
      continue;
    }
    const parts: string[] = [];
    const dx = Math.round(cur.xCm - prev.xCm);
    const dz = Math.round(cur.zCm - prev.zCm);
    if (dx !== 0 || dz !== 0) {
      const segs: string[] = [];
      if (dx !== 0) segs.push(`${dx > 0 ? "+" : ""}${dx}X`);
      if (dz !== 0) segs.push(`${dz > 0 ? "+" : ""}${dz}Z`);
      parts.push(`moved ${segs.join(" ")} cm`);
    }
    if (cur.rotationDeg !== prev.rotationDeg) {
      parts.push(`rotated ${prev.rotationDeg}°→${cur.rotationDeg}°`);
    }
    if (cur.widthCm !== prev.widthCm || cur.depthCm !== prev.depthCm) {
      parts.push(`size ${prev.widthCm}×${prev.depthCm}→${cur.widthCm}×${cur.depthCm}`);
    }
    if (parts.length > 0) {
      modified.push({ id: cur.id, label: cur.label, detail: parts.join(", ") });
    }
  }

  for (const prev of base.items) {
    if (!curById.has(prev.id)) {
      removed.push({ id: prev.id, label: prev.label });
    }
  }

  const totalChanges =
    deskChanges.length + added.length + removed.length + modified.length;

  return { deskChanges, added, removed, modified, totalChanges };
}
