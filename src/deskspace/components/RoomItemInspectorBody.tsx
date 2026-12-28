import { memo, useState } from "react";
import { Copy, Lock, RotateCw, Trash2, Unlock } from "lucide-react";

import { SlidingSegmentedControl } from "@/components/ui/SlidingSegmentedControl";
import { cx } from "@/lib/cx";
import { ROOM_ITEM_TEMPLATE_MAP } from "../core/roomConfig";
import type { RoomItem, RoomWall } from "../core/types";
import { cmToDisplay, displayToCm, formatLen, type LengthUnit } from "../core/units";
import { StepperNumberInput } from "./StepperNumberInput";

const WALLS: { id: RoomWall; label: string }[] = [
  { id: "back", label: "Back" },
  { id: "left", label: "Left" },
  { id: "right", label: "Right" },
  { id: "front", label: "Front" },
];

const FINISH_SWATCHES = [
  { label: "Obsidian", hex: "#1b1f27" },
  { label: "Charcoal", hex: "#353c48" },
  { label: "Walnut", hex: "#5b402d" },
  { label: "Warm Oak", hex: "#9c7450" },
  { label: "Birch", hex: "#d6c3a5" },
  { label: "Chalk", hex: "#e2e6ec" },
  { label: "Sage", hex: "#4d7c68" },
  { label: "Terracotta", hex: "#b45f46" },
  { label: "Amber", hex: "#e58f3c" },
  { label: "Cyan", hex: "#38bdf8" },
];

interface RoomItemInspectorBodyProps {
  item: RoomItem;
  unit: LengthUnit;
  compact?: boolean;
  onUpdate: (patch: Partial<RoomItem>) => void;
  onDuplicate?: () => void;
  onDelete: () => void;
}

export const RoomItemInspectorBody = memo(function RoomItemInspectorBody({
  item,
  unit,
  compact = false,
  onUpdate,
  onDuplicate,
  onDelete,
}: RoomItemInspectorBodyProps) {
  const [tab, setTab] = useState<"size" | "mods">("size");
  const tpl = ROOM_ITEM_TEMPLATE_MAP[item.kind];
  const isWallItem = Boolean(tpl.wallMounted);
  const showMods = tpl.mods.length > 1 && item.kind !== "door";
  const stepCm = unit === "in" ? 1 : 5;
  const heightStepCm = item.kind === "rug" ? (unit === "in" ? 0.5 : 1) : stepCm;

  return (
    <div className="flex flex-col gap-3">
      {!compact && (
        <div className="flex shrink-0 items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="mb-0.5 flex items-center gap-1.5">
              <span className="truncate font-mono text-[9px] uppercase tracking-[0.14em] text-white/45">
                ROOM · {item.kind.replace(/_/g, " ")}
              </span>
              <span className="inline-flex shrink-0 items-center rounded-full bg-[#38bdf8]/18 px-1.5 py-0.5 font-mono text-[8.5px] font-semibold uppercase tracking-[0.08em] text-[#7dd3fc]">
                {isWallItem ? `${item.wall ?? tpl.defaultWall ?? "back"} wall` : "Floor"}
              </span>
            </div>
            <input
              type="text"
              aria-label="Room item name"
              maxLength={40}
              value={item.label}
              onChange={(e) => onUpdate({ label: e.target.value })}
              onBlur={(e) => {
                if (!e.target.value.trim()) {
                  onUpdate({ label: tpl.label });
                }
              }}
              className="w-full truncate border-b border-transparent bg-transparent text-sm font-semibold text-white transition-colors hover:border-white/25 focus:border-[#e58f3c] focus:outline-none"
            />
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => onUpdate({ locked: !item.locked })}
              aria-label={item.locked ? "Unlock room item" : "Lock room item"}
              title={item.locked ? "Unlock to move in 3D" : "Lock position"}
              className={cx(
                "rounded-full p-1.5 transition-colors active:scale-90",
                item.locked
                  ? "bg-[#e58f3c]/18 text-[#fbbf77] hover:bg-[#e58f3c]/28"
                  : "text-white/50 hover:bg-white/10 hover:text-white",
              )}
            >
              {item.locked ? <Lock className="size-3.5" /> : <Unlock className="size-3.5" />}
            </button>
            {onDuplicate && (
              <button
                type="button"
                onClick={onDuplicate}
                aria-label="Duplicate room item"
                title="Duplicate room item"
                className="rounded-full p-1.5 text-white/50 transition-colors hover:bg-white/10 hover:text-white active:scale-90"
              >
                <Copy className="size-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onDelete}
              aria-label="Remove room item"
              title="Remove room item"
              className="group rounded-full p-1.5 text-white/50 transition-colors hover:bg-[#eb7366]/15 hover:text-[#eb7366] active:scale-90"
            >
              <Trash2 className="icon-trash-hover size-3.5" />
            </button>
          </div>
        </div>
      )}

      <div className="shrink-0 rounded-xl border border-white/10 bg-black/25 px-2.5 py-1.5 font-mono text-[10px] text-white/70">
        {formatLen(item.widthCm, unit)} × {formatLen(isWallItem ? item.heightCm : item.depthCm, unit)}
        {!isWallItem && ` · H ${formatLen(item.heightCm, unit)}`}
        {item.locked ? " · Locked (unlock to drag)" : " · Drag in 3D to reposition"}
      </div>

      <SlidingSegmentedControl
        role="tablist"
        ariaLabel="Room item inspector section"
        value={tab}
        onChange={(t) => setTab(t)}
        options={[
          { id: "size", label: "Size" },
          { id: "mods", label: showMods ? "Mods" : "Finish" },
        ]}
        className="grid shrink-0 grid-cols-2 gap-1 rounded-xl border border-white/10 bg-black/30 p-1"
        pillClassName="rounded-lg"
        buttonClassName="py-1 font-mono text-[10px] uppercase tracking-[0.08em]"
        inactiveClassName="text-white/60 hover:text-white"
      />

      {tab === "size" && (
        <div className="flex flex-col gap-2.5">
          {isWallItem && item.kind !== "door" && item.kind !== "window" && (
            <div className="flex flex-col gap-1">
              <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-white/45">
                Mounted Wall
              </span>
              <div className="grid grid-cols-4 gap-1">
                {WALLS.map((w) => {
                  const active = (item.wall ?? tpl.defaultWall ?? "back") === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => onUpdate({ wall: w.id })}
                      className={cx(
                        "spring-pill rounded-lg border py-1 font-mono text-[10px] transition-colors",
                        active
                          ? "border-[#e58f3c]/70 bg-[#e58f3c]/20 text-[#fbbf77]"
                          : "border-white/10 bg-black/25 text-white/65 hover:border-white/25 hover:text-white",
                      )}
                    >
                      {w.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className={cx("grid gap-1.5", isWallItem ? "grid-cols-2" : "grid-cols-3")}>
            <StepperNumberInput
              label={`Width · ${unit}`}
              value={cmToDisplay(item.widthCm, unit)}
              min={cmToDisplay(20, unit)}
              max={cmToDisplay(480, unit)}
              step={stepCm}
              onChange={(v) =>
                onUpdate({ widthCm: Math.max(20, Math.round(displayToCm(v, unit))) })
              }
            />
            {!isWallItem && (
              <StepperNumberInput
                label={`Depth · ${unit}`}
                value={cmToDisplay(item.depthCm, unit)}
                min={cmToDisplay(10, unit)}
                max={cmToDisplay(420, unit)}
                step={stepCm}
                onChange={(v) =>
                  onUpdate({ depthCm: Math.max(10, Math.round(displayToCm(v, unit))) })
                }
              />
            )}
            <StepperNumberInput
              label={`Height · ${unit}`}
              value={cmToDisplay(item.heightCm, unit)}
              min={cmToDisplay(item.kind === "rug" ? 1 : 10, unit)}
              max={cmToDisplay(300, unit)}
              step={heightStepCm}
              onChange={(v) =>
                onUpdate({
                  heightCm: Math.max(item.kind === "rug" ? 1 : 10, Math.round(displayToCm(v, unit))),
                })
              }
            />
          </div>

          {item.kind !== "door" && item.kind !== "window" && (
            <div className="grid grid-cols-2 gap-1.5">
              <StepperNumberInput
                label={`${isWallItem ? "Offset" : "X Pos"} · ${unit}`}
                value={cmToDisplay(item.xCm, unit)}
                min={cmToDisplay(-300, unit)}
                max={cmToDisplay(300, unit)}
                step={stepCm}
                onChange={(v) => onUpdate({ xCm: Math.round(displayToCm(v, unit)) })}
              />
              {isWallItem ? (
                <StepperNumberInput
                  label={`Height Y · ${unit}`}
                  value={cmToDisplay(item.yCm ?? tpl.defaultYCm ?? 120, unit)}
                  min={0}
                  max={cmToDisplay(280, unit)}
                  step={stepCm}
                  onChange={(v) => onUpdate({ yCm: Math.max(0, Math.round(displayToCm(v, unit))) })}
                />
              ) : (
                <StepperNumberInput
                  label={`Z Pos · ${unit}`}
                  value={cmToDisplay(item.zCm, unit)}
                  min={cmToDisplay(-300, unit)}
                  max={cmToDisplay(300, unit)}
                  step={stepCm}
                  onChange={(v) => onUpdate({ zCm: Math.round(displayToCm(v, unit)) })}
                />
              )}
            </div>
          )}

          {!isWallItem && (
            <div className="flex items-end gap-1.5">
              <div className="flex-1">
                <StepperNumberInput
                  label="Rotation · °"
                  value={Math.round(item.rotationDeg)}
                  min={-360}
                  max={360}
                  step={15}
                  onChange={(v) => onUpdate({ rotationDeg: ((Math.round(v) % 360) + 360) % 360 })}
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdate({ rotationDeg: (Math.round(item.rotationDeg) + 90) % 360 })
                }
                className="spring-pill inline-flex h-[34px] shrink-0 items-center gap-1.5 rounded-xl border border-white/15 bg-white/8 px-3 font-mono text-[10px] text-white/85 transition-colors hover:border-[#e58f3c]/60 hover:bg-[#e58f3c]/15 hover:text-white active:scale-95"
              >
                <RotateCw className="size-3" />
                90°
              </button>
            </div>
          )}
        </div>
      )}

      {tab === "mods" && (
        <div className="flex flex-col gap-3">
          {showMods && (
            <div className="flex flex-col gap-1.5">
              <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-white/45">
                Style Variant
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {tpl.mods.map((mod) => {
                  const active = item.mod === mod.id;
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => onUpdate({ mod: mod.id })}
                      className={cx(
                        "spring-pill rounded-xl border px-2.5 py-2 text-left font-mono text-[10px] transition-colors",
                        active
                          ? "border-[#e58f3c]/70 bg-[#e58f3c]/18 text-[#fbbf77]"
                          : "border-white/10 bg-black/25 text-white/70 hover:border-white/25 hover:text-white",
                      )}
                    >
                      {mod.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-white/45">
                Base Finish
              </span>
              <label className="flex cursor-pointer items-center gap-1.5 font-mono text-[9px] text-white/60 hover:text-white">
                <span>Custom</span>
                <input
                  type="color"
                  value={item.color}
                  onChange={(e) => onUpdate({ color: e.target.value })}
                  className="size-4 cursor-pointer rounded border border-white/20 bg-transparent"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {FINISH_SWATCHES.map((sw) => {
                const active = item.color.toLowerCase() === sw.hex.toLowerCase();
                return (
                  <button
                    key={`base-${sw.hex}`}
                    type="button"
                    title={sw.label}
                    aria-label={`Base finish ${sw.label}`}
                    onClick={() => onUpdate({ color: sw.hex })}
                    style={{ backgroundColor: sw.hex }}
                    className={cx(
                      "size-6 rounded-full border transition-transform hover:scale-110",
                      active
                        ? "scale-110 border-[#e58f3c] ring-2 ring-[#e58f3c]/50"
                        : "border-white/20",
                    )}
                  />
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-white/45">
                Accent Finish
              </span>
              <label className="flex cursor-pointer items-center gap-1.5 font-mono text-[9px] text-white/60 hover:text-white">
                <span>Custom</span>
                <input
                  type="color"
                  value={item.accentColor}
                  onChange={(e) => onUpdate({ accentColor: e.target.value })}
                  className="size-4 cursor-pointer rounded border border-white/20 bg-transparent"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {FINISH_SWATCHES.map((sw) => {
                const active = item.accentColor.toLowerCase() === sw.hex.toLowerCase();
                return (
                  <button
                    key={`accent-${sw.hex}`}
                    type="button"
                    title={sw.label}
                    aria-label={`Accent finish ${sw.label}`}
                    onClick={() => onUpdate({ accentColor: sw.hex })}
                    style={{ backgroundColor: sw.hex }}
                    className={cx(
                      "size-6 rounded-full border transition-transform hover:scale-110",
                      active
                        ? "scale-110 border-[#e58f3c] ring-2 ring-[#e58f3c]/50"
                        : "border-white/20",
                    )}
                  />
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
