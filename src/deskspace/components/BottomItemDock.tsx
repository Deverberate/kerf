import { memo, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import {
  Archive,
  Armchair,
  BookOpen,
  Box,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Coffee,
  Cpu,
  Gamepad2,
  GripVertical,
  Headphones,
  Keyboard,
  Laptop,
  Layers,
  Lightbulb,
  LocateFixed,
  Mic,
  Monitor,
  Mouse,
  PanelLeft,
  PenTool,
  Piano,
  Printer,
  ScanLine,
  SlidersHorizontal,
  Smartphone,
  Speaker,
  Square,
} from "lucide-react";

import { SlidingSegmentedControl } from "@/components/ui/SlidingSegmentedControl";
import { cx } from "@/lib/cx";
import { ITEM_TEMPLATES } from "../core/presets";
import type { DeskItemKind, RenderStyle } from "../core/types";

export const DOCK_KIND_ICONS: Record<DeskItemKind, typeof Monitor> = {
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
  printer: Printer,
  printer_3d: Box,
  scanner: ScanLine,
  piano_keyboard: Piano,
};

type DockCategory = "all" | "displays" | "input" | "audio" | "desk" | "extras";

const DOCK_CATEGORIES: ReadonlyArray<{ id: DockCategory; label: string }> = [
  { id: "all", label: "All" },
  { id: "displays", label: "Displays" },
  { id: "input", label: "Input" },
  { id: "audio", label: "Audio" },
  { id: "desk", label: "Desk & Room" },
  { id: "extras", label: "Extras" },
];

const KIND_CATEGORY: Record<DeskItemKind, Exclude<DockCategory, "all">> = {
  monitor: "displays",
  laptop: "displays",
  laptop_stand: "displays",
  phone: "displays",
  keyboard: "input",
  mouse: "input",
  mousepad: "input",
  pen: "input",
  piano_keyboard: "input",
  speaker: "audio",
  microphone: "audio",
  mic_arm: "audio",
  audio_interface: "audio",
  headphone_stand: "audio",
  desk_shelf: "desk",
  drawer_unit: "desk",
  side_extension: "desk",
  chair: "desk",
  lamp: "desk",
  pc_case: "extras",
  console: "extras",
  notebook: "extras",
  mug: "extras",
  printer: "extras",
  printer_3d: "extras",
  scanner: "extras",
};

interface BottomItemDockProps {
  panelSurface: string;
  renderStyle: RenderStyle;
  dockOpen: boolean;
  dockOffset: { x: number; y: number };
  dockMoved: boolean;
  hiddenOnMobile: boolean;
  onSetDockOpen: (open: boolean) => void;
  onResetDockOffset: () => void;
  onDockDragStart: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onDockDragMove: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onDockDragEnd: () => void;
  onAddItem: (kind: DeskItemKind) => void;
  onDockItemDragStart?: (kind: DeskItemKind, clientX: number, clientY: number) => void;
  onDockItemDragMove?: (kind: DeskItemKind, clientX: number, clientY: number, insideDock: boolean) => void;
  onDockItemDragEnd?: (kind: DeskItemKind, clientX: number, clientY: number, insideDock: boolean) => void;
  onDockItemDragCancel?: () => void;
}

export const BottomItemDock = memo(function BottomItemDock({
  panelSurface,
  renderStyle,
  dockOpen,
  dockOffset,
  dockMoved,
  hiddenOnMobile,
  onSetDockOpen,
  onResetDockOffset,
  onDockDragStart,
  onDockDragMove,
  onDockDragEnd,
  onAddItem,
  onDockItemDragStart,
  onDockItemDragMove,
  onDockItemDragEnd,
  onDockItemDragCancel,
}: BottomItemDockProps) {
  const [activeCategory, setActiveCategory] = useState<DockCategory>("all");
  const trackRef = useRef<HTMLDivElement | null>(null);
  const dockCardRef = useRef<HTMLDivElement | null>(null);
  const suppressNextClickRef = useRef(false);
  const dragCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
    };
  }, []);

  const isInsideDock = (clientX: number, clientY: number) => {
    const rect = dockCardRef.current?.getBoundingClientRect();
    if (!rect) return false;
    return (
      clientX >= rect.left - 8 &&
      clientX <= rect.right + 8 &&
      clientY >= rect.top - 8 &&
      clientY <= rect.bottom + 8
    );
  };

  const startItemPointerTracking = (
    kind: DeskItemKind,
    e: ReactPointerEvent<HTMLButtonElement>,
  ) => {
    if (e.pointerType === "touch" || e.button !== 0) return;
    if (!onDockItemDragStart && !onDockItemDragMove && !onDockItemDragEnd) return;

    dragCleanupRef.current?.();
    const startX = e.clientX;
    const startY = e.clientY;
    let active = false;

    const cleanup = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleCancel);
      window.removeEventListener("keydown", handleKeyDown);
      dragCleanupRef.current = null;
    };

    const handleMove = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
      if (!active) {
        if (dist < 8) return;
        active = true;
        suppressNextClickRef.current = true;
        onDockItemDragStart?.(kind, ev.clientX, ev.clientY);
      }
      onDockItemDragMove?.(kind, ev.clientX, ev.clientY, isInsideDock(ev.clientX, ev.clientY));
    };

    const handleUp = (ev: PointerEvent) => {
      cleanup();
      if (active) {
        onDockItemDragEnd?.(kind, ev.clientX, ev.clientY, isInsideDock(ev.clientX, ev.clientY));
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 0);
      }
    };

    const handleCancel = () => {
      cleanup();
      if (active) {
        onDockItemDragCancel?.();
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 0);
      }
    };

    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape" && active) {
        ev.preventDefault();
        handleCancel();
      }
    };

    dragCleanupRef.current = cleanup;
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleCancel);
    window.addEventListener("keydown", handleKeyDown);
  };

  const visibleTemplates =
    activeCategory === "all"
      ? ITEM_TEMPLATES
      : ITEM_TEMPLATES.filter((t) => KIND_CATEGORY[t.kind] === activeCategory);

  const scrollTrackBy = (delta: number) => {
    trackRef.current?.scrollBy({ left: delta, behavior: "smooth" });
  };

  return (
    <div
      style={{
        transform: `translate3d(${dockOffset.x}px, ${dockOffset.y}px, 0)`,
      }}
      className={cx(
        "pointer-events-none absolute inset-x-0 bottom-[max(0.625rem,env(safe-area-inset-bottom))] z-20 flex flex-col items-center gap-1.5 px-2.5 sm:bottom-3.5 sm:px-4",
        hiddenOnMobile && "max-[899px]:hidden",
      )}
    >
      {dockOpen ? (
        <div
          ref={dockCardRef}
          className={cx(
            panelSurface,
            "pointer-events-auto flex max-w-[min(900px,calc(100vw-1.25rem))] flex-col overflow-hidden rounded-2xl transition-all duration-200",
          )}
        >
          {/* Integrated Studio Tray Header: Drag Handle + Category Tabs + Collapse */}
          <div className="flex items-center gap-1.5 border-b border-white/10 bg-white/[0.025] px-2.5 py-1 sm:px-3">
            <div
              onPointerDown={onDockDragStart}
              onPointerMove={onDockDragMove}
              onPointerUp={onDockDragEnd}
              onPointerCancel={onDockDragEnd}
              title="Drag dock anywhere"
              className="flex shrink-0 cursor-grab items-center pr-0.5 text-white/40 hover:text-white/85 active:cursor-grabbing"
            >
              <GripVertical className="size-3.5" />
            </div>

            <SlidingSegmentedControl
              role="tablist"
              ariaLabel="Filter dock items by category"
              value={activeCategory}
              onChange={(cat) => {
                setActiveCategory(cat);
                trackRef.current?.scrollTo({ left: 0, behavior: "smooth" });
              }}
              options={DOCK_CATEGORIES.map((cat) => ({
                id: cat.id,
                label: cat.label,
                activeBg: renderStyle === "toon" ? "#e58f3c" : "#ffffff",
                activeText: "#090b0e",
              }))}
              className="no-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto"
              pillClassName="rounded-full"
              buttonClassName="min-h-[34px] shrink-0 rounded-full px-2.5 py-1 font-mono text-[10px] tracking-[0.05em]"
              inactiveClassName="text-white/60 hover:text-white"
            />

            <button
              type="button"
              onClick={() => onSetDockOpen(false)}
              aria-label="Collapse components dock"
              title="Collapse components dock"
              className="flex size-8 shrink-0 items-center justify-center rounded-full text-white/45 transition-colors hover:bg-white/10 hover:text-white"
            >
              <ChevronDown className="size-3.5" aria-hidden="true" />
            </button>
          </div>

          {/* Unified Horizontal Component Rail */}
          <div className="flex items-center gap-1 p-1.5 sm:gap-1.5 sm:p-2">

            {visibleTemplates.length > 5 && (
              <button
                type="button"
                onClick={() => scrollTrackBy(-260)}
                aria-label="Scroll items left"
                className="hidden size-7 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white/65 transition-colors hover:bg-white/15 hover:text-white sm:inline-flex"
              >
                <ChevronLeft className="size-3.5" />
              </button>
            )}

            <div
              ref={trackRef}
              className={cx(
                "no-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto scroll-smooth px-1.5 py-0.5 sm:gap-1.5",
                visibleTemplates.length > 5 &&
                  "[mask-image:linear-gradient(to_right,transparent,black_12px,black_calc(100%-16px),transparent)]",
              )}
            >
              {visibleTemplates.map((tpl) => {
                const Icon = DOCK_KIND_ICONS[tpl.kind] ?? Box;
                return (
                  <button
                    key={tpl.kind}
                    type="button"
                    onPointerDown={(e) => startItemPointerTracking(tpl.kind, e)}
                    onClick={() => {
                      if (suppressNextClickRef.current) return;
                      onAddItem(tpl.kind);
                    }}
                    onPointerMove={(e) => {
                      if (e.pointerType === "touch") return;
                      const el = e.currentTarget;
                      const rect = el.getBoundingClientRect();
                      const mx = e.clientX - rect.left;
                      const my = e.clientY - rect.top;
                      const pullX = ((mx - rect.width / 2) / Math.max(1, rect.width / 2)) * 3.5;
                      const pullY = ((my - rect.height / 2) / Math.max(1, rect.height / 2)) * 2.5;
                      el.style.setProperty("--mx", `${mx}px`);
                      el.style.setProperty("--my", `${my}px`);
                      el.style.setProperty("--pull-x", `${pullX.toFixed(2)}px`);
                      el.style.setProperty("--pull-y", `${pullY.toFixed(2)}px`);
                      el.style.setProperty("--mag-active", "1");
                    }}
                    onPointerLeave={(e) => {
                      const el = e.currentTarget;
                      el.style.setProperty("--pull-x", "0px");
                      el.style.setProperty("--pull-y", "0px");
                      el.style.setProperty("--mag-active", "0");
                    }}
                    style={{
                      transform:
                        "translate3d(var(--pull-x, 0px), var(--pull-y, 0px), 0)",
                    }}
                    className={cx(
                      "group relative flex shrink-0 items-center gap-1.5 overflow-hidden rounded-lg px-2 py-1 text-left transition-[transform,background-color,border-color,box-shadow] duration-150 ease-out will-change-transform motion-reduce:!transform-none sm:gap-2 sm:rounded-xl sm:px-2.5 sm:py-1.5",
                      renderStyle === "toon"
                        ? "border-2 border-[#080a0f] bg-[#212d42] shadow-[0_2px_0_#080a0f] hover:border-[#e58f3c]/80 hover:bg-[#2a3852] active:translate-y-[1px] active:shadow-none"
                        : "studio-chip",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-[var(--mag-active,0)] transition-opacity duration-150"
                      style={{
                        background:
                          "radial-gradient(72px circle at var(--mx, 50%) var(--my, 50%), rgba(229, 143, 60, 0.24), transparent 70%)",
                      }}
                    />
                    <span
                      className={cx(
                        "relative z-10 flex size-5 shrink-0 items-center justify-center rounded-md sm:size-7 sm:rounded-lg",
                        renderStyle === "toon"
                          ? "border border-[#080a0f] bg-[#38bdf8]/20 text-[#7dd3fc]"
                          : "bg-white/[0.07] text-[#e58f3c] group-hover:bg-[#e58f3c]/15",
                      )}
                    >
                      <Icon className="size-3 sm:size-3.5" />
                    </span>
                    <span className="relative z-10 flex flex-col leading-tight">
                      <span className="whitespace-nowrap text-[10px] font-semibold text-white sm:text-[11px]">
                        {tpl.label}
                      </span>
                      <span className="hidden font-mono text-[9px] tabular-nums text-white/50 sm:block">
                        {tpl.widthCm}×{tpl.depthCm} cm
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            {visibleTemplates.length > 5 && (
              <button
                type="button"
                onClick={() => scrollTrackBy(260)}
                aria-label="Scroll items right"
                className="hidden size-7 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-white/65 transition-colors hover:bg-white/15 hover:text-white sm:inline-flex"
              >
                <ChevronRight className="size-3.5" />
              </button>
            )}

            {dockMoved && (
              <button
                type="button"
                onClick={onResetDockOffset}
                title="Snap dock back to bottom"
                className="spring-pill ml-0.5 inline-flex shrink-0 items-center gap-1 rounded-xl border border-white/15 bg-white/10 px-2.5 py-1.5 font-mono text-[10px] text-white"
              >
                <LocateFixed className="size-3 text-[#e58f3c]" />
                <span>Snap</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => onSetDockOpen(true)}
          aria-label="Add Gear — expand item dock"
          className={cx(
            panelSurface,
            "group cta-sheen pointer-events-auto inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 font-mono text-[10.5px] font-medium text-white/85 hover:border-[#e58f3c]/55 hover:text-white",
          )}
        >
          <ChevronUp className="size-3.5 text-[#e58f3c] transition-transform duration-200 group-hover:-translate-y-0.5" />
          <span>Add Gear</span>
        </button>
      )}
    </div>
  );
});
