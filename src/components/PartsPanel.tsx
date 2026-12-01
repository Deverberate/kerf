import type { BuildEvaluation } from "@/core/generated/BuildEvaluation";
import { SLOT_LABEL, SLOT_ORDER } from "@/core/catalog";
import { formatInr } from "@/lib/format";

import { Chip, SectionHead } from "./ui";

export function PartsPanel({ evaluation }: { evaluation: BuildEvaluation }) {
  const { totals } = evaluation;

  return (
    <div>
      <SectionHead
        index="A"
        title="Build"
        aside={
          <span className="label-drafting num-tech text-ink-faint">
            {evaluation.parts.length}/{SLOT_ORDER.length} slots
          </span>
        }
      />

      <ul className="divide-y divide-line">
        {SLOT_ORDER.map((slot) => {
          const part = evaluation.parts.find((candidate) => candidate.category === slot);
          return (
            <li key={slot} className="flex items-baseline gap-3 px-4 py-2.5">
              <span className="w-14 shrink-0 label-drafting text-ink-faint">
                {SLOT_LABEL[slot]}
              </span>
              <span className="min-w-0 flex-1 text-[13px] leading-snug">
                {part ? (
                  <span className="text-ink-dim">
                    <span className="text-ink">{part.brand}</span> {part.model}
                  </span>
                ) : (
                  <Chip tone="neutral">not selected</Chip>
                )}
              </span>
              {part?.price_inr != null ? (
                <span className="num-tech shrink-0 text-[11px] text-ink-faint">
                  {formatInr(part.price_inr)}
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>

      <div className="num-tech border-t border-line bg-surface-recessed/40 text-[11px]">
        <dl className="divide-y divide-line">
          <div className="px-4 py-2.5">
            <div className="flex items-baseline justify-between gap-3 py-0.5">
              <dt className="text-ink-faint">Total</dt>
              <dd className="font-medium text-ink">
                {formatInr(totals.price_inr)}
                <span className="ml-2 text-[10px] font-normal uppercase tracking-[0.1em] text-ink-faint">
                  indicative
                </span>
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-3 py-0.5">
              <dt className="text-ink-faint">Rate</dt>
              <dd className="text-ink-dim">₹{totals.usd_inr_rate.toFixed(2)} / USD</dd>
            </div>
          </div>

          <div className="px-4 py-2.5">
            <div className="flex items-baseline justify-between gap-3 py-0.5">
              <dt className="text-ink-faint">Estimated load</dt>
              <dd className="font-medium text-ink">
                {Math.round(totals.load_w)} W
                <span className="font-normal text-ink-faint">
                  {" / "}
                  {totals.psu_w != null ? `${Math.round(totals.psu_w)} W` : "—"}
                </span>
              </dd>
            </div>
          </div>
        </dl>
      </div>
    </div>
  );
}
