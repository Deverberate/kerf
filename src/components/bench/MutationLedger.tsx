import { Undo2 } from "lucide-react";

import type { MutationReceipt } from "@/core/useWorkshopBuilder";
import { Chip, type Tone } from "@/components/ui";
import { cx } from "@/lib/cx";

export interface MutationLedgerProps {
  lastMutation: MutationReceipt | null;
  canUndo: boolean;
  undoLabel: string | null;
  undoDepth: number;
  historyLimit: number;
  /** False while the WASM engine is booting or failed to load. */
  engineReady: boolean;
  onUndo: () => void;
}

const STATUS_TEXT: Record<MutationReceipt["status"], string> = {
  applied: "Applied",
  restored: "Restored",
  rejected: "Rejected",
};

const STATUS_TONE: Record<MutationReceipt["status"], Tone> = {
  applied: "pass",
  restored: "neutral",
  rejected: "fail",
};

/**
 * M4.4c construction ledger.
 *
 * A single honest line about the last mutation attempt and the undo affordance.
 * It only ever reports outcomes the engine already accepted (`applied` /
 * `restored`) or a mutation that was refused before commit (`rejected`); it
 * stores no verdict of its own and never implies a pending success.
 */
export function MutationLedger({
  lastMutation,
  canUndo,
  undoLabel,
  undoDepth,
  historyLimit,
  engineReady,
  onUndo,
}: MutationLedgerProps) {
  const undoAvailable = canUndo && engineReady;
  const buttonLabel = !engineReady
    ? "Undo unavailable — engine not ready"
    : !canUndo
      ? "Undo unavailable — no reversible mutation"
      : (undoLabel ?? "Undo last mutation");

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b border-line bg-surface-recessed/60 px-3 py-1.5 sm:px-4"
      aria-label="Construction ledger"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <span className="label-drafting shrink-0 text-ink-faint">Construction ledger</span>
        <p
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 font-mono text-[10px] leading-relaxed text-ink-dim"
        >
          {lastMutation ? (
            <>
              <Chip tone={STATUS_TONE[lastMutation.status]} showIcon>
                {STATUS_TEXT[lastMutation.status]}
              </Chip>
              <span className="min-w-0 break-words">{lastMutation.label}</span>
            </>
          ) : (
            <span className="text-ink-faint">
              No component mutations yet · installed build is canonical
            </span>
          )}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="label-drafting num-tech shrink-0 text-ink-faint">
          {undoDepth}/{historyLimit} reversible
        </span>
        <button
          type="button"
          onClick={onUndo}
          disabled={!undoAvailable}
          aria-label={buttonLabel}
          title={
            undoAvailable
              ? `${undoLabel} · ⌘/Ctrl+Z`
              : engineReady
                ? "No successful mutation to reverse"
                : "Waiting for the Rust/WASM engine"
          }
          className={cx(
            "inline-flex min-h-[44px] items-center gap-1.5 rounded-[2px] border px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors xl:min-h-[30px]",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
            undoAvailable
              ? "border-accent-border bg-accent-surface text-accent hover:bg-accent/15"
              : "border-line bg-surface-panel text-ink-faint",
          )}
        >
          <Undo2 className="size-3 shrink-0" aria-hidden="true" />
          <span className="max-w-[22ch] truncate">
            {undoAvailable ? undoLabel : "No undo history"}
          </span>
        </button>
      </div>
    </div>
  );
}
