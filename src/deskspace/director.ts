import type {
  AnimatedWallpaperKind,
  CameraMode,
  DeskItem,
  DeskSpec,
  DeskSurfaceMaterial,
  LightingMood,
  RenderStyle,
  RoomItem,
  RoomItemKind,
  RoomSceneMode,
  RoomThemeSpec,
} from "./core/types";

export interface DirectorCameraOverride {
  active: boolean;
  pos: [number, number, number];
  target: [number, number, number];
  fov?: number;
}

export const directorCameraOverride: DirectorCameraOverride = {
  active: false,
  pos: [0, 0, 0],
  target: [0, 0, 0],
  fov: undefined,
};

export interface DirectorCameraBridge {
  set: (pos: [number, number, number], target: [number, number, number], fov?: number) => void;
  clear: () => void;
  get: () => { pos: [number, number, number]; target: [number, number, number]; fov: number };
  invalidate: () => void;
}

export interface KerfDirectorAPI {
  ready: boolean;
  enterStudio: () => void;
  setMode: (mode: RenderStyle) => void;
  setMood: (mood: LightingMood) => void;
  setTimeOfDay: (hour: number | null) => void;
  setCameraMode: (mode: CameraMode) => void;
  setCamera: (pos: [number, number, number], target: [number, number, number], fov?: number) => void;
  clearCamera: () => void;
  getCamera: () => { pos: [number, number, number]; target: [number, number, number]; fov: number } | null;
  getDesk: () => DeskSpec;
  getItems: () => Array<{
    id: string;
    kind: DeskItem["kind"];
    label: string;
    xCm: number;
    zCm: number;
    widthCm: number;
    depthCm: number;
    heightCm: number;
    placement: DeskItem["placement"];
  }>;
  setWallpaper: (kind: AnimatedWallpaperKind) => void;
  setRgb: (enabled: boolean, ledColor?: string) => void;
  setDeskMaterial: (material: DeskSurfaceMaterial) => void;
  setHud: (opts: { rulers?: boolean; clearance?: boolean; clean?: boolean }) => void;
  loadTemplate: (id: string) => boolean;
  setMonitorSetup: (mode: "single" | "dual") => void;
  selectItem: (id: string | null) => void;
  setPcCaseStyle: (style: NonNullable<DeskItem["pcCaseStyle"]>) => void;
  removeChair: () => void;
  patchItemsByKind: (kind: DeskItem["kind"], patch: Partial<DeskItem>) => void;
  setShowCables: (enabled: boolean) => void;
  setHideItems: (hidden: boolean) => void;
  setLiteMode: (enabled: boolean) => void;
  setRoomSceneMode: (mode: RoomSceneMode) => void;
  patchRoomTheme: (patch: Partial<RoomThemeSpec>) => void;
  getRoomItems: () => RoomItem[];
  patchRoomItemsByKind: (kind: RoomItemKind, patch: Partial<RoomItem>) => void;
  selectRoomItem: (id: string | null) => void;
  setDeskSize: (widthCm: number, depthCm?: number) => void;
  setFitCheckOpen: (open: boolean) => void;
  setRightRail: (open: boolean, tab?: "inspector" | "scene") => void;
}

declare global {
  interface Window {
    __kerfDirector?: KerfDirectorAPI;
    __kerfDirectorCamera?: DirectorCameraBridge;
  }
}

export function isDirectorMode(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return new URLSearchParams(window.location.search).get("director") === "1";
  } catch {
    return false;
  }
}
