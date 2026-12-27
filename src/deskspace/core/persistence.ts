import { evaluateDeskFit } from "./fitMath";
import { DEFAULT_DEMO_DESK, DEFAULT_DEMO_ITEMS, DESK_PRESETS, ITEM_TEMPLATES, ROOM_MOOD_PRESETS } from "./presets";
import type { CameraMode, DeskItem, DeskItemKind, DeskSpec, LightingMood, RenderStyle, RoomThemeSpec } from "./types";

export const STORAGE_KEY = "deskspace.layout.v7";
export const CURRENT_SCHEMA_VERSION = 2;

export interface ShareViewOptions {
  cameraMode?: CameraMode;
  renderStyle?: RenderStyle;
  mood?: LightingMood;
}

export interface PersistedSceneView {
  renderStyle?: RenderStyle;
  roomTheme?: RoomThemeSpec;
  timeOfDay?: number | null;
}

const VALID_CAMERA_MODES = new Set<CameraMode>(["hero", "top", "seated", "sweep"]);
const VALID_RENDER_STYLES = new Set<RenderStyle>(["toon", "studio", "blueprint"]);
const VALID_MOODS = new Set<LightingMood>(["golden_hour", "studio_overcast", "late_night"]);

const VALID_ITEM_KINDS = new Set<DeskItemKind>(ITEM_TEMPLATES.map((t) => t.kind));
const VALID_DESK_MATERIALS = new Set<DeskSpec["material"]>(["walnut", "matte_black", "birch"]);

function isFiniteNum(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function clampFinite(v: unknown, fallback: number, min: number, max: number): { value: number; valid: boolean } {
  if (!isFiniteNum(v)) return { value: fallback, valid: false };
  const clamped = Math.min(max, Math.max(min, v));
  return { value: clamped, valid: clamped === v };
}

function sanitizeDeskSpec(raw: unknown): { desk: DeskSpec; hadIssues: boolean } | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (!isFiniteNum(r.widthCm) || !isFiniteNum(r.depthCm)) return null;

  let hadIssues = false;
  const w = clampFinite(r.widthCm, DEFAULT_DEMO_DESK.widthCm, 60, 300);
  const d = clampFinite(r.depthCm, DEFAULT_DEMO_DESK.depthCm, 40, 150);
  const h = isFiniteNum(r.heightCm)
    ? clampFinite(r.heightCm, DEFAULT_DEMO_DESK.heightCm, 50, 120)
    : { value: DEFAULT_DEMO_DESK.heightCm, valid: r.heightCm === undefined };
  const x = r.xCm === undefined ? { value: 0, valid: true } : clampFinite(r.xCm, 0, -500, 500);
  const z = r.zCm === undefined ? { value: 0, valid: true } : clampFinite(r.zCm, 0, -500, 500);
  const rot =
    r.rotationDeg === undefined
      ? { value: 0, valid: true }
      : clampFinite(r.rotationDeg, 0, -180, 180);

  if (!w.valid || !d.valid || !h.valid || !x.valid || !z.valid || !rot.valid) {
    hadIssues = true;
  }

  const material = VALID_DESK_MATERIALS.has(r.material as DeskSpec["material"])
    ? (r.material as DeskSpec["material"])
    : DEFAULT_DEMO_DESK.material;

  const desk: DeskSpec = {
    id: typeof r.id === "string" && r.id.trim() ? r.id.slice(0, 64) : "custom",
    label:
      typeof r.label === "string" && r.label.trim()
        ? r.label.slice(0, 80)
        : `Custom · ${w.value}×${d.value}`,
    widthCm: w.value,
    depthCm: d.value,
    heightCm: h.value,
    material,
    xCm: x.value,
    zCm: z.value,
    rotationDeg: rot.value,
    locked: typeof r.locked === "boolean" ? r.locked : undefined,
    underDeskLed: typeof r.underDeskLed === "boolean" ? r.underDeskLed : undefined,
    ledColor: typeof r.ledColor === "string" ? r.ledColor.slice(0, 16) : undefined,
    cableTray: typeof r.cableTray === "boolean" ? r.cableTray : undefined,
  };

  return { desk: normalizeDeskIdentity(desk), hadIssues };
}

const KNOWN_ITEM_EXTRA_KEYS: readonly (keyof DeskItem)[] = [
  "locked",
  "finishColor",
  "finishStyle",
  "accentColor",
  "accentIntensity",
  "markShape",
  "markInitials",
  "markColor",
  "markSize",
  "markOpacity",
  "markOffsetX",
  "markOffsetY",
  "screenMode",
  "screenPattern",
  "animatedWallpaper",
  "screenColor",
  "screenBrightness",
  "screenMediaUrl",
  "screenMediaKind",
  "screenSpan",
  "lidOpen",
  "lidAngleDeg",
  "laptopTiltDeg",
  "monitorStyle",
  "standType",
  "bezelColor",
  "monitorCurve",
  "monitorOrientation",
  "pcCaseStyle",
  "consoleStyle",
  "orientation",
  "panelLook",
  "ventStyle",
  "lampOn",
  "lampStyle",
  "wristRest",
  "standStyle",
  "speakerStyle",
  "speakerPair",
  "micStyle",
  "micArmStyle",
  "audioInterfaceStyle",
  "laptopStandStyle",
  "mousepadStyle",
  "notebookStyle",
  "pianoStyle",
  "printerStyle",
  "printer3dStyle",
  "scannerStyle",
  "noteTitle",
  "noteBody",
  "shelfStyle",
  "standAngleDeg",
  "caseShelfEnabled",
  "rgbEnabled",
  "caseShelfWidthCm",
  "caseShelfDepthCm",
  "caseShelfHeightCm",
  "drawerStyle",
  "drawersOpen",
  "extensionStyle",
  "chairStyle",
  "chairArmrests",
  "chairHeadrest",
  "chairBase",
  "phoneFaceUp",
  "phoneCameraCount",
  "mugStyle",
  "mugDrink",
  "mugFillPct",
  "penStyle",
  "mouseStyle",
  "keyboardStyle",
  "laptopStyle",
  "clearance",
];

function sanitizeDeskItems(rawItems: unknown): { items: DeskItem[]; hadIssues: boolean } | null {
  if (!Array.isArray(rawItems)) return null;
  let hadIssues = false;
  const items: DeskItem[] = [];

  for (let i = 0; i < rawItems.length; i++) {
    const raw = rawItems[i];
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      hadIssues = true;
      continue;
    }
    const r = raw as Record<string, unknown>;
    if (typeof r.kind !== "string" || !VALID_ITEM_KINDS.has(r.kind as DeskItemKind)) {
      hadIssues = true;
      continue;
    }
    const tpl = ITEM_TEMPLATES.find((t) => t.kind === r.kind);
    const w = clampFinite(r.widthCm, tpl?.widthCm ?? 20, 0.4, 300);
    const d = clampFinite(r.depthCm, tpl?.depthCm ?? 20, 0.4, 300);
    const h = clampFinite(r.heightCm, tpl?.heightCm ?? 10, 0.4, 300);
    const x = r.xCm === undefined ? { value: 0, valid: true } : clampFinite(r.xCm, 0, -500, 500);
    const z = r.zCm === undefined ? { value: 0, valid: true } : clampFinite(r.zCm, 0, -500, 500);
    const rot =
      r.rotationDeg === undefined
        ? { value: 0, valid: true }
        : clampFinite(r.rotationDeg, 0, -180, 180);

    if (!w.valid || !d.valid || !h.valid || !x.valid || !z.valid || !rot.valid) {
      hadIssues = true;
    }

    const placement =
      r.placement === "under_desk" || r.placement === "on_desk"
        ? r.placement
        : (tpl?.defaultPlacement ?? "on_desk");

    const extras: Partial<DeskItem> = {};
    for (const key of KNOWN_ITEM_EXTRA_KEYS) {
      if (Object.prototype.hasOwnProperty.call(r, key) && r[key] !== undefined) {
        (extras as Record<string, unknown>)[key] = r[key];
      }
    }

    const item: DeskItem = {
      ...extras,
      id: typeof r.id === "string" && r.id.trim() ? r.id.slice(0, 64) : `item-${r.kind}-${i}`,
      kind: r.kind as DeskItemKind,
      label:
        typeof r.label === "string" && r.label.trim()
          ? r.label.slice(0, 80)
          : (tpl?.label ?? r.kind),
      widthCm: w.value,
      depthCm: d.value,
      heightCm: h.value,
      xCm: x.value,
      zCm: z.value,
      rotationDeg: rot.value,
      placement,
    };
    items.push(item);
  }

  return { items, hadIssues };
}

export function migrateDemoItems(
  items: DeskItem[],
  options?: { backfillDemoAccessories?: boolean },
): DeskItem[] {
  const next = items.map((it) => {
    let updated = it;
    if (
      it.id === "item-drawer-1" &&
      it.kind === "drawer_unit" &&
      it.drawerStyle !== "under_tray" &&
      it.heightCm <= 15
    ) {
      updated = { ...updated, heightCm: 60 };
    }
    if (it.id === "item-pc-1" && it.kind === "pc_case" && it.finishColor === "#d5dbe3") {
      updated = { ...updated, finishColor: "#2a2f38" };
    }
    if (
      (it.id === "item-shelf-1" || it.id === "item-wing-1" || it.id === "item-chair-1") &&
      it.accentColor === "#38bdf8"
    ) {
      updated = {
        ...updated,
        accentColor:
          it.id === "item-chair-1"
            ? "#3b4252"
            : it.id === "item-wing-1"
              ? "#1d222b"
              : "#1b1f26",
      };
    }
    if (it.id === "item-wing-1" && it.xCm === 150 && it.zCm === 10) {
      updated = { ...updated, xCm: 147.5, zCm: -10, extensionStyle: "open_shelf" };
    } else if (it.id === "item-wing-1" && !it.extensionStyle) {
      updated = { ...updated, extensionStyle: "open_shelf" };
    }
    if (it.id === "item-chair-1" && (it.widthCm === 116 || it.zCm >= 106)) {
      updated = {
        ...updated,
        label: "Ergo Mesh",
        widthCm: 64,
        depthCm: 64,
        heightCm: 112,
        xCm: -14,
        zCm: 76,
        chairStyle: "ergo",
        chairBase: "casters",
        finishColor: "#1c2029",
        accentColor: "#3b4252",
      };
    }
    return updated;
  });

  if (options?.backfillDemoAccessories) {
    const hasPhone = next.some((it) => it.kind === "phone");
    const hasMug = next.some((it) => it.kind === "mug");
    const hasPen = next.some((it) => it.kind === "pen");
    for (const def of DEFAULT_DEMO_ITEMS) {
      if (
        (def.kind === "phone" && !hasPhone) ||
        (def.kind === "mug" && !hasMug) ||
        (def.kind === "pen" && !hasPen)
      ) {
        next.push(def);
      }
    }
  }
  return next;
}

export function normalizeDeskIdentity(desk: DeskSpec): DeskSpec {
  if (desk.id === "custom") return desk;
  const match = DESK_PRESETS.find(
    (preset) => preset.widthCm === desk.widthCm && preset.depthCm === desk.depthCm,
  );
  if (!match || (match.id === desk.id && match.label === desk.label)) return desk;
  return { ...desk, id: match.id, label: match.label };
}

function sanitizeSceneView(raw: unknown): PersistedSceneView | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  const view: PersistedSceneView = {};
  if (typeof r.renderStyle === "string" && VALID_RENDER_STYLES.has(r.renderStyle as RenderStyle)) {
    view.renderStyle = r.renderStyle as RenderStyle;
  }
  if (r.roomTheme && typeof r.roomTheme === "object" && !Array.isArray(r.roomTheme)) {
    const rt = r.roomTheme as Record<string, unknown>;
    const mood = VALID_MOODS.has(rt.mood as LightingMood)
      ? (rt.mood as LightingMood)
      : ROOM_MOOD_PRESETS.late_night.mood;
    const fallback = ROOM_MOOD_PRESETS[mood];
    view.roomTheme = {
      mood,
      wallColor: typeof rt.wallColor === "string" && /^#[0-9a-fA-F]{6}$/.test(rt.wallColor) ? rt.wallColor : fallback.wallColor,
      floorColor: typeof rt.floorColor === "string" && /^#[0-9a-fA-F]{6}$/.test(rt.floorColor) ? rt.floorColor : fallback.floorColor,
      accentColor: typeof rt.accentColor === "string" && /^#[0-9a-fA-F]{6}$/.test(rt.accentColor) ? rt.accentColor : fallback.accentColor,
      ...(typeof rt.sceneMode === "string" ? { sceneMode: rt.sceneMode as RoomThemeSpec["sceneMode"] } : {}),
      ...(rt.dimensions && typeof rt.dimensions === "object" && !Array.isArray(rt.dimensions)
        ? {
            dimensions: {
              widthCm: clampFinite((rt.dimensions as Record<string, unknown>).widthCm, 480, 260, 900).value,
              depthCm: clampFinite((rt.dimensions as Record<string, unknown>).depthCm, 360, 260, 900).value,
              heightCm: clampFinite((rt.dimensions as Record<string, unknown>).heightCm, 280, 210, 420).value,
            },
          }
        : {}),
      ...(Array.isArray(rt.items)
        ? {
            items: rt.items
              .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === "object" && !Array.isArray(x)))
              .slice(0, 40)
              .map((it, idx) => ({
                id: typeof it.id === "string" && it.id.trim() ? it.id.slice(0, 64) : `room-item-${idx}`,
                kind: (typeof it.kind === "string" ? it.kind : "plant") as NonNullable<RoomThemeSpec["items"]>[number]["kind"],
                label: typeof it.label === "string" && it.label.trim() ? it.label.slice(0, 48) : "Room Item",
                xCm: clampFinite(it.xCm, 0, -500, 500).value,
                zCm: clampFinite(it.zCm, 0, -500, 500).value,
                ...(isFiniteNum(it.yCm) ? { yCm: clampFinite(it.yCm, 120, 0, 350).value } : {}),
                rotationDeg: clampFinite(it.rotationDeg, 0, -180, 180).value,
                widthCm: clampFinite(it.widthCm, 60, 12, 450).value,
                depthCm: clampFinite(it.depthCm, 40, 2, 350).value,
                heightCm: clampFinite(it.heightCm, 80, 1, 350).value,
                color: typeof it.color === "string" && /^#[0-9a-fA-F]{6}$/.test(it.color) ? it.color : "#4a3324",
                accentColor: typeof it.accentColor === "string" && /^#[0-9a-fA-F]{6}$/.test(it.accentColor) ? it.accentColor : "#38bdf8",
                mod: typeof it.mod === "string" && it.mod.trim() ? it.mod.slice(0, 32) : "standard",
                ...(typeof it.wall === "string" && ["back", "left", "right", "front"].includes(it.wall)
                  ? { wall: it.wall as NonNullable<RoomThemeSpec["items"]>[number]["wall"] }
                  : {}),
                ...(typeof it.curtains === "boolean" ? { curtains: it.curtains } : {}),
                ...(typeof it.curtainsOpen === "boolean" ? { curtainsOpen: it.curtainsOpen } : {}),
                ...(typeof it.doorOpen === "boolean" ? { doorOpen: it.doorOpen } : {}),
              })),
          }
        : {}),
    };
  }
  if (r.timeOfDay === null) {
    view.timeOfDay = null;
  } else if (isFiniteNum(r.timeOfDay)) {
    view.timeOfDay = Math.min(100, Math.max(0, r.timeOfDay));
  }
  return Object.keys(view).length > 0 ? view : undefined;
}

/**
 * Strips session-only `blob:` media URLs before saving to localStorage or share links,
 * falling back `screenMode: "local"` to `"animated"` so restored setups never show a dead screen.
 */
export function sanitizeLayoutForPersistence(
  desk: DeskSpec,
  items: readonly DeskItem[],
  view?: PersistedSceneView,
): { version: number; desk: DeskSpec; items: DeskItem[]; view?: PersistedSceneView } {
  const sanitizedItems = items.map((it) => {
    if (!it.screenMediaUrl && it.screenMode !== "local") return it;
    const isBlob = typeof it.screenMediaUrl === "string" && it.screenMediaUrl.startsWith("blob:");
    if (!isBlob && it.screenMode !== "local") return it;
    if (isBlob || !it.screenMediaUrl) {
      const { screenMediaUrl: _url, screenMediaKind: _kind, ...rest } = it;
      return {
        ...rest,
        screenMode: it.screenMode === "local" ? ("animated" as const) : it.screenMode,
      };
    }
    return it;
  });
  return view
    ? { version: CURRENT_SCHEMA_VERSION, desk, items: sanitizedItems, view }
    : { version: CURRENT_SCHEMA_VERSION, desk, items: sanitizedItems };
}

export function safeStorageSet(key: string, value: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function encodeShareLayoutUrl(
  origin: string,
  desk: DeskSpec,
  items: readonly DeskItem[],
  view?: ShareViewOptions,
): string {
  const clean = sanitizeLayoutForPersistence(desk, items);
  const payload = encodeURIComponent(JSON.stringify(clean));
  const params = new URLSearchParams();
  if (view?.cameraMode) params.set("cam", view.cameraMode);
  if (view?.renderStyle) params.set("style", view.renderStyle);
  if (view?.mood) params.set("mood", view.mood);
  const suffix = params.toString();
  return suffix ? `${origin}/#layout=${payload}&${suffix}` : `${origin}/#layout=${payload}`;
}

export function loadInitialState(): {
  desk: DeskSpec;
  items: DeskItem[];
  loadWarning?: string;
  initialView?: ShareViewOptions;
  savedView?: PersistedSceneView;
} {
  if (typeof window !== "undefined") {
    const hash = window.location.hash;
    if (hash.startsWith("#layout=")) {
      const rawHash = hash.slice(1);
      const hashParams = new URLSearchParams(rawHash);
      const rawLayout = hashParams.get("layout");
      const camParam = hashParams.get("cam");
      const styleParam = hashParams.get("style");
      const moodParam = hashParams.get("mood");
      const initialView: ShareViewOptions = {};
      if (camParam && VALID_CAMERA_MODES.has(camParam as CameraMode)) {
        initialView.cameraMode = camParam as CameraMode;
      }
      if (styleParam && VALID_RENDER_STYLES.has(styleParam as RenderStyle)) {
        initialView.renderStyle = styleParam as RenderStyle;
      }
      if (moodParam && VALID_MOODS.has(moodParam as LightingMood)) {
        initialView.mood = moodParam as LightingMood;
      }

      try {
        const parsed = JSON.parse(rawLayout ?? decodeURIComponent(hash.slice(8))) as {
          desk?: unknown;
          items?: unknown;
        };
        const deskRes = sanitizeDeskSpec(parsed?.desk);
        const itemsRes = sanitizeDeskItems(parsed?.items);
        if (deskRes && itemsRes) {
          const clean = sanitizeLayoutForPersistence(deskRes.desk, itemsRes.items);
          const hadSanitization = deskRes.hadIssues || itemsRes.hadIssues;
          return {
            desk: clean.desk,
            items: migrateDemoItems(clean.items, { backfillDemoAccessories: false }),
            ...(Object.keys(initialView).length > 0 ? { initialView } : {}),
            ...(hadSanitization
              ? {
                  loadWarning:
                    "Some invalid or extreme values in the shared link were adjusted.",
                }
              : {}),
          };
        }
        return {
          desk: DEFAULT_DEMO_DESK,
          items: [...DEFAULT_DEMO_ITEMS],
          loadWarning: "Shared layout link was invalid — loaded default desk.",
        };
      } catch {
        return {
          desk: DEFAULT_DEMO_DESK,
          items: [...DEFAULT_DEMO_ITEMS],
          loadWarning: "Shared layout link was malformed — loaded default desk.",
        };
      }
    }

    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as {
          version?: unknown;
          desk?: unknown;
          items?: unknown;
          view?: unknown;
        };
        const deskRes = sanitizeDeskSpec(parsed?.desk);
        const itemsRes = sanitizeDeskItems(parsed?.items);
        if (deskRes && itemsRes) {
          const clean = sanitizeLayoutForPersistence(deskRes.desk, itemsRes.items);
          const savedView = sanitizeSceneView(parsed?.view);
          const isLegacyUnversioned =
            typeof parsed.version !== "number" || parsed.version < CURRENT_SCHEMA_VERSION;
          return {
            desk: clean.desk,
            items: migrateDemoItems(clean.items, {
              backfillDemoAccessories: isLegacyUnversioned,
            }),
            ...(savedView ? { savedView } : {}),
          };
        }
      }
    } catch {
      // Ignore malformed local storage
    }
  }
  return {
    desk: DEFAULT_DEMO_DESK,
    items: [...DEFAULT_DEMO_ITEMS],
  };
}

export const AB_STORAGE_KEY = "deskspace.ab.v1";
export type LayoutSlotId = "a" | "b";

export interface LayoutSlot {
  desk: DeskSpec;
  items: DeskItem[];
  savedAt: number;
}

export interface LayoutSlots {
  a?: LayoutSlot;
  b?: LayoutSlot;
}

function sanitizeSlot(raw: unknown): LayoutSlot | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const parsed = raw as { desk?: unknown; items?: unknown; savedAt?: unknown };
  const deskRes = sanitizeDeskSpec(parsed.desk);
  const itemsRes = sanitizeDeskItems(parsed.items);
  if (!deskRes || !itemsRes) return undefined;
  const clean = sanitizeLayoutForPersistence(deskRes.desk, itemsRes.items);
  return {
    desk: clean.desk,
    items: migrateDemoItems(clean.items, { backfillDemoAccessories: false }),
    savedAt: typeof parsed.savedAt === "number" ? parsed.savedAt : 0,
  };
}

export function loadLayoutSlots(): LayoutSlots {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(AB_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as { a?: unknown; b?: unknown };
    const slots: LayoutSlots = {};
    const a = sanitizeSlot(parsed.a);
    const b = sanitizeSlot(parsed.b);
    if (a) slots.a = a;
    if (b) slots.b = b;
    return slots;
  } catch {
    return {};
  }
}

export function saveLayoutSlot(
  slotId: LayoutSlotId,
  desk: DeskSpec,
  items: readonly DeskItem[],
): LayoutSlots {
  const slots = loadLayoutSlots();
  const clean = sanitizeLayoutForPersistence(desk, items);
  slots[slotId] = { desk: clean.desk, items: clean.items, savedAt: Date.now() };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(AB_STORAGE_KEY, JSON.stringify(slots));
    } catch {
      // Ignore quota errors; in-memory slot still returned for this session.
    }
  }
  return slots;
}

export function clearLayoutSlot(slotId: LayoutSlotId): LayoutSlots {
  const slots = loadLayoutSlots();
  delete slots[slotId];
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(AB_STORAGE_KEY, JSON.stringify(slots));
    } catch {
      // Ignore quota errors.
    }
  }
  return slots;
}

export interface LayoutComparison {
  currentUsedPct: number;
  slotUsedPct: number;
  usedDeltaPct: number;
  currentIssues: number;
  slotIssues: number;
}

export function compareLayoutToSlot(
  desk: DeskSpec,
  items: readonly DeskItem[],
  slot: LayoutSlot,
): LayoutComparison {
  const current = evaluateDeskFit(desk, items);
  const pinned = evaluateDeskFit(slot.desk, slot.items);
  const currentUsedPct = 100 - current.freeAreaPct;
  const slotUsedPct = 100 - pinned.freeAreaPct;
  return {
    currentUsedPct,
    slotUsedPct,
    usedDeltaPct: currentUsedPct - slotUsedPct,
    currentIssues: current.issueCount,
    slotIssues: pinned.issueCount,
  };
}
