import { useMemo, useState } from "react";
import { Collapsible } from "@base-ui/react/collapsible";

import type { BuildEvaluation } from "@/core/generated/BuildEvaluation";
import type { CatalogPart, CatalogSpec, Confidence } from "@/core/catalog";
import { cx } from "@/lib/cx";
import { hostOf, humaniseKey } from "@/lib/format";

import { Chip, type Tone } from "./ui";

const CONFIDENCE_TONE: Record<Confidence, Tone> = {
  manufacturer: "pass",
  verified: "pass",
  derived: "warn",
  estimated: "warn",
  unknown: "unknown",
};

function unitSuffix(unit: string): string {
  switch (unit) {
    case "mm":
      return "mm";
    case "watt":
      return "W";
    case "rupee":
      return "₹";
    default:
      return "";
  }
}

/**
 * The audit trail, in the product.
 *
 * Every figure the engine used for this build, with the document it came from,
 * how far it can be trusted, and when it was last read. Collapsed by default
 * because it is reference material, but always one click from the verdict.
 */
export function DataSheet({
  evaluation,
  catalog,
}: {
  evaluation: BuildEvaluation;
  catalog: CatalogPart[];
}) {
  const [open, setOpen] = useState(false);

  const parts = useMemo(() => {
    const byId = new Map(catalog.map((part) => [part.id, part]));
    return evaluation.parts
      .map((echo) => byId.get(echo.id))
      .filter((part): part is CatalogPart => part !== undefined);
  }, [catalog, evaluation.parts]);

  return (
    <div className="border-t border-line">
      <Collapsible.Root open={open} onOpenChange={setOpen}>
        <Collapsible.Trigger
          className={cx(
            "flex min-h-[44px] w-full items-center gap-3 border-b border-line bg-surface-recessed/50 px-4 py-2.5 text-left sm:min-h-[38px]",
            "transition-colors hover:bg-surface-elevated",
          )}
        >
          <span className="label-drafting num-tech text-accent">B</span>
          <span className="h-3 w-px bg-line" aria-hidden="true" />
          <span className="label-drafting text-ink-dim">Data sheet</span>
          <span className="ml-auto font-mono text-[10px] uppercase tracking-[0.12em] text-ink-faint">
            {open ? "close −" : "open +"}
          </span>
        </Collapsible.Trigger>

        <Collapsible.Panel>
          <div className="divide-y divide-line">
            {parts.map((part) => (
              <PartSheet key={part.id} part={part} />
            ))}
          </div>
          <p className="border-t border-line px-4 py-3 font-mono text-[10px] leading-relaxed text-ink-faint">
            A figure marked “not published” was looked for and does not exist in public
            documentation. RigFit records that instead of guessing.
          </p>
        </Collapsible.Panel>
      </Collapsible.Root>
    </div>
  );
}

function PartSheet({ part }: { part: CatalogPart }) {
  const entries = Object.entries(part.specs);

  return (
    <div className="px-4 py-3">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[12px] leading-snug text-ink-dim">
          <span className="text-ink">{part.brand}</span> {part.model}
        </p>
        <SourceLink url={part.provenance.source_url} />
      </div>

      {entries.length === 0 ? (
        <p className="mt-1.5 font-mono text-[10px] text-ink-faint">
          No numeric figures; categorical facts only.
        </p>
      ) : (
        <ul className="num-tech mt-2 space-y-1">
          {entries.map(([key, specs]) =>
            specs.map((spec: CatalogSpec, index: number) => (
              <li
                key={`${key}-${index}`}
                className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[10px] leading-relaxed"
              >
                <span className="text-ink-faint">{humaniseKey(key)}</span>
                <span className={spec.value == null ? "text-warn" : "text-ink"}>
                  {spec.value == null
                    ? "not published"
                    : `${spec.value} ${unitSuffix(spec.unit)}`.trim()}
                </span>
                <Chip tone={CONFIDENCE_TONE[spec.provenance.confidence]}>
                  {spec.provenance.confidence}
                </Chip>
                {index === 0 && specs.length > 1 ? <Chip tone="warn">disputed</Chip> : null}
                <span className="text-ink-faint">
                  {spec.provenance.verification.replace(/_/g, " ")} · {spec.provenance.last_checked}
                </span>
                <SourceLink url={spec.provenance.source_url} />
              </li>
            )),
          )}
        </ul>
      )}

      {part.notes.length > 0 ? (
        <ul className="mt-2 space-y-1">
          {part.notes.map((note, index) => (
            <li key={index} className="text-[11px] leading-relaxed text-ink-faint">
              {note}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function SourceLink({ url }: { url?: string | null }) {
  if (!url) {
    return <span className="font-mono text-[10px] text-ink-faint">no source</span>;
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer noopener"
      className="font-mono text-[10px] text-ink-faint underline decoration-ink-muted underline-offset-2 hover:text-ink-dim hover:decoration-ink-dim"
      title={url}
    >
      {hostOf(url)} ↗
    </a>
  );
}
