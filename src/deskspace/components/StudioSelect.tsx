import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

import { cx } from "@/lib/cx";

export interface StudioSelectOption {
  value: string;
  label: string;
  meta?: string;
}

interface StudioSelectProps {
  label?: string;
  ariaLabel: string;
  value: string;
  options: readonly StudioSelectOption[];
  onChange: (value: string) => void;
  className?: string;
}

export function StudioSelect({
  label,
  ariaLabel,
  value,
  options,
  onChange,
  className,
}: StudioSelectProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const listboxId = useId();
  const activeOption = options.find((opt) => opt.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const idx = Math.max(0, options.findIndex((o) => o.value === value));
        const nextIdx =
          e.key === "ArrowDown"
            ? (idx + 1) % options.length
            : (idx - 1 + options.length) % options.length;
        const next = options[nextIdx];
        if (next) onChange(next.value);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, options, value, onChange]);

  return (
    <div ref={rootRef} className={cx("relative flex flex-col gap-1.5", className)}>
      {label && (
        <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-white/45">
          {label}
        </span>
      )}
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-label={ariaLabel}
        onClick={() => setOpen((o) => !o)}
        className={cx(
          "group flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left font-mono text-[11px] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
          "shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]",
          open
            ? "border-[#e58f3c]/70 bg-[#121722]/95 text-white shadow-[0_0_22px_-6px_rgba(229,143,60,0.45),inset_0_1px_0_rgba(255,255,255,0.08)]"
            : "border-white/15 bg-black/35 text-white/90 hover:border-white/30 hover:bg-black/45 hover:text-white",
        )}
      >
        <span className="flex min-w-0 items-center gap-2 truncate">
          <span
            aria-hidden="true"
            className={cx(
              "size-1.5 shrink-0 rounded-full transition-colors duration-200",
              open ? "bg-[#e58f3c]" : "bg-white/35 group-hover:bg-white/60",
            )}
          />
          <span className="truncate font-medium">{activeOption?.label ?? value}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          {activeOption?.meta && (
            <span className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[9.5px] text-white/55">
              {activeOption.meta}
            </span>
          )}
          <ChevronDown
            className={cx(
              "size-3.5 text-white/55 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
              open && "rotate-180 text-[#e58f3c]",
            )}
            aria-hidden="true"
          />
        </span>
      </button>

      <div
        id={listboxId}
        role="listbox"
        aria-label={ariaLabel}
        className={cx(
          "absolute left-0 right-0 top-full z-50 mt-1.5 flex max-h-60 origin-top flex-col gap-0.5 overflow-y-auto overscroll-contain rounded-2xl border border-white/15 bg-[#0d1118]/95 p-1.5 shadow-[0_22px_50px_-10px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-2xl transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
          open
            ? "pointer-events-auto translate-y-0 scale-100 opacity-100"
            : "pointer-events-none -translate-y-1.5 scale-[0.97] opacity-0",
        )}
      >
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <button
              key={opt.value}
              type="button"
              role="option"
              aria-selected={active}
              onClick={() => {
                onChange(opt.value);
                setOpen(false);
              }}
              className={cx(
                "flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left font-mono text-[11px] transition-all duration-150",
                active
                  ? "bg-[#e58f3c]/18 text-white shadow-[inset_0_0_0_1px_rgba(229,143,60,0.35)]"
                  : "text-white/75 hover:bg-white/[0.07] hover:text-white",
              )}
            >
              <span className="flex min-w-0 items-center gap-2 truncate">
                <Check
                  className={cx(
                    "size-3 shrink-0 text-[#e58f3c] transition-opacity duration-150",
                    active ? "opacity-100" : "opacity-0",
                  )}
                  aria-hidden="true"
                />
                <span className="truncate font-medium">{opt.label}</span>
              </span>
              {opt.meta && (
                <span
                  className={cx(
                    "shrink-0 text-[9.5px]",
                    active ? "text-[#fbbf77]" : "text-white/45",
                  )}
                >
                  {opt.meta}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
