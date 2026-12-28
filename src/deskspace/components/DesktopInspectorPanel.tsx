import { memo, type PointerEvent as ReactPointerEvent } from "react";
import {
  ChevronDown,
  Copy,
  GripVertical,
  Lightbulb,
  Lock,
  Plus,
  RotateCw,
  Sparkles,
  Trash2,
  Unlock,
  Volume2,
  VolumeX,
} from "lucide-react";
import { toast } from "sonner";

import { SlidingSegmentedControl } from "@/components/ui/SlidingSegmentedControl";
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
  DeskItem,
  DeskSpec,
  ItemFitStatus,
  LidMarkKind,
  RoomItem,
  ScreenModeKind,
  ScreenPatternKind,
  SurfaceFinishStyle,
} from "../core/types";
import { cmToDisplay, displayToCm, formatLen, type LengthUnit } from "../core/units";
import { ComponentStylePicker, getPresetStylePatch } from "./ComponentStylePicker";
import { ReplaceItemPicker } from "./ReplaceItemPicker";
import { RoomItemInspectorBody } from "./RoomItemInspectorBody";
import { StepperNumberInput } from "./StepperNumberInput";
import { StudioSelect } from "./StudioSelect";

interface DesktopInspectorPanelProps {
  panelSurface: string;
  inspectOffset: { x: number; y: number };
  desktopOpen?: boolean;
  desk: DeskSpec;
  items: DeskItem[];
  selectedItem: DeskItem | null;
  selectedRoomItem?: RoomItem | null;
  selectedFit: ItemFitStatus | undefined;
  selectedAdjustment?: AdjustmentSuggestion;
  selectedClearance: ItemClearanceStatus | undefined;
  selectedClearanceSpec: DeskItem["clearance"];
  typedPurpose: string;
  isTyping: boolean;
  soundMuted: boolean;
  inspectorTab: "size" | "mods" | "mark";
  clearanceEditorOpen: boolean;
  unit: LengthUnit;
  markable: boolean;
  rightRailTab?: "inspector" | "scene";
  onSelectRightRailTab?: (tab: "inspector" | "scene") => void;
  onPanelDragStart: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPanelDragMove: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onPanelDragEnd: () => void;
  onResetInspectOffset: () => void;
  onSetInspectorTab: (tab: "size" | "mods" | "mark") => void;
  onToggleClearanceEditor: () => void;
  onToggleSoundMuted: () => void;
  onUpdateDesk: (updater: DeskSpec | ((prev: DeskSpec) => DeskSpec)) => void;
  onUpdateSelected: (patch: Partial<DeskItem>) => void;
  onRotateSelected: () => void;
  onPlacePerfectly: () => void;
  onSetTiltDeg: (deg: number) => void;
  onCopySelected?: () => void;
  onDeleteSelected: () => void;
  onLocalMediaSelected: (file: File) => void;
  onDragMotion: () => void;
  onTriggerPopup: (label: string, color?: string) => void;
  onApplySuggestion: (itemId: string, xCm: number | null, zCm: number | null) => void;
  onAddTable?: () => void;
  onSpanAllScreens?: (enabled: boolean) => void;
  onUpdateRoomItem?: (patch: Partial<RoomItem>) => void;
  onDuplicateRoomItem?: () => void;
  onDeleteRoomItem?: () => void;
}

export const DesktopInspectorPanel = memo(function DesktopInspectorPanel({
  panelSurface,
  inspectOffset,
  desktopOpen = true,
  desk,
  items,
  selectedItem,
  selectedRoomItem = null,
  selectedFit,
  selectedAdjustment,
  selectedClearance,
  selectedClearanceSpec,
  typedPurpose,
  isTyping,
  soundMuted,
  inspectorTab,
  clearanceEditorOpen,
  unit,
  markable,
  rightRailTab = "inspector",
  onSelectRightRailTab,
  onPanelDragStart,
  onPanelDragMove,
  onPanelDragEnd,
  onResetInspectOffset,
  onSetInspectorTab,
  onToggleClearanceEditor,
  onToggleSoundMuted,
  onUpdateDesk,
  onUpdateSelected,
  onRotateSelected,
  onPlacePerfectly,
  onSetTiltDeg,
  onCopySelected,
  onDeleteSelected,
  onLocalMediaSelected,
  onDragMotion,
  onTriggerPopup,
  onApplySuggestion,
  onAddTable,
  onSpanAllScreens,
  onUpdateRoomItem,
  onDuplicateRoomItem,
  onDeleteRoomItem,
}: DesktopInspectorPanelProps) {
  return (
    <aside
      aria-hidden={!desktopOpen}
      style={{
        transform: desktopOpen
          ? `translate3d(${inspectOffset.x}px, ${inspectOffset.y}px, 0) scale(1)`
          : `translate3d(${inspectOffset.x}px, ${inspectOffset.y - 12}px, 0) scale(0.97)`,
      }}
      onPointerDown={onPanelDragStart}
      onPointerMove={onPanelDragMove}
      onPointerUp={onPanelDragEnd}
      onPointerCancel={onPanelDragEnd}
      className={cx(
        panelSurface,
        "thin-scrollbar absolute right-4 top-[4.75rem] z-20 hidden max-h-[calc(100dvh-195px)] w-72 origin-top cursor-grab flex-col gap-3 overflow-y-auto rounded-2xl p-4 transition-[opacity,transform,visibility] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:cursor-grabbing min-[900px]:flex",
        selectedItem
          ? selectedFit && !selectedFit.fits
            ? "border-t-2 border-t-[#eb7366]"
            : selectedClearance?.hasConflict
              ? "border-t-2 border-t-[#e0b354]"
              : "border-t-2 border-t-[#5ec79a]"
          : selectedRoomItem
            ? "border-t-2 border-t-[#38bdf8]"
            : undefined,
        desktopOpen
          ? "pointer-events-auto visible opacity-100"
          : "pointer-events-none invisible opacity-0",
      )}
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 pb-2">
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
            <span className="font-mono text-[9px] uppercase tracking-[0.14em]">Drag Inspector</span>
          )}
        </div>
        {(inspectOffset.x !== 0 || inspectOffset.y !== 0) && (
          <button type="button" onClick={onResetInspectOffset} className="font-mono text-[9px] text-[#e58f3c] hover:text-white">
            Reset
          </button>
        )}
      </div>

      {selectedItem ? (
        <>
          <div className="flex shrink-0 items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="mb-0.5 flex items-center gap-1.5">
                <span className="truncate font-mono text-[9px] uppercase tracking-[0.14em] text-white/45">
                  SPEC · {selectedItem.kind.replace(/_/g, " ")}
                </span>
                <span
                  className={cx(
                    "inline-flex shrink-0 items-center rounded-full px-1.5 py-0.5 font-mono text-[8.5px] font-semibold uppercase tracking-[0.08em]",
                    selectedFit && !selectedFit.fits
                      ? "bg-[#eb7366]/18 text-[#eb7366]"
                      : selectedClearance?.hasConflict
                        ? "bg-[#e0b354]/18 text-[#e0b354]"
                        : "bg-[#5ec79a]/18 text-[#5ec79a]",
                  )}
                >
                  {selectedFit && !selectedFit.fits
                    ? "Overlap"
                    : selectedClearance?.hasConflict
                      ? "Tight"
                      : "Clear"}
                </span>
              </div>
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
                className="w-full truncate border-b border-transparent bg-transparent text-sm font-semibold text-white transition-colors hover:border-white/25 focus:border-[#e58f3c] focus:outline-none"
              />
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => onUpdateSelected({ locked: !selectedItem.locked })}
                aria-label={selectedItem.locked ? "Unlock item position" : "Lock item position"}
                title={selectedItem.locked ? "Unlock item position" : "Lock item position"}
                className={cx(
                  "rounded-full p-1.5 transition-colors",
                  selectedItem.locked
                    ? "bg-[#22c55e]/20 text-[#4ade80] hover:bg-[#22c55e]/30"
                    : "text-white/50 hover:bg-white/10 hover:text-white",
                )}
              >
                {selectedItem.locked ? <Lock className="size-3.5" /> : <Unlock className="size-3.5" />}
              </button>
              <button
                type="button"
                onClick={onToggleSoundMuted}
                aria-label={soundMuted ? "Unmute typing sound" : "Mute typing sound"}
                title={soundMuted ? "Unmute typing sound" : "Mute typing sound"}
                className="rounded-full p-1.5 text-white/50 transition-colors hover:bg-white/10 hover:text-white"
              >
                {soundMuted ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />}
              </button>
              {onCopySelected && (
                <button
                  type="button"
                  onClick={onCopySelected}
                  aria-label="Copy item (⌘C)"
                  title="Copy item (⌘C / ⌘V to paste)"
                  className="rounded-full p-1.5 text-white/50 transition-colors hover:bg-white/10 hover:text-white active:scale-90"
                >
                  <Copy className="size-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={onDeleteSelected}
                aria-label="Remove item"
                className="group rounded-full p-1.5 text-white/50 transition-colors hover:bg-[#eb7366]/15 hover:text-[#eb7366] active:scale-90"
              >
                <Trash2 className="icon-trash-hover size-3.5" />
              </button>
            </div>
          </div>

          <p className="min-h-[34px] shrink-0 break-words rounded-xl border border-white/10 bg-black/25 px-2.5 py-2 font-mono text-[10px] leading-relaxed text-white/75">
            {typedPurpose}
            {isTyping ? <span className="ml-0.5 inline-block h-2.5 w-1 animate-pulse bg-[#e58f3c]" /> : null}
          </p>

          {selectedFit && !selectedFit.fits ? (
            <div className="flex shrink-0 items-start justify-between gap-2 rounded-xl border border-[#eb7366]/40 bg-[#eb7366]/10 px-2.5 py-2 text-[11px] text-[#eb7366]">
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
            <div className="shrink-0 rounded-xl border border-[#5ec79a]/35 bg-[#5ec79a]/10 px-2.5 py-1.5 text-[11px] text-[#5ec79a]">
              {selectedFit?.onStandId
                ? `Stacked cleanly on ${items.find((it) => it.id === selectedFit.onStandId)?.label ?? "stand"}`
                : selectedItem.placement === "under_desk"
                  ? "Clear under desk"
                  : "Fits cleanly on desk"}
            </div>
          )}

          {selectedItem.locked && (
            <div className="flex shrink-0 items-center justify-between rounded-xl border border-[#22c55e]/40 bg-[#22c55e]/12 px-2.5 py-1.5 text-[11px] text-[#4ade80]">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px]">
                <Lock className="size-3" /> Position locked
              </span>
              <button
                type="button"
                onClick={() => onUpdateSelected({ locked: false })}
                className="spring-pill rounded-full border border-[#4ade80]/40 bg-[#4ade80]/15 px-2.5 py-0.5 font-mono text-[10px] font-medium text-[#4ade80] transition-colors hover:bg-[#4ade80]/25 hover:text-white"
              >
                Unlock
              </button>
            </div>
          )}

          <SlidingSegmentedControl
            role="tablist"
            ariaLabel="Inspector section"
            value={inspectorTab}
            onChange={(t) => onSetInspectorTab(t)}
            options={[
              { id: "size", label: "Size" },
              { id: "mods", label: "Mods" },
              ...(markable ? [{ id: "mark" as const, label: "Mark" }] : []),
            ]}
            className="grid shrink-0 grid-cols-3 gap-1 rounded-xl border border-white/10 bg-black/30 p-1"
            pillClassName="rounded-lg"
            buttonClassName="py-1 font-mono text-[10px] uppercase tracking-[0.08em]"
            inactiveClassName="text-white/60 hover:text-white"
          />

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
                        onUpdateSelected({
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
                                  : selectedItem.kind === "mouse" &&
                                      (p.id === "ergo" ||
                                        p.id === "gaming" ||
                                        p.id === "minimal" ||
                                        p.id === "vertical" ||
                                        p.id === "trackball")
                                    ? { mouseStyle: p.id }
                                    : selectedItem.kind === "keyboard" &&
                                        (p.id === "custom_mech" ||
                                          p.id === "tkl" ||
                                          p.id === "full" ||
                                          p.id === "compact_60" ||
                                          p.id === "ergo_split")
                                      ? { keyboardStyle: p.id }
                                      : selectedItem.kind === "laptop" &&
                                          (p.id === "pro_studio" ||
                                            p.id === "ultrabook" ||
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
                      className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 font-mono text-[10px] text-white/80 hover:border-[#e58f3c] hover:text-white"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <ReplaceItemPicker
                currentKind={selectedItem.kind}
                unit={unit}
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
                  toast.success(`Replaced with ${tpl.label}`);
                }}
              />

              <div className="grid grid-cols-3 gap-1.5">
                <StepperNumberInput
                  label={`W · ${unit}`}
                  value={cmToDisplay(selectedItem.widthCm, unit)}
                  min={cmToDisplay(0.4, unit)}
                  max={cmToDisplay(300, unit)}
                  step={unit === "in" ? 0.5 : 1}
                  onChange={(v) => onUpdateSelected({ widthCm: displayToCm(v, unit) })}
                />
                <StepperNumberInput
                  label={`D · ${unit}`}
                  value={cmToDisplay(selectedItem.depthCm, unit)}
                  min={cmToDisplay(0.4, unit)}
                  max={cmToDisplay(300, unit)}
                  step={unit === "in" ? 0.5 : 1}
                  onChange={(v) => onUpdateSelected({ depthCm: displayToCm(v, unit) })}
                />
                <StepperNumberInput
                  label={`H · ${unit}`}
                  value={cmToDisplay(selectedItem.heightCm, unit)}
                  min={cmToDisplay(0.4, unit)}
                  max={cmToDisplay(300, unit)}
                  step={unit === "in" ? 0.5 : 1}
                  onChange={(v) => onUpdateSelected({ heightCm: displayToCm(v, unit) })}
                />
              </div>

              <div className="grid grid-cols-[1fr_auto] items-end gap-2">
                <StepperNumberInput
                  label="Tilt (°)"
                  value={selectedItem.rotationDeg}
                  min={-180}
                  max={180}
                  step={5}
                  onChange={onSetTiltDeg}
                />
                <button
                  type="button"
                  onClick={onRotateSelected}
                  className="group spring-pill inline-flex h-[30px] items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 text-[11px] font-medium text-white hover:border-[#e58f3c]/45 hover:bg-white/10"
                >
                  <RotateCw className="icon-rotate-hover size-3" />
                  <span>+90°</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onPlacePerfectly}
                disabled={selectedItem.locked}
                className="group cta-sheen mt-1 inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-[#5ec79a]/50 bg-[#5ec79a]/12 text-[11px] font-medium text-[#5ec79a] hover:bg-[#5ec79a]/20 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Sparkles className="icon-sparkle-hover size-3.5" aria-hidden="true" />
                <span>Place perfectly — best 1 cm spot</span>
              </button>

              {selectedClearanceSpec && (
                <div className="mt-1 space-y-1.5 rounded-xl border border-white/10 bg-black/25 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      aria-expanded={clearanceEditorOpen}
                      onClick={onToggleClearanceEditor}
                      className="flex min-h-8 items-center gap-1 font-mono text-[9px] uppercase tracking-[0.12em] text-white/55 hover:text-white"
                    >
                      <span>Clearance Envelope</span>
                      <ChevronDown
                        className={cx(
                          "size-3.5 transition-transform duration-200",
                          clearanceEditorOpen && "rotate-180",
                        )}
                        aria-hidden="true"
                      />
                    </button>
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
                  {clearanceEditorOpen && (
                    <div className="grid grid-cols-2 gap-1.5">
                      {selectedClearanceSpec.frontCm !== undefined && (
                        <StepperNumberInput
                          label={`Front · ${unit}`}
                          value={cmToDisplay(selectedClearanceSpec.frontCm, unit)}
                          min={0}
                          max={cmToDisplay(120, unit)}
                          step={unit === "in" ? 1 : 2}
                          onChange={(v) =>
                            onUpdateSelected({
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
                            onUpdateSelected({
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
                            onUpdateSelected({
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
                            onUpdateSelected({
                              clearance: { ...selectedClearanceSpec, swingCm: displayToCm(v, unit) },
                            })
                          }
                        />
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {inspectorTab === "mods" && (
            <div className="flex flex-col gap-2.5">
              <ComponentStylePicker
                selectedItem={selectedItem}
                onUpdateSelected={onUpdateSelected}
              />
              {selectedItem.kind === "lamp" && (
                <button
                  type="button"
                  onClick={() => onUpdateSelected({ lampOn: !(selectedItem.lampOn ?? true) })}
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

              {selectedItem.kind === "laptop" && (
                <>
                  <div className="flex flex-col gap-1">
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
                            const preset = CATEGORY_SIZE_PRESETS.laptop.find((p) => p.id === st.id);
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
                            "rounded-full border px-2 py-0.5 font-mono text-[9px]",
                            (selectedItem.laptopStyle ?? "pro_studio") === st.id
                              ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                              : "border-white/15 text-white/60 hover:text-white",
                          )}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[9px] uppercase text-white/50">Lid State</span>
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
                  {(selectedItem.lidOpen ?? true) && (
                    <label className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[9px] uppercase text-white/50">Lid Angle</span>
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min={75}
                          max={140}
                          step={1}
                          value={selectedItem.lidAngleDeg ?? 108}
                          onChange={(e) => onUpdateSelected({ lidAngleDeg: Number(e.target.value) })}
                          className="h-1.5 w-24 cursor-pointer accent-[#e58f3c]"
                        />
                        <span className="w-8 text-right font-mono text-[10px] text-white/75">
                          {Math.round(selectedItem.lidAngleDeg ?? 108)}°
                        </span>
                      </div>
                    </label>
                  )}
                  <button
                    type="button"
                    aria-pressed={Boolean(selectedItem.rgbEnabled)}
                    onClick={() => onUpdateSelected({ rgbEnabled: !selectedItem.rgbEnabled })}
                    className={cx(
                      "spring-pill inline-flex w-full items-center justify-between rounded-xl border px-3 py-1.5 font-mono text-[10px]",
                      selectedItem.rgbEnabled
                        ? "border-fuchsia-400/70 bg-fuchsia-400/20 text-fuchsia-200"
                        : "border-white/15 bg-white/5 text-white/60",
                    )}
                  >
                    <span>RGB Keyboard Backlight</span>
                    <span>{selectedItem.rgbEnabled ? "ON" : "OFF"}</span>
                  </button>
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
                        toast.success("Snapped laptop to stand");
                      }}
                      className="rounded-full border border-[#5ec79a]/40 bg-[#5ec79a]/15 py-1 font-mono text-[10px] text-[#5ec79a] hover:bg-[#5ec79a]/25"
                    >
                      Snap to Laptop Stand
                    </button>
                  )}
                </>
              )}

              {selectedItem.kind === "monitor" && (
                <div className="flex flex-col gap-2.5">
                  <div className="flex flex-col gap-1">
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
                            "rounded-full border px-2 py-0.5 font-mono text-[9px]",
                            (selectedItem.monitorStyle ??
                              (selectedItem.widthCm >= 74 ? "ultrawide" : "office_minimal")) ===
                              st.id
                              ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                              : "border-white/15 text-white/60 hover:text-white",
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
                      "spring-pill inline-flex w-full items-center justify-between rounded-xl border px-3 py-1.5 font-mono text-[10px]",
                      selectedItem.rgbEnabled
                        ? "border-fuchsia-400/70 bg-fuchsia-400/20 text-fuchsia-200"
                        : "border-white/15 bg-white/5 text-white/60",
                    )}
                  >
                    <span>RGB Rear Bias Lighting</span>
                    <span>{selectedItem.rgbEnabled ? "ON" : "OFF"}</span>
                  </button>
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
                            "spring-pill rounded-full border px-2.5 py-0.5 font-mono text-[10px]",
                            (selectedItem.monitorOrientation ?? "landscape") === ori.id
                              ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                              : "border-white/15 text-white/60 hover:text-white",
                          )}
                        >
                          {ori.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <span className="font-mono text-[9px] uppercase text-white/50">Stand Type</span>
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
                          onClick={() => onUpdateSelected({ standType: st.id })}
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
                            "rounded-md border py-0.5 font-mono text-[9px]",
                            Math.abs((selectedItem.monitorCurve ?? 0) - preset.val) <= 5
                              ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                              : "border-white/10 text-white/55 hover:text-white",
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
                    <span className="font-mono text-[9px] uppercase text-white/50">Screen Wallpaper</span>
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        aria-pressed={Boolean(selectedItem.screenSpan)}
                        title={
                          needsSource
                            ? "Add a PC, laptop, or console to power monitor screens"
                            : isWaiting
                              ? "Enable on a 2nd display (or click Span All) to stretch the wallpaper across screens"
                              : "Stretch one wallpaper seamlessly across 2+ active displays"
                        }
                        onClick={() => onUpdateSelected({ screenSpan: !selectedItem.screenSpan })}
                        className={cx(
                          "rounded-full border px-2 py-0.5 font-mono text-[9px] transition-colors",
                          isActive
                            ? "border-[#5ec79a] bg-[#5ec79a]/20 text-[#5ec79a]"
                            : isWaiting || (Boolean(selectedItem.screenSpan) && needsSource)
                              ? "border-[#e58f3c]/70 bg-[#e58f3c]/20 text-[#fbbf77]"
                              : "border-white/15 text-white/60 hover:text-white",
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
                          className="rounded-full border border-[#38bdf8]/60 bg-[#38bdf8]/15 px-2 py-0.5 font-mono text-[9px] font-medium text-[#7dd3fc] transition-colors hover:bg-[#38bdf8]/25"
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
                          onUpdateSelected({ screenMode: mode.id as ScreenModeKind })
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
                            onUpdateSelected({ animatedWallpaper: anim.id as AnimatedWallpaperKind })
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
                    <label className="flex cursor-pointer flex-col items-center gap-1 rounded-lg border border-dashed border-white/20 bg-black/30 px-2 py-2 text-center font-mono text-[10px] text-white/75 hover:border-white/40">
                      <span>Choose Local Image / Video</span>
                      <span className="text-[9px] text-white/45">Stays on your device</span>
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

                  {(selectedItem.screenMode ?? "animated") !== "off" &&
                    selectedItem.screenMode !== "local" && (
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="font-mono text-[9px] uppercase text-white/50">Screen Color</span>
                        <div className="flex items-center gap-1.5">
                          {ACCENT_GLOW_OPTIONS.map((g) => (
                            <button
                              key={g.id}
                              type="button"
                              onClick={() => onUpdateSelected({ screenColor: g.hex })}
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
                            onChange={(e) => onUpdateSelected({ screenColor: e.target.value })}
                            className="size-4 cursor-pointer rounded-full border-0 bg-transparent p-0"
                          />
                        </div>
                      </div>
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

              {selectedItem.kind === "laptop_stand" && (
                <label className="flex items-center justify-between gap-2 font-mono text-[9px] uppercase tracking-wider text-white/60">
                  <span>Stand tilt</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={0}
                      max={45}
                      step={1}
                      value={selectedItem.standAngleDeg ?? 18}
                      onChange={(e) => onUpdateSelected({ standAngleDeg: Number(e.target.value) })}
                      className="w-24 accent-[#e58f3c]"
                    />
                    <span className="w-8 text-right text-[10px] text-white">
                      {Math.round(selectedItem.standAngleDeg ?? 18)}°
                    </span>
                  </div>
                </label>
              )}

              {selectedItem.kind === "pc_case" && selectedItem.placement === "under_desk" && (
                <div className="flex flex-col gap-2 rounded-xl border border-white/10 bg-black/25 p-2.5">
                  <label className="flex items-center justify-between gap-2 font-mono text-[9px] uppercase tracking-wider text-white/60">
                    <span>Chassis shelf (under desk)</span>
                    <button
                      type="button"
                      onClick={() => onUpdateSelected({ caseShelfEnabled: !selectedItem.caseShelfEnabled })}
                      className={cx(
                        "rounded-full border px-2 py-0.5 text-[9px]",
                        selectedItem.caseShelfEnabled
                          ? "border-[#4ade80] bg-[#4ade80]/15 text-[#86efac]"
                          : "border-white/15 text-white/55",
                      )}
                    >
                      {selectedItem.caseShelfEnabled ? "On" : "Off"}
                    </button>
                  </label>
                  {selectedItem.caseShelfEnabled && (
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          ["caseShelfWidthCm", "W", Math.max(selectedItem.widthCm + 10, 30)],
                          ["caseShelfDepthCm", "D", Math.max(selectedItem.depthCm + 10, 35)],
                          ["caseShelfHeightCm", "H", 8],
                        ] as const
                      ).map(([k, label, def]) => (
                        <label key={k} className="flex flex-col gap-0.5">
                          <span className="font-mono text-[8px] uppercase text-white/35">{label} cm</span>
                          <input
                            type="number"
                            min={10}
                            max={180}
                            value={Math.round((selectedItem[k] as number | undefined) ?? def)}
                            onChange={(e) =>
                              onUpdateSelected({ [k]: Number(e.target.value) } as Partial<DeskItem>)
                            }
                            className="rounded-md border border-white/10 bg-black/35 px-1.5 py-1 font-mono text-[10px] text-white"
                          />
                        </label>
                      ))}
                    </div>
                  )}
                  <p className="text-[9px] text-white/35">
                    Shelf mounts the chassis under the desk. Size it to your case (mATX / mid tower etc.).
                  </p>
                </div>
              )}

              {(selectedItem.kind === "pc_case" || selectedItem.kind === "console") && (
                <>
                  {selectedItem.kind === "pc_case" && (
                    <div className="flex flex-col gap-1">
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
                              "rounded-full border px-2 py-0.5 font-mono text-[9px]",
                              (selectedItem.pcCaseStyle ?? "fishtank") === st.id
                                ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                                : "border-white/15 text-white/60 hover:text-white",
                            )}
                          >
                            {st.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[9px] uppercase text-white/50">Orientation</span>
                    <div className="flex gap-1">
                      {(["upright", "flat"] as const).map((ori) => (
                        <button
                          key={ori}
                          type="button"
                          onClick={() => onUpdateSelected({ orientation: ori })}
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
                      <span className="font-mono text-[9px] uppercase text-white/50">Panel & Zone</span>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSelected({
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
                            "spring-pill rounded-full border px-2.5 py-0.5 font-mono text-[9px] transition-colors",
                            selectedItem.placement === "under_desk"
                              ? "border-[#38bdf8]/70 bg-[#38bdf8]/20 text-[#7dd3fc]"
                              : "border-white/15 text-white/80 hover:border-white/35",
                          )}
                        >
                          {selectedItem.placement === "under_desk" ? "Under-Desk Mount" : "On Desk"}
                        </button>
                        <button
                          type="button"
                          aria-pressed={Boolean(selectedItem.rgbEnabled)}
                          onClick={() => onUpdateSelected({ rgbEnabled: !selectedItem.rgbEnabled })}
                          className={cx(
                            "rounded-full border px-2 py-0.5 font-mono text-[9px]",
                            selectedItem.rgbEnabled
                              ? "border-fuchsia-400/70 bg-fuchsia-400/20 text-fuchsia-200"
                              : "border-white/15 text-white/80 hover:border-white/35",
                          )}
                        >
                          RGB
                        </button>
                      </div>
                    </div>
                  )}
                  {selectedItem.kind === "console" && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[9px] uppercase text-white/50">Vents</span>
                      <div className="flex gap-1">
                        {(["slots", "dots", "clean"] as const).map((v) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() => onUpdateSelected({ ventStyle: v })}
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
                  <span className="font-mono text-[9px] uppercase text-white/50">Shelf Style</span>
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
                        onClick={() => onUpdateSelected({ shelfStyle: st.id })}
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
                    <span className="font-mono text-[9px] uppercase text-white/50">Drawer</span>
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
                            onUpdateSelected({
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
                    <span className="font-mono text-[9px] uppercase text-white/50">Drawers</span>
                    <button
                      type="button"
                      aria-pressed={Boolean(selectedItem.drawersOpen)}
                      onClick={() => {
                        const nextOpen = !selectedItem.drawersOpen;
                        onUpdateSelected({ drawersOpen: nextOpen });
                        onDragMotion();
                        onTriggerPopup(nextOpen ? "DRAWERS OPEN" : "DRAWERS CLOSED", "#38bdf8");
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
                    className="spring-pill rounded-xl border border-white/15 bg-white/5 py-1.5 font-mono text-[10px] text-white/80 hover:border-[#e58f3c]/60 hover:text-white"
                  >
                    Match Main Desk Height &amp; Finish
                  </button>
                </div>
              )}

              {selectedItem.kind === "chair" && (
                <>
                  <div className="flex flex-col gap-1">
                    <span className="font-mono text-[9px] uppercase text-white/50">Chair Type</span>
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
                            onUpdateSelected({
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
                    <span className="font-mono text-[9px] uppercase text-white/50">Base</span>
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
                          onClick={() => onUpdateSelected({ chairBase: b.id })}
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
                    <span className="font-mono text-[9px] uppercase text-white/50">Extras</span>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSelected({ chairArmrests: !(selectedItem.chairArmrests ?? true) })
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
                          onUpdateSelected({ chairHeadrest: !(selectedItem.chairHeadrest ?? true) })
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

              {selectedItem.kind === "phone" && (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[9px] uppercase text-white/50">Placement</span>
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
                          onClick={() => onUpdateSelected({ phoneFaceUp: opt.faceUp })}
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
                  {(selectedItem.lidOpen ?? true) && (
                    <label className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[9px] uppercase text-white/50">Lid Angle</span>
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min={75}
                          max={140}
                          step={1}
                          value={selectedItem.lidAngleDeg ?? 108}
                          onChange={(e) => onUpdateSelected({ lidAngleDeg: Number(e.target.value) })}
                          className="h-1.5 w-24 cursor-pointer accent-[#e58f3c]"
                        />
                        <span className="w-8 text-right font-mono text-[10px] text-white/75">
                          {Math.round(selectedItem.lidAngleDeg ?? 108)}°
                        </span>
                      </div>
                    </label>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[9px] uppercase text-white/50">Cameras</span>
                    <div className="flex gap-1">
                      {([1, 2, 3] as const).map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => onUpdateSelected({ phoneCameraCount: cnt })}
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
                    <span className="font-mono text-[9px] uppercase text-white/50">Screen</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSelected({
                            screenMode: selectedItem.screenMode === "off" ? "animated" : "off",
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
                        onChange={(e) => onUpdateSelected({ screenColor: e.target.value })}
                        className="size-4 cursor-pointer rounded border border-white/20 bg-transparent p-0"
                      />
                    </div>
                  </div>
                </>
              )}

              {selectedItem.kind === "mug" && (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[9px] uppercase text-white/50">Mug Type</span>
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
                          onClick={() => onUpdateSelected({ mugStyle: st.id })}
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
                    <span className="font-mono text-[9px] uppercase text-white/50">Drink</span>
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
                          onClick={() => onUpdateSelected({ mugDrink: dr.id })}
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
                      <span className="tabular-nums text-white">{selectedItem.mugFillPct ?? 78}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={2}
                      value={selectedItem.mugFillPct ?? 78}
                      onChange={(e) => onUpdateSelected({ mugFillPct: Number(e.target.value) })}
                      className="h-1.5 w-full cursor-pointer accent-[#e58f3c]"
                    />
                  </div>
                </>
              )}

              {selectedItem.kind === "pen" && (
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[9px] uppercase text-white/50">Type</span>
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
                          onUpdateSelected({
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

              {selectedItem.kind === "keyboard" && (
                <div className="flex flex-col gap-2">
                  <div className="flex flex-col gap-1">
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
                            "rounded-full border px-2 py-0.5 font-mono text-[9px]",
                            (selectedItem.keyboardStyle ?? "tkl") === st.id
                              ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                              : "border-white/15 text-white/60 hover:text-white",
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
                      "spring-pill inline-flex w-full items-center justify-between rounded-xl border px-3 py-1.5 font-mono text-[10px]",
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
                      "spring-pill inline-flex w-full items-center justify-between rounded-xl border px-3 py-1.5 font-mono text-[10px]",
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

              {selectedItem.kind === "speaker" && (
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[9px] uppercase text-white/50">Setup</span>
                  <div className="flex gap-1">
                    {[
                      { v: false, label: "Single" },
                      { v: true, label: "Pair" },
                    ].map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => onUpdateSelected({ speakerPair: opt.v })}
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

              {selectedItem.kind === "mouse" && (
                <div className="flex flex-col gap-2">
                  <div className="flex flex-col gap-1">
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
                            "rounded-full border px-2 py-0.5 font-mono text-[9px]",
                            (selectedItem.mouseStyle ?? "ergo") === st.id
                              ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                              : "border-white/15 text-white/60 hover:text-white",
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
                      "spring-pill inline-flex w-full items-center justify-between rounded-xl border px-3 py-1.5 font-mono text-[10px]",
                      selectedItem.rgbEnabled
                        ? "border-fuchsia-400/70 bg-fuchsia-400/20 text-fuchsia-200"
                        : "border-white/15 bg-white/5 text-white/60",
                    )}
                  >
                    <span>RGB Mouse Lighting</span>
                    <span>{selectedItem.rgbEnabled ? "ON" : "OFF"}</span>
                  </button>
                </div>
              )}

              {selectedItem.kind === "headphone_stand" && (
                <button
                  type="button"
                  aria-pressed={Boolean(selectedItem.rgbEnabled)}
                  onClick={() => onUpdateSelected({ rgbEnabled: !selectedItem.rgbEnabled })}
                  className={cx(
                    "spring-pill inline-flex w-full items-center justify-between rounded-xl border px-3 py-1.5 font-mono text-[10px]",
                    selectedItem.rgbEnabled
                      ? "border-fuchsia-400/70 bg-fuchsia-400/20 text-fuchsia-200"
                      : "border-white/15 bg-white/5 text-white/60",
                  )}
                >
                  <span>RGB Headphones &amp; Stand</span>
                  <span>{selectedItem.rgbEnabled ? "ON" : "OFF"}</span>
                </button>
              )}

              {selectedItem.kind === "notebook" && (
                <div className="flex flex-col gap-1.5 rounded-xl border border-white/10 bg-black/25 p-2.5">
                  <span className="font-mono text-[9px] uppercase text-white/50">Cover Note</span>
                  <input
                    type="text"
                    maxLength={22}
                    placeholder="Short title"
                    value={selectedItem.noteTitle ?? ""}
                    onChange={(e) => onUpdateSelected({ noteTitle: e.target.value })}
                    className="rounded-lg border border-white/15 bg-black/40 px-2 py-1 text-xs text-white"
                  />
                  <input
                    type="text"
                    maxLength={48}
                    placeholder="1–2 line reminder"
                    value={selectedItem.noteBody ?? ""}
                    onChange={(e) => onUpdateSelected({ noteBody: e.target.value })}
                    className="rounded-lg border border-white/15 bg-black/40 px-2 py-1 text-[11px] text-white/80"
                  />
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="font-mono text-[9px] uppercase text-white/50">Finish</span>
                <div className="flex items-center gap-1.5">
                  {HARDWARE_FINISHES.map((fin) => (
                    <button
                      key={fin.id}
                      type="button"
                      title={fin.label}
                      onClick={() => onUpdateSelected({ finishColor: fin.hex })}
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
                    onChange={(e) => onUpdateSelected({ finishColor: e.target.value })}
                    className="size-4 cursor-pointer rounded-full border border-white/20 bg-transparent p-0"
                  />
                </div>
              </div>

              {(selectedItem.kind === "console" || selectedItem.kind === "speaker") && (
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[9px] uppercase text-white/50">Texture</span>
                  <div className="flex gap-1">
                    {(["matte", "gloss", "soft_touch"] as SurfaceFinishStyle[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => onUpdateSelected({ finishStyle: st })}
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
                  <span className="font-mono text-[9px] uppercase text-white/50">Accent LED</span>
                  <div className="flex items-center gap-1.5">
                    {ACCENT_GLOW_OPTIONS.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => onUpdateSelected({ accentColor: g.hex })}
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

          {inspectorTab === "mark" && markable && (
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
                      onClick={() => onUpdateSelected({ markShape: m.id as LidMarkKind })}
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
                    onChange={(e) => onUpdateSelected({ markInitials: e.target.value })}
                    className="mt-1.5 w-full rounded-lg border border-white/15 bg-black/40 px-2 py-1 font-mono text-[11px] uppercase text-white"
                  />
                )}

                {(selectedItem.markShape ?? "none") !== "none" && (
                  <div className="mt-2">
                    <span className="mb-1 block font-mono text-[8px] uppercase tracking-wider text-white/45">
                      Mark color
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {MARK_COLOR_OPTIONS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          title={c.label}
                          onClick={() => onUpdateSelected({ markColor: c.hex })}
                          className={cx(
                            "size-5 rounded-full border transition-transform hover:scale-110",
                            (selectedItem.markColor ?? "#eef2f7") === c.hex
                              ? "border-white ring-1 ring-[#e58f3c]"
                              : "border-white/20",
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
                      onChange={(e) => onUpdateSelected({ markSize: Number(e.target.value) })}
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
                      onChange={(e) => onUpdateSelected({ markOpacity: Number(e.target.value) })}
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
                      onChange={(e) => onUpdateSelected({ markOffsetX: Number(e.target.value) })}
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
                      onChange={(e) => onUpdateSelected({ markOffsetY: Number(e.target.value) })}
                      className="w-28 accent-[#e58f3c]"
                    />
                  </label>
                </div>
              )}
            </div>
          )}
        </>
      ) : selectedRoomItem && onUpdateRoomItem && onDeleteRoomItem ? (
        <RoomItemInspectorBody
          item={selectedRoomItem}
          unit={unit}
          onUpdate={onUpdateRoomItem}
          onDuplicate={onDuplicateRoomItem}
          onDelete={onDeleteRoomItem}
        />
      ) : (
        <>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p
                className={cx(
                  "truncate font-mono text-[9px] uppercase tracking-[0.14em]",
                  desk.locked ? "text-[#4ade80]" : "text-white/50",
                )}
              >
                Desk · {desk.locked ? "Locked" : "Drag Green Arrows"}
              </p>
              <h2 className="truncate text-sm font-semibold text-white">{desk.label}</h2>
            </div>
            <button
              type="button"
              onClick={() => onUpdateDesk((d) => ({ ...d, locked: !d.locked }))}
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
            <div className="flex items-center justify-between rounded-xl border border-[#22c55e]/40 bg-[#22c55e]/12 px-2.5 py-1.5 text-[11px] text-[#4ade80]">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px]">
                <Lock className="size-3" /> Desk locked
              </span>
              <button
                type="button"
                onClick={() => onUpdateDesk((d) => ({ ...d, locked: false }))}
                className="spring-pill rounded-full border border-[#4ade80]/40 bg-[#4ade80]/15 px-2.5 py-0.5 font-mono text-[10px] font-medium text-[#4ade80] transition-colors hover:bg-[#4ade80]/25 hover:text-white"
              >
                Unlock
              </button>
            </div>
          )}
          <StudioSelect
            label="Desk Preset"
            ariaLabel="Desk preset"
            value={DESK_PRESETS.some((p) => p.id === desk.id) ? desk.id : "custom"}
            options={[
              ...(desk.id === "custom"
                ? [{ value: "custom", label: "Custom", meta: `${desk.widthCm}×${desk.depthCm} cm` }]
                : []),
              ...DESK_PRESETS.map((preset) => {
                const [name, dims] = preset.label.split(" · ");
                return {
                  value: preset.id,
                  label: name ?? preset.label,
                  meta: dims ? `${dims} cm` : `${preset.widthCm}×${preset.depthCm} cm`,
                };
              }),
            ]}
            onChange={(val) => {
              const preset = DESK_PRESETS.find((p) => p.id === val);
              if (!preset) return;
              onUpdateDesk((d) => ({
                ...preset,
                xCm: d.xCm,
                zCm: d.zCm,
                rotationDeg: d.rotationDeg,
              }));
            }}
          />
          <div className="grid grid-cols-2 gap-1.5 pt-1">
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
          {(desk.xCm !== 0 || desk.zCm !== 0 || desk.rotationDeg !== 0) && (
            <button
              type="button"
              onClick={() => onUpdateDesk((d) => ({ ...d, xCm: 0, zCm: 0, rotationDeg: 0 }))}
              className="rounded-full border border-white/15 py-1 font-mono text-[10px] text-white/75 hover:border-white/30 hover:text-white"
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
                className="spring-pill inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#e58f3c]/50 bg-[#e58f3c]/15 py-1.5 font-mono text-[10px] font-medium text-white transition-colors hover:bg-[#e58f3c]/25"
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
          <div className="flex items-center gap-1.5 pt-1">
            {(
              [
                { id: "walnut", label: "Walnut", swatch: "#5c3d28" },
                { id: "matte_black", label: "Obsidian", swatch: "#171a21" },
                { id: "birch", label: "Birch", swatch: "#d9b88c" },
              ] as const
            ).map((mat) => (
              <button
                key={mat.id}
                type="button"
                onClick={() => onUpdateDesk((d) => ({ ...d, material: mat.id }))}
                className={cx(
                  "inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border py-1 font-mono text-[10px] transition-colors",
                  desk.material === mat.id
                    ? "border-[#e58f3c] bg-[#e58f3c]/15 text-white"
                    : "border-white/15 text-white/60 hover:text-white",
                )}
              >
                <span
                  aria-hidden="true"
                  className="size-2.5 shrink-0 rounded-full border border-white/25"
                  style={{ backgroundColor: mat.swatch }}
                />
                <span>{mat.label}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-2 rounded-xl border border-white/10 bg-black/25 p-2.5">
            <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-white/45">
              Desk Mods
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                aria-pressed={Boolean(desk.underDeskLed)}
                onClick={() =>
                  onUpdateDesk((d) => ({ ...d, underDeskLed: !d.underDeskLed }))
                }
                className={cx(
                  "spring-pill inline-flex items-center justify-center gap-1.5 rounded-xl border py-1.5 font-mono text-[10px] transition-colors",
                  desk.underDeskLed
                    ? "border-[#38bdf8]/65 bg-[#38bdf8]/18 text-[#7dd3fc]"
                    : "border-white/15 bg-black/25 text-white/70 hover:text-white",
                )}
              >
                <span
                  className="size-2 rounded-full"
                  style={{ backgroundColor: desk.ledColor ?? "#38bdf8" }}
                />
                <span>LED Strip</span>
              </button>
              <button
                type="button"
                aria-pressed={Boolean(desk.cableTray)}
                onClick={() =>
                  onUpdateDesk((d) => ({ ...d, cableTray: !d.cableTray }))
                }
                className={cx(
                  "spring-pill inline-flex items-center justify-center gap-1.5 rounded-xl border py-1.5 font-mono text-[10px] transition-colors",
                  desk.cableTray
                    ? "border-[#5ec79a]/65 bg-[#5ec79a]/18 text-[#8be0b8]"
                    : "border-white/15 bg-black/25 text-white/70 hover:text-white",
                )}
              >
                <span>Cable Tray</span>
              </button>
            </div>
            {desk.underDeskLed && (
              <div className="flex items-center justify-between gap-1.5 pt-0.5">
                <span className="font-mono text-[9px] text-white/50">LED Color</span>
                <div className="flex items-center gap-1.5">
                  {["#38bdf8", "#e58f3c", "#a78bfa", "#5ec79a", "#f43f5e"].map((col) => (
                    <button
                      key={col}
                      type="button"
                      aria-label={`Set under-desk LED color ${col}`}
                      onClick={() => onUpdateDesk((d) => ({ ...d, ledColor: col }))}
                      className={cx(
                        "size-4 rounded-full border transition-transform hover:scale-110",
                        (desk.ledColor ?? "#38bdf8") === col
                          ? "scale-110 border-white ring-1 ring-white/50"
                          : "border-white/25",
                      )}
                      style={{ backgroundColor: col }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </aside>
  );
});
