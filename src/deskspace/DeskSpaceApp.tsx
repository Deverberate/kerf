import { lazy, startTransition, Suspense, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  Box,
  Cable,
  Check,
  ChevronDown,
  Command,
  ExternalLink,
  Eye,
  EyeOff,
  Github,
  LocateFixed,
  MessageSquare,
  MoreHorizontal,
  Hand,
  Move,
  Orbit,
  Radar,
  Redo2,
  RotateCcw,
  Ruler,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Undo2,
  X,
} from "lucide-react";

import { cx } from "@/lib/cx";
import { useReducedMotion } from "@/lib/useReducedMotion";

import { APP_FILE_PREFIX, APP_WORDMARK } from "./brand";
import { isDirectorMode } from "./director";
import { evaluateClearances, type ClearanceZoneResult } from "./core/clearanceMath";
import { evaluateSeatedErgonomics } from "./core/ergonomicsMath";
import { evaluateDeskFit, getAdjustmentSuggestions } from "./core/fitMath";
import { findBestFitSpot, relocateItemToBestFit } from "./core/fitSolver";
import { LAYOUT_TEMPLATES, type DeskLayoutTemplate } from "./core/layoutTemplates";
import {
  createVersionEntry,
  loadVersionHistory,
  persistVersionHistory,
  type DeskVersionEntry,
} from "./core/versionHistory";
import type { PlanSheetOrientation } from "./core/planSheetExport";
import {
  detectLowEndDevice,
  loadLiteModePreference,
  saveLiteModePreference,
} from "./core/devicePerf";
import {
  getItemClearance,
  ITEM_PURPOSE,
  ITEM_TEMPLATES,
  ROOM_MOOD_PRESETS,
} from "./core/presets";
import {
  buildRoomItemsForSetup,
  createRoomItem,
  findFreeRoomItemSpot,
  resolveRoomDimensions,
  resolveRoomItems,
  ROOM_SCENE_PRESETS,
} from "./core/roomConfig";
import type {
  CameraMode,
  DeskItem,
  DeskItemKind,
  DeskSpec,
  RenderStyle,
  RoomThemeSpec,
  RotationDeg,
} from "./core/types";
import { copyTextWithFallback, downloadCanvasPng } from "./core/clipboard";
import {
  playBumpSound,
  playDeleteSound,
  playDropSound,
  playLockSound,
  playModeSwitchSound,
  playNudgeTick,
  playPickupSound,
  playRotateSound,
  playSelectSound,
  playSnapSound,
  playUiClickSound,
  playWooshSound,
  unlockAudioFromGesture,
  useTypewriterText,
} from "./core/typewriterAudio";
import { SlidingSegmentedControl } from "@/components/ui/SlidingSegmentedControl";
import { BottomItemDock, DOCK_KIND_ICONS } from "./components/BottomItemDock";
import { DesktopInspectorPanel } from "./components/DesktopInspectorPanel";
import { ErgoSightlineHud } from "./components/ErgoSightlineHud";
import type { FeedbackItem } from "./components/FeedbackModal";
import { GUIDED_TOUR_STEPS, GuidedTourBar } from "./components/GuidedTourBar";
import { HeroLandingOverlay } from "./components/HeroLandingOverlay";
import { MobileInspectorSheet } from "./components/MobileInspectorSheet";
import { QualityModeToggle } from "./components/QualityModeToggle";
import {
  formatRenderStyleLabel,
  formatSunClock,
  SceneMenuDrawer,
} from "./components/SceneMenuDrawer";
import { StageErrorBoundary } from "./components/StageErrorBoundary";

const CommandPaletteModal = lazy(() =>
  import("./components/CommandPaletteModal").then((m) => ({ default: m.CommandPaletteModal })),
);
const FeedbackModal = lazy(() =>
  import("./components/FeedbackModal").then((m) => ({ default: m.FeedbackModal })),
);
const FitCheckModal = lazy(() =>
  import("./components/FitCheckModal").then((m) => ({ default: m.FitCheckModal })),
);
import {
  STORAGE_KEY,
  clearLayoutSlot,
  compareLayoutToSlot,
  encodeShareLayoutUrl,
  loadInitialState,
  loadLayoutSlots,
  safeStorageSet,
  sanitizeLayoutForPersistence,
  saveLayoutSlot,
  type LayoutSlotId,
  type LayoutSlots,
} from "./core/persistence";
import type { LengthUnit } from "./core/units";
import type { SnapBurstSpec, StageProjectionHandle } from "./scene/DeskStage3D";

const DeskStage3D = lazy(() =>
  import("./scene/DeskStage3D").then((m) => ({ default: m.DeskStage3D })),
);
const GLASS_STUDIO = "studio-glass";
const TOON_SURFACE =
  "bg-[#172030]/88 backdrop-blur-md border-2 border-[#080a0f] shadow-[4px_4px_0_rgba(8,10,15,0.92)] text-[#edf1f5]";
const BLUEPRINT_SURFACE =
  "bg-[#071c3e]/88 backdrop-blur-md border border-[#38bdf8]/45 ring-1 ring-inset ring-[#7dd3fc]/15 shadow-[0_16px_42px_rgba(3,12,30,0.62)] text-[#e0f2fe]";


const MARKABLE_KINDS = new Set<DeskItem["kind"]>([
  "laptop",
  "monitor",
  "pc_case",
  "speaker",
  "console",
  "phone",
  "mug",
]);

function getCategoryItemDefaults(kind: DeskItemKind): Partial<DeskItem> {
  return {
    finishColor:
      kind === "laptop"
        ? "#2d3440"
        : kind === "pc_case"
          ? "#2a2f38"
          : kind === "desk_shelf" || kind === "side_extension"
            ? "#2b1b12"
            : kind === "chair"
              ? "#1d222b"
              : kind === "mug"
                ? "#e6e8ed"
                : kind === "phone"
                  ? "#202632"
                  : kind === "pen"
                    ? "#c9a36b"
                    : undefined,
    markShape: kind === "laptop" || kind === "phone" ? "ring" : "none",
    markSize: kind === "phone" ? 0.55 : 0.7,
    markOpacity: 0.8,
    lidOpen: kind === "laptop" ? true : undefined,
    lampOn: kind === "lamp" ? true : undefined,
    screenMode: kind === "monitor" || kind === "laptop" || kind === "phone" ? "animated" : undefined,
    animatedWallpaper: kind === "monitor" ? "aurora" : kind === "laptop" || kind === "phone" ? "waves" : undefined,
    screenPattern: kind === "monitor" ? "gradient" : kind === "laptop" || kind === "phone" ? "waves" : undefined,
    screenColor: "#2580c2",
    accentColor: kind === "pc_case" || kind === "console" ? "#34d399" : "#2580c2",
    accentIntensity: 1.4,
    panelLook: kind === "pc_case" ? "smoked_glass" : undefined,
    orientation: kind === "pc_case" || kind === "console" ? "upright" : undefined,
    ventStyle: kind === "console" ? "slots" : undefined,
    standType: kind === "monitor" ? "center_foot" : undefined,
    standStyle: kind === "headphone_stand" ? "u_arch" : undefined,
    speakerPair: kind === "speaker" ? true : undefined,
    noteTitle: kind === "notebook" ? "Desk Plan" : undefined,
    noteBody: kind === "notebook" ? "Measure twice, buy once" : undefined,
    shelfStyle: kind === "desk_shelf" ? "riser" : undefined,
    drawerStyle: kind === "drawer_unit" ? "3_drawer" : undefined,
    extensionStyle: kind === "side_extension" ? "l_wing" : undefined,
    chairStyle: kind === "chair" ? "ergo" : undefined,
    chairArmrests: kind === "chair" ? true : undefined,
    chairHeadrest: kind === "chair" ? true : undefined,
    chairBase: kind === "chair" ? "casters" : undefined,
    phoneFaceUp: kind === "phone" ? false : undefined,
    phoneCameraCount: kind === "phone" ? 3 : undefined,
    mugStyle: kind === "mug" ? "classic" : undefined,
    mugDrink: kind === "mug" ? "coffee" : undefined,
    mugFillPct: kind === "mug" ? 78 : undefined,
    penStyle: kind === "pen" ? "pen" : undefined,
    mouseStyle: kind === "mouse" ? "ergo" : undefined,
    keyboardStyle: kind === "keyboard" ? "tkl" : undefined,
    laptopStyle: kind === "laptop" ? "pro_studio" : undefined,
  };
}



export function DeskSpaceApp() {
  const initial = useMemo(loadInitialState, []);
  const [desk, setDeskState] = useState<DeskSpec>(initial.desk);
  const [items, setItemsState] = useState<DeskItem[]>(initial.items);
  useEffect(() => {
    if (initial.loadWarning) {
      toast.warning(initial.loadWarning);
    }
  }, [initial.loadWarning]);
  const deskRef = useRef(desk);
  deskRef.current = desk;
  const itemsRef = useRef(items);
  itemsRef.current = items;
  type LayoutSnapshot = { desk: DeskSpec; items: DeskItem[] };
  const pastRef = useRef<LayoutSnapshot[]>([]);
  const futureRef = useRef<LayoutSnapshot[]>([]);
  const [historyTick, setHistoryTick] = useState(0);

  const commitLayout = useCallback(
    (
      nextDesk: DeskSpec | ((prev: DeskSpec) => DeskSpec),
      nextItems: DeskItem[] | ((prev: DeskItem[]) => DeskItem[]),
    ) => {
      const curDesk = deskRef.current;
      const curItems = itemsRef.current;
      const resolvedDesk = typeof nextDesk === "function" ? nextDesk(curDesk) : nextDesk;
      const resolvedItems = typeof nextItems === "function" ? nextItems(curItems) : nextItems;
      if (resolvedDesk === curDesk && resolvedItems === curItems) return;
      pastRef.current = [...pastRef.current.slice(-39), { desk: curDesk, items: curItems }];
      futureRef.current = [];
      deskRef.current = resolvedDesk;
      itemsRef.current = resolvedItems;
      setDeskState(resolvedDesk);
      setItemsState(resolvedItems);
      setHistoryTick((t) => t + 1);
    },
    [],
  );

  const setDesk = useCallback(
    (updater: DeskSpec | ((prev: DeskSpec) => DeskSpec)) => {
      commitLayout(updater, (prevItems) => prevItems);
    },
    [commitLayout],
  );

  const setItems = useCallback(
    (updater: DeskItem[] | ((prev: DeskItem[]) => DeskItem[])) => {
      commitLayout((prevDesk) => prevDesk, updater);
    },
    [commitLayout],
  );

  const handleUndo = useCallback(() => {
    const prev = pastRef.current.pop();
    if (!prev) return;
    futureRef.current.push({ desk: deskRef.current, items: itemsRef.current });
    setDeskState(prev.desk);
    setItemsState(prev.items);
    setHistoryTick((t) => t + 1);
    toast("Undid change");
  }, []);

  const handleRedo = useCallback(() => {
    const next = futureRef.current.pop();
    if (!next) return;
    pastRef.current.push({ desk: deskRef.current, items: itemsRef.current });
    setDeskState(next.desk);
    setItemsState(next.items);
    setHistoryTick((t) => t + 1);
    toast("Redid change");
  }, []);

  void historyTick;

  const [unit, setUnit] = useState<LengthUnit>("cm");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileSheetExpanded, setMobileSheetExpanded] = useState(false);
  const [touchInteractionMode, setTouchInteractionMode] = useState<"orbit" | "pan" | "move">("orbit");
  const [showMobileTouchHint, setShowMobileTouchHint] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      return window.localStorage.getItem("deskspace.touchHint.v3") !== "1";
    } catch {
      return false;
    }
  });
  const dismissMobileTouchHint = useCallback(() => {
    setShowMobileTouchHint(false);
    try {
      window.localStorage.setItem("deskspace.touchHint.v3", "1");
    } catch {
      // Ignore private-mode storage errors
    }
  }, []);
  const [inspectorTab, setInspectorTab] = useState<"size" | "mods" | "mark">("size");

  useEffect(() => {
    setMobileSheetExpanded(false);
  }, [selectedId]);
  const [cameraMode, setCameraMode] = useState<CameraMode>(
    () => initial.initialView?.cameraMode ?? "hero",
  );
  const [ergoHudDismissed, setErgoHudDismissed] = useState(false);
  const [ergoHudManual, setErgoHudManual] = useState(false);
  const eyeHorizonRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (cameraMode === "seated") {
      setErgoHudDismissed(false);
    }
  }, [cameraMode]);
  const [roomTheme, setRoomTheme] = useState<RoomThemeSpec>(() => {
    if (initial.initialView?.mood) {
      const preset = ROOM_MOOD_PRESETS[initial.initialView.mood];
      return {
        mood: preset.mood,
        wallColor: preset.wallColor,
        floorColor: preset.floorColor,
        accentColor: preset.accentColor,
      };
    }
    if (initial.savedView?.roomTheme) {
      return initial.savedView.roomTheme;
    }
    const preset = ROOM_MOOD_PRESETS.late_night;
    return {
      mood: preset.mood,
      wallColor: preset.wallColor,
      floorColor: preset.floorColor,
      accentColor: preset.accentColor,
    };
  });
  const roomThemeRef = useRef(roomTheme);
  roomThemeRef.current = roomTheme;
  const [roomPanelOpen, setRoomPanelOpen] = useState(false);
  const [selectedRoomItemId, setSelectedRoomItemId] = useState<string | null>(null);
  const selectedRoomItem = useMemo(() => {
    if (!selectedRoomItemId) return null;
    return resolveRoomItems(roomTheme, desk, items).find((it) => it.id === selectedRoomItemId) ?? null;
  }, [roomTheme, desk, items, selectedRoomItemId]);
  const soundMutedRef = useRef(false);
  const handleSelectRoomItem = useCallback((roomItemId: string | null) => {
    if (!roomItemId) {
      setSelectedRoomItemId(null);
      return;
    }
    const target = resolveRoomItems(roomThemeRef.current, deskRef.current, itemsRef.current).find(
      (it) => it.id === roomItemId,
    );
    const pan = target ? target.xCm / 220 : 0;
    playSelectSound(soundMutedRef.current, target?.kind, pan);
    setSelectedId(null);
    setSelectedRoomItemId(roomItemId);
    setRightRailTab("inspector");
    setDesktopRailOpen(true);
    setSceneMenuOpen(false);
  }, []);
  const handleMoveRoomItem = useCallback(
    (id: string, patch: { xCm?: number; zCm?: number; yCm?: number }) => {
      const target = resolveRoomItems(roomThemeRef.current, desk, items).find((it) => it.id === id);
      const pan = (patch.xCm ?? target?.xCm ?? 0) / 220;
      playDropSound(soundMutedRef.current, "floor", pan, target?.kind);
      setRoomTheme((prev) => {
        const nextItems = resolveRoomItems(prev, desk, items);
        return {
          ...prev,
          items: nextItems.map((it) => (it.id === id ? { ...it, ...patch } : it)),
        };
      });
    },
    [desk, items],
  );
  const handleUpdateSelectedRoomItem = useCallback(
    (patch: Partial<import("./core/types").RoomItem>) => {
      if (!selectedRoomItemId) return;
      if (patch.locked === undefined && patch.rotationDeg === undefined) {
        playUiClickSound(soundMutedRef.current, "swatch");
      }
      setRoomTheme((prev) => ({
        ...prev,
        items: resolveRoomItems(prev, desk, items).map((it) =>
          it.id === selectedRoomItemId ? { ...it, ...patch } : it,
        ),
      }));
    },
    [selectedRoomItemId, desk, items],
  );
  const handleDuplicateSelectedRoomItem = useCallback(() => {
    if (!selectedRoomItem) return;
    const rawCopy = createRoomItem(selectedRoomItem.kind, {
      ...selectedRoomItem,
      id: undefined,
      locked: false,
      label: `${selectedRoomItem.label} copy`,
      xCm: selectedRoomItem.xCm + 28,
      zCm: selectedRoomItem.zCm + 20,
    });
    const dims = resolveRoomDimensions(roomTheme, desk);
    const existing = resolveRoomItems(roomTheme, desk, items);
    const placedCopy = findFreeRoomItemSpot(rawCopy, existing, desk, items, dims);
    setRoomTheme((prev) => ({
      ...prev,
      items: [...resolveRoomItems(prev, desk, items), placedCopy],
    }));
    setSelectedRoomItemId(placedCopy.id);
    playDropSound(soundMutedRef.current, "floor", placedCopy.xCm / 220, placedCopy.kind);
  }, [selectedRoomItem, roomTheme, desk, items]);
  const handleDeleteSelectedRoomItem = useCallback(() => {
    if (!selectedRoomItemId) return;
    const target = resolveRoomItems(roomThemeRef.current, desk, items).find(
      (it) => it.id === selectedRoomItemId,
    );
    playDeleteSound(soundMutedRef.current, target ? target.xCm / 220 : 0);
    setRoomTheme((prev) => ({
      ...prev,
      items: resolveRoomItems(prev, desk, items).filter((it) => it.id !== selectedRoomItemId),
    }));
    setSelectedRoomItemId(null);
  }, [selectedRoomItemId, desk, items]);
  const [sceneMenuOpen, setSceneMenuOpen] = useState(false);
  const [rightRailTab, setRightRailTab] = useState<"inspector" | "scene">("inspector");
  const [desktopRailOpen, setDesktopRailOpen] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);

  // Auto-open contextual Inspector when user clicks an item in 3D
  useEffect(() => {
    if (selectedId) {
      setSelectedRoomItemId(null);
      setRightRailTab("inspector");
      setDesktopRailOpen(true);
    }
  }, [selectedId]);
  const [resetRevision, setResetRevision] = useState(0);
  const [renderStyle, setRenderStyle] = useState<RenderStyle>(
    () => initial.initialView?.renderStyle ?? initial.savedView?.renderStyle ?? "toon",
  );
  const renderStyleRef = useRef(renderStyle);
  renderStyleRef.current = renderStyle;
  const [timeOfDay, setTimeOfDay] = useState<number | null>(() =>
    initial.initialView?.mood ? null : (initial.savedView?.timeOfDay ?? null),
  );
  const [hideItems, setHideItems] = useState(false);
  const [showClearances, setShowClearances] = useState(false);
  const [showDimensions, setShowDimensions] = useState(false);
  const [showCables, setShowCables] = useState(true);
  const [showFitOverlay, setShowFitOverlay] = useState(true);
  const [snapshotMode, setSnapshotMode] = useState(false);
  const [fitCheckOpen, setFitCheckOpen] = useState(false);
  const [fitQueryLabel, setFitQueryLabel] = useState('27" Monitor');
  const [fitQueryKind, setFitQueryKind] = useState<DeskItemKind>("monitor");
  const [fitQueryW, setFitQueryW] = useState(61);
  const [fitQueryD, setFitQueryD] = useState(21);
  const [fitQueryH, setFitQueryH] = useState(44);
  const [tourStep, setTourStep] = useState<number | null>(null);
  const savedExtraMonitorRef = useRef<DeskItem | null>(null);

  useEffect(() => {
    if (!isDirectorMode()) return;
    const styleEl = document.createElement("style");
    styleEl.id = "kerf-director-clean-css";
    styleEl.textContent = `
      html[data-director-clean] header,
      html[data-director-clean] aside,
      html[data-director-clean] nav,
      html[data-director-clean] footer,
      html[data-director-clean] button,
      html[data-director-clean] [role="toolbar"],
      html[data-director-clean] [role="tablist"],
      html[data-director-clean] .spring-pill,
      html[data-director-clean] .z-10:not(:has(canvas)),
      html[data-director-clean] .z-20:not(:has(canvas)),
      html[data-director-clean] .z-30:not(:has(canvas)),
      html[data-director-clean] .z-40:not(:has(canvas)),
      html[data-director-clean] .z-50:not(:has(canvas)) {
        opacity: 0 !important;
        visibility: hidden !important;
        pointer-events: none !important;
      }
    `;
    document.head.appendChild(styleEl);
    window.__kerfDirector = {
      ready: true,
      enterStudio() {
        setHeroOpen(false);
        setTourStep(null);
      },
      setMode(mode) {
        setRenderStyle(mode);
      },
      setMood(mood) {
        setTimeOfDay(null);
        setRoomTheme((prev) => ({ ...prev, mood }));
      },
      setTimeOfDay(hour) {
        setTimeOfDay(hour);
      },
      setCameraMode(mode) {
        window.__kerfDirectorCamera?.clear();
        setCameraMode(mode);
      },
      setCamera(pos, target, fov) {
        window.__kerfDirectorCamera?.set(pos, target, fov);
      },
      clearCamera() {
        window.__kerfDirectorCamera?.clear();
      },
      getCamera() {
        return window.__kerfDirectorCamera?.get() ?? null;
      },
      getDesk() {
        return deskRef.current;
      },
      getItems() {
        return itemsRef.current.map((it) => ({
          id: it.id,
          kind: it.kind,
          label: it.label,
          xCm: it.xCm,
          zCm: it.zCm,
          widthCm: it.widthCm,
          depthCm: it.depthCm,
          heightCm: it.heightCm,
          placement: it.placement,
        }));
      },
      setWallpaper(kind) {
        setItems((prev) =>
          prev.map((it) =>
            it.kind === "monitor" || it.kind === "laptop"
              ? { ...it, screenMode: "animated", animatedWallpaper: kind, lidOpen: true }
              : it,
          ),
        );
      },
      setRgb(enabled, ledColor) {
        setDesk((prev) => ({
          ...prev,
          underDeskLed: enabled,
          ...(ledColor ? { ledColor } : {}),
        }));
        setItems((prev) =>
          prev.map((it) =>
            it.kind === "keyboard"
              ? { ...it, rgbEnabled: enabled, ...(ledColor ? { rgbColor: ledColor } : {}) }
              : it,
          ),
        );
      },
      setDeskMaterial(material) {
        setDesk((prev) => ({ ...prev, material }));
      },
      setHud(opts) {
        if (typeof opts.rulers === "boolean") setShowDimensions(opts.rulers);
        if (typeof opts.clearance === "boolean") setShowClearances(opts.clearance);
        if (typeof opts.clean === "boolean") {
          setSnapshotMode(opts.clean);
          document.documentElement.toggleAttribute("data-director-clean", opts.clean);
        }
      },
      loadTemplate(id) {
        const tpl = LAYOUT_TEMPLATES.find((t) => t.id === id);
        if (!tpl) return false;
        savedExtraMonitorRef.current = null;
        commitLayout(
          { ...tpl.desk },
          tpl.items.map((it) => ({ ...it })),
        );
        setRoomTheme((prev) => ({ ...prev, mood: tpl.mood }));
        setSelectedId(null);
        return true;
      },
      setMonitorSetup(mode) {
        const monitors = itemsRef.current.filter((it) => it.kind === "monitor");
        if (mode === "single") {
          if (monitors.length >= 2) {
            const extra = monitors[monitors.length - 1]!;
            savedExtraMonitorRef.current = extra;
            setItems((prev) => prev.filter((it) => it.id !== extra.id));
          }
        } else {
          if (monitors.length === 1) {
            const primary = monitors[0]!;
            const secWidth = 61;
            const bezelGap = 4.5;
            const toeDeg = -10;
            const secHalfProj = (secWidth / 2) * Math.cos((Math.abs(toeDeg) * Math.PI) / 180);
            const restored = savedExtraMonitorRef.current ?? {
              ...primary,
              id: `dir-mon-2-${Date.now()}`,
              label: '27" Display',
              widthCm: secWidth,
              depthCm: 22,
              heightCm: 44,
              xCm: primary.xCm + primary.widthCm / 2 + bezelGap + secHalfProj,
              zCm: primary.zCm + 1.5,
              rotationDeg: toeDeg,
            };
            savedExtraMonitorRef.current = null;
            setItems((prev) => [...prev, restored]);
          }
        }
      },
      selectItem(id) {
        setSelectedId(id);
      },
      setPcCaseStyle(style) {
        setItems((prev) =>
          prev.map((it) => (it.kind === "pc_case" ? { ...it, pcCaseStyle: style } : it)),
        );
      },
      removeChair() {
        setItems((prev) => prev.filter((it) => it.kind !== "chair"));
      },
      patchItemsByKind(kind, patch) {
        setItems((prev) => prev.map((it) => (it.kind === kind ? { ...it, ...patch } : it)));
      },
      setShowCables(enabled) {
        setShowCables(enabled);
      },
      setHideItems(hidden) {
        setHideItems(hidden);
      },
      setLiteMode(enabled) {
        setLiteMode(enabled);
      },
      setRoomSceneMode(mode) {
        const preset = ROOM_SCENE_PRESETS[mode];
        if (!preset) return;
        const nextThemeBase: RoomThemeSpec = {
          mood: preset.mood,
          sceneMode: preset.id,
          wallColor: preset.wallColor,
          floorColor: preset.floorColor,
          accentColor: preset.accentColor,
          dimensions: { ...preset.dimensions },
        };
        const resolvedDims = resolveRoomDimensions(nextThemeBase, deskRef.current);
        const resolvedItems = buildRoomItemsForSetup(
          mode,
          deskRef.current,
          itemsRef.current,
          resolvedDims,
        );
        setTimeOfDay(null);
        setSelectedRoomItemId(null);
        setRoomTheme({
          ...nextThemeBase,
          dimensions: resolvedDims,
          items: resolvedItems,
        });
      },
      patchRoomTheme(patch) {
        setRoomTheme((prev) => ({ ...prev, ...patch }));
      },
      getRoomItems() {
        return resolveRoomItems(roomThemeRef.current, deskRef.current, itemsRef.current);
      },
      patchRoomItemsByKind(kind, patch) {
        setRoomTheme((prev) => ({
          ...prev,
          items: resolveRoomItems(prev, deskRef.current, itemsRef.current).map((it) =>
            it.kind === kind ? { ...it, ...patch } : it,
          ),
        }));
      },
      selectRoomItem(id) {
        setSelectedId(null);
        setSelectedRoomItemId(id);
      },
      setDeskSize(widthCm, depthCm) {
        setDesk((prev) => ({
          ...prev,
          widthCm,
          ...(typeof depthCm === "number" ? { depthCm } : {}),
        }));
      },
      setFitCheckOpen(open) {
        setFitCheckOpen(open);
      },
      setRightRail(open, tab) {
        if (tab) setRightRailTab(tab);
        setDesktopRailOpen(open);
      },
    };
    return () => {
      styleEl.remove();
      delete window.__kerfDirector;
      document.documentElement.removeAttribute("data-director-clean");
    };
  }, [commitLayout, setDesk, setItems]);
  const [liteMode, setLiteMode] = useState<boolean>(
    () => loadLiteModePreference() ?? detectLowEndDevice(),
  );
  const [heroOpen, setHeroOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem("kerf_hero_seen_v1") !== "1";
    } catch {
      return true;
    }
  });
  const [heroTemplateId, setHeroTemplateId] = useState<string | null>(null);
  const dismissHero = useCallback(() => {
    setHeroOpen(false);
    try {
      localStorage.setItem("kerf_hero_seen_v1", "1");
    } catch {
      // ignore storage errors
    }
  }, []);
  const [layoutSlots, setLayoutSlots] = useState<LayoutSlots>(() => loadLayoutSlots());
  const [versionHistory, setVersionHistory] = useState<DeskVersionEntry[]>(() => loadVersionHistory());
  const [compareSlotId, setCompareSlotId] = useState<LayoutSlotId | null>(null);
  const [sceneSectionsOpen, setSceneSectionsOpen] = useState<Record<string, boolean>>({});
  const [clearanceEditorOpen, setClearanceEditorOpen] = useState(false);
  const [pulseItemId, setPulseItemId] = useState<string | null>(null);
  const [focusItemSignal, setFocusItemSignal] = useState<{ itemId: string; seq: number } | null>(null);
  const [assembleRevision, setAssembleRevision] = useState(0);
  const [snapBurst, setSnapBurst] = useState<SnapBurstSpec | null>(null);
  const pulseTimerRef = useRef<number | null>(null);
  const [actionPopup, setActionPopup] = useState<{ label: string; color: string; seq: number } | null>(null);
  const [soundMuted, setSoundMuted] = useState(false);
  soundMutedRef.current = soundMuted;
  const canvasElementRef = useRef<HTMLCanvasElement | null>(null);
  const renderNowRef = useRef<(() => void) | null>(null);
  const stageProjectorRef = useRef<StageProjectionHandle | null>(null);
  const copiedItemRef = useRef<{ item: DeskItem; pasteCount: number } | null>(null);
  const [dockDrag, setDockDrag] = useState<{
    kind: DeskItemKind;
    clientX: number;
    clientY: number;
    overStage: boolean;
    deskCm: { xCm: number; zCm: number } | null;
  } | null>(null);

  // Feedback (local, no login). Name persists for 2 days.
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackName, setFeedbackName] = useState("");
  const [feedbackMsg, setFeedbackMsg] = useState("");
  const [feedbackItems, setFeedbackItems] = useState<FeedbackItem[]>(() => {
    if (typeof window === "undefined") return [];
    try { return JSON.parse(localStorage.getItem("deskspace-feedback-v1") || "[]") as FeedbackItem[]; } catch { return []; }
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem("deskspace-feedback-name-v1");
      if (!raw) return;
      const parsed = JSON.parse(raw) as { name: string; expiresAt: number };
      if (parsed?.name && parsed?.expiresAt && Date.now() < parsed.expiresAt) {
        setFeedbackName(parsed.name);
      } else {
        localStorage.removeItem("deskspace-feedback-name-v1");
      }
    } catch {}
  }, []);
  const reducedMotion = useReducedMotion();
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [themeReveal, setThemeReveal] = useState<{ x: number; y: number; color: string; seq: number } | null>(null);
  const themeRevealTimerRef = useRef<number | null>(null);
  const styleRevealCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const styleRevealRafRef = useRef<number | null>(null);
  const [stageReady, setStageReady] = useState(false);
  const stageFadeTimerRef = useRef<number | null>(null);
  const storageWarnedRef = useRef(false);
  const perfDegradeWarnedRef = useRef(false);
  const popupTimerRef = useRef<number | null>(null);
  const blobUrlsRef = useRef<Set<string>>(new Set());

  const runViewTransitionFromOrigin = useCallback(
    (origin: { x: number; y: number } | undefined, update: () => void, color = "#38bdf8") => {
      if (origin && !reducedMotion) {
        if (themeRevealTimerRef.current !== null) window.clearTimeout(themeRevealTimerRef.current);
        setThemeReveal((prev) => ({ x: origin.x, y: origin.y, color, seq: (prev?.seq ?? 0) + 1 }));
        themeRevealTimerRef.current = window.setTimeout(() => {
          setThemeReveal(null);
          themeRevealTimerRef.current = null;
        }, 540);
      }
      update();
    },
    [reducedMotion],
  );

  const triggerStyleTransition = useCallback(
    (nextStyle: RenderStyle, origin?: { x: number; y: number }) => {
      if (nextStyle === renderStyleRef.current) return;
      playModeSwitchSound(soundMutedRef.current, nextStyle);
      if (styleRevealRafRef.current !== null) {
        cancelAnimationFrame(styleRevealRafRef.current);
        styleRevealRafRef.current = null;
      }

      const srcCanvas = canvasElementRef.current;
      const overlay = styleRevealCanvasRef.current;
      if (!reducedMotion && srcCanvas && overlay && srcCanvas.width > 0 && srcCanvas.height > 0) {
        renderNowRef.current?.();
        overlay.width = srcCanvas.width;
        overlay.height = srcCanvas.height;
        const ctx = overlay.getContext("2d");
        if (ctx) {
          ctx.clearRect(0, 0, overlay.width, overlay.height);
          ctx.drawImage(srcCanvas, 0, 0);

          const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
          const vh = typeof window !== "undefined" ? window.innerHeight : 800;
          const cx = origin && origin.x < vw / 2 ? "0%" : "100%";
          const cy = origin && origin.y >= vh / 2 ? "100%" : "0%";
          const durationMs = 520;
          const startAt = performance.now();

          overlay.style.display = "block";
          overlay.style.opacity = "1";
          const initMask = `radial-gradient(circle at ${cx} ${cy}, transparent -35%, rgba(0,0,0,0.45) -17.5%, black 0%)`;
          overlay.style.maskImage = initMask;
          overlay.style.webkitMaskImage = initMask;

          const step = (now: number) => {
            const elapsed = now - startAt;
            const t = Math.min(1, elapsed / durationMs);
            const ease = 1 - Math.pow(1 - t, 3);
            const outerPct = ease * 175;
            const innerPct = outerPct - 35;
            const midPct = outerPct - 17.5;
            const mask = `radial-gradient(circle at ${cx} ${cy}, transparent ${innerPct.toFixed(1)}%, rgba(0,0,0,0.45) ${midPct.toFixed(1)}%, black ${outerPct.toFixed(1)}%)`;
            overlay.style.maskImage = mask;
            overlay.style.webkitMaskImage = mask;
            overlay.style.opacity = t > 0.75 ? String(Math.max(0, 1 - (t - 0.75) / 0.25)) : "1";

            if (t < 1) {
              styleRevealRafRef.current = requestAnimationFrame(step);
            } else {
              styleRevealRafRef.current = null;
              overlay.style.display = "none";
              overlay.style.maskImage = "";
              overlay.style.webkitMaskImage = "";
              overlay.style.opacity = "1";
            }
          };
          styleRevealRafRef.current = requestAnimationFrame(step);
        }
      }

      startTransition(() => setRenderStyle(nextStyle));
    },
    [reducedMotion],
  );

  useEffect(() => () => {
    if (themeRevealTimerRef.current !== null) window.clearTimeout(themeRevealTimerRef.current);
    if (styleRevealRafRef.current !== null) cancelAnimationFrame(styleRevealRafRef.current);
  }, []);

  useEffect(() => () => {
    if (stageFadeTimerRef.current !== null) window.clearTimeout(stageFadeTimerRef.current);
  }, []);

  useEffect(() => {
    const urls = blobUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  const handleLocalMediaSelected = useCallback(
    (file: File) => {
      if (!selectedId) return;
      const url = URL.createObjectURL(file);
      blobUrlsRef.current.add(url);
      const mediaKind = file.type.startsWith("video/") ? "video" : "image";
      setItems((prev) =>
        prev.map((it) => {
          if (it.id !== selectedId) return it;
          if (it.screenMediaUrl?.startsWith("blob:")) {
            URL.revokeObjectURL(it.screenMediaUrl);
            blobUrlsRef.current.delete(it.screenMediaUrl);
          }
          return {
            ...it,
            screenMode: "local",
            screenMediaUrl: url,
            screenMediaKind: mediaKind,
          };
        }),
      );
      toast.success("Loaded local wallpaper");
    },
    [selectedId, setItems],
  );
  const panelSurface =
    renderStyle === "toon"
      ? TOON_SURFACE
      : renderStyle === "blueprint"
        ? BLUEPRINT_SURFACE
        : GLASS_STUDIO;

  const toggleSceneSection = (id: string, fallbackOpen: boolean) =>
    setSceneSectionsOpen((prev) => ({ ...prev, [id]: !(prev[id] ?? fallbackOpen) }));
  const triggerActionPopup = useCallback((label: string, color = "#e58f3c") => {
    if (popupTimerRef.current !== null) {
      window.clearTimeout(popupTimerRef.current);
    }
    setActionPopup((prev) => ({ label, color, seq: (prev?.seq ?? 0) + 1 }));
    popupTimerRef.current = window.setTimeout(() => {
      setActionPopup(null);
      popupTimerRef.current = null;
    }, 2200);
  }, []);

  const triggerSnapBurst = useCallback((xCm: number, zCm: number, yCm: number, color = "#5ec79a") => {
    setSnapBurst((prev) => ({ xCm, zCm, yCm, color, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  // Draggable + Retractable Bottom Dock state (collapsed to a sleek Add Gear pill by default)
  const [dockOpen, setDockOpen] = useState(false);
  const [dockOffset, setDockOffset] = useState({ x: 0, y: 0 });
  const dockDragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ active: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  const [adjustmentsOpen, setAdjustmentsOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");

  // Draggable HUD panels (Scene + Inspect)
  const [sceneOffset, setSceneOffset] = useState({ x: 0, y: 0 });
  const [inspectOffset, setInspectOffset] = useState({ x: 0, y: 0 });
  const panelDragRef = useRef<{
    kind: "scene" | "inspect" | null;
    startX: number; startY: number; origX: number; origY: number;
  }>({ kind: null, startX: 0, startY: 0, origX: 0, origY: 0 });

  const onPanelDragStart = (kind: "scene" | "inspect") => (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest("button, input, select, textarea, label, a")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const current = kind === "scene" ? sceneOffset : inspectOffset;
    panelDragRef.current = { kind, startX: e.clientX, startY: e.clientY, origX: current.x, origY: current.y };
  };
  const onPanelDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = panelDragRef.current;
    if (!drag.kind) return;
    const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
    const vh = typeof window !== "undefined" ? window.innerHeight : 800;
    const rawX = drag.origX + (e.clientX - drag.startX);
    const rawY = drag.origY + (e.clientY - drag.startY);
    const minX = Math.min(-24, -(vw - 340));
    const maxY = Math.max(40, vh - 220);
    const next = {
      x: Math.max(minX, Math.min(24, rawX)),
      y: Math.max(-48, Math.min(maxY, rawY)),
    };
    if (drag.kind === "scene") setSceneOffset(next);
    else setInspectOffset(next);
  };
  const onPanelDragEnd = () => { panelDragRef.current.kind = null; };

  const fitReport = useMemo(() => evaluateDeskFit(desk, items), [desk, items]);
  const clearanceReport = useMemo(
    () => evaluateClearances(desk, items, fitReport),
    [desk, items, fitReport],
  );
  const deferredDeskForSuggestions = useDeferredValue(desk);
  const deferredItemsForSuggestions = useDeferredValue(items);
  const deferredFitForSuggestions = useDeferredValue(fitReport);
  const adjustments = useMemo(
    () =>
      deferredFitForSuggestions.issueCount > 0 || clearanceReport.conflictCount > 0
        ? getAdjustmentSuggestions(
            deferredDeskForSuggestions,
            deferredItemsForSuggestions,
            deferredFitForSuggestions,
          )
        : [],
    [
      deferredDeskForSuggestions,
      deferredItemsForSuggestions,
      deferredFitForSuggestions,
      clearanceReport.conflictCount,
    ],
  );
  const selectedItem = useMemo(
    () => items.find((it) => it.id === selectedId) ?? null,
    [items, selectedId],
  );
  const selectedFit = selectedItem ? fitReport.items[selectedItem.id] : undefined;
  const selectedClearance = selectedItem ? clearanceReport.items[selectedItem.id] : undefined;
  const selectedClearanceSpec = selectedItem ? getItemClearance(selectedItem) : undefined;
  const tourBodyFull = tourStep !== null ? (GUIDED_TOUR_STEPS[tourStep]?.body ?? "") : "";
  const { displayText: typedTourBody } = useTypewriterText(
    tourBodyFull,
    tourStep !== null ? `tour-${tourStep}` : null,
    soundMuted,
  );

  const fitSolverResult = useMemo(
    () =>
      fitCheckOpen
        ? findBestFitSpot(desk, items, {
            label: fitQueryLabel,
            kind: fitQueryKind,
            widthCm: fitQueryW,
            depthCm: fitQueryD,
            heightCm: fitQueryH,
          })
        : null,
    [fitCheckOpen, desk, items, fitQueryLabel, fitQueryKind, fitQueryW, fitQueryD, fitQueryH],
  );

  const handlePlaceBestFit = () => {
    if (!fitSolverResult?.fits || !fitSolverResult.bestSpot) return;
    const id = `${fitQueryKind}-${Date.now().toString(36)}`;
    const spot = fitSolverResult.bestSpot;
    const newItem: DeskItem = {
      ...getCategoryItemDefaults(fitQueryKind),
      ...fitSolverResult.previewItem,
      id,
      xCm: spot.xCm,
      zCm: spot.zCm,
      rotationDeg: spot.rotationDeg,
    };
    setItems((prev) => [...prev, newItem]);
    playDropSound(soundMuted, desk.material, spot.xCm / Math.max(40, desk.widthCm * 0.65), newItem.kind);
    setSelectedId(id);
    setFitCheckOpen(false);
    toast.success(`Placed ${newItem.label}`);
    triggerActionPopup("BEST SPOT", "#5ec79a");
  };

  const flyToWarningItem = useCallback((itemId: string) => {
    setSelectedId(itemId);
    setShowClearances(true);
    setPulseItemId(itemId);
    setFocusItemSignal((prev) => ({ itemId, seq: (prev?.seq ?? 0) + 1 }));
    if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = window.setTimeout(() => setPulseItemId(null), 2400);
  }, []);

  const purposeFull = selectedItem ? ITEM_PURPOSE[selectedItem.kind] : "";
  const { displayText: typedPurpose, isTyping } = useTypewriterText(
    purposeFull,
    selectedItem?.id ?? null,
    soundMuted,
  );

  // Reset to "size" tab if newly selected item has no mark surface while on "mark" tab
  useEffect(() => {
    if (selectedItem && inspectorTab === "mark" && !MARKABLE_KINDS.has(selectedItem.kind)) {
      setInspectorTab("size");
    }
  }, [selectedItem, inspectorTab]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const ok = safeStorageSet(
        STORAGE_KEY,
        JSON.stringify(
          sanitizeLayoutForPersistence(desk, items, { renderStyle, roomTheme, timeOfDay }),
        ),
      );
      if (!ok && !storageWarnedRef.current) {
        storageWarnedRef.current = true;
        toast.warning("Storage is full or private — copy a share link to save your layout.");
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [desk, items, renderStyle, roomTheme, timeOfDay]);

  useEffect(() => {
    saveLiteModePreference(liteMode);
  }, [liteMode]);

  const handleToggleLiteMode = useCallback(() => {
    setLiteMode((prev) => {
      const nextLite = !prev;
      playModeSwitchSound(soundMutedRef.current, nextLite ? "blueprint" : "studio");
      triggerActionPopup(nextLite ? "LITE MODE" : "HIGH QUALITY", nextLite ? "#5ec79a" : "#e58f3c");
      toast(
        nextLite
          ? "Lite mode on — faster & smoother on phones"
          : "High Quality mode on — full lighting & shadows",
      );
      return nextLite;
    });
  }, [triggerActionPopup]);

  const spawnClonedItem = useCallback(
    (source: DeskItem, targetXCm: number, targetZCm: number) => {
      const cur = itemsRef.current;
      let id = `item-${source.kind}-${Date.now().toString(36)}`;
      while (cur.some((it) => it.id === id)) {
        id = `item-${source.kind}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 4)}`;
      }
      const cloned: DeskItem = {
        ...source,
        id,
        xCm: Math.round(targetXCm * 10) / 10,
        zCm: Math.round(targetZCm * 10) / 10,
        locked: false,
      };
      setItems((prev) => [...prev, cloned]);
      setSelectedId(id);
      playSnapSound(soundMuted);
      triggerSnapBurst(
        cloned.xCm,
        cloned.zCm,
        cloned.placement === "under_desk" ? 6 : deskRef.current.heightCm + 4,
        "#e58f3c",
      );
      triggerActionPopup(`PASTED ${cloned.label.toUpperCase()}`, "#e58f3c");
      toast.success(`Pasted ${cloned.label}`);
    },
    [setItems, soundMuted, triggerActionPopup, triggerSnapBurst],
  );

  const handleCopySelected = useCallback(() => {
    const cur = selectedId ? itemsRef.current.find((it) => it.id === selectedId) : null;
    if (!cur) return;
    copiedItemRef.current = { item: { ...cur }, pasteCount: 0 };
    playSnapSound(soundMuted);
    triggerActionPopup(`COPIED ${cur.label.toUpperCase()}`, "#38bdf8");
    toast.success(`Copied ${cur.label}`);
  }, [selectedId, soundMuted, triggerActionPopup]);

  const handlePasteItem = useCallback(() => {
    const entry = copiedItemRef.current;
    if (!entry) return;
    const hoverCm = stageProjectorRef.current?.getLastHoverDeskCm();
    if (hoverCm) {
      spawnClonedItem(entry.item, hoverCm.xCm, hoverCm.zCm);
      return;
    }
    const nextCount = entry.pasteCount + 1;
    entry.pasteCount = nextCount;
    const offset = nextCount * 4;
    spawnClonedItem(entry.item, entry.item.xCm + offset, entry.item.zCm + offset);
  }, [spawnClonedItem]);

  const handleDuplicateSelected = useCallback(() => {
    const cur = selectedId ? itemsRef.current.find((it) => it.id === selectedId) : null;
    if (cur) {
      copiedItemRef.current = { item: { ...cur }, pasteCount: 1 };
      spawnClonedItem(cur, cur.xCm + 4, cur.zCm + 4);
      return;
    }
    if (selectedRoomItem) {
      handleDuplicateSelectedRoomItem();
      playSnapSound(soundMuted);
      toast(`Duplicated ${selectedRoomItem.label}`);
    }
  }, [selectedId, spawnClonedItem, selectedRoomItem, handleDuplicateSelectedRoomItem, soundMuted]);

  const nudgeStartSnapshotRef = useRef<{ desk: DeskSpec; items: DeskItem[] } | null>(null);
  const nudgePendingRef = useRef<{ id: string; dx: number; dz: number } | null>(null);
  const nudgeRafRef = useRef<number | null>(null);
  const nudgeSettleTimerRef = useRef<number | null>(null);
  const [nudging, setNudging] = useState(false);

  useEffect(() => {
    const flushNudge = () => {
      nudgeRafRef.current = null;
      const pending = nudgePendingRef.current;
      if (!pending) return;
      nudgePendingRef.current = null;
      setItemsState((prev) =>
        prev.map((it) =>
          it.id === pending.id ? { ...it, xCm: it.xCm + pending.dx, zCm: it.zCm + pending.dz } : it,
        ),
      );
      playNudgeTick(soundMuted, 0);
    };

    const commitNudgeHistory = () => {
      if (nudgeSettleTimerRef.current !== null) {
        window.clearTimeout(nudgeSettleTimerRef.current);
        nudgeSettleTimerRef.current = null;
      }
      setNudging(false);
      if (nudgeRafRef.current !== null) {
        cancelAnimationFrame(nudgeRafRef.current);
        flushNudge();
      }
      if (nudgeStartSnapshotRef.current) {
        pastRef.current.push(nudgeStartSnapshotRef.current);
        if (pastRef.current.length > 50) pastRef.current.shift();
        futureRef.current = [];
        nudgeStartSnapshotRef.current = null;
        setHistoryTick((t) => t + 1);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingText =
        Boolean(target) &&
        (target!.tagName === "INPUT" ||
          target!.tagName === "TEXTAREA" ||
          target!.tagName === "SELECT" ||
          target!.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((p) => !p);
        return;
      }
      if (isEditingText) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "c") {
        if (selectedId) {
          e.preventDefault();
          handleCopySelected();
        }
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "v") {
        if (copiedItemRef.current) {
          e.preventDefault();
          handlePasteItem();
        }
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "d") {
        if (selectedId) {
          e.preventDefault();
          handleDuplicateSelected();
        }
        return;
      }

      if (e.key === "?" || (e.shiftKey && e.key === "/")) {
        e.preventDefault();
        setShortcutsOpen((o) => !o);
        return;
      }

      if (e.key === "Escape") {
        setPaletteOpen(false);
        setShortcutsOpen(false);
        setAdjustmentsOpen(false);
        setSceneMenuOpen(false);
        setRoomPanelOpen(false);
        setFeedbackOpen(false);
        setFitCheckOpen(false);
        setMoreMenuOpen(false);
        setZenMode(false);
        setSelectedId(null);
        return;
      }

      if ((e.key === "h" || e.key === "H") && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setZenMode((v) => !v);
        return;
      }

      if ((e.key === "t" || e.key === "T") && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        const order: RenderStyle[] = ["toon", "studio", "blueprint"];
        const nextStyle = order[(order.indexOf(renderStyleRef.current) + 1) % order.length]!;
        triggerStyleTransition(nextStyle);
        triggerActionPopup(
          nextStyle === "toon"
            ? "TOON DIORAMA"
            : nextStyle === "blueprint"
              ? "BLUEPRINT CAD"
              : "STUDIO PBR",
          nextStyle === "toon" ? "#ff85b3" : nextStyle === "blueprint" ? "#7dd3fc" : "#38bdf8",
        );
        return;
      }

      if ((e.key === "m" || e.key === "M") && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        unlockAudioFromGesture();
        setSoundMuted((prev) => {
          const next = !prev;
          if (!next) playWooshSound(false);
          triggerActionPopup(next ? "SOUND MUTED" : "SOUND ON", next ? "#94a3b8" : "#5ec79a");
          toast(next ? "Sound muted" : "Sound unmuted");
          return next;
        });
        return;
      }

      if ((e.key === "l" || e.key === "L") && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setLiteMode((prev) => {
          const next = !prev;
          triggerActionPopup(next ? "LITE MODE ON" : "FULL QUALITY", next ? "#5ec79a" : "#38bdf8");
          toast(next ? "Lite mode on — smoother FPS" : "Lite mode off — full quality");
          return next;
        });
        return;
      }

      if ((e.key === "1" || e.key === "2" || e.key === "3" || e.key === "4") && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        const camMap: Record<string, CameraMode> = { "1": "hero", "2": "top", "3": "seated", "4": "sweep" };
        const nextCam = camMap[e.key]!;
        setCameraMode(nextCam);
        setResetRevision((n) => n + 1);
        triggerActionPopup(nextCam.toUpperCase(), "#38bdf8");
        return;
      }

      if ((e.key === "c" || e.key === "C") && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        playSnapSound(soundMuted);
        setShowClearances((v) => {
          const next = !v;
          triggerActionPopup(next ? "CLEARANCES ON" : "CLEARANCES OFF", "#38bdf8");
          return next;
        });
        return;
      }

      if ((e.key === "w" || e.key === "W") && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        playSnapSound(soundMuted);
        setShowCables((v) => {
          const next = !v;
          triggerActionPopup(next ? "WIRES ON" : "WIRES OFF", "#5ec79a");
          return next;
        });
        return;
      }

      if ((e.key === "u" || e.key === "U") && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        playSnapSound(soundMuted);
        setShowDimensions((v) => {
          const next = !v;
          triggerActionPopup(next ? "RULERS ON" : "RULERS OFF", "#e58f3c");
          return next;
        });
        return;
      }

      if ((e.key === "o" || e.key === "O") && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        playSnapSound(soundMuted);
        setShowFitOverlay((v) => {
          const next = !v;
          triggerActionPopup(next ? "FIT ZONES ON" : "FIT ZONES OFF", "#eb7366");
          return next;
        });
        return;
      }

      if ((e.key === "f" || e.key === "F") && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setFitCheckOpen((v) => !v);
        return;
      }

      if ((e.key === "e" || e.key === "E") && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        playSnapSound(soundMuted);
        if (cameraMode === "seated") {
          setErgoHudDismissed((prev) => {
            const nextOpen = prev;
            triggerActionPopup(nextOpen ? "ERGO HUD ON" : "ERGO HUD OFF", "#38bdf8");
            return !prev;
          });
        } else {
          setErgoHudManual((prev) => {
            const nextOpen = !prev;
            triggerActionPopup(nextOpen ? "ERGO HUD ON" : "ERGO HUD OFF", "#38bdf8");
            return nextOpen;
          });
        }
        return;
      }

      const activeId = selectedId;
      if (!activeId) return;
      const curItem = itemsRef.current.find((i) => i.id === activeId);
      if (!curItem) return;

      if (e.key === " " && curItem.kind === "laptop" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        const nextOpen = !(curItem.lidOpen ?? true);
        setItems((prev) =>
          prev.map((it) => (it.id === activeId ? { ...it, lidOpen: nextOpen } : it)),
        );
        triggerActionPopup(nextOpen ? "LID OPEN" : "LID CLOSED", "#e58f3c");
        return;
      }

      if (e.key === "r" || e.key === "R") {
        if (curItem.locked) {
          toast("Item is locked — unlock to rotate");
          return;
        }
        e.preventDefault();
        setItems((prev) =>
          prev.map((it) =>
            it.id === activeId
              ? { ...it, rotationDeg: ((it.rotationDeg + 90) % 360) as RotationDeg }
              : it,
          ),
        );
        return;
      }

      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        setItems((prev) => prev.filter((it) => it.id !== activeId));
        setSelectedId(null);
        toast(`Removed ${curItem.label}`);
        return;
      }

      const step = e.shiftKey ? 10 : 1;
      let dx = 0;
      let dz = 0;
      if (e.key === "ArrowLeft") dx = -step;
      else if (e.key === "ArrowRight") dx = step;
      else if (e.key === "ArrowUp") dz = -step;
      else if (e.key === "ArrowDown") dz = step;
      if (dx !== 0 || dz !== 0) {
        if (curItem.locked) {
          toast("Item is locked — unlock to move");
          return;
        }
        e.preventDefault();
        if (!nudgeStartSnapshotRef.current) {
          nudgeStartSnapshotRef.current = { desk: deskRef.current, items: itemsRef.current };
        }
        setNudging(true);
        if (nudgeSettleTimerRef.current !== null) {
          window.clearTimeout(nudgeSettleTimerRef.current);
        }
        nudgeSettleTimerRef.current = window.setTimeout(() => {
          nudgeSettleTimerRef.current = null;
          setNudging(false);
        }, 140);
        const existing = nudgePendingRef.current;
        if (existing && existing.id === activeId) {
          existing.dx += dx;
          existing.dz += dz;
        } else {
          nudgePendingRef.current = { id: activeId, dx, dz };
        }
        if (nudgeRafRef.current === null) {
          nudgeRafRef.current = requestAnimationFrame(flushNudge);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (
        e.key === "ArrowLeft" ||
        e.key === "ArrowRight" ||
        e.key === "ArrowUp" ||
        e.key === "ArrowDown"
      ) {
        commitNudgeHistory();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", commitNudgeHistory);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", commitNudgeHistory);
      commitNudgeHistory();
    };
  }, [selectedId, cameraMode, soundMuted, handleUndo, handleRedo, handleCopySelected, handlePasteItem, handleDuplicateSelected, setItems, runViewTransitionFromOrigin, triggerActionPopup]);

  const fitItemsRef = useRef(fitReport.items);
  fitItemsRef.current = fitReport.items;

  // Keep laptop tilt attached to the stand it sits on (internal sync without dirtying undo history).
  useEffect(() => {
    setItemsState((prev) => {
      let changed = false;
      const next = prev.map((it) => {
        if (it.kind !== "laptop") return it;
        const standId = fitReport.items[it.id]?.onStandId;
        const stand = standId ? prev.find((p) => p.id === standId && p.kind === "laptop_stand") : null;
        if (!stand) return it;
        const desiredTilt = stand.standAngleDeg ?? 18;
        const updates: Partial<DeskItem> = {};
        if (it.rotationDeg !== stand.rotationDeg) updates.rotationDeg = stand.rotationDeg;
        if ((it.laptopTiltDeg ?? -1) !== desiredTilt) updates.laptopTiltDeg = desiredTilt;
        if (it.xCm !== stand.xCm || it.zCm !== stand.zCm) { updates.xCm = stand.xCm; updates.zCm = stand.zCm; }
        if (Object.keys(updates).length === 0) return it;
        changed = true;
        return { ...it, ...updates };
      });
      return changed ? next : prev;
    });
  }, [fitReport.items]);

  const handleMoveItem = useCallback((id: string, xCm: number, zCm: number) => {
    const cur = itemsRef.current;
    const movingCur = cur.find((it) => it.id === id);
    if (!movingCur || movingCur.locked) return;

    let snappedToStand = false;
    if (movingCur.kind === "laptop") {
      const stand = cur.find(
        (it) => it.kind === "laptop_stand" && Math.hypot(xCm - it.xCm, zCm - it.zCm) <= 10,
      );
      if (stand && (movingCur.xCm !== stand.xCm || movingCur.zCm !== stand.zCm)) {
        snappedToStand = true;
        triggerSnapBurst(stand.xCm, stand.zCm, deskRef.current.heightCm + 12, "#5ec79a");
        triggerActionPopup("STACKED ON STAND", "#5ec79a");
        playSnapSound(soundMuted, stand.xCm / Math.max(40, deskRef.current.widthCm * 0.65));
        navigator.vibrate?.(10);
      }
    }
    if (!snappedToStand && (movingCur.xCm !== xCm || movingCur.zCm !== zCm)) {
      const pan = xCm / Math.max(40, deskRef.current.widthCm * 0.65);
      playDropSound(soundMuted, deskRef.current.material, pan, movingCur.kind);
    }

    setItems((prev) => {
      const moving = prev.find((it) => it.id === id);
      if (!moving || moving.locked) return prev;

      let nextX = xCm;
      let nextZ = zCm;

      // Magnetic snap when dragging a laptop within 10 cm of a laptop_stand
      if (moving.kind === "laptop") {
        const stand = prev.find(
          (it) => it.kind === "laptop_stand" && Math.hypot(xCm - it.xCm, zCm - it.zCm) <= 10,
        );
        if (stand) {
          nextX = stand.xCm;
          nextZ = stand.zCm;
        }
      }

      const dx = nextX - moving.xCm;
      const dz = nextZ - moving.zCm;
      if (dx === 0 && dz === 0) return prev;

      const fitItems = fitItemsRef.current;
      return prev.map((it) => {
        if (it.id === id) return { ...it, xCm: nextX, zCm: nextZ };
        // If moving a support surface, carry items stacked on it
        if (
          (moving.kind === "laptop_stand" || moving.kind === "desk_shelf" || moving.kind === "side_extension") &&
          fitItems[it.id]?.onStandId === moving.id &&
          !it.locked
        ) {
          return { ...it, xCm: it.xCm + dx, zCm: it.zCm + dz };
        }
        return it;
      });
    });
  }, [setItems, soundMuted, triggerActionPopup, triggerSnapBurst]);

  const handleMoveItems = useCallback(
    (moves: ReadonlyArray<{ id: string; xCm: number; zCm: number }>) => {
      if (moves.length === 0) return;
      const lead = itemsRef.current.find((it) => it.id === moves[0]?.id);
      playDropSound(soundMutedRef.current, deskRef.current.material, 0, lead?.kind);
      setItems((prev) =>
        prev.map((it) => {
          const m = moves.find((mv) => mv.id === it.id);
          return m && !it.locked ? { ...it, xCm: m.xCm, zCm: m.zCm } : it;
        }),
      );
    },
    [],
  );

  const handleMoveDesk = useCallback((xCm: number, zCm: number) => {
    if (!deskRef.current.locked && (deskRef.current.xCm !== xCm || deskRef.current.zCm !== zCm)) {
      playDropSound(soundMutedRef.current, "floor", 0, "desk");
    }
    setDesk((d) => (d.locked || (d.xCm === xCm && d.zCm === zCm) ? d : { ...d, xCm, zCm }));
  }, []);

  const handleResizeItem = useCallback((id: string, widthCm: number, depthCm: number) => {
    setItems((prev) =>
      prev.map((it) =>
        it.id === id && !it.locked ? { ...it, widthCm, depthCm } : it,
      ),
    );
  }, []);

  const handleResizeDesk = useCallback((widthCm: number, depthCm: number) => {
    setDesk((d) =>
      d.locked
        ? d
        : {
            ...d,
            id: "custom",
            label: `Custom · ${widthCm}×${depthCm}`,
            widthCm,
            depthCm,
          },
    );
  }, []);

  const handleDragMotion = useCallback(() => {
    setMobileSheetExpanded(false);
    // Sound is user-feedback (not motion) — respect mute, not reduced-motion.
    playPickupSound(soundMuted, selectedItem?.kind ?? selectedRoomItem?.kind);
  }, [soundMuted, selectedItem?.kind, selectedRoomItem?.kind]);

  const handleFocusSelected = useCallback(() => {
    const targetId = selectedItem?.id ?? selectedRoomItem?.id;
    if (!targetId) return;
    playWooshSound(soundMuted);
    setFocusItemSignal((prev) => ({ itemId: targetId, seq: (prev?.seq ?? 0) + 1 }));
  }, [selectedItem, selectedRoomItem, soundMuted]);

  const handleSpanAllScreens = useCallback(
    (enabled: boolean) => {
      setItems((prev) =>
        prev.map((it) =>
          it.kind === "monitor" || (it.kind === "laptop" && (it.lidOpen ?? true))
            ? { ...it, screenSpan: enabled }
            : it,
        ),
      );
      playSnapSound(soundMuted);
      toast.success(enabled ? "Wallpaper stretched across all displays" : "Disabled screen span");
    },
    [setItems, soundMuted],
  );

  const handleToggleLockSelected = useCallback(() => {
    if (selectedItem) {
      const nextLocked = !selectedItem.locked;
      setItems((prev) =>
        prev.map((it) => (it.id === selectedItem.id ? { ...it, locked: nextLocked } : it)),
      );
      playLockSound(soundMuted, nextLocked, selectedItem.xCm / Math.max(40, desk.widthCm * 0.65));
      toast(nextLocked ? `Locked ${selectedItem.label}` : `Unlocked ${selectedItem.label}`);
      return;
    }
    if (selectedRoomItem) {
      const nextLocked = !selectedRoomItem.locked;
      handleUpdateSelectedRoomItem({ locked: nextLocked });
      playLockSound(soundMuted, nextLocked, 0);
      toast(nextLocked ? `Locked ${selectedRoomItem.label}` : `Unlocked ${selectedRoomItem.label}`);
    }
  }, [selectedItem, selectedRoomItem, setItems, handleUpdateSelectedRoomItem, soundMuted, desk.widthCm]);

  const ergoHudOpen = cameraMode === "seated" ? !ergoHudDismissed : ergoHudManual;
  const ergoReport = useMemo(
    () =>
      evaluateSeatedErgonomics(
        ergoHudOpen ? desk : deferredDeskForSuggestions,
        ergoHudOpen ? items : deferredItemsForSuggestions,
      ),
    [ergoHudOpen, desk, items, deferredDeskForSuggestions, deferredItemsForSuggestions],
  );

  const handleRotateSelected = useCallback(() => {
    if (!selectedItem) {
      if (!selectedRoomItem) return;
      if (selectedRoomItem.locked) {
        toast("Item is locked — unlock to rotate");
        return;
      }
      if (
        selectedRoomItem.kind === "mirror" ||
        selectedRoomItem.kind === "slat_panel" ||
        selectedRoomItem.kind === "wall_art" ||
        selectedRoomItem.kind === "door" ||
        selectedRoomItem.kind === "window"
      ) {
        return;
      }
      const nextRot = (selectedRoomItem.rotationDeg + 90) % 360;
      playRotateSound(soundMuted, 0);
      handleUpdateSelectedRoomItem({ rotationDeg: nextRot });
      return;
    }
    if (selectedItem.locked) {
      toast("Item is locked — unlock to rotate");
      return;
    }
    const nextRot = ((selectedItem.rotationDeg + 90) % 360) as RotationDeg;
    playRotateSound(soundMuted, selectedItem.xCm / Math.max(40, desk.widthCm * 0.65));
    const fitItems = fitItemsRef.current;
    setItems((prev) =>
      prev.map((it) => {
        if (it.id === selectedItem.id) return { ...it, rotationDeg: nextRot };
        if (
          selectedItem.kind === "laptop_stand" &&
          it.kind === "laptop" &&
          fitItems[it.id]?.onStandId === selectedItem.id
        ) {
          return { ...it, rotationDeg: ((it.rotationDeg + 90) % 360) as RotationDeg };
        }
        return it;
      }),
    );
  }, [selectedItem, selectedRoomItem, setItems, handleUpdateSelectedRoomItem, soundMuted, desk.widthCm]);

  const handleSetTiltDeg = (deg: number) => {
    if (!selectedItem || !Number.isFinite(deg)) return;
    if (selectedItem.locked) {
      toast("Item is locked — unlock to tilt");
      return;
    }
    const normalized = Math.max(-180, Math.min(180, Math.round(deg)));
    const dRot = normalized - selectedItem.rotationDeg;
    const fitItems = fitItemsRef.current;
    setItems((prev) =>
      prev.map((it) => {
        if (it.id === selectedItem.id) return { ...it, rotationDeg: normalized };
        if (
          selectedItem.kind === "laptop_stand" &&
          it.kind === "laptop" &&
          fitItems[it.id]?.onStandId === selectedItem.id
        ) {
          let coupled = it.rotationDeg + dRot;
          while (coupled > 180) coupled -= 360;
          while (coupled < -180) coupled += 360;
          return { ...it, rotationDeg: coupled };
        }
        return it;
      }),
    );
  };

  const handleUpdateSelected = (patch: Partial<DeskItem>) => {
    if (!selectedItem) return;
    playUiClickSound(soundMuted, "swatch");
    setItems((prev) =>
      prev.map((it) => (it.id === selectedItem.id ? { ...it, ...patch } : it)),
    );
  };

  const handleApplySuggestion = (itemId: string, xCm: number | null, zCm: number | null) => {
    const target = items.find((it) => it.id === itemId);
    if (target?.locked) {
      toast("Item is locked — unlock to adjust");
      return;
    }
    if (xCm === null || zCm === null) {
      setSelectedId(itemId);
      toast("Try enlarging the desk or shrinking the item");
      return;
    }
    setItems((prev) => prev.map((it) => (it.id === itemId ? { ...it, xCm, zCm } : it)));
    setSelectedId(itemId);
    playSnapSound(soundMuted, xCm / Math.max(40, desk.widthCm * 0.65));
    toast.success("Adjusted placement");
  };

  const handleAutoFixAll = () => {
    let nextItems = [...items];
    let movedCount = 0;
    for (let pass = 0; pass < nextItems.length; pass++) {
      const rep = evaluateDeskFit(desk, nextItems);
      const sugs = getAdjustmentSuggestions(desk, nextItems, rep);
      const fixable = sugs.find((s) => {
        if (s.suggestedXCm === null || s.suggestedZCm === null) return false;
        const target = nextItems.find((it) => it.id === s.itemId);
        return !target?.locked;
      });
      if (!fixable) break;
      nextItems = nextItems.map((it) =>
        it.id === fixable.itemId
          ? { ...it, xCm: fixable.suggestedXCm!, zCm: fixable.suggestedZCm! }
          : it,
      );
      movedCount++;
    }
    setItems(nextItems);
    if (movedCount > 0) {
      triggerSnapBurst(0, 0, desk.heightCm + 6, "#e58f3c");
      triggerActionPopup(`AUTO-FIXED ${movedCount} ${movedCount === 1 ? "ITEM" : "ITEMS"}`, "#e58f3c");
      toast.success(`Adjusted ${movedCount} ${movedCount === 1 ? "item" : "items"}`);
    } else {
      toast("No automatic placement found—try a larger desk preset");
    }
  };

  const handlePlacePerfectly = () => {
    if (!selectedItem) return;
    if (selectedItem.locked) {
      toast("Item is locked — unlock to place perfectly");
      return;
    }
    const res = relocateItemToBestFit(desk, items, selectedItem);
    if (!res.fits || !res.bestSpot) {
      toast(`No fitting spot — ${res.verdict}`);
      return;
    }
    const spot = res.bestSpot;
    setItems((prev) =>
      prev.map((it) =>
        it.id === selectedItem.id
          ? { ...it, xCm: spot.xCm, zCm: spot.zCm, rotationDeg: spot.rotationDeg }
          : it,
      ),
    );
    triggerSnapBurst(
      spot.xCm,
      spot.zCm,
      selectedItem.placement === "under_desk" ? 6 : desk.heightCm + 4,
      "#5ec79a",
    );
    triggerActionPopup("PLACED PERFECTLY", "#5ec79a");
    toast.success(`Placed ${selectedItem.label} in the best 1 cm spot`);
  };


  const findNextTableXCm = useCallback(
    (widthCm: number) => {
      const rightEdges = [deskRef.current.widthCm / 2];
      for (const it of itemsRef.current) {
        if (it.kind === "side_extension") {
          const rad = (it.rotationDeg * Math.PI) / 180;
          const halfSpan =
            (Math.abs(Math.cos(rad)) * it.widthCm + Math.abs(Math.sin(rad)) * it.depthCm) / 2;
          rightEdges.push(it.xCm + halfSpan);
        }
      }
      const maxRight = Math.max(...rightEdges);
      return Math.round(maxRight + widthCm / 2 + 2);
    },
    [],
  );

  const handleAddTable = useCallback(() => {
    const curDesk = deskRef.current;
    const widthCm = 120;
    const depthCm = 60;
    const heightCm = curDesk.heightCm;
    const existingCount = itemsRef.current.filter((it) => it.kind === "side_extension").length;
    let id = `table-${Date.now().toString(36)}`;
    while (itemsRef.current.some((it) => it.id === id)) {
      id = `table-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 4)}`;
    }
    const finishColor =
      curDesk.material === "matte_black"
        ? "#14171c"
        : curDesk.material === "birch"
          ? "#8f7456"
          : "#2b1b12";
    const xCm = findNextTableXCm(widthCm);
    const newTable: DeskItem = {
      id,
      kind: "side_extension",
      label: `Table ${existingCount + 2}`,
      widthCm,
      depthCm,
      heightCm,
      xCm,
      zCm: 0,
      rotationDeg: 0,
      placement: "under_desk",
      extensionStyle: "full_table",
      finishColor,
    };
    setItems((prev) => [...prev, newTable]);
    setSelectedId(id);
    playSnapSound(soundMuted);
    triggerSnapBurst(xCm, 0, heightCm + 4, "#e58f3c");
    triggerActionPopup(`ADDED ${newTable.label.toUpperCase()}`, "#e58f3c");
    toast.success(`Added ${newTable.label} (${widthCm}×${depthCm} cm)`);
  }, [findNextTableXCm, setItems, soundMuted, triggerActionPopup, triggerSnapBurst]);

  const handleAddItem = (kind: DeskItem["kind"]) => {
    const tpl = ITEM_TEMPLATES.find((t) => t.kind === kind);
    if (!tpl) return;
    let id = `item-${kind}-${Date.now().toString(36)}`;
    while (items.some((it) => it.id === id)) {
      id = `item-${kind}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 4)}`;
    }

    // Drop new gear into the largest free spot instead of dead-center on top of
    // existing items (which used to add 3 conflicts per click).
    let xCm =
      kind === "side_extension"
        ? findNextTableXCm(tpl.widthCm)
        : kind === "drawer_unit"
          ? Math.round(desk.widthCm / 2 - tpl.widthCm / 2 - 4)
          : 0;
    let zCm =
      kind === "chair"
        ? Math.round(desk.depthCm / 2 + 44)
        : kind === "desk_shelf"
          ? -Math.round(desk.depthCm / 2 - tpl.depthCm / 2 - 4)
          : 0;
    let rotationDeg: 0 | 90 | 180 | 270 = kind === "chair" ? 180 : 0;

    if (
      (tpl.defaultPlacement === "on_desk" && kind !== "side_extension") ||
      kind === "drawer_unit" ||
      kind === "chair"
    ) {
      const solved = findBestFitSpot(desk, items, {
        kind,
        label: tpl.label,
        widthCm: tpl.widthCm,
        depthCm: tpl.depthCm,
        heightCm: tpl.heightCm,
        placement: tpl.defaultPlacement,
      });
      if (solved.bestSpot) {
        xCm = solved.bestSpot.xCm;
        zCm = solved.bestSpot.zCm;
        rotationDeg = (solved.bestSpot.rotationDeg ?? 0) as 0 | 90 | 180 | 270;
      } else if (solved.validSpotCount === 0) {
        toast(`No free spot on this desk for ${tpl.label} — move it into place`);
      }
    }

    const newItem: DeskItem = {
      id,
      kind: tpl.kind,
      label: tpl.label,
      widthCm: tpl.widthCm,
      depthCm: tpl.depthCm,
      heightCm: tpl.heightCm,
      xCm,
      zCm,
      rotationDeg,
      placement: tpl.defaultPlacement,
      ...getCategoryItemDefaults(kind),
    };
    setItems((prev) => [...prev, newItem]);
    playDropSound(soundMuted, desk.material, newItem.xCm / Math.max(40, desk.widthCm * 0.65), kind);
    setSelectedId(id);
    if (kind === "monitor" || kind === "laptop") {
      const nextItems = [...itemsRef.current, newItem];
      const hasDisplaySource = nextItems.some(
        (it) => it.kind === "pc_case" || it.kind === "laptop" || it.kind === "console",
      );
      const eligible = nextItems.filter(
        (it) =>
          (it.kind === "monitor" && hasDisplaySource) ||
          (it.kind === "laptop" && (it.lidOpen ?? true)),
      );
      const displayCount = eligible.length;
      const spannedCount = eligible.filter((it) => Boolean(it.screenSpan)).length;
      if (displayCount >= 2 && spannedCount >= 2) {
        toast(`Join ${tpl.label} to span? (${spannedCount} → ${spannedCount + 1})`, {
          duration: 6000,
          action: {
            label: "Join",
            onClick: () => {
              setItems((prev) => prev.map((it) => (it.id === id ? { ...it, screenSpan: true } : it)));
              playSnapSound(soundMuted);
              toast.success(`Joined ${tpl.label} to span`);
            },
          },
        });
      } else if (displayCount >= 2 && spannedCount < 2) {
        toast(`${displayCount} displays detected — span one wallpaper across all?`, {
          duration: 6000,
          action: {
            label: `Span All (${displayCount})`,
            onClick: () => handleSpanAllScreens(true),
          },
        });
      } else {
        toast.success(`Added ${tpl.label}`);
      }
    } else {
      toast.success(`Added ${tpl.label}`);
    }
  };

  const handleDeleteSelected = useCallback(() => {
    if (selectedItem) {
      const label = selectedItem.label;
      playDeleteSound(soundMuted, selectedItem.xCm / Math.max(40, desk.widthCm * 0.65));
      setItems((prev) => prev.filter((it) => it.id !== selectedItem.id));
      setSelectedId(null);
      toast(`Removed ${label}`);
      return;
    }
    if (selectedRoomItem) {
      const label = selectedRoomItem.label;
      handleDeleteSelectedRoomItem();
      toast(`Removed ${label}`);
    }
  }, [selectedItem, selectedRoomItem, setItems, handleDeleteSelectedRoomItem, soundMuted, desk.widthCm]);


  const handleDockItemDragStart = useCallback(
    (kind: DeskItemKind, clientX: number, clientY: number) => {
      setDockDrag({ kind, clientX, clientY, overStage: false, deskCm: null });
    },
    [],
  );

  const handleDockItemDragMove = useCallback(
    (kind: DeskItemKind, clientX: number, clientY: number, insideDock: boolean) => {
      const tpl = ITEM_TEMPLATES.find((t) => t.kind === kind);
      const placement = tpl?.defaultPlacement ?? "on_desk";
      const projected = !insideDock
        ? (stageProjectorRef.current?.projectClientToDeskCm(clientX, clientY, placement) ?? null)
        : null;
      setDockDrag({ kind, clientX, clientY, overStage: Boolean(projected), deskCm: projected });
    },
    [],
  );

  const handleDockItemDragEnd = useCallback(
    (kind: DeskItemKind, clientX: number, clientY: number, insideDock: boolean) => {
      setDockDrag(null);
      if (insideDock) return;
      const tpl = ITEM_TEMPLATES.find((t) => t.kind === kind);
      if (!tpl) return;
      const projected = stageProjectorRef.current?.projectClientToDeskCm(
        clientX,
        clientY,
        tpl.defaultPlacement,
      );
      if (!projected) return;
      const cur = itemsRef.current;
      let id = `item-${kind}-${Date.now().toString(36)}`;
      while (cur.some((it) => it.id === id)) {
        id = `item-${kind}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 4)}`;
      }
      const newItem: DeskItem = {
        id,
        kind: tpl.kind,
        label: tpl.label,
        widthCm: tpl.widthCm,
        depthCm: tpl.depthCm,
        heightCm: tpl.heightCm,
        xCm: projected.xCm,
        zCm: projected.zCm,
        rotationDeg: kind === "chair" ? 180 : 0,
        placement: tpl.defaultPlacement,
        ...getCategoryItemDefaults(kind),
      };
      setItems((prev) => [...prev, newItem]);
      setSelectedId(id);
      playSnapSound(soundMuted);
      triggerSnapBurst(
        newItem.xCm,
        newItem.zCm,
        newItem.placement === "under_desk" ? 6 : deskRef.current.heightCm + 4,
        "#5ec79a",
      );
      triggerActionPopup(`PLACED ${tpl.label.toUpperCase()}`, "#5ec79a");
      toast.success(`Placed ${tpl.label}`);
    },
    [setItems, soundMuted, triggerActionPopup, triggerSnapBurst],
  );

  const handleDockItemDragCancel = useCallback(() => {
    setDockDrag(null);
  }, []);

  const dockPreviewGhost = useMemo(() => {
    if (!dockDrag?.overStage || !dockDrag.deskCm) return null;
    const tpl = ITEM_TEMPLATES.find((t) => t.kind === dockDrag.kind);
    if (!tpl) return null;
    const candidate: DeskItem = {
      id: "__dock_preview__",
      kind: tpl.kind,
      label: tpl.label,
      widthCm: tpl.widthCm,
      depthCm: tpl.depthCm,
      heightCm: tpl.heightCm,
      xCm: dockDrag.deskCm.xCm,
      zCm: dockDrag.deskCm.zCm,
      rotationDeg: dockDrag.kind === "chair" ? 180 : 0,
      placement: tpl.defaultPlacement,
      ...getCategoryItemDefaults(dockDrag.kind),
    };
    const report = evaluateDeskFit(desk, [...items, candidate]);
    return {
      item: candidate,
      fits: report.items[candidate.id]?.fits ?? true,
    };
  }, [dockDrag, desk, items]);

  const handleCopyShareLink = async (): Promise<boolean> => {
    try {
      const url = encodeShareLayoutUrl(window.location.origin, desk, items, {
        cameraMode,
        renderStyle,
        mood: roomTheme.mood,
      });
      return await copyTextWithFallback(url);
    } catch {
      return false;
    }
  };

  /** Let React commit snapshotMode and the next WebGL frame land before reading pixels. */
  const waitForCleanFrame = () =>
    new Promise<void>((resolve) => {
      requestAnimationFrame(() =>
        requestAnimationFrame(() => window.setTimeout(resolve, 90)),
      );
    });

  const handleExportPoster = async () => {
    const srcCanvas = canvasElementRef.current;
    if (!srcCanvas) {
      toast("3D canvas not ready yet");
      return;
    }
    setSnapshotMode(true);
    await waitForCleanFrame();
    renderNowRef.current?.();
    try {
    const width = 1920;
    const height = 1080;
    const out = document.createElement("canvas");
    out.width = width;
    out.height = height;
    const ctx = out.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#080b10";
    ctx.fillRect(0, 0, width, height);

    const srcAspect = srcCanvas.width / Math.max(1, srcCanvas.height);
    const dstAspect = width / height;
    let drawW = width;
    let drawH = height;
    let drawX = 0;
    let drawY = 0;
    if (srcAspect > dstAspect) {
      drawH = height;
      drawW = height * srcAspect;
      drawX = (width - drawW) * 0.5;
    } else {
      drawW = width;
      drawH = width / srcAspect;
      drawY = (height - drawH) * 0.5;
    }
    ctx.drawImage(srcCanvas, drawX, drawY, drawW, drawH);

    const barGrad = ctx.createLinearGradient(0, height - 180, 0, height);
    barGrad.addColorStop(0, "rgba(8, 11, 16, 0)");
    barGrad.addColorStop(1, "rgba(8, 11, 16, 0.92)");
    ctx.fillStyle = barGrad;
    ctx.fillRect(0, height - 180, width, 180);

    ctx.fillStyle = "#edf1f5";
    ctx.font = "700 36px Georgia, serif";
    ctx.fillText(APP_WORDMARK, 64, height - 86);

    ctx.fillStyle = "#a6b1bc";
    ctx.font = "500 22px ui-monospace, Menlo, monospace";
    ctx.fillText(
      `${desk.widthCm}×${desk.depthCm} cm · ${items.length} items · ${fitReport.summary}`,
      64,
      height - 46,
    );

    ctx.textAlign = "right";
    ctx.fillStyle = "#e58f3c";
    ctx.font = "600 20px ui-monospace, Menlo, monospace";
    ctx.fillText(
      `${formatRenderStyleLabel(renderStyle).toUpperCase()} · ${ROOM_MOOD_PRESETS[roomTheme.mood].label.toUpperCase()}`,
      width - 64,
      height - 46,
    );

    downloadCanvasPng(out, `${APP_FILE_PREFIX}-${desk.widthCm}x${desk.depthCm}.png`);
    toast.success("Hero poster exported (1920×1080)");
    triggerActionPopup("POSTER SAVED", "#e58f3c");
    } finally {
      setSnapshotMode(false);
    }
  };

  const handleExportPlanSheet = async (orientation: PlanSheetOrientation = "landscape") => {
    const srcCanvas = canvasElementRef.current;
    if (!srcCanvas) {
      toast("3D canvas not ready yet");
      return;
    }
    setSnapshotMode(true);
    await waitForCleanFrame();
    renderNowRef.current?.();
    try {
      const lightingLabel =
        timeOfDay !== null ? formatSunClock(timeOfDay) : ROOM_MOOD_PRESETS[roomTheme.mood].label;
      const shareUrl =
        typeof window !== "undefined"
          ? encodeShareLayoutUrl(window.location.origin, desk, items, {
              cameraMode,
              renderStyle,
              mood: roomTheme.mood,
            })
          : "https://deskspace.embarko.app";
      void import("./core/planSheetExport").then(({ exportPlanSheetPng }) => {
        exportPlanSheetPng({
          srcCanvas,
          desk,
          items,
          fitReport,
          clearanceReport,
          renderStyle,
          lightingLabel,
          unit,
          shareUrl,
          orientation,
        });
      });
      toast.success(
        orientation === "portrait"
          ? "Portrait Plan Sheet exported (1080×1350)"
          : "Full Plan Sheet exported (1920×1080)",
      );
      triggerActionPopup("PLAN SHEET SAVED", "#7dd3fc");
    } finally {
      setSnapshotMode(false);
    }
  };

  const handleApplyTemplate = (tpl: DeskLayoutTemplate) => {
    commitLayout({ ...tpl.desk }, tpl.items.map((it) => ({ ...it })));
    const moodPreset = ROOM_MOOD_PRESETS[tpl.mood];
    setTimeOfDay(null);
    setRoomTheme({
      mood: moodPreset.mood,
      wallColor: moodPreset.wallColor,
      floorColor: moodPreset.floorColor,
      accentColor: moodPreset.accentColor,
    });
    setSelectedId(null);
    setHideItems(false);
    setAssembleRevision((n) => n + 1);
    setSceneMenuOpen(false);
    toast.success(`Loaded "${tpl.name}" (Example layout — editable)`);
    triggerActionPopup(tpl.name.toUpperCase(), "#5ec79a");
  };

  const goToTourStep = (stepIndex: number | null, completed = false) => {
    setTourStep(stepIndex);
    if (stepIndex === null) {
      if (completed) {
        triggerSnapBurst(0, 0, desk.heightCm + 12, "#5ec79a");
        triggerActionPopup("TOUR COMPLETE", "#5ec79a");
        playSnapSound(soundMuted);
        navigator.vibrate?.(12);
        toast.success("Tour complete — your desk is ready!");
      }
      return;
    }
    const step = GUIDED_TOUR_STEPS[stepIndex];
    if (!step) return;
    setCameraMode(step.camera);
    setResetRevision((n) => n + 1);
    setShowDimensions(step.rulers);
    setShowClearances(step.clearances);
    if (step.style) setRenderStyle(step.style);
    if (step.clearances) {
      const target =
        items.find((it) => it.kind === "drawer_unit") ??
        items.find((it) => it.kind === "laptop") ??
        items[0];
      if (target) setSelectedId(target.id);
    } else if (stepIndex === 0) {
      setSelectedId(null);
    }
    setSceneMenuOpen(false);
  };

  const handlePinSlot = (slotId: LayoutSlotId) => {
    setLayoutSlots(saveLayoutSlot(slotId, desk, items));
    setCompareSlotId(slotId);
    toast.success(`Pinned this layout as ${slotId.toUpperCase()} — keep editing to compare`);
  };

  const handleRestoreSlot = (slotId: LayoutSlotId) => {
    const slot = layoutSlots[slotId];
    if (!slot) return;
    commitLayout(slot.desk, slot.items.map((it) => ({ ...it })));
    setSelectedId(null);
    toast.success(`Restored layout ${slotId.toUpperCase()}`);
  };

  const handleClearSlot = (slotId: LayoutSlotId) => {
    setLayoutSlots(clearLayoutSlot(slotId));
    if (compareSlotId === slotId) setCompareSlotId(null);
    toast(`Cleared layout ${slotId.toUpperCase()}`);
  };

  const handleSaveVersion = (label?: string) => {
    const entry = createVersionEntry(desk, items, label);
    setVersionHistory((prev) => {
      const next = [entry, ...prev].slice(0, 15);
      persistVersionHistory(next);
      return next;
    });
    toast.success(`Saved checkpoint "${entry.label}"`);
    triggerActionPopup("CHECKPOINT SAVED", "#e58f3c");
  };

  const handleRestoreVersion = (id: string) => {
    const target = versionHistory.find((v) => v.id === id);
    if (!target) return;
    commitLayout({ ...target.desk }, target.items.map((it) => ({ ...it })));
    setSelectedId(null);
    setAssembleRevision((n) => n + 1);
    toast.success(`Restored "${target.label}"`);
    triggerActionPopup("VERSION RESTORED", "#38bdf8");
  };

  const handleDeleteVersion = (id: string) => {
    setVersionHistory((prev) => {
      const next = prev.filter((v) => v.id !== id);
      persistVersionHistory(next);
      return next;
    });
  };

  const compareSlot = compareSlotId ? layoutSlots[compareSlotId] : undefined;
  const layoutComparison =
    compareSlotId && compareSlot ? compareLayoutToSlot(desk, items, compareSlot) : null;

  const submitFeedback = () => {
    const name = (feedbackName.trim() || "Anonymous").slice(0, 24);
    const message = feedbackMsg.trim().slice(0, 280);
    if (!message) { toast("Write a short review first"); return; }
    const entry: FeedbackItem = { id: crypto.randomUUID(), name, message, at: Date.now() };
    const next = [entry, ...feedbackItems].slice(0, 20);
    setFeedbackItems(next);
    setFeedbackMsg("");
    safeStorageSet("deskspace-feedback-v1", JSON.stringify(next));
    safeStorageSet("deskspace-feedback-name-v1", JSON.stringify({ name, expiresAt: Date.now() + (2 * 24 * 60 * 60 * 1000) }));
    setFeedbackName(name);
    toast("Thanks for the feedback");
  };

  const onDockDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dockDragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: dockOffset.x,
      origY: dockOffset.y,
    };
  };

  const onDockDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dockDragRef.current.active) return;
    const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
    const vh = typeof window !== "undefined" ? window.innerHeight : 800;
    const rawX = dockDragRef.current.origX + (e.clientX - dockDragRef.current.startX);
    const rawY = dockDragRef.current.origY + (e.clientY - dockDragRef.current.startY);
    const maxX = Math.max(120, Math.round(vw * 0.35));
    const minY = -Math.max(180, vh - 160);
    setDockOffset({
      x: Math.max(-maxX, Math.min(maxX, rawX)),
      y: Math.max(minY, Math.min(12, rawY)),
    });
  };

  const onDockDragEnd = () => {
    dockDragRef.current.active = false;
  };

  const dockMoved = Math.abs(dockOffset.x) > 8 || Math.abs(dockOffset.y) > 8;

  const previewGhostProp = useMemo(
    () =>
      dockPreviewGhost ??
      (fitSolverResult
        ? { item: fitSolverResult.previewItem, fits: fitSolverResult.fits }
        : null),
    [dockPreviewGhost, fitSolverResult],
  );
  const handleResetCamera = useCallback(() => {
    setCameraMode("hero");
    setResetRevision((n) => n + 1);
    triggerActionPopup("CAMERA RESET", "#38bdf8");
  }, [triggerActionPopup]);
  const handleCanvasReady = useCallback((el: HTMLCanvasElement) => {
    canvasElementRef.current = el;
    setStageReady((ready) => {
      if (ready) return ready;
      if (stageFadeTimerRef.current !== null) window.clearTimeout(stageFadeTimerRef.current);
      stageFadeTimerRef.current = window.setTimeout(() => setStageReady(true), 180);
      return ready;
    });
  }, []);
  const handleRenderNowReady = useCallback((fn: () => void) => {
    renderNowRef.current = fn;
  }, []);
  const handleProjectionReady = useCallback((handle: StageProjectionHandle) => {
    stageProjectorRef.current = handle;
  }, []);
  const handleSelectItemStage = useCallback(
    (id: string | null) => {
      if (id) {
        const target = itemsRef.current.find((it) => it.id === id);
        const pan = target ? target.xCm / Math.max(40, deskRef.current.widthCm * 0.65) : 0;
        playSelectSound(soundMutedRef.current, target?.kind, pan);
      }
      setSelectedId(id);
      if (id && typeof window !== "undefined" && window.innerWidth < 900) {
        dismissMobileTouchHint();
        setDockOpen(false);
      }
    },
    [dismissMobileTouchHint],
  );
  const handlePerfDegradeStage = useCallback(() => {
    if (!perfDegradeWarnedRef.current) {
      perfDegradeWarnedRef.current = true;
      toast("Switched to Lite mode for smoother FPS");
    }
  }, []);
  const handleAlignSnapStage = useCallback(() => {
    playSnapSound(soundMuted);
    navigator.vibrate?.(10);
  }, [soundMuted]);
  const handleEdgeBumpStage = useCallback(() => {
    playBumpSound(soundMuted);
    navigator.vibrate?.(10);
  }, [soundMuted]);

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#07090d] text-[#edf1f5]" onPointerDown={() => unlockAudioFromGesture()}>
      <div className="relative h-full w-full overflow-hidden">
        <StageErrorBoundary
          onEnableLiteAndRetry={() => setLiteMode(true)}
          onResetLayoutAndReload={() => {
            try {
              localStorage.removeItem(STORAGE_KEY);
            } catch {}
            window.location.reload();
          }}
        >
          <Suspense
            fallback={
              <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-[#06080c]">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-25"
                  style={{
                    backgroundImage:
                      "linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)",
                    backgroundSize: "48px 48px",
                    maskImage: "radial-gradient(circle at 50% 50%, black 22%, transparent 72%)",
                    WebkitMaskImage: "radial-gradient(circle at 50% 50%, black 22%, transparent 72%)",
                  }}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_62%_50%_at_50%_46%,rgba(229,143,60,0.1),transparent_70%)]"
                />
                <div className="relative flex flex-col items-center gap-4">
                  <div className="flex size-11 items-center justify-center rounded-xl border border-white/14 bg-[#0d1017]/90 shadow-[0_16px_40px_-10px_rgba(0,0,0,0.85),0_0_32px_-6px_rgba(229,143,60,0.28)]">
                    <svg viewBox="0 0 64 64" className="size-5.5 text-white" aria-hidden="true" fill="none">
                      <path d="M10.41 10.41H50.41L10.41 50.41Z" fill="#e58f3c" />
                      <path d="M53.59 13.59V53.59H13.59Z" fill="currentColor" />
                    </svg>
                  </div>
                  <div className="flex flex-col items-center gap-2">
                    <div className="h-[2px] w-36 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full w-2/5 rounded-full bg-gradient-to-r from-transparent via-[#e58f3c] to-transparent"
                        style={{ animation: "kerf-scan 1.35s cubic-bezier(0.4,0,0.2,1) infinite" }}
                      />
                    </div>
                    <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-white/55">
                      Calibrating Millimeter Stage
                    </div>
                  </div>
                </div>
              </div>
            }
          >
            <DeskStage3D
              desk={desk}
              items={items}
              fitReport={fitReport}
              clearanceReport={clearanceReport}
              showClearances={showClearances}
              showDimensions={showDimensions}
              showCables={showCables}
              showFitOverlay={showFitOverlay}
              snapshotMode={snapshotMode}
              liteMode={liteMode}
              unit={unit}
              previewGhost={previewGhostProp}
              externalDragActive={Boolean(dockDrag)}
              adjustments={adjustments}
              pulseItemId={pulseItemId}
              focusItemSignal={focusItemSignal}
              selectedId={selectedId}
              selectedRoomItemId={selectedRoomItemId}
              onSelectRoomItem={handleSelectRoomItem}
              onMoveRoomItem={handleMoveRoomItem}
              cameraMode={cameraMode}
              roomTheme={roomTheme}
              timeOfDay={timeOfDay}
              resetRevision={resetRevision}
              renderStyle={renderStyle}
              hideItems={hideItems}
              nudging={nudging}
              eyeHorizonCm={ergoHudOpen ? ergoReport.eyeHeightCm : null}
              eyeHorizonRef={eyeHorizonRef}
              sheetOpenOffset={mobileSheetExpanded || sceneMenuOpen || fitCheckOpen}
              hasSelection={Boolean(selectedId)}
              cameraKeyboardEnabled={!selectedId && !paletteOpen && !fitCheckOpen && !feedbackOpen && !shortcutsOpen && !heroOpen}
              cameraShortcutsEnabled={!paletteOpen && !fitCheckOpen && !feedbackOpen && !shortcutsOpen && !heroOpen}
              touchInteractionMode={touchInteractionMode}
              assembleRevision={assembleRevision}
              reducedMotion={reducedMotion}
              snapBurst={snapBurst}
              onResetCamera={handleResetCamera}
              onRotateSelected={handleRotateSelected}
              onDuplicateSelected={handleDuplicateSelected}
              onFocusSelected={handleFocusSelected}
              onToggleLockSelected={handleToggleLockSelected}
              onDeleteSelected={handleDeleteSelected}
              onCanvasReady={handleCanvasReady}
              onRenderNowReady={handleRenderNowReady}
              onProjectionReady={handleProjectionReady}
              onSelectItem={handleSelectItemStage}
              onMoveItem={handleMoveItem}
              onMoveItems={handleMoveItems}
              onMoveDesk={handleMoveDesk}
              onResizeItem={handleResizeItem}
              onResizeDesk={handleResizeDesk}
              onDragMotion={handleDragMotion}
              onPerfDegrade={handlePerfDegradeStage}
              onAlignSnap={handleAlignSnapStage}
              onEdgeBump={handleEdgeBumpStage}
            />
          </Suspense>
        </StageErrorBoundary>

        <div
          aria-hidden="true"
          className={cx(
            "pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center overflow-hidden bg-[#06080c] transition-opacity duration-300 ease-out",
            stageReady ? "opacity-0" : "opacity-100",
          )}
        >
          <div
            className="absolute inset-0 opacity-25"
            style={{
              backgroundImage:
                "linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)",
              backgroundSize: "48px 48px",
              maskImage: "radial-gradient(circle at 50% 50%, black 22%, transparent 72%)",
              WebkitMaskImage: "radial-gradient(circle at 50% 50%, black 22%, transparent 72%)",
            }}
          />
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_62%_50%_at_50%_46%,rgba(229,143,60,0.1),transparent_70%)]" />
          <div className="relative flex flex-col items-center gap-4">
            <div className="flex size-11 items-center justify-center rounded-xl border border-white/14 bg-[#0d1017]/90 shadow-[0_16px_40px_-10px_rgba(0,0,0,0.85),0_0_32px_-6px_rgba(229,143,60,0.28)]">
              <svg viewBox="0 0 64 64" className="size-5.5 text-white" aria-hidden="true" fill="none">
                <path d="M10.41 10.41H50.41L10.41 50.41Z" fill="#e58f3c" />
                <path d="M53.59 13.59V53.59H13.59Z" fill="currentColor" />
              </svg>
            </div>
            <div className="flex flex-col items-center gap-2">
              <div className="h-[2px] w-36 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full w-2/5 rounded-full bg-gradient-to-r from-transparent via-[#e58f3c] to-transparent"
                  style={{ animation: "kerf-scan 1.35s cubic-bezier(0.4,0,0.2,1) infinite" }}
                />
              </div>
              <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-white/55">
                Calibrating Millimeter Stage
              </div>
            </div>
          </div>
        </div>

        <canvas
          ref={styleRevealCanvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 hidden h-full w-full"
        />

        {compareSlotId && layoutComparison && (
          <div
            role="status"
            className={cx(
              panelSurface,
              "pointer-events-auto absolute left-2.5 top-[calc(max(0.625rem,env(safe-area-inset-top))+3.35rem)] z-30 flex max-w-[calc(100vw-1.25rem)] items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[10px] text-white/85 min-[960px]:top-[calc(max(0.625rem,env(safe-area-inset-top))+8.2rem)]",
            )}
          >
            <span className="font-semibold uppercase">Layout {compareSlotId} pinned</span>
            <span className={layoutComparison.usedDeltaPct > 0 ? "text-[#e58f3c]" : "text-[#5ec79a]"}>
              {layoutComparison.usedDeltaPct > 0
                ? `+${layoutComparison.usedDeltaPct}% used`
                : layoutComparison.usedDeltaPct < 0
                  ? `${layoutComparison.usedDeltaPct}% used`
                  : "same % used"}
            </span>
            <span className="text-white/60">
              {layoutComparison.currentIssues} issue{layoutComparison.currentIssues === 1 ? "" : "s"} now ·{" "}
              {layoutComparison.slotIssues} pinned
            </span>
            <button
              type="button"
              onClick={() => setCompareSlotId(null)}
              aria-label="Stop comparing layouts"
              className="flex min-h-8 min-w-8 items-center justify-center rounded-full hover:bg-white/10"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Subtle CAD Viewport Framing (non-interactive) */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-3 z-10 hidden min-[960px]:block">
          <span className="absolute left-0 top-0 h-3 w-3 border-l border-t border-white/18" />
          <span className="absolute right-0 top-0 h-3 w-3 border-r border-t border-white/18" />
          <span className="absolute bottom-0 left-0 h-3 w-3 border-b border-l border-white/18" />
          <span className="absolute bottom-0 right-0 h-3 w-3 border-b border-r border-white/18" />
        </div>

        {/* Minimal Zen Exit Pill when Zen Mode (H) is active */}
        {zenMode && (
          <div className="pointer-events-none absolute left-5 top-5 z-40">
            <button
              type="button"
              onClick={() => setZenMode(false)}
              className={cx(
                panelSurface,
                "pointer-events-auto inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 font-mono text-[10px] tracking-[0.14em] text-white/85 hover:text-white",
              )}
            >
              <Eye className="size-3.5 text-[#e58f3c]" aria-hidden="true" />
              <span>{APP_WORDMARK} · Exit Zen (H)</span>
            </button>
          </div>
        )}

        {/* Bottom-Left Compact 3-Way Render Style Switcher (Desktop >= 960px) */}
        {!zenMode && !heroOpen && (
          <SlidingSegmentedControl
            ariaLabel="Render mode"
            value={renderStyle}
            onChange={(mode, e) =>
              triggerStyleTransition(mode, { x: e.clientX, y: e.clientY })
            }
            options={[
              { id: "studio", label: "Studio", activeBg: "#ffffff", activeText: "#090b0e" },
              { id: "toon", label: "Toon", activeBg: "#e58f3c", activeText: "#090b0e" },
              { id: "blueprint", label: "CAD", activeBg: "#38bdf8", activeText: "#071c3e" },
            ]}
            className={cx(
              panelSurface,
              "pointer-events-auto absolute bottom-4 left-5 z-20 hidden items-center gap-0.5 rounded-full p-1 min-[960px]:flex",
            )}
            pillClassName="rounded-full"
            buttonClassName="rounded-full px-2.5 py-1 font-mono text-[9.5px] font-medium"
            inactiveClassName="text-white/60 hover:text-white"
          />
        )}

        {/* Top HUD Bar — Clean 3-Zone Studio Rail */}
        {!zenMode && (
        <header
          className={cx(
            "pointer-events-none absolute inset-x-0 top-0 z-30 flex items-start justify-between gap-1.5 p-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] transition-opacity duration-200 sm:gap-3 sm:p-5",
            heroOpen ? "opacity-0" : "opacity-100",
          )}
        >
          <div className="pointer-events-auto relative flex min-w-0 items-center gap-1.5 sm:gap-2">
            <div className={cx(panelSurface, "flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 sm:gap-2 sm:px-3.5 sm:py-1.5")}>
              <svg viewBox="0 0 64 64" className="size-2.5 shrink-0 text-white sm:size-3" aria-hidden="true" fill="none">
                <path d="M10.41 10.41H50.41L10.41 50.41Z" fill="#e58f3c" />
                <path d="M53.59 13.59V53.59H13.59Z" fill="currentColor" />
              </svg>
              <span className="font-mono text-[10px] font-semibold tracking-[0.14em] text-white sm:text-xs sm:tracking-[0.2em]">
                {APP_WORDMARK}
              </span>
            </div>

            {!heroOpen && (
              <h1 className="sr-only">Kerf — 3D Desk Setup &amp; Fit Planner</h1>
            )}

            {/* Interactive Fit Telemetry Pill + Animated Adjustments Dropdown */}
            <div className="relative hidden min-w-0 min-[360px]:block">
              <button
                type="button"
                aria-expanded={adjustmentsOpen}
                aria-label={
                  fitReport.allFit && clearanceReport.conflictCount === 0
                    ? `${items.length} fit · ${100 - fitReport.freeAreaPct}% used — ${fitReport.summary}`
                    : `${adjustments.length + clearanceReport.conflictCount} issue${
                        adjustments.length + clearanceReport.conflictCount === 1 ? "" : "s"
                      } (${adjustments.length + clearanceReport.conflictCount} fix) — ${fitReport.summary}${
                        clearanceReport.conflictCount > 0
                          ? ` · ${clearanceReport.conflictCount} clearance issue${clearanceReport.conflictCount === 1 ? "" : "s"}`
                          : ""
                      }`
                }
                onClick={() => {
                  setAdjustmentsOpen((o) => !o);
                  setSceneMenuOpen(false);
                  setFitCheckOpen(false);
                  setMoreMenuOpen(false);
                  setMobileSheetExpanded(false);
                  setDockOpen(false);
                }}
                className={cx(
                  panelSurface,
                  "spring-pill flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 font-mono text-[10px] transition-colors hover:border-white/30 sm:gap-1.5 sm:px-3 sm:py-1.5 sm:text-[11px]",
                  !fitReport.allFit
                    ? "text-[#eb7366]"
                    : clearanceReport.conflictCount > 0
                      ? "text-[#e0b354]"
                      : "text-[#5ec79a]",
                )}
              >
                {fitReport.allFit && clearanceReport.conflictCount === 0 ? (
                  <Check className="size-3 shrink-0 sm:size-3.5" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="size-3 shrink-0 sm:size-3.5" aria-hidden="true" />
                )}
                <span className="whitespace-nowrap sm:hidden">
                  {fitReport.allFit && clearanceReport.conflictCount === 0
                    ? `${100 - fitReport.freeAreaPct}%`
                    : `${adjustments.length + clearanceReport.conflictCount} fix`}
                </span>
                <span className="hidden whitespace-nowrap sm:inline">
                  {fitReport.allFit && clearanceReport.conflictCount === 0
                    ? `${items.length} fit · ${100 - fitReport.freeAreaPct}%`
                    : `${adjustments.length + clearanceReport.conflictCount} issue${
                        adjustments.length + clearanceReport.conflictCount === 1 ? "" : "s"
                      }`}
                </span>
                <span
                  aria-hidden="true"
                  className="hidden h-1.5 w-10 overflow-hidden rounded-full bg-white/10 min-[1180px]:inline-flex"
                >
                  <span
                    className={cx(
                      "h-full rounded-full transition-[width] duration-300",
                      !fitReport.allFit
                        ? "bg-[#eb7366]"
                        : clearanceReport.conflictCount > 0
                          ? "bg-[#e0b354]"
                          : "bg-[#5ec79a]",
                    )}
                    style={{ width: `${Math.min(100, Math.max(6, 100 - fitReport.freeAreaPct))}%` }}
                  />
                </span>
                <ChevronDown
                  className={cx(
                    "size-3 shrink-0 opacity-75 transition-transform duration-200 sm:size-3.5",
                    adjustmentsOpen ? "rotate-180" : "",
                  )}
                />
              </button>

              <section
                aria-label="Suggested Adjustments"
                aria-hidden={!adjustmentsOpen}
                className={cx(
                  panelSurface,
                  "absolute left-0 top-full z-40 mt-2 w-[min(310px,calc(100vw-1.25rem))] origin-top-left rounded-2xl p-3 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] sm:w-[340px]",
                  adjustmentsOpen
                    ? "pointer-events-auto translate-y-0 scale-100 opacity-100"
                    : "pointer-events-none -translate-y-2 scale-95 opacity-0",
                )}
              >
                <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/60">
                    {adjustments.length > 0
                      ? `${adjustments.length} Adjustment${adjustments.length === 1 ? "" : "s"} Needed`
                      : clearanceReport.conflictCount > 0
                        ? `${clearanceReport.conflictCount} Clearance Issue${
                            clearanceReport.conflictCount === 1 ? "" : "s"
                          }`
                        : "Layout Verified"}
                  </span>
                  {adjustments.some((s) => s.suggestedXCm !== null) && (
                    <button
                      type="button"
                      onClick={handleAutoFixAll}
                      className="inline-flex items-center gap-1 rounded-full bg-[#e58f3c] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#090b0e] transition-opacity hover:opacity-90"
                    >
                      <Sparkles className="size-2.5" />
                      <span>Auto-Fix All</span>
                    </button>
                  )}
                </div>

                {adjustments.length === 0 && clearanceReport.conflictCount === 0 ? (
                  <div className="space-y-1 py-3 text-xs text-[#5ec79a]">
                    <p>
                      Every item fits inside the {desk.widthCm}×{desk.depthCm} cm desk with zero
                      overlaps ({fitReport.freeAreaPct}% free surface).
                    </p>
                    <p className="font-mono text-[10px] text-white/60">
                      Knee bay: {Math.round(clearanceReport.kneeZone.widthCm)}×
                      {Math.round(clearanceReport.kneeZone.depthCm)} cm{" "}
                      {clearanceReport.kneeZone.comfortable ? "clear" : "tight"}.
                    </p>
                  </div>
                ) : (
                  <div className="mt-2 flex max-h-64 flex-col gap-1.5 overflow-y-auto pr-0.5">
                    {adjustments.map((sug) => (
                      <div
                        key={sug.itemId}
                        onClick={() => flyToWarningItem(sug.itemId)}
                        className="group flex cursor-pointer items-start justify-between gap-2 rounded-xl border border-white/10 bg-black/30 p-2.5 transition-colors hover:border-[#eb7366]/60"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-1.5 truncate text-xs font-semibold text-white">
                            <LocateFixed className="size-3 shrink-0 text-[#e58f3c] opacity-80 group-hover:opacity-100" />
                            <span className="truncate">{sug.itemLabel}</span>
                          </p>
                          {sug.reasons.map((r) => (
                            <p key={r} className="mt-0.5 text-[11px] leading-snug text-[#eb7366]">
                              {r}
                            </p>
                          ))}
                          <p className="mt-1 font-mono text-[10px] text-white/65">
                            → {sug.actionLabel}
                          </p>
                        </div>
                        {sug.suggestedXCm !== null && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleApplySuggestion(
                                sug.itemId,
                                sug.suggestedXCm,
                                sug.suggestedZCm,
                              );
                            }}
                            className="spring-pill shrink-0 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 font-mono text-[10px] text-white hover:bg-[#e58f3c] hover:text-[#090b0e]"
                          >
                            Fix
                          </button>
                        )}
                      </div>
                    ))}
                    {Object.values(clearanceReport.items)
                      .filter((c) => c.hasConflict)
                      .map((c) => {
                        const targetItem = items.find((it) => it.id === c.itemId);
                        const blockedZones = c.zones.filter((z) => z.blocked);
                        return (
                          <div
                            key={`clr-${c.itemId}`}
                            onClick={() => flyToWarningItem(c.itemId)}
                            className="group flex cursor-pointer items-start justify-between gap-2 rounded-xl border border-[#e58f3c]/30 bg-black/30 p-2.5 transition-colors hover:border-[#eb7366]"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="flex items-center gap-1.5 truncate text-xs font-semibold text-white">
                                <LocateFixed className="size-3 shrink-0 text-[#eb7366]" />
                                <span className="truncate">
                                  {targetItem?.label ?? c.itemId} · Clearance
                                </span>
                              </p>
                              {blockedZones.map((z: ClearanceZoneResult) => (
                                <p key={z.kind} className="mt-0.5 text-[11px] leading-snug text-[#fbbf77]">
                                  {z.kind.toUpperCase()}: {Math.round(z.availableCm)} / {Math.round(z.requiredCm)} cm clear
                                  {z.blockedByLabel ? ` (${z.blockedByLabel})` : ""}
                                </p>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </section>
            </div>

            <QualityModeToggle
              variant="hud"
              liteMode={liteMode}
              onToggle={handleToggleLiteMode}
              className="hidden md:grid"
            />
          </div>

          {/* Center Floating Camera Pill (Desktop >= 1080px) */}
          <div
            role="toolbar"
            aria-label="Viewport controls"
            className={cx(
              panelSurface,
              "pointer-events-auto hidden items-center gap-1 rounded-full px-1.5 py-1 min-[1080px]:flex",
            )}
          >
            <SlidingSegmentedControl
              ariaLabel="Camera angle"
              value={cameraMode}
              onChange={(cam) => {
                playWooshSound(soundMuted);
                setCameraMode(cam);
                setResetRevision((n) => n + 1);
              }}
              options={[
                { id: "hero", label: "Hero" },
                { id: "top", label: "Top" },
                { id: "seated", label: "Seated" },
                { id: "sweep", label: "Sweep" },
              ]}
              className="flex items-center gap-0.5"
              pillClassName="rounded-full"
              buttonClassName="rounded-full px-2.5 py-1 font-mono text-[10px]"
              defaultActiveBg="#ffffff"
              defaultActiveText="#090b0e"
              inactiveClassName="text-white/65 hover:text-white"
            />

            <span aria-hidden="true" className="mx-0.5 h-3.5 w-px bg-white/15" />

            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open command palette"
              title="Command Palette (⌘K)"
              className="spring-pill inline-flex items-center gap-1 rounded-full px-2 py-1 font-mono text-[10px] text-white/70 transition-colors hover:bg-white/10 hover:text-white"
            >
              <Command className="size-3" aria-hidden="true" />
              <span>K</span>
            </button>
          </div>

          <div className="pointer-events-auto relative flex flex-nowrap items-center gap-1.5 sm:gap-2">
            {(pastRef.current.length > 0 || futureRef.current.length > 0) && (
              <div className={cx(panelSurface, "flex items-center rounded-full p-0.5 min-[900px]:hidden")}>
                <button
                  type="button"
                  disabled={pastRef.current.length === 0}
                  onClick={handleUndo}
                  aria-label="Undo"
                  title="Undo"
                  className="flex min-h-8 min-w-8 items-center justify-center rounded-full text-white/85 hover:bg-white/10 disabled:opacity-35"
                >
                  <Undo2 className="size-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={futureRef.current.length === 0}
                  onClick={handleRedo}
                  aria-label="Redo"
                  title="Redo"
                  className="flex min-h-8 min-w-8 items-center justify-center rounded-full text-white/85 hover:bg-white/10 disabled:opacity-35"
                >
                  <Redo2 className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            {!desktopRailOpen && !fitCheckOpen && (
              <button
                type="button"
                onClick={() => {
                  setRightRailTab("inspector");
                  setDesktopRailOpen(true);
                }}
                title={`Edit desk dimensions (${desk.widthCm}×${desk.depthCm} cm)`}
                className={cx(
                  panelSurface,
                  "spring-pill hidden shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-[10px] text-white/85 transition-colors hover:border-[#e58f3c]/50 hover:text-white min-[900px]:inline-flex",
                )}
              >
                <SlidersHorizontal className="size-3 text-[#e58f3c]" aria-hidden="true" />
                <span className="hidden min-[1280px]:inline">Desk · {desk.widthCm}×{desk.depthCm}</span>
                <span className="min-[1280px]:hidden">Desk</span>
              </button>
            )}

            <button
              type="button"
              aria-expanded={fitCheckOpen}
              onClick={() => {
                setFitCheckOpen((o) => !o);
                setSceneMenuOpen(false);
                setAdjustmentsOpen(false);
                setMoreMenuOpen(false);
                setMobileSheetExpanded(false);
                setDockOpen(false);
              }}
              className={cx(
                renderStyle === "toon" ? panelSurface : "cta-fit-pill",
                "group cta-sheen inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 font-mono text-[10px] font-semibold sm:gap-1.5 sm:px-3.5 sm:py-1.5 sm:text-[11px]",
                fitCheckOpen ? "ring-2 ring-[#5ec79a]/60 text-[#5ec79a]" : "",
              )}
            >
              <Sparkles className="icon-sparkle-hover size-3 text-[#5ec79a] sm:size-3.5" aria-hidden="true" />
              <span className="hidden min-[420px]:inline">Will it fit?</span>
              <span className="min-[420px]:hidden">Fit?</span>
            </button>

            {/* Clean Scene Drawer Pill (Style, Mood, Tone, Camera, Actions, Share) */}
            <div className="relative">
              <button
                type="button"
                aria-expanded={sceneMenuOpen || (desktopRailOpen && rightRailTab === "scene")}
                onClick={() => {
                  setMoreMenuOpen(false);
                  setFitCheckOpen(false);
                  setAdjustmentsOpen(false);
                  setRoomPanelOpen(false);
                  setMobileSheetExpanded(false);
                  setDockOpen(false);
                  if (typeof window !== "undefined" && window.innerWidth >= 900) {
                    if (desktopRailOpen && rightRailTab === "scene") {
                      setDesktopRailOpen(false);
                    } else {
                      setRightRailTab("scene");
                      setDesktopRailOpen(true);
                    }
                  } else {
                    setSceneMenuOpen((o) => !o);
                  }
                }}
                className={cx(
                  panelSurface,
                  "spring-pill inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 font-mono text-[10px] text-white/85 hover:text-white sm:gap-1.5 sm:px-3.5 sm:py-1.5 sm:text-[11px]",
                )}
              >
                <SlidersHorizontal className="size-3 text-[#38bdf8] sm:size-3.5" aria-hidden="true" />
                <span className="whitespace-nowrap">Scene</span>
                <ChevronDown
                  className={cx(
                    "size-3 opacity-75 transition-transform duration-200 sm:size-3.5",
                    sceneMenuOpen || (desktopRailOpen && rightRailTab === "scene") ? "rotate-180" : "",
                  )}
                />
              </button>
            </div>

            {/* Compact ••• Menu (Feedback & Zen View) */}
            <div className="relative">
              <button
                type="button"
                aria-expanded={moreMenuOpen}
                aria-label="More studio tools"
                title="Feedback, Zen Mode & GitHub"
                onClick={() => {
                  setMoreMenuOpen((o) => !o);
                  setSceneMenuOpen(false);
                  setFitCheckOpen(false);
                  setAdjustmentsOpen(false);
                  setMobileSheetExpanded(false);
                  setDockOpen(false);
                }}
                className={cx(
                  panelSurface,
                  "spring-pill inline-flex size-8 shrink-0 items-center justify-center rounded-full text-white/85 transition-colors hover:text-white sm:size-9",
                  moreMenuOpen && "border-[#e58f3c]/60 text-white",
                )}
              >
                <MoreHorizontal className="size-4" aria-hidden="true" />
              </button>

              <div
                aria-hidden={!moreMenuOpen}
                className={cx(
                  panelSurface,
                  "absolute right-0 top-full z-40 mt-2 flex w-48 origin-top-right flex-col gap-1 rounded-2xl p-1.5 shadow-[0_22px_50px_-10px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-md transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
                  moreMenuOpen
                    ? "pointer-events-auto translate-y-0 scale-100 opacity-100"
                    : "pointer-events-none -translate-y-1.5 scale-95 opacity-0",
                )}
              >
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setFeedbackOpen(true);
                  }}
                  className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-left font-mono text-[11px] text-white/85 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <MessageSquare className="size-3.5 text-[#38bdf8]" aria-hidden="true" />
                  <span>Feedback</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setZenMode(true);
                  }}
                  className="hidden items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left font-mono text-[11px] text-white/85 transition-colors hover:bg-white/10 hover:text-white min-[960px]:flex"
                >
                  <span className="flex items-center gap-2">
                    <EyeOff className="size-3.5 text-white/70" aria-hidden="true" />
                    <span>Zen View</span>
                  </span>
                  <kbd className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] text-white/55">H</kbd>
                </button>
                <a
                  href="https://github.com/Deverberate/kerf"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setMoreMenuOpen(false)}
                  className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left font-mono text-[11px] text-white/85 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <span className="flex items-center gap-2">
                    <Github className="size-3.5 text-white/70" aria-hidden="true" />
                    <span>GitHub</span>
                  </span>
                  <ExternalLink className="size-3 text-white/45" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>

          {/* Transient action toast: absolutely placed so it never reflows the header. */}
          {actionPopup && (
            <div
              key={actionPopup.seq}
              className={cx(
                panelSurface,
                "pointer-events-none absolute left-1/2 top-full z-40 mt-1.5 flex -translate-x-1/2 animate-bounce items-center gap-1 rounded-full px-3 py-1 font-mono text-[10px] font-semibold tracking-[0.14em] whitespace-nowrap shadow-xl",
              )}
              style={{ color: actionPopup.color }}
            >
              + {actionPopup.label}
            </div>
          )}
        </header>
        )}

        {/* Mobile/Tablet Upper Control Row (< 1080px): Orbit/Pan/Move + ? Guide on Left, HQ/Lite on Right */}
        {!zenMode && !heroOpen && !dockOpen && !mobileSheetExpanded && !sceneMenuOpen && !fitCheckOpen && !adjustmentsOpen && !moreMenuOpen && (
          <div className="pointer-events-none fixed inset-x-2.5 top-[calc(max(0.625rem,env(safe-area-inset-top))+3.15rem)] z-20 flex items-center justify-between gap-2 md:top-[calc(max(0.625rem,env(safe-area-inset-top))+3.85rem)] min-[1080px]:hidden">
            <div className="pointer-events-auto flex shrink-0 items-center gap-1">
              <div
                role="group"
                aria-label="Touch interaction mode"
                className={cx(
                  panelSurface,
                  "flex shrink-0 items-center rounded-full p-0.5",
                )}
              >
                <button
                  type="button"
                  aria-pressed={touchInteractionMode === "orbit"}
                  onClick={() => {
                    setTouchInteractionMode("orbit");
                    triggerActionPopup("SPLIT · L drag · R rotate", "#38bdf8");
                  }}
                  className={cx(
                    "inline-flex min-h-7 items-center gap-1 rounded-full px-2 py-1 font-mono text-[9.5px] transition-colors sm:min-h-8 sm:px-2.5 sm:text-[10px]",
                    touchInteractionMode === "orbit"
                      ? "bg-white font-semibold text-[#090b0e]"
                      : "text-white/70 hover:text-white",
                  )}
                >
                  <Orbit className="size-2.5 sm:size-3" aria-hidden="true" />
                  <span>Orbit</span>
                </button>
                <button
                  type="button"
                  aria-pressed={touchInteractionMode === "pan"}
                  onClick={() => {
                    setTouchInteractionMode("pan");
                    triggerActionPopup("PAN · 1-finger drag", "#5ec79a");
                  }}
                  className={cx(
                    "inline-flex min-h-7 items-center gap-1 rounded-full px-2 py-1 font-mono text-[9.5px] transition-colors sm:min-h-8 sm:px-2.5 sm:text-[10px]",
                    touchInteractionMode === "pan"
                      ? "bg-[#5ec79a] font-semibold text-[#090b0e]"
                      : "text-white/70 hover:text-white",
                  )}
                >
                  <Hand className="size-2.5 sm:size-3" aria-hidden="true" />
                  <span>Pan</span>
                </button>
                <button
                  type="button"
                  aria-pressed={touchInteractionMode === "move"}
                  onClick={() => {
                    setTouchInteractionMode("move");
                    triggerActionPopup("MOVE · Drag items & desk", "#e58f3c");
                  }}
                  className={cx(
                    "inline-flex min-h-7 items-center gap-1 rounded-full px-2 py-1 font-mono text-[9.5px] transition-colors sm:min-h-8 sm:px-2.5 sm:text-[10px]",
                    touchInteractionMode === "move"
                      ? "bg-[#e58f3c] font-semibold text-[#090b0e]"
                      : "text-white/70 hover:text-white",
                  )}
                >
                  <Move className="size-2.5 sm:size-3" aria-hidden="true" />
                  <span>Move</span>
                </button>
              </div>
              <button
                type="button"
                aria-label="Show touch controls guide"
                title="Touch controls guide"
                onClick={() => setShowMobileTouchHint(true)}
                className={cx(
                  panelSurface,
                  "flex size-7 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-semibold text-white/75 transition-colors hover:text-white sm:size-8",
                )}
              >
                ?
              </button>
            </div>

            <div className="pointer-events-auto md:hidden">
              <QualityModeToggle
                variant="hud"
                liteMode={liteMode}
                onToggle={handleToggleLiteMode}
              />
            </div>
          </div>
        )}

        {/* Mobile/Tablet Touch Controls Guide (Modes + Split-Screen Left/Right) */}
        {showMobileTouchHint && !zenMode && !heroOpen && !dockOpen && !mobileSheetExpanded && !sceneMenuOpen && !fitCheckOpen && !adjustmentsOpen && !moreMenuOpen && (
          <div
            role="dialog"
            aria-label="Touch controls guide"
            onPointerDown={dismissMobileTouchHint}
            className="pointer-events-auto fixed inset-0 z-30 flex flex-col justify-between gap-2.5 bg-black/40 px-3 pb-[calc(max(0.75rem,env(safe-area-inset-bottom))+8rem)] pt-[calc(max(0.75rem,env(safe-area-inset-top))+5.85rem)] min-[1080px]:hidden"
          >
            {/* Dashed center divider splitting Left vs Right touch zones */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-[calc(max(0.75rem,env(safe-area-inset-bottom))+10.25rem)] left-1/2 top-[calc(max(0.75rem,env(safe-area-inset-top))+14.25rem)] -translate-x-1/2 border-l border-dashed border-white/25"
            />

            {/* Top Legend Card: Orbit / Pan / Move Modes */}
            <div className="relative z-10 mx-auto w-full max-w-sm rounded-2xl border border-white/15 bg-[#0a0f18]/92 p-3 shadow-2xl backdrop-blur-md">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.16em] text-white/60">
                  Touch Modes
                </span>
                <span className="font-mono text-[9px] text-white/45">Top-left toggle</span>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex w-16 shrink-0 items-center justify-center gap-1 rounded-full bg-white px-2 py-0.5 font-mono text-[9.5px] font-semibold text-[#090b0e]">
                    <Orbit className="size-2.5" aria-hidden="true" />
                    <span>Orbit</span>
                  </span>
                  <span className="font-mono text-[10px] leading-snug text-white/85">
                    Split-screen camera + drag any gear
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex w-16 shrink-0 items-center justify-center gap-1 rounded-full bg-[#5ec79a] px-2 py-0.5 font-mono text-[9.5px] font-semibold text-[#090b0e]">
                    <Hand className="size-2.5" aria-hidden="true" />
                    <span>Pan</span>
                  </span>
                  <span className="font-mono text-[10px] leading-snug text-white/85">
                    Full-screen camera drag (won&apos;t move gear)
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex w-16 shrink-0 items-center justify-center gap-1 rounded-full bg-[#e58f3c] px-2 py-0.5 font-mono text-[9.5px] font-semibold text-[#090b0e]">
                    <Move className="size-2.5" aria-hidden="true" />
                    <span>Move</span>
                  </span>
                  <span className="font-mono text-[10px] leading-snug text-white/85">
                    Drag gear &amp; the desk freely
                  </span>
                </div>
              </div>
            </div>

            {/* Middle Split-Screen Cards: Left = Drag/Pan, Right = Rotate */}
            <div className="relative z-10 my-auto grid grid-cols-2 items-center gap-3.5">
              <div className="flex flex-col items-center gap-1 rounded-2xl border border-[#5ec79a]/45 bg-[#091410]/90 px-3 py-2.5 text-center shadow-[0_12px_28px_-10px_rgba(94,199,154,0.45)]">
                <span className="flex size-7 items-center justify-center rounded-full bg-[#5ec79a]/20 text-[#5ec79a]">
                  <Hand className="size-3.5" aria-hidden="true" />
                </span>
                <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-[#5ec79a]">
                  Left Side
                </span>
                <span className="text-xs font-semibold text-white">Drag / Pan</span>
                <span className="font-mono text-[9.5px] leading-snug text-white/65">
                  Slide camera view
                </span>
              </div>

              <div className="flex flex-col items-center gap-1 rounded-2xl border border-[#e58f3c]/45 bg-[#120e09]/90 px-3 py-2.5 text-center shadow-[0_12px_28px_-10px_rgba(229,143,60,0.45)]">
                <span className="flex size-7 items-center justify-center rounded-full bg-[#e58f3c]/20 text-[#e58f3c]">
                  <Orbit className="size-3.5" aria-hidden="true" />
                </span>
                <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-[#e58f3c]">
                  Right Side
                </span>
                <span className="text-xs font-semibold text-white">Rotate View</span>
                <span className="font-mono text-[9.5px] leading-snug text-white/65">
                  Spin around desk
                </span>
              </div>
            </div>

            <div className="relative z-10 mx-auto flex flex-col items-center gap-1.5">
              <div className="rounded-full border border-white/15 bg-[#080c13]/92 px-3.5 py-1.5 font-mono text-[10px] text-white/85 shadow-xl">
                Pinch to zoom · Tap ? anytime to reopen
              </div>
              <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-white/65">
                Tap anywhere to start
              </span>
            </div>
          </div>
        )}
        {/* Mobile/Tablet Thumb-Zone Quick-Bar (< 1080px): 1-Tap Viewport Controls */}
        {!zenMode && !heroOpen && !mobileSheetExpanded && !dockOpen && !sceneMenuOpen && !fitCheckOpen && !adjustmentsOpen && !moreMenuOpen && (
        <div
          role="toolbar"
          aria-label="Mobile viewport quick controls"
          className="pointer-events-none absolute inset-x-0 bottom-[calc(max(0.625rem,env(safe-area-inset-bottom))+4.35rem)] z-20 flex justify-center px-2.5 min-[1080px]:hidden"
        >
          <div
            className={cx(
              panelSurface,
              "pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-full px-1.5 py-1 no-scrollbar",
            )}
          >

            <button
              type="button"
              aria-pressed={cameraMode === "top"}
              onClick={() => {
                const next = cameraMode === "top" ? "hero" : "top";
                setCameraMode(next);
                setResetRevision((n) => n + 1);
              }}
              className={cx(
                "inline-flex min-h-8 shrink-0 items-center rounded-full px-2.5 py-1 font-mono text-[10px] transition-colors",
                cameraMode === "top"
                  ? "bg-white font-semibold text-[#090b0e]"
                  : "text-white/75 hover:bg-white/10 hover:text-white",
              )}
            >
              Top
            </button>

            <button
              type="button"
              onClick={() => {
                setCameraMode("hero");
                setResetRevision((n) => n + 1);
                triggerActionPopup("VIEW RESET", "#38bdf8");
              }}
              aria-label="Reset camera view"
              className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full px-2 py-1 font-mono text-[10px] text-white/75 transition-colors hover:bg-white/10 hover:text-white"
            >
              <RotateCcw className="size-3" aria-hidden="true" />
              <span>Reset</span>
            </button>

            <button
              type="button"
              aria-pressed={showDimensions}
              onClick={() => {
                setShowDimensions((v) => {
                  const next = !v;
                  triggerActionPopup(next ? "RULERS ON" : "RULERS OFF", "#e58f3c");
                  return next;
                });
              }}
              aria-label="Toggle desk rulers"
              className={cx(
                "inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full px-2.5 py-1 font-mono text-[10px] transition-colors",
                showDimensions
                  ? "bg-[#e58f3c]/20 text-[#e58f3c]"
                  : "text-white/75 hover:bg-white/10 hover:text-white",
              )}
            >
              <Ruler className="size-3" aria-hidden="true" />
              <span>Rulers</span>
            </button>

            <button
              type="button"
              aria-pressed={showClearances}
              onClick={() => {
                setShowClearances((v) => {
                  const next = !v;
                  triggerActionPopup(next ? "CLEARANCES ON" : "CLEARANCES OFF", "#38bdf8");
                  return next;
                });
              }}
              aria-label="Toggle clearance envelopes"
              className={cx(
                "inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full px-2.5 py-1 font-mono text-[10px] transition-colors",
                showClearances
                  ? "bg-[#38bdf8]/20 text-[#7dd3fc]"
                  : "text-white/75 hover:bg-white/10 hover:text-white",
              )}
            >
              <ShieldAlert className="size-3" aria-hidden="true" />
              <span>Clearance</span>
            </button>

            <button
              type="button"
              aria-pressed={showCables}
              onClick={() => {
                setShowCables((v) => {
                  const next = !v;
                  triggerActionPopup(next ? "WIRES ON" : "WIRES OFF", "#5ec79a");
                  return next;
                });
              }}
              aria-label="Toggle desk wires"
              className={cx(
                "inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full px-2.5 py-1 font-mono text-[10px] transition-colors",
                showCables
                  ? "bg-[#5ec79a]/20 text-[#8be0b8]"
                  : "text-white/75 hover:bg-white/10 hover:text-white",
              )}
            >
              <Cable className="size-3" aria-hidden="true" />
              <span>Wires</span>
            </button>

            <button
              type="button"
              aria-pressed={showFitOverlay}
              onClick={() => {
                playSnapSound(soundMuted);
                setShowFitOverlay((v) => {
                  const next = !v;
                  triggerActionPopup(next ? "FIT ZONES ON" : "FIT ZONES OFF", "#eb7366");
                  return next;
                });
              }}
              aria-label="Toggle fit zones and outlines"
              style={{ "--pulse-color": "rgba(235, 115, 102, 0.55)" } as React.CSSProperties}
              className={cx(
                "group spring-pill inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full px-2.5 py-1 font-mono text-[10px] transition-all duration-200 active:scale-90",
                showFitOverlay
                  ? "toggle-pulse bg-[#eb7366]/20 text-[#f5988e]"
                  : "text-white/75 hover:bg-white/10 hover:text-white",
              )}
            >
              <Radar
                className={cx(
                  "size-3 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-12 group-hover:scale-110",
                  showFitOverlay && "scale-105",
                )}
                aria-hidden="true"
              />
              <span>Zones</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setCameraMode("hero");
                setResetRevision((n) => n + 1);
                triggerActionPopup("CAMERA RESET", "#38bdf8");
              }}
              aria-label="Reset camera view"
              className="group inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full px-2.5 py-1 font-mono text-[10px] text-white/75 transition-colors hover:bg-white/10 hover:text-white active:scale-95"
            >
              <RotateCcw className="icon-reset-hover size-3" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
        </div>
        )}

        {/* Bottom-Right Overlay & History Capsule (Desktop >= 1080px, mirrors Bottom-Left Style Switcher) */}
        {!zenMode && !heroOpen && (
          <div
            role="toolbar"
            aria-label="Overlay and history controls"
            className={cx(
              panelSurface,
              "pointer-events-auto absolute bottom-4 right-5 z-20 hidden items-center gap-0.5 rounded-full p-1 min-[1080px]:flex",
            )}
          >
            <button
              type="button"
              aria-pressed={showDimensions}
              onClick={() => {
                setShowDimensions((v) => {
                  const next = !v;
                  playUiClickSound(soundMuted, next ? "toggle_on" : "toggle_off");
                  triggerActionPopup(next ? "RULERS ON" : "RULERS OFF", "#e58f3c");
                  return next;
                });
              }}
              title="Toggle desk rulers (U)"
              className={cx(
                "spring-pill inline-flex items-center gap-1 rounded-full px-2 py-1 font-mono text-[9.5px] transition-all duration-150 active:scale-95",
                showDimensions
                  ? "bg-white/14 text-[#fbbf77] ring-1 ring-[#e58f3c]/45"
                  : "text-white/55 hover:bg-white/8 hover:text-white",
              )}
            >
              <Ruler className="size-3" aria-hidden="true" />
              <span className="hidden min-[1320px]:inline">Rulers</span>
            </button>

            <button
              type="button"
              aria-pressed={showClearances}
              onClick={() => {
                setShowClearances((v) => {
                  const next = !v;
                  playUiClickSound(soundMuted, next ? "toggle_on" : "toggle_off");
                  triggerActionPopup(next ? "CLEARANCES ON" : "CLEARANCES OFF", "#38bdf8");
                  return next;
                });
              }}
              title="Toggle clearance envelopes (C)"
              className={cx(
                "spring-pill inline-flex items-center gap-1 rounded-full px-2 py-1 font-mono text-[9.5px] transition-all duration-150 active:scale-95",
                showClearances
                  ? "bg-white/14 text-[#7dd3fc] ring-1 ring-[#38bdf8]/45"
                  : "text-white/55 hover:bg-white/8 hover:text-white",
              )}
            >
              <ShieldAlert className="size-3" aria-hidden="true" />
              <span className="hidden min-[1320px]:inline">Clear</span>
            </button>

            <button
              type="button"
              aria-pressed={showCables}
              onClick={() => {
                setShowCables((v) => {
                  const next = !v;
                  playUiClickSound(soundMuted, next ? "toggle_on" : "toggle_off");
                  triggerActionPopup(next ? "WIRES ON" : "WIRES OFF", "#5ec79a");
                  return next;
                });
              }}
              title="Show or hide desk wires (W)"
              className={cx(
                "spring-pill inline-flex items-center gap-1 rounded-full px-2 py-1 font-mono text-[9.5px] transition-all duration-150 active:scale-95",
                showCables
                  ? "bg-white/14 text-[#8be0b8] ring-1 ring-[#5ec79a]/40"
                  : "text-white/55 hover:bg-white/8 hover:text-white",
              )}
            >
              <Cable className="size-3" aria-hidden="true" />
              <span className="hidden min-[1320px]:inline">Wires</span>
            </button>

            <button
              type="button"
              aria-pressed={showFitOverlay}
              onClick={() => {
                playSnapSound(soundMuted);
                setShowFitOverlay((v) => {
                  const next = !v;
                  triggerActionPopup(next ? "FIT ZONES ON" : "FIT ZONES OFF", "#eb7366");
                  return next;
                });
              }}
              title="Show or hide fit zones & outlines (O)"
              className={cx(
                "spring-pill inline-flex items-center gap-1 rounded-full px-2 py-1 font-mono text-[9.5px] transition-all duration-150 active:scale-95",
                showFitOverlay
                  ? "bg-white/14 text-[#f5988e] ring-1 ring-[#eb7366]/40"
                  : "text-white/55 hover:bg-white/8 hover:text-white",
              )}
            >
              <Radar className="size-3" aria-hidden="true" />
              <span className="hidden min-[1320px]:inline">Zones</span>
            </button>

            <span aria-hidden="true" className="mx-0.5 h-3.5 w-px bg-white/15" />

            <button
              type="button"
              disabled={pastRef.current.length === 0}
              onClick={handleUndo}
              aria-label="Undo"
              title="Undo (⌘Z)"
              className="flex size-6 items-center justify-center rounded-full text-white/65 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-30"
            >
              <Undo2 className="size-3" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={futureRef.current.length === 0}
              onClick={handleRedo}
              aria-label="Redo"
              title="Redo (⌘⇧Z)"
              className="flex size-6 items-center justify-center rounded-full text-white/65 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-30"
            >
              <Redo2 className="size-3" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Right Floating Unified Inspect / Modify HUD */}
        <DesktopInspectorPanel
          panelSurface={panelSurface}
          desktopOpen={!zenMode && desktopRailOpen && !fitCheckOpen && rightRailTab === "inspector"}
          inspectOffset={inspectOffset}
          rightRailTab={rightRailTab}
          onSelectRightRailTab={(tab) => {
            playUiClickSound(soundMuted, "tab");
            setRightRailTab(tab);
            setDesktopRailOpen(true);
          }}
            desk={desk}
            items={items}
            selectedItem={selectedItem}
            selectedRoomItem={selectedRoomItem}
            selectedFit={selectedFit}
            selectedAdjustment={adjustments.find((a) => a.itemId === selectedItem?.id)}
            selectedClearance={selectedClearance}
            selectedClearanceSpec={selectedClearanceSpec}
            typedPurpose={typedPurpose}
            isTyping={isTyping}
            soundMuted={soundMuted}
            inspectorTab={inspectorTab}
            clearanceEditorOpen={clearanceEditorOpen}
            unit={unit}
            markable={selectedItem ? MARKABLE_KINDS.has(selectedItem.kind) : false}
            onPanelDragStart={onPanelDragStart("inspect")}
            onPanelDragMove={onPanelDragMove}
            onPanelDragEnd={onPanelDragEnd}
            onResetInspectOffset={() => setInspectOffset({ x: 0, y: 0 })}
            onSetInspectorTab={(tab) => {
              playUiClickSound(soundMuted, "tab");
              setInspectorTab(tab);
            }}
            onToggleClearanceEditor={() => {
              setClearanceEditorOpen((v) => {
                const next = !v;
                playUiClickSound(soundMuted, next ? "toggle_on" : "toggle_off");
                return next;
              });
            }}
            onToggleSoundMuted={() => {
              unlockAudioFromGesture();
              setSoundMuted((m) => {
                const next = !m;
                if (!next) playUiClickSound(false, "confirm");
                return next;
              });
            }}
            onUpdateDesk={(updater) => {
              playUiClickSound(soundMuted, "swatch");
              setDesk(updater);
            }}
            onUpdateSelected={handleUpdateSelected}
            onRotateSelected={handleRotateSelected}
            onPlacePerfectly={handlePlacePerfectly}
            onSetTiltDeg={handleSetTiltDeg}
            onCopySelected={handleCopySelected}
            onDeleteSelected={handleDeleteSelected}
            onLocalMediaSelected={handleLocalMediaSelected}
            onDragMotion={handleDragMotion}
            onTriggerPopup={triggerActionPopup}
          onApplySuggestion={handleApplySuggestion}
          onAddTable={handleAddTable}
          onSpanAllScreens={handleSpanAllScreens}
          onUpdateRoomItem={handleUpdateSelectedRoomItem}
          onDuplicateRoomItem={handleDuplicateSelectedRoomItem}
          onDeleteRoomItem={handleDeleteSelectedRoomItem}
        />

        <SceneMenuDrawer
          panelSurface={panelSurface}
          desktopOpen={!zenMode && desktopRailOpen && !fitCheckOpen && rightRailTab === "scene"}
          mobileOpen={sceneMenuOpen}
          rightRailTab={rightRailTab}
          onSelectRightRailTab={(tab) => {
            setRightRailTab(tab);
            setDesktopRailOpen(true);
          }}
            sceneOffset={inspectOffset}
            renderStyle={renderStyle}
            liteMode={liteMode}
            layoutSlots={layoutSlots}
            compareSlotId={compareSlotId}
            roomPanelOpen={roomPanelOpen}
            roomTheme={roomTheme}
            selectedRoomItemId={selectedRoomItemId}
            onSelectRoomItem={handleSelectRoomItem}
            timeOfDay={timeOfDay}
            cameraMode={cameraMode}
            unit={unit}
            hideItems={hideItems}
            showClearances={showClearances}
            showDimensions={showDimensions}
            showCables={showCables}
            showFitOverlay={showFitOverlay}
            canUndo={pastRef.current.length > 0}
            sceneSectionsOpen={sceneSectionsOpen}
            versionHistory={versionHistory}
            currentDesk={desk}
            currentItems={items}
            onSaveVersion={handleSaveVersion}
            onRestoreVersion={handleRestoreVersion}
            onDeleteVersion={handleDeleteVersion}
            onPanelDragStart={onPanelDragStart("inspect")}
            onPanelDragMove={onPanelDragMove}
            onPanelDragEnd={onPanelDragEnd}
            onResetSceneOffset={() => setInspectOffset({ x: 0, y: 0 })}
            onToggleSceneSection={toggleSceneSection}
            onSelectRenderStyle={(style, origin) => {
              triggerStyleTransition(style, origin);
              triggerActionPopup(
                style === "toon"
                  ? "TOON DIORAMA"
                  : style === "blueprint"
                    ? "BLUEPRINT CAD"
                    : "STUDIO PBR",
                style === "toon"
                  ? "#ff85b3"
                  : style === "blueprint"
                    ? "#7dd3fc"
                    : "#38bdf8",
              );
            }}
            onToggleLiteMode={() => {
              setLiteMode((v) => !v);
            }}
            onPinSlot={handlePinSlot}
            onSelectCompareSlot={setCompareSlotId}
            onRestoreSlot={handleRestoreSlot}
            onClearSlot={handleClearSlot}
            onToggleRoomPanel={() => {
              setRoomPanelOpen((o) => {
                const next = !o;
                playUiClickSound(soundMuted, next ? "toggle_on" : "toggle_off");
                return next;
              });
            }}
            onSelectMood={(mood, origin) => {
              const preset = ROOM_MOOD_PRESETS[mood];
              playModeSwitchSound(soundMuted, "room");
              runViewTransitionFromOrigin(
                origin,
                () => {
                  setTimeOfDay(null);
                  setRoomTheme({
                    mood: preset.mood,
                    wallColor: preset.wallColor,
                    floorColor: preset.floorColor,
                    accentColor: preset.accentColor,
                  });
                },
                mood === "golden_hour" ? "#fbbf77" : mood === "studio_overcast" ? "#93c5fd" : "#6366f1",
              );
            }}
            onChangeTimeOfDay={setTimeOfDay}
            onChangeRoomTheme={(updater) => {
              setRoomTheme((prev) => {
                const next = typeof updater === "function" ? updater(prev) : updater;
                const prevItems = prev.items ?? [];
                const nextItems = next.items ?? [];
                if (next.sceneMode !== prev.sceneMode) {
                  playModeSwitchSound(soundMutedRef.current, "room");
                } else if (nextItems.length > prevItems.length) {
                  const added = nextItems[nextItems.length - 1];
                  playDropSound(soundMutedRef.current, "floor", (added?.xCm ?? 0) / 220, added?.kind);
                } else if (nextItems.length < prevItems.length) {
                  playDeleteSound(soundMutedRef.current, 0);
                } else {
                  playUiClickSound(soundMutedRef.current, "swatch");
                }
                return next;
              });
            }}
            onSelectCameraMode={(mode) => {
              playWooshSound(soundMuted);
              setCameraMode(mode);
              setResetRevision((n) => n + 1);
            }}
            onChangeUnit={setUnit}
            onAssemble={() => {
              setAssembleRevision((n) => n + 1);
              triggerActionPopup("ASSEMBLED", "#38bdf8");
            }}
            onToggleHideItems={() => {
              setHideItems((v) => {
                const next = !v;
                triggerActionPopup(next ? "EMPTY DESK" : "YOUR SETUP", "#5ec79a");
                return next;
              });
            }}
            onExportPoster={handleExportPoster}
            onExportPlanSheet={handleExportPlanSheet}
            onToggleClearances={() => {
              setShowClearances((v) => {
                const next = !v;
                triggerActionPopup(next ? "CLEARANCES ON" : "CLEARANCES OFF", "#38bdf8");
                return next;
              });
            }}
            onToggleDimensions={() => {
              setShowDimensions((v) => {
                const next = !v;
                triggerActionPopup(next ? "RULERS ON" : "RULERS OFF", "#e58f3c");
                return next;
              });
            }}
            onToggleCables={() => {
              setShowCables((v) => {
                const next = !v;
                triggerActionPopup(next ? "CABLES ON" : "CABLES OFF", "#5ec79a");
                return next;
              });
            }}
            onToggleFitOverlay={() => {
              playSnapSound(soundMuted);
              setShowFitOverlay((v) => {
                const next = !v;
                triggerActionPopup(next ? "FIT ZONES ON" : "FIT ZONES OFF", "#eb7366");
                return next;
              });
            }}
            onApplyTemplate={handleApplyTemplate}
            onStartTour={() => goToTourStep(0)}
            onUndo={handleUndo}
            onResetCamera={() => {
              setCameraMode("hero");
              setResetRevision((n) => n + 1);
            }}
            onCopyShareLink={handleCopyShareLink}
            onOpenFeedback={() => {
              setSceneMenuOpen(false);
              setFeedbackOpen(true);
            }}
            onOpenPalette={() => {
              setPaletteOpen(true);
              setSceneMenuOpen(false);
            }}
            onOpenShortcuts={() => {
              setShortcutsOpen(true);
              setSceneMenuOpen(false);
            }}
            onClose={() => setSceneMenuOpen(false)}
          />

        {/* Mobile Collapsible Bottom-Sheet Inspector (supports both Desk & Item editing below 900px) */}
        {!fitCheckOpen && !sceneMenuOpen && (selectedItem || selectedRoomItem || !dockOpen) && (
          <MobileInspectorSheet
            panelSurface={panelSurface}
            desk={desk}
            items={items}
            selectedItem={selectedItem}
            selectedRoomItem={selectedRoomItem}
            selectedFit={selectedFit}
            selectedAdjustment={adjustments.find((a) => a.itemId === selectedItem?.id)}
            selectedClearance={selectedClearance}
            selectedClearanceSpec={selectedClearanceSpec}
            typedPurpose={typedPurpose}
            unit={unit}
            markable={selectedItem ? MARKABLE_KINDS.has(selectedItem.kind) : false}
            expanded={mobileSheetExpanded}
            dockOpen={dockOpen}
            onOpenDock={() => {
              setSelectedId(null);
              setMobileSheetExpanded(false);
              setSceneMenuOpen(false);
              setFitCheckOpen(false);
              setAdjustmentsOpen(false);
              setMoreMenuOpen(false);
              setDockOpen(true);
            }}
            onToggleExpanded={() => {
              setSceneMenuOpen(false);
              setFitCheckOpen(false);
              setAdjustmentsOpen(false);
              setMoreMenuOpen(false);
              setMobileSheetExpanded((v) => !v);
            }}
            onSetExpanded={(next) => {
              if (next) {
                setSceneMenuOpen(false);
                setFitCheckOpen(false);
                setAdjustmentsOpen(false);
                setMoreMenuOpen(false);
              }
              setMobileSheetExpanded(next);
            }}
            onUpdateDesk={(updater) => setDesk(updater)}
            onUpdateSelected={handleUpdateSelected}
            onRotateSelected={handleRotateSelected}
            onPlacePerfectly={handlePlacePerfectly}
            onSetTiltDeg={handleSetTiltDeg}
            onDeleteSelected={handleDeleteSelected}
            onClearSelection={() => {
              setSelectedId(null);
              setSelectedRoomItemId(null);
            }}
          onSpanAllScreens={handleSpanAllScreens}
            onLocalMediaSelected={handleLocalMediaSelected}
            onApplySuggestion={handleApplySuggestion}
            onAddTable={handleAddTable}
            onUpdateRoomItem={handleUpdateSelectedRoomItem}
            onDuplicateRoomItem={handleDuplicateSelectedRoomItem}
            onDeleteRoomItem={handleDeleteSelectedRoomItem}
          />
        )}

        {/* ⌘K Command Palette */}
        {paletteOpen && (
          <Suspense fallback={null}>
            <CommandPaletteModal
            panelSurface={panelSurface}
            query={paletteQuery}
            templates={LAYOUT_TEMPLATES}
            onQueryChange={setPaletteQuery}
            onAddItem={(kind) => {
              handleAddItem(kind);
              setPaletteOpen(false);
              setPaletteQuery("");
            }}
            onSelectDeskPreset={(preset) => {
              setDesk((d) => ({
                ...preset,
                xCm: d.xCm,
                zCm: d.zCm,
                rotationDeg: d.rotationDeg,
              }));
              setPaletteOpen(false);
              setPaletteQuery("");
            }}
            onSetDeskSize={(w, d) => {
              setDesk((prev) => ({
                ...prev,
                id: "custom",
                label: `Custom · ${w}×${d}`,
                widthCm: w,
                depthCm: d,
              }));
              toast.success(`Desk resized to ${w}×${d} cm`);
            }}
            onApplyTemplate={(tpl) => {
              handleApplyTemplate(tpl);
              setPaletteOpen(false);
              setPaletteQuery("");
            }}
            onSelectCameraMode={(mode) => {
              setCameraMode(mode);
              setResetRevision((n) => n + 1);
            }}
            onSelectRenderStyle={(style) => {
              triggerStyleTransition(style);
              triggerActionPopup(
                style === "toon"
                  ? "TOON DIORAMA"
                  : style === "blueprint"
                    ? "BLUEPRINT CAD"
                    : "STUDIO PBR",
                style === "toon" ? "#ff85b3" : style === "blueprint" ? "#7dd3fc" : "#38bdf8",
              );
            }}
            onSelectMood={(mood) => {
              const preset = ROOM_MOOD_PRESETS[mood];
              setTimeOfDay(null);
              setRoomTheme({
                mood: preset.mood,
                wallColor: preset.wallColor,
                floorColor: preset.floorColor,
                accentColor: preset.accentColor,
              });
            }}
            onAutoFixAll={handleAutoFixAll}
            onToggleClearances={() => setShowClearances((v) => !v)}
            onToggleDimensions={() => setShowDimensions((v) => !v)}
            onExportPlanSheet={() => void handleExportPlanSheet("landscape")}
            onExportPoster={() => void handleExportPoster()}
            onCopyShareLink={() => {
              void handleCopyShareLink().then((ok) => {
                if (ok) toast.success("Share link copied");
              });
            }}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onClose={() => setPaletteOpen(false)}
            />
          </Suspense>
        )}

        <HeroLandingOverlay
          open={heroOpen}
          activeTemplateId={heroTemplateId}
          renderStyle={renderStyle}
          liteMode={liteMode}
          templates={LAYOUT_TEMPLATES}
          deskWidthCm={desk.widthCm}
          deskDepthCm={desk.depthCm}
          freeAreaPct={fitReport.freeAreaPct}
          allFit={fitReport.allFit}
          onSelectTemplate={(tpl) => {
            playUiClickSound(soundMuted, "template");
            setHeroTemplateId(tpl.id);
            handleApplyTemplate(tpl);
          }}
          onSelectRenderStyle={(style, origin) => triggerStyleTransition(style, origin)}
          onToggleLiteMode={handleToggleLiteMode}
          onEnterStudio={dismissHero}
          onOpenFitCheck={() => {
            dismissHero();
            setFitCheckOpen(true);
          }}
        />

        {/* Interactive 5-Step Guided Tour Floating Bar */}
        {tourStep !== null && GUIDED_TOUR_STEPS[tourStep] && (
          <GuidedTourBar
            panelSurface={panelSurface}
            tourStep={tourStep}
            typedTourBody={typedTourBody}
            onGoToStep={goToTourStep}
          />
        )}

        {/* "Will It Fit?" 1 cm Grid Solver Modal */}
        {fitCheckOpen && (
          <Suspense fallback={null}>
            <FitCheckModal
            panelSurface={panelSurface}
            unit={unit}
            fitQueryLabel={fitQueryLabel}
            fitQueryW={fitQueryW}
            fitQueryD={fitQueryD}
            fitQueryH={fitQueryH}
            fitSolverResult={fitSolverResult}
            setupHealthPct={Math.max(
              15,
              Math.round(
                100 -
                  fitReport.issueCount * 20 -
                  (clearanceReport?.conflictCount ?? 0) * 15,
              ),
            )}
            setupHealthLabel={
              fitReport.issueCount + (clearanceReport?.conflictCount ?? 0) === 0
                ? "All checks passing"
                : `${fitReport.issueCount + (clearanceReport?.conflictCount ?? 0)} issue(s) to resolve`
            }
            onSelectPreset={(preset) => {
              setFitQueryLabel(preset.label);
              setFitQueryKind(preset.kind);
              setFitQueryW(preset.w);
              setFitQueryD(preset.d);
              setFitQueryH(preset.h);
            }}
            onChangeW={setFitQueryW}
            onChangeD={setFitQueryD}
            onChangeH={setFitQueryH}
            onPlaceBestFit={handlePlaceBestFit}
            onClose={() => setFitCheckOpen(false)}
            />
          </Suspense>
        )}

        {/* Local Feedback Modal (no login, anonymous/custom name, 2-day name expiry) */}
        {feedbackOpen && (
          <Suspense fallback={null}>
            <FeedbackModal
              panelSurface={panelSurface}
              feedbackName={feedbackName}
              feedbackMsg={feedbackMsg}
              feedbackItems={feedbackItems}
              desk={desk}
              itemCount={items.length}
              fitSummary={fitReport.summary}
              renderStyle={renderStyle}
              onNameChange={setFeedbackName}
              onMsgChange={setFeedbackMsg}
              onSubmit={submitFeedback}
              onClose={() => setFeedbackOpen(false)}
            />
          </Suspense>
        )}

        {themeReveal && (
          <div
            key={themeReveal.seq}
            aria-hidden="true"
            className="deskspace-theme-wave pointer-events-none fixed inset-0 z-50"
            style={{
              "--vt-x": `${themeReveal.x}px`,
              "--vt-y": `${themeReveal.y}px`,
              background: `radial-gradient(circle at ${themeReveal.x}px ${themeReveal.y}px, ${themeReveal.color}38 0%, ${themeReveal.color}18 45%, transparent 75%)`,
            } as React.CSSProperties}
          />
        )}

        {shortcutsOpen && (
          <div
            role="dialog"
            aria-label="Keyboard shortcuts"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
            onClick={() => setShortcutsOpen(false)}
          >
            <div
              className={cx(panelSurface, "w-full max-w-sm rounded-2xl p-5")}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold tracking-wide">Keyboard Shortcuts</h2>
                <button
                  type="button"
                  onClick={() => setShortcutsOpen(false)}
                  className="rounded-lg px-2 py-0.5 text-xs text-white/60 hover:bg-white/10 hover:text-white"
                >
                  Esc
                </button>
              </div>
              <div className="max-h-[70dvh] space-y-2 overflow-y-auto pr-1 text-xs">
                {[
                  ["⌘K / Ctrl+K", "Open Command Palette"],
                  ["1 / 2 / 3 / 4", "Camera: Hero / Top / Seated / Sweep"],
                  ["C / W / U / O", "Toggle Clearance / Wires / Rulers / Zones"],
                  ["E", "Toggle Seated Ergonomics HUD"],
                  ["F", "Open Will it fit? solver"],
                  ["H", "Toggle Zen Mode (hide HUD)"],
                  ["T", "Cycle render style (Toon / Studio / Blueprint)"],
                  ["L", "Toggle Lite mode (performance)"],
                  ["M", "Mute / unmute sound"],
                  ["V", "Focus / frame selected item (or desk)"],
                  ["[ / ]", "Move camera down / up"],
                  ["- / =", "Zoom camera out / in"],
                  ["Right-Drag / Alt+Drag / Shift+Scroll", "Pan camera across room"],
                  ["Space", "Open / close selected laptop lid"],
                  ["R", "Rotate selected item 90°"],
                  ["Arrows", "Nudge item 1 cm / Move camera (none selected)"],
                  ["Shift + Arrows", "Nudge 10 cm / Orbit camera (none selected)"],
                  ["⌘C / ⌘V", "Copy / paste selected item"],
                  ["⌘D", "Duplicate selected item"],
                  ["⌘Z / ⌘⇧Z", "Undo / Redo"],
                  ["Del / Backspace", "Remove selected item"],
                  ["?", "Toggle this cheat-sheet"],
                ].map(([keys, desc]) => (
                  <div key={keys} className="flex items-center justify-between gap-3 border-b border-white/10 pb-1.5 last:border-none last:pb-0">
                    <span className="text-white/75">{desc}</span>
                    <kbd className="rounded-md border border-white/15 bg-white/10 px-2 py-0.5 font-mono text-[11px] text-sky-200">
                      {keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Seated Ergonomics & Sightline HUD */}
        <ErgoSightlineHud
          open={!zenMode && !heroOpen && ergoHudOpen}
          report={ergoReport}
          unit={unit}
          panelSurface={panelSurface}
          eyeHorizonRef={eyeHorizonRef}
          onClose={() => {
            if (cameraMode === "seated") setErgoHudDismissed(true);
            else setErgoHudManual(false);
          }}
        />

        {/* Draggable + Retractable Categorized Component Dock */}
        {!zenMode && !heroOpen && (
          <BottomItemDock
            panelSurface={panelSurface}
            renderStyle={renderStyle}
            dockOpen={dockOpen}
            dockOffset={dockOffset}
            dockMoved={dockMoved}
            hiddenOnMobile={Boolean(selectedItem) || !dockOpen}
            onSetDockOpen={setDockOpen}
            onResetDockOffset={() => setDockOffset({ x: 0, y: 0 })}
            onDockDragStart={onDockDragStart}
            onDockDragMove={onDockDragMove}
            onDockDragEnd={onDockDragEnd}
            onAddItem={(kind) => {
              handleAddItem(kind);
              handleDragMotion();
            }}
            onDockItemDragStart={handleDockItemDragStart}
            onDockItemDragMove={handleDockItemDragMove}
            onDockItemDragEnd={handleDockItemDragEnd}
            onDockItemDragCancel={handleDockItemDragCancel}
          />
        )}

        {dockDrag && !dockDrag.overStage && (() => {
          const tpl = ITEM_TEMPLATES.find((t) => t.kind === dockDrag.kind);
          const Icon = DOCK_KIND_ICONS[dockDrag.kind] ?? Box;
          return (
            <div
              aria-hidden="true"
              style={{
                transform: `translate3d(${dockDrag.clientX}px, ${dockDrag.clientY}px, 0) translate(-50%, -50%) scale(1.04)`,
              }}
              className={cx(
                panelSurface,
                "pointer-events-none fixed left-0 top-0 z-50 flex items-center gap-2 rounded-xl px-2.5 py-1.5 shadow-2xl ring-1 ring-[#e58f3c]/60",
              )}
            >
              <span className="flex size-6 items-center justify-center rounded-lg bg-[#e58f3c]/20 text-[#e58f3c]">
                <Icon className="size-3.5" />
              </span>
              <span className="flex flex-col leading-tight">
                <span className="whitespace-nowrap text-[11px] font-semibold text-white">
                  {tpl?.label ?? dockDrag.kind}
                </span>
                {tpl && (
                  <span className="font-mono text-[9px] text-white/55">
                    {tpl.widthCm}×{tpl.depthCm} cm
                  </span>
                )}
              </span>
            </div>
          );
        })()}
      </div>
    </div>
  );
}


