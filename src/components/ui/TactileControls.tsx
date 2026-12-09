import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Check, ChevronRight, Copy, Heart, Loader2, Plus, RotateCcw, X } from "lucide-react";

import { cx } from "@/lib/cx";

/**
 * 1) Spinner -> Check button: runs an async or timed action, displays an active
 * spinner, pops into a check state with squash-and-stretch, and shakes on error.
 */
export function SpinnerCheckButton({
  label,
  busyLabel = "Working...",
  doneLabel = "Saved",
  icon,
  onAction,
  className,
  ariaLabel,
}: {
  label: string;
  busyLabel?: string;
  doneLabel?: string;
  icon?: ReactNode;
  onAction: () => Promise<boolean | void> | boolean | void;
  className?: string;
  ariaLabel?: string;
}) {
  const [phase, setPhase] = useState<"idle" | "busy" | "done" | "error">("idle");
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleClick = async () => {
    if (phase === "busy") return;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    setPhase("busy");
    try {
      const ok = await onAction();
      if (ok === false) {
        setPhase("error");
        timerRef.current = window.setTimeout(() => setPhase("idle"), 750);
        return;
      }
      setPhase("done");
      timerRef.current = window.setTimeout(() => setPhase("idle"), 1500);
    } catch {
      setPhase("error");
      timerRef.current = window.setTimeout(() => setPhase("idle"), 750);
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={ariaLabel ?? label}
      className={cx(
        "spring-pill inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-line px-3 py-1 text-[11px] font-medium transition-colors",
        phase === "done"
          ? "border-pass-border bg-pass-surface text-pass"
          : phase === "error"
            ? "animate-shake border-fail-border bg-fail-surface text-fail"
            : "bg-surface-panel text-ink-dim hover:border-line-strong hover:text-ink",
        className,
      )}
    >
      {phase === "busy" ? (
        <Loader2 className="size-3 animate-spin" aria-hidden="true" />
      ) : phase === "done" ? (
        <Check className="animate-check-pop size-3" aria-hidden="true" />
      ) : (
        icon
      )}
      <span>
        {phase === "busy" ? busyLabel : phase === "done" ? doneLabel : label}
      </span>
    </button>
  );
}

/**
 * 2) Copy button that nudges/shakes lightly, flips to "Copied" for 1.5s,
 * and shakes on clipboard failure.
 */
export function CopyActionButton({
  label = "Share",
  copiedLabel = "Copied",
  onCopy,
  className,
}: {
  label?: string;
  copiedLabel?: string;
  onCopy: () => Promise<boolean> | boolean;
  className?: string;
}) {
  const [status, setStatus] = useState<"idle" | "copied" | "error">("idle");
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleClick = async () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    const ok = await onCopy();
    setStatus(ok ? "copied" : "error");
    timerRef.current = window.setTimeout(() => setStatus("idle"), ok ? 1600 : 750);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className={cx(
        "spring-pill inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium",
        status === "copied"
          ? "animate-shake border-pass-border bg-pass-surface text-pass"
          : status === "error"
            ? "animate-shake border-fail-border bg-fail-surface text-fail"
            : "border-line bg-surface-panel text-ink-dim hover:border-line-strong hover:text-ink",
        className,
      )}
    >
      {status === "copied" ? (
        <Check className="animate-check-pop size-3" aria-hidden="true" />
      ) : (
        <Copy className="size-3" aria-hidden="true" />
      )}
      <span>{status === "copied" ? copiedLabel : label}</span>
    </button>
  );
}

/**
 * 3) Hold-to-fill destructive action button (prevents accidental clears).
 */
export function HoldToFillButton({
  label,
  holdMs = 850,
  onComplete,
  className,
}: {
  label: string;
  holdMs?: number;
  onComplete: () => void;
  className?: string;
}) {
  const [progress, setProgress] = useState(0);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);

  const stop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setProgress(0);
  }, []);

  useEffect(() => stop, [stop]);

  const start = useCallback(() => {
    startRef.current = performance.now();
    const tick = (now: number) => {
      const pct = Math.min(1, (now - startRef.current) / holdMs);
      setProgress(pct);
      if (pct >= 1) {
        rafRef.current = null;
        setProgress(0);
        onComplete();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [holdMs, onComplete]);

  return (
    <button
      type="button"
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={(e) => {
        if ((e.key === " " || e.key === "Enter") && !e.repeat) {
          start();
        }
      }}
      onKeyUp={stop}
      aria-label={`${label} (hold to confirm)`}
      className={cx(
        "spring-pill relative inline-flex min-h-[38px] select-none items-center justify-center gap-1.5 overflow-hidden rounded-full border border-fail-border/60 bg-surface-recessed px-3.5 py-1.5 text-[11px] font-medium text-fail",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 bg-fail-surface transition-none"
        style={{ width: `${Math.round(progress * 100)}%` }}
      />
      <RotateCcw className="relative z-10 size-3" aria-hidden="true" />
      <span className="relative z-10">
        {progress > 0.05 ? "Keep holding..." : label}
      </span>
    </button>
  );
}

/**
 * 4) Slide-to-confirm control designed for touch/mobile destructive actions.
 */
export function SlideToConfirm({
  label = "Slide to reset",
  onConfirm,
  className,
}: {
  label?: string;
  onConfirm: () => void;
  className?: string;
}) {
  const [value, setValue] = useState(0);

  const handleRelease = () => {
    if (value >= 92) {
      setValue(0);
      onConfirm();
    } else {
      setValue(0);
    }
  };

  return (
    <div
      className={cx(
        "relative flex h-11 w-full items-center overflow-hidden rounded-full border border-fail-border/50 bg-surface-recessed px-1.5",
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 bg-fail-surface transition-[width] duration-75"
        style={{ width: `${value}%` }}
      />
      <span className="pointer-events-none relative z-10 w-full text-center font-mono text-[10px] uppercase tracking-[0.14em] text-fail">
        {value >= 92 ? "Release to reset" : label}
      </span>
      <input
        type="range"
        min={0}
        max={100}
        value={value}
        aria-label={label}
        onChange={(e) => setValue(Number(e.target.value))}
        onPointerUp={handleRelease}
        onTouchEnd={handleRelease}
        onKeyUp={handleRelease}
        className="absolute inset-0 z-20 h-full w-full cursor-pointer opacity-0"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-1.5 z-10 inline-flex size-8 items-center justify-center rounded-full bg-fail text-surface-panel shadow-sm transition-transform duration-75"
        style={{ transform: `translateX(${(value / 100) * 180}px)` }}
      >
        <ChevronRight className="size-4" />
      </span>
    </div>
  );
}

/**
 * 5) Heart pop favorite button.
 */
export function HeartFavoriteButton({
  active,
  onToggle,
  className,
}: {
  active: boolean;
  onToggle: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={active}
      aria-label={active ? "Remove saved build" : "Save build"}
      className={cx(
        "spring-pill inline-flex min-h-[34px] min-w-[34px] items-center justify-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium",
        active
          ? "border-fail-border bg-fail-surface text-fail"
          : "border-line bg-surface-panel text-ink-dim hover:border-line-strong hover:text-ink",
        className,
      )}
    >
      <Heart
        className={cx("size-3.5", active && "animate-heart-pop fill-current")}
        aria-hidden="true"
      />
      <span className="hidden sm:inline">{active ? "Saved" : "Save"}</span>
    </button>
  );
}

/**
 * 6) Gray disabled button that explains why it is unavailable on hover, focus, or tap.
 */
export function DisabledReasonButton({
  label,
  disabled,
  disabledReason,
  onClick,
  icon,
  className,
}: {
  label: string;
  disabled: boolean;
  disabledReason: string;
  onClick: () => void;
  icon?: ReactNode;
  className?: string;
}) {
  const [showReason, setShowReason] = useState(false);
  const [shaking, setShaking] = useState(false);
  const reasonId = useId();

  const handleClick = () => {
    if (!disabled) {
      onClick();
      return;
    }
    setShaking(true);
    setShowReason(true);
    window.setTimeout(() => setShaking(false), 340);
  };

  return (
    <div
      className="relative inline-flex w-full flex-col"
      onMouseEnter={() => disabled && setShowReason(true)}
      onMouseLeave={() => setShowReason(false)}
    >
      <button
        type="button"
        aria-disabled={disabled}
        aria-describedby={disabled ? reasonId : undefined}
        onClick={handleClick}
        onFocus={() => disabled && setShowReason(true)}
        onBlur={() => setShowReason(false)}
        className={cx(
          "spring-pill inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full px-5 text-xs font-medium",
          disabled
            ? cx(
                "cursor-not-allowed border border-line bg-surface-recessed text-ink-faint opacity-75",
                shaking && "animate-shake",
              )
            : "bg-ink text-surface-panel hover:opacity-90",
          className,
        )}
      >
        <span>{label}</span>
        {icon}
      </button>
      {disabled ? (
        <p
          id={reasonId}
          className={cx(
            "mt-1.5 text-center font-mono text-[10px] text-ink-faint transition-opacity",
            showReason ? "opacity-100" : "opacity-80",
          )}
        >
          {disabledReason}
        </p>
      ) : null}
    </div>
  );
}

/**
 * 7) Bouncy segmented switch with spring-snappy pills.
 */
export function BouncySegmentedSwitch<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  className,
}: {
  options: readonly { id: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cx(
        "liquid-glass inline-flex items-center gap-0.5 rounded-full p-1",
        className,
      )}
    >
      {options.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.id)}
            className={cx(
              "spring-pill rounded-full px-3 py-1.5 text-[11px] font-medium",
              active
                ? "bg-ink text-surface-panel shadow-xs"
                : "text-ink-dim hover:text-ink",
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * 8) Compact floating Plus (+) menu for secondary 3D stage actions.
 */
export function PlusActionMenu({
  items,
}: {
  items: readonly { id: string; label: string; icon?: ReactNode; onSelect: () => void }[];
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative inline-flex items-center">
      {open ? (
        <div
          role="menu"
          className="liquid-glass absolute bottom-12 right-0 z-30 flex min-w-[168px] flex-col gap-1 rounded-[10px] p-1.5"
        >
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
              className="spring-pill flex min-h-[38px] items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-left text-[11px] font-medium text-ink hover:bg-surface-elevated"
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      ) : null}
      <button
        type="button"
        aria-expanded={open}
        aria-label={open ? "Close quick actions" : "Open quick actions"}
        onClick={() => setOpen((p) => !p)}
        className="liquid-glass spring-pill inline-flex size-9 items-center justify-center rounded-full text-ink"
      >
        {open ? (
          <X className="size-4" aria-hidden="true" />
        ) : (
          <Plus className="size-4" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}

/**
 * 9) Non-blocking status toast banner for explicit success/error feedback.
 */
export function StatusToastBanner({
  toast,
  onDismiss,
}: {
  toast: { id: number; tone: "success" | "error"; message: string } | null;
  onDismiss: () => void;
}) {
  if (!toast) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className={cx(
        "liquid-glass fixed left-1/2 top-[70px] z-50 flex -translate-x-1/2 items-center gap-2.5 rounded-full px-4 py-2 text-xs font-medium",
        toast.tone === "success" ? "text-pass" : "animate-shake text-fail",
      )}
    >
      <span
        className={cx(
          "size-2 rounded-full",
          toast.tone === "success" ? "bg-pass" : "bg-fail",
        )}
      />
      <span className="text-ink">{toast.message}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="ml-1 text-ink-faint hover:text-ink"
      >
        <X className="size-3.5" />
      </button>
    </div>
  );
}
