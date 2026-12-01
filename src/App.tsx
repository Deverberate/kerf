import { useState } from "react";
import { Tabs } from "@base-ui/react/tabs";

import { BuildReport } from "@/components/BuildReport";
import type { EngineFailure, RigFitEngine } from "@/core/engine";
import { DEFAULT_SCENARIO_ID, SCENARIOS, scenarioById } from "@/core/scenarios";
import { useEngine, type EngineState } from "@/core/useEngine";
import { cx } from "@/lib/cx";

export default function App() {
  const { state, retry } = useEngine();
  const [active, setActive] = useState<string>(DEFAULT_SCENARIO_ID);

  return (
    <div className="min-h-dvh">
      <Header state={state} />

      <main className="mx-auto w-full max-w-[1180px] px-3 pb-14 pt-4 sm:px-6 sm:pt-6">
        {state.status === "loading" ? <LoadingScreen /> : null}
        {state.status === "error" ? (
          <ErrorScreen failure={state.failure} onRetry={retry} />
        ) : null}
        {state.status === "ready" ? (
          <Workspace engine={state.engine} active={active} onActiveChange={setActive} />
        ) : null}

        <footer className="mt-8 border-t border-line pt-3 font-mono text-[10px] leading-relaxed text-ink-faint">
          Verdicts are computed in Rust, compiled to WebAssembly and rendered here unchanged.
          Nothing on this screen is authored copy except the labels.
        </footer>
      </main>
    </div>
  );
}

function Header({ state }: { state: EngineState }) {
  const ready = state.status === "ready";
  const issues = ready ? state.engine.dataIssues.length : 0;

  return (
    <header className="border-b border-line bg-carbon-950/85 backdrop-blur">
      <div className="mx-auto flex w-full max-w-[1180px] flex-wrap items-center gap-x-4 gap-y-1.5 px-3 py-3 sm:px-6">
        <div className="flex items-baseline gap-3">
          <span className="font-mono text-sm font-medium tracking-[0.3em] text-ink">RIGFIT</span>
          <span className="label-drafting text-ink-faint">Build compatibility</span>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-faint">
          <span>{ready ? `engine v${state.engine.schemaVersion}` : "engine —"}</span>
          {ready ? <span>{state.engine.parts().length} parts</span> : null}
          {ready ? (
            <span
              className={cx("inline-flex items-center gap-1.5", issues > 0 ? "text-warn" : "text-pass")}
            >
              <span
                className={cx("inline-block size-1.5", issues > 0 ? "bg-warn" : "bg-pass")}
                aria-hidden="true"
              />
              {issues > 0 ? `${issues} data issues` : "data ok"}
            </span>
          ) : null}
        </div>
      </div>
    </header>
  );
}

function LoadingScreen() {
  return (
    <div className="border border-line bg-carbon-900/80 px-4 py-6 sm:px-6">
      <p className="label-drafting text-ink-faint">Initialising</p>
      <div className="mt-3 h-px w-full overflow-hidden bg-line">
        <div className="h-px w-1/3 animate-pulse bg-ink-faint" />
      </div>
      <p className="mt-3 font-mono text-[11px] text-ink-faint">
        Loading the WebAssembly core and the embedded hardware catalog.
      </p>
    </div>
  );
}

function ErrorScreen({ failure, onRetry }: { failure: EngineFailure; onRetry: () => void }) {
  return (
    <div className="border border-fail/40 bg-fail/[0.06] px-4 py-6 sm:px-6">
      <p className="label-drafting text-fail">Engine unavailable · {failure.kind}</p>
      <h1 className="mt-3 text-xl font-semibold tracking-tight text-ink sm:text-2xl">
        {failure.message}
      </h1>
      {failure.detail ? (
        <p className="mt-3 max-w-[64ch] break-words border-l border-line-strong pl-3 font-mono text-[11px] leading-relaxed text-ink-dim">
          {failure.detail}
        </p>
      ) : null}
      <p className="mt-4 max-w-[60ch] text-sm leading-relaxed text-ink-dim">
        No verdict is shown, because a mocked one would be worse than none.
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-5 border border-line bg-carbon-800 px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-ink hover:border-line-strong"
      >
        Retry
      </button>
    </div>
  );
}

function Workspace({
  engine,
  active,
  onActiveChange,
}: {
  engine: RigFitEngine;
  active: string;
  onActiveChange: (id: string) => void;
}) {
  return (
    <Tabs.Root value={active} onValueChange={(next) => onActiveChange(String(next))}>
      <Tabs.List className="flex flex-wrap border border-line bg-carbon-900/85">
        {SCENARIOS.map((scenario) => (
          <Tabs.Tab
            key={scenario.id}
            value={scenario.id}
            className={cx(
              "min-w-[7.5rem] flex-1 border-b-2 px-3 py-2.5 text-left font-mono uppercase",
              "text-[10px] tracking-[0.12em] transition-colors sm:text-[11px]",
              active === scenario.id
                ? "border-ink bg-carbon-800 text-ink"
                : "border-transparent text-ink-faint hover:bg-carbon-850 hover:text-ink-dim",
            )}
          >
            {scenario.label}
          </Tabs.Tab>
        ))}
      </Tabs.List>

      <p className="mt-2 mb-3 font-mono text-[11px] leading-relaxed text-ink-faint">
        {scenarioById(active).summary}
      </p>

      {/**
       * One panel, tracking the selection, rather than one per build.
       *
       * Base UI leaves a previously opened panel mounted, so a panel per build
       * stacks two reports down the page. Keying a single panel by the active id
       * guarantees exactly one report is on screen.
       */}
      <Tabs.Panel key={active} value={active}>
        <BuildReport engine={engine} scenario={scenarioById(active)} />
      </Tabs.Panel>
    </Tabs.Root>
  );
}
