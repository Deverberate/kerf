import type { DeskItem, DeskItemKind, DeskSpec, LightingMood, RoomThemeSpec } from "./types";

export const ROOM_MOOD_PRESETS: Record<
  LightingMood,
  RoomThemeSpec & { label: string }
> = {
  late_night: {
    mood: "late_night",
    label: "Dark Studio",
    wallColor: "#1b2230",
    floorColor: "#111620",
    accentColor: "#38bdf8",
  },
  golden_hour: {
    mood: "golden_hour",
    label: "Cozy Bedroom",
    wallColor: "#3a2a24",
    floorColor: "#2a1f1a",
    accentColor: "#ffbf7a",
  },
  studio_overcast: {
    mood: "studio_overcast",
    label: "Daylight",
    wallColor: "#31394a",
    floorColor: "#1e2430",
    accentColor: "#dbe6f5",
  },
};

export const DESK_PRESETS: readonly DeskSpec[] = [
  {
    id: "dorm-100",
    label: "Dorm Desk · 100×60",
    widthCm: 100,
    depthCm: 60,
    heightCm: 74,
    material: "walnut",
    xCm: 0,
    zCm: 0,
    rotationDeg: 0,
  },
  {
    id: "compact-120",
    label: "Compact · 120×60",
    widthCm: 120,
    depthCm: 60,
    heightCm: 74,
    material: "matte_black",
    xCm: 0,
    zCm: 0,
    rotationDeg: 0,
  },
  {
    id: "studio-160",
    label: "Studio · 160×80",
    widthCm: 160,
    depthCm: 80,
    heightCm: 75,
    material: "walnut",
    xCm: 0,
    zCm: 0,
    rotationDeg: 0,
  },
  {
    id: "deep-180",
    label: "Pro · 180×80",
    widthCm: 180,
    depthCm: 80,
    heightCm: 75,
    material: "birch",
    xCm: 0,
    zCm: 0,
    rotationDeg: 0,
  },
];

export const ITEM_PURPOSE: Record<DeskItemKind, string> = {
  monitor: "Primary visual canvas. Anchors viewing distance and stand depth on your desk.",
  laptop: "Portable workstation. Check open clearance, closed storage, or stand alignment.",
  laptop_stand: "Elevates a laptop to eye level and frees underneath workspace for cables or notes.",
  keyboard: "Main typing zone. Size and optional wrist rest shape your front-edge reach.",
  mouse: "Pointer control. Requires unobstructed lateral glide room beside the keyboard.",
  mousepad: "Defines your cushioned typing and mouse glide zone without blocking top items.",
  lamp: "Focused task illumination. Toggle power to preview warm desk lighting pools.",
  speaker: "Near-field audio monitors. Toggle single or paired units and toe-in tilt.",
  console: "Living-room or desk gaming box. Switch between upright tower or flat shelf mode.",
  microphone: "Desktop voice pickup. Keep within comfortable reach without blocking displays.",
  mic_arm: "Clamp-mounted boom arm. Suspends audio capture above the desk surface.",
  audio_interface: "Compact preamp & volume hub. Sits cleanly under monitors or beside laptops.",
  headphone_stand: "Dedicated vertical cradle keeping over-ear headphones off the work surface.",
  notebook: "Quick analog capture pad. Jot a short project title or reminder right on the cover.",
  pc_case: "Desktop tower enclosure. Verify surface footprint or tuck underneath the desk.",
  desk_shelf: "Elevated monitor shelf or riser. Creates dual-tier storage for audio gear and notebooks.",
  drawer_unit: "Under-desk rolling drawer pedestal or hanging tray for cables and stationery.",
  side_extension: "Modular L-wing or open side shelf expanding your desk into a wider workstation.",
  chair: "Ergonomic, gaming, wooden, or stool seating. Preview clearance and style in front of your desk.",
};

export interface SizePresetOption {
  id: string;
  label: string;
  widthCm: number;
  depthCm: number;
  heightCm: number;
}

export const CATEGORY_SIZE_PRESETS: Record<DeskItemKind, readonly SizePresetOption[]> = {
  monitor: [
    { id: "24", label: '24"', widthCm: 54, depthCm: 18, heightCm: 40 },
    { id: "27", label: '27"', widthCm: 61, depthCm: 20, heightCm: 44 },
    { id: "32", label: '32"', widthCm: 71, depthCm: 22, heightCm: 49 },
    { id: "34", label: '34" UW', widthCm: 81, depthCm: 23, heightCm: 45 },
  ],
  laptop: [
    { id: "13", label: '13" Compact', widthCm: 30.5, depthCm: 21.5, heightCm: 1.5 },
    { id: "14", label: '14" Standard', widthCm: 32, depthCm: 22.5, heightCm: 1.6 },
    { id: "16", label: '16" Large', widthCm: 35.5, depthCm: 24.5, heightCm: 1.8 },
  ],
  laptop_stand: [
    { id: "compact", label: "Compact Riser", widthCm: 24, depthCm: 22, heightCm: 12 },
    { id: "wide", label: "Wide Dock", widthCm: 28, depthCm: 24, heightCm: 14 },
  ],
  pc_case: [
    { id: "sff", label: "SFF Mini", widthCm: 15, depthCm: 32, heightCm: 24 },
    { id: "matx", label: "mATX Tower", widthCm: 18.5, depthCm: 37.6, heightCm: 29.2 },
    { id: "mid", label: "Mid Tower", widthCm: 21, depthCm: 43, heightCm: 45 },
    { id: "full", label: "Full Tower", widthCm: 24, depthCm: 49, heightCm: 52 },
  ],
  console: [
    { id: "slim", label: "Slim Horiz.", widthCm: 29, depthCm: 22, heightCm: 6.5 },
    { id: "box", label: "Compact Box", widthCm: 15, depthCm: 15, heightCm: 30 },
    { id: "tower", label: "Vertical Tower", widthCm: 11, depthCm: 26, heightCm: 36 },
  ],
  keyboard: [
    { id: "60", label: "60%", widthCm: 29.5, depthCm: 10.5, heightCm: 3.2 },
    { id: "75", label: "75%", widthCm: 32, depthCm: 13, heightCm: 3.4 },
    { id: "tkl", label: "TKL", widthCm: 36, depthCm: 13.5, heightCm: 3.5 },
    { id: "full", label: "Full-Size", widthCm: 44, depthCm: 14, heightCm: 3.6 },
  ],
  mouse: [
    { id: "compact", label: "Compact", widthCm: 6, depthCm: 11.5, heightCm: 3.8 },
    { id: "std", label: "Standard", widthCm: 6.4, depthCm: 12.5, heightCm: 4.1 },
  ],
  mousepad: [
    { id: "med", label: "Medium", widthCm: 36, depthCm: 30, heightCm: 0.4 },
    { id: "large", label: "Desk Mat", widthCm: 80, depthCm: 35, heightCm: 0.4 },
    { id: "xl", label: "XL Full", widthCm: 90, depthCm: 40, heightCm: 0.4 },
  ],
  lamp: [
    { id: "min", label: "Compact", widthCm: 14, depthCm: 14, heightCm: 38 },
    { id: "task", label: "Task Lamp", widthCm: 16, depthCm: 16, heightCm: 42 },
  ],
  speaker: [
    { id: "compact", label: "Compact", widthCm: 11, depthCm: 14, heightCm: 19 },
    { id: "bookshelf", label: "Bookshelf", widthCm: 15, depthCm: 19, heightCm: 25 },
  ],
  microphone: [
    { id: "compact", label: "Compact", widthCm: 9, depthCm: 9, heightCm: 18 },
    { id: "studio", label: "Studio", widthCm: 11, depthCm: 11, heightCm: 24 },
  ],
  mic_arm: [
    { id: "std", label: "Standard Arm", widthCm: 10, depthCm: 36, heightCm: 42 },
    { id: "low", label: "Low Profile", widthCm: 10, depthCm: 42, heightCm: 26 },
  ],
  audio_interface: [
    { id: "small", label: "Small 2-In", widthCm: 15, depthCm: 10, heightCm: 4.5 },
    { id: "med", label: "Medium 4-In", widthCm: 21, depthCm: 13, heightCm: 5.2 },
  ],
  headphone_stand: [
    { id: "compact", label: "Compact", widthCm: 11, depthCm: 11, heightCm: 24 },
    { id: "tall", label: "Tall Studio", widthCm: 13, depthCm: 13, heightCm: 28 },
  ],
  notebook: [
    { id: "a5", label: "A5 Pad", widthCm: 15, depthCm: 21, heightCm: 1.5 },
    { id: "a4", label: "A4 Pad", widthCm: 21, depthCm: 29.7, heightCm: 1.8 },
    { id: "tray", label: "Small Tray", widthCm: 18, depthCm: 12, heightCm: 2.2 },
  ],
  desk_shelf: [
    { id: "compact", label: "Compact 60", widthCm: 60, depthCm: 22, heightCm: 10 },
    { id: "wide", label: "Wide 100", widthCm: 100, depthCm: 24, heightCm: 11 },
    { id: "dual", label: "Studio 120", widthCm: 120, depthCm: 25, heightCm: 13 },
  ],
  drawer_unit: [
    { id: "pedestal", label: "3-Drawer Pedestal", widthCm: 42, depthCm: 50, heightCm: 62 },
    { id: "slim", label: "Slim Cabinet", widthCm: 34, depthCm: 48, heightCm: 64 },
    { id: "tray", label: "Under-Desk Tray", widthCm: 56, depthCm: 28, heightCm: 10 },
  ],
  side_extension: [
    { id: "wing", label: "L-Wing 60×80", widthCm: 60, depthCm: 80, heightCm: 75 },
    { id: "shelf", label: "Side Shelf 80", widthCm: 80, depthCm: 36, heightCm: 75 },
    { id: "corner", label: "Corner Unit", widthCm: 48, depthCm: 48, heightCm: 75 },
  ],
  chair: [
    { id: "ergo", label: "Ergo Mesh", widthCm: 64, depthCm: 64, heightCm: 112 },
    { id: "gaming", label: "Gaming", widthCm: 68, depthCm: 68, heightCm: 128 },
    { id: "wooden", label: "Wooden", widthCm: 48, depthCm: 50, heightCm: 82 },
    { id: "stool", label: "Draft Stool", widthCm: 44, depthCm: 44, heightCm: 66 },
    { id: "accent", label: "Lounge", widthCm: 66, depthCm: 68, heightCm: 78 },
  ],
};

export interface ItemTemplate {
  kind: DeskItemKind;
  label: string;
  exampleNote: string;
  widthCm: number;
  depthCm: number;
  heightCm: number;
  defaultPlacement: "on_desk" | "under_desk";
}

export const ITEM_TEMPLATES: readonly ItemTemplate[] = [
  { kind: "monitor", label: '27" Monitor', exampleNote: "Example size — editable", widthCm: 61, depthCm: 20, heightCm: 44, defaultPlacement: "on_desk" },
  { kind: "laptop", label: '14" Laptop', exampleNote: "Example size — editable", widthCm: 32, depthCm: 22.5, heightCm: 1.6, defaultPlacement: "on_desk" },
  { kind: "laptop_stand", label: "Laptop Stand", exampleNote: "Example size — editable", widthCm: 24, depthCm: 22, heightCm: 12, defaultPlacement: "on_desk" },
  { kind: "keyboard", label: "TKL Keyboard", exampleNote: "Example size — editable", widthCm: 36, depthCm: 13.5, heightCm: 3.5, defaultPlacement: "on_desk" },
  { kind: "mouse", label: "Wireless Mouse", exampleNote: "Example size — editable", widthCm: 6.4, depthCm: 12.5, heightCm: 4.1, defaultPlacement: "on_desk" },
  { kind: "mousepad", label: "Desk Mat", exampleNote: "Example size — editable", widthCm: 80, depthCm: 35, heightCm: 0.4, defaultPlacement: "on_desk" },
  { kind: "lamp", label: "Desk Lamp", exampleNote: "Example size — editable", widthCm: 16, depthCm: 16, heightCm: 42, defaultPlacement: "on_desk" },
  { kind: "speaker", label: "Speakers", exampleNote: "Example size — editable", widthCm: 15, depthCm: 19, heightCm: 25, defaultPlacement: "on_desk" },
  { kind: "console", label: "Console", exampleNote: "Example size — editable", widthCm: 15, depthCm: 15, heightCm: 30, defaultPlacement: "on_desk" },
  { kind: "microphone", label: "Desk Mic", exampleNote: "Example size — editable", widthCm: 11, depthCm: 11, heightCm: 24, defaultPlacement: "on_desk" },
  { kind: "mic_arm", label: "Mic Arm", exampleNote: "Example size — editable", widthCm: 10, depthCm: 36, heightCm: 42, defaultPlacement: "on_desk" },
  { kind: "audio_interface", label: "Audio Hub", exampleNote: "Example size — editable", widthCm: 15, depthCm: 10, heightCm: 4.5, defaultPlacement: "on_desk" },
  { kind: "headphone_stand", label: "Headphones", exampleNote: "Example size — editable", widthCm: 12, depthCm: 12, heightCm: 26, defaultPlacement: "on_desk" },
  { kind: "notebook", label: "Notebook", exampleNote: "Example size — editable", widthCm: 15, depthCm: 21, heightCm: 1.5, defaultPlacement: "on_desk" },
  { kind: "pc_case", label: "PC Tower", exampleNote: "Example size — editable", widthCm: 18.5, depthCm: 37.6, heightCm: 29.2, defaultPlacement: "on_desk" },
  { kind: "desk_shelf", label: "Desk Shelf", exampleNote: "Riser / dual-tier", widthCm: 100, depthCm: 24, heightCm: 11, defaultPlacement: "on_desk" },
  { kind: "drawer_unit", label: "Drawer Unit", exampleNote: "Pedestal / tray", widthCm: 42, depthCm: 50, heightCm: 62, defaultPlacement: "under_desk" },
  { kind: "side_extension", label: "Desk Wing", exampleNote: "L-wing / side shelf", widthCm: 60, depthCm: 80, heightCm: 75, defaultPlacement: "under_desk" },
  { kind: "chair", label: "Desk Chair", exampleNote: "Gaming / ergo / wood / stool", widthCm: 64, depthCm: 64, heightCm: 112, defaultPlacement: "under_desk" },
];

export const HARDWARE_FINISHES = [
  { id: "silver", label: "Silver", hex: "#bfc5cf" },
  { id: "graphite", label: "Graphite", hex: "#2d3440" },
  { id: "midnight", label: "Midnight", hex: "#141821" },
  { id: "sand", label: "Sand", hex: "#c7b9a5" },
] as const;

export const LID_MARK_OPTIONS = [
  { id: "none", label: "None" },
  { id: "dot", label: "Dot" },
  { id: "ring", label: "Ring" },
  { id: "stripe", label: "Stripe" },
  { id: "grid", label: "Grid" },
  { id: "initials", label: "Initials" },
] as const;

export const MARK_COLOR_OPTIONS = [
  { id: "paper", label: "Paper", hex: "#eef2f7" },
  { id: "amber", label: "Amber", hex: "#f5a45a" },
  { id: "sky", label: "Sky", hex: "#7dd3fc" },
  { id: "mint", label: "Mint", hex: "#6ee7b7" },
  { id: "rose", label: "Rose", hex: "#fda4af" },
  { id: "violet", label: "Violet", hex: "#c4b5fd" },
  { id: "graphite", label: "Graphite", hex: "#a1aab8" },
] as const;

export const SCREEN_PATTERNS = [
  { id: "gradient", label: "Gradient" },
  { id: "grid", label: "Grid" },
  { id: "waves", label: "Waves" },
  { id: "noise", label: "Grain" },
] as const;

export const ANIMATED_WALLPAPERS = [
  { id: "aurora", label: "Aurora" },
  { id: "drift", label: "Drift" },
  { id: "waves", label: "Waves" },
  { id: "grid_pulse", label: "Grid Pulse" },
  { id: "starfield", label: "Starfield" },
] as const;

export const ACCENT_GLOW_OPTIONS = [
  { id: "warm", label: "Warm", hex: "#e58f3c" },
  { id: "cool", label: "Cool", hex: "#2580c2" },
  { id: "neutral", label: "Neutral", hex: "#94a3b8" },
  { id: "emerald", label: "Sage", hex: "#34d399" },
] as const;

export const DEFAULT_DEMO_DESK: DeskSpec = {
  id: "deep-180",
  label: "Pro · 235×80",
  widthCm: 235,
  depthCm: 80,
  heightCm: 75,
  material: "birch",
  xCm: 0,
  zCm: 0,
  rotationDeg: 0,
};

export const DEFAULT_DEMO_ITEMS: readonly DeskItem[] = [
  {
    id: "item-shelf-1",
    kind: "desk_shelf",
    label: "Wide 100",
    widthCm: 100,
    depthCm: 24,
    heightCm: 11,
    xCm: -8,
    zCm: -24,
    rotationDeg: 0,
    placement: "on_desk",
    shelfStyle: "riser",
    finishColor: "#3b2c22",
    accentColor: "#1b1f26",
  },
  {
    id: "item-monitor-1",
    kind: "monitor",
    label: '34" UW',
    widthCm: 75,
    depthCm: 23,
    heightCm: 45,
    xCm: -8,
    zCm: -24,
    rotationDeg: 0,
    placement: "on_desk",
    standType: "center_foot",
    bezelColor: "#11151c",
    screenMode: "animated",
    animatedWallpaper: "aurora",
    screenPattern: "gradient",
    screenColor: "#2580c2",
    accentColor: "#2580c2",
  },
  {
    id: "item-keyboard-1",
    kind: "keyboard",
    label: "TKL Keyboard",
    widthCm: 36,
    depthCm: 13.5,
    heightCm: 3.5,
    xCm: -14,
    zCm: 24,
    rotationDeg: 0,
    placement: "on_desk",
    finishColor: "#222832",
    wristRest: false,
  },
  {
    id: "item-mouse-1",
    kind: "mouse",
    label: "Standard Mouse",
    widthCm: 6.4,
    depthCm: 12.5,
    heightCm: 4.1,
    xCm: 16,
    zCm: 24,
    rotationDeg: 0,
    placement: "on_desk",
    finishColor: "#1f242d",
  },
  {
    id: "item-stand-1",
    kind: "laptop_stand",
    label: "Compact Riser",
    widthCm: 24,
    depthCm: 22,
    heightCm: 12,
    xCm: -10,
    zCm: 1,
    rotationDeg: 0,
    placement: "on_desk",
    standAngleDeg: 22,
    finishColor: "#2b323d",
  },
  {
    id: "item-laptop-1",
    kind: "laptop",
    label: '14" Laptop',
    widthCm: 32,
    depthCm: 22.5,
    heightCm: 1.6,
    xCm: -10,
    zCm: 1,
    rotationDeg: 0,
    placement: "on_desk",
    laptopTiltDeg: 22,
    finishColor: "#2d3440",
    lidOpen: true,
    markShape: "ring",
    markSize: 0.7,
    markOpacity: 0.8,
    screenMode: "animated",
    animatedWallpaper: "waves",
    screenPattern: "waves",
    screenColor: "#2580c2",
    accentColor: "#2580c2",
  },
  {
    id: "item-lamp-1",
    kind: "lamp",
    label: "Desk Lamp",
    widthCm: 16,
    depthCm: 16,
    heightCm: 42,
    xCm: -88,
    zCm: -24,
    rotationDeg: 0,
    placement: "on_desk",
    finishColor: "#1b1f26",
    lampOn: true,
  },
  {
    id: "item-pc-1",
    kind: "pc_case",
    label: "mATX Tower",
    widthCm: 18,
    depthCm: 38,
    heightCm: 29.2,
    xCm: 84,
    zCm: 2,
    rotationDeg: 0,
    placement: "on_desk",
    finishColor: "#2a2f38",
    orientation: "upright",
    panelLook: "smoked_glass",
    accentColor: "#38bdf8",
    accentIntensity: 1.4,
  },
  {
    id: "item-drawer-1",
    kind: "drawer_unit",
    label: "3-Drawer Pedestal",
    widthCm: 36,
    depthCm: 50,
    heightCm: 60,
    xCm: -86,
    zCm: 6,
    rotationDeg: 0,
    placement: "under_desk",
    drawerStyle: "3_drawer",
    finishColor: "#262b34",
  },
  {
    id: "item-wing-1",
    kind: "side_extension",
    label: "Open Shelf Wing",
    widthCm: 60,
    depthCm: 60,
    heightCm: 74,
    xCm: 147.5,
    zCm: -10,
    rotationDeg: 0,
    placement: "under_desk",
    extensionStyle: "open_shelf",
    finishColor: "#232831",
    accentColor: "#1d222b",
  },
  {
    id: "item-chair-1",
    kind: "chair",
    label: "Ergo Mesh",
    widthCm: 64,
    depthCm: 64,
    heightCm: 112,
    xCm: -14,
    zCm: 76,
    rotationDeg: 180,
    placement: "under_desk",
    chairStyle: "ergo",
    chairBase: "casters",
    chairHeadrest: true,
    finishColor: "#1c2029",
    accentColor: "#3b4252",
    locked: true,
  },
];
