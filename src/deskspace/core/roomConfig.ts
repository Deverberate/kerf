import type {
  DeskItem,
  DeskSpec,
  LightingMood,
  RoomDimensions,
  RoomItem,
  RoomItemKind,
  RoomSceneMode,
  RoomThemeSpec,
  RoomWall,
} from "./types";

export const DEFAULT_ROOM_DIMENSIONS: RoomDimensions = {
  widthCm: 480,
  depthCm: 360,
  heightCm: 280,
};

export interface RoomItemTemplate {
  kind: RoomItemKind;
  label: string;
  category: "furniture" | "architecture" | "decor";
  widthCm: number;
  depthCm: number;
  heightCm: number;
  color: string;
  accentColor: string;
  mods: { id: string; label: string }[];
  defaultMod: string;
  wallMounted?: boolean;
  defaultWall?: RoomWall;
  defaultYCm?: number;
}

export const ROOM_ITEM_CATALOG: readonly RoomItemTemplate[] = [
  {
    kind: "bed",
    label: "Bed",
    category: "furniture",
    widthCm: 112,
    depthCm: 196,
    heightCm: 52,
    color: "#755138",
    accentColor: "#9e5038",
    mods: [
      { id: "platform", label: "Platform" },
      { id: "slatted", label: "Slatted" },
      { id: "minimal", label: "Minimal" },
    ],
    defaultMod: "slatted",
  },
  {
    kind: "door",
    label: "Door",
    category: "architecture",
    widthCm: 92,
    depthCm: 12,
    heightCm: 212,
    color: "#5b402d",
    accentColor: "#d4a55b",
    mods: [
      { id: "panel", label: "Panel" },
      { id: "flush", label: "Flush" },
      { id: "glass", label: "Frosted" },
    ],
    defaultMod: "panel",
    wallMounted: true,
    defaultWall: "front",
  },
  {
    kind: "window",
    label: "Window",
    category: "architecture",
    widthCm: 140,
    depthCm: 14,
    heightCm: 132,
    color: "#e2e8f0",
    accentColor: "#c8b39b",
    mods: [
      { id: "modern", label: "Modern" },
      { id: "grid", label: "Grid" },
      { id: "tall", label: "Tall" },
    ],
    defaultMod: "modern",
    wallMounted: true,
    defaultWall: "back",
    defaultYCm: 146,
  },
  {
    kind: "nightstand",
    label: "Nightstand",
    category: "furniture",
    widthCm: 44,
    depthCm: 38,
    heightCm: 50,
    color: "#755138",
    accentColor: "#ffba6b",
    mods: [
      { id: "with_lamp", label: "With Lamp" },
      { id: "clean", label: "Clean Top" },
    ],
    defaultMod: "with_lamp",
  },
  {
    kind: "wardrobe",
    label: "Wardrobe",
    category: "furniture",
    widthCm: 110,
    depthCm: 58,
    heightCm: 204,
    color: "#4e3626",
    accentColor: "#d4a55b",
    mods: [
      { id: "double", label: "Double Door" },
      { id: "sliding", label: "Sliding" },
    ],
    defaultMod: "double",
  },
  {
    kind: "bookshelf",
    label: "Bookshelf",
    category: "furniture",
    widthCm: 96,
    depthCm: 34,
    heightCm: 184,
    color: "#9a7652",
    accentColor: "#27303f",
    mods: [
      { id: "open", label: "Open Steel" },
      { id: "wood", label: "Full Wood" },
    ],
    defaultMod: "open",
  },
  {
    kind: "lounge_chair",
    label: "Lounge Seat",
    category: "furniture",
    widthCm: 72,
    depthCm: 68,
    heightCm: 76,
    color: "#232a36",
    accentColor: "#4a3324",
    mods: [
      { id: "armchair", label: "Armchair" },
      { id: "loveseat", label: "Loveseat" },
      { id: "beanbag", label: "Beanbag" },
    ],
    defaultMod: "armchair",
  },
  {
    kind: "credenza",
    label: "Cabinet",
    category: "furniture",
    widthCm: 112,
    depthCm: 42,
    heightCm: 58,
    color: "#3c2a1e",
    accentColor: "#38bdf8",
    mods: [
      { id: "credenza", label: "Credenza" },
      { id: "mini_fridge", label: "Mini Fridge" },
      { id: "drawers", label: "Drawers" },
    ],
    defaultMod: "credenza",
  },
  {
    kind: "floor_lamp",
    label: "Floor Lamp",
    category: "decor",
    widthCm: 34,
    depthCm: 34,
    heightCm: 168,
    color: "#1e2430",
    accentColor: "#ffbd73",
    mods: [
      { id: "drum", label: "Drum Shade" },
      { id: "arc", label: "Arc" },
      { id: "led_bar", label: "LED Bar" },
    ],
    defaultMod: "drum",
  },
  {
    kind: "slat_panel",
    label: "Slat Panel",
    category: "architecture",
    widthCm: 220,
    depthCm: 5,
    heightCm: 210,
    color: "#4a3324",
    accentColor: "#38bdf8",
    mods: [
      { id: "with_led", label: "LED Cove" },
      { id: "clean", label: "Clean Wood" },
    ],
    defaultMod: "with_led",
    wallMounted: true,
    defaultWall: "back",
    defaultYCm: 124,
  },
  {
    kind: "mirror",
    label: "Mirror",
    category: "decor",
    widthCm: 56,
    depthCm: 5,
    heightCm: 162,
    color: "#4e3424",
    accentColor: "#c7d4e2",
    mods: [
      { id: "rect", label: "Rectangle" },
      { id: "arched", label: "Arched" },
    ],
    defaultMod: "rect",
    wallMounted: true,
    defaultWall: "left",
    defaultYCm: 84,
  },
  {
    kind: "wall_art",
    label: "Wall Art",
    category: "decor",
    widthCm: 56,
    depthCm: 4,
    heightCm: 72,
    color: "#181c24",
    accentColor: "#d98236",
    mods: [
      { id: "minimal", label: "Minimal" },
      { id: "pegboard", label: "Pegboard" },
      { id: "neon", label: "Neon Bar" },
    ],
    defaultMod: "minimal",
    wallMounted: true,
    defaultWall: "left",
    defaultYCm: 142,
  },
  {
    kind: "plant",
    label: "Floor Plant",
    category: "decor",
    widthCm: 36,
    depthCm: 36,
    heightCm: 76,
    color: "#b36a4b",
    accentColor: "#3d7d59",
    mods: [
      { id: "fiddle", label: "Broadleaf" },
      { id: "snake", label: "Snake" },
      { id: "bonsai", label: "Cluster" },
    ],
    defaultMod: "fiddle",
  },
  {
    kind: "rug",
    label: "Area Rug",
    category: "decor",
    widthCm: 235,
    depthCm: 172,
    heightCm: 1,
    color: "#1f2634",
    accentColor: "#334155",
    mods: [
      { id: "woven", label: "Woven" },
      { id: "bordered", label: "Bordered" },
      { id: "striped", label: "Striped" },
      { id: "round", label: "Round" },
      { id: "shag", label: "Shag" },
    ],
    defaultMod: "woven",
  },
];

export const ROOM_ITEM_TEMPLATE_MAP: Record<RoomItemKind, RoomItemTemplate> = Object.fromEntries(
  ROOM_ITEM_CATALOG.map((t) => [t.kind, t]),
) as Record<RoomItemKind, RoomItemTemplate>;

let roomItemSeq = 1;

export function createRoomItem(kind: RoomItemKind, overrides: Partial<RoomItem> = {}): RoomItem {
  const tpl = ROOM_ITEM_TEMPLATE_MAP[kind];
  return {
    id: `room-${kind}-${Date.now().toString(36)}-${(roomItemSeq++).toString(36)}`,
    kind,
    label: tpl.label,
    xCm: 0,
    zCm: 0,
    yCm: tpl.defaultYCm,
    rotationDeg: 0,
    widthCm: tpl.widthCm,
    depthCm: tpl.depthCm,
    heightCm: tpl.heightCm,
    color: tpl.color,
    accentColor: tpl.accentColor,
    mod: tpl.defaultMod,
    wall: tpl.defaultWall,
    curtains: kind === "window" ? true : undefined,
    curtainsOpen: kind === "window" ? true : undefined,
    doorOpen: kind === "door" ? false : undefined,
    locked: true,
    ...overrides,
  };
}

export interface RoomScenePreset {
  id: RoomSceneMode;
  label: string;
  mood: LightingMood;
  wallColor: string;
  floorColor: string;
  accentColor: string;
  dimensions: RoomDimensions;
  buildDefaultItems: () => RoomItem[];
}

export const ROOM_SCENE_PRESETS: Record<RoomSceneMode, RoomScenePreset> = {
  dark_studio: {
    id: "dark_studio",
    label: "Dark Studio",
    mood: "late_night",
    wallColor: "#1b2230",
    floorColor: "#111620",
    accentColor: "#38bdf8",
    dimensions: { widthCm: 580, depthCm: 420, heightCm: 280 },
    buildDefaultItems: () => [
      createRoomItem("slat_panel", {
        id: "ds-slat",
        xCm: -35,
        widthCm: 222,
        heightCm: 210,
        yCm: 124,
        wall: "back",
        mod: "with_led",
        color: "#4a3324",
        accentColor: "#38bdf8",
      }),
      createRoomItem("credenza", {
        id: "ds-credenza",
        xCm: 205,
        zCm: -148,
        mod: "credenza",
        color: "#3c2a1e",
        accentColor: "#38bdf8",
      }),
      createRoomItem("lounge_chair", {
        id: "ds-chair",
        xCm: 220,
        zCm: 132,
        rotationDeg: -38,
        mod: "armchair",
        color: "#232a36",
        accentColor: "#4a3324",
      }),
      createRoomItem("floor_lamp", {
        id: "ds-lamp",
        xCm: -242,
        zCm: -136,
        mod: "drum",
        color: "#1e2430",
        accentColor: "#ffbd73",
      }),
      createRoomItem("plant", {
        id: "ds-plant",
        xCm: -242,
        zCm: 145,
        mod: "fiddle",
        color: "#1e2430",
        accentColor: "#2e6e52",
      }),
      createRoomItem("door", {
        id: "ds-door",
        xCm: 160,
        wall: "front",
        doorOpen: false,
        color: "#2a2f3a",
        accentColor: "#cbd5e1",
      }),
      createRoomItem("rug", {
        id: "ds-rug",
        xCm: 0,
        zCm: 22,
        widthCm: 235,
        depthCm: 172,
        heightCm: 1,
        mod: "woven",
        color: "#1b202b",
        accentColor: "#303849",
      }),
    ],
  },
  cozy_bedroom: {
    id: "cozy_bedroom",
    label: "Cozy Bedroom",
    mood: "golden_hour",
    wallColor: "#3a2a24",
    floorColor: "#2a1f1a",
    accentColor: "#ffbf7a",
    dimensions: { widthCm: 640, depthCm: 440, heightCm: 280 },
    buildDefaultItems: () => [
      createRoomItem("bed", {
        id: "br-bed",
        xCm: 254,
        zCm: -76,
        mod: "slatted",
        color: "#755138",
        accentColor: "#9e5038",
      }),
      createRoomItem("nightstand", {
        id: "br-nightstand",
        xCm: 160,
        zCm: -156,
        mod: "with_lamp",
        color: "#755138",
        accentColor: "#ffba6b",
      }),
      createRoomItem("mirror", {
        id: "br-mirror",
        xCm: 90,
        wall: "left",
        mod: "rect",
        color: "#4e3424",
      }),
      createRoomItem("plant", {
        id: "br-plant",
        xCm: -265,
        zCm: 135,
        mod: "fiddle",
        color: "#b36a4b",
        accentColor: "#3d7d59",
      }),
      createRoomItem("door", {
        id: "br-door",
        xCm: 150,
        wall: "front",
        color: "#5b402d",
        accentColor: "#d4a55b",
      }),
      createRoomItem("rug", {
        id: "br-rug",
        xCm: 0,
        zCm: 22,
        widthCm: 235,
        depthCm: 172,
        heightCm: 1,
        mod: "woven",
        color: "#543123",
        accentColor: "#7d513e",
      }),
    ],
  },
  daylight_loft: {
    id: "daylight_loft",
    label: "Daylight Loft",
    mood: "studio_overcast",
    wallColor: "#31394a",
    floorColor: "#1e2430",
    accentColor: "#dbe6f5",
    dimensions: { widthCm: 580, depthCm: 420, heightCm: 295 },
    buildDefaultItems: () => [
      createRoomItem("window", {
        id: "dl-win",
        xCm: -125,
        yCm: 152,
        wall: "back",
        widthCm: 148,
        heightCm: 136,
        mod: "modern",
        curtains: false,
        curtainsOpen: true,
        color: "#e2e8f0",
        accentColor: "#cbd5e1",
      }),
      createRoomItem("slat_panel", {
        id: "dl-slat",
        xCm: 25,
        widthCm: 108,
        heightCm: 192,
        yCm: 138,
        wall: "back",
        mod: "clean",
        color: "#b8956e",
        accentColor: "#dbe6f5",
      }),
      createRoomItem("bookshelf", {
        id: "dl-shelf",
        xCm: 215,
        zCm: -152,
        mod: "open",
        color: "#9a7652",
        accentColor: "#27303f",
      }),
      createRoomItem("lounge_chair", {
        id: "dl-bench",
        xCm: -230,
        zCm: 130,
        rotationDeg: 90,
        mod: "armchair",
        color: "#d8dde4",
        accentColor: "#9a7652",
      }),
      createRoomItem("plant", {
        id: "dl-plant",
        xCm: -242,
        zCm: -138,
        mod: "fiddle",
        color: "#dce2ea",
        accentColor: "#438a63",
      }),
      createRoomItem("rug", {
        id: "dl-rug",
        xCm: 0,
        zCm: 22,
        widthCm: 235,
        depthCm: 172,
        heightCm: 1,
        mod: "woven",
        color: "#363e4d",
        accentColor: "#535d70",
      }),
    ],
  },
  warm_minimal: {
    id: "warm_minimal",
    label: "Warm Minimal",
    mood: "golden_hour",
    wallColor: "#574d44",
    floorColor: "#3a322b",
    accentColor: "#e8b882",
    dimensions: { widthCm: 580, depthCm: 420, heightCm: 280 },
    buildDefaultItems: () => [
      createRoomItem("window", {
        id: "wm-win",
        xCm: -95,
        yCm: 146,
        wall: "back",
        widthCm: 130,
        heightCm: 140,
        mod: "tall",
        curtains: true,
        curtainsOpen: true,
        color: "#e6dfd5",
        accentColor: "#d6cab8",
      }),
      createRoomItem("credenza", {
        id: "wm-cred",
        xCm: 205,
        zCm: -148,
        mod: "drawers",
        color: "#b89b7a",
        accentColor: "#e8b882",
      }),
      createRoomItem("mirror", {
        id: "wm-mirror",
        xCm: 50,
        wall: "left",
        mod: "arched",
        color: "#b89b7a",
      }),
      createRoomItem("plant", {
        id: "wm-plant",
        xCm: -242,
        zCm: 135,
        mod: "snake",
        color: "#dfd7cb",
        accentColor: "#4f7f60",
      }),
      createRoomItem("wall_art", {
        id: "wm-art",
        xCm: -45,
        wall: "left",
        mod: "minimal",
        color: "#6a5948",
        accentColor: "#e8b882",
      }),
      createRoomItem("rug", {
        id: "wm-rug",
        xCm: 0,
        zCm: 22,
        widthCm: 235,
        depthCm: 172,
        heightCm: 1,
        mod: "bordered",
        color: "#6b5d50",
        accentColor: "#d6cab8",
      }),
    ],
  },
  gaming_den: {
    id: "gaming_den",
    label: "RGB Den",
    mood: "late_night",
    wallColor: "#141826",
    floorColor: "#0c0f18",
    accentColor: "#a855f7",
    dimensions: { widthCm: 580, depthCm: 420, heightCm: 270 },
    buildDefaultItems: () => [
      createRoomItem("slat_panel", {
        id: "gd-slat",
        xCm: -25,
        widthCm: 230,
        heightCm: 200,
        yCm: 120,
        wall: "back",
        mod: "with_led",
        color: "#1e2230",
        accentColor: "#a855f7",
      }),
      createRoomItem("floor_lamp", {
        id: "gd-led-l",
        xCm: -248,
        zCm: -146,
        mod: "led_bar",
        color: "#141824",
        accentColor: "#38bdf8",
      }),
      createRoomItem("floor_lamp", {
        id: "gd-led-r",
        xCm: 258,
        zCm: -146,
        mod: "led_bar",
        color: "#141824",
        accentColor: "#a855f7",
      }),
      createRoomItem("lounge_chair", {
        id: "gd-bean",
        xCm: 220,
        zCm: 132,
        mod: "beanbag",
        color: "#2a2042",
        accentColor: "#a855f7",
      }),
      createRoomItem("credenza", {
        id: "gd-fridge",
        xCm: 192,
        zCm: -144,
        widthCm: 54,
        depthCm: 50,
        heightCm: 84,
        mod: "mini_fridge",
        color: "#181d29",
        accentColor: "#38bdf8",
      }),
      createRoomItem("wall_art", {
        id: "gd-neon",
        xCm: -30,
        wall: "left",
        mod: "neon",
        color: "#181c28",
        accentColor: "#a855f7",
      }),
      createRoomItem("rug", {
        id: "gd-rug",
        xCm: 0,
        zCm: 22,
        widthCm: 235,
        depthCm: 172,
        heightCm: 1,
        mod: "striped",
        color: "#141826",
        accentColor: "#38bdf8",
      }),
    ],
  },
  home_library: {
    id: "home_library",
    label: "Study Library",
    mood: "golden_hour",
    wallColor: "#26332e",
    floorColor: "#1d1814",
    accentColor: "#d9a05b",
    dimensions: { widthCm: 600, depthCm: 440, heightCm: 300 },
    buildDefaultItems: () => [
      createRoomItem("bookshelf", {
        id: "hl-shelf-1",
        xCm: 220,
        zCm: -160,
        mod: "wood",
        color: "#4a3324",
        accentColor: "#2b1d14",
      }),
      createRoomItem("bookshelf", {
        id: "hl-shelf-2",
        xCm: -230,
        zCm: -160,
        widthCm: 86,
        mod: "wood",
        color: "#4a3324",
        accentColor: "#2b1d14",
      }),
      createRoomItem("lounge_chair", {
        id: "hl-chair",
        xCm: 224,
        zCm: 132,
        rotationDeg: -42,
        mod: "armchair",
        color: "#523226",
        accentColor: "#3a241a",
      }),
      createRoomItem("floor_lamp", {
        id: "hl-lamp",
        xCm: 266,
        zCm: 52,
        mod: "arc",
        color: "#3d2f22",
        accentColor: "#ffca80",
      }),
      createRoomItem("wall_art", {
        id: "hl-art",
        xCm: 20,
        wall: "left",
        mod: "minimal",
        color: "#3a281d",
        accentColor: "#d9a05b",
      }),
      createRoomItem("plant", {
        id: "hl-plant",
        xCm: -245,
        zCm: 135,
        mod: "bonsai",
        color: "#3b2c22",
        accentColor: "#3b6e52",
      }),
      createRoomItem("rug", {
        id: "hl-rug",
        xCm: 0,
        zCm: 22,
        widthCm: 235,
        depthCm: 172,
        heightCm: 1,
        mod: "woven",
        color: "#4d2f24",
        accentColor: "#d9a05b",
      }),
    ],
  },
};

export const ROOM_SCENE_MODE_ORDER: readonly RoomSceneMode[] = [
  "dark_studio",
  "cozy_bedroom",
  "daylight_loft",
  "warm_minimal",
  "gaming_den",
  "home_library",
];

export function moodToDefaultSceneMode(mood: LightingMood): RoomSceneMode {
  if (mood === "golden_hour") return "cozy_bedroom";
  if (mood === "studio_overcast") return "daylight_loft";
  return "dark_studio";
}

export function resolveRoomDimensions(
  roomTheme: RoomThemeSpec,
  desk: DeskSpec,
): RoomDimensions {
  const base = roomTheme.dimensions ?? DEFAULT_ROOM_DIMENSIONS;
  return {
    widthCm: Math.max(base.widthCm, desk.widthCm + 120),
    depthCm: Math.max(base.depthCm, desk.depthCm + 140),
    heightCm: Math.max(210, Math.min(420, base.heightCm)),
  };
}

interface Box2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

const WALL_MOUNTED_KINDS = new Set<RoomItemKind>([
  "door",
  "window",
  "mirror",
  "slat_panel",
  "wall_art",
]);

function isWallMountedKind(kind: RoomItemKind): boolean {
  return WALL_MOUNTED_KINDS.has(kind);
}

function rotatedHalfExtents(
  widthCm: number,
  depthCm: number,
  rotationDeg: number,
): { hw: number; hd: number } {
  const rad = (rotationDeg * Math.PI) / 180;
  const c = Math.abs(Math.cos(rad));
  const s = Math.abs(Math.sin(rad));
  return {
    hw: (widthCm * c + depthCm * s) / 2,
    hd: (widthCm * s + depthCm * c) / 2,
  };
}

function makeBox(xCm: number, zCm: number, hw: number, hd: number, pad = 0): Box2D {
  return {
    minX: xCm - hw - pad,
    maxX: xCm + hw + pad,
    minZ: zCm - hd - pad,
    maxZ: zCm + hd + pad,
  };
}

function boxesOverlap(a: Box2D, b: Box2D): boolean {
  return a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
}

function getRoomWallBoundsCm(dims: RoomDimensions, desk: DeskSpec) {
  const wallBackZ = -Math.max(desk.depthCm / 2 + 55, dims.depthCm * 0.42);
  const wallFrontZ = wallBackZ + dims.depthCm;
  const wallLeftX = -dims.widthCm / 2;
  const wallRightX = dims.widthCm / 2;
  return { wallBackZ, wallFrontZ, wallLeftX, wallRightX };
}

function deskLocalToWorld(desk: DeskSpec, lx: number, lz: number): { x: number; z: number } {
  const rotY = (-(desk.rotationDeg ?? 0) * Math.PI) / 180;
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  return {
    x: (desk.xCm ?? 0) + lx * cos + lz * sin,
    z: (desk.zCm ?? 0) - lx * sin + lz * cos,
  };
}

function buildDeskObstacleBoxes(
  desk: DeskSpec,
  deskItems: readonly DeskItem[],
  padCm = 16,
): Box2D[] {
  const boxes: Box2D[] = [];
  const deskRot = desk.rotationDeg ?? 0;
  const deskExt = rotatedHalfExtents(desk.widthCm, desk.depthCm, deskRot);
  boxes.push(makeBox(desk.xCm ?? 0, desk.zCm ?? 0, deskExt.hw, deskExt.hd, padCm));

  let hasChair = false;
  for (const item of deskItems) {
    if (item.kind === "chair") hasChair = true;
    const isFloorOrSide =
      item.placement === "under_desk" ||
      item.kind === "side_extension" ||
      item.kind === "chair" ||
      item.kind === "drawer_unit";
    const world = deskLocalToWorld(desk, item.xCm, item.zCm);
    const ext = rotatedHalfExtents(
      item.widthCm,
      item.depthCm,
      deskRot + (item.rotationDeg ?? 0),
    );
    if (isFloorOrSide) {
      boxes.push(makeBox(world.x, world.z, ext.hw, ext.hd, padCm));
    } else {
      // Also block if an item overhangs outside the desk footprint
      const itemBox = makeBox(world.x, world.z, ext.hw, ext.hd, 0);
      const deskRaw = makeBox(desk.xCm ?? 0, desk.zCm ?? 0, deskExt.hw, deskExt.hd, 0);
      if (
        itemBox.minX < deskRaw.minX ||
        itemBox.maxX > deskRaw.maxX ||
        itemBox.minZ < deskRaw.minZ ||
        itemBox.maxZ > deskRaw.maxZ
      ) {
        boxes.push(makeBox(world.x, world.z, ext.hw, ext.hd, padCm));
      }
    }
  }

  if (!hasChair) {
    const chairWorld = deskLocalToWorld(desk, 0, desk.depthCm / 2 + 42);
    const chairExt = rotatedHalfExtents(68, 68, deskRot);
    boxes.push(makeBox(chairWorld.x, chairWorld.z, chairExt.hw, chairExt.hd, padCm));
  }

  return boxes;
}

function isBoxInsideWalls(
  box: Box2D,
  walls: { wallBackZ: number; wallFrontZ: number; wallLeftX: number; wallRightX: number },
  wallMargin = 6,
): boolean {
  return (
    box.minX >= walls.wallLeftX + wallMargin &&
    box.maxX <= walls.wallRightX - wallMargin &&
    box.minZ >= walls.wallBackZ + wallMargin &&
    box.maxZ <= walls.wallFrontZ - wallMargin
  );
}

export function findFreeRoomItemSpot(
  item: RoomItem,
  placedItems: readonly RoomItem[],
  desk: DeskSpec,
  deskItems: readonly DeskItem[],
  dims: RoomDimensions,
): RoomItem {
  if (isWallMountedKind(item.kind)) {
    const walls = getRoomWallBoundsCm(dims, desk);
    const span = item.wall === "left" || item.wall === "right" ? dims.depthCm : dims.widthCm;
    const maxAlong = Math.max(0, span / 2 - item.widthCm / 2 - 8);
    const clampedAlong = Math.max(-maxAlong, Math.min(maxAlong, item.xCm));
    void walls;
    return clampedAlong === item.xCm ? item : { ...item, xCm: Math.round(clampedAlong) };
  }

  const walls = getRoomWallBoundsCm(dims, desk);
  if (item.kind === "rug") {
    const target = deskLocalToWorld(desk, 0, 22);
    const ext = rotatedHalfExtents(item.widthCm, item.depthCm, item.rotationDeg);
    const minX = walls.wallLeftX + ext.hw + 8;
    const maxX = walls.wallRightX - ext.hw - 8;
    const minZ = walls.wallBackZ + ext.hd + 8;
    const maxZ = walls.wallFrontZ - ext.hd - 8;
    const cx = minX <= maxX ? Math.max(minX, Math.min(maxX, target.x)) : 0;
    const cz = minZ <= maxZ ? Math.max(minZ, Math.min(maxZ, target.z)) : (walls.wallBackZ + walls.wallFrontZ) / 2;
    return { ...item, xCm: Math.round(cx), zCm: Math.round(cz) };
  }

  const obstacles = buildDeskObstacleBoxes(desk, deskItems, 16);
  const placedBoxes: Box2D[] = [];
  for (const other of placedItems) {
    if (other.id === item.id || other.kind === "rug" || isWallMountedKind(other.kind)) continue;
    const oExt = rotatedHalfExtents(other.widthCm, other.depthCm, other.rotationDeg);
    placedBoxes.push(makeBox(other.xCm, other.zCm, oExt.hw, oExt.hd, 12));
  }
  const allBlocked = [...obstacles, ...placedBoxes];

  const isValid = (x: number, z: number, rotDeg: number): boolean => {
    const ext = rotatedHalfExtents(item.widthCm, item.depthCm, rotDeg);
    const box = makeBox(x, z, ext.hw, ext.hd, 0);
    if (!isBoxInsideWalls(box, walls, 6)) return false;
    return !allBlocked.some((b) => boxesOverlap(box, b));
  };

  // Keep designer-chosen spot if completely clear
  if (isValid(item.xCm, item.zCm, item.rotationDeg)) {
    return item;
  }

  const candidates: Array<{ x: number; z: number; rot: number }> = [];
  const wallGap = 12;

  // Special pairing: keep nightstand tucked next to a placed bed if possible
  if (item.kind === "nightstand") {
    const bed = placedItems.find((p) => p.kind === "bed");
    if (bed) {
      const bedExt = rotatedHalfExtents(bed.widthCm, bed.depthCm, bed.rotationDeg);
      const nExt = rotatedHalfExtents(item.widthCm, item.depthCm, bed.rotationDeg);
      const sideOffset = bedExt.hw + nExt.hw + 16;
      const backZ = bed.zCm - bedExt.hd + nExt.hd;
      candidates.push(
        { x: bed.xCm - sideOffset, z: backZ, rot: bed.rotationDeg },
        { x: bed.xCm + sideOffset, z: backZ, rot: bed.rotationDeg },
      );
    }
  }

  // Wall-hugging perimeter candidates (back, right, left, front) with inward-facing rotations
  const step = 20;
  const wallConfigs: Array<{ rot: number; gen: (hw: number, hd: number) => void }> = [
    {
      rot: 0,
      gen: (hw, hd) => {
        const z = walls.wallBackZ + hd + wallGap;
        for (let x = walls.wallLeftX + hw + wallGap; x <= walls.wallRightX - hw - wallGap; x += step) {
          candidates.push({ x, z, rot: 0 });
        }
      },
    },
    {
      rot: -90,
      gen: (hw, hd) => {
        const x = walls.wallRightX - hw - wallGap;
        for (let z = walls.wallBackZ + hd + wallGap; z <= walls.wallFrontZ - hd - wallGap; z += step) {
          candidates.push({ x, z, rot: -90 });
        }
      },
    },
    {
      rot: 90,
      gen: (hw, hd) => {
        const x = walls.wallLeftX + hw + wallGap;
        for (let z = walls.wallBackZ + hd + wallGap; z <= walls.wallFrontZ - hd - wallGap; z += step) {
          candidates.push({ x, z, rot: 90 });
        }
      },
    },
    {
      rot: 180,
      gen: (hw, hd) => {
        const z = walls.wallFrontZ - hd - wallGap;
        for (let x = walls.wallLeftX + hw + wallGap; x <= walls.wallRightX - hw - wallGap; x += step) {
          candidates.push({ x, z, rot: 180 });
        }
      },
    },
  ];

  for (const wc of wallConfigs) {
    const ext = rotatedHalfExtents(item.widthCm, item.depthCm, wc.rot);
    wc.gen(ext.hw, ext.hd);
  }

  // Also allow original rotation along a coarse grid fallback
  const origExt = rotatedHalfExtents(item.widthCm, item.depthCm, item.rotationDeg);
  for (let x = walls.wallLeftX + origExt.hw + wallGap; x <= walls.wallRightX - origExt.hw - wallGap; x += 28) {
    for (let z = walls.wallBackZ + origExt.hd + wallGap; z <= walls.wallFrontZ - origExt.hd - wallGap; z += 28) {
      candidates.push({ x, z, rot: item.rotationDeg });
    }
  }

  let best: { x: number; z: number; rot: number; score: number } | null = null;
  for (const c of candidates) {
    if (!isValid(c.x, c.z, c.rot)) continue;
    const dx = c.x - item.xCm;
    const dz = c.z - item.zCm;
    const rotPenalty = c.rot === item.rotationDeg ? 0 : 12;
    const score = Math.hypot(dx, dz) + rotPenalty;
    if (!best || score < best.score) {
      best = { ...c, score };
    }
  }

  if (best) {
    return {
      ...item,
      xCm: Math.round(best.x),
      zCm: Math.round(best.z),
      rotationDeg: best.rot,
    };
  }
  return item;
}

export function buildRoomItemsForSetup(
  mode: RoomSceneMode,
  desk: DeskSpec,
  deskItems: readonly DeskItem[],
  dims: RoomDimensions,
): RoomItem[] {
  const raw = ROOM_SCENE_PRESETS[mode].buildDefaultItems();
  const placed: RoomItem[] = [];
  for (const item of raw) {
    const resolved = findFreeRoomItemSpot(item, placed, desk, deskItems, dims);
    placed.push(resolved);
  }
  return placed;
}

export function resolveRoomItems(
  roomTheme: RoomThemeSpec,
  desk?: DeskSpec,
  deskItems?: readonly DeskItem[],
): RoomItem[] {
  if (roomTheme.items) {
    if (roomTheme.items.every((it) => it.locked !== undefined)) return roomTheme.items;
    return roomTheme.items.map((it) => (it.locked === undefined ? { ...it, locked: true } : it));
  }
  const mode = roomTheme.sceneMode ?? moodToDefaultSceneMode(roomTheme.mood);
  if (desk) {
    const dims = resolveRoomDimensions(roomTheme, desk);
    return buildRoomItemsForSetup(mode, desk, deskItems ?? [], dims);
  }
  return ROOM_SCENE_PRESETS[mode].buildDefaultItems();
}
