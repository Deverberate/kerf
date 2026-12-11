import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  Archive,
  Armchair,
  BookOpen,
  Box,
  Check,
  ChevronDown,
  ChevronUp,
  Coffee,
  Cpu,
  Download,
  Eye,
  EyeOff,
  Gamepad2,
  GripVertical,
  Headphones,
  Keyboard,
  Laptop,
  Layers,
  Lightbulb,
  LocateFixed,
  Lock,
  Mic,
  Monitor,
  Mouse,
  Palette,
  PanelLeft,
  PenTool,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Speaker,
  Square,
  Trash2,
  Undo2,
  Unlock,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";

import { CopyActionButton } from "@/components/ui/TactileControls";
import { cx } from "@/lib/cx";
import { useReducedMotion } from "@/lib/useReducedMotion";

import { evaluateClearances, type ClearanceZoneResult } from "./core/clearanceMath";
import { evaluateDeskFit, getAdjustmentSuggestions } from "./core/fitMath";
import { findBestFitSpot } from "./core/fitSolver";
import { LAYOUT_TEMPLATES, type DeskLayoutTemplate } from "./core/layoutTemplates";
import { exportPlanSheetPng } from "./core/planSheetExport";
import {
  ACCENT_GLOW_OPTIONS,
  ANIMATED_WALLPAPERS,
  CATEGORY_SIZE_PRESETS,
  DEFAULT_DEMO_DESK,
  DEFAULT_DEMO_ITEMS,
  DESK_PRESETS,
  getItemClearance,
  HARDWARE_FINISHES,
  ITEM_PURPOSE,
  ITEM_TEMPLATES,
  LID_MARK_OPTIONS,
  MARK_COLOR_OPTIONS,
  ROOM_MOOD_PRESETS,
  SCREEN_PATTERNS,
} from "./core/presets";
import type {
  AnimatedWallpaperKind,
  CameraMode,
  DeskItem,
  DeskItemKind,
  DeskSpec,
  LidMarkKind,
  LightingMood,
  RenderStyle,
  RoomThemeSpec,
  RotationDeg,
  ScreenModeKind,
  ScreenPatternKind,
  SurfaceFinishStyle,
} from "./core/types";
import { playWooshSound, unlockAudioFromGesture, useTypewriterText } from "./core/typewriterAudio";
import { cmToDisplay, displayToCm, formatDims, formatLen, type LengthUnit } from "./core/units";
import { DeskStage3D, type SnapBurstSpec } from "./scene/DeskStage3D";

const STORAGE_KEY = "deskspace.layout.v7";
const GLASS_STUDIO =
  "bg-[#0b0e14]/48 backdrop-blur-xl border border-white/14 ring-1 ring-inset ring-white/10 shadow-[0_18px_52px_rgba(0,0,0,0.42)] text-[#edf1f5]";
const TOON_SURFACE =
  "bg-[#172030]/88 backdrop-blur-md border-2 border-[#080a0f] shadow-[4px_4px_0_rgba(8,10,15,0.92)] text-[#edf1f5]";
const BLUEPRINT_SURFACE =
  "bg-[#071c3e]/88 backdrop-blur-md border border-[#38bdf8]/45 ring-1 ring-inset ring-[#7dd3fc]/15 shadow-[0_16px_42px_rgba(3,12,30,0.62)] text-[#e0f2fe]";

function formatSunClock(val: number): string {
  const totalMins = Math.round(6 * 60 + (val / 100) * (17.5 * 60));
  const hh = Math.floor(totalMins / 60) % 24;
  const mm = Math.floor((totalMins % 60) / 15) * 15;
  const phase = val < 22 ? "Dawn" : val < 58 ? "Daylight" : val < 82 ? "Golden Hour" : "Night";
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")} · ${phase}`;
}

function formatRenderStyleLabel(style: RenderStyle): string {
  if (style === "toon") return "Toon";
  if (style === "blueprint") return "Blueprint";
  return "Studio";
}

const GUIDED_TOUR_STEPS: readonly {
  title: string;
  body: string;
  camera: CameraMode;
  rulers: boolean;
  clearances: boolean;
  style?: RenderStyle;
}[] = [
  {
    title: "1 / 5 · Size Your Desk",
    body: "Drag green handles directly on the desk edges or pick cm / inch presets in the Inspector.",
    camera: "hero",
    rulers: false,
    clearances: false,
  },
  {
    title: "2 / 5 · Plan View & Rulers",
    body: "Switch to Plan view for 10 cm / 50 cm perimeter ticks and live margin badges to neighbors.",
    camera: "top",
    rulers: true,
    clearances: false,
  },
  {
    title: "3 / 5 · Live Clearances",
    body: "Clearances animate drawer pull-outs, laptop lids, and chair pull-back — clamping at obstructions.",
    camera: "hero",
    rulers: false,
    clearances: true,
  },
  {
    title: "4 / 5 · Sun Arc & Blueprint CAD",
    body: "Sweep the Sun / Time slider from Dawn to Late Night, or toggle Toon, Studio, and Blueprint styles.",
    camera: "sweep",
    rulers: true,
    clearances: false,
    style: "blueprint",
  },
  {
    title: "5 / 5 · Export Spec Sheet",
    body: "Download a 1920×1080 Plan Sheet with Hero 3D, scaled 2D plan, inventory, and scannable QR link.",
    camera: "hero",
    rulers: false,
    clearances: false,
    style: "studio",
  },
];

const KIND_ICONS: Record<DeskItemKind, typeof Monitor> = {
  monitor: Monitor,
  laptop: Laptop,
  laptop_stand: Layers,
  keyboard: Keyboard,
  mouse: Mouse,
  mousepad: Square,
  lamp: Lightbulb,
  speaker: Speaker,
  console: Gamepad2,
  microphone: Mic,
  mic_arm: Mic,
  audio_interface: SlidersHorizontal,
  headphone_stand: Headphones,
  notebook: BookOpen,
  phone: Smartphone,
  mug: Coffee,
  pen: PenTool,
  pc_case: Cpu,
  desk_shelf: Layers,
  drawer_unit: Archive,
  side_extension: PanelLeft,
  chair: Armchair,
};

const MARKABLE_KINDS = new Set<DeskItem["kind"]>([
  "laptop",
  "monitor",
  "pc_case",
  "speaker",
  "console",
  "phone",
  "mug",
]);

function migrateDemoItems(items: DeskItem[]): DeskItem[] {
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

  // Backfill interactive phone/mug/pen for older cached layouts once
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
  return next;
}

// Saved layouts may predate a preset (e.g. a 235 cm desk stored as "deep-180").
// Re-attach the matching preset so the header and the highlighted chip agree.
function normalizeDeskIdentity(desk: DeskSpec): DeskSpec {
  if (desk.id === "custom") return desk;
  const match = DESK_PRESETS.find(
    (preset) => preset.widthCm === desk.widthCm && preset.depthCm === desk.depthCm,
  );
  if (!match || (match.id === desk.id && match.label === desk.label)) return desk;
  return { ...desk, id: match.id, label: match.label };
}

function loadInitialState(): { desk: DeskSpec; items: DeskItem[] } {
  if (typeof window !== "undefined") {
    try {
      const hash = window.location.hash;
      if (hash.startsWith("#layout=")) {
        const parsed = JSON.parse(decodeURIComponent(hash.slice(8))) as {
          desk?: DeskSpec;
          items?: DeskItem[];
        };
        if (parsed.desk && Array.isArray(parsed.items)) {
          return {
            desk: normalizeDeskIdentity({
              ...parsed.desk,
              xCm: parsed.desk.xCm ?? 0,
              zCm: parsed.desk.zCm ?? 0,
              rotationDeg: parsed.desk.rotationDeg ?? 0,
            }),
            items: migrateDemoItems(parsed.items),
          };
        }
      }
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as { desk?: DeskSpec; items?: DeskItem[] };
        if (parsed.desk && Array.isArray(parsed.items)) {
          return {
            desk: normalizeDeskIdentity({
              ...parsed.desk,
              xCm: parsed.desk.xCm ?? 0,
              zCm: parsed.desk.zCm ?? 0,
              rotationDeg: parsed.desk.rotationDeg ?? 0,
            }),
            items: migrateDemoItems(parsed.items),
          };
        }
      }
    } catch {
      // Ignore malformed state
    }
  }
  return {
    desk: DEFAULT_DEMO_DESK,
    items: [...DEFAULT_DEMO_ITEMS],
  };
}

export function DeskSpaceApp() {
  const initial = useMemo(loadInitialState, []);
  const [desk, setDeskState] = useState<DeskSpec>(initial.desk);
  const [items, setItemsState] = useState<DeskItem[]>(initial.items);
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
  const [inspectorTab, setInspectorTab] = useState<"size" | "mods" | "mark">("size");

  useEffect(() => {
    setMobileSheetExpanded(false);
  }, [selectedId]);
  const [cameraMode, setCameraMode] = useState<CameraMode>("hero");
  const [roomTheme, setRoomTheme] = useState<RoomThemeSpec>(() => ({
    mood: ROOM_MOOD_PRESETS.late_night.mood,
    wallColor: ROOM_MOOD_PRESETS.late_night.wallColor,
    floorColor: ROOM_MOOD_PRESETS.late_night.floorColor,
    accentColor: ROOM_MOOD_PRESETS.late_night.accentColor,
  }));
  const [roomPanelOpen, setRoomPanelOpen] = useState(false);
  const [sceneMenuOpen, setSceneMenuOpen] = useState(false);
  const [resetRevision, setResetRevision] = useState(0);
  const [renderStyle, setRenderStyle] = useState<RenderStyle>("toon");
  const [timeOfDay, setTimeOfDay] = useState<number | null>(null);
  const [explodeMode, setExplodeMode] = useState(false);
  const [hideItems, setHideItems] = useState(false);
  const [showClearances, setShowClearances] = useState(false);
  const [showDimensions, setShowDimensions] = useState(false);
  const [snapshotMode, setSnapshotMode] = useState(false);
  const [fitCheckOpen, setFitCheckOpen] = useState(false);
  const [fitQueryLabel, setFitQueryLabel] = useState('27" Monitor');
  const [fitQueryKind, setFitQueryKind] = useState<DeskItemKind>("monitor");
  const [fitQueryW, setFitQueryW] = useState(61);
  const [fitQueryD, setFitQueryD] = useState(21);
  const [fitQueryH, setFitQueryH] = useState(44);
  const [tourStep, setTourStep] = useState<number | null>(null);
  const [pulseItemId, setPulseItemId] = useState<string | null>(null);
  const [focusItemSignal, setFocusItemSignal] = useState<{ itemId: string; seq: number } | null>(null);
  const [assembleRevision, setAssembleRevision] = useState(0);
  const [snapBurst, setSnapBurst] = useState<SnapBurstSpec | null>(null);
  const pulseTimerRef = useRef<number | null>(null);
  const [actionPopup, setActionPopup] = useState<{ label: string; color: string; seq: number } | null>(null);
  const [soundMuted, setSoundMuted] = useState(false);
  const canvasElementRef = useRef<HTMLCanvasElement | null>(null);

  // Feedback (local, no login). Name persists for 2 days.
  type FeedbackItem = { id: string; name: string; message: string; at: number };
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
  const popupTimerRef = useRef<number | null>(null);
  const panelSurface =
    renderStyle === "toon"
      ? TOON_SURFACE
      : renderStyle === "blueprint"
        ? BLUEPRINT_SURFACE
        : GLASS_STUDIO;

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

  // Draggable + Retractable Bottom Dock state
  const [dockOpen, setDockOpen] = useState(true);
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
    const next = { x: drag.origX + (e.clientX - drag.startX), y: drag.origY + (e.clientY - drag.startY) };
    if (drag.kind === "scene") setSceneOffset(next);
    else setInspectOffset(next);
  };
  const onPanelDragEnd = () => { panelDragRef.current.kind = null; };

  const fitReport = useMemo(() => evaluateDeskFit(desk, items), [desk, items]);
  const clearanceReport = useMemo(
    () => evaluateClearances(desk, items, fitReport),
    [desk, items, fitReport],
  );
  const adjustments = useMemo(
    () => getAdjustmentSuggestions(desk, items, fitReport),
    [desk, items, fitReport],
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
      ...fitSolverResult.previewItem,
      id,
      xCm: spot.xCm,
      zCm: spot.zCm,
      rotationDeg: spot.rotationDeg,
    };
    setItems((prev) => [...prev, newItem]);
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
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ desk, items }));
      } catch {
        // Ignore quota errors
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [desk, items]);

  useEffect(() => {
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

      if (e.key === "Escape") {
        setPaletteOpen(false);
        setAdjustmentsOpen(false);
        setSceneMenuOpen(false);
        setRoomPanelOpen(false);
        setFeedbackOpen(false);
        setSelectedId(null);
        return;
      }

      const activeId = selectedId;
      if (!activeId) return;
      const curItem = itemsRef.current.find((i) => i.id === activeId);
      if (!curItem) return;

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
        setItems((prev) =>
          prev.map((it) =>
            it.id === activeId ? { ...it, xCm: it.xCm + dx, zCm: it.zCm + dz } : it,
          ),
        );
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedId, handleUndo, handleRedo, setItems]);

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
    setItems((prev) => {
      const moving = prev.find((it) => it.id === id);
      if (!moving || moving.locked) return prev;

      let nextX = xCm;
      let nextZ = zCm;

      // Magnetic snap when dragging a laptop within 10 cm of a laptop_stand
      let snappedStand = false;
      if (moving.kind === "laptop") {
        const stand = prev.find(
          (it) => it.kind === "laptop_stand" && Math.hypot(xCm - it.xCm, zCm - it.zCm) <= 10,
        );
        if (stand) {
          nextX = stand.xCm;
          nextZ = stand.zCm;
          if (moving.xCm !== stand.xCm || moving.zCm !== stand.zCm) {
            snappedStand = true;
          }
        }
      }

      const dx = nextX - moving.xCm;
      const dz = nextZ - moving.zCm;
      if (dx === 0 && dz === 0) return prev;

      if (snappedStand) {
        triggerSnapBurst(nextX, nextZ, desk.heightCm + 12, "#5ec79a");
        triggerActionPopup("STACKED ON STAND", "#5ec79a");
      }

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
  }, [desk.heightCm, triggerActionPopup, triggerSnapBurst]);

  const handleMoveDesk = useCallback((xCm: number, zCm: number) => {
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
    // Sound is user-feedback (not motion) — respect mute, not reduced-motion.
    playWooshSound(soundMuted);
  }, [soundMuted]);

  const handleRotateSelected = () => {
    if (!selectedItem) return;
    if (selectedItem.locked) {
      toast("Item is locked — unlock to rotate");
      return;
    }
    const nextRot = ((selectedItem.rotationDeg + 90) % 360) as RotationDeg;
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
  };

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
        ? Math.round(desk.widthCm / 2 + tpl.widthCm / 2 + 2)
        : kind === "drawer_unit"
          ? Math.round(desk.widthCm / 2 - tpl.widthCm / 2 - 4)
          : 0;
    let zCm =
      kind === "chair"
        ? Math.round(desk.depthCm / 2 + 44)
        : kind === "desk_shelf"
          ? -Math.round(desk.depthCm / 2 - tpl.depthCm / 2 - 4)
          : 0;
    let rotationDeg: 0 | 90 | 180 | 270 = 0;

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
    };
    setItems((prev) => [...prev, newItem]);
    setSelectedId(id);
    toast.success(`Added ${tpl.label}`);
  };

  const handleDeleteSelected = () => {
    if (!selectedItem) return;
    const label = selectedItem.label;
    setItems((prev) => prev.filter((it) => it.id !== selectedItem.id));
    setSelectedId(null);
    toast(`Removed ${label}`);
  };

  const handleCopyShareLink = async (): Promise<boolean> => {
    try {
      const payload = encodeURIComponent(JSON.stringify({ desk, items }));
      const url = `${window.location.origin}/#layout=${payload}`;
      await navigator.clipboard.writeText(url);
      return true;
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
    ctx.fillText("DESKSPACE", 64, height - 86);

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

    const link = document.createElement("a");
    link.download = `deskspace-${desk.widthCm}x${desk.depthCm}.png`;
    link.href = out.toDataURL("image/png");
    link.click();
    toast.success("Hero poster exported (1920×1080)");
    triggerActionPopup("POSTER SAVED", "#e58f3c");
    } finally {
      setSnapshotMode(false);
    }
  };

  const handleExportPlanSheet = async () => {
    const srcCanvas = canvasElementRef.current;
    if (!srcCanvas) {
      toast("3D canvas not ready yet");
      return;
    }
    setSnapshotMode(true);
    await waitForCleanFrame();
    try {
      const lightingLabel =
        timeOfDay !== null ? formatSunClock(timeOfDay) : ROOM_MOOD_PRESETS[roomTheme.mood].label;
      const shareUrl =
        typeof window !== "undefined" ? `${window.location.origin}${window.location.pathname}` : "https://deskspace.embarko.app";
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
      });
      toast.success("Full Plan Sheet exported (1920×1080)");
      triggerActionPopup("PLAN SHEET SAVED", "#7dd3fc");
    } finally {
      setSnapshotMode(false);
    }
  };

  const handleApplyTemplate = (tpl: DeskLayoutTemplate) => {
    setDesk({ ...tpl.desk });
    setItems(tpl.items.map((it) => ({ ...it })));
    const moodPreset = ROOM_MOOD_PRESETS[tpl.mood];
    setTimeOfDay(null);
    setRoomTheme({
      mood: moodPreset.mood,
      wallColor: moodPreset.wallColor,
      floorColor: moodPreset.floorColor,
      accentColor: moodPreset.accentColor,
    });
    setSelectedId(null);
    setExplodeMode(false);
    setHideItems(false);
    setAssembleRevision((n) => n + 1);
    setSceneMenuOpen(false);
    toast.success(`Loaded "${tpl.name}" (Example layout — editable)`);
    triggerActionPopup(tpl.name.toUpperCase(), "#5ec79a");
  };

  const goToTourStep = (stepIndex: number | null) => {
    setTourStep(stepIndex);
    if (stepIndex === null) return;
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

  const submitFeedback = () => {
    const name = (feedbackName.trim() || "Anonymous").slice(0, 24);
    const message = feedbackMsg.trim().slice(0, 280);
    if (!message) { toast("Write a short review first"); return; }
    const entry: FeedbackItem = { id: crypto.randomUUID(), name, message, at: Date.now() };
    const next = [entry, ...feedbackItems].slice(0, 20);
    setFeedbackItems(next);
    setFeedbackMsg("");
    try {
      localStorage.setItem("deskspace-feedback-v1", JSON.stringify(next));
      localStorage.setItem("deskspace-feedback-name-v1", JSON.stringify({ name, expiresAt: Date.now() + (2 * 24 * 60 * 60 * 1000) }));
    } catch {}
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
    setDockOffset({
      x: dockDragRef.current.origX + (e.clientX - dockDragRef.current.startX),
      y: dockDragRef.current.origY + (e.clientY - dockDragRef.current.startY),
    });
  };

  const onDockDragEnd = () => {
    dockDragRef.current.active = false;
  };

  const dockMoved = Math.abs(dockOffset.x) > 8 || Math.abs(dockOffset.y) > 8;

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#07090d] text-[#edf1f5]" onPointerDown={() => unlockAudioFromGesture()}>
      <div className="relative h-full w-full overflow-hidden">
        <DeskStage3D
          desk={desk}
          items={items}
          fitReport={fitReport}
          clearanceReport={clearanceReport}
          showClearances={showClearances}
          showDimensions={showDimensions}
          snapshotMode={snapshotMode}
          unit={unit}
          previewGhost={
            fitSolverResult
              ? { item: fitSolverResult.previewItem, fits: fitSolverResult.fits }
              : null
          }
          adjustments={adjustments}
          pulseItemId={pulseItemId}
          focusItemSignal={focusItemSignal}
          selectedId={selectedId}
          cameraMode={cameraMode}
          roomTheme={roomTheme}
          timeOfDay={timeOfDay}
          resetRevision={resetRevision}
          renderStyle={renderStyle}
          explodeMode={explodeMode}
          hideItems={hideItems}
          hasSelection={Boolean(selectedId)}
          assembleRevision={assembleRevision}
          reducedMotion={reducedMotion}
          snapBurst={snapBurst}
          onCanvasReady={(el) => {
            canvasElementRef.current = el;
          }}
          onSelectItem={setSelectedId}
          onMoveItem={handleMoveItem}
          onMoveDesk={handleMoveDesk}
          onResizeItem={handleResizeItem}
          onResizeDesk={handleResizeDesk}
          onDragMotion={handleDragMotion}
        />

        {/* Top HUD Bar — Single-Row Responsive Controls */}
        <header className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-start justify-between gap-1.5 p-2.5 sm:gap-3 sm:p-5">
          <div className="pointer-events-auto relative flex min-w-0 items-center gap-1.5 sm:gap-2">
            <div className={cx(panelSurface, "flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 sm:gap-2 sm:px-3.5 sm:py-1.5")}>
              <span className="size-1.5 rounded-full bg-[#e58f3c] sm:size-2" />
              <span className="font-mono text-[10px] font-semibold tracking-[0.14em] text-white sm:text-xs sm:tracking-[0.2em]">
                <span className="hidden min-[380px]:inline">DESKSPACE</span>
              </span>
            </div>

            {/* Interactive Fit Status Pill + Animated Adjustments Dropdown */}
            <div className="relative min-w-0">
              <button
                type="button"
                aria-expanded={adjustmentsOpen}
                aria-label={
                  clearanceReport.conflictCount > 0
                    ? `${fitReport.summary} · ${clearanceReport.conflictCount} clearance issue${clearanceReport.conflictCount === 1 ? "" : "s"}`
                    : fitReport.summary
                }
                onClick={() => {
                  setAdjustmentsOpen((o) => !o);
                  setSceneMenuOpen(false);
                }}
                className={cx(
                  panelSurface,
                  "spring-pill flex max-w-full items-center gap-1 overflow-hidden rounded-full px-2.5 py-1 font-mono text-[10px] transition-colors hover:border-white/30 sm:gap-1.5 sm:px-3 sm:py-1.5 sm:text-[11px]",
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
                    ? `${items.length} · ${fitReport.freeAreaPct}%`
                    : `${adjustments.length + clearanceReport.conflictCount} issue${
                        adjustments.length + clearanceReport.conflictCount === 1 ? "" : "s"
                      } · ${fitReport.freeAreaPct}%`}
                </span>
                <span className="hidden whitespace-nowrap sm:inline lg:hidden">
                  {fitReport.allFit && clearanceReport.conflictCount === 0
                    ? `${items.length} fit · ${fitReport.freeAreaPct}%`
                    : `${adjustments.length + clearanceReport.conflictCount} issue${
                        adjustments.length + clearanceReport.conflictCount === 1 ? "" : "s"
                      } · ${fitReport.freeAreaPct}%`}
                </span>
                <span className="hidden whitespace-nowrap lg:inline">
                  {clearanceReport.conflictCount > 0 && fitReport.allFit
                    ? `${fitReport.summary} · ${clearanceReport.conflictCount} clearance issue${
                        clearanceReport.conflictCount === 1 ? "" : "s"
                      }`
                    : fitReport.summary}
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

          </div>

          <div className="pointer-events-auto relative ml-auto flex flex-nowrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              aria-expanded={fitCheckOpen}
              onClick={() => {
                setFitCheckOpen((o) => !o);
                setSceneMenuOpen(false);
                setAdjustmentsOpen(false);
              }}
              className={cx(
                panelSurface,
                "spring-pill inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 font-mono text-[10px] transition-colors hover:text-white sm:gap-1.5 sm:px-3.5 sm:py-1.5 sm:text-[11px]",
                fitCheckOpen ? "border-[#5ec79a]/60 text-[#5ec79a]" : "text-white/85",
              )}
            >
              <Sparkles className="size-3 text-[#5ec79a] sm:size-3.5" aria-hidden="true" />
              <span className="hidden min-[420px]:inline">Will it fit?</span>
              <span className="min-[420px]:hidden">Fit?</span>
            </button>

            {/* Clean Scene Drawer Pill (Style, Mood, Tone, Camera, Actions, Share) */}
            <div className="relative">
              <button
                type="button"
                aria-expanded={sceneMenuOpen}
                onClick={() => {
                  setSceneMenuOpen((o) => !o);
                  setAdjustmentsOpen(false);
                  setRoomPanelOpen(false);
                }}
                className={cx(
                  panelSurface,
                  "spring-pill inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 font-mono text-[10px] text-white/85 hover:text-white sm:gap-1.5 sm:px-3.5 sm:py-1.5 sm:text-[11px]",
                )}
              >
                <SlidersHorizontal className="size-3 text-[#38bdf8] sm:size-3.5" aria-hidden="true" />
                <span className="whitespace-nowrap">Scene</span>
                <span className="hidden whitespace-nowrap text-white/45 lg:inline">· {formatRenderStyleLabel(renderStyle)} · {ROOM_MOOD_PRESETS[roomTheme.mood].label}</span>
                <ChevronDown
                  className={cx(
                    "size-3 opacity-75 transition-transform duration-200 sm:size-3.5",
                    sceneMenuOpen ? "rotate-180" : "",
                  )}
                />
              </button>

              {sceneMenuOpen && (
                <div
                  style={{ transform: `translate3d(${sceneOffset.x}px, ${sceneOffset.y}px, 0)` }}
                  className={cx(
                    panelSurface,
                    "absolute right-0 top-full z-40 mt-2 flex max-h-[calc(100dvh-11rem)] w-[min(310px,calc(100vw-1.25rem))] flex-col gap-3 overflow-y-auto overflow-x-hidden overscroll-contain rounded-2xl p-3.5 sm:w-[320px]",
                  )}
                >
                  <div
                    onPointerDown={onPanelDragStart("scene")}
                    onPointerMove={onPanelDragMove}
                    onPointerUp={onPanelDragEnd}
                    onPointerCancel={onPanelDragEnd}
                    className="-mx-1 flex cursor-grab touch-none items-center justify-between gap-2 border-b border-white/10 px-1 pb-2 active:cursor-grabbing"
                  >
                    <div className="flex items-center gap-1.5 text-white/55">
                      <GripVertical className="size-3.5" />
                      <span className="font-mono text-[9px] uppercase tracking-[0.14em]">Drag Scene HUD</span>
                    </div>
                    { (sceneOffset.x !== 0 || sceneOffset.y !== 0) && (
                      <button type="button" onClick={() => setSceneOffset({x:0,y:0})} className="font-mono text-[9px] text-[#e58f3c] hover:text-white">Reset</button>
                    )}
                  </div>
                  <div>
                    <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-white/50">Style</span>
                    <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-black/25 p-1">
                      {(
                        [
                          { id: "toon", label: "Toon" },
                          { id: "studio", label: "Studio" },
                          { id: "blueprint", label: "Blueprint" },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={renderStyle === opt.id}
                          onClick={() => {
                            setRenderStyle(opt.id);
                            triggerActionPopup(
                              opt.id === "toon"
                                ? "TOON DIORAMA"
                                : opt.id === "blueprint"
                                  ? "BLUEPRINT CAD"
                                  : "STUDIO PBR",
                              opt.id === "toon"
                                ? "#ff85b3"
                                : opt.id === "blueprint"
                                  ? "#7dd3fc"
                                  : "#38bdf8",
                            );
                          }}
                          className={cx(
                            "rounded-lg py-1.5 text-[10px] font-medium transition-colors",
                            renderStyle === opt.id ? "bg-white text-[#090b0e]" : "text-white/70 hover:text-white",
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-white/50">
                        Lighting Mood
                      </span>
                      <button
                        type="button"
                        aria-expanded={roomPanelOpen}
                        onClick={() => setRoomPanelOpen((o) => !o)}
                        className={cx(
                          "inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[9px] transition-colors",
                          roomPanelOpen ? "bg-white/20 text-white" : "text-white/60 hover:text-white",
                        )}
                      >
                        <Palette className="size-2.5" />
                        <span>Tone</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-black/25 p-1">
                      {(["late_night", "golden_hour", "studio_overcast"] as LightingMood[]).map((m) => {
                        const preset = ROOM_MOOD_PRESETS[m];
                        return (
                          <button
                            key={m}
                            type="button"
                            aria-pressed={roomTheme.mood === m}
                            onClick={() => {
                              setTimeOfDay(null);
                              setRoomTheme({
                                mood: preset.mood,
                                wallColor: preset.wallColor,
                                floorColor: preset.floorColor,
                                accentColor: preset.accentColor,
                              });
                            }}
                            className={cx(
                              "rounded-lg py-1.5 text-[10px] font-medium transition-colors",
                              roomTheme.mood === m
                                ? "bg-white text-[#090b0e]"
                                : "text-white/70 hover:text-white",
                            )}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-2 rounded-xl border border-white/10 bg-black/25 px-2.5 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-white/55">
                          Sun / Time
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[9px] text-[#fbbf77]">
                            {timeOfDay !== null
                              ? formatSunClock(timeOfDay)
                              : ROOM_MOOD_PRESETS[roomTheme.mood].label}
                          </span>
                          {timeOfDay !== null && (
                            <button
                              type="button"
                              onClick={() => setTimeOfDay(null)}
                              className="font-mono text-[9px] text-white/50 hover:text-white"
                            >
                              Auto
                            </button>
                          )}
                        </div>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        aria-label="Sun time of day"
                        value={
                          timeOfDay ??
                          (roomTheme.mood === "studio_overcast"
                            ? 40
                            : roomTheme.mood === "golden_hour"
                              ? 72
                              : 98)
                        }
                        onChange={(e) => setTimeOfDay(Number(e.target.value))}
                        className="mt-1.5 h-1.5 w-full cursor-pointer accent-[#e58f3c]"
                      />
                    </div>

                    {roomPanelOpen && (
                      <div className="mt-2 flex flex-col gap-1.5 rounded-xl border border-white/10 bg-black/25 p-2.5">
                        {(
                          [
                            { key: "wallColor", label: "Wall Tone" },
                            { key: "floorColor", label: "Floor Tone" },
                            { key: "accentColor", label: "Room Accent" },
                          ] as const
                        ).map((c) => (
                          <label
                            key={c.key}
                            className="flex items-center justify-between font-mono text-[10px] text-white/80"
                          >
                            <span>{c.label}</span>
                            <input
                              type="color"
                              value={roomTheme[c.key]}
                              onChange={(e) =>
                                setRoomTheme((prev) => ({ ...prev, [c.key]: e.target.value }))
                              }
                              className="size-4 cursor-pointer rounded border border-white/20 bg-transparent p-0"
                            />
                          </label>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-white/50">
                      Camera Angle
                    </span>
                    <div className="mt-1.5 grid grid-cols-4 gap-1 rounded-xl border border-white/10 bg-black/25 p-1">
                      {(
                        [
                          { id: "hero", label: "Hero" },
                          { id: "top", label: "Plan" },
                          { id: "seated", label: "Seated" },
                          { id: "sweep", label: "Sweep" },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={cameraMode === opt.id}
                          onClick={() => {
                            setCameraMode(opt.id);
                            setResetRevision((n) => n + 1);
                          }}
                          className={cx(
                            "rounded-lg py-1.5 text-[10px] font-medium transition-colors",
                            cameraMode === opt.id
                              ? "bg-white text-[#090b0e]"
                              : "text-white/70 hover:text-white",
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-white/50">
                        Units
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-black/25 p-1">
                      {(["cm", "in"] as const).map((u) => (
                        <button
                          key={u}
                          type="button"
                          aria-pressed={unit === u}
                          onClick={() => setUnit(u)}
                          className={cx(
                            "rounded-lg px-2.5 py-1 font-mono text-[10px] uppercase transition-colors",
                            unit === u ? "bg-white text-[#090b0e] font-semibold" : "text-white/70 hover:text-white",
                          )}
                        >
                          {u}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 border-t border-white/10 pt-2.5">
                    <button
                      type="button"
                      aria-pressed={explodeMode}
                      onClick={() => {
                        setExplodeMode((v) => {
                          const next = !v;
                          triggerActionPopup(next ? "EXPLODE VIEW" : "COLLAPSED", "#e58f3c");
                          return next;
                        });
                      }}
                      className={cx(
                        "inline-flex items-center justify-center gap-1 rounded-xl border py-1.5 font-mono text-[10px] transition-colors",
                        explodeMode
                          ? "border-[#e58f3c]/60 bg-[#e58f3c]/20 text-[#fbbf77]"
                          : "border-white/15 bg-black/25 text-white/80 hover:text-white",
                      )}
                    >
                      <Layers className="size-3" />
                      <span>Explode</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setExplodeMode(false);
                        setAssembleRevision((n) => n + 1);
                        triggerActionPopup("ASSEMBLED", "#38bdf8");
                      }}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-white/15 bg-black/25 py-1.5 font-mono text-[10px] text-white/80 hover:text-white"
                    >
                      <RotateCcw className="size-3" />
                      <span>Assemble</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={hideItems}
                      onClick={() => {
                        setHideItems((v) => {
                          const next = !v;
                          triggerActionPopup(next ? "EMPTY DESK" : "YOUR SETUP", "#5ec79a");
                          return next;
                        });
                      }}
                      className={cx(
                        "inline-flex items-center justify-center gap-1 rounded-xl border py-1.5 font-mono text-[10px] transition-colors",
                        hideItems
                          ? "border-[#5ec79a]/60 bg-[#5ec79a]/20 text-[#5ec79a]"
                          : "border-white/15 bg-black/25 text-white/80 hover:text-white",
                      )}
                    >
                      {hideItems ? <Eye className="size-3" /> : <EyeOff className="size-3" />}
                      <span>{hideItems ? "Show Setup" : "Empty Desk"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportPoster}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-white/15 bg-black/25 py-1.5 font-mono text-[10px] text-white/80 hover:text-white"
                    >
                      <Download className="size-3" />
                      <span>Poster PNG</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportPlanSheet}
                      className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#7dd3fc]/40 bg-[#7dd3fc]/12 py-1.5 font-mono text-[10px] text-[#e0f2fe] hover:bg-[#7dd3fc]/20"
                    >
                      <Download className="size-3 text-[#7dd3fc]" />
                      <span>Export Full Plan Sheet + QR</span>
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
                      className={cx(
                        "inline-flex items-center justify-center gap-1 rounded-xl border py-1.5 font-mono text-[10px] transition-colors",
                        showClearances
                          ? "border-[#38bdf8]/60 bg-[#38bdf8]/20 text-[#7dd3fc]"
                          : "border-white/15 bg-black/25 text-white/80 hover:text-white",
                      )}
                    >
                      <Box className="size-3" />
                      <span>Clearances</span>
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
                      className={cx(
                        "inline-flex items-center justify-center gap-1 rounded-xl border py-1.5 font-mono text-[10px] transition-colors",
                        showDimensions
                          ? "border-[#e58f3c]/60 bg-[#e58f3c]/20 text-[#fbbf77]"
                          : "border-white/15 bg-black/25 text-white/80 hover:text-white",
                      )}
                    >
                      <Square className="size-3" />
                      <span>Rulers</span>
                    </button>
                  </div>

                  {showClearances && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-white/10 bg-black/25 px-2.5 py-1.5 font-mono text-[9px] text-white/60">
                      <span className="flex items-center gap-1">
                        <span
                          className="size-1.5 rounded-full"
                          style={{ backgroundColor: renderStyle === "blueprint" ? "#8be9c0" : "#5ec79a" }}
                        />
                        Clear
                      </span>
                      <span className="flex items-center gap-1">
                        <span
                          className="size-1.5 rounded-full"
                          style={{ backgroundColor: renderStyle === "blueprint" ? "#ff9d7a" : "#eb7366" }}
                        />
                        Blocked
                      </span>
                      <span className="flex items-center gap-1">
                        <span
                          className="size-1.5 rounded-full"
                          style={{ backgroundColor: renderStyle === "blueprint" ? "#ffd166" : "#a78bfa" }}
                        />
                        Swing
                      </span>
                      <span className="flex items-center gap-1">
                        <span
                          className="size-1.5 rounded-full"
                          style={{ backgroundColor: renderStyle === "blueprint" ? "#8be9c0" : "#e0b354" }}
                        />
                        Knee bay
                      </span>
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-white/50">
                        Templates (Example · Editable)
                      </span>
                      <button
                        type="button"
                        onClick={() => goToTourStep(0)}
                        className="font-mono text-[9px] text-[#5ec79a] hover:underline"
                      >
                        20s Tour →
                      </button>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {LAYOUT_TEMPLATES.map((tpl) => (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => handleApplyTemplate(tpl)}
                          title={tpl.tagline}
                          className="rounded-lg border border-white/15 bg-black/25 px-2 py-1 font-mono text-[9.5px] text-white/80 transition-colors hover:border-[#5ec79a]/60 hover:text-white"
                        >
                          {tpl.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-2.5">
                    <button
                      type="button"
                      disabled={pastRef.current.length === 0}
                      onClick={handleUndo}
                      title="Undo (Cmd/Ctrl+Z)"
                      className={cx(
                        "spring-pill inline-flex items-center gap-1 rounded-xl px-2.5 py-2 font-mono text-[10px] disabled:opacity-40",
                        renderStyle === "toon"
                          ? "border-2 border-[#080a0f] bg-[#212d42] text-white shadow-[0_2px_0_#080a0f]"
                          : "border border-white/15 bg-white/10 text-white/80",
                      )}
                    >
                      <Undo2 className="size-3" />
                      <span>Undo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCameraMode("hero");
                        setResetRevision((n) => n + 1);
                      }}
                      className={cx("spring-pill inline-flex items-center gap-1 rounded-xl px-2.5 py-2 font-mono text-[10px]", renderStyle === "toon" ? "border-2 border-[#080a0f] bg-[#212d42] text-white shadow-[0_2px_0_#080a0f]" : "border border-white/15 bg-white/10 text-white/80")}
                    >
                      <span>Reset</span>
                    </button>
                    <CopyActionButton
                      label="Share Layout"
                      copiedLabel="Copied"
                      onCopy={handleCopyShareLink}
                      className={cx("flex-1 justify-center", renderStyle === "toon" ? "border-2 border-[#080a0f] bg-[#212d42] text-white shadow-[0_2px_0_#080a0f]" : "border border-white/15 bg-white/10 text-white/85")}
                    />
                    <button
                      type="button"
                      onClick={() => { setSceneMenuOpen(false); setFeedbackOpen(true); }}
                      className={cx("spring-pill inline-flex items-center gap-1 rounded-xl px-3 py-2 font-mono text-[10px]", renderStyle === "toon" ? "border-2 border-[#080a0f] bg-[#212d42] text-white shadow-[0_2px_0_#080a0f]" : "border border-white/15 bg-white/10 text-white/80")}
                    >
                      <span>Feedback</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { setPaletteOpen(true); setSceneMenuOpen(false); }}
                      className={cx("spring-pill inline-flex items-center gap-1 rounded-xl px-3 py-2 font-mono text-[10px]", renderStyle === "toon" ? "border-2 border-[#080a0f] bg-[#212d42] text-white shadow-[0_2px_0_#080a0f]" : "border border-white/15 bg-white/10 text-white/80")}
                    >
                      <span>⌘K</span>
                    </button>
                  </div>
                </div>
              )}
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

        {/* Right Floating Unified Inspect / Modify HUD */}
        {!fitCheckOpen && (
        <aside
          style={{ transform: `translate3d(${inspectOffset.x}px, ${inspectOffset.y}px, 0)` }}
          onPointerDown={onPanelDragStart("inspect")}
          onPointerMove={onPanelDragMove}
          onPointerUp={onPanelDragEnd}
          onPointerCancel={onPanelDragEnd}
          className={cx(
            panelSurface,
            "pointer-events-auto absolute right-4 top-20 z-20 hidden max-h-[calc(100dvh-175px)] w-72 cursor-grab flex-col gap-3 overflow-y-auto rounded-2xl p-4 active:cursor-grabbing min-[900px]:flex",
          )}
        >
          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
            <div className="flex items-center gap-1.5 text-white/55">
              <GripVertical className="size-3.5" />
              <span className="font-mono text-[9px] uppercase tracking-[0.14em]">Drag Inspector</span>
            </div>
            {(inspectOffset.x !== 0 || inspectOffset.y !== 0) && (
              <button type="button" onClick={() => setInspectOffset({x:0,y:0})} className="font-mono text-[9px] text-[#e58f3c] hover:text-white">Reset</button>
            )}
          </div>
          {selectedItem ? (
            <>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-mono text-[9px] uppercase tracking-[0.1em] text-white/45">
                    Example · Editable
                  </p>
                  <h2 className="truncate text-sm font-semibold text-white">
                    {selectedItem.label}
                  </h2>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleUpdateSelected({ locked: !selectedItem.locked })}
                    aria-label={selectedItem.locked ? "Unlock item position" : "Lock item position"}
                    title={selectedItem.locked ? "Unlock item position" : "Lock item position"}
                    className={cx(
                      "rounded-full p-1.5 transition-colors",
                      selectedItem.locked
                        ? "bg-[#22c55e]/20 text-[#4ade80] hover:bg-[#22c55e]/30"
                        : "text-white/50 hover:bg-white/10 hover:text-white",
                    )}
                  >
                    {selectedItem.locked ? (
                      <Lock className="size-3.5" />
                    ) : (
                      <Unlock className="size-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      unlockAudioFromGesture();
                      setSoundMuted((m) => {
                        const next = !m;
                        if (!next) playWooshSound(false);
                        return next;
                      });
                    }}
                    aria-label={soundMuted ? "Unmute typing sound" : "Mute typing sound"}
                    title={soundMuted ? "Unmute typing sound" : "Mute typing sound"}
                    className="rounded-full p-1.5 text-white/50 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    {soundMuted ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteSelected}
                    aria-label="Remove item"
                    className="rounded-full p-1.5 text-white/50 transition-colors hover:bg-[#eb7366]/15 hover:text-[#eb7366]"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>

              {/* Typewriter Purpose Line */}
              <p className="min-h-[34px] rounded-xl border border-white/10 bg-black/25 px-2.5 py-2 font-mono text-[10px] leading-relaxed text-white/75">
                {typedPurpose}
                {isTyping ? <span className="ml-0.5 inline-block h-2.5 w-1 animate-pulse bg-[#e58f3c]" /> : null}
              </p>

              {/* Fit Impact Readout */}
              {selectedFit && !selectedFit.fits ? (
                <div className="rounded-xl border border-[#eb7366]/40 bg-[#eb7366]/10 px-2.5 py-2 text-[11px] text-[#eb7366]">
                  {selectedFit.overhangCm > 0 && (
                    <p>Overhangs desk by {selectedFit.overhangCm} cm</p>
                  )}
                  {selectedFit.overlapsWithIds.length > 0 && (
                    <p>Blocks/overlaps item ({selectedFit.maxOverlapCm} cm)</p>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-[#5ec79a]/35 bg-[#5ec79a]/10 px-2.5 py-1.5 text-[11px] text-[#5ec79a]">
                  {selectedFit?.onStandId
                    ? "Stacked cleanly on Laptop Stand"
                    : "Fits cleanly on desk"}
                </div>
              )}

              {selectedItem.locked && (
                <div className="flex items-center justify-between rounded-xl border border-[#22c55e]/45 bg-[#22c55e]/15 px-2.5 py-1.5 text-[11px] text-[#4ade80]">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px]">
                    <Lock className="size-3" /> Position locked
                  </span>
                  <button
                    type="button"
                    onClick={() => handleUpdateSelected({ locked: false })}
                    className="font-mono text-[10px] underline hover:text-white"
                  >
                    Unlock
                  </button>
                </div>
              )}

              {/* Inspect / Modify Tabs */}
              <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-black/30 p-1">
                {(
                  [
                    { id: "size", label: "Size" },
                    { id: "mods", label: "Mods" },
                    ...(MARKABLE_KINDS.has(selectedItem.kind)
                      ? [{ id: "mark", label: "Mark" } as const]
                      : []),
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setInspectorTab(t.id)}
                    className={cx(
                      "rounded-lg py-1 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors",
                      inspectorTab === t.id
                        ? "bg-white text-[#090b0e] font-semibold"
                        : "text-white/60 hover:text-white",
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {inspectorTab === "size" && (
                <div className="flex flex-col gap-2.5">
                  <div>
                    <span className="whitespace-nowrap font-mono text-[9px] uppercase text-white/50">
                      Presets · Editable
                    </span>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {CATEGORY_SIZE_PRESETS[selectedItem.kind].map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() =>
                            handleUpdateSelected({
                              label: p.label,
                              widthCm: p.widthCm,
                              depthCm: p.depthCm,
                              heightCm: p.heightCm,
                              ...(selectedItem.kind === "drawer_unit"
                                ? {
                                    drawerStyle: p.id === "tray" ? "under_tray" : "3_drawer",
                                    placement: "under_desk",
                                  }
                                : selectedItem.kind === "mug" &&
                                    (p.id === "classic" || p.id === "travel" || p.id === "espresso")
                                  ? { mugStyle: p.id }
                                  : selectedItem.kind === "pen" &&
                                      (p.id === "std" || p.id === "stylus")
                                    ? { penStyle: p.id === "stylus" ? "stylus" : "pen" }
                                    : selectedItem.kind === "chair" &&
                                        (p.id === "ergo" ||
                                          p.id === "gaming" ||
                                          p.id === "wooden" ||
                                          p.id === "stool" ||
                                          p.id === "accent")
                                      ? {
                                          chairStyle: p.id,
                                          chairBase: p.id === "wooden" ? "wooden_legs" : "casters",
                                        }
                                      : {}),
                            })
                          }
                          className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 font-mono text-[10px] text-white/80 hover:border-[#e58f3c] hover:text-white"
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    <StepperNumberInput
                      label={`W · ${unit}`}
                      value={cmToDisplay(selectedItem.widthCm, unit)}
                      min={cmToDisplay(0.4, unit)}
                      max={cmToDisplay(300, unit)}
                      step={unit === "in" ? 0.5 : 1}
                      onChange={(v) => handleUpdateSelected({ widthCm: displayToCm(v, unit) })}
                    />
                    <StepperNumberInput
                      label={`D · ${unit}`}
                      value={cmToDisplay(selectedItem.depthCm, unit)}
                      min={cmToDisplay(0.4, unit)}
                      max={cmToDisplay(300, unit)}
                      step={unit === "in" ? 0.5 : 1}
                      onChange={(v) => handleUpdateSelected({ depthCm: displayToCm(v, unit) })}
                    />
                    <StepperNumberInput
                      label={`H · ${unit}`}
                      value={cmToDisplay(selectedItem.heightCm, unit)}
                      min={cmToDisplay(0.4, unit)}
                      max={cmToDisplay(300, unit)}
                      step={unit === "in" ? 0.5 : 1}
                      onChange={(v) => handleUpdateSelected({ heightCm: displayToCm(v, unit) })}
                    />
                  </div>

                  <div className="grid grid-cols-[1fr_auto] items-end gap-2">
                    <StepperNumberInput
                      label="Tilt (°)"
                      value={selectedItem.rotationDeg}
                      min={-180}
                      max={180}
                      step={5}
                      onChange={handleSetTiltDeg}
                    />
                    <button
                      type="button"
                      onClick={handleRotateSelected}
                      className="spring-pill inline-flex h-[30px] items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 text-[11px] font-medium text-white hover:bg-white/10"
                    >
                      <RotateCw className="size-3" />
                      <span>+90°</span>
                    </button>
                  </div>

                  {selectedClearanceSpec && (
                    <div className="mt-1 space-y-1.5 rounded-xl border border-white/10 bg-black/25 p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-white/55">
                          Clearance Envelope
                        </span>
                        <span className="font-mono text-[9px] text-white/40">
                          {selectedClearanceSpec.note ?? "Example clearance — editable"}
                        </span>
                      </div>
                      {selectedClearance && selectedClearance.zones.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {selectedClearance.zones.map((z: ClearanceZoneResult) => (
                            <span
                              key={z.kind}
                              className={cx(
                                "rounded-md px-1.5 py-0.5 font-mono text-[9px] capitalize",
                                z.blocked
                                  ? "bg-[#eb7366]/20 text-[#eb7366]"
                                  : "bg-[#5ec79a]/15 text-[#5ec79a]",
                              )}
                            >
                              {z.kind}: {Math.round(z.availableCm)}/{Math.round(z.requiredCm)} cm
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="grid grid-cols-2 gap-1.5">
                        {selectedClearanceSpec.frontCm !== undefined && (
                          <StepperNumberInput
                            label={`Front · ${unit}`}
                            value={cmToDisplay(selectedClearanceSpec.frontCm, unit)}
                            min={0}
                            max={cmToDisplay(120, unit)}
                            step={unit === "in" ? 1 : 2}
                            onChange={(v) =>
                              handleUpdateSelected({
                                clearance: { ...selectedClearanceSpec, frontCm: displayToCm(v, unit) },
                              })
                            }
                          />
                        )}
                        {selectedClearanceSpec.rearCm !== undefined && (
                          <StepperNumberInput
                            label={`Rear · ${unit}`}
                            value={cmToDisplay(selectedClearanceSpec.rearCm, unit)}
                            min={0}
                            max={cmToDisplay(100, unit)}
                            step={unit === "in" ? 1 : 2}
                            onChange={(v) =>
                              handleUpdateSelected({
                                clearance: { ...selectedClearanceSpec, rearCm: displayToCm(v, unit) },
                              })
                            }
                          />
                        )}
                        {selectedClearanceSpec.topCm !== undefined && (
                          <StepperNumberInput
                            label={`Top · ${unit}`}
                            value={cmToDisplay(selectedClearanceSpec.topCm, unit)}
                            min={0}
                            max={cmToDisplay(80, unit)}
                            step={unit === "in" ? 1 : 2}
                            onChange={(v) =>
                              handleUpdateSelected({
                                clearance: { ...selectedClearanceSpec, topCm: displayToCm(v, unit) },
                              })
                            }
                          />
                        )}
                        {selectedClearanceSpec.swingCm !== undefined && (
                          <StepperNumberInput
                            label={`Swing · ${unit}`}
                            value={cmToDisplay(selectedClearanceSpec.swingCm, unit)}
                            min={0}
                            max={cmToDisplay(120, unit)}
                            step={unit === "in" ? 1 : 2}
                            onChange={(v) =>
                              handleUpdateSelected({
                                clearance: { ...selectedClearanceSpec, swingCm: displayToCm(v, unit) },
                              })
                            }
                          />
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {inspectorTab === "mods" && (
                <div className="flex flex-col gap-2.5">
                  {/* Lamp On/Off */}
                  {selectedItem.kind === "lamp" && (
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateSelected({ lampOn: !(selectedItem.lampOn ?? true) })
                      }
                      className={cx(
                        "spring-pill inline-flex w-full items-center justify-between rounded-xl border px-3 py-2 font-mono text-[11px]",
                        (selectedItem.lampOn ?? true)
                          ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                          : "border-white/15 bg-white/5 text-white/60",
                      )}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Lightbulb className="size-3.5 text-[#e58f3c]" />
                        <span>Lamp Power</span>
                      </span>
                      <span>{(selectedItem.lampOn ?? true) ? "ON" : "OFF"}</span>
                    </button>
                  )}

                  {/* Laptop Open / Closed + Snap to Stand */}
                  {selectedItem.kind === "laptop" && (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[9px] uppercase text-white/50">
                          Lid State
                        </span>
                        <div className="flex gap-1">
                          {[
                            { v: true, label: "Open" },
                            { v: false, label: "Closed" },
                          ].map((opt) => (
                            <button
                              key={opt.label}
                              type="button"
                              onClick={() => handleUpdateSelected({ lidOpen: opt.v })}
                              className={cx(
                                "rounded-full border px-2.5 py-0.5 font-mono text-[10px]",
                                (selectedItem.lidOpen ?? true) === opt.v
                                  ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                                  : "border-white/15 text-white/60",
                              )}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      {items.some((it) => it.kind === "laptop_stand") && !selectedFit?.onStandId && (
                        <button
                          type="button"
                          onClick={() => {
                            const stand = items.find((it) => it.kind === "laptop_stand");
                            if (!stand) return;
                            handleUpdateSelected({
                              xCm: stand.xCm,
                              zCm: stand.zCm,
                              rotationDeg: stand.rotationDeg,
                            });
                            toast.success("Snapped laptop to stand");
                          }}
                          className="rounded-full border border-[#5ec79a]/40 bg-[#5ec79a]/15 py-1 font-mono text-[10px] text-[#5ec79a] hover:bg-[#5ec79a]/25"
                        >
                          Snap to Laptop Stand
                        </button>
                      )}
                    </>
                  )}

                  {/* Monitor Stand Type */}
                  {selectedItem.kind === "monitor" && (
                    <div>
                      <span className="font-mono text-[9px] uppercase text-white/50">
                        Stand Type
                      </span>
                      <div className="mt-1 grid grid-cols-3 gap-1">
                        {(
                          [
                            { id: "center_foot", label: "Center" },
                            { id: "wide_legs", label: "V-Legs" },
                            { id: "arm_plate", label: "Arm" },
                          ] as const
                        ).map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => handleUpdateSelected({ standType: st.id })}
                            className={cx(
                              "rounded-lg border py-1 font-mono text-[10px]",
                              (selectedItem.standType ?? "center_foot") === st.id
                                ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                                : "border-white/10 text-white/60",
                            )}
                          >
                            {st.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Screen Wallpaper Mode (Off / Color / Pattern / Animated / Local) */}
                  {(selectedItem.kind === "monitor" || selectedItem.kind === "laptop") && (
                    <div className="flex flex-col gap-2 rounded-xl border border-white/10 bg-black/25 p-2.5">
                      <span className="font-mono text-[9px] uppercase text-white/50">
                        Screen Wallpaper
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {(
                          [
                            { id: "off", label: "Off" },
                            { id: "color", label: "Color" },
                            { id: "pattern", label: "Pattern" },
                            { id: "animated", label: "Animated" },
                            { id: "local", label: "Local" },
                          ] as const
                        ).map((mode) => (
                          <button
                            key={mode.id}
                            type="button"
                            onClick={() =>
                              handleUpdateSelected({
                                screenMode: mode.id as ScreenModeKind,
                              })
                            }
                            className={cx(
                              "rounded-full border px-2 py-0.5 font-mono text-[9px]",
                              (selectedItem.screenMode ?? "animated") === mode.id
                                ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                                : "border-white/10 text-white/60",
                            )}
                          >
                            {mode.label}
                          </button>
                        ))}
                      </div>

                      {(selectedItem.screenMode ?? "animated") === "animated" && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {ANIMATED_WALLPAPERS.map((anim) => (
                            <button
                              key={anim.id}
                              type="button"
                              onClick={() =>
                                handleUpdateSelected({
                                  animatedWallpaper: anim.id as AnimatedWallpaperKind,
                                })
                              }
                              className={cx(
                                "rounded-full border px-2 py-0.5 font-mono text-[9px]",
                                (selectedItem.animatedWallpaper ?? "aurora") === anim.id
                                  ? "border-white/60 bg-white/15 text-white"
                                  : "border-white/10 text-white/55",
                              )}
                            >
                              {anim.label}
                            </button>
                          ))}
                        </div>
                      )}

                      {selectedItem.screenMode === "pattern" && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {SCREEN_PATTERNS.map((pat) => (
                            <button
                              key={pat.id}
                              type="button"
                              onClick={() =>
                                handleUpdateSelected({
                                  screenPattern: pat.id as ScreenPatternKind,
                                })
                              }
                              className={cx(
                                "rounded-full border px-2 py-0.5 font-mono text-[9px]",
                                (selectedItem.screenPattern ?? "gradient") === pat.id
                                  ? "border-white/60 bg-white/15 text-white"
                                  : "border-white/10 text-white/55",
                              )}
                            >
                              {pat.label}
                            </button>
                          ))}
                        </div>
                      )}

                      {selectedItem.screenMode === "local" && (
                        <label className="flex cursor-pointer flex-col items-center gap-1 rounded-lg border border-dashed border-white/20 bg-black/30 px-2 py-2 text-center font-mono text-[10px] text-white/75 hover:border-white/40">
                          <span>Choose Local Image / Video</span>
                          <span className="text-[9px] text-white/45">Stays on your device</span>
                          <input
                            type="file"
                            accept="image/*,video/*"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              const url = URL.createObjectURL(file);
                              const mediaKind = file.type.startsWith("video/") ? "video" : "image";
                              handleUpdateSelected({
                                screenMediaUrl: url,
                                screenMediaKind: mediaKind,
                              });
                              toast.success("Loaded local wallpaper");
                            }}
                          />
                        </label>
                      )}

                      {(selectedItem.screenMode ?? "animated") !== "off" &&
                        selectedItem.screenMode !== "local" && (
                          <div className="flex items-center justify-between gap-2 pt-1">
                            <span className="font-mono text-[9px] uppercase text-white/50">
                              Screen Color
                            </span>
                            <div className="flex items-center gap-1.5">
                              {ACCENT_GLOW_OPTIONS.map((g) => (
                                <button
                                  key={g.id}
                                  type="button"
                                  onClick={() => handleUpdateSelected({ screenColor: g.hex })}
                                  className={cx(
                                    "size-4 rounded-full border",
                                    (selectedItem.screenColor ?? "#2580c2") === g.hex
                                      ? "scale-110 border-white"
                                      : "border-white/25 opacity-80",
                                  )}
                                  style={{ backgroundColor: g.hex }}
                                />
                              ))}
                              <input
                                type="color"
                                aria-label="Custom screen color"
                                value={selectedItem.screenColor ?? "#2580c2"}
                                onChange={(e) =>
                                  handleUpdateSelected({ screenColor: e.target.value })
                                }
                                className="size-4 cursor-pointer rounded-full border-0 bg-transparent p-0"
                              />
                            </div>
                          </div>
                        )}
                    </div>
                  )}

                  {selectedItem.kind === "laptop_stand" && (
                    <label className="flex items-center justify-between gap-2 font-mono text-[9px] uppercase tracking-wider text-white/60">
                      <span>Stand tilt</span>
                      <div className="flex items-center gap-2">
                        <input
                          type="range" min={0} max={45} step={1}
                          value={selectedItem.standAngleDeg ?? 18}
                          onChange={(e) => handleUpdateSelected({ standAngleDeg: Number(e.target.value) })}
                          className="w-24 accent-[#e58f3c]"
                        />
                        <span className="w-8 text-right text-[10px] text-white">{Math.round(selectedItem.standAngleDeg ?? 18)}°</span>
                      </div>
                    </label>
                  )}

                  {selectedItem.kind === "pc_case" && selectedItem.placement === "under_desk" && (
                    <div className="flex flex-col gap-2 rounded-xl border border-white/10 bg-black/25 p-2.5">
                      <label className="flex items-center justify-between gap-2 font-mono text-[9px] uppercase tracking-wider text-white/60">
                        <span>Chassis shelf (under desk)</span>
                        <button type="button" onClick={() => handleUpdateSelected({ caseShelfEnabled: !selectedItem.caseShelfEnabled })} className={cx("rounded-full border px-2 py-0.5 text-[9px]", selectedItem.caseShelfEnabled ? "border-[#4ade80] bg-[#4ade80]/15 text-[#86efac]" : "border-white/15 text-white/55")}>
                          {selectedItem.caseShelfEnabled ? "On" : "Off"}
                        </button>
                      </label>
                      {selectedItem.caseShelfEnabled && (
                        <div className="grid grid-cols-3 gap-1.5">
                          {([
                            ["caseShelfWidthCm","W", Math.max(selectedItem.widthCm + 10, 30)],
                            ["caseShelfDepthCm","D", Math.max(selectedItem.depthCm + 10, 35)],
                            ["caseShelfHeightCm","H", 8],
                          ] as const).map(([k,label,def]) => (
                            <label key={k} className="flex flex-col gap-0.5">
                              <span className="font-mono text-[8px] uppercase text-white/35">{label} cm</span>
                              <input type="number" min={10} max={180} value={Math.round((selectedItem[k] as number | undefined) ?? def)} onChange={(e)=>handleUpdateSelected({ [k]: Number(e.target.value) } as Partial<DeskItem>)} className="rounded-md border border-white/10 bg-black/35 px-1.5 py-1 font-mono text-[10px] text-white" />
                            </label>
                          ))}
                        </div>
                      )}
                      <p className="text-[9px] text-white/35">Shelf mounts the chassis under the desk. Size it to your case (mATX / mid tower etc.).</p>
                    </div>
                  )}

                  {/* PC Case & Console Orientation + Placement */}
                  {(selectedItem.kind === "pc_case" || selectedItem.kind === "console") && (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[9px] uppercase text-white/50">
                          Orientation
                        </span>
                        <div className="flex gap-1">
                          {(["upright", "flat"] as const).map((ori) => (
                            <button
                              key={ori}
                              type="button"
                              onClick={() => handleUpdateSelected({ orientation: ori })}
                              className={cx(
                                "rounded-full border px-2.5 py-0.5 font-mono text-[10px] capitalize",
                                (selectedItem.orientation ?? "upright") === ori
                                  ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                                  : "border-white/15 text-white/60",
                              )}
                            >
                              {ori}
                            </button>
                          ))}
                        </div>
                      </div>
                      {selectedItem.kind === "pc_case" && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[9px] uppercase text-white/50">
                            Panel & Zone
                          </span>
                          <div className="flex gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateSelected({
                                  panelLook:
                                    selectedItem.panelLook === "solid" ? "smoked_glass" : "solid",
                                })
                              }
                              className="rounded-full border border-white/15 px-2 py-0.5 font-mono text-[9px] text-white/80 hover:border-white/35"
                            >
                              {selectedItem.panelLook === "solid" ? "Solid" : "Glass"}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateSelected({
                                  placement:
                                    selectedItem.placement === "under_desk"
                                      ? "on_desk"
                                      : "under_desk",
                                })
                              }
                              className="rounded-full border border-white/15 px-2 py-0.5 font-mono text-[9px] text-white/80 hover:border-white/35"
                            >
                              {selectedItem.placement === "under_desk" ? "Under" : "On Desk"}
                            </button>
                          </div>
                        </div>
                      )}
                      {selectedItem.kind === "console" && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[9px] uppercase text-white/50">
                            Vents
                          </span>
                          <div className="flex gap-1">
                            {(["slots", "dots", "clean"] as const).map((v) => (
                              <button
                                key={v}
                                type="button"
                                onClick={() => handleUpdateSelected({ ventStyle: v })}
                                className={cx(
                                  "rounded-full border px-2 py-0.5 font-mono text-[9px] capitalize",
                                  (selectedItem.ventStyle ?? "slots") === v
                                    ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                                    : "border-white/15 text-white/60",
                                )}
                              >
                                {v}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                      {selectedItem.kind === "desk_shelf" && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[9px] uppercase text-white/50">
                            Shelf Style
                          </span>
                          <div className="flex gap-1">
                            {(
                              [
                                { id: "riser", label: "Riser" },
                                { id: "dual_tier", label: "Dual" },
                                { id: "cubby", label: "Cubby" },
                              ] as const
                            ).map((st) => (
                              <button
                                key={st.id}
                                type="button"
                                onClick={() => handleUpdateSelected({ shelfStyle: st.id })}
                                className={cx(
                                  "rounded-full border px-2 py-0.5 font-mono text-[9px]",
                                  (selectedItem.shelfStyle ?? "riser") === st.id
                                    ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                                    : "border-white/15 text-white/60",
                                )}
                              >
                                {st.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      {selectedItem.kind === "drawer_unit" && (
                        <>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[9px] uppercase text-white/50">
                              Drawer
                            </span>
                            <div className="flex gap-1">
                              {(
                                [
                                  { id: "3_drawer", label: "3-Drw" },
                                  { id: "2_drawer_file", label: "File" },
                                  { id: "under_tray", label: "Tray" },
                                ] as const
                              ).map((st) => (
                                <button
                                  key={st.id}
                                  type="button"
                                  onClick={() =>
                                    handleUpdateSelected({
                                      drawerStyle: st.id,
                                      heightCm: st.id === "under_tray" ? 10 : 62,
                                    })
                                  }
                                  className={cx(
                                    "rounded-full border px-2 py-0.5 font-mono text-[9px]",
                                    (selectedItem.drawerStyle ?? "3_drawer") === st.id
                                      ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                                      : "border-white/15 text-white/60",
                                  )}
                                >
                                  {st.label}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[9px] uppercase text-white/50">
                              Drawers
                            </span>
                            <button
                              type="button"
                              aria-pressed={Boolean(selectedItem.drawersOpen)}
                              onClick={() => {
                                const nextOpen = !selectedItem.drawersOpen;
                                handleUpdateSelected({ drawersOpen: nextOpen });
                                handleDragMotion();
                                triggerActionPopup(
                                  nextOpen ? "DRAWERS OPEN" : "DRAWERS CLOSED",
                                  "#38bdf8",
                                );
                              }}
                              className={cx(
                                "rounded-full border px-3 py-1 font-mono text-[10px] transition-colors",
                                selectedItem.drawersOpen
                                  ? "border-[#38bdf8] bg-[#38bdf8]/20 text-[#7dd3fc]"
                                  : "border-white/15 text-white/75 hover:border-white/30 hover:text-white",
                              )}
                            >
                              {selectedItem.drawersOpen ? "Close Drawers" : "Open Drawers"}
                            </button>
                          </div>
                        </>
                      )}
                      {selectedItem.kind === "side_extension" && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[9px] uppercase text-white/50">
                            Wing Type
                          </span>
                          <div className="flex gap-1">
                            {(
                              [
                                { id: "l_wing", label: "L-Wing" },
                                { id: "open_shelf", label: "Shelf" },
                                { id: "peg_frame", label: "Peg" },
                              ] as const
                            ).map((st) => (
                              <button
                                key={st.id}
                                type="button"
                                onClick={() => handleUpdateSelected({ extensionStyle: st.id })}
                                className={cx(
                                  "rounded-full border px-2 py-0.5 font-mono text-[9px]",
                                  (selectedItem.extensionStyle ?? "l_wing") === st.id
                                    ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                                    : "border-white/15 text-white/60",
                                )}
                              >
                                {st.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      {selectedItem.kind === "chair" && (
                        <>
                          <div className="flex flex-col gap-1">
                            <span className="font-mono text-[9px] uppercase text-white/50">
                              Chair Type
                            </span>
                            <div className="grid grid-cols-3 gap-1">
                              {(
                                [
                                  { id: "ergo", label: "Ergo" },
                                  { id: "gaming", label: "Gaming" },
                                  { id: "wooden", label: "Wood" },
                                  { id: "stool", label: "Stool" },
                                  { id: "accent", label: "Lounge" },
                                ] as const
                              ).map((st) => (
                                <button
                                  key={st.id}
                                  type="button"
                                  onClick={() =>
                                    handleUpdateSelected({
                                      chairStyle: st.id,
                                      chairBase:
                                        st.id === "wooden" || st.id === "accent"
                                          ? "wooden_legs"
                                          : "casters",
                                    })
                                  }
                                  className={cx(
                                    "rounded-full border px-2 py-0.5 font-mono text-[9px]",
                                    (selectedItem.chairStyle ?? "ergo") === st.id
                                      ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                                      : "border-white/15 text-white/60",
                                  )}
                                >
                                  {st.label}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[9px] uppercase text-white/50">
                              Base
                            </span>
                            <div className="flex gap-1">
                              {(
                                [
                                  { id: "casters", label: "Wheels" },
                                  { id: "sled", label: "Sled" },
                                  { id: "wooden_legs", label: "Wood" },
                                ] as const
                              ).map((b) => (
                                <button
                                  key={b.id}
                                  type="button"
                                  onClick={() => handleUpdateSelected({ chairBase: b.id })}
                                  className={cx(
                                    "rounded-full border px-2 py-0.5 font-mono text-[9px]",
                                    (selectedItem.chairBase ?? "casters") === b.id
                                      ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                                      : "border-white/15 text-white/60",
                                  )}
                                >
                                  {b.label}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[9px] uppercase text-white/50">
                              Extras
                            </span>
                            <div className="flex gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateSelected({
                                    chairArmrests: !(selectedItem.chairArmrests ?? true),
                                  })
                                }
                                className={cx(
                                  "rounded-full border px-2 py-0.5 font-mono text-[9px]",
                                  (selectedItem.chairArmrests ?? true)
                                    ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                                    : "border-white/15 text-white/60",
                                )}
                              >
                                Arms
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateSelected({
                                    chairHeadrest: !(selectedItem.chairHeadrest ?? true),
                                  })
                                }
                                className={cx(
                                  "rounded-full border px-2 py-0.5 font-mono text-[9px]",
                                  (selectedItem.chairHeadrest ?? true)
                                    ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                                    : "border-white/15 text-white/60",
                                )}
                              >
                                Headrest
                              </button>
                            </div>
                          </div>
                        </>
                      )}

                  {/* Phone Mods: Flip, Camera Count, Screen Toggle & Wallpaper Accent */}
                  {selectedItem.kind === "phone" && (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[9px] uppercase text-white/50">
                          Placement
                        </span>
                        <div className="flex gap-1">
                          {(
                            [
                              { faceUp: false, label: "Face Down" },
                              { faceUp: true, label: "Face Up" },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.label}
                              type="button"
                              onClick={() => handleUpdateSelected({ phoneFaceUp: opt.faceUp })}
                              className={cx(
                                "rounded-full border px-2 py-0.5 font-mono text-[9px]",
                                (selectedItem.phoneFaceUp ?? false) === opt.faceUp
                                  ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                                  : "border-white/15 text-white/60",
                              )}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[9px] uppercase text-white/50">
                          Cameras
                        </span>
                        <div className="flex gap-1">
                          {([1, 2, 3] as const).map((cnt) => (
                            <button
                              key={cnt}
                              type="button"
                              onClick={() => handleUpdateSelected({ phoneCameraCount: cnt })}
                              className={cx(
                                "rounded-full border px-2 py-0.5 font-mono text-[9px]",
                                (selectedItem.phoneCameraCount ?? 3) === cnt
                                  ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                                  : "border-white/15 text-white/60",
                              )}
                            >
                              {cnt} Lens
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[9px] uppercase text-white/50">
                          Screen
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateSelected({
                                screenMode:
                                  selectedItem.screenMode === "off" ? "animated" : "off",
                                phoneFaceUp:
                                  selectedItem.screenMode === "off"
                                    ? true
                                    : selectedItem.phoneFaceUp,
                              })
                            }
                            className={cx(
                              "rounded-full border px-2 py-0.5 font-mono text-[9px]",
                              selectedItem.screenMode !== "off"
                                ? "border-[#5ec79a]/60 bg-[#5ec79a]/20 text-[#5ec79a]"
                                : "border-white/15 text-white/60",
                            )}
                          >
                            {selectedItem.screenMode === "off" ? "OFF" : "ON"}
                          </button>
                          <input
                            type="color"
                            aria-label="Phone screen glow color"
                            value={selectedItem.screenColor ?? "#38bdf8"}
                            onChange={(e) =>
                              handleUpdateSelected({ screenColor: e.target.value })
                            }
                            className="size-4 cursor-pointer rounded border border-white/20 bg-transparent p-0"
                          />
                        </div>
                      </div>
                    </>
                  )}

                  {/* Mug Mods: Vessel Type, Drink, Fill Level Scale & Ceramic Color */}
                  {selectedItem.kind === "mug" && (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[9px] uppercase text-white/50">
                          Mug Type
                        </span>
                        <div className="flex flex-wrap justify-end gap-1">
                          {(
                            [
                              { id: "classic", label: "Classic" },
                              { id: "barrel", label: "Barrel" },
                              { id: "travel", label: "Travel" },
                              { id: "espresso", label: "Espresso" },
                            ] as const
                          ).map((st) => (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => handleUpdateSelected({ mugStyle: st.id })}
                              className={cx(
                                "rounded-full border px-2 py-0.5 font-mono text-[9px]",
                                (selectedItem.mugStyle ?? "classic") === st.id
                                  ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                                  : "border-white/15 text-white/60",
                              )}
                            >
                              {st.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[9px] uppercase text-white/50">
                          Drink
                        </span>
                        <div className="flex flex-wrap justify-end gap-1">
                          {(
                            [
                              { id: "coffee", label: "Coffee" },
                              { id: "matcha", label: "Matcha" },
                              { id: "tea", label: "Tea" },
                              { id: "cocoa", label: "Cocoa" },
                              { id: "iced", label: "Iced" },
                              { id: "water", label: "Water" },
                            ] as const
                          ).map((dr) => (
                            <button
                              key={dr.id}
                              type="button"
                              onClick={() => handleUpdateSelected({ mugDrink: dr.id })}
                              className={cx(
                                "rounded-full border px-2 py-0.5 font-mono text-[9px]",
                                (selectedItem.mugDrink ?? "coffee") === dr.id
                                  ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                                  : "border-white/15 text-white/60",
                              )}
                            >
                              {dr.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center justify-between font-mono text-[9px] text-white/65">
                          <span className="uppercase text-white/50">Fill Level</span>
                          <span className="tabular-nums text-white">
                            {selectedItem.mugFillPct ?? 78}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={2}
                          value={selectedItem.mugFillPct ?? 78}
                          onChange={(e) =>
                            handleUpdateSelected({ mugFillPct: Number(e.target.value) })
                          }
                          className="h-1.5 w-full cursor-pointer accent-[#e58f3c]"
                        />
                      </div>
                    </>
                  )}

                  {/* Pen / Pencil / Stylus Mods */}
                  {selectedItem.kind === "pen" && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[9px] uppercase text-white/50">
                        Type
                      </span>
                      <div className="flex gap-1">
                        {(
                          [
                            { id: "pen", label: "Pen" },
                            { id: "pencil", label: "Pencil" },
                            { id: "stylus", label: "Stylus" },
                          ] as const
                        ).map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() =>
                              handleUpdateSelected({
                                penStyle: st.id,
                                finishColor:
                                  st.id === "pencil"
                                    ? "#eab308"
                                    : st.id === "stylus"
                                      ? "#e2e8f0"
                                      : "#c9a36b",
                              })
                            }
                            className={cx(
                              "rounded-full border px-2 py-0.5 font-mono text-[9px]",
                              (selectedItem.penStyle ?? "pen") === st.id
                                ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                                : "border-white/15 text-white/60",
                            )}
                          >
                            {st.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Keyboard Wrist Rest */}
                  {selectedItem.kind === "keyboard" && (
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateSelected({ wristRest: !selectedItem.wristRest })
                      }
                      className={cx(
                        "spring-pill inline-flex w-full items-center justify-between rounded-xl border px-3 py-1.5 font-mono text-[10px]",
                        selectedItem.wristRest
                          ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                          : "border-white/15 bg-white/5 text-white/60",
                      )}
                    >
                      <span>Wrist Rest (+7 cm depth)</span>
                      <span>{selectedItem.wristRest ? "ON" : "OFF"}</span>
                    </button>
                  )}

                  {/* Speaker Pair Toggle */}
                  {selectedItem.kind === "speaker" && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[9px] uppercase text-white/50">
                        Setup
                      </span>
                      <div className="flex gap-1">
                        {[
                          { v: false, label: "Single" },
                          { v: true, label: "Pair" },
                        ].map((opt) => (
                          <button
                            key={opt.label}
                            type="button"
                            onClick={() => handleUpdateSelected({ speakerPair: opt.v })}
                            className={cx(
                              "rounded-full border px-2.5 py-0.5 font-mono text-[10px]",
                              Boolean(selectedItem.speakerPair) === opt.v
                                ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                                : "border-white/15 text-white/60",
                            )}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Headphone Stand Style */}
                  {selectedItem.kind === "headphone_stand" && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[9px] uppercase text-white/50">
                        Cradle
                      </span>
                      <div className="flex gap-1">
                        {[
                          { id: "u_arch", label: "U-Arch" },
                          { id: "post", label: "Post" },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              handleUpdateSelected({
                                standStyle: opt.id as "u_arch" | "post",
                              })
                            }
                            className={cx(
                              "rounded-full border px-2.5 py-0.5 font-mono text-[10px]",
                              (selectedItem.standStyle ?? "u_arch") === opt.id
                                ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                                : "border-white/15 text-white/60",
                            )}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Notebook Lightweight Note */}
                  {selectedItem.kind === "notebook" && (
                    <div className="flex flex-col gap-1.5 rounded-xl border border-white/10 bg-black/25 p-2.5">
                      <span className="font-mono text-[9px] uppercase text-white/50">
                        Cover Note
                      </span>
                      <input
                        type="text"
                        maxLength={22}
                        placeholder="Short title"
                        value={selectedItem.noteTitle ?? ""}
                        onChange={(e) => handleUpdateSelected({ noteTitle: e.target.value })}
                        className="rounded-lg border border-white/15 bg-black/40 px-2 py-1 text-xs text-white"
                      />
                      <input
                        type="text"
                        maxLength={48}
                        placeholder="1–2 line reminder"
                        value={selectedItem.noteBody ?? ""}
                        onChange={(e) => handleUpdateSelected({ noteBody: e.target.value })}
                        className="rounded-lg border border-white/15 bg-black/40 px-2 py-1 text-[11px] text-white/80"
                      />
                    </div>
                  )}

                  {/* Generic Finish Color & Surface Texture */}
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="font-mono text-[9px] uppercase text-white/50">Finish</span>
                    <div className="flex items-center gap-1.5">
                      {HARDWARE_FINISHES.map((fin) => (
                        <button
                          key={fin.id}
                          type="button"
                          title={fin.label}
                          onClick={() => handleUpdateSelected({ finishColor: fin.hex })}
                          className={cx(
                            "size-4 rounded-full border",
                            selectedItem.finishColor === fin.hex
                              ? "scale-110 border-white"
                              : "border-white/25 opacity-80",
                          )}
                          style={{ backgroundColor: fin.hex }}
                        />
                      ))}
                      <input
                        type="color"
                        aria-label="Custom finish color"
                        title="Custom color"
                        value={selectedItem.finishColor ?? "#2a2f38"}
                        onChange={(e) => handleUpdateSelected({ finishColor: e.target.value })}
                        className="size-4 cursor-pointer rounded-full border border-white/20 bg-transparent p-0"
                      />
                    </div>
                  </div>

                  {(selectedItem.kind === "console" || selectedItem.kind === "speaker") && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[9px] uppercase text-white/50">
                        Texture
                      </span>
                      <div className="flex gap-1">
                        {(["matte", "gloss", "soft_touch"] as SurfaceFinishStyle[]).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => handleUpdateSelected({ finishStyle: st })}
                            className={cx(
                              "rounded-full border px-2 py-0.5 font-mono text-[9px]",
                              (selectedItem.finishStyle ?? "matte") === st
                                ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                                : "border-white/10 text-white/60",
                            )}
                          >
                            {st === "soft_touch" ? "Soft" : st}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {(selectedItem.kind === "pc_case" || selectedItem.kind === "console") && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[9px] uppercase text-white/50">
                        Accent LED
                      </span>
                      <div className="flex items-center gap-1.5">
                        {ACCENT_GLOW_OPTIONS.map((g) => (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => handleUpdateSelected({ accentColor: g.hex })}
                            className={cx(
                              "size-4 rounded-full border",
                              selectedItem.accentColor === g.hex
                                ? "scale-110 border-white"
                                : "border-white/25 opacity-80",
                            )}
                            style={{ backgroundColor: g.hex }}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {inspectorTab === "mark" && MARKABLE_KINDS.has(selectedItem.kind) && (
                <div className="flex flex-col gap-2.5">
                  <div>
                    <span className="font-mono text-[9px] uppercase text-white/50">
                      Original Mark / Initials
                    </span>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {LID_MARK_OPTIONS.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() =>
                            handleUpdateSelected({ markShape: m.id as LidMarkKind })
                          }
                          className={cx(
                            "rounded-full border px-2 py-0.5 font-mono text-[9px] transition-colors",
                            (selectedItem.markShape ?? "none") === m.id
                              ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                              : "border-white/10 text-white/60 hover:text-white",
                          )}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                    {selectedItem.markShape === "initials" && (
                      <input
                        type="text"
                        maxLength={4}
                        placeholder="Initials (e.g. DS)"
                        value={selectedItem.markInitials ?? ""}
                        onChange={(e) => handleUpdateSelected({ markInitials: e.target.value })}
                        className="mt-1.5 w-full rounded-lg border border-white/15 bg-black/40 px-2 py-1 font-mono text-[11px] uppercase text-white"
                      />
                    )}

                    {(selectedItem.markShape ?? "none") !== "none" && (
                      <div className="mt-2">
                        <span className="mb-1 block font-mono text-[8px] uppercase tracking-wider text-white/45">Mark color</span>
                        <div className="flex flex-wrap gap-1.5">
                          {MARK_COLOR_OPTIONS.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              title={c.label}
                              onClick={() => handleUpdateSelected({ markColor: c.hex })}
                              className={cx(
                                "size-5 rounded-full border transition-transform hover:scale-110",
                                (selectedItem.markColor ?? "#eef2f7") === c.hex ? "border-white ring-1 ring-[#e58f3c]" : "border-white/20",
                              )}
                              style={{ backgroundColor: c.hex }}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {(selectedItem.markShape ?? "none") !== "none" && (
                    <div className="flex flex-col gap-2 rounded-xl border border-white/10 bg-black/25 p-2.5">
                      <label className="flex items-center justify-between gap-2 font-mono text-[9px] uppercase text-white/60">
                        <span>Size</span>
                        <input
                          type="range"
                          min={0.3}
                          max={1.3}
                          step={0.05}
                          value={selectedItem.markSize ?? 0.7}
                          onChange={(e) =>
                            handleUpdateSelected({ markSize: Number(e.target.value) })
                          }
                          className="w-28 accent-[#e58f3c]"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-2 font-mono text-[9px] uppercase text-white/60">
                        <span>Opacity</span>
                        <input
                          type="range"
                          min={0.15}
                          max={1}
                          step={0.05}
                          value={selectedItem.markOpacity ?? 0.85}
                          onChange={(e) =>
                            handleUpdateSelected({ markOpacity: Number(e.target.value) })
                          }
                          className="w-28 accent-[#e58f3c]"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-2 font-mono text-[9px] uppercase text-white/60">
                        <span>Pos X</span>
                        <input
                          type="range"
                          min={-0.25}
                          max={0.25}
                          step={0.02}
                          value={selectedItem.markOffsetX ?? 0}
                          onChange={(e) =>
                            handleUpdateSelected({ markOffsetX: Number(e.target.value) })
                          }
                          className="w-28 accent-[#e58f3c]"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-2 font-mono text-[9px] uppercase text-white/60">
                        <span>Pos Y</span>
                        <input
                          type="range"
                          min={-0.25}
                          max={0.25}
                          step={0.02}
                          value={selectedItem.markOffsetY ?? 0}
                          onChange={(e) =>
                            handleUpdateSelected({ markOffsetY: Number(e.target.value) })
                          }
                          className="w-28 accent-[#e58f3c]"
                        />
                      </label>
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p
                    className={cx(
                      "font-mono text-[10px] uppercase tracking-[0.14em]",
                      desk.locked ? "text-[#4ade80]" : "text-white/50",
                    )}
                  >
                    Desk Dimensions · {desk.locked ? "Locked" : "Drag Green Arrows"}
                  </p>
                  <h2 className="text-sm font-semibold text-white">{desk.label}</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setDesk((d) => ({ ...d, locked: !d.locked }))}
                  aria-label={desk.locked ? "Unlock desk position" : "Lock desk position"}
                  title={desk.locked ? "Unlock desk position" : "Lock desk position"}
                  className={cx(
                    "rounded-full p-1.5 transition-colors",
                    desk.locked
                      ? "bg-[#22c55e]/20 text-[#4ade80] hover:bg-[#22c55e]/30"
                      : "text-white/50 hover:bg-white/10 hover:text-white",
                  )}
                >
                  {desk.locked ? <Lock className="size-3.5" /> : <Unlock className="size-3.5" />}
                </button>
              </div>
              {desk.locked && (
                <div className="flex items-center justify-between rounded-xl border border-[#22c55e]/45 bg-[#22c55e]/15 px-2.5 py-1.5 text-[11px] text-[#4ade80]">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px]">
                    <Lock className="size-3" /> Desk locked
                  </span>
                  <button
                    type="button"
                    onClick={() => setDesk((d) => ({ ...d, locked: false }))}
                    className="font-mono text-[10px] underline hover:text-white"
                  >
                    Unlock
                  </button>
                </div>
              )}
              <div className="flex flex-col gap-1.5">
                {DESK_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      setDesk((d) => ({
                        ...preset,
                        xCm: d.xCm,
                        zCm: d.zCm,
                        rotationDeg: d.rotationDeg,
                      }))
                    }
                    className={cx(
                      "rounded-xl border px-2.5 py-1.5 text-left font-mono text-[11px] transition-colors",
                      desk.id === preset.id
                        ? "border-[#e58f3c] bg-[#e58f3c]/15 text-white"
                        : "border-white/10 text-white/65 hover:border-white/25 hover:text-white",
                    )}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1.5 pt-1">
                <StepperNumberInput
                  label={`W · ${unit}`}
                  value={cmToDisplay(desk.widthCm, unit)}
                  min={cmToDisplay(60, unit)}
                  max={cmToDisplay(300, unit)}
                  step={unit === "in" ? 1 : 5}
                  onChange={(v) => {
                    const nextW = displayToCm(v, unit);
                    setDesk((d) => ({
                      ...d,
                      id: "custom",
                      label: `Custom · ${formatLen(nextW, unit, false)}×${formatLen(d.depthCm, unit)}`,
                      widthCm: nextW,
                    }));
                  }}
                />
                <StepperNumberInput
                  label={`D · ${unit}`}
                  value={cmToDisplay(desk.depthCm, unit)}
                  min={cmToDisplay(40, unit)}
                  max={cmToDisplay(150, unit)}
                  step={unit === "in" ? 1 : 5}
                  onChange={(v) => {
                    const nextD = displayToCm(v, unit);
                    setDesk((d) => ({
                      ...d,
                      id: "custom",
                      label: `Custom · ${formatLen(d.widthCm, unit, false)}×${formatLen(nextD, unit)}`,
                      depthCm: nextD,
                    }));
                  }}
                />
                <StepperNumberInput
                  label="Angle°"
                  value={desk.rotationDeg}
                  min={-180}
                  max={180}
                  step={5}
                  onChange={(v) => setDesk((d) => ({ ...d, rotationDeg: v }))}
                />
              </div>
              {(desk.xCm !== 0 || desk.zCm !== 0 || desk.rotationDeg !== 0) && (
                <button
                  type="button"
                  onClick={() => setDesk((d) => ({ ...d, xCm: 0, zCm: 0, rotationDeg: 0 }))}
                  className="rounded-full border border-white/15 py-1 font-mono text-[10px] text-white/75 hover:border-white/30 hover:text-white"
                >
                  Center Desk in Room
                </button>
              )}
              <div className="flex items-center gap-1.5 pt-1">
                {(
                  [
                    { id: "walnut", label: "Walnut" },
                    { id: "matte_black", label: "Obsidian" },
                    { id: "birch", label: "Birch" },
                  ] as const
                ).map((mat) => (
                  <button
                    key={mat.id}
                    type="button"
                    onClick={() => setDesk((d) => ({ ...d, material: mat.id }))}
                    className={cx(
                      "flex-1 rounded-full border py-1 font-mono text-[10px] transition-colors",
                      desk.material === mat.id
                        ? "border-[#e58f3c] bg-[#e58f3c]/15 text-white"
                        : "border-white/15 text-white/60 hover:text-white",
                    )}
                  >
                    {mat.label}
                  </button>
                ))}
              </div>
            </>
          )}
        </aside>
        )}

        {/* Mobile Collapsible Bottom-Sheet Inspector (only appears when an item is tapped) */}
        {selectedItem && (
          <div
            className={cx(
              panelSurface,
              "pointer-events-auto absolute inset-x-2.5 bottom-16 z-20 flex flex-col gap-2 rounded-2xl p-2.5 sm:hidden",
            )}
          >
            <div className="flex items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={() => setMobileSheetExpanded((v) => !v)}
                className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
              >
                {mobileSheetExpanded ? (
                  <ChevronDown className="size-3.5 shrink-0 text-[#e58f3c]" />
                ) : (
                  <ChevronUp className="size-3.5 shrink-0 text-[#e58f3c]" />
                )}
                <div className="min-w-0">
                  <h3 className="truncate text-xs font-semibold text-white">{selectedItem.label}</h3>
                  <span className="block truncate font-mono text-[9px] text-white/50">
                    {formatDims(selectedItem.widthCm, selectedItem.depthCm, selectedItem.heightCm, unit)}
                  </span>
                </div>
              </button>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleUpdateSelected({ locked: !selectedItem.locked })}
                  className={cx(
                    "rounded-full border p-1.5",
                    selectedItem.locked
                      ? "border-[#22c55e] bg-[#22c55e]/20 text-[#4ade80]"
                      : "border-white/15 bg-white/5 text-white",
                  )}
                  aria-label={selectedItem.locked ? "Unlock item position" : "Lock item position"}
                >
                  {selectedItem.locked ? (
                    <Lock className="size-3" />
                  ) : (
                    <Unlock className="size-3" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleRotateSelected}
                  className="rounded-full border border-white/15 bg-white/5 p-1.5 text-white"
                  aria-label="Rotate 90 degrees"
                >
                  <RotateCw className="size-3" />
                </button>
                <button
                  type="button"
                  onClick={handleDeleteSelected}
                  className="rounded-full border border-white/15 bg-white/5 p-1.5 text-[#eb7366]"
                  aria-label="Remove item"
                >
                  <Trash2 className="size-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="rounded-full border border-white/15 bg-white/5 p-1.5 text-white/70"
                  aria-label="Close item sheet"
                >
                  <X className="size-3" />
                </button>
              </div>
            </div>

            {mobileSheetExpanded && (
              <div className="flex flex-col gap-2 border-t border-white/10 pt-2">
                <div className="grid grid-cols-4 gap-1">
                  <StepperNumberInput
                    label={`W·${unit}`}
                    value={cmToDisplay(selectedItem.widthCm, unit)}
                    min={cmToDisplay(0.4, unit)}
                    max={cmToDisplay(300, unit)}
                    step={unit === "in" ? 0.5 : 1}
                    onChange={(v) => handleUpdateSelected({ widthCm: displayToCm(v, unit) })}
                  />
                  <StepperNumberInput
                    label={`D·${unit}`}
                    value={cmToDisplay(selectedItem.depthCm, unit)}
                    min={cmToDisplay(0.4, unit)}
                    max={cmToDisplay(300, unit)}
                    step={unit === "in" ? 0.5 : 1}
                    onChange={(v) => handleUpdateSelected({ depthCm: displayToCm(v, unit) })}
                  />
                  <StepperNumberInput
                    label={`H·${unit}`}
                    value={cmToDisplay(selectedItem.heightCm, unit)}
                    min={cmToDisplay(0.4, unit)}
                    max={cmToDisplay(300, unit)}
                    step={unit === "in" ? 0.5 : 1}
                    onChange={(v) => handleUpdateSelected({ heightCm: displayToCm(v, unit) })}
                  />
                  <StepperNumberInput
                    label="Tilt°"
                    value={selectedItem.rotationDeg}
                    min={-180}
                    max={180}
                    step={5}
                    onChange={handleSetTiltDeg}
                  />
                </div>
                <p className="font-mono text-[10px] leading-snug text-white/70">{typedPurpose}</p>
              </div>
            )}
          </div>
        )}

        {/* ⌘K Command Palette */}
        {paletteOpen && (
          <div
            onClick={() => setPaletteOpen(false)}
            className="pointer-events-auto fixed inset-0 z-50 flex items-start justify-center bg-black/60 px-4 pt-24 backdrop-blur-xs"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={cx(panelSurface, "w-full max-w-md overflow-hidden rounded-2xl p-3")}
            >
              <input
                type="text"
                autoFocus
                value={paletteQuery}
                onChange={(e) => setPaletteQuery(e.target.value)}
                placeholder="Add item or switch desk size..."
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder:text-white/40 focus:outline-none"
              />
              <div className="mt-2.5 flex max-h-64 flex-col gap-1 overflow-y-auto">
                {ITEM_TEMPLATES.filter((t) =>
                  t.label.toLowerCase().includes(paletteQuery.toLowerCase()),
                ).map((tpl) => (
                  <button
                    key={tpl.kind}
                    type="button"
                    onClick={() => {
                      handleAddItem(tpl.kind);
                      setPaletteOpen(false);
                      setPaletteQuery("");
                    }}
                    className="flex items-center justify-between rounded-lg px-3 py-2 text-left text-xs text-white hover:bg-white/10"
                  >
                    <span>+ Add {tpl.label}</span>
                    <span className="font-mono text-[10px] text-white/50">
                      {tpl.widthCm}×{tpl.depthCm} cm
                    </span>
                  </button>
                ))}
                {DESK_PRESETS.filter((p) =>
                  p.label.toLowerCase().includes(paletteQuery.toLowerCase()),
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setDesk((d) => ({
                        ...preset,
                        xCm: d.xCm,
                        zCm: d.zCm,
                        rotationDeg: d.rotationDeg,
                      }));
                      setPaletteOpen(false);
                      setPaletteQuery("");
                    }}
                    className="flex items-center justify-between rounded-lg px-3 py-2 text-left text-xs text-white/75 hover:bg-white/10 hover:text-white"
                  >
                    <span>Desk: {preset.label}</span>
                    <span className="font-mono text-[10px] text-[#e58f3c]">Preset</span>
                  </button>
                ))}
                {LAYOUT_TEMPLATES.filter((t) =>
                  `${t.name} ${t.tagline}`.toLowerCase().includes(paletteQuery.toLowerCase()),
                ).map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      handleApplyTemplate(tpl);
                      setPaletteOpen(false);
                      setPaletteQuery("");
                    }}
                    className="flex items-center justify-between rounded-lg px-3 py-2 text-left text-xs text-white/85 hover:bg-white/10"
                  >
                    <span>Template: {tpl.name}</span>
                    <span className="font-mono text-[10px] text-[#5ec79a]">Example</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Interactive 5-Step Guided Tour Floating Bar */}
        {tourStep !== null && GUIDED_TOUR_STEPS[tourStep] && (
          <div className="pointer-events-none fixed inset-x-0 top-16 z-40 flex justify-center px-3">
            <div
              className={cx(
                panelSurface,
                "pointer-events-auto flex w-full max-w-md flex-col gap-2 rounded-2xl p-3.5 shadow-2xl",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#5ec79a]">
                  {GUIDED_TOUR_STEPS[tourStep]!.title}
                </span>
                <button
                  type="button"
                  onClick={() => goToTourStep(null)}
                  className="font-mono text-[10px] text-white/55 hover:text-white"
                >
                  Skip Tour
                </button>
              </div>
              <p className="min-h-[2.4rem] text-xs leading-relaxed text-white/85">
                {typedTourBody || GUIDED_TOUR_STEPS[tourStep]!.body}
              </p>
              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center gap-1">
                  {GUIDED_TOUR_STEPS.map((_, idx) => (
                    <span
                      key={idx}
                      className={cx(
                        "h-1.5 rounded-full transition-all",
                        idx === tourStep ? "w-5 bg-[#5ec79a]" : "w-1.5 bg-white/25",
                      )}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-1.5">
                  {tourStep > 0 && (
                    <button
                      type="button"
                      onClick={() => goToTourStep(tourStep - 1)}
                      className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 font-mono text-[10px] text-white/80 hover:text-white"
                    >
                      Back
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      tourStep < GUIDED_TOUR_STEPS.length - 1
                        ? goToTourStep(tourStep + 1)
                        : goToTourStep(null)
                    }
                    className="spring-pill rounded-lg bg-[#5ec79a] px-3 py-1 font-mono text-[10px] font-semibold text-[#090b0e]"
                  >
                    {tourStep < GUIDED_TOUR_STEPS.length - 1 ? "Next Step →" : "Done"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* "Will It Fit?" 1 cm Grid Solver Modal */}
        {fitCheckOpen && (
          <div className="pointer-events-none fixed inset-x-0 top-16 z-40 flex justify-center px-3 sm:justify-end sm:px-5">
            <div
              className={cx(
                panelSurface,
                "pointer-events-auto w-full max-w-sm rounded-2xl p-3.5 shadow-2xl",
              )}
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <div>
                  <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-[#5ec79a]">
                    1 cm Grid Fit Solver
                  </p>
                  <h3 className="text-sm font-semibold text-white">Will It Fit on This Desk?</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setFitCheckOpen(false)}
                  className="rounded-full p-1 text-white/60 hover:bg-white/10 hover:text-white"
                  aria-label="Close fit check"
                >
                  <X className="size-4" />
                </button>
              </div>

              <div className="mt-2.5 flex flex-wrap gap-1">
                {(
                  [
                    { label: '27" Monitor', kind: "monitor" as const, w: 61, d: 21, h: 44 },
                    { label: '34" UW', kind: "monitor" as const, w: 81, d: 24, h: 46 },
                    { label: "PC Case", kind: "pc_case" as const, w: 23, d: 46, h: 47 },
                    { label: "Studio Spk", kind: "speaker" as const, w: 14, d: 18, h: 24 },
                    { label: "Audio Hub", kind: "audio_interface" as const, w: 18, d: 12, h: 5 },
                    { label: "Printer/Shelf", kind: "desk_shelf" as const, w: 46, d: 36, h: 22 },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setFitQueryLabel(preset.label);
                      setFitQueryKind(preset.kind);
                      setFitQueryW(preset.w);
                      setFitQueryD(preset.d);
                      setFitQueryH(preset.h);
                    }}
                    className={cx(
                      "rounded-lg border px-2 py-1 font-mono text-[10px] transition-colors",
                      fitQueryLabel === preset.label
                        ? "border-[#5ec79a]/60 bg-[#5ec79a]/20 text-white"
                        : "border-white/10 bg-black/25 text-white/65 hover:text-white",
                    )}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="mt-2.5 grid grid-cols-3 gap-2">
                <StepperNumberInput
                  label={`W · ${unit}`}
                  value={cmToDisplay(fitQueryW, unit)}
                  min={cmToDisplay(4, unit)}
                  max={cmToDisplay(240, unit)}
                  step={unit === "in" ? 0.5 : 1}
                  onChange={(v) => setFitQueryW(displayToCm(v, unit))}
                />
                <StepperNumberInput
                  label={`D · ${unit}`}
                  value={cmToDisplay(fitQueryD, unit)}
                  min={cmToDisplay(4, unit)}
                  max={cmToDisplay(180, unit)}
                  step={unit === "in" ? 0.5 : 1}
                  onChange={(v) => setFitQueryD(displayToCm(v, unit))}
                />
                <StepperNumberInput
                  label={`H · ${unit}`}
                  value={cmToDisplay(fitQueryH, unit)}
                  min={cmToDisplay(2, unit)}
                  max={cmToDisplay(120, unit)}
                  step={unit === "in" ? 0.5 : 1}
                  onChange={(v) => setFitQueryH(displayToCm(v, unit))}
                />
              </div>

              {fitSolverResult && (
                <div
                  className={cx(
                    "mt-3 rounded-xl border p-2.5 text-xs",
                    fitSolverResult.fits
                      ? "border-[#5ec79a]/40 bg-[#5ec79a]/12 text-[#86efac]"
                      : "border-[#eb7366]/40 bg-[#eb7366]/12 text-[#fca5a5]",
                  )}
                >
                  <p className="font-medium leading-snug">{fitSolverResult.verdict}</p>
                  {fitSolverResult.fits && (
                    <p className="mt-1 font-mono text-[10px] text-white/65">
                      {fitSolverResult.validSpotCount} valid 1 cm placements scanned. Translucent green ghost preview shown in 3D.
                    </p>
                  )}
                </div>
              )}

              <div className="mt-3 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setFitCheckOpen(false)}
                  className="rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 font-mono text-[11px] text-white/75 hover:text-white"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={!fitSolverResult?.fits}
                  onClick={handlePlaceBestFit}
                  className="spring-pill rounded-xl bg-[#5ec79a] px-3.5 py-1.5 font-mono text-[11px] font-semibold text-[#090b0e] disabled:opacity-35"
                >
                  Place Best Spot
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Local Feedback Modal (no login, anonymous/custom name, 2-day name expiry) */}
        {feedbackOpen && (
          <div
            onClick={() => setFeedbackOpen(false)}
            className="pointer-events-auto fixed inset-0 z-50 flex items-start justify-center bg-black/60 px-4 pt-24 backdrop-blur-xs"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className={cx(panelSurface, "w-full max-w-md overflow-hidden rounded-2xl p-3")}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-white/50">
                  Feedback · DeskSpace
                </span>
                <button type="button" onClick={() => setFeedbackOpen(false)} className="rounded-full p-1 text-white/60 hover:bg-white/10 hover:text-white" aria-label="Close feedback">
                  ✕
                </button>
              </div>
              <p className="mt-2 text-[10px] text-white/55">
                Local-only · no login required · your chosen name holds for 2 days.
              </p>
              <input
                type="text"
                value={feedbackName}
                onChange={(e) => setFeedbackName(e.target.value)}
                placeholder="Anonymous"
                maxLength={24}
                className="mt-2 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white placeholder:text-white/40 focus:outline-none"
              />
              <textarea
                value={feedbackMsg}
                onChange={(e) => setFeedbackMsg(e.target.value)}
                placeholder="What should DeskSpace do better?"
                maxLength={280}
                rows={3}
                className="mt-2 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white placeholder:text-white/40 focus:outline-none"
              />
              <button
                type="button"
                onClick={submitFeedback}
                className="mt-3 w-full rounded-xl border border-[#e58f3c]/60 bg-[#e58f3c]/15 py-2 font-mono text-[10px] tracking-[0.14em] text-[#e58f3c] hover:bg-[#e58f3c]/25"
              >
                SEND FEEDBACK
              </button>
              {feedbackItems.length > 0 && (
                <div className="mt-3 max-h-40 flex flex-col gap-1 overflow-y-auto">
                  {feedbackItems.slice(0, 10).map((f) => (
                    <div key={f.id} className="rounded-lg border border-white/10 bg-black/25 px-2.5 py-2">
                      <p className="text-[10px] text-white/80">{f.message}</p>
                      <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.12em] text-white/40">
                        {f.name} · {new Date(f.at).toLocaleDateString()}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Draggable + Retractable Dual-Styled Component Dock (Studio Glass vs. Toon Tactile) */}
        <div
          style={{
            transform: `translate3d(${dockOffset.x}px, ${dockOffset.y}px, 0)`,
          }}
          className="pointer-events-none absolute inset-x-0 bottom-2.5 z-20 flex flex-col items-center gap-1.5 px-2.5 sm:bottom-3.5 sm:gap-2 sm:px-4"
        >
          {dockOpen ? (
            <div
              className={cx(
                panelSurface,
                "pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl p-1.5 transition-all duration-200 sm:gap-1.5 sm:p-2",
              )}
            >
              <div
                onPointerDown={onDockDragStart}
                onPointerMove={onDockDragMove}
                onPointerUp={onDockDragEnd}
                onPointerCancel={onDockDragEnd}
                title="Drag dock anywhere"
                className="flex shrink-0 cursor-grab items-center px-1 text-white/40 hover:text-white/80 active:cursor-grabbing"
              >
                <GripVertical className="size-4" />
              </div>

              {ITEM_TEMPLATES.map((tpl) => {
                const Icon = KIND_ICONS[tpl.kind] ?? Box;
                return (
                  <button
                    key={tpl.kind}
                    type="button"
                    onClick={() => {
                      handleAddItem(tpl.kind);
                      handleDragMotion();
                    }}
                    className={cx(
                      "group flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1 text-left transition-all sm:gap-2 sm:rounded-xl sm:px-2.5 sm:py-1.5",
                      renderStyle === "toon"
                        ? "border-2 border-[#080a0f] bg-[#212d42] shadow-[0_3px_0_#080a0f] hover:-translate-y-0.5 hover:bg-[#2a3852] active:translate-y-[2px] active:shadow-none"
                        : "border border-white/10 bg-white/[0.04] hover:-translate-y-0.5 hover:border-white/25 hover:bg-white/[0.09]",
                    )}
                  >
                    <span
                      className={cx(
                        "flex size-5 shrink-0 items-center justify-center rounded-md sm:size-7 sm:rounded-lg",
                        renderStyle === "toon"
                          ? "border border-[#080a0f] bg-[#38bdf8]/20 text-[#7dd3fc]"
                          : "bg-white/[0.07] text-[#e58f3c] group-hover:bg-[#e58f3c]/15",
                      )}
                    >
                      <Icon className="size-3 sm:size-3.5" />
                    </span>
                    <span className="flex flex-col leading-tight">
                      <span className="whitespace-nowrap text-[10px] font-semibold text-white sm:text-[11px]">{tpl.label}</span>
                      <span className="hidden font-mono text-[9px] tabular-nums text-white/50 sm:block">
                        {tpl.widthCm}×{tpl.depthCm} cm
                      </span>
                    </span>
                  </button>
                );
              })}

              {dockMoved && (
                <button
                  type="button"
                  onClick={() => setDockOffset({ x: 0, y: 0 })}
                  title="Snap dock back to bottom"
                  className="spring-pill ml-1 inline-flex shrink-0 items-center gap-1 rounded-xl border border-white/15 bg-white/10 px-2.5 py-2 font-mono text-[10px] text-white"
                >
                  <LocateFixed className="size-3 text-[#e58f3c]" />
                  <span>Snap</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setDockOpen(false)}
                aria-label="Retract item dock"
                title="Hide dock"
                className="spring-pill ml-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white/70 hover:bg-white/15 hover:text-white"
              >
                <ChevronDown className="size-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setDockOpen(true)}
              aria-label="Expand item dock"
              className={cx(
                panelSurface,
                "pointer-events-auto spring-pill inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 font-mono text-[11px] text-white/80 hover:text-white",
              )}
            >
              <ChevronUp className="size-3.5 text-[#e58f3c]" />
              <span>Add Items</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function StepperNumberInput({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  className,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (next: number) => void;
  className?: string;
}) {
  const clamp = (n: number) => Math.max(min, Math.min(max, n));
  return (
    <div className={cx("flex min-w-0 flex-col gap-1", className)}>
      <span className="whitespace-nowrap font-mono text-[9px] uppercase text-white/50">{label}</span>
      <div className="flex h-[28px] items-center overflow-hidden rounded-lg border border-white/15 bg-black/30 sm:h-[30px]">
        <input
          type="number"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => {
            const parsed = Number(e.target.value);
            if (Number.isFinite(parsed)) onChange(clamp(parsed));
          }}
          className="min-w-0 flex-1 bg-transparent px-1 font-mono text-[11px] text-white focus:outline-none sm:px-1.5 sm:text-xs [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
        <div className="flex h-full flex-col border-l border-white/10">
          <button
            type="button"
            aria-label={`Increase ${label}`}
            onClick={() => onChange(clamp(Number((value + step).toFixed(1))))}
            className="flex flex-1 items-center justify-center px-1.5 text-white/60 transition-colors hover:bg-white/10 hover:text-white"
          >
            <ChevronUp className="size-2.5" />
          </button>
          <button
            type="button"
            aria-label={`Decrease ${label}`}
            onClick={() => onChange(clamp(Number((value - step).toFixed(1))))}
            className="flex flex-1 items-center justify-center border-t border-white/10 px-1.5 text-white/60 transition-colors hover:bg-white/10 hover:text-white"
          >
            <ChevronDown className="size-2.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
