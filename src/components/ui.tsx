import type { ReactNode } from "react";

import type { Verdict } from "@/core/generated/Verdict";
import { cx } from "@/lib/cx";

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx("border border-line bg-carbon-900/85", className)}>{children}</section>;
}

/** `01 / CLEARANCE` — the drafting-sheet way of numbering a block. */
export function SectionHead({
  index,
  title,
  aside,
}: {
  index: string;
  title: string;
  aside?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 border-b border-line px-4 py-2.5">
      <span className="label-drafting text-ink-faint">{index}</span>
      <h2 className="label-drafting text-ink-dim">{title}</h2>
      {aside ? <div className="ml-auto">{aside}</div> : null}
    </div>
  );
}

export type Tone = "fail" | "warn" | "pass" | "unknown" | "neutral";

const TONE_TEXT: Record<Tone, string> = {
  fail: "text-fail",
  warn: "text-warn",
  pass: "text-pass",
  unknown: "text-unknown",
  neutral: "text-ink-dim",
};

const TONE_DOT: Record<Tone, string> = {
  fail: "bg-fail",
  warn: "bg-warn",
  pass: "bg-pass",
  unknown: "bg-unknown",
  neutral: "bg-ink-faint",
};

export function Chip({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 border border-current px-1.5 py-0.5",
        "font-mono text-[10px] uppercase leading-none tracking-[0.12em]",
        TONE_TEXT[tone],
      )}
    >
      {children}
    </span>
  );
}

export function ToneDot({ tone }: { tone: Tone }) {
  return <span className={cx("inline-block size-1.5 shrink-0", TONE_DOT[tone])} aria-hidden="true" />;
}

/**
 * How each of the engine's four states is presented.
 *
 * These strings describe the state; they never restate a measurement or claim a
 * verdict the engine did not return.
 */
export const VERDICT_PRESENTATION: Record<
  Verdict,
  { label: string; headline: string; tone: Tone; text: string; rule: string }
> = {
  INCOMPATIBLE: {
    label: "Does not fit",
    headline: "At least one constraint physically fails.",
    tone: "fail",
    text: "text-fail",
    rule: "border-fail",
  },
  INSUFFICIENT_DATA: {
    label: "Cannot determine",
    headline:
      "A constraint cannot be checked from published data. RigFit will not call this a pass.",
    tone: "unknown",
    text: "text-unknown",
    rule: "border-unknown",
  },
  COMPATIBLE_WITH_DISCLAIMERS: {
    label: "Fits, with disclaimers",
    headline: "Nothing is violated, but part of this fit is a compromise you should know about.",
    tone: "warn",
    text: "text-warn",
    rule: "border-warn",
  },
  COMPATIBLE: {
    label: "Fits",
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

/** Short labels for the engine's rule ids. Presentation only. */
export const RULE_TITLE: Record<string, string> = {
  gpu_length: "GPU length",
  cooler_height: "Cooler height",
  psu_length: "PSU length",
  cpu_socket: "CPU socket",
  cooler_socket: "Cooler mounting",
  mb_form_factor: "Motherboard form factor",
  psu_form_factor: "PSU form factor",
  ram_clearance: "Memory clearance",
  psu_headroom: "Power headroom",
  gpu_power: "GPU power connector",
};

export function ruleTitle(ruleId: string): string {
  return RULE_TITLE[ruleId] ?? ruleId.replace(/_/g, " ");
}
