import { memo, useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Lightbulb,
  Lock,
  Plus,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Unlock,
  X,
} from "lucide-react";

import { cx } from "@/lib/cx";

import type { ClearanceZoneResult, ItemClearanceStatus } from "../core/clearanceMath";
import {
  ACCENT_GLOW_OPTIONS,
  ANIMATED_WALLPAPERS,
  CATEGORY_SIZE_PRESETS,
  DESK_PRESETS,
  HARDWARE_FINISHES,
  ITEM_TEMPLATES,
  LID_MARK_OPTIONS,
  MARK_COLOR_OPTIONS,
  MONITOR_STYLE_DEFAULTS,
  PC_CASE_STYLE_DEFAULTS,
  SCREEN_PATTERNS,
} from "../core/presets";
import type {
  AdjustmentSuggestion,
  AnimatedWallpaperKind,
  ClearanceSpec,
  DeskItem,
  DeskSpec,
  ItemFitStatus,
  LidMarkKind,
  RoomItem,
  ScreenModeKind,
  ScreenPatternKind,
} from "../core/types";
import { cmToDisplay, displayToCm, formatDims, formatLen, type LengthUnit } from "../core/units";
import { ComponentStylePicker, getPresetStylePatch } from "./ComponentStylePicker";
import { ReplaceItemPicker } from "./ReplaceItemPicker";
import { RoomItemInspectorBody } from "./RoomItemInspectorBody";
import { StepperNumberInput } from "./StepperNumberInput";

interface MobileInspectorSheetProps {
  panelSurface: string;
  desk: DeskSpec;
  items: readonly DeskItem[];
  selectedItem: DeskItem | null;
  selectedRoomItem?: RoomItem | null;
  selectedFit: ItemFitStatus | undefined;
  selectedAdjustment?: AdjustmentSuggestion;
  selectedClearance: ItemClearanceStatus | undefined;
  selectedClearanceSpec: ClearanceSpec | undefined;
  typedPurpose: string;
  unit: LengthUnit;
  markable: boolean;
  expanded: boolean;
  dockOpen?: boolean;
  onOpenDock?: () => void;
  onToggleExpanded: () => void;
  onSetExpanded: (open: boolean) => void;
  onUpdateDesk: (updater: (prev: DeskSpec) => DeskSpec) => void;
  onUpdateSelected: (patch: Partial<DeskItem>) => void;
  onRotateSelected: () => void;
  onPlacePerfectly: () => void;
  onSetTiltDeg: (deg: number) => void;
  onDeleteSelected: () => void;
  onClearSelection: () => void;
  onSpanAllScreens?: (enabled: boolean) => void;
  onLocalMediaSelected: (file: File) => void;
  onApplySuggestion: (itemId: string, xCm: number | null, zCm: number | null) => void;
  onAddTable?: () => void;
  onUpdateRoomItem?: (patch: Partial<RoomItem>) => void;
  onDuplicateRoomItem?: () => void;
  onDeleteRoomItem?: () => void;
}

export const MobileInspectorSheet = memo(function MobileInspectorSheet({
  panelSurface,
  desk,
  items,
  selectedItem,
  selectedRoomItem = null,
  selectedFit,
  selectedAdjustment,
  selectedClearance,
  selectedClearanceSpec,
  typedPurpose,
  unit,
  markable,
  expanded,
  dockOpen = false,
  onOpenDock,
  onToggleExpanded,
  onSetExpanded,
  onUpdateDesk,
  onUpdateSelected,
  onRotateSelected,
  onPlacePerfectly,
  onSetTiltDeg,
  onDeleteSelected,
  onClearSelection,
  onSpanAllScreens,
  onLocalMediaSelected,
  onApplySuggestion,
  onAddTable,
  onUpdateRoomItem,
  onDuplicateRoomItem,
  onDeleteRoomItem,
}: MobileInspectorSheetProps) {
  const [tab, setTab] = useState<"size" | "mods" | "mark">("size");
  const [nudgeStep, setNudgeStep] = useState<1 | 5>(1);
  const [detent, setDetent] = useState<"half" | "full">("half");
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDraggingSheet, setIsDraggingSheet] = useState(false);
  const swipeStartYRef = useRef<number | null>(null);
  const selectedItemRef = useRef(selectedItem);
  selectedItemRef.current = selectedItem;
  const nudgeDelayRef = useRef<number | null>(null);
  const nudgeIntervalRef = useRef<number | null>(null);
  const activeTab = tab === "mark" && !markable ? "size" : tab;

  const stopNudgeRepeat = useCallback(() => {
    if (nudgeDelayRef.current !== null) {
      window.clearTimeout(nudgeDelayRef.current);
      nudgeDelayRef.current = null;
    }
    if (nudgeIntervalRef.current !== null) {
      window.clearInterval(nudgeIntervalRef.current);
      nudgeIntervalRef.current = null;
    }
  }, []);

  useEffect(() => stopNudgeRepeat, [stopNudgeRepeat]);

  useEffect(() => {
    if (dockOpen && expanded) {
      onSetExpanded(false);
    }
  }, [dockOpen, expanded, onSetExpanded]);

  useEffect(() => {
    if (!expanded) setDetent("half");
  }, [expanded]);

  const applyNudgeTick = (axis: "x" | "z", dir: -1 | 1) => {
    const cur = selectedItemRef.current;
    if (!cur || cur.locked) return;
    const delta = dir * nudgeStep;
    const nextVal = Math.round(((axis === "x" ? cur.xCm : cur.zCm) + delta) * 10) / 10;
    if (axis === "x") onUpdateSelected({ xCm: nextVal });
    else onUpdateSelected({ zCm: nextVal });
    try {
      navigator.vibrate?.(8);
    } catch {
      // Ignore browsers without vibration permission
    }
  };

  const startNudgeRepeat = (axis: "x" | "z", dir: -1 | 1) => {
    stopNudgeRepeat();
    applyNudgeTick(axis, dir);
    nudgeDelayRef.current = window.setTimeout(() => {
      nudgeIntervalRef.current = window.setInterval(() => applyNudgeTick(axis, dir), 80);
    }, 280);
  };

  const handleNudgeKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, axis: "x" | "z", dir: -1 | 1) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      applyNudgeTick(axis, dir);
    }
  };

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button, input, select")) return;
    swipeStartYRef.current = e.clientY;
    setIsDraggingSheet(true);
    setDragOffsetY(0);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture errors
    }
  };

  const handleHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (swipeStartYRef.current === null) return;
    const dy = e.clientY - swipeStartYRef.current;
    const clamped = expanded ? Math.max(-180, Math.min(260, dy)) : Math.max(-220, Math.min(36, dy));
    setDragOffsetY(clamped);
  };

  const handleHeaderPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (swipeStartYRef.current === null) return;
    const dy = e.clientY - swipeStartYRef.current;
    swipeStartYRef.current = null;
    setIsDraggingSheet(false);
    setDragOffsetY(0);
    if (!expanded) {
      if (dy < -110) {
        setDetent("full");
        onSetExpanded(true);
      } else if (dy < -28) {
        setDetent("half");
        onSetExpanded(true);
      }
    } else if (detent === "half") {
      if (dy < -48) setDetent("full");
      else if (dy > 42) onSetExpanded(false);
    } else {
      if (dy > 140) {
        setDetent("half");
        onSetExpanded(false);
      } else if (dy > 40) {
        setDetent("half");
      }
    }
  };

  const handleHeaderPointerCancel = () => {
    swipeStartYRef.current = null;
    setIsDraggingSheet(false);
    setDragOffsetY(0);
  };

  // Room item inspector sheet on <900px viewports (same unified UX as on-desk items)
  if (!selectedItem && selectedRoomItem && onUpdateRoomItem && onDeleteRoomItem) {
    return (
      <div
        style={{
          transform: dragOffsetY !== 0 ? `translate3d(0, ${Math.round(dragOffsetY * 0.6)}px, 0)` : undefined,
          transition: isDraggingSheet ? "none" : "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
        className={cx(
          panelSurface,
          "pointer-events-auto fixed inset-x-2.5 bottom-[max(0.625rem,env(safe-area-inset-bottom))] z-20 flex flex-col gap-2 rounded-2xl border-t-2 border-t-[#38bdf8] p-2.5 min-[900px]:hidden",
        )}
      >
        <div
          onPointerDown={handleHeaderPointerDown}
          onPointerMove={handleHeaderPointerMove}
          onPointerUp={handleHeaderPointerUp}
          onPointerCancel={handleHeaderPointerCancel}
          className="touch-none flex flex-col gap-1"
        >
          <div className="mx-auto h-1 w-9 rounded-full bg-white/25" aria-hidden="true" />
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onToggleExpanded}
              className="flex min-h-9 min-w-0 flex-1 items-center gap-2 text-left"
            >
              {expanded ? (
                <ChevronDown className="size-4 shrink-0 text-[#38bdf8]" />
              ) : (
                <ChevronUp className="size-4 shrink-0 text-[#38bdf8]" />
              )}
              <span className="truncate text-xs font-semibold text-white">{selectedRoomItem.label}</span>
              <span className="shrink-0 rounded-full bg-[#38bdf8]/18 px-1.5 py-0.5 font-mono text-[9px] uppercase text-[#7dd3fc]">
                Room
              </span>
            </button>
            <button
              type="button"
              onClick={onDeleteRoomItem}
              aria-label="Remove room item"
              className="flex size-8 items-center justify-center rounded-full text-white/60 hover:bg-[#eb7366]/15 hover:text-[#eb7366]"
            >
              <Trash2 className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={onClearSelection}
              aria-label="Close room item inspector"
              className="flex size-8 items-center justify-center rounded-full text-white/60 hover:bg-white/10 hover:text-white"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
        {expanded && (
          <div className="thin-scrollbar max-h-[52dvh] overflow-y-auto pt-1">
            <RoomItemInspectorBody
              item={selectedRoomItem}
              unit={unit}
              compact
              onUpdate={onUpdateRoomItem}
              onDuplicate={onDuplicateRoomItem}
              onDelete={onDeleteRoomItem}
            />
          </div>
        )}
      </div>
    );
  }

  // Compact Desk trigger + sheet when no item is selected on <900px viewports
  if (!selectedItem) {
    return (
      <div
        style={{
          transform: dragOffsetY !== 0 ? `translate3d(0, ${Math.round(dragOffsetY * 0.6)}px, 0)` : undefined,
          transition: isDraggingSheet ? "none" : "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
        className={cx(
          panelSurface,
          "pointer-events-auto fixed inset-x-2.5 bottom-[max(0.625rem,env(safe-area-inset-bottom))] z-20 flex flex-col gap-2 rounded-2xl p-2 min-[900px]:hidden",
        )}
      >
        <div
          onPointerDown={handleHeaderPointerDown}
          onPointerMove={handleHeaderPointerMove}
          onPointerUp={handleHeaderPointerUp}
          onPointerCancel={handleHeaderPointerCancel}
          className="touch-none flex flex-col gap-1"
        >
          <div className="mx-auto h-1 w-9 rounded-full bg-white/25" aria-hidden="true" />
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onToggleExpanded}
              className="flex min-h-10 min-w-0 flex-1 items-center gap-2 text-left"
            >
              {expanded ? (
                <ChevronDown className="size-4 shrink-0 text-[#e58f3c]" />
              ) : (
                <ChevronUp className="size-4 shrink-0 text-[#e58f3c]" />
              )}
              <div className="min-w-0">
                <p className="truncate font-mono text-[9px] uppercase tracking-[0.12em] text-white/50">
                  Desk · {desk.locked ? "Locked" : "Tap to Resize"}
                </p>
                <h3 className="truncate text-xs font-semibold text-white">
                  {desk.label} ({formatLen(desk.widthCm, unit, false)}×{formatLen(desk.depthCm, unit)})
                </h3>
              </div>
            </button>
            <div className="flex shrink-0 items-center gap-1">
              {onOpenDock && (
                <button
                  type="button"
                  onClick={() => {
                    onSetExpanded(false);
                    onOpenDock();
                  }}
                  aria-label="Add item — expand dock"
                  className="inline-flex min-h-10 items-center gap-1 rounded-full border border-[#e58f3c]/60 bg-[#e58f3c]/20 px-3 font-mono text-[10.5px] font-semibold text-white active:bg-[#e58f3c]/35"
                >
                  <Plus className="size-3.5 text-[#e58f3c]" />
                  <span>Add</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onUpdateDesk((d) => ({ ...d, locked: !d.locked }))}
                aria-label={desk.locked ? "Unlock desk position" : "Lock desk position"}
                className={cx(
                  "flex min-h-10 min-w-10 items-center justify-center rounded-full border",
                  desk.locked
                    ? "border-[#22c55e] bg-[#22c55e]/20 text-[#4ade80]"
                    : "border-white/15 bg-white/5 text-white",
                )}
              >
                {desk.locked ? <Lock className="size-4" /> : <Unlock className="size-4" />}
              </button>
              <button
                type="button"
                onClick={onToggleExpanded}
                aria-label={expanded ? "Collapse desk editor" : "Expand desk editor"}
                className="flex min-h-10 min-w-10 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/80"
              >
                <SlidersHorizontal className="size-4" />
              </button>
            </div>
          </div>
        </div>

        {expanded && (
          <div className="flex max-h-[46dvh] flex-col gap-2.5 overflow-y-auto overscroll-contain border-t border-white/10 pt-2.5">
            <div className="flex flex-wrap gap-1.5">
              {DESK_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    onUpdateDesk((d) => ({
                      ...preset,
                      xCm: d.xCm,
                      zCm: d.zCm,
                      rotationDeg: d.rotationDeg,
                    }))
                  }
                  className={cx(
                    "rounded-xl border px-2.5 py-1.5 font-mono text-[10.5px] transition-colors",
                    desk.id === preset.id
                      ? "border-[#e58f3c] bg-[#e58f3c]/15 text-white"
                      : "border-white/10 text-white/70",
                  )}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <StepperNumberInput
                label={`W · ${unit}`}
                value={cmToDisplay(desk.widthCm, unit)}
                min={cmToDisplay(60, unit)}
                max={cmToDisplay(300, unit)}
                step={unit === "in" ? 1 : 5}
                onChange={(v) => {
                  const nextW = displayToCm(v, unit);
                  onUpdateDesk((d) => ({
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
                  onUpdateDesk((d) => ({
                    ...d,
                    id: "custom",
                    label: `Custom · ${formatLen(d.widthCm, unit, false)}×${formatLen(nextD, unit)}`,
                    depthCm: nextD,
                  }));
                }}
              />
              <StepperNumberInput
                label={`H · ${unit}`}
                value={cmToDisplay(desk.heightCm, unit)}
                min={cmToDisplay(50, unit)}
                max={cmToDisplay(130, unit)}
                step={unit === "in" ? 0.5 : 1}
                onChange={(v) => {
                  const nextH = displayToCm(v, unit);
                  onUpdateDesk((d) => ({ ...d, heightCm: nextH }));
                }}
              />
              <StepperNumberInput
                label="Angle°"
                value={desk.rotationDeg}
                min={-180}
                max={180}
                step={5}
                onChange={(v) => onUpdateDesk((d) => ({ ...d, rotationDeg: v }))}
              />
            </div>

            <div className="flex items-center gap-1.5">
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
                  onClick={() => onUpdateDesk((d) => ({ ...d, material: mat.id }))}
                  className={cx(
                    "flex-1 rounded-full border py-1.5 font-mono text-[10px]",
                    desk.material === mat.id
                      ? "border-[#e58f3c] bg-[#e58f3c]/15 text-white"
                      : "border-white/15 text-white/65",
                  )}
                >
                  {mat.label}
                </button>
              ))}
            </div>

            {(desk.xCm !== 0 || desk.zCm !== 0 || desk.rotationDeg !== 0) && (
              <button
                type="button"
                onClick={() => onUpdateDesk((d) => ({ ...d, xCm: 0, zCm: 0, rotationDeg: 0 }))}
                className="rounded-full border border-white/15 py-1.5 font-mono text-[10px] text-white/80"
              >
                Center Desk in Room
              </button>
            )}

            {onAddTable && (() => {
              const extraTableCount = items.filter((it) => it.kind === "side_extension").length;
              return (
                <button
                  type="button"
                  onClick={onAddTable}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#e58f3c]/50 bg-[#e58f3c]/15 py-2 font-mono text-[10.5px] font-medium text-white active:bg-[#e58f3c]/30"
                >
                  <Plus className="size-3.5 text-[#e58f3c]" />
                  <span>Add Extra Table</span>
                  {extraTableCount > 0 && (
                    <span className="rounded-full bg-[#e58f3c]/25 px-1.5 py-0.5 text-[9px] text-[#e58f3c]">
                      {extraTableCount}
                    </span>
                  )}
                </button>
              );
            })()}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      style={{
        transform: dragOffsetY !== 0 ? `translate3d(0, ${Math.round(dragOffsetY * 0.6)}px, 0)` : undefined,
        transition: isDraggingSheet ? "none" : "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
      }}
      className={cx(
        panelSurface,
        "pointer-events-auto fixed inset-x-2.5 bottom-[max(0.625rem,env(safe-area-inset-bottom))] z-20 flex flex-col gap-2 rounded-2xl p-2.5 min-[900px]:hidden",
      )}
    >
      <div
        onPointerDown={handleHeaderPointerDown}
        onPointerMove={handleHeaderPointerMove}
        onPointerUp={handleHeaderPointerUp}
        onPointerCancel={handleHeaderPointerCancel}
        className="touch-none flex flex-col gap-1"
      >
        <div className="mx-auto h-1 w-9 rounded-full bg-white/25" aria-hidden="true" />
        <div className="flex items-center justify-between gap-1.5">
          <button
            type="button"
            onClick={onToggleExpanded}
            className="flex min-h-10 min-w-0 flex-1 items-center gap-1.5 text-left"
          >
            {expanded ? (
              <ChevronDown className="size-4 shrink-0 text-[#e58f3c]" />
            ) : (
              <ChevronUp className="size-4 shrink-0 text-[#e58f3c]" />
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className={cx(
                    "inline-block size-1.5 shrink-0 rounded-full",
                    selectedFit && !selectedFit.fits
                      ? "bg-[#eb7366]"
                      : selectedClearance?.hasConflict
                        ? "bg-[#e0b354]"
                        : "bg-[#5ec79a]",
                  )}
                />
                <h3 className="truncate text-xs font-semibold text-white">{selectedItem.label}</h3>
              </div>
              <span className="block truncate font-mono text-[9.5px] text-white/55">
                {formatDims(selectedItem.widthCm, selectedItem.depthCm, selectedItem.heightCm, unit)}
                {selectedFit && !selectedFit.fits ? " · Issue" : ""}
              </span>
            </div>
          </button>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={onPlacePerfectly}
              disabled={selectedItem.locked}
              className="flex min-h-10 min-w-10 items-center justify-center rounded-full border border-[#5ec79a]/50 bg-[#5ec79a]/15 text-[#5ec79a] disabled:opacity-40"
              aria-label="Place perfectly in the best fitting spot"
              title="Place perfectly"
            >
              <Sparkles className="size-4" />
            </button>
            <button
              type="button"
              onClick={onRotateSelected}
              className="group spring-pill flex min-h-10 min-w-10 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white hover:border-[#e58f3c]/45"
              aria-label="Rotate 90 degrees"
            >
              <RotateCw className="icon-rotate-hover size-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                onSetExpanded(false);
                onClearSelection();
              }}
              className="flex min-h-10 min-w-10 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/70"
              aria-label="Close item sheet"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      </div>

      {expanded && (
        <div
          className={cx(
            "flex flex-col gap-2.5 overflow-y-auto overscroll-contain border-t border-white/10 pt-2 transition-[max-height] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
            detent === "full" ? "max-h-[78dvh]" : "max-h-[42dvh]",
          )}
        >
          {/* Secondary Item Controls moved out of collapsed header for breathing room */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => onUpdateSelected({ locked: !selectedItem.locked })}
              className={cx(
                "inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-full border px-3 font-mono text-[10px]",
                selectedItem.locked
                  ? "border-[#22c55e] bg-[#22c55e]/20 text-[#4ade80]"
                  : "border-white/15 bg-white/5 text-white/85",
              )}
              aria-label={selectedItem.locked ? "Unlock item position" : "Lock item position"}
            >
              {selectedItem.locked ? <Lock className="size-3.5" /> : <Unlock className="size-3.5" />}
              <span>{selectedItem.locked ? "Locked" : "Lock Position"}</span>
            </button>
            <button
              type="button"
              onClick={onDeleteSelected}
              className="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-full border border-[#eb7366]/35 bg-[#eb7366]/10 px-3 font-mono text-[10px] text-[#fca5a5] active:bg-[#eb7366]/25"
              aria-label="Remove item"
            >
              <Trash2 className="size-3.5" />
              <span>Remove</span>
            </button>
          </div>
          <p className="shrink-0 break-words rounded-xl border border-white/10 bg-black/25 px-2.5 py-1.5 font-mono text-[10px] leading-snug text-white/75">
            {typedPurpose}
          </p>

          {selectedFit && !selectedFit.fits ? (
            <div className="flex items-start justify-between gap-2 rounded-xl border border-[#eb7366]/40 bg-[#eb7366]/10 px-2.5 py-2 text-[11px] text-[#eb7366]">
              <div className="min-w-0 flex-1 space-y-0.5">
                {selectedFit.overhangCm > 0 && <p>Overhangs desk by {selectedFit.overhangCm} cm</p>}
                {selectedFit.overlapsWithIds.length > 0 && (
                  <p>Blocks/overlaps item ({selectedFit.maxOverlapCm} cm)</p>
                )}
                {selectedAdjustment && (
                  <p className="font-mono text-[10px] text-white/75">→ {selectedAdjustment.actionLabel}</p>
                )}
              </div>
              {selectedAdjustment && selectedAdjustment.suggestedXCm !== null && (
                <button
                  type="button"
                  disabled={selectedItem.locked}
                  onClick={() =>
                    onApplySuggestion(
                      selectedAdjustment.itemId,
                      selectedAdjustment.suggestedXCm,
                      selectedAdjustment.suggestedZCm,
                    )
                  }
                  className="spring-pill shrink-0 rounded-full border border-[#eb7366]/50 bg-[#eb7366]/20 px-2.5 py-1 font-mono text-[10px] font-semibold text-white hover:bg-[#e58f3c] hover:text-[#090b0e] disabled:opacity-40"
                >
                  Fix
                </button>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-[#5ec79a]/35 bg-[#5ec79a]/10 px-2.5 py-1.5 text-[11px] text-[#5ec79a]">
              {selectedFit?.onStandId
                ? `Stacked cleanly on ${items.find((it) => it.id === selectedFit.onStandId)?.label ?? "stand"}`
                : selectedItem.placement === "under_desk"
                  ? "Clear under desk"
                  : "Fits cleanly on desk"}
            </div>
          )}

          <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-black/30 p-1">
            {(
              [
                { id: "size", label: "Size" },
                { id: "mods", label: "Mods" },
                ...(markable ? [{ id: "mark", label: "Mark" } as const] : []),
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={cx(
                  "rounded-lg py-1.5 font-mono text-[10px] uppercase tracking-[0.08em]",
                  activeTab === t.id
                    ? "bg-white font-semibold text-[#090b0e]"
                    : "text-white/65",
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          {activeTab === "size" && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  aria-label="Item name"
                  maxLength={40}
                  value={selectedItem.label}
                  onChange={(e) => onUpdateSelected({ label: e.target.value })}
                  onBlur={(e) => {
                    if (!e.target.value.trim()) {
                      const fallback = ITEM_TEMPLATES.find((t) => t.kind === selectedItem.kind)?.label ?? selectedItem.kind;
                      onUpdateSelected({ label: fallback });
                    }
                  }}
                  placeholder="Item name"
                  className="min-w-0 flex-1 rounded-lg border border-white/15 bg-black/35 px-2.5 py-1.5 text-base font-medium text-white focus:border-[#e58f3c] focus:outline-none min-[900px]:py-1 min-[900px]:text-xs"
                />
                <ReplaceItemPicker
                  currentKind={selectedItem.kind}
                  unit={unit}
                  compact
                  onSelectKind={(kind) => {
                    const tpl = ITEM_TEMPLATES.find((t) => t.kind === kind);
                    if (!tpl || tpl.kind === selectedItem.kind) return;
                    onUpdateSelected({
                      kind: tpl.kind,
                      label: tpl.label,
                      widthCm: tpl.widthCm,
                      depthCm: tpl.depthCm,
                      heightCm: tpl.heightCm,
                      placement: tpl.defaultPlacement,
                    });
                  }}
                />
              </div>
              <div className="flex flex-wrap gap-1">
                {CATEGORY_SIZE_PRESETS[selectedItem.kind].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      onUpdateSelected({
                        label: p.label,
                        widthCm: p.widthCm,
                        depthCm: p.depthCm,
                        heightCm: p.heightCm,
                        ...(selectedItem.kind === "keyboard" &&
                        (p.id === "custom_mech" ||
                          p.id === "tkl" ||
                          p.id === "full" ||
                          p.id === "compact_60" ||
                          p.id === "ergo_split")
                          ? { keyboardStyle: p.id }
                          : selectedItem.kind === "mouse" &&
                              (p.id === "ergo" ||
                                p.id === "gaming" ||
                                p.id === "minimal" ||
                                p.id === "vertical" ||
                                p.id === "trackball")
                            ? { mouseStyle: p.id }
                            : selectedItem.kind === "laptop" &&
                                (p.id === "ultrabook" ||
                                  p.id === "pro_studio" ||
                                  p.id === "gaming" ||
                                  p.id === "convertible" ||
                                  p.id === "rugged")
                              ? { laptopStyle: p.id }
                              : selectedItem.kind === "monitor" &&
                                  (p.id === "studio_pro" ||
                                    p.id === "gaming_oled" ||
                                    p.id === "ultrawide" ||
                                    p.id === "creator_hdr" ||
                                    p.id === "office_minimal")
                                ? MONITOR_STYLE_DEFAULTS[p.id]
                                : selectedItem.kind === "pc_case" &&
                                    (p.id === "fishtank" ||
                                      p.id === "airflow_mesh" ||
                                      p.id === "wood_nordic" ||
                                      p.id === "sff_itx" ||
                                      p.id === "workstation")
                                  ? PC_CASE_STYLE_DEFAULTS[p.id]
                                  : getPresetStylePatch(selectedItem.kind, p.id)),
                      })
                    }
                    className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-[10px] text-white/85"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                <StepperNumberInput
                  label={`W·${unit}`}
                  value={cmToDisplay(selectedItem.widthCm, unit)}
                  min={cmToDisplay(0.4, unit)}
                  max={cmToDisplay(300, unit)}
                  step={unit === "in" ? 0.5 : 1}
                  onChange={(v) => onUpdateSelected({ widthCm: displayToCm(v, unit) })}
                />
                <StepperNumberInput
                  label={`D·${unit}`}
                  value={cmToDisplay(selectedItem.depthCm, unit)}
                  min={cmToDisplay(0.4, unit)}
                  max={cmToDisplay(300, unit)}
                  step={unit === "in" ? 0.5 : 1}
                  onChange={(v) => onUpdateSelected({ depthCm: displayToCm(v, unit) })}
                />
                <StepperNumberInput
                  label={`H·${unit}`}
                  value={cmToDisplay(selectedItem.heightCm, unit)}
                  min={cmToDisplay(0.4, unit)}
                  max={cmToDisplay(300, unit)}
                  step={unit === "in" ? 0.5 : 1}
                  onChange={(v) => onUpdateSelected({ heightCm: displayToCm(v, unit) })}
                />
                <StepperNumberInput
                  label="Tilt°"
                  value={selectedItem.rotationDeg}
                  min={-180}
                  max={180}
                  step={5}
                  onChange={onSetTiltDeg}
                />
              </div>

              {/* Thumb Nudge D-Pad for 1 cm / 5 cm precision positioning */}
              <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/25 px-2.5 py-2">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-1">
                    <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-white/50">
                      Nudge
                    </span>
                    <span className="font-mono text-[9px] tabular-nums text-white/65">
                      ({Math.round(selectedItem.xCm)}, {Math.round(selectedItem.zCm)})
                    </span>
                  </div>
                  <div className="inline-flex rounded-lg border border-white/10 bg-black/35 p-0.5">
                    {([1, 5] as const).map((step) => (
                      <button
                        key={step}
                        type="button"
                        onClick={() => setNudgeStep(step)}
                        className={cx(
                          "min-h-9 rounded-md px-2.5 font-mono text-[10px] transition-colors",
                          nudgeStep === step
                            ? "bg-white font-semibold text-[#090b0e]"
                            : "text-white/65 hover:text-white",
                        )}
                      >
                        {step} cm
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  <span />
                  <button
                    type="button"
                    disabled={selectedItem.locked}
                    aria-label="Nudge back"
                    onPointerDown={() => startNudgeRepeat("z", -1)}
                    onKeyDown={(e) => handleNudgeKeyDown(e, "z", -1)}
                    onPointerUp={stopNudgeRepeat}
                    onPointerCancel={stopNudgeRepeat}
                    onPointerLeave={stopNudgeRepeat}
                    className="flex min-h-10 min-w-10 touch-none items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white active:bg-[#e58f3c]/30 disabled:opacity-35"
                  >
                    <ArrowUp className="size-4" />
                  </button>
                  <span />
                  <button
                    type="button"
                    disabled={selectedItem.locked}
                    aria-label="Nudge left"
                    onPointerDown={() => startNudgeRepeat("x", -1)}
                    onKeyDown={(e) => handleNudgeKeyDown(e, "x", -1)}
                    onPointerUp={stopNudgeRepeat}
                    onPointerCancel={stopNudgeRepeat}
                    onPointerLeave={stopNudgeRepeat}
                    className="flex min-h-10 min-w-10 touch-none items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white active:bg-[#e58f3c]/30 disabled:opacity-35"
                  >
                    <ArrowLeft className="size-4" />
                  </button>
                  <button
                    type="button"
                    disabled={selectedItem.locked}
                    aria-label="Nudge forward"
                    onPointerDown={() => startNudgeRepeat("z", 1)}
                    onKeyDown={(e) => handleNudgeKeyDown(e, "z", 1)}
                    onPointerUp={stopNudgeRepeat}
                    onPointerCancel={stopNudgeRepeat}
                    onPointerLeave={stopNudgeRepeat}
                    className="flex min-h-10 min-w-10 touch-none items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white active:bg-[#e58f3c]/30 disabled:opacity-35"
                  >
                    <ArrowDown className="size-4" />
                  </button>
                  <button
                    type="button"
                    disabled={selectedItem.locked}
                    aria-label="Nudge right"
                    onPointerDown={() => startNudgeRepeat("x", 1)}
                    onKeyDown={(e) => handleNudgeKeyDown(e, "x", 1)}
                    onPointerUp={stopNudgeRepeat}
                    onPointerCancel={stopNudgeRepeat}
                    onPointerLeave={stopNudgeRepeat}
                    className="flex min-h-10 min-w-10 touch-none items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white active:bg-[#e58f3c]/30 disabled:opacity-35"
                  >
                    <ArrowRight className="size-4" />
                  </button>
                </div>
              </div>

              {selectedClearanceSpec && selectedClearance && selectedClearance.zones.length > 0 && (
                <div className="flex flex-wrap gap-1 rounded-xl border border-white/10 bg-black/25 p-2">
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
            </div>
          )}

          {activeTab === "mods" && (
            <div className="flex flex-col gap-2">
              <ComponentStylePicker
                selectedItem={selectedItem}
                onUpdateSelected={onUpdateSelected}
                compact
              />
              {selectedItem.kind === "lamp" && (
                <button
                  type="button"
                  onClick={() => onUpdateSelected({ lampOn: !(selectedItem.lampOn ?? true) })}
                  className={cx(
                    "inline-flex items-center justify-between rounded-xl border px-3 py-2 font-mono text-[11px]",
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

              {selectedItem.kind === "laptop" && (
                <div className="flex flex-col gap-2">
                  <div className="flex flex-col gap-1.5">
                    <span className="font-mono text-[9px] uppercase text-white/50">
                      Laptop Type
                    </span>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: "pro_studio", label: "Pro Studio" },
                          { id: "ultrabook", label: "Ultrabook" },
                          { id: "gaming", label: "Gaming" },
                          { id: "convertible", label: "2-in-1" },
                          { id: "rugged", label: "Workstation" },
                        ] as const
                      ).map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => {
                            const preset = CATEGORY_SIZE_PRESETS.laptop.find(
                              (p) => p.id === st.id,
                            );
                            onUpdateSelected({
                              laptopStyle: st.id,
                              ...(preset
                                ? {
                                    label: preset.label,
                                    widthCm: preset.widthCm,
                                    depthCm: preset.depthCm,
                                    heightCm: preset.heightCm,
                                  }
                                : {}),
                            });
                          }}
                          className={cx(
                            "rounded-full border px-2 py-1 font-mono text-[9.5px]",
                            (selectedItem.laptopStyle ?? "pro_studio") === st.id
                              ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                              : "border-white/15 text-white/65",
                          )}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex gap-1">
                      {[
                        { v: true, label: "Open" },
                        { v: false, label: "Closed" },
                      ].map((opt) => (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => onUpdateSelected({ lidOpen: opt.v })}
                          className={cx(
                            "rounded-full border px-3 py-1 font-mono text-[10px]",
                            (selectedItem.lidOpen ?? true) === opt.v
                              ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                              : "border-white/15 text-white/65",
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    {(selectedItem.lidOpen ?? true) && (
                      <label className="flex items-center justify-between gap-2 pt-1">
                        <span className="font-mono text-[9px] uppercase text-white/50">Lid Angle</span>
                        <div className="flex items-center gap-2">
                          <input
                            type="range"
                            min={75}
                            max={140}
                            step={1}
                            value={selectedItem.lidAngleDeg ?? 108}
                            onChange={(e) => onUpdateSelected({ lidAngleDeg: Number(e.target.value) })}
                            className="h-1.5 w-28 cursor-pointer accent-[#e58f3c]"
                          />
                          <span className="w-8 text-right font-mono text-[10px] text-white/75">
                            {Math.round(selectedItem.lidAngleDeg ?? 108)}°
                          </span>
                        </div>
                      </label>
                    )}
                    {items.some((it) => it.kind === "laptop_stand") && !selectedFit?.onStandId && (
                      <button
                        type="button"
                        onClick={() => {
                          const stand = items.find((it) => it.kind === "laptop_stand");
                          if (!stand) return;
                          onUpdateSelected({
                            xCm: stand.xCm,
                            zCm: stand.zCm,
                            rotationDeg: stand.rotationDeg,
                          });
                        }}
                        className="rounded-full border border-[#5ec79a]/40 bg-[#5ec79a]/15 px-3 py-1 font-mono text-[10px] text-[#5ec79a]"
                      >
                        Snap to Stand
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-pressed={Boolean(selectedItem.rgbEnabled)}
                    onClick={() => onUpdateSelected({ rgbEnabled: !selectedItem.rgbEnabled })}
                    className={cx(
                      "inline-flex items-center justify-between rounded-xl border px-3 py-1.5 font-mono text-[10px]",
                      selectedItem.rgbEnabled
                        ? "border-fuchsia-400/70 bg-fuchsia-400/20 text-fuchsia-200"
                        : "border-white/15 bg-white/5 text-white/60",
                    )}
                  >
                    <span>RGB Keyboard Backlight</span>
                    <span>{selectedItem.rgbEnabled ? "ON" : "OFF"}</span>
                  </button>
                </div>
              )}

              {selectedItem.kind === "keyboard" && (
                <div className="flex flex-col gap-2">
                  <div className="flex flex-col gap-1.5">
                    <span className="font-mono text-[9px] uppercase text-white/50">
                      Keyboard Type
                    </span>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: "custom_mech", label: "75% Mech" },
                          { id: "tkl", label: "TKL Pro" },
                          { id: "full", label: "Full-Size" },
                          { id: "compact_60", label: "60% Mini" },
                          { id: "ergo_split", label: "Ergo Split" },
                        ] as const
                      ).map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => {
                            const preset = CATEGORY_SIZE_PRESETS.keyboard.find(
                              (p) => p.id === st.id,
                            );
                            onUpdateSelected({
                              keyboardStyle: st.id,
                              ...(preset
                                ? {
                                    label: preset.label,
                                    widthCm: preset.widthCm,
                                    depthCm: preset.depthCm,
                                    heightCm: preset.heightCm,
                                  }
                                : {}),
                            });
                          }}
                          className={cx(
                            "rounded-full border px-2 py-1 font-mono text-[9.5px]",
                            (selectedItem.keyboardStyle ?? "tkl") === st.id
                              ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                              : "border-white/15 text-white/65",
                          )}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUpdateSelected({ wristRest: !selectedItem.wristRest })}
                    className={cx(
                      "inline-flex items-center justify-between rounded-xl border px-3 py-1.5 font-mono text-[10px]",
                      selectedItem.wristRest
                        ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                        : "border-white/15 bg-white/5 text-white/60",
                    )}
                  >
                    <span>Wrist Rest (+7 cm depth)</span>
                    <span>{selectedItem.wristRest ? "ON" : "OFF"}</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={Boolean(selectedItem.rgbEnabled)}
                    onClick={() => onUpdateSelected({ rgbEnabled: !selectedItem.rgbEnabled })}
                    className={cx(
                      "inline-flex items-center justify-between rounded-xl border px-3 py-1.5 font-mono text-[10px]",
                      selectedItem.rgbEnabled
                        ? "border-fuchsia-400/70 bg-fuchsia-400/20 text-fuchsia-200"
                        : "border-white/15 bg-white/5 text-white/60",
                    )}
                  >
                    <span>RGB Key Lighting</span>
                    <span>{selectedItem.rgbEnabled ? "ON" : "OFF"}</span>
                  </button>
                </div>
              )}

              {selectedItem.kind === "monitor" && (
                <div className="flex flex-col gap-2">
                  <div className="flex flex-col gap-1.5">
                    <span className="font-mono text-[9px] uppercase text-white/50">
                      Monitor Type
                    </span>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: "studio_pro", label: "Studio Pro" },
                          { id: "gaming_oled", label: "Gaming OLED" },
                          { id: "ultrawide", label: "Ultrawide" },
                          { id: "creator_hdr", label: "Creator HDR" },
                          { id: "office_minimal", label: "Office Slim" },
                        ] as const
                      ).map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => {
                            const preset = CATEGORY_SIZE_PRESETS.monitor.find(
                              (p) => p.id === st.id,
                            );
                            onUpdateSelected({
                              ...MONITOR_STYLE_DEFAULTS[st.id],
                              ...(preset
                                ? {
                                    label: preset.label,
                                    widthCm: preset.widthCm,
                                    depthCm: preset.depthCm,
                                    heightCm: preset.heightCm,
                                  }
                                : {}),
                            });
                          }}
                          className={cx(
                            "rounded-full border px-2 py-1 font-mono text-[9.5px]",
                            (selectedItem.monitorStyle ??
                              (selectedItem.widthCm >= 74 ? "ultrawide" : "office_minimal")) ===
                              st.id
                              ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                              : "border-white/15 text-white/65",
                          )}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-pressed={Boolean(selectedItem.rgbEnabled)}
                    onClick={() => onUpdateSelected({ rgbEnabled: !selectedItem.rgbEnabled })}
                    className={cx(
                      "inline-flex items-center justify-between rounded-xl border px-3 py-1.5 font-mono text-[10px]",
                      selectedItem.rgbEnabled
                        ? "border-fuchsia-400/70 bg-fuchsia-400/20 text-fuchsia-200"
                        : "border-white/15 bg-white/5 text-white/60",
                    )}
                  >
                    <span>RGB Rear Bias Lighting</span>
                    <span>{selectedItem.rgbEnabled ? "ON" : "OFF"}</span>
                  </button>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[9px] uppercase text-white/50">Stand</span>
                    <div className="flex gap-1">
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
                          onClick={() => onUpdateSelected({ standType: st.id })}
                          className={cx(
                            "rounded-full border px-2.5 py-1 font-mono text-[9.5px]",
                            (selectedItem.standType ?? "center_foot") === st.id
                              ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                              : "border-white/15 text-white/65",
                          )}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[9px] uppercase text-white/50">Orientation</span>
                    <div className="flex gap-1">
                      {(
                        [
                          { id: "landscape", label: "Landscape" },
                          { id: "portrait", label: "Portrait 90°" },
                        ] as const
                      ).map((ori) => (
                        <button
                          key={ori.id}
                          type="button"
                          onClick={() => onUpdateSelected({ monitorOrientation: ori.id })}
                          className={cx(
                            "rounded-full border px-3 py-1 font-mono text-[10px]",
                            (selectedItem.monitorOrientation ?? "landscape") === ori.id
                              ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                              : "border-white/15 text-white/65",
                          )}
                        >
                          {ori.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1.5 rounded-xl border border-white/10 bg-black/25 p-2.5">
                  <div className="flex items-center justify-between font-mono text-[9px] text-white/65">
                    <span className="uppercase text-white/50">Screen Curve</span>
                    <span className="tabular-nums text-white">{Math.round(selectedItem.monitorCurve ?? 0)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    aria-label="Monitor screen curvature"
                    value={selectedItem.monitorCurve ?? 0}
                    onChange={(e) => onUpdateSelected({ monitorCurve: Number(e.target.value) })}
                    className="h-1.5 w-full cursor-pointer accent-[#e58f3c]"
                  />
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { val: 0, label: "Flat" },
                        { val: 45, label: "1500R" },
                        { val: 85, label: "1000R" },
                      ] as const
                    ).map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => onUpdateSelected({ monitorCurve: preset.val })}
                        className={cx(
                          "rounded-md border py-1 font-mono text-[9px]",
                          Math.abs((selectedItem.monitorCurve ?? 0) - preset.val) <= 5
                            ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                            : "border-white/10 text-white/55",
                        )}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
                </div>
              )}

              {(selectedItem.kind === "monitor" || selectedItem.kind === "laptop") && (() => {
                const hasDisplaySource = items.some(
                  (it) => it.kind === "pc_case" || it.kind === "laptop" || it.kind === "console",
                );
                const eligibleDisplays = items.filter(
                  (it) =>
                    (it.kind === "monitor" && hasDisplaySource) ||
                    (it.kind === "laptop" && (it.lidOpen ?? true)),
                );
                const spannedCount = eligibleDisplays.filter((it) => Boolean(it.screenSpan)).length;
                const needsSource = selectedItem.kind === "monitor" && !hasDisplaySource;
                const isWaiting = Boolean(selectedItem.screenSpan) && !needsSource && spannedCount < 2;
                const isActive = Boolean(selectedItem.screenSpan) && !needsSource && spannedCount >= 2;
                return (
                <div className="flex flex-col gap-2 rounded-xl border border-white/10 bg-black/25 p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-mono text-[9px] uppercase text-white/50">Screen</span>
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        aria-pressed={Boolean(selectedItem.screenSpan)}
                        title={
                          needsSource
                            ? "Add a PC, laptop, or console to power monitor screens"
                            : isWaiting
                              ? "Enable on a 2nd display (or tap Span All) to stretch the wallpaper across screens"
                              : "Stretch one wallpaper seamlessly across 2+ active displays"
                        }
                        onClick={() => onUpdateSelected({ screenSpan: !selectedItem.screenSpan })}
                        className={cx(
                          "min-h-8 rounded-full border px-2.5 py-0.5 font-mono text-[9px] transition-colors",
                          isActive
                            ? "border-[#5ec79a] bg-[#5ec79a]/20 text-[#5ec79a]"
                            : isWaiting || (Boolean(selectedItem.screenSpan) && needsSource)
                              ? "border-[#e58f3c]/70 bg-[#e58f3c]/20 text-[#fbbf77]"
                              : "border-white/15 text-white/60",
                        )}
                      >
                        {isActive
                          ? `Spanning (${spannedCount}/${eligibleDisplays.length})`
                          : Boolean(selectedItem.screenSpan) && needsSource
                            ? "Needs Source"
                            : isWaiting
                              ? `Waiting (${spannedCount}/${eligibleDisplays.length})`
                              : "Span Displays"}
                      </button>
                      {onSpanAllScreens && eligibleDisplays.length >= 2 && spannedCount < eligibleDisplays.length && (
                        <button
                          type="button"
                          onClick={() => onSpanAllScreens(true)}
                          className="min-h-8 rounded-full border border-[#38bdf8]/60 bg-[#38bdf8]/15 px-2.5 py-0.5 font-mono text-[9px] font-medium text-[#7dd3fc]"
                        >
                          {spannedCount >= 2 ? "Add All" : `Span All (${eligibleDisplays.length})`}
                        </button>
                      )}
                    </div>
                  </div>
                  {Boolean(selectedItem.screenSpan) && needsSource && (
                    <p className="font-mono text-[9px] text-[#fbbf77]/80">
                      Add a PC, laptop, or console to drive monitor screens.
                    </p>
                  )}
                  {isActive && (
                    <p className="font-mono text-[9px] text-[#8be0b8]/75">
                      Source: leftmost joined screen (toggle per monitor to keep one separate)
                    </p>
                  )}
                  <div className="flex flex-wrap gap-1">
                    {(["off", "color", "pattern", "animated", "local"] as ScreenModeKind[]).map(
                      (mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => onUpdateSelected({ screenMode: mode })}
                          className={cx(
                            "rounded-full border px-2.5 py-1 font-mono text-[9.5px] capitalize",
                            (selectedItem.screenMode ?? "animated") === mode
                              ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                              : "border-white/10 text-white/60",
                          )}
                        >
                          {mode}
                        </button>
                      ),
                    )}
                  </div>
                  {(selectedItem.screenMode ?? "animated") === "animated" && (
                    <div className="flex flex-wrap gap-1">
                      {ANIMATED_WALLPAPERS.map((anim) => (
                        <button
                          key={anim.id}
                          type="button"
                          onClick={() =>
                            onUpdateSelected({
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
                    <div className="flex flex-wrap gap-1">
                      {SCREEN_PATTERNS.map((pat) => (
                        <button
                          key={pat.id}
                          type="button"
                          onClick={() =>
                            onUpdateSelected({ screenPattern: pat.id as ScreenPatternKind })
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
                    <label className="flex cursor-pointer items-center justify-center rounded-lg border border-dashed border-white/20 bg-black/30 px-2 py-2 font-mono text-[10px] text-white/75">
                      <span>Choose Image / Video</span>
                      <input
                        type="file"
                        accept="image/*,video/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) onLocalMediaSelected(file);
                        }}
                      />
                    </label>
                  )}
                  {(selectedItem.screenMode ?? "animated") !== "off" && (
                    <div className="flex flex-col gap-1 pt-1">
                      <div className="flex items-center justify-between font-mono text-[9px] text-white/65">
                        <span className="uppercase text-white/50">Brightness</span>
                        <span className="tabular-nums text-white">
                          {Math.round((selectedItem.screenBrightness ?? 1.25) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.3}
                        max={2.2}
                        step={0.05}
                        aria-label="Screen brightness"
                        value={selectedItem.screenBrightness ?? 1.25}
                        onChange={(e) =>
                          onUpdateSelected({ screenBrightness: Number(e.target.value) })
                        }
                        className="h-1.5 w-full cursor-pointer accent-[#e58f3c]"
                      />
                    </div>
                  )}
                </div>
                );
              })()}

              {selectedItem.kind === "drawer_unit" && (
                <button
                  type="button"
                  onClick={() => onUpdateSelected({ drawersOpen: !selectedItem.drawersOpen })}
                  className={cx(
                    "rounded-full border px-3 py-1.5 font-mono text-[10px]",
                    selectedItem.drawersOpen
                      ? "border-[#38bdf8] bg-[#38bdf8]/20 text-[#7dd3fc]"
                      : "border-white/15 text-white/80",
                  )}
                >
                  {selectedItem.drawersOpen ? "Close Drawers" : "Open Drawers"}
                </button>
              )}

              {selectedItem.kind === "side_extension" && (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[9px] uppercase text-white/50">Table Type</span>
                    <div className="flex flex-wrap justify-end gap-1">
                      {(
                        [
                          { id: "full_table", label: "Table" },
                          { id: "l_wing", label: "L-Wing" },
                          { id: "open_shelf", label: "Shelf" },
                          { id: "peg_frame", label: "Peg" },
                        ] as const
                      ).map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => onUpdateSelected({ extensionStyle: st.id })}
                          className={cx(
                            "rounded-full border px-2.5 py-1 font-mono text-[9.5px]",
                            (selectedItem.extensionStyle ?? "l_wing") === st.id
                              ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                              : "border-white/15 text-white/65",
                          )}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const deskColor =
                        desk.material === "matte_black"
                          ? "#14171c"
                          : desk.material === "birch"
                            ? "#8f7456"
                            : "#2b1b12";
                      onUpdateSelected({
                        heightCm: desk.heightCm,
                        finishColor: deskColor,
                      });
                    }}
                    className="rounded-xl border border-white/15 bg-white/5 py-1.5 font-mono text-[10px] text-white/85"
                  >
                    Match Main Desk Height &amp; Finish
                  </button>
                </div>
              )}

              {selectedItem.kind === "pc_case" && (
                <div className="flex flex-col gap-2">
                  <div className="flex flex-col gap-1.5">
                    <span className="font-mono text-[9px] uppercase text-white/50">
                      Chassis Style
                    </span>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: "fishtank", label: "Panoramic" },
                          { id: "airflow_mesh", label: "Airflow" },
                          { id: "wood_nordic", label: "Nordic" },
                          { id: "sff_itx", label: "SFF ITX" },
                          { id: "workstation", label: "Pro Tower" },
                        ] as const
                      ).map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => {
                            const preset = CATEGORY_SIZE_PRESETS.pc_case.find(
                              (p) => p.id === st.id,
                            );
                            onUpdateSelected({
                              ...PC_CASE_STYLE_DEFAULTS[st.id],
                              ...(preset
                                ? {
                                    label: preset.label,
                                    widthCm: preset.widthCm,
                                    depthCm: preset.depthCm,
                                    heightCm: preset.heightCm,
                                  }
                                : {}),
                            });
                          }}
                          className={cx(
                            "rounded-full border px-2 py-1 font-mono text-[9.5px]",
                            (selectedItem.pcCaseStyle ?? "fishtank") === st.id
                              ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                              : "border-white/15 text-white/65",
                          )}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const goingUnder = selectedItem.placement !== "under_desk";
                        onUpdateSelected({
                          placement: goingUnder ? "under_desk" : "on_desk",
                          caseShelfEnabled: goingUnder,
                          xCm:
                            goingUnder && Math.abs(selectedItem.xCm) < 25
                              ? Math.round(Math.max(30, desk.widthCm / 2 - 22))
                              : selectedItem.xCm,
                        });
                      }}
                      className={cx(
                        "min-h-9 rounded-full border px-3 py-1.5 font-mono text-[10px]",
                        selectedItem.placement === "under_desk"
                          ? "border-[#38bdf8]/70 bg-[#38bdf8]/20 text-[#7dd3fc]"
                          : "border-white/15 text-white/85",
                      )}
                    >
                      {selectedItem.placement === "under_desk" ? "Under Desk ✓" : "Under Desk"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSelected({
                          panelLook: selectedItem.panelLook === "solid" ? "smoked_glass" : "solid",
                        })
                      }
                      className="min-h-9 rounded-full border border-white/15 px-3 py-1.5 font-mono text-[10px] text-white/85"
                    >
                      {selectedItem.panelLook === "solid" ? "Solid" : "Glass"}
                    </button>
                    <button
                      type="button"
                      aria-pressed={Boolean(selectedItem.rgbEnabled)}
                      onClick={() => onUpdateSelected({ rgbEnabled: !selectedItem.rgbEnabled })}
                      className={cx(
                        "min-h-9 rounded-full border px-3 py-1.5 font-mono text-[10px]",
                        selectedItem.rgbEnabled
                          ? "border-fuchsia-400/70 bg-fuchsia-400/20 text-fuchsia-200"
                          : "border-white/15 text-white/85",
                      )}
                    >
                      RGB
                    </button>
                  </div>
                </div>
              )}

              {selectedItem.kind === "mouse" && (
                <div className="flex flex-col gap-1.5">
                  <span className="font-mono text-[9px] uppercase text-white/50">Mouse Type</span>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: "ergo", label: "Ergo" },
                        { id: "gaming", label: "Gaming" },
                        { id: "minimal", label: "Minimal" },
                        { id: "vertical", label: "Vertical" },
                        { id: "trackball", label: "Trackball" },
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          const preset = CATEGORY_SIZE_PRESETS.mouse.find((p) => p.id === st.id);
                          onUpdateSelected({
                            mouseStyle: st.id,
                            ...(preset
                              ? {
                                  label: `${preset.label} Mouse`,
                                  widthCm: preset.widthCm,
                                  depthCm: preset.depthCm,
                                  heightCm: preset.heightCm,
                                }
                              : {}),
                          });
                        }}
                        className={cx(
                          "rounded-full border px-2 py-1 font-mono text-[9.5px]",
                          (selectedItem.mouseStyle ?? "ergo") === st.id
                            ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                            : "border-white/15 text-white/65",
                        )}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {(selectedItem.kind === "mouse" || selectedItem.kind === "headphone_stand") && (
                <button
                  type="button"
                  aria-pressed={Boolean(selectedItem.rgbEnabled)}
                  onClick={() => onUpdateSelected({ rgbEnabled: !selectedItem.rgbEnabled })}
                  className={cx(
                    "inline-flex items-center justify-between rounded-xl border px-3 py-1.5 font-mono text-[10px]",
                    selectedItem.rgbEnabled
                      ? "border-fuchsia-400/70 bg-fuchsia-400/20 text-fuchsia-200"
                      : "border-white/15 bg-white/5 text-white/60",
                  )}
                >
                  <span>
                    {selectedItem.kind === "mouse"
                      ? "RGB Mouse Lighting"
                      : "RGB Headphones & Stand"}
                  </span>
                  <span>{selectedItem.rgbEnabled ? "ON" : "OFF"}</span>
                </button>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="font-mono text-[9px] uppercase text-white/50">Finish</span>
                <div className="flex flex-wrap items-center justify-end gap-0.5">
                  {HARDWARE_FINISHES.map((fin) => (
                    <button
                      key={fin.id}
                      type="button"
                      title={fin.label}
                      aria-label={`Finish ${fin.label}`}
                      onClick={() => onUpdateSelected({ finishColor: fin.hex })}
                      className="flex min-h-10 min-w-10 items-center justify-center rounded-full"
                    >
                      <span
                        className={cx(
                          "size-5 rounded-full border",
                          selectedItem.finishColor === fin.hex
                            ? "scale-110 border-white ring-1 ring-[#e58f3c]"
                            : "border-white/25",
                        )}
                        style={{ backgroundColor: fin.hex }}
                      />
                    </button>
                  ))}
                  {ACCENT_GLOW_OPTIONS.slice(0, 2).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      aria-label={`Accent ${g.label}`}
                      onClick={() => onUpdateSelected({ accentColor: g.hex })}
                      className="flex min-h-10 min-w-10 items-center justify-center rounded-full"
                    >
                      <span
                        className={cx(
                          "size-5 rounded-full border",
                          selectedItem.accentColor === g.hex
                            ? "scale-110 border-white ring-1 ring-[#e58f3c]"
                            : "border-white/25",
                        )}
                        style={{ backgroundColor: g.hex }}
                      />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === "mark" && markable && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap gap-1">
                {LID_MARK_OPTIONS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onUpdateSelected({ markShape: m.id as LidMarkKind })}
                    className={cx(
                      "min-h-9 rounded-full border px-3 py-1 font-mono text-[10px]",
                      (selectedItem.markShape ?? "none") === m.id
                        ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                        : "border-white/10 text-white/65",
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
                  onChange={(e) => onUpdateSelected({ markInitials: e.target.value })}
                  className="w-full rounded-lg border border-white/15 bg-black/40 px-2.5 py-1.5 font-mono text-base uppercase text-white min-[900px]:text-xs"
                />
              )}
              {(selectedItem.markShape ?? "none") !== "none" && (
                <div className="flex flex-wrap gap-1">
                  {MARK_COLOR_OPTIONS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      title={c.label}
                      aria-label={`Mark color ${c.label}`}
                      onClick={() => onUpdateSelected({ markColor: c.hex })}
                      className="flex min-h-10 min-w-10 items-center justify-center rounded-full"
                    >
                      <span
                        className={cx(
                          "size-5 rounded-full border",
                          (selectedItem.markColor ?? "#eef2f7") === c.hex
                            ? "border-white ring-1 ring-[#e58f3c]"
                            : "border-white/20",
                        )}
                        style={{ backgroundColor: c.hex }}
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
});
