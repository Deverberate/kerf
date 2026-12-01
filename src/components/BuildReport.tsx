import { useMemo } from "react";

import type { RigFitEngine } from "@/core/engine";
import type { Scenario } from "@/core/scenarios";

import { DataSheet } from "./DataSheet";
import { Disclosures } from "./Disclosures";
import { PartsPanel } from "./PartsPanel";
import { Panel } from "./ui";
import { VerdictSection } from "./VerdictSection";
import { WhyReceipt } from "./WhyReceipt";

/**
 * One build, evaluated once.
 *
 * The evaluation is the only source of truth on this screen: the verdict, every
 * number, every sentence under "Why" and every disclosure is read from it. The
 * component adds layout, not opinion.
 */
export function BuildReport({ engine, scenario }: { engine: RigFitEngine; scenario: Scenario }) {
  const result = useMemo(() => {
    try {
      return { ok: true as const, evaluation: engine.evaluate(scenario.build) };
    } catch (cause) {
      return { ok: false as const, cause };
    }
  }, [engine, scenario]);

  const catalog = useMemo(() => engine.parts(), [engine]);

  if (!result.ok) {
    const message = result.cause instanceof Error ? result.cause.message : String(result.cause);
    return (
      <div className="rounded-[2px] border border-fail-border bg-fail-surface px-4 py-5 sm:px-6">
        <p className="label-drafting text-fail">Evaluation failed</p>
        <p className="mt-2 max-w-[60ch] text-sm leading-relaxed text-ink-dim">{message}</p>
        <p className="mt-2 font-mono text-[11px] text-ink-faint">
          No verdict is shown because the engine did not produce one.
        </p>
      </div>
    );
  }

  const { evaluation } = result;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
      <Panel className="min-w-0 overflow-hidden">
        <VerdictSection evaluation={evaluation} />
        <WhyReceipt evaluation={evaluation} />
        <Disclosures evaluation={evaluation} dataIssues={engine.dataIssues} />
      </Panel>

      <aside className="min-w-0 lg:sticky lg:top-4">
        <Panel className="overflow-hidden">
          <PartsPanel evaluation={evaluation} />
          <DataSheet evaluation={evaluation} catalog={catalog} />
        </Panel>
      </aside>
    </div>
  );
}
