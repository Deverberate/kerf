import type { RefObject } from "react";
import { Copy, LocateFixed, Lock, RotateCw, Trash2, Unlock } from "lucide-react";

import { cx } from "@/lib/cx";
import { effectiveBaseDimensions } from "../core/fitMath";
import type { DeskItem, RoomItem } from "../core/types";
import { formatLen, type LengthUnit } from "../core/units";

export type FloatingActionTarget = DeskItem | RoomItem;

interface FloatingItemActionPillProps {
  item: FloatingActionTarget | null;
  unit: LengthUnit;
  fits: boolean;
  canRotate?: boolean;
  pillRef: RefObject<HTMLDivElement | null>;
  onRotate: () => void;
  onDuplicate: () => void;
  onFocus: () => void;
  onToggleLock: () => void;
  onDelete: () => void;
}

function getEffectivePillDims(item: FloatingActionTarget): { w: number; d: number } {
  if ("placement" in item) {
    return effectiveBaseDimensions(item);
  }
  const rad = (item.rotationDeg * Math.PI) / 180;
  const c = Math.abs(Math.cos(rad));
  const s = Math.abs(Math.sin(rad));
  return {
    w: item.widthCm * c + item.depthCm * s,
    d: item.widthCm * s + item.depthCm * c,
  };
}

export function FloatingItemActionPill({
  item,
  unit,
  fits,
  canRotate = true,
  pillRef,
  onRotate,
  onDuplicate,
  onFocus,
  onToggleLock,
  onDelete,
}: FloatingItemActionPillProps) {
  if (!item) return null;
  const eff = getEffectivePillDims(item);

  const statusTone = !fits
    ? {
        border: "border-[#eb7366]/65",
        glow: "shadow-[0_20px_48px_-12px_rgba(235,115,102,0.45),0_12px_28px_-8px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.14)]",
        dot: "bg-[#eb7366] shadow-[0_0_8px_#eb7366]",
        stem: "from-[#eb7366]/75 via-[#eb7366]/25 to-transparent",
        reticle: "border-[#eb7366]/75 bg-[#eb7366]/35 shadow-[0_0_10px_#eb7366]",
      }
    : item.locked
      ? {
          border: "border-[#4ade80]/55",
          glow: "shadow-[0_20px_48px_-12px_rgba(74,222,128,0.35),0_12px_28px_-8px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.14)]",
          dot: "bg-[#4ade80] shadow-[0_0_8px_#4ade80]",
          stem: "from-[#4ade80]/70 via-[#4ade80]/20 to-transparent",
          reticle: "border-[#4ade80]/75 bg-[#4ade80]/30 shadow-[0_0_10px_#4ade80]",
        }
      : {
          border: "border-white/20",
          glow: "shadow-[0_20px_48px_-12px_rgba(56,189,248,0.28),0_12px_28px_-8px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.16)]",
          dot: "bg-[#38bdf8] shadow-[0_0_8px_#38bdf8]",
          stem: "from-sky-400/70 via-sky-400/20 to-transparent",
          reticle: "border-sky-400/80 bg-sky-400/30 shadow-[0_0_10px_#38bdf8]",
        };

  return (
    <div
      ref={pillRef}
      style={{ opacity: 0, left: 0, top: 0, willChange: "transform, opacity" }}
      onPointerDown={(e) => e.stopPropagation()}
      className="pointer-events-auto absolute z-20 flex origin-bottom flex-col items-center transition-opacity duration-150"
    >
      <div
        key={item.id}
        className={cx(
          "hud-pill-pop relative flex items-center gap-0.5 rounded-full border bg-[#080c13]/92 px-1.5 py-1 backdrop-blur-md sm:gap-1 sm:px-2",
          statusTone.border,
          statusTone.glow,
        )}
      >
        {/* Top specular hairline */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent"
        />

        {/* Item badge + live W x D */}
        <div className="flex items-center gap-1.5 pl-1.5 pr-1 font-mono text-[10px]">
          <span className="relative flex size-2 shrink-0 items-center justify-center" aria-hidden="true">
            <span className={cx("absolute inset-0 animate-ping rounded-full opacity-45", statusTone.dot)} />
            <span className={cx("relative size-1.5 rounded-full", statusTone.dot)} />
          </span>
          <span className="max-w-[82px] truncate font-semibold tracking-tight text-white sm:max-w-[120px]">
            {item.label}
          </span>
          <span className="hidden text-white/45 sm:inline">
            {formatLen(eff.w, unit, false)}×{formatLen(eff.d, unit)}
          </span>
        </div>

        <span aria-hidden="true" className="mx-0.5 h-3.5 w-px bg-white/12" />

        {canRotate && (
          <button
            type="button"
            disabled={Boolean(item.locked)}
            onClick={onRotate}
            title={item.locked ? "Unlock to rotate" : "Rotate 90° (R)"}
            aria-label="Rotate 90 degrees"
            className="group spring-pill inline-flex size-7 items-center justify-center rounded-full text-white/75 transition-all duration-150 hover:bg-white/12 hover:text-white active:scale-90 disabled:cursor-not-allowed disabled:opacity-35"
          >
            <RotateCw
              className="size-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-90"
              aria-hidden="true"
            />
          </button>
        )}

        <button
          type="button"
          onClick={onDuplicate}
          title="Duplicate item (⌘D)"
          aria-label="Duplicate item"
          className="group spring-pill inline-flex size-7 items-center justify-center rounded-full text-white/75 transition-all duration-150 hover:bg-sky-400/15 hover:text-sky-300 active:scale-90"
        >
          <Copy
            className="size-3.5 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:scale-110"
            aria-hidden="true"
          />
        </button>

        <button
          type="button"
          onClick={onFocus}
          title="Focus camera on item"
          aria-label="Focus camera on item"
          className="group spring-pill inline-flex size-7 items-center justify-center rounded-full text-white/75 transition-all duration-150 hover:bg-amber-400/15 hover:text-amber-300 active:scale-90"
        >
          <LocateFixed
            className="size-3.5 transition-transform duration-200 group-hover:scale-110"
            aria-hidden="true"
          />
        </button>

        <button
          type="button"
          onClick={onToggleLock}
          title={item.locked ? "Unlock position" : "Lock position"}
          aria-label={item.locked ? "Unlock position" : "Lock position"}
          className={cx(
            "group spring-pill inline-flex size-7 items-center justify-center rounded-full transition-all duration-150 active:scale-90",
            item.locked
              ? "bg-[#4ade80]/15 text-[#4ade80] hover:bg-[#4ade80]/25"
              : "text-white/75 hover:bg-white/12 hover:text-white",
          )}
        >
          {item.locked ? (
            <Lock className="size-3.5 transition-transform duration-200 group-hover:scale-110" aria-hidden="true" />
          ) : (
            <Unlock className="size-3.5 transition-transform duration-200 group-hover:scale-110" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={onDelete}
          title="Delete item (Del)"
          aria-label="Delete item"
          className="group spring-pill inline-flex size-7 items-center justify-center rounded-full text-white/65 transition-all duration-150 hover:bg-[#eb7366]/20 hover:text-[#eb7366] active:scale-90"
        >
          <Trash2
            className="size-3.5 transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-6"
            aria-hidden="true"
          />
        </button>
      </div>

      {/* Glowing anchor stem + target reticle pointing straight to the 3D item */}
      <div aria-hidden="true" className="pointer-events-none flex flex-col items-center">
        <span className={cx("h-2.5 w-px bg-gradient-to-b", statusTone.stem)} />
        <span className={cx("size-1.5 rounded-full border", statusTone.reticle)} />
      </div>
    </div>
  );
}
