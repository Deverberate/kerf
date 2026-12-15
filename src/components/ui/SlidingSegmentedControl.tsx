import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from "react";

import { cx } from "@/lib/cx";

export interface SlidingSegmentOption<T extends string> {
  id: T;
  label: string;
  activeBg?: string;
  activeText?: string;
  activeShadow?: string;
  title?: string;
}

interface SlidingSegmentedControlProps<T extends string> {
  options: ReadonlyArray<SlidingSegmentOption<T>>;
  value: T;
  onChange: (value: T, event: ReactMouseEvent<HTMLButtonElement>) => void;
  ariaLabel: string;
  role?: "tablist" | "group";
  className?: string;
  buttonClassName?: string;
  pillClassName?: string;
  defaultActiveBg?: string;
  defaultActiveText?: string;
  inactiveClassName?: string;
}

export function SlidingSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  role = "group",
  className,
  buttonClassName,
  pillClassName = "rounded-full",
  defaultActiveBg = "#ffffff",
  defaultActiveText = "#090b0e",
  inactiveClassName = "text-white/65 hover:text-white",
}: SlidingSegmentedControlProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const buttonRefs = useRef<Map<T, HTMLButtonElement>>(new Map());
  const [pill, setPill] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
    visible: boolean;
    animate: boolean;
  }>({
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    visible: false,
    animate: false,
  });

  const hasMeasuredOnceRef = useRef(false);

  const measure = useCallback(
    (animate: boolean) => {
      const btn = buttonRefs.current.get(value);
      if (!btn) return;
      const width = btn.offsetWidth;
      const height = btn.offsetHeight;
      if (width === 0 && height === 0) return;
      const left = btn.offsetLeft;
      const top = btn.offsetTop;
      setPill((prev) => {
        if (
          prev.visible &&
          prev.left === left &&
          prev.top === top &&
          prev.width === width &&
          prev.height === height
        ) {
          return prev;
        }
        return {
          left,
          top,
          width,
          height,
          visible: true,
          animate: animate && hasMeasuredOnceRef.current,
        };
      });
      hasMeasuredOnceRef.current = true;
    },
    [value],
  );

  useLayoutEffect(() => {
    measure(true);
  }, [measure, options]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      measure(false);
    });
    ro.observe(container);
    const activeBtn = buttonRefs.current.get(value);
    if (activeBtn) ro.observe(activeBtn);
    return () => ro.disconnect();
  }, [measure, value, options]);

  const activeOption = options.find((o) => o.id === value);
  const activeBg = activeOption?.activeBg ?? defaultActiveBg;
  const activeShadow =
    activeOption?.activeShadow ?? "0 2px 8px -2px rgba(0, 0, 0, 0.45)";

  return (
    <div
      ref={containerRef}
      role={role}
      aria-label={ariaLabel}
      className={cx("relative", className)}
    >
      {pill.visible && (
        <span
          aria-hidden="true"
          style={{
            width: `${pill.width}px`,
            height: `${pill.height}px`,
            transform: `translate3d(${pill.left}px, ${pill.top}px, 0)`,
            backgroundColor: activeBg,
            boxShadow: activeShadow,
            transitionProperty: "transform, width, height, background-color, box-shadow",
            transitionDuration: pill.animate ? "280ms" : "0ms",
            transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
          }}
          className={cx("pointer-events-none absolute left-0 top-0 z-0 will-change-transform", pillClassName)}
        />
      )}

      {options.map((opt) => {
        const active = opt.id === value;
        const activeText = opt.activeText ?? defaultActiveText;
        return (
          <button
            key={opt.id}
            ref={(el) => {
              if (el) buttonRefs.current.set(opt.id, el);
              else buttonRefs.current.delete(opt.id);
            }}
            type="button"
            title={opt.title}
            role={role === "tablist" ? "tab" : undefined}
            aria-selected={role === "tablist" ? active : undefined}
            aria-pressed={role === "group" ? active : undefined}
            onClick={(e) => onChange(opt.id, e)}
            style={active ? { color: activeText } : undefined}
            className={cx(
              "relative z-10 transition-colors duration-200",
              active ? "font-semibold" : inactiveClassName,
              buttonClassName,
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
