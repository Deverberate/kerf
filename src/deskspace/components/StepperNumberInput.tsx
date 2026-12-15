import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

import { cx } from "@/lib/cx";

export function StepperNumberInput({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  className,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (next: number) => void;
  className?: string;
}) {
  const clamp = (n: number) => Math.max(min, Math.min(max, n));
  // Draft string while typing: commits are debounced / on blur / on Enter so
  // every keystroke doesn't trigger a full fit recompute + scene re-render.
  const [draft, setDraft] = useState<string | null>(null);
  const commitTimer = useRef<number | null>(null);

  const commitDraft = (raw: string | null) => {
    if (commitTimer.current !== null) {
      window.clearTimeout(commitTimer.current);
      commitTimer.current = null;
    }
    setDraft(null);
    if (raw === null || raw.trim() === "") return;
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) onChange(clamp(parsed));
  };

  useEffect(() => {
    if (draft === null) return;
    commitTimer.current = window.setTimeout(() => commitDraft(draft), 350);
    return () => {
      if (commitTimer.current !== null) window.clearTimeout(commitTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  const stepBy = (delta: number) => {
    const base = draft !== null && Number.isFinite(Number(draft)) ? Number(draft) : value;
    if (commitTimer.current !== null) {
      window.clearTimeout(commitTimer.current);
      commitTimer.current = null;
    }
    setDraft(null);
    onChange(clamp(Number((base + delta).toFixed(1))));
  };

  return (
    <div className={cx("flex min-w-0 flex-col gap-1", className)}>
      <span className="whitespace-nowrap font-mono text-[9px] uppercase text-white/50">{label}</span>
      <div className="flex h-[34px] items-center overflow-hidden rounded-lg border border-white/15 bg-black/30 transition-[border-color,box-shadow,background-color] duration-150 hover:border-white/25 focus-within:border-[#e58f3c]/75 focus-within:bg-black/45 focus-within:shadow-[0_0_0_2px_rgba(229,143,60,0.18)] min-[900px]:h-[30px]">
        <input
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          value={draft ?? value}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => commitDraft(draft)}
          onFocus={(e) => e.target.select()}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              if (e.nativeEvent.isComposing || e.keyCode === 229) return;
              commitDraft(draft);
              e.currentTarget.blur();
            } else if (e.key === "Escape") {
              setDraft(null);
            }
          }}
          className="min-w-0 flex-1 bg-transparent px-1.5 font-mono text-xs text-white focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
        <div className="flex h-full flex-col border-l border-white/10">
          <button
            type="button"
            aria-label={`Increase ${label}`}
            onClick={() => stepBy(step)}
            className="flex flex-1 items-center justify-center px-2 text-white/60 transition-[background-color,color,transform] duration-120 hover:bg-white/12 hover:text-[#e58f3c] active:scale-90 active:bg-white/20 min-[900px]:px-1.5"
          >
            <ChevronUp className="size-2.5" />
          </button>
          <button
            type="button"
            aria-label={`Decrease ${label}`}
            onClick={() => stepBy(-step)}
            className="flex flex-1 items-center justify-center border-t border-white/10 px-2 text-white/60 transition-[background-color,color,transform] duration-120 hover:bg-white/12 hover:text-[#e58f3c] active:scale-90 active:bg-white/20 min-[900px]:px-1.5"
          >
            <ChevronDown className="size-2.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
