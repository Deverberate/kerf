import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { AlertTriangle, Check, HelpCircle, XOctagon } from "lucide-react";

import type { Verdict } from "@/core/generated/Verdict";
import { cx } from "@/lib/cx";

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section className={cx("rounded-[2px] border border-line bg-surface-panel/95", className)}>
      {children}
    </section>
  );
}

export function InsetFrame({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx("rounded-[2px] border border-line bg-surface-recessed/80", className)}>
      {children}
    </div>
  );
}

const buttonVariants = cva(
  [
    "inline-flex items-center justify-center gap-2 rounded-[2px] border font-mono",
    "text-[11px] uppercase tracking-[0.12em] transition-colors",
    "focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent",
    "disabled:pointer-events-none disabled:opacity-45",
  ],
  {
    variants: {
      variant: {
        default:
          "border-line bg-surface-elevated text-ink hover:border-line-strong hover:bg-surface-interactive",
        accent:
          "border-accent-border bg-accent-surface text-accent hover:border-accent hover:bg-accent/15",
        ghost:
          "border-transparent bg-transparent text-ink-dim hover:border-line hover:bg-surface-recessed hover:text-ink",
      },
      size: {
        sm: "min-h-[36px] px-2.5 py-1 sm:min-h-[30px]",
        md: "min-h-[44px] px-3.5 py-1.5 sm:min-h-[36px]",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "md",
    },
  },
);

export function Button({
  className,
  variant,
  size,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof buttonVariants>) {
  return (
    <button type={type} className={cx(buttonVariants({ variant, size }), className)} {...props} />
  );
}

/** `01 / CLEARANCE` — the drafting-sheet way of numbering a block. */
export function SectionHead({
  index,
  title,
  aside,
  className,
}: {
  index: string;
  title: string;
  aside?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cx(
        "flex items-center gap-3 border-b border-line bg-surface-recessed/50 px-4 py-2.5",
        className,
      )}
    >
      <span className="label-drafting num-tech text-accent">{index}</span>
      <span className="h-3 w-px bg-line" aria-hidden="true" />
      <h2 className="label-drafting text-ink-dim">{title}</h2>
      {aside ? <div className="ml-auto">{aside}</div> : null}
    </div>
  );
}

export type Tone = "fail" | "warn" | "pass" | "unknown" | "neutral";

const TONE_CHIP: Record<Tone, string> = {
  fail: "border-fail-border bg-fail-surface text-fail",
  warn: "border-warn-border bg-warn-surface text-warn",
  pass: "border-pass-border bg-pass-surface text-pass",
  unknown: "border-unknown-border bg-unknown-surface text-unknown",
  neutral: "border-line-strong bg-surface-elevated text-ink-dim",
};

const TONE_DOT: Record<Tone, string> = {
  fail: "bg-fail",
  warn: "bg-warn",
  pass: "bg-pass",
  unknown: "bg-unknown",
  neutral: "bg-ink-faint",
};

export function StatusIcon({ tone, className }: { tone: Tone; className?: string }) {
  const iconClass = cx("size-3 shrink-0", className);
  switch (tone) {
    case "pass":
      return <Check className={iconClass} aria-hidden="true" strokeWidth={2.25} />;
    case "warn":
      return <AlertTriangle className={iconClass} aria-hidden="true" strokeWidth={2} />;
    case "fail":
      return <XOctagon className={iconClass} aria-hidden="true" strokeWidth={2} />;
    case "unknown":
      return <HelpCircle className={iconClass} aria-hidden="true" strokeWidth={2} />;
    case "neutral":
      return <ToneDot tone="neutral" />;
  }
}

export function Chip({
  tone,
  showIcon = false,
  children,
  className,
}: {
  tone: Tone;
  showIcon?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 rounded-[2px] border px-1.5 py-0.5",
        "font-mono text-[10px] uppercase leading-none tracking-[0.12em]",
        TONE_CHIP[tone],
        className,
      )}
    >
      {showIcon ? <StatusIcon tone={tone} className="size-2.5" /> : null}
      {children}
    </span>
  );
}

export function ToneDot({ tone }: { tone: Tone }) {
  return (
    <span
      className={cx("inline-block size-1.5 shrink-0 rounded-[1px]", TONE_DOT[tone])}
      aria-hidden="true"
    />
  );
}

/**
 * How each of the engine's four states is presented.
 *
 * These strings describe the state; they never restate a measurement or claim a
 * verdict the engine did not return.
 */
export const VERDICT_PRESENTATION: Record<
  Verdict,
  { label: string; code: string; headline: string; tone: Tone; text: string; rule: string }
> = {
  INCOMPATIBLE: {
    label: "Does not fit",
    code: "INCOMPATIBLE",
    headline: "At least one constraint physically fails.",
    tone: "fail",
    text: "text-fail",
    rule: "border-fail",
  },
  INSUFFICIENT_DATA: {
    label: "Cannot determine",
    code: "INSUFFICIENT DATA",
    headline:
      "A constraint cannot be checked from published data. RigFit will not call this a pass.",
    tone: "unknown",
    text: "text-unknown",
    rule: "border-unknown",
  },
  COMPATIBLE_WITH_DISCLAIMERS: {
    label: "Fits, with disclaimers",
    code: "WITH DISCLAIMERS",
    headline: "Nothing is violated, but part of this fit is a compromise you should know about.",
    tone: "warn",
    text: "text-warn",
    rule: "border-warn",
  },
  COMPATIBLE: {
    label: "Fits",
    code: "COMPATIBLE",
    headline: "Every constraint RigFit checked passes on published data.",
    tone: "pass",
    text: "text-pass",
    rule: "border-pass",
  },
};

export const VERDICT_TONE: Record<Verdict, Tone> = {
  INCOMPATIBLE: "fail",
  INSUFFICIENT_DATA: "unknown",
  COMPATIBLE_WITH_DISCLAIMERS: "warn",
  COMPATIBLE: "pass",
};

/**
 * Text colour for a measured difference.
 *
 * The status comes from the engine's own `outcome`, never from the sign of the
 * delta: the engine reports `delta = actual - limit`, so a positive number means
 * "over the limit" for a clearance rule but "headroom" for a PSU requirement
 * (750 W against a 700 W recommendation is +50 W and fully compatible). Only an
 * INCOMPATIBLE outcome may be painted as a failure.
 */
export function evidenceDeltaClass(outcome: Verdict, neutralClass = "text-ink-dim"): string {
  switch (outcome) {
    case "INCOMPATIBLE":
      return "text-fail";
    case "COMPATIBLE_WITH_DISCLAIMERS":
      return "text-warn";
    case "INSUFFICIENT_DATA":
      return "text-unknown";
    case "COMPATIBLE":
      return neutralClass;
  }
}

/** Short labels for the engine's rule ids. Presentation only. */
export const RULE_TITLE: Record<string, string> = {
  gpu_length: "GPU length",
  gpu_height: "GPU height",
  gpu_thickness: "GPU thickness",
  cooler_height: "Cooler height",
  psu_length: "PSU length",
  cpu_socket: "CPU socket",
  cooler_socket: "Cooler mounting",
  mb_form_factor: "Motherboard form factor",
  psu_form_factor: "PSU form factor",
  ram_clearance: "Memory clearance",
  riser_generation: "Vertical PCIe riser",
  psu_load_estimate: "Estimated system load",
  mfg_psu_requirement: "Manufacturer PSU requirement",
  psu_headroom: "Power headroom",
  gpu_power: "GPU power connector",
};

export function ruleTitle(ruleId: string): string {
  return RULE_TITLE[ruleId] ?? ruleId.replace(/_/g, " ");
}
