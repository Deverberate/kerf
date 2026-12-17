export type DeskSurfaceMaterial = "walnut" | "matte_black" | "birch";

export interface DeskSpec {
  id: string;
  label: string;
  widthCm: number;
  depthCm: number;
  heightCm: number;
  material: DeskSurfaceMaterial;
  /** World X position in cm on the floor plane */
  xCm: number;
  /** World Z position in cm on the floor plane */
  zCm: number;
  /** World Y rotation in degrees */
  rotationDeg: number;
  /** Lock desk position/rotation against accidental dragging */
  locked?: boolean;
  /** Desk Mods: Under-desk LED ambient strip + rear cable tray */
  underDeskLed?: boolean;
  ledColor?: string;
  cableTray?: boolean;
}

export type DeskItemKind =
  | "monitor"
  | "laptop"
  | "laptop_stand"
  | "keyboard"
  | "mouse"
  | "mousepad"
  | "lamp"
  | "speaker"
  | "console"
  | "microphone"
  | "mic_arm"
  | "audio_interface"
  | "headphone_stand"
  | "notebook"
  | "phone"
  | "mug"
  | "pen"
  | "pc_case"
  | "desk_shelf"
  | "drawer_unit"
  | "side_extension"
  | "chair"
  | "printer"
  | "printer_3d"
  | "scanner"
  | "piano_keyboard";

export type DeskPlacement = "on_desk" | "under_desk";

export type RotationDeg = number;

export type LidMarkKind = "none" | "dot" | "ring" | "stripe" | "grid" | "initials";

export type ScreenModeKind = "off" | "color" | "pattern" | "animated" | "local";

export type ScreenPatternKind = "off" | "solid" | "gradient" | "grid" | "waves" | "noise";

export type AnimatedWallpaperKind =
  | "aurora"
  | "drift"
  | "waves"
  | "grid_pulse"
  | "starfield";

export type SurfaceFinishStyle = "matte" | "gloss" | "soft_touch";

export type KeyboardStyleKind = "custom_mech" | "tkl" | "full" | "compact_60" | "ergo_split";

export type LaptopStyleKind = "pro_studio" | "ultrabook" | "gaming" | "convertible" | "rugged";

export type MonitorStyleKind =
  | "studio_pro"
  | "gaming_oled"
  | "ultrawide"
  | "creator_hdr"
  | "office_minimal";

export interface ClearanceSpec {
  rearCm?: number;
  frontCm?: number;
  topCm?: number;
  swingCm?: number;
  note?: string;
}

export interface DeskItem {
  id: string;
  kind: DeskItemKind;
  label: string;
  /** Width in cm at 0° rotation */
  widthCm: number;
  /** Depth in cm at 0° rotation */
  depthCm: number;
  /** Height in cm */
  heightCm: number;
  /** Center X in desk-local cm (0 = desk center) */
  xCm: number;
  /** Center Z in desk-local cm (0 = desk center, +Z = front edge toward user) */
  zCm: number;
  rotationDeg: RotationDeg;
  placement: DeskPlacement;
  /** Lock item position/rotation against dragging and auto-fix */
  locked?: boolean;

  /** Generic finish & appearance */
  finishColor?: string;
  finishStyle?: SurfaceFinishStyle;
  accentColor?: string;
  accentIntensity?: number;

  /** Original geometric mark / user initials */
  markShape?: LidMarkKind;
  markInitials?: string;
  markColor?: string;
  markSize?: number; // 0.3 .. 1.2 scale
  markOpacity?: number; // 0.1 .. 1.0
  markOffsetX?: number; // -0.3 .. 0.3
  markOffsetY?: number; // -0.3 .. 0.3

  /** Display screen options (monitor & laptop) */
  screenMode?: ScreenModeKind;
  screenPattern?: ScreenPatternKind;
  animatedWallpaper?: AnimatedWallpaperKind;
  screenColor?: string;
  screenBrightness?: number;
  screenMediaUrl?: string;
  screenMediaKind?: "image" | "video";
  /** Opt display into multi-screen shared wallpaper spanning */
  screenSpan?: boolean;

  /** Laptop specific */
  lidOpen?: boolean;
  lidAngleDeg?: number;
  /** Laptop tilt in degrees (used when placed on a stand) */
  laptopTiltDeg?: number;

  /** Monitor specific */
  monitorStyle?: MonitorStyleKind;
  standType?: "center_foot" | "wide_legs" | "arm_plate";
  bezelColor?: string;
  monitorCurve?: number;
  monitorOrientation?: "landscape" | "portrait"; // 0..100 curvature percentage

  /** PC Case & Console orientation / looks */
  orientation?: "upright" | "flat";
  panelLook?: "solid" | "smoked_glass";
  ventStyle?: "slots" | "dots" | "clean";

  /** Lamp switch */
  lampOn?: boolean;

  /** Keyboard wrist rest */
  wristRest?: boolean;

  /** Headphone stand style */
  standStyle?: "u_arch" | "post";

  /** Speaker pair toggle */
  speakerPair?: boolean;

  /** Lightweight notebook note */
  noteTitle?: string;
  noteBody?: string;

  /** Desk shelf / riser options */
  shelfStyle?: "riser" | "dual_tier" | "cubby";

  /** Laptop stand platform tilt (0 = flat) */
  standAngleDeg?: number;

  /** Under-desk chassis shelf (PC case support) */
  caseShelfEnabled?: boolean;
  rgbEnabled?: boolean;
  caseShelfWidthCm?: number;
  caseShelfDepthCm?: number;
  caseShelfHeightCm?: number;

  /** Drawer pedestal / under-desk tray options */
  drawerStyle?: "3_drawer" | "2_drawer_file" | "under_tray";
  drawersOpen?: boolean;

  /** Side extension / desk wing options */
  extensionStyle?: "l_wing" | "open_shelf" | "peg_frame";

  /** Chair & seating options */
  chairStyle?: "gaming" | "ergo" | "wooden" | "stool" | "accent";
  chairArmrests?: boolean;
  chairHeadrest?: boolean;
  chairBase?: "casters" | "sled" | "wooden_legs";

  /** Phone options */
  phoneFaceUp?: boolean;
  phoneCameraCount?: 1 | 2 | 3;

  /** Mug & beverage options */
  mugStyle?: "classic" | "travel" | "espresso" | "barrel";
  mugDrink?: "coffee" | "matcha" | "tea" | "cocoa" | "iced" | "water";
  mugFillPct?: number; // 0..100

  /** Pen / Pencil / Stylus options */
  penStyle?: "pen" | "pencil" | "stylus";

  /** Mouse style options */
  mouseStyle?: "ergo" | "gaming" | "minimal" | "vertical" | "trackball";

  /** Keyboard style options */
  keyboardStyle?: KeyboardStyleKind;

  /** Laptop style options */
  laptopStyle?: LaptopStyleKind;

  /** Per-item directional clearance & swing envelope (cm) */
  clearance?: ClearanceSpec;
}

export type DeskEdge = "left" | "right" | "front" | "back";

export interface ItemFitStatus {
  fits: boolean;
  overhangCm: number;
  overhangEdges: DeskEdge[];
  overlapsWithIds: string[];
  maxOverlapCm: number;
  onStandId?: string | null;
}

export interface DeskFitReport {
  allFit: boolean;
  issueCount: number;
  freeAreaPct: number;
  items: Record<string, ItemFitStatus>;
  summary: string;
}

export interface AdjustmentSuggestion {
  itemId: string;
  itemLabel: string;
  reasons: string[];
  actionLabel: string;
  suggestedXCm: number | null;
  suggestedZCm: number | null;
}

export type CameraMode = "hero" | "top" | "seated" | "sweep";

export type RenderStyle = "toon" | "studio" | "blueprint";

export type LightingMood = "golden_hour" | "studio_overcast" | "late_night";

export interface RoomThemeSpec {
  mood: LightingMood;
  wallColor: string;
  floorColor: string;
  accentColor: string;
}
