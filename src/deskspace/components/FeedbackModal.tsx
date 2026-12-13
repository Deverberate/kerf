import { toast } from "sonner";

import { cx } from "@/lib/cx";
import { APP_NAME } from "../brand";
import type { DeskSpec, RenderStyle } from "../core/types";

export interface FeedbackItem {
  id: string;
  name: string;
  message: string;
  at: number;
}

interface FeedbackModalProps {
  panelSurface: string;
  feedbackName: string;
  feedbackMsg: string;
  feedbackItems: FeedbackItem[];
  desk: DeskSpec;
  itemCount: number;
  fitSummary: string;
  renderStyle: RenderStyle;
  onNameChange: (name: string) => void;
  onMsgChange: (msg: string) => void;
  onSubmit: () => void;
  onClose: () => void;
}

export function FeedbackModal({
  panelSurface,
  feedbackName,
  feedbackMsg,
  feedbackItems,
  desk,
  itemCount,
  fitSummary,
  renderStyle,
  onNameChange,
  onMsgChange,
  onSubmit,
  onClose,
}: FeedbackModalProps) {
  return (
    <div
      onClick={onClose}
      className="pointer-events-auto fixed inset-0 z-50 flex items-start justify-center bg-black/60 px-4 pt-24 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={cx(panelSurface, "w-full max-w-md overflow-hidden rounded-2xl p-3")}
      >
        <div className="flex items-center justify-between">
          <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-white/50">
            Local Notes &amp; Diagnostic Report
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-white/60 hover:bg-white/10 hover:text-white"
            aria-label="Close feedback"
          >
            ✕
          </button>
        </div>
        <p className="mt-2 text-[10px] text-white/55">
          Saved locally in this browser (not sent to a server). Use Copy Bug Report to paste diagnostics into an issue or message.
        </p>
        <input
          type="text"
          value={feedbackName}
          onChange={(e) => onNameChange(e.target.value)}
          placeholder="Anonymous"
          maxLength={24}
          className="mt-2 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white placeholder:text-white/40 focus:outline-none"
        />
        <textarea
          value={feedbackMsg}
          onChange={(e) => onMsgChange(e.target.value)}
          placeholder={`What should ${APP_NAME} do better?`}
          maxLength={280}
          rows={3}
          className="mt-2 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white placeholder:text-white/40 focus:outline-none"
        />
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={onSubmit}
            className="flex-1 rounded-xl border border-[#e58f3c]/60 bg-[#e58f3c]/15 py-2 font-mono text-[10px] tracking-[0.14em] text-[#e58f3c] hover:bg-[#e58f3c]/25"
          >
            SAVE NOTE LOCAL
          </button>
          <button
            type="button"
            onClick={async () => {
              const report = [
                feedbackMsg.trim() ? `Note: ${feedbackMsg.trim()}` : "Note: (none)",
                `Viewport: ${window.innerWidth}x${window.innerHeight}`,
                `Desk: ${desk.label} (${desk.widthCm}x${desk.depthCm} cm)`,
                `Items: ${itemCount}`,
                `Fit: ${fitSummary}`,
                `Style: ${renderStyle}`,
              ].join("\n");
              const { copyTextWithFallback } = await import("../core/clipboard");
              const ok = await copyTextWithFallback(report);
              if (ok) {
                toast.success("Copied diagnostic report");
              } else {
                toast("Could not access clipboard");
              }
            }}
            className="rounded-xl border border-white/20 bg-white/10 px-3 py-2 font-mono text-[10px] tracking-[0.08em] text-white/85 hover:bg-white/15"
          >
            Copy Bug Report
          </button>
        </div>
        {feedbackItems.length > 0 && (
          <div className="mt-3 flex max-h-40 flex-col gap-1 overflow-y-auto">
            {feedbackItems.slice(0, 10).map((f) => (
              <div key={f.id} className="rounded-lg border border-white/10 bg-black/25 px-2.5 py-2">
                <p className="text-[10px] text-white/80">{f.message}</p>
                <p className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.12em] text-white/40">
                  {f.name} · {new Date(f.at).toLocaleDateString()}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
