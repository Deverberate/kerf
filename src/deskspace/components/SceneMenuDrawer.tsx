import { memo, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import {
  Box,
  ChevronDown,
  Download,
  Eye,
  EyeOff,
  GripVertical,
  Palette,
  Radar,
  RotateCcw,
  Sparkles,
  Square,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { SlidingSegmentedControl } from "@/components/ui/SlidingSegmentedControl";
import { CopyActionButton } from "@/components/ui/TactileControls";
import { cx } from "@/lib/cx";
import { evaluateDeskFit } from "../core/fitMath";
import { LAYOUT_TEMPLATES, type DeskLayoutTemplate } from "../core/layoutTemplates";
import type { LayoutSlotId, LayoutSlots } from "../core/persistence";
import type { PlanSheetOrientation } from "../core/planSheetExport";
import { ROOM_MOOD_PRESETS } from "../core/presets";
import { computeLayoutDiff, type DeskVersionEntry } from "../core/versionHistory";
import type { CameraMode, DeskItem, DeskSpec, LightingMood, RenderStyle, RoomThemeSpec } from "../core/types";
import type { LengthUnit } from "../core/units";
import { RoomInspectorSection } from "./RoomInspectorSection";

export function formatSunClock(val: number): string {
  const totalMins = Math.round(6 * 60 + (val / 100) * (17.5 * 60));
  const hh = Math.floor(totalMins / 60) % 24;
  const mm = Math.floor((totalMins % 60) / 15) * 15;
  const phase = val < 22 ? "Dawn" : val < 58 ? "Daylight" : val < 82 ? "Golden Hour" : "Night";
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")} · ${phase}`;
}

export function formatRenderStyleLabel(style: RenderStyle): string {
  if (style === "toon") return "Toon";
  if (style === "blueprint") return "Blueprint";
  return "Studio";
}

interface SceneMenuDrawerProps {
  panelSurface: string;
  sceneOffset: { x: number; y: number };
  desktopOpen?: boolean;
  mobileOpen?: boolean;
  rightRailTab?: "inspector" | "scene";
  onSelectRightRailTab?: (tab: "inspector" | "scene") => void;
  renderStyle: RenderStyle;
  liteMode: boolean;
  layoutSlots: LayoutSlots;
  compareSlotId: LayoutSlotId | null;
  roomPanelOpen: boolean;
  roomTheme: RoomThemeSpec;
  timeOfDay: number | null;
  cameraMode: CameraMode;
  unit: LengthUnit;
  hideItems: boolean;
  showClearances: boolean;
  showDimensions: boolean;
  showCables: boolean;
  showFitOverlay?: boolean;
  canUndo: boolean;
  sceneSectionsOpen: Record<string, boolean>;
  versionHistory: readonly DeskVersionEntry[];
  currentDesk: DeskSpec;
  currentItems: readonly DeskItem[];
  onSaveVersion: (label?: string) => void;
  onRestoreVersion: (id: string) => void;
  onDeleteVersion: (id: string) => void;
  onPanelDragStart: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPanelDragMove: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPanelDragEnd: () => void;
  onResetSceneOffset: () => void;
  onToggleSceneSection: (id: string, fallbackOpen: boolean) => void;
  onSelectRenderStyle: (style: RenderStyle, origin?: { x: number; y: number }) => void;
  onToggleLiteMode: () => void;
  onPinSlot: (slotId: LayoutSlotId) => void;
  onSelectCompareSlot: (slotId: LayoutSlotId) => void;
  onRestoreSlot: (slotId: LayoutSlotId) => void;
  onClearSlot: (slotId: LayoutSlotId) => void;
  onToggleRoomPanel: () => void;
  onSelectMood: (mood: LightingMood, origin?: { x: number; y: number }) => void;
  onChangeTimeOfDay: (val: number | null) => void;
  onChangeRoomTheme: (updater: (prev: RoomThemeSpec) => RoomThemeSpec) => void;
  onSelectCameraMode: (mode: CameraMode) => void;
  onChangeUnit: (u: LengthUnit) => void;
  onAssemble: () => void;
  onToggleHideItems: () => void;
  onExportPoster: () => void;
  onExportPlanSheet: (orientation: PlanSheetOrientation) => void;
  onToggleClearances: () => void;
  onToggleDimensions: () => void;
  onToggleCables: () => void;
  onToggleFitOverlay?: () => void;
  onApplyTemplate: (tpl: DeskLayoutTemplate) => void;
  onStartTour: () => void;
  onUndo: () => void;
  onResetCamera: () => void;
  onCopyShareLink: () => Promise<boolean>;
  onOpenFeedback: () => void;
  onOpenPalette: () => void;
  onOpenShortcuts: () => void;
  onClose: () => void;
  selectedRoomItemId?: string | null;
  onSelectRoomItem?: (id: string | null) => void;
}

export const SceneMenuDrawer = memo(function SceneMenuDrawer({
  panelSurface,
  sceneOffset,
  desktopOpen = true,
  mobileOpen = true,
  rightRailTab = "scene",
  onSelectRightRailTab,
  renderStyle,
  liteMode,
  layoutSlots,
  compareSlotId,
  roomPanelOpen,
  roomTheme,
  timeOfDay,
  cameraMode,
  unit,
  hideItems,
  showClearances,
  showDimensions,
  showCables,
  showFitOverlay = true,
  canUndo,
  sceneSectionsOpen,
  versionHistory,
  currentDesk,
  currentItems,
  onSaveVersion,
  onRestoreVersion,
  onDeleteVersion,
  onPanelDragStart,
  onPanelDragMove,
  onPanelDragEnd,
  onResetSceneOffset,
  onToggleSceneSection,
  onSelectRenderStyle,
  onToggleLiteMode,
  onPinSlot,
  onSelectCompareSlot,
  onRestoreSlot,
  onClearSlot,
  onToggleRoomPanel,
  onSelectMood,
  onChangeTimeOfDay,
  onChangeRoomTheme,
  onSelectCameraMode,
  onChangeUnit,
  onAssemble,
  onToggleHideItems,
  onExportPoster,
  onExportPlanSheet,
  onToggleClearances,
  onToggleDimensions,
  onToggleCables,
  onToggleFitOverlay,
  onApplyTemplate,
  onStartTour,
  onUndo,
  onResetCamera,
  onCopyShareLink,
  onOpenFeedback,
  onOpenPalette,
  onOpenShortcuts,
  onClose,
  selectedRoomItemId = null,
  onSelectRoomItem,
}: SceneMenuDrawerProps) {
  const [sceneTab, setSceneTab] = useState<"look" | "room" | "view" | "export">("look");
  const mobileSwipeYRef = useRef<number | null>(null);
  const prevRoomItemRef = useRef<string | null>(null);
  if (selectedRoomItemId && selectedRoomItemId !== prevRoomItemRef.current) {
    prevRoomItemRef.current = selectedRoomItemId;
    if (sceneTab !== "room") setSceneTab("room");
  } else if (!selectedRoomItemId) {
    prevRoomItemRef.current = null;
  }
  const isSectionOpen = (id: string, fallbackOpen: boolean) =>
    sceneSectionsOpen[id] ?? fallbackOpen;

  const sectionHeader = (id: string, label: string, fallbackOpen: boolean) => {
    const open = isSectionOpen(id, fallbackOpen);
    return (
      <button
        type="button"
        aria-expanded={open}
        onClick={() => onToggleSceneSection(id, fallbackOpen)}
        className="flex min-h-8 w-full items-center justify-between font-mono text-[9px] uppercase tracking-[0.14em] text-white/50 hover:text-white"
      >
        <span>{label}</span>
        <ChevronDown
          className={cx("size-3.5 transition-transform duration-200", open && "rotate-180")}
          aria-hidden="true"
        />
      </button>
    );
  };

  return (
    <>
      {mobileOpen && (
        <div
          aria-hidden="true"
          onClick={onClose}
          className="fixed inset-0 z-30 bg-black/45 backdrop-blur-[2px] min-[900px]:hidden"
        />
      )}
      <aside
        aria-hidden={!desktopOpen && !mobileOpen}
        style={{
          transform: desktopOpen
            ? `translate3d(${sceneOffset.x}px, ${sceneOffset.y}px, 0) scale(1)`
            : `translate3d(${sceneOffset.x}px, ${sceneOffset.y - 12}px, 0) scale(0.97)`,
        }}
        onPointerDown={onPanelDragStart}
        onPointerMove={onPanelDragMove}
        onPointerUp={onPanelDragEnd}
        onPointerCancel={onPanelDragEnd}
        className={cx(
          panelSurface,
          "thin-scrollbar absolute right-4 top-[4.75rem] z-20 flex max-h-[calc(100dvh-195px)] w-72 origin-top cursor-grab flex-col gap-3 overflow-y-auto overflow-x-hidden overscroll-contain rounded-2xl p-4 transition-[opacity,transform,visibility] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:cursor-grabbing max-[899px]:fixed max-[899px]:inset-x-2.5 max-[899px]:bottom-[max(0.625rem,env(safe-area-inset-bottom))] max-[899px]:top-auto max-[899px]:z-40 max-[899px]:w-auto max-[899px]:max-h-[72dvh] max-[899px]:cursor-default max-[899px]:p-3.5 max-[899px]:!transform-none",
          desktopOpen
            ? "min-[900px]:pointer-events-auto min-[900px]:visible min-[900px]:opacity-100"
            : "min-[900px]:pointer-events-none min-[900px]:invisible min-[900px]:opacity-0",
          mobileOpen
            ? "max-[899px]:pointer-events-auto max-[899px]:visible max-[899px]:opacity-100 max-[899px]:translate-y-0"
            : "max-[899px]:pointer-events-none max-[899px]:invisible max-[899px]:opacity-0 max-[899px]:translate-y-4",
        )}
      >
        {/* Mobile Header (supports swipe-down to close) */}
        <div
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest("button")) return;
            mobileSwipeYRef.current = e.clientY;
          }}
          onPointerUp={(e) => {
            if (mobileSwipeYRef.current === null) return;
            const dy = e.clientY - mobileSwipeYRef.current;
            mobileSwipeYRef.current = null;
            if (dy > 36) onClose();
          }}
          onPointerCancel={() => {
            mobileSwipeYRef.current = null;
          }}
          className="touch-none -mx-1 flex shrink-0 flex-col gap-1 border-b border-white/10 px-1 pb-2 min-[900px]:hidden"
        >
          <div className="mx-auto h-1 w-9 rounded-full bg-white/25" aria-hidden="true" />
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-white/75">
              Scene Settings
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close scene settings"
              className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>

      {/* Desktop Rail Header with [ Inspector | Scene ] tabs */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 pb-2 max-[899px]:hidden">
        <div className="flex items-center gap-1.5 text-white/55">
          <GripVertical className="size-3.5 shrink-0" />
          {onSelectRightRailTab ? (
            <SlidingSegmentedControl
              role="tablist"
              ariaLabel="Right rail mode"
              value={rightRailTab}
              onChange={(tab) => onSelectRightRailTab(tab)}
              options={[
                { id: "inspector", label: "Inspector" },
                { id: "scene", label: "Scene" },
              ]}
              className="flex items-center gap-0.5 rounded-lg border border-white/10 bg-black/30 p-0.5"
              pillClassName="rounded-md"
              buttonClassName="px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em]"
              inactiveClassName="text-white/60 hover:text-white"
            />
          ) : (
            <span className="font-mono text-[9px] uppercase tracking-[0.14em]">Drag Scene HUD</span>
          )}
        </div>
        {(sceneOffset.x !== 0 || sceneOffset.y !== 0) && (
          <button type="button" onClick={onResetSceneOffset} className="font-mono text-[9px] text-[#e58f3c] hover:text-white">
            Reset
          </button>
        )}
      </div>

      {/* Option A: 3-Tab Scene Switcher (Look / View / Export) */}
      <SlidingSegmentedControl
        role="tablist"
        ariaLabel="Scene settings section"
        value={sceneTab}
        onChange={(t) => setSceneTab(t)}
        options={[
          { id: "look", label: "Look" },
          { id: "room", label: "Room" },
          { id: "view", label: "View" },
          { id: "export", label: "Export" },
        ]}
        className="grid shrink-0 grid-cols-4 gap-1 rounded-xl border border-white/10 bg-black/30 p-1"
        pillClassName="rounded-lg"
        buttonClassName="py-1 font-mono text-[10px] uppercase tracking-[0.08em]"
        inactiveClassName="text-white/60 hover:text-white"
      />

      {sceneTab === "room" && (
        <RoomInspectorSection
          desk={currentDesk}
          roomTheme={roomTheme}
          onChangeRoomTheme={onChangeRoomTheme}
          selectedRoomItemId={selectedRoomItemId}
          onSelectRoomItem={onSelectRoomItem}
        />
      )}

      {/* TAB 1: LOOK (Render Style, Lite Mode, Lighting Mood, Sun/Time, Room Tone) */}
      {sceneTab === "look" && (
        <div className="flex flex-col gap-3">
          <div>
            <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-white/50">Style</span>
            <SlidingSegmentedControl
              role="group"
              ariaLabel="Render style"
              value={renderStyle}
              onChange={(id, e) => onSelectRenderStyle(id, { x: e.clientX, y: e.clientY })}
              options={[
                { id: "toon", label: "Toon" },
                { id: "studio", label: "Studio" },
                { id: "blueprint", label: "Blueprint" },
              ]}
              className="mt-1.5 grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-black/25 p-1"
              pillClassName="rounded-lg"
              buttonClassName="py-1.5 text-[10px] font-medium"
              inactiveClassName="text-white/70 hover:text-white"
            />
            <button
              type="button"
              aria-pressed={liteMode}
              onClick={() => {
                onToggleLiteMode();
                toast(liteMode ? "Lite mode off — full quality" : "Lite mode on — smoother on phones");
              }}
              className={cx(
                "mt-1.5 flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border px-2.5 font-mono text-[10px] transition-colors",
                liteMode
                  ? "border-[#5ec79a]/60 bg-[#5ec79a]/15 text-[#5ec79a]"
                  : "border-white/15 bg-black/25 text-white/80 hover:text-white",
              )}
            >
              <Sparkles className="size-3.5" aria-hidden="true" />
              <span>{liteMode ? "Lite mode On" : "Lite mode Off"}</span>
            </button>
            <p className="mt-1 text-[10px] leading-snug text-white/45">
              Caps resolution and skips heavy effects. Auto-on for low-end and phone devices.
            </p>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-white/50">
                Lighting Mood
              </span>
              <button
                type="button"
                aria-expanded={roomPanelOpen}
                onClick={onToggleRoomPanel}
                className={cx(
                  "inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[9px] transition-colors",
                  roomPanelOpen ? "bg-white/20 text-white" : "text-white/60 hover:text-white",
                )}
              >
                <Palette className="size-2.5" />
                <span>Tone</span>
              </button>
            </div>
            <SlidingSegmentedControl
              role="group"
              ariaLabel="Lighting mood"
              value={roomTheme.mood}
              onChange={(m, e) => onSelectMood(m, { x: e.clientX, y: e.clientY })}
              options={(["late_night", "golden_hour", "studio_overcast"] as LightingMood[]).map(
                (m) => ({
                  id: m,
                  label: ROOM_MOOD_PRESETS[m].label,
                }),
              )}
              className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-black/25 p-1"
              pillClassName="rounded-lg"
              buttonClassName="py-1.5 text-[10px] font-medium"
              inactiveClassName="text-white/70 hover:text-white"
            />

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
                      onClick={() => onChangeTimeOfDay(null)}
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
                onChange={(e) => onChangeTimeOfDay(Number(e.target.value))}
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
                        onChangeRoomTheme((prev) => ({ ...prev, [c.key]: e.target.value }))
                      }
                      className="size-4 cursor-pointer rounded border border-white/20 bg-transparent p-0"
                    />
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: VIEW (Camera Angle, Units, Stage Toggles, Templates, Tour) */}
      {sceneTab === "view" && (
        <div className="flex flex-col gap-3">
          <div>
            <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-white/50">
              Camera Angle
            </span>
            <SlidingSegmentedControl
              role="group"
              ariaLabel="Camera angle"
              value={cameraMode}
              onChange={(id) => onSelectCameraMode(id)}
              options={[
                { id: "hero", label: "Hero" },
                { id: "top", label: "Plan" },
                { id: "seated", label: "Seated" },
                { id: "sweep", label: "Sweep" },
              ]}
              className="mt-1.5 grid grid-cols-4 gap-1 rounded-xl border border-white/10 bg-black/25 p-1"
              pillClassName="rounded-lg"
              buttonClassName="py-1.5 text-[10px] font-medium"
              inactiveClassName="text-white/70 hover:text-white"
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-white/50">
              Units
            </span>
            <SlidingSegmentedControl
              role="group"
              ariaLabel="Measurement units"
              value={unit}
              onChange={(u) => onChangeUnit(u)}
              options={[
                { id: "cm", label: "cm" },
                { id: "in", label: "in" },
              ]}
              className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-black/25 p-1"
              pillClassName="rounded-lg"
              buttonClassName="px-2.5 py-1 font-mono text-[10px] uppercase"
              inactiveClassName="text-white/70 hover:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-1.5 border-t border-white/10 pt-2.5">
            <button
              type="button"
              onClick={onAssemble}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-white/15 bg-black/25 py-1.5 font-mono text-[10px] text-white/80 hover:text-white"
            >
              <RotateCcw className="size-3" />
              <span>Assemble</span>
            </button>
            <button
              type="button"
              aria-pressed={hideItems}
              onClick={onToggleHideItems}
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
              aria-pressed={showDimensions}
              onClick={onToggleDimensions}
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
            <button
              type="button"
              aria-pressed={showClearances}
              onClick={onToggleClearances}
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
              aria-pressed={showCables}
              onClick={onToggleCables}
              className={cx(
                "inline-flex items-center justify-center gap-1 rounded-xl border py-1.5 font-mono text-[10px] transition-colors",
                showCables
                  ? "border-[#5ec79a]/60 bg-[#5ec79a]/20 text-[#8be0b8]"
                  : "border-white/15 bg-black/25 text-white/80 hover:text-white",
              )}
            >
              <Sparkles className="size-3" />
              <span>Cables</span>
            </button>
            {onToggleFitOverlay && (
              <button
                type="button"
                aria-pressed={showFitOverlay}
                onClick={onToggleFitOverlay}
                className={cx(
                  "inline-flex items-center justify-center gap-1 rounded-xl border py-1.5 font-mono text-[10px] transition-colors",
                  showFitOverlay
                    ? "border-[#eb7366]/60 bg-[#eb7366]/20 text-[#f5988e]"
                    : "border-white/15 bg-black/25 text-white/80 hover:text-white",
                )}
              >
                <Radar className="size-3" />
                <span>Fit Zones</span>
              </button>
            )}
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
              <button
                type="button"
                aria-expanded={isSectionOpen("history", false)}
                onClick={() => onToggleSceneSection("history", false)}
                className="flex min-h-8 flex-1 items-center gap-1 text-left font-mono text-[9px] uppercase tracking-[0.14em] text-white/50 hover:text-white"
              >
                <span>Version History ({versionHistory.length})</span>
                <ChevronDown
                  className={cx(
                    "size-3.5 transition-transform duration-200",
                    isSectionOpen("history", false) && "rotate-180",
                  )}
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                onClick={() => onSaveVersion()}
                className="spring-pill rounded-full border border-[#e58f3c]/45 bg-[#e58f3c]/15 px-2 py-0.5 font-mono text-[9px] text-[#fbbf77] hover:bg-[#e58f3c]/25"
              >
                + Checkpoint
              </button>
            </div>
            {isSectionOpen("history", false) && (
              <div className="mt-1.5 flex max-h-48 flex-col gap-1.5 overflow-y-auto pr-0.5">
                {versionHistory.length === 0 ? (
                  <p className="rounded-xl border border-white/10 bg-black/25 px-2.5 py-2 font-mono text-[9.5px] text-white/50">
                    No checkpoints yet. Save one to track layout diffs &amp; restore anytime.
                  </p>
                ) : (
                  versionHistory.map((ver) => {
                    const diff = computeLayoutDiff(
                      { desk: ver.desk, items: ver.items },
                      { desk: currentDesk, items: currentItems },
                    );
                    return (
                      <div
                        key={ver.id}
                        className="rounded-xl border border-white/10 bg-black/30 p-2 font-mono text-[10px]"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="truncate font-medium text-white/90">{ver.label}</span>
                          <span
                            className={cx(
                              "shrink-0 rounded-full px-1.5 py-0.5 text-[8.5px]",
                              diff.totalChanges === 0
                                ? "bg-[#5ec79a]/15 text-[#5ec79a]"
                                : "bg-[#e58f3c]/15 text-[#fbbf77]",
                            )}
                          >
                            {diff.totalChanges === 0 ? "Current" : `${diff.totalChanges} Δ`}
                          </span>
                        </div>
                        {diff.totalChanges > 0 && (
                          <div className="mt-1 space-y-0.5 text-[9px] text-white/60">
                            {diff.deskChanges.map((d) => (
                              <p key={d} className="truncate text-[#7dd3fc]">~ {d}</p>
                            ))}
                            {diff.added.slice(0, 2).map((a) => (
                              <p key={a.id} className="truncate text-[#5ec79a]">+ {a.label}</p>
                            ))}
                            {diff.modified.slice(0, 2).map((m) => (
                              <p key={m.id} className="truncate text-[#fbbf77]">
                                ~ {m.label}: {m.detail}
                              </p>
                            ))}
                            {diff.removed.slice(0, 2).map((r) => (
                              <p key={r.id} className="truncate text-[#eb7366]">- {r.label}</p>
                            ))}
                          </div>
                        )}
                        <div className="mt-1.5 flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onRestoreVersion(ver.id)}
                            className="spring-pill rounded-lg border border-white/15 bg-white/5 px-2 py-0.5 text-[9px] text-white/80 hover:border-[#38bdf8]/50 hover:text-white"
                          >
                            Restore
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${ver.label}`}
                            onClick={() => onDeleteVersion(ver.id)}
                            className="rounded-lg px-1.5 py-0.5 text-[9px] text-white/40 hover:bg-white/10 hover:text-[#eb7366]"
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between">
              <button
                type="button"
                aria-expanded={isSectionOpen("templates", true)}
                onClick={() => onToggleSceneSection("templates", true)}
                className="flex min-h-8 flex-1 items-center gap-1 text-left font-mono text-[9px] uppercase tracking-[0.14em] text-white/50 hover:text-white"
              >
                <span>Templates (Example · Editable)</span>
                <ChevronDown
                  className={cx(
                    "size-3.5 transition-transform duration-200",
                    isSectionOpen("templates", true) && "rotate-180",
                  )}
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                onClick={onStartTour}
                className="font-mono text-[9px] text-[#5ec79a] hover:underline"
              >
                20s Tour →
              </button>
            </div>
            {isSectionOpen("templates", true) && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {LAYOUT_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => onApplyTemplate(tpl)}
                    title={tpl.tagline}
                    className="rounded-lg border border-white/15 bg-black/25 px-2 py-1 font-mono text-[9.5px] text-white/80 transition-colors hover:border-[#5ec79a]/60 hover:text-white"
                  >
                    {tpl.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: EXPORT (Poster PNG, Plan Sheet + QR, Portrait 4:5, A/B Compare, Share & Actions) */}
      {sceneTab === "export" && (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onExportPoster}
              className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-black/25 py-2 font-mono text-[10px] text-white/85 hover:border-white/30 hover:text-white"
            >
              <Download className="size-3.5" />
              <span>Poster PNG (1920×1080)</span>
            </button>
            <button
              type="button"
              onClick={() => onExportPlanSheet("landscape")}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#7dd3fc]/40 bg-[#7dd3fc]/12 py-2 font-mono text-[10px] text-[#e0f2fe] hover:bg-[#7dd3fc]/20"
            >
              <Download className="size-3 text-[#7dd3fc]" />
              <span>Plan Sheet + QR</span>
            </button>
            <button
              type="button"
              onClick={() => onExportPlanSheet("portrait")}
              aria-label="Export portrait 4 by 5 plan sheet for social feeds"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#7dd3fc]/40 bg-[#7dd3fc]/12 py-2 font-mono text-[10px] text-[#e0f2fe] hover:bg-[#7dd3fc]/20"
            >
              <Download className="size-3 text-[#7dd3fc]" />
              <span>Portrait 4:5</span>
            </button>
          </div>

          <div>
            {sectionHeader(
              "compare",
              "Compare layouts (A/B)",
              true,
            )}
            {isSectionOpen("compare", true) && (
              <>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                  {(["a", "b"] as const).map((slotId) => (
                    <button
                      key={slotId}
                      type="button"
                      onClick={() => onPinSlot(slotId)}
                      className="min-h-9 rounded-xl border border-white/15 bg-black/25 px-2 font-mono text-[10px] text-white/80 hover:border-white/35 hover:text-white"
                    >
                      Pin as {slotId.toUpperCase()}
                    </button>
                  ))}
                </div>
                {(["a", "b"] as const).map((slotId) => {
                  const slot = layoutSlots[slotId];
                  if (!slot) return null;
                  const usedPct = 100 - evaluateDeskFit(slot.desk, slot.items).freeAreaPct;
                  return (
                    <div
                      key={slotId}
                      className="mt-1.5 flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/30 px-2.5 py-2"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectCompareSlot(slotId)}
                        aria-pressed={compareSlotId === slotId}
                        className="min-w-0 text-left"
                      >
                        <span className="block truncate font-mono text-[10px] font-semibold uppercase text-white">
                          Layout {slotId} · {usedPct}% used
                        </span>
                        <span className="block truncate text-[10px] text-white/50">
                          {slot.items.length} items · tap to compare
                        </span>
                      </button>
                      <span className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onRestoreSlot(slotId)}
                          className="min-h-8 rounded-lg border border-white/15 bg-white/5 px-2 font-mono text-[9px] text-white/85 hover:text-white"
                        >
                          Restore
                        </button>
                        <HoldConfirmTrashButton
                          ariaLabel={`Hold to clear layout ${slotId.toUpperCase()}`}
                          onConfirm={() => onClearSlot(slotId)}
                        />
                      </span>
                    </div>
                  );
                })}
                <p className="mt-1 text-[10px] leading-snug text-white/45">
                  Pin A, keep editing, then compare desk-used % and issue counts live.
                </p>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-2.5">
            <CopyActionButton
              label="Share Layout"
              copiedLabel="Copied"
              onCopy={onCopyShareLink}
              className={cx(
                "w-full justify-center",
                renderStyle === "toon"
                  ? "border-2 border-[#080a0f] bg-[#212d42] text-white shadow-[0_2px_0_#080a0f]"
                  : "border border-white/15 bg-white/10 text-white/85",
              )}
            />
            <button
              type="button"
              disabled={!canUndo}
              onClick={onUndo}
              title="Undo (Cmd/Ctrl+Z)"
              className={cx(
                "spring-pill inline-flex flex-1 items-center justify-center gap-1 rounded-xl px-2.5 py-2 font-mono text-[10px] disabled:opacity-40",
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
              onClick={onResetCamera}
              className={cx(
                "spring-pill inline-flex flex-1 items-center justify-center gap-1 rounded-xl px-2.5 py-2 font-mono text-[10px]",
                renderStyle === "toon"
                  ? "border-2 border-[#080a0f] bg-[#212d42] text-white shadow-[0_2px_0_#080a0f]"
                  : "border border-white/15 bg-white/10 text-white/80",
              )}
            >
              <span>Reset</span>
            </button>
            <button
              type="button"
              onClick={onOpenFeedback}
              className={cx(
                "spring-pill inline-flex items-center gap-1 rounded-xl px-3 py-2 font-mono text-[10px]",
                renderStyle === "toon"
                  ? "border-2 border-[#080a0f] bg-[#212d42] text-white shadow-[0_2px_0_#080a0f]"
                  : "border border-white/15 bg-white/10 text-white/80",
              )}
            >
              <span>Feedback</span>
            </button>
            <button
              type="button"
              onClick={onOpenPalette}
              className={cx(
                "spring-pill inline-flex items-center gap-1 rounded-xl px-2.5 py-2 font-mono text-[10px]",
                renderStyle === "toon"
                  ? "border-2 border-[#080a0f] bg-[#212d42] text-white shadow-[0_2px_0_#080a0f]"
                  : "border border-white/15 bg-white/10 text-white/80",
              )}
            >
              <span>⌘K</span>
            </button>
            <button
              type="button"
              onClick={onOpenShortcuts}
              title="Keyboard shortcuts (?)"
              aria-label="Keyboard shortcuts"
              className={cx(
                "spring-pill inline-flex items-center gap-1 rounded-xl px-2.5 py-2 font-mono text-[10px]",
                renderStyle === "toon"
                  ? "border-2 border-[#080a0f] bg-[#212d42] text-white shadow-[0_2px_0_#080a0f]"
                  : "border border-white/15 bg-white/10 text-white/80",
              )}
            >
              <span>?</span>
            </button>
          </div>
        </div>
      )}
    </aside>
    </>
  );
});

function HoldConfirmTrashButton({
  ariaLabel,
  onConfirm,
}: {
  ariaLabel: string;
  onConfirm: () => void;
}) {
  const [holding, setHolding] = useState(false);
  const timerRef = useRef<number | null>(null);

  const cancel = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setHolding(false);
  };

  useEffect(() => cancel, []);

  const start = () => {
    cancel();
    setHolding(true);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setHolding(false);
      navigator.vibrate?.(12);
      onConfirm();
    }, 650);
  };

  return (
    <button
      type="button"
      title="Hold 0.65s to clear"
      aria-label={ariaLabel}
      onPointerDown={start}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onConfirm();
        }
      }}
      className="relative flex min-h-8 min-w-8 items-center justify-center overflow-hidden rounded-lg border border-white/15 bg-white/5 text-[#eb7366] hover:text-white"
    >
      <span
        aria-hidden="true"
        className={cx(
          "pointer-events-none absolute inset-0 origin-left bg-[#eb7366]/45 transition-transform",
          holding ? "scale-x-100 duration-[650ms] ease-linear" : "scale-x-0 duration-150 ease-out",
        )}
      />
      <Trash2 className="relative z-10 size-3.5" aria-hidden="true" />
    </button>
  );
}
