import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeftRight, Check, ChevronDown, Search } from "lucide-react";

import { cx } from "@/lib/cx";
import { ITEM_TEMPLATES } from "../core/presets";
import type { DeskItemKind } from "../core/types";
import { formatLen, type LengthUnit } from "../core/units";

interface ReplaceItemPickerProps {
  currentKind: DeskItemKind;
  unit: LengthUnit;
  compact?: boolean;
  onSelectKind: (kind: DeskItemKind) => void;
}

export function ReplaceItemPicker({
  currentKind,
  unit,
  compact = false,
  onSelectKind,
}: ReplaceItemPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const currentTemplate = useMemo(
    () => ITEM_TEMPLATES.find((t) => t.kind === currentKind),
    [currentKind],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ITEM_TEMPLATES;
    return ITEM_TEMPLATES.filter(
      (t) =>
        t.label.toLowerCase().includes(q) ||
        t.kind.toLowerCase().includes(q),
    );
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => searchRef.current?.focus(), 20);
    const onPointerDown = (e: PointerEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open]);

  return (
    <div ref={containerRef} className={cx("relative", !compact && "w-full")}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Replace item with another type"
        onClick={() => {
          setOpen((v) => !v);
          setQuery("");
        }}
        className={cx(
          "group flex items-center justify-between gap-2 rounded-xl border transition-all duration-150 focus:outline-none active:scale-[0.985]",
          open
            ? "border-[#e58f3c]/60 bg-[#e58f3c]/10 shadow-[0_0_0_1px_rgba(229,143,60,0.2)]"
            : "border-white/10 bg-white/[0.035] hover:border-white/25 hover:bg-white/[0.06]",
          compact ? "px-2.5 py-1.5" : "w-full px-2.5 py-2",
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          <span
            className={cx(
              "inline-flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors",
              open
                ? "border-[#e58f3c]/40 bg-[#e58f3c]/20 text-[#fbbf77]"
                : "border-white/10 bg-white/[0.05] text-white/60 group-hover:border-[#e58f3c]/35 group-hover:text-[#fbbf77]",
            )}
          >
            <ArrowLeftRight className="size-3" aria-hidden="true" />
          </span>
          <span className="truncate font-mono text-[10px] uppercase tracking-[0.08em] text-white/55 group-hover:text-white/75">
            {compact ? "Swap" : "Swap Type"}
          </span>
        </span>

        <span className="flex min-w-0 items-center gap-1.5">
          {!compact && currentTemplate && (
            <span className="truncate rounded-md border border-white/10 bg-black/35 px-1.5 py-0.5 font-mono text-[10px] text-white/90">
              {currentTemplate.label}
            </span>
          )}
          <ChevronDown
            className={cx(
              "size-3.5 shrink-0 text-white/45 transition-transform duration-200 group-hover:text-white/80",
              open && "rotate-180 text-[#fbbf77]",
            )}
            aria-hidden="true"
          />
        </span>
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Choose replacement item"
          className={cx(
            "thin-scrollbar absolute right-0 top-full z-50 mt-1.5 flex flex-col gap-1.5 rounded-xl border border-white/15 bg-[#0b0f16]/95 p-2 shadow-2xl ring-1 ring-inset ring-white/10 backdrop-blur-md",
            compact ? "w-60" : "w-full min-w-[230px]",
          )}
        >
          <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/45 px-2.5 py-1.5 focus-within:border-[#e58f3c]/60">
            <Search className="size-3 shrink-0 text-white/40" aria-hidden="true" />
            <input
              ref={searchRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search gear to swap…"
              className="w-full bg-transparent font-mono text-[10.5px] text-white placeholder:text-white/35 focus:outline-none"
            />
          </div>

          <div className="thin-scrollbar flex max-h-56 flex-col gap-0.5 overflow-y-auto pr-0.5">
            {filtered.length === 0 ? (
              <p className="py-4 text-center font-mono text-[10px] text-white/45">No matching gear</p>
            ) : (
              filtered.map((tpl) => {
                const isCurrent = tpl.kind === currentKind;
                return (
                  <button
                    key={tpl.kind}
                    type="button"
                    role="option"
                    aria-selected={isCurrent}
                    onClick={() => {
                      setOpen(false);
                      if (!isCurrent) onSelectKind(tpl.kind);
                    }}
                    className={cx(
                      "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors",
                      isCurrent
                        ? "border border-[#e58f3c]/35 bg-[#e58f3c]/15 text-[#fbbf77]"
                        : "border border-transparent text-white/80 hover:bg-white/[0.08] hover:text-white",
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      {isCurrent ? (
                        <Check className="size-3 shrink-0 text-[#e58f3c]" />
                      ) : (
                        <span className="size-1.5 shrink-0 rounded-full bg-white/20" />
                      )}
                      <span className="truncate text-[11px] font-medium">{tpl.label}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[9px] tabular-nums text-white/45">
                      {formatLen(tpl.widthCm, unit, false)}×{formatLen(tpl.depthCm, unit)}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
