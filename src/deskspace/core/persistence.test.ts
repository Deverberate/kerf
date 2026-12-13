import { beforeEach, describe, expect, it } from "vitest";

import {
  CURRENT_SCHEMA_VERSION,
  STORAGE_KEY,
  clearLayoutSlot,
  compareLayoutToSlot,
  encodeShareLayoutUrl,
  loadInitialState,
  loadLayoutSlots,
  migrateDemoItems,
  normalizeDeskIdentity,
  sanitizeLayoutForPersistence,
  saveLayoutSlot,
} from "./persistence";
import { DEFAULT_DEMO_DESK, DEFAULT_DEMO_ITEMS, DESK_PRESETS } from "./presets";
import type { DeskItem, DeskSpec } from "./types";

describe("DeskSpace persistence", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    const stub: Storage = {
      get length() {
        return store.size;
      },
      clear: () => store.clear(),
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, String(v)),
      removeItem: (k: string) => void store.delete(k),
      key: (i: number) => [...store.keys()][i] ?? null,
    };
    Object.defineProperty(window, "localStorage", { value: stub, configurable: true });
    window.location.hash = "";
  });

  it("strips blob: URLs and resets screenMode from local to animated", () => {
    const items: DeskItem[] = [
      {
        id: "mon-1",
        kind: "monitor",
        label: '27" Monitor',
        widthCm: 61,
        depthCm: 21,
        heightCm: 44,
        xCm: 0,
        zCm: 0,
        rotationDeg: 0,
        placement: "on_desk",
        screenMode: "local",
        screenMediaUrl: "blob:local-preview/1234-abcd",
        screenMediaKind: "image",
      },
      {
        id: "mon-2",
        kind: "monitor",
        label: "Secondary",
        widthCm: 54,
        depthCm: 19,
        heightCm: 40,
        xCm: 40,
        zCm: 0,
        rotationDeg: 0,
        placement: "on_desk",
        screenMode: "pattern",
        screenMediaUrl: "/assets/wallpaper.png",
        screenMediaKind: "image",
      },
    ];

    const sanitized = sanitizeLayoutForPersistence(DEFAULT_DEMO_DESK, items);
    expect(sanitized.version).toBe(CURRENT_SCHEMA_VERSION);
    expect(sanitized.items[0]?.screenMode).toBe("animated");
    expect(sanitized.items[0]?.screenMediaUrl).toBeUndefined();
    expect(sanitized.items[0]?.screenMediaKind).toBeUndefined();

    expect(sanitized.items[1]?.screenMode).toBe("pattern");
    expect(sanitized.items[1]?.screenMediaUrl).toBe("/assets/wallpaper.png");
  });

  it("encodeShareLayoutUrl excludes blob: URLs from the encoded hash", () => {
    const items: DeskItem[] = [
      {
        id: "lap-1",
        kind: "laptop",
        label: '14" Laptop',
        widthCm: 32,
        depthCm: 22.5,
        heightCm: 1.6,
        xCm: 0,
        zCm: 0,
        rotationDeg: 0,
        placement: "on_desk",
        screenMode: "local",
        screenMediaUrl: "blob:local-preview/dead-url",
        screenMediaKind: "video",
      },
    ];

    const url = encodeShareLayoutUrl("https://deskspace.local", DEFAULT_DEMO_DESK, items);
    expect(url.startsWith("https://deskspace.local/#layout=")).toBe(true);
    const decoded = JSON.parse(decodeURIComponent(url.split("#layout=")[1]!)) as {
      desk: DeskSpec;
      items: DeskItem[];
    };
    expect(decoded.items[0]?.screenMode).toBe("animated");
    expect(decoded.items[0]?.screenMediaUrl).toBeUndefined();
  });

  it("normalizes desk identity to matching preset unless custom", () => {
    const targetPreset = DESK_PRESETS[1]!;
    const staleDesk: DeskSpec = {
      ...DEFAULT_DEMO_DESK,
      id: "old-id",
      label: "Old Label",
      widthCm: targetPreset.widthCm,
      depthCm: targetPreset.depthCm,
    };
    const normalized = normalizeDeskIdentity(staleDesk);
    expect(normalized.id).toBe(targetPreset.id);
    expect(normalized.label).toBe(targetPreset.label);

    const customDesk: DeskSpec = {
      ...staleDesk,
      id: "custom",
      label: "Custom · 140×70",
    };
    expect(normalizeDeskIdentity(customDesk)).toEqual(customDesk);
  });

  it("migrates legacy demo items without resurrecting deleted accessories by default", () => {
    const legacy: DeskItem[] = [
      {
        id: "item-drawer-1",
        kind: "drawer_unit",
        label: "Drawer",
        widthCm: 36,
        depthCm: 58,
        heightCm: 10,
        xCm: 50,
        zCm: 0,
        rotationDeg: 0,
        placement: "under_desk",
      },
    ];
    const migratedDefault = migrateDemoItems(legacy);
    expect(migratedDefault.find((i) => i.id === "item-drawer-1")?.heightCm).toBe(60);
    expect(migratedDefault.some((i) => i.kind === "phone")).toBe(false);
    expect(migratedDefault.some((i) => i.kind === "mug")).toBe(false);
    expect(migratedDefault.some((i) => i.kind === "pen")).toBe(false);

    const migratedLegacy = migrateDemoItems(legacy, { backfillDemoAccessories: true });
    expect(migratedLegacy.some((i) => i.kind === "phone")).toBe(true);
    expect(migratedLegacy.some((i) => i.kind === "mug")).toBe(true);
    expect(migratedLegacy.some((i) => i.kind === "pen")).toBe(true);
  });

  it("does not resurrect deleted phone/mug/pen across versioned saves or share links", () => {
    const withoutAccessories = DEFAULT_DEMO_ITEMS.filter(
      (it) => it.kind !== "phone" && it.kind !== "mug" && it.kind !== "pen",
    );
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(sanitizeLayoutForPersistence(DEFAULT_DEMO_DESK, withoutAccessories)),
    );
    const loaded = loadInitialState();
    expect(loaded.items.some((i) => i.kind === "phone")).toBe(false);
    expect(loaded.items.some((i) => i.kind === "mug")).toBe(false);
    expect(loaded.items.some((i) => i.kind === "pen")).toBe(false);

    window.location.hash = `#layout=${encodeURIComponent(
      JSON.stringify({ desk: DEFAULT_DEMO_DESK, items: withoutAccessories }),
    )}`;
    const fromHash = loadInitialState();
    expect(fromHash.items.some((i) => i.kind === "phone")).toBe(false);
  });

  it("persists and restores scene lighting mood, renderStyle, and timeOfDay across reloads", () => {
    const cozyView = {
      renderStyle: "studio" as const,
      roomTheme: {
        mood: "golden_hour" as const,
        wallColor: "#2c221d",
        floorColor: "#1d1512",
        accentColor: "#f59e0b",
      },
      timeOfDay: 72,
    };
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(sanitizeLayoutForPersistence(DEFAULT_DEMO_DESK, DEFAULT_DEMO_ITEMS, cozyView)),
    );
    const loaded = loadInitialState();
    expect(loaded.savedView?.renderStyle).toBe("studio");
    expect(loaded.savedView?.roomTheme?.mood).toBe("golden_hour");
    expect(loaded.savedView?.roomTheme?.wallColor).toBe("#2c221d");
    expect(loaded.savedView?.timeOfDay).toBe(72);
  });

  it("handles malformed #layout= hashes safely without NaN or crashes", () => {
    // 1. Corrupt JSON
    window.location.hash = "#layout=%7Bbad-json";
    const badJson = loadInitialState();
    expect(badJson.desk).toEqual(DEFAULT_DEMO_DESK);
    expect(badJson.loadWarning).toBeTruthy();

    // 2. String dimensions -> rejected cleanly
    window.location.hash = `#layout=${encodeURIComponent(
      JSON.stringify({ desk: { widthCm: "abc", depthCm: 80 }, items: [] }),
    )}`;
    const strDims = loadInitialState();
    expect(Number.isFinite(strDims.desk.widthCm)).toBe(true);
    expect(strDims.loadWarning).toBeTruthy();

    // 3. Null / invalid items + extreme values -> filtered and clamped
    window.location.hash = `#layout=${encodeURIComponent(
      JSON.stringify({
        desk: { widthCm: 99999, depthCm: -50, heightCm: 999 },
        items: [
          null,
          { kind: "unknown_kind", widthCm: 10, depthCm: 10, heightCm: 10 },
          { id: "k1", kind: "keyboard", widthCm: "bad", depthCm: 9999, heightCm: 3, xCm: 9999, zCm: 0 },
        ],
      }),
    )}`;
    const extreme = loadInitialState();
    expect(extreme.desk.widthCm).toBe(300);
    expect(extreme.desk.depthCm).toBe(40);
    expect(extreme.desk.heightCm).toBe(120);
    expect(extreme.items).toHaveLength(1);
    expect(extreme.items[0]?.widthCm).toBeGreaterThan(0);
    expect(extreme.items[0]?.depthCm).toBe(300);
    expect(extreme.items[0]?.xCm).toBe(500);
    expect(extreme.loadWarning).toBeTruthy();
  });
});

describe("DeskSpace A/B layout slots", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    const stub: Storage = {
      get length() {
        return store.size;
      },
      clear: () => store.clear(),
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, String(v)),
      removeItem: (k: string) => void store.delete(k),
      key: (i: number) => [...store.keys()][i] ?? null,
    };
    Object.defineProperty(window, "localStorage", { value: stub, configurable: true });
  });

  it("saves, loads, and clears a pinned slot", () => {
    const item: DeskItem = {
      id: "kb-1",
      kind: "keyboard",
      label: "Keyboard",
      widthCm: 36,
      depthCm: 14,
      heightCm: 3.5,
      xCm: 0,
      zCm: 10,
      rotationDeg: 0,
      placement: "on_desk",
    };
    const saved = saveLayoutSlot("a", DEFAULT_DEMO_DESK, [item]);
    expect(saved.a?.items).toHaveLength(1);
    expect(loadLayoutSlots().a?.items[0]?.id).toBe("kb-1");
    const cleared = clearLayoutSlot("a");
    expect(cleared.a).toBeUndefined();
    expect(loadLayoutSlots().a).toBeUndefined();
  });

  it("compares current layout against a pinned slot", () => {
    const pinned = saveLayoutSlot("b", DEFAULT_DEMO_DESK, []);
    const cmp = compareLayoutToSlot(DEFAULT_DEMO_DESK, [], pinned.b!);
    expect(cmp.usedDeltaPct).toBe(0);
    expect(cmp.currentIssues).toBe(cmp.slotIssues);
    clearLayoutSlot("b");
  });

  it("ignores malformed slot storage", () => {
    window.localStorage.setItem("deskspace.ab.v1", "{not json");
    expect(loadLayoutSlots()).toEqual({});
    window.localStorage.removeItem("deskspace.ab.v1");
    window.localStorage.setItem("deskspace.ab.v1", JSON.stringify({ a: { desk: null } }));
    expect(loadLayoutSlots()).toEqual({});
    window.localStorage.removeItem("deskspace.ab.v1");
  });
});
