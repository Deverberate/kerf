import { memo, useState } from "react";
import { Copy, Plus, SlidersHorizontal, Trash2 } from "lucide-react";

import {
  ROOM_ITEM_CATALOG,
  ROOM_ITEM_TEMPLATE_MAP,
  ROOM_SCENE_MODE_ORDER,
  ROOM_SCENE_PRESETS,
  buildRoomItemsForSetup,
  createRoomItem,
  findFreeRoomItemSpot,
  moodToDefaultSceneMode,
  resolveRoomDimensions,
  resolveRoomItems,
} from "../core/roomConfig";
import type {
  DeskItem,
  DeskSpec,
  RoomItem,
  RoomItemKind,
  RoomSceneMode,
  RoomThemeSpec,
} from "../core/types";

interface RoomInspectorSectionProps {
  desk: DeskSpec;
  deskItems?: readonly DeskItem[];
  roomTheme: RoomThemeSpec;
  onChangeRoomTheme: (updater: (prev: RoomThemeSpec) => RoomThemeSpec) => void;
  selectedRoomItemId?: string | null;
  onSelectRoomItem?: (id: string | null) => void;
}

export const RoomInspectorSection = memo(function RoomInspectorSection({
  desk,
  deskItems = [],
  roomTheme,
  onChangeRoomTheme,
  selectedRoomItemId = null,
  onSelectRoomItem,
}: RoomInspectorSectionProps) {
  const [addMenuOpen, setAddMenuOpen] = useState(false);

  const dims = resolveRoomDimensions(roomTheme, desk);
  const items = resolveRoomItems(roomTheme, desk, deskItems);
  const activeMode: RoomSceneMode =
    roomTheme.sceneMode ?? moodToDefaultSceneMode(roomTheme.mood);

  const updateDimensions = (patch: Partial<typeof dims>) => {
    onChangeRoomTheme((prev) => {
      const current = resolveRoomDimensions(prev, desk);
      return {
        ...prev,
        dimensions: { ...current, ...patch },
      };
    });
  };

  const applyScenePreset = (mode: RoomSceneMode) => {
    const preset = ROOM_SCENE_PRESETS[mode];
    const nextThemeBase: RoomThemeSpec = {
      mood: preset.mood,
      sceneMode: preset.id,
      wallColor: preset.wallColor,
      floorColor: preset.floorColor,
      accentColor: preset.accentColor,
      dimensions: { ...preset.dimensions },
    };
    const resolvedDims = resolveRoomDimensions(nextThemeBase, desk);
    const resolvedItems = buildRoomItemsForSetup(mode, desk, deskItems, resolvedDims);
    onSelectRoomItem?.(null);
    onChangeRoomTheme(() => ({
      ...nextThemeBase,
      dimensions: resolvedDims,
      items: resolvedItems,
    }));
  };

  const addItem = (kind: RoomItemKind) => {
    const rawItem = createRoomItem(kind, {
      xCm: kind === "rug" ? 0 : kind === "window" ? -40 : 160,
      zCm: kind === "rug" ? 22 : kind === "plant" ? -120 : -120,
    });
    const placedItem = findFreeRoomItemSpot(rawItem, items, desk, deskItems, dims);
    onChangeRoomTheme((prev) => ({
      ...prev,
      items: [...resolveRoomItems(prev, desk, deskItems), placedItem],
    }));
    onSelectRoomItem?.(placedItem.id);
    setAddMenuOpen(false);
  };

  const duplicateItem = (item: RoomItem) => {
    const copy = createRoomItem(item.kind, {
      ...item,
      id: undefined,
      label: `${item.label} copy`,
      xCm: Math.min(400, item.xCm + 28),
      zCm: Math.min(400, item.zCm + 20),
    });
    onChangeRoomTheme((prev) => ({
      ...prev,
      items: [...resolveRoomItems(prev), copy],
    }));
    onSelectRoomItem?.(copy.id);
  };

  const deleteItem = (id: string) => {
    onChangeRoomTheme((prev) => ({
      ...prev,
      items: resolveRoomItems(prev).filter((it) => it.id !== id),
    }));
    if (selectedRoomItemId === id) onSelectRoomItem?.(null);
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Room Modes */}
      <div>
        <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-white/50">
          Room Mode
        </span>
        <div className="mt-1.5 grid grid-cols-2 gap-1">
          {ROOM_SCENE_MODE_ORDER.map((mode) => {
            const preset = ROOM_SCENE_PRESETS[mode];
            const selected = activeMode === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => applyScenePreset(mode)}
                className={`rounded-lg border px-2 py-1.5 text-left font-mono text-[10px] transition-colors ${
                  selected
                    ? "border-[#e58f3c]/60 bg-[#e58f3c]/18 text-[#fbbf77]"
                    : "border-white/10 bg-black/25 text-white/75 hover:border-white/25 hover:text-white"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Room Dimensions */}
      <div className="rounded-xl border border-white/10 bg-black/25 p-2.5">
        <div className="mb-2 flex items-center justify-between">
          <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-white/55">
            Room Size (cm)
          </span>
          <span className="font-mono text-[9px] text-white/45">
            {(dims.widthCm / 100).toFixed(1)}×{(dims.depthCm / 100).toFixed(1)}×{(dims.heightCm / 100).toFixed(1)}m
          </span>
        </div>
        <div className="flex flex-col gap-2">
          {(
            [
              { key: "widthCm", label: "Width", min: Math.max(260, desk.widthCm + 120), max: 900 },
              { key: "depthCm", label: "Depth", min: Math.max(260, desk.depthCm + 140), max: 900 },
              { key: "heightCm", label: "Height", min: 210, max: 420 },
            ] as const
          ).map((field) => (
            <div key={field.key} className="flex items-center gap-2">
              <span className="w-11 font-mono text-[9px] text-white/65">{field.label}</span>
              <input
                type="range"
                min={field.min}
                max={field.max}
                step={10}
                value={dims[field.key]}
                onChange={(e) => updateDimensions({ [field.key]: Number(e.target.value) })}
                className="h-1.5 flex-1 cursor-pointer accent-[#e58f3c]"
              />
              <span className="w-11 text-right font-mono text-[10px] text-white/80">
                {dims[field.key]}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Room Items List + Add Picker (click any item to inspect in main Inspector) */}
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-white/50">
            Room Items ({items.length})
          </span>
          <button
            type="button"
            onClick={() => setAddMenuOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded-full border border-[#e58f3c]/40 bg-[#e58f3c]/15 px-2 py-0.5 font-mono text-[9px] text-[#fbbf77] hover:bg-[#e58f3c]/25"
          >
            <Plus className="size-2.5" />
            <span>Add</span>
          </button>
        </div>

        {addMenuOpen && (
          <div className="mb-2 flex flex-wrap gap-1 rounded-xl border border-white/15 bg-black/40 p-2">
            {ROOM_ITEM_CATALOG.map((tpl) => (
              <button
                key={tpl.kind}
                type="button"
                onClick={() => addItem(tpl.kind)}
                className="rounded-md border border-white/10 bg-white/5 px-2 py-1 font-mono text-[9px] text-white/85 hover:border-[#e58f3c]/50 hover:bg-[#e58f3c]/15 hover:text-white"
              >
                + {tpl.label}
              </button>
            ))}
          </div>
        )}

        <div className="thin-scrollbar flex max-h-60 flex-col gap-1 overflow-y-auto pr-0.5">
          {items.map((item) => {
            const tpl = ROOM_ITEM_TEMPLATE_MAP[item.kind];
            const isSelected = selectedRoomItemId === item.id;
            const isWallItem = Boolean(tpl.wallMounted);

            return (
              <div
                key={item.id}
                className={`flex items-center justify-between gap-1 rounded-xl border px-2 py-1.5 transition-colors ${
                  isSelected
                    ? "border-[#38bdf8]/60 bg-[#38bdf8]/12"
                    : "border-white/10 bg-black/25 hover:border-white/20"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectRoomItem?.(item.id)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <span
                    className="size-2.5 shrink-0 rounded-full border border-white/25"
                    style={{ backgroundColor: item.color }}
                    aria-hidden="true"
                  />
                  <span className="truncate font-mono text-[10px] text-white/90">
                    {item.label}
                  </span>
                  <span className="ml-auto shrink-0 font-mono text-[9px] text-white/40">
                    {item.widthCm}×{isWallItem ? item.heightCm : item.depthCm}
                  </span>
                  <SlidersHorizontal className="size-2.5 shrink-0 text-white/35" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  title="Duplicate"
                  onClick={() => duplicateItem(item)}
                  className="rounded p-1 text-white/45 hover:bg-white/10 hover:text-white"
                >
                  <Copy className="size-2.5" />
                </button>
                <button
                  type="button"
                  title="Delete"
                  onClick={() => deleteItem(item.id)}
                  className="rounded p-1 text-white/45 hover:bg-red-500/20 hover:text-red-300"
                >
                  <Trash2 className="size-2.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
});
