import { memo, useState } from "react";
import { ChevronDown, ChevronRight, Copy, Plus, Trash2 } from "lucide-react";

import {
  ROOM_ITEM_CATALOG,
  ROOM_ITEM_TEMPLATE_MAP,
  ROOM_SCENE_MODE_ORDER,
  ROOM_SCENE_PRESETS,
  createRoomItem,
  moodToDefaultSceneMode,
  resolveRoomDimensions,
  resolveRoomItems,
} from "../core/roomConfig";
import type {
  DeskSpec,
  RoomItem,
  RoomItemKind,
  RoomSceneMode,
  RoomThemeSpec,
  RoomWall,
} from "../core/types";

interface RoomInspectorSectionProps {
  desk: DeskSpec;
  roomTheme: RoomThemeSpec;
  onChangeRoomTheme: (updater: (prev: RoomThemeSpec) => RoomThemeSpec) => void;
  selectedRoomItemId?: string | null;
  onSelectRoomItem?: (id: string | null) => void;
}

const WALLS: { id: RoomWall; label: string }[] = [
  { id: "back", label: "Back" },
  { id: "left", label: "Left" },
  { id: "right", label: "Right" },
  { id: "front", label: "Front" },
];

export const RoomInspectorSection = memo(function RoomInspectorSection({
  desk,
  roomTheme,
  onChangeRoomTheme,
  selectedRoomItemId = null,
  onSelectRoomItem,
}: RoomInspectorSectionProps) {
  const [localExpandedId, setLocalExpandedId] = useState<string | null>(null);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const expandedId = selectedRoomItemId ?? localExpandedId;
  const setExpandedId = (id: string | null) => {
    setLocalExpandedId(id);
    onSelectRoomItem?.(id);
  };

  const dims = resolveRoomDimensions(roomTheme, desk);
  const items = resolveRoomItems(roomTheme);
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
    setExpandedId(null);
    onChangeRoomTheme(() => ({
      mood: preset.mood,
      sceneMode: preset.id,
      wallColor: preset.wallColor,
      floorColor: preset.floorColor,
      accentColor: preset.accentColor,
      dimensions: { ...preset.dimensions },
      items: preset.buildDefaultItems(),
    }));
  };

  const updateItem = (id: string, updater: (item: RoomItem) => RoomItem) => {
    onChangeRoomTheme((prev) => {
      const list = resolveRoomItems(prev);
      return {
        ...prev,
        items: list.map((it) => (it.id === id ? updater(it) : it)),
      };
    });
  };

  const addItem = (kind: RoomItemKind) => {
    const newItem = createRoomItem(kind, {
      xCm: kind === "rug" ? 0 : kind === "window" ? -40 : 120,
      zCm: kind === "rug" ? 20 : kind === "plant" ? -80 : -60,
    });
    onChangeRoomTheme((prev) => ({
      ...prev,
      items: [...resolveRoomItems(prev), newItem],
    }));
    setExpandedId(newItem.id);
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
    setExpandedId(copy.id);
  };

  const deleteItem = (id: string) => {
    onChangeRoomTheme((prev) => ({
      ...prev,
      items: resolveRoomItems(prev).filter((it) => it.id !== id),
    }));
    if (expandedId === id) setExpandedId(null);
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
              <input
                type="number"
                min={field.min}
                max={field.max}
                step={10}
                value={dims[field.key]}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isFinite(val)) {
                    updateDimensions({
                      [field.key]: Math.max(field.min, Math.min(field.max, val)),
                    });
                  }
                }}
                className="w-14 rounded border border-white/15 bg-black/40 px-1.5 py-0.5 text-right font-mono text-[10px] text-white"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Misc Items List + Add Picker */}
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

        <div className="flex max-h-64 flex-col gap-1 overflow-y-auto pr-0.5">
          {items.map((item) => {
            const tpl = ROOM_ITEM_TEMPLATE_MAP[item.kind];
            const isOpen = expandedId === item.id;
            const isWallItem = Boolean(tpl.wallMounted);

            return (
              <div
                key={item.id}
                className="rounded-lg border border-white/10 bg-black/25"
              >
                <div className="flex items-center justify-between gap-1 px-2 py-1.5">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : item.id)}
                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                  >
                    {isOpen ? (
                      <ChevronDown className="size-3 shrink-0 text-white/50" />
                    ) : (
                      <ChevronRight className="size-3 shrink-0 text-white/50" />
                    )}
                    <span className="truncate font-mono text-[10px] text-white/90">
                      {item.label}
                    </span>
                    <span className="ml-auto shrink-0 font-mono text-[9px] text-white/40">
                      {item.mod}
                    </span>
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

                {isOpen && (
                  <div className="flex flex-col gap-2 border-t border-white/10 px-2.5 py-2">
                    {/* Label */}
                    <input
                      type="text"
                      value={item.label}
                      onChange={(e) =>
                        updateItem(item.id, (it) => ({ ...it, label: e.target.value }))
                      }
                      className="rounded border border-white/15 bg-black/40 px-2 py-1 font-mono text-[10px] text-white"
                    />

                    {/* Mods */}
                    {tpl.mods.length > 1 && (
                      <div className="flex flex-wrap gap-1">
                        {tpl.mods.map((mod) => (
                          <button
                            key={mod.id}
                            type="button"
                            onClick={() =>
                              updateItem(item.id, (it) => ({ ...it, mod: mod.id }))
                            }
                            className={`rounded border px-1.5 py-0.5 font-mono text-[9px] ${
                              item.mod === mod.id
                                ? "border-[#e58f3c]/60 bg-[#e58f3c]/20 text-[#fbbf77]"
                                : "border-white/10 bg-white/5 text-white/65 hover:text-white"
                            }`}
                          >
                            {mod.label}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Wall Selector for wall-mounted items */}
                    {isWallItem && (
                      <div className="grid grid-cols-4 gap-1">
                        {WALLS.map((w) => (
                          <button
                            key={w.id}
                            type="button"
                            onClick={() =>
                              updateItem(item.id, (it) => ({ ...it, wall: w.id }))
                            }
                            className={`rounded border py-0.5 font-mono text-[9px] ${
                              (item.wall ?? tpl.defaultWall) === w.id
                                ? "border-[#38bdf8]/60 bg-[#38bdf8]/20 text-[#7dd3fc]"
                                : "border-white/10 bg-white/5 text-white/60 hover:text-white"
                            }`}
                          >
                            {w.label}
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Window Curtain Toggles (Animated!) */}
                    {item.kind === "window" && (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            updateItem(item.id, (it) => ({
                              ...it,
                              curtains: it.curtains === false,
                            }))
                          }
                          className={`flex-1 rounded border py-1 font-mono text-[9px] ${
                            item.curtains !== false
                              ? "border-[#e58f3c]/50 bg-[#e58f3c]/15 text-[#fbbf77]"
                              : "border-white/10 bg-white/5 text-white/60"
                          }`}
                        >
                          Curtains: {item.curtains !== false ? "On" : "Off"}
                        </button>
                        {item.curtains !== false && (
                          <button
                            type="button"
                            onClick={() =>
                              updateItem(item.id, (it) => ({
                                ...it,
                                curtainsOpen: it.curtainsOpen === false,
                              }))
                            }
                            className="flex-1 rounded border border-white/15 bg-white/10 py-1 font-mono text-[9px] text-white hover:bg-white/20"
                          >
                            {item.curtainsOpen !== false ? "Close Curtains" : "Open Curtains"}
                          </button>
                        )}
                      </div>
                    )}

                    {/* Door Swing Toggle (Animated!) */}
                    {item.kind === "door" && (
                      <button
                        type="button"
                        onClick={() =>
                          updateItem(item.id, (it) => ({
                            ...it,
                            doorOpen: !it.doorOpen,
                          }))
                        }
                        className={`rounded border py-1 font-mono text-[9px] ${
                          item.doorOpen
                            ? "border-[#38bdf8]/50 bg-[#38bdf8]/20 text-[#7dd3fc]"
                            : "border-white/15 bg-white/10 text-white hover:bg-white/20"
                        }`}
                      >
                        {item.doorOpen ? "Close Door" : "Open Door"}
                      </button>
                    )}

                    {/* Position / Wall Offset / Rotation */}
                    <div className="grid grid-cols-3 gap-1.5">
                      <label className="flex flex-col gap-0.5 font-mono text-[8px] text-white/50">
                        <span>{isWallItem ? "Offset cm" : "X cm"}</span>
                        <input
                          type="number"
                          step={5}
                          value={item.xCm}
                          onChange={(e) =>
                            updateItem(item.id, (it) => ({
                              ...it,
                              xCm: Number(e.target.value) || 0,
                            }))
                          }
                          className="rounded border border-white/15 bg-black/40 px-1.5 py-0.5 text-[10px] text-white"
                        />
                      </label>
                      {isWallItem && item.kind !== "door" ? (
                        <label className="flex flex-col gap-0.5 font-mono text-[8px] text-white/50">
                          <span>Height Y</span>
                          <input
                            type="number"
                            step={5}
                            value={item.yCm ?? tpl.defaultYCm ?? 120}
                            onChange={(e) =>
                              updateItem(item.id, (it) => ({
                                ...it,
                                yCm: Math.max(0, Number(e.target.value) || 0),
                              }))
                            }
                            className="rounded border border-white/15 bg-black/40 px-1.5 py-0.5 text-[10px] text-white"
                          />
                        </label>
                      ) : !isWallItem ? (
                        <label className="flex flex-col gap-0.5 font-mono text-[8px] text-white/50">
                          <span>Z cm</span>
                          <input
                            type="number"
                            step={5}
                            value={item.zCm}
                            onChange={(e) =>
                              updateItem(item.id, (it) => ({
                                ...it,
                                zCm: Number(e.target.value) || 0,
                              }))
                            }
                            className="rounded border border-white/15 bg-black/40 px-1.5 py-0.5 text-[10px] text-white"
                          />
                        </label>
                      ) : (
                        <div />
                      )}
                      {!isWallItem ? (
                        <label className="flex flex-col gap-0.5 font-mono text-[8px] text-white/50">
                          <span>Rot °</span>
                          <input
                            type="number"
                            step={15}
                            value={item.rotationDeg}
                            onChange={(e) =>
                              updateItem(item.id, (it) => ({
                                ...it,
                                rotationDeg: Number(e.target.value) || 0,
                              }))
                            }
                            className="rounded border border-white/15 bg-black/40 px-1.5 py-0.5 text-[10px] text-white"
                          />
                        </label>
                      ) : (
                        <div />
                      )}
                    </div>

                    {/* Size (W / D / H cm) */}
                    <div className="grid grid-cols-3 gap-1.5">
                      <label className="flex flex-col gap-0.5 font-mono text-[8px] text-white/50">
                        <span>W cm</span>
                        <input
                          type="number"
                          min={12}
                          step={5}
                          value={item.widthCm}
                          onChange={(e) =>
                            updateItem(item.id, (it) => ({
                              ...it,
                              widthCm: Math.max(12, Number(e.target.value) || it.widthCm),
                            }))
                          }
                          className="rounded border border-white/15 bg-black/40 px-1.5 py-0.5 text-[10px] text-white"
                        />
                      </label>
                      <label className="flex flex-col gap-0.5 font-mono text-[8px] text-white/50">
                        <span>D cm</span>
                        <input
                          type="number"
                          min={2}
                          step={5}
                          value={item.depthCm}
                          onChange={(e) =>
                            updateItem(item.id, (it) => ({
                              ...it,
                              depthCm: Math.max(2, Number(e.target.value) || it.depthCm),
                            }))
                          }
                          className="rounded border border-white/15 bg-black/40 px-1.5 py-0.5 text-[10px] text-white"
                        />
                      </label>
                      <label className="flex flex-col gap-0.5 font-mono text-[8px] text-white/50">
                        <span>H cm</span>
                        <input
                          type="number"
                          min={1}
                          step={5}
                          value={item.heightCm}
                          onChange={(e) =>
                            updateItem(item.id, (it) => ({
                              ...it,
                              heightCm: Math.max(1, Number(e.target.value) || it.heightCm),
                            }))
                          }
                          className="rounded border border-white/15 bg-black/40 px-1.5 py-0.5 text-[10px] text-white"
                        />
                      </label>
                    </div>

                    {/* Colors */}
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-1.5 font-mono text-[9px] text-white/70">
                        <input
                          type="color"
                          value={item.color}
                          onChange={(e) =>
                            updateItem(item.id, (it) => ({ ...it, color: e.target.value }))
                          }
                          className="size-4 cursor-pointer rounded border border-white/20 bg-transparent p-0"
                        />
                        <span>Base</span>
                      </label>
                      <label className="flex items-center gap-1.5 font-mono text-[9px] text-white/70">
                        <input
                          type="color"
                          value={item.accentColor}
                          onChange={(e) =>
                            updateItem(item.id, (it) => ({ ...it, accentColor: e.target.value }))
                          }
                          className="size-4 cursor-pointer rounded border border-white/20 bg-transparent p-0"
                        />
                        <span>Accent</span>
                      </label>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
});
