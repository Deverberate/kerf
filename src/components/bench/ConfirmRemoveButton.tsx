import { useState, type MouseEvent } from "react";
import { Trash2 } from "lucide-react";

import { cx } from "@/lib/cx";

export interface ConfirmRemoveButtonProps {
  partName: string;
  slotLabel: string;
  onConfirm: () => void;
  /**
   * `part` names the component in the idle label (specimen slab).
   * `slot` keeps the idle label to the bay (tray action bar) so the two removal
   * affordances are never confused; both confirmations name the component.
   */
  identify?: "part" | "slot";
  disabled?: boolean;
  showIcon?: boolean;
  className?: string;
}

/**
 * M4.4c explicit removal control.
 *
 * Removal is destructive, so it takes two deliberate activations: the first
 * names the installed component and asks for confirmation, the second removes
 * it. Escape or moving focus cancels. Nothing is announced as removed until the
 * caller's engine-backed mutation returns, and `Undo` can reverse it.
 */
export function ConfirmRemoveButton({
  partName,
  slotLabel,
  onConfirm,
  identify = "part",
  disabled = false,
  showIcon = false,
  className,
}: ConfirmRemoveButtonProps) {
  const [confirming, setConfirming] = useState(false);
  const isConfirming = confirming && !disabled;

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (!isConfirming) {
      setConfirming(true);
      return;
    }
    setConfirming(false);
    onConfirm();
  };

  const idleLabel =
    identify === "slot" ? `Remove ${slotLabel}` : `Remove ${partName} from the ${slotLabel} bay`;

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        onBlur={() => setConfirming(false)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && isConfirming) {
            event.stopPropagation();
            setConfirming(false);
          }
        }}
        disabled={disabled}
        aria-label={
          isConfirming
            ? `Confirm removing ${partName} from the ${slotLabel} bay`
            : idleLabel
        }
        data-confirming={isConfirming ? "true" : undefined}
        className={cx(
          "inline-flex items-center justify-center gap-1.5 transition-colors disabled:pointer-events-none disabled:opacity-45",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
          className,
          isConfirming && "border-fail-border bg-fail-surface text-fail",
        )}
      >
        {showIcon ? <Trash2 className="size-3" aria-hidden="true" /> : null}
        <span>{isConfirming ? "Confirm remove" : "Remove"}</span>
      </button>
      {isConfirming ? (
        <span role="status" className="sr-only">
          {`Press again to remove ${partName} from the ${slotLabel} bay. Escape cancels.`}
        </span>
      ) : null}
    </>
  );
}
