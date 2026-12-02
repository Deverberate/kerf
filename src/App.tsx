import { useState } from "react";
import { Tabs } from "@base-ui/react/tabs";

import { BuildReport } from "@/components/BuildReport";
import { WorkshopShell } from "@/components/bench/WorkshopShell";
import { Button, Chip, Panel, StatusIcon } from "@/components/ui";
import type { EngineFailure, RigFitEngine } from "@/core/engine";
import { DEFAULT_SCENARIO_ID, SCENARIOS, scenarioById } from "@/core/scenarios";
import { useEngine, type EngineState } from "@/core/useEngine";
import { cx } from "@/lib/cx";

type WorkspaceMode = "workshop" | "engine";

function getInitialMode(): WorkspaceMode {
  if (typeof window === "undefined") return "workshop";
  return new URLSearchParams(window.location.search).get("mode") === "engine"
    ? "engine"
    : "workshop";
}

export default function App() {
  const { state, retry } = useEngine();
  const [active, setActive] = useState<string>(DEFAULT_SCENARIO_ID);
  const [mode, setMode] = useState<WorkspaceMode>(getInitialMode);

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip">
      <Header state={state} mode={mode} onModeChange={setMode} />

      {mode === "workshop" ? (
        <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col">
          <WorkshopShell engineState={state} onRetryEngine={retry} />
        </main>
      ) : (
        <main className="mx-auto w-full max-w-[1180px] flex-1 px-3 pb-14 pt-4 sm:px-6 sm:pt-6">
          {state.status === "loading" ? <LoadingScreen /> : null}
          {state.status === "error" ? (
            <ErrorScreen failure={state.failure} onRetry={retry} />
          ) : null}
          {state.status === "ready" ? (
            <Workspace engine={state.engine} active={active} onActiveChange={setActive} />
          ) : null}

          <footer className="mt-8 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-line pt-3.5 font-mono text-[11px] leading-relaxed text-ink-faint">
            <span>
              Verdicts are computed in Rust, compiled to WebAssembly and rendered here unchanged.
            </span>
            <span className="label-drafting text-ink-faint">
              Nothing on this screen is authored copy except the labels.
            </span>
          </footer>
        </main>
      )}
    </div>
  );
}

function Header({
  state,
  mode,
  onModeChange,
}: {
  state: EngineState;
  mode: WorkspaceMode;
  onModeChange: (next: WorkspaceMode) => void;
}) {
  const ready = state.status === "ready";
  const issues = ready ? state.engine.dataIssues.length : 0;
  const statusTone = issues > 0 ? "warn" : "pass";

  return (
    <header className="border-b border-line bg-surface-panel">
      <div className="mx-auto flex w-full max-w-[1600px] flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5 sm:px-4">
        <div className="flex items-center gap-3">
          <span
            className="inline-flex size-6 shrink-0 items-center justify-center rounded-[2px] border border-accent-border bg-accent-surface"
            aria-hidden="true"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <path
                d="M1.5 3.5V1.5H3.5M8.5 1.5H10.5V3.5M10.5 8.5V10.5H8.5M3.5 10.5H1.5V8.5"
                stroke="currentColor"
                strokeWidth="1.2"
                className="text-accent"
              />
              <rect x="4.5" y="4.5" width="3" height="3" className="fill-ink" />
            </svg>
          </span>
          <div className="flex items-baseline gap-2.5">
            <span className="font-mono text-sm font-semibold tracking-[0.28em] text-ink">
              RIGFIT
            </span>
            <span className="hidden h-3 w-px bg-line sm:inline-block" aria-hidden="true" />
            <span className="label-drafting text-ink-faint">Construction Workshop</span>
          </div>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-x-2.5 gap-y-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-faint">
          <div
            className="inline-flex items-center rounded-[2px] border border-line bg-surface-recessed p-0.5"
            role="group"
            aria-label="Workspace mode"
          >
            <button
              type="button"
              onClick={() => onModeChange("workshop")}
              aria-pressed={mode === "workshop"}
              className={cx(
                "min-h-[44px] rounded-[2px] px-2.5 font-mono text-[10px] uppercase tracking-[0.12em] transition-colors xl:min-h-[30px]",
                mode === "workshop"
                  ? "bg-surface-elevated text-ink"
                  : "text-ink-faint hover:text-ink-dim",
              )}
            >
              Workshop Shell
            </button>
            <button
              type="button"
              onClick={() => onModeChange("engine")}
              aria-pressed={mode === "engine"}
              className={cx(
                "min-h-[44px] rounded-[2px] px-2.5 font-mono text-[10px] uppercase tracking-[0.12em] transition-colors xl:min-h-[30px]",
                mode === "engine"
                  ? "bg-surface-elevated text-ink"
                  : "text-ink-faint hover:text-ink-dim",
              )}
            >
              Verified Builds
            </button>
          </div>

          <span className="num-tech rounded-[2px] border border-line bg-surface-recessed px-2 py-1 text-ink-dim">
            {ready ? `engine v${state.engine.schemaVersion}` : "engine —"}
          </span>
          {ready ? (
            <span className="hidden num-tech rounded-[2px] border border-line bg-surface-recessed px-2 py-1 text-ink-dim sm:inline-block">
              {state.engine.parts().length} parts
            </span>
          ) : null}
          {ready ? (
            <Chip tone={statusTone} showIcon className="hidden sm:inline-flex">
              {issues > 0 ? `${issues} data issues` : "data ok"}
            </Chip>
          ) : null}
        </div>
      </div>
    </header>
  );
}

function LoadingScreen() {
  return (
    <Panel className="px-4 py-6 sm:px-6">
      <div className="flex items-center justify-between gap-3">
        <p className="label-drafting text-accent">Initialising</p>
        <span className="label-drafting text-ink-faint">WASM core</span>
      </div>
      <div className="mt-3 h-px w-full overflow-hidden bg-line">
        <div className="h-px w-1/3 bg-accent" />
      </div>
      <p className="mt-3 font-mono text-[11px] text-ink-dim">
        Loading the WebAssembly core and the embedded hardware catalog.
      </p>
    </Panel>
  );
}

function ErrorScreen({ failure, onRetry }: { failure: EngineFailure; onRetry: () => void }) {
  return (
    <div className="rounded-[2px] border border-fail-border bg-fail-surface px-4 py-6 sm:px-6">
      <div className="flex items-center gap-2 text-fail">
        <StatusIcon tone="fail" className="size-3.5" />
        <p className="label-drafting text-fail">Engine unavailable · {failure.kind}</p>
      </div>
      <h1 className="mt-3 text-xl font-semibold tracking-tight text-ink sm:text-2xl">
        {failure.message}
      </h1>
      {failure.detail ? (
        <p className="mt-3 max-w-[64ch] break-words border-l border-fail-border pl-3 font-mono text-[11px] leading-relaxed text-ink-dim">
          {failure.detail}
        </p>
      ) : null}
      <p className="mt-4 max-w-[60ch] text-sm leading-relaxed text-ink-dim">
        No verdict is shown, because a mocked one would be worse than none.
      </p>
      <Button onClick={onRetry} className="mt-5">
        Retry
      </Button>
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
  const current = scenarioById(active);

  return (
    <Tabs.Root value={active} onValueChange={(next) => onActiveChange(String(next))}>
      <div className="rounded-[2px] border border-line bg-surface-panel">
        <Tabs.List className="grid grid-cols-2 gap-px bg-line sm:grid-cols-4">
          {SCENARIOS.map((scenario, index) => {
            const isActive = active === scenario.id;
            return (
              <Tabs.Tab
                key={scenario.id}
                value={scenario.id}
                className={cx(
                  "group relative flex min-h-[44px] items-center justify-between gap-2 border-b-2 bg-surface-panel px-3 py-2.5 text-left font-mono uppercase sm:min-h-[42px]",
                  "text-[10px] tracking-[0.12em] transition-colors sm:px-4 sm:py-3 sm:text-[11px]",
                  "focus-visible:z-10",
                  isActive
                    ? "border-b-accent bg-surface-elevated text-ink"
                    : "border-b-transparent text-ink-faint hover:bg-surface-recessed hover:text-ink-dim",
                )}
              >
                <span>{scenario.label}</span>
                <span
                  aria-hidden="true"
                  className={cx(
                    "num-tech shrink-0 text-[9px] tracking-[0.14em]",
                    isActive ? "text-accent" : "text-ink-muted group-hover:text-ink-faint",
                  )}
                >
                  {String(index + 1).padStart(2, "0")}
                </span>
              </Tabs.Tab>
            );
          })}
        </Tabs.List>

        <div className="flex items-baseline gap-2 border-t border-line bg-surface-recessed/50 px-3 py-2 font-mono text-[11px] leading-relaxed text-ink-dim sm:px-4">
          <span className="text-accent" aria-hidden="true">
            ▸
          </span>
          <p>{current.summary}</p>
        </div>
      </div>

      {/**
       * One panel, tracking the selection, rather than one per build.
       *
       * Base UI leaves a previously opened panel mounted, so a panel per build
       * stacks two reports down the page. Keying a single panel by the active id
       * guarantees exactly one report is on screen.
       */}
      <Tabs.Panel key={active} value={active} className="mt-4">
        <BuildReport engine={engine} scenario={current} />
      </Tabs.Panel>
    </Tabs.Root>
  );
}
