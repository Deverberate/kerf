import { cx } from "@/lib/cx";
import { CATEGORY_SIZE_PRESETS } from "../core/presets";
import type { DeskItem, DeskItemKind } from "../core/types";

interface StyleOption {
  id: string;
  label: string;
  extra?: Partial<DeskItem>;
}

interface ComponentStyleConfig {
  title: string;
  field: keyof DeskItem;
  defaultValue: string;
  options: readonly StyleOption[];
}

export const COMPONENT_STYLE_CONFIGS: Partial<Record<DeskItemKind, ComponentStyleConfig>> = {
  speaker: {
    title: "Speaker Style",
    field: "speakerStyle",
    defaultValue: "studio_monitor",
    options: [
      { id: "studio_monitor", label: "Studio Mon" },
      { id: "bookshelf_wood", label: "Bookshelf" },
      { id: "rgb_compact", label: "RGB Mini", extra: { rgbEnabled: true } },
      { id: "soundbar", label: "Soundbar", extra: { speakerPair: false } },
    ],
  },
  microphone: {
    title: "Mic Style",
    field: "micStyle",
    defaultValue: "broadcast_dynamic",
    options: [
      { id: "broadcast_dynamic", label: "Broadcast" },
      { id: "studio_condenser", label: "Condenser" },
      { id: "usb_rgb", label: "USB RGB", extra: { rgbEnabled: true } },
      { id: "retro_ribbon", label: "Retro" },
    ],
  },
  mic_arm: {
    title: "Arm Style",
    field: "micArmStyle",
    defaultValue: "low_profile",
    options: [
      { id: "low_profile", label: "Low-Profile" },
      { id: "scissor_boom", label: "Scissor" },
      { id: "studio_tube", label: "Studio Tube" },
    ],
  },
  audio_interface: {
    title: "Interface Style",
    field: "audioInterfaceStyle",
    defaultValue: "studio_2in",
    options: [
      { id: "studio_2in", label: "2-In Studio" },
      { id: "pro_4in", label: "Pro 4-In" },
      { id: "broadcast_mixer", label: "Mixer" },
    ],
  },
  headphone_stand: {
    title: "Stand Style",
    field: "standStyle",
    defaultValue: "u_arch",
    options: [
      { id: "u_arch", label: "U-Arch" },
      { id: "post", label: "Metal Post" },
      { id: "walnut_arch", label: "Walnut" },
      { id: "rgb_tower", label: "RGB Tower", extra: { rgbEnabled: true } },
    ],
  },
  lamp: {
    title: "Lamp Style",
    field: "lampStyle",
    defaultValue: "architect_arm",
    options: [
      { id: "architect_arm", label: "Architect" },
      { id: "halo_bar", label: "Halo Bar" },
      { id: "mushroom_dome", label: "Mushroom" },
      { id: "banker_task", label: "Banker" },
    ],
  },
  laptop_stand: {
    title: "Stand Style",
    field: "laptopStandStyle",
    defaultValue: "a_frame",
    options: [
      { id: "a_frame", label: "A-Frame" },
      { id: "z_arm", label: "Z-Arm" },
      { id: "vertical_dock", label: "Vertical" },
      { id: "walnut_steel", label: "Walnut" },
    ],
  },
  mousepad: {
    title: "Mat Style",
    field: "mousepadStyle",
    defaultValue: "fabric_stitched",
    options: [
      { id: "fabric_stitched", label: "Stitched" },
      { id: "rgb_edge", label: "RGB Edge", extra: { rgbEnabled: true } },
      { id: "leather_felt", label: "Leather" },
      { id: "glass_speed", label: "Glass" },
    ],
  },
  notebook: {
    title: "Notebook Style",
    field: "notebookStyle",
    defaultValue: "hardcover",
    options: [
      { id: "hardcover", label: "Hardcover" },
      { id: "spiral_pad", label: "Spiral" },
      { id: "open_spread", label: "Open Spread" },
      { id: "leather_folio", label: "Folio" },
    ],
  },
  piano_keyboard: {
    title: "Piano Style",
    field: "pianoStyle",
    defaultValue: "stage_piano",
    options: [
      { id: "stage_piano", label: "Stage 88" },
      { id: "midi_synth", label: "MIDI Synth" },
      { id: "digital_console", label: "Console" },
    ],
  },
  console: {
    title: "Console Style",
    field: "consoleStyle",
    defaultValue: "slim_media",
    options: [
      { id: "tower_blade", label: "Tower Blade" },
      { id: "monolith_cube", label: "Monolith" },
      { id: "slim_media", label: "Slim Media" },
      { id: "handheld_dock", label: "Handheld" },
    ],
  },
  printer: {
    title: "Printer Style",
    field: "printerStyle",
    defaultValue: "all_in_one",
    options: [
      { id: "laser_office", label: "Laser" },
      { id: "all_in_one", label: "All-in-One" },
      { id: "photo_pro", label: "Photo Pro" },
    ],
  },
  printer_3d: {
    title: "3D Printer Style",
    field: "printer3dStyle",
    defaultValue: "corexy_enclosed",
    options: [
      { id: "bedslinger", label: "Bedslinger" },
      { id: "corexy_enclosed", label: "CoreXY" },
      { id: "resin_sla", label: "Resin SLA" },
    ],
  },
  scanner: {
    title: "Scanner Style",
    field: "scannerStyle",
    defaultValue: "flatbed_slim",
    options: [
      { id: "flatbed_slim", label: "Flatbed" },
      { id: "sheet_fed", label: "Sheet-Fed" },
      { id: "photo_film", label: "Photo/Film" },
    ],
  },
};

export function getPresetStylePatch(kind: DeskItemKind, presetId: string): Partial<DeskItem> {
  const cfg = COMPONENT_STYLE_CONFIGS[kind];
  if (!cfg) return {};
  const match = cfg.options.find((o) => o.id === presetId);
  if (!match) return {};
  return {
    [cfg.field]: match.id,
    ...(match.extra ?? {}),
  } as Partial<DeskItem>;
}

export function ComponentStylePicker({
  selectedItem,
  onUpdateSelected,
  compact = false,
}: {
  selectedItem: DeskItem;
  onUpdateSelected: (patch: Partial<DeskItem>) => void;
  compact?: boolean;
}) {
  const cfg = COMPONENT_STYLE_CONFIGS[selectedItem.kind];
  if (!cfg) return null;

  const currentVal = (selectedItem[cfg.field] as string | undefined) ?? cfg.defaultValue;
  const cols = cfg.options.length === 4 ? "grid-cols-2" : "grid-cols-3";

  return (
    <div className={cx("flex flex-col", compact ? "gap-1.5" : "gap-1")}>
      <span className="font-mono text-[9px] uppercase text-white/50">{cfg.title}</span>
      <div className={cx("grid gap-1", cols)}>
        {cfg.options.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => {
              const preset = CATEGORY_SIZE_PRESETS[selectedItem.kind].find((p) => p.id === opt.id);
              onUpdateSelected({
                [cfg.field]: opt.id,
                ...(opt.extra ?? {}),
                ...(preset
                  ? {
                      label: preset.label,
                      widthCm: preset.widthCm,
                      depthCm: preset.depthCm,
                      heightCm: preset.heightCm,
                    }
                  : {}),
              } as Partial<DeskItem>);
            }}
            className={cx(
              "rounded-full border px-2 font-mono",
              compact ? "py-1 text-[9.5px]" : "py-0.5 text-[9px]",
              currentVal === opt.id
                ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                : "border-white/15 text-white/60 hover:text-white",
            )}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}
