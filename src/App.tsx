import { useState } from "react";
import { Tabs } from "@base-ui/react/tabs";
import { Moon, Sun } from "lucide-react";

import { BuildReport } from "@/components/BuildReport";
import { WorkshopShell } from "@/components/bench/WorkshopShell";
import { EditorialLanding } from "@/components/landing/EditorialLanding";
import { EditorialLookbookStudio } from "@/components/studio/EditorialLookbookStudio";
import { Button, Panel, StatusIcon } from "@/components/ui";
import type { EngineFailure, RigFitEngine } from "@/core/engine";
import type { BuildState } from "@/core/generated/BuildState";
import { DEFAULT_SCENARIO_ID, SCENARIOS, scenarioById } from "@/core/scenarios";
import { useEngine } from "@/core/useEngine";
import { cx } from "@/lib/cx";
import { useStudioTheme, type StudioTheme } from "@/lib/useStudioTheme";

type WorkspaceMode = "landing" | "studio" | "workshop" | "engine";

function getInitialMode(): WorkspaceMode {
  if (typeof window === "undefined") return "landing";
  const param = new URLSearchParams(window.location.search).get("mode");
  if (param === "studio") return "studio";
  if (param === "engine") return "engine";
  if (param === "workshop") return "workshop";
  return "landing";
}

export default function App() {
  const { state, retry } = useEngine();
  const [active, setActive] = useState<string>(DEFAULT_SCENARIO_ID);
  const [mode, setMode] = useState<WorkspaceMode>(getInitialMode);
  const [studioLaunchBuild, setStudioLaunchBuild] = useState<BuildState | null>(null);
  const [studioLaunchRev, setStudioLaunchRev] = useState(0);
  const { theme, toggleTheme } = useStudioTheme();

  const partCount = state.status === "ready" ? state.engine.parts().length : 29;

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-surface-panel">
      <Header
        mode={mode}
        onModeChange={setMode}
        studioTheme={theme}
        onToggleTheme={toggleTheme}
      />

      {mode === "landing" ? (
        <main className="flex w-full flex-1 flex-col">
          <EditorialLanding
            onOpenStudio={() => setMode("studio")}
            onOpenVerifiedBuilds={() => setMode("engine")}
            studioTheme={theme}
            partCount={partCount}
          />
        </main>
      ) : mode === "studio" ? (
        <main className="flex w-full flex-1 flex-col">
          <EditorialLookbookStudio
            engineState={state}
            onRetryEngine={retry}
            studioTheme={theme}
            launchBuild={studioLaunchBuild}
            launchRevision={studioLaunchRev}
          />
        </main>
      ) : mode === "workshop" ? (
        <main className="mx-auto flex w-full max-w-[1640px] flex-1 flex-col">
          <WorkshopShell
            engineState={state}
            onRetryEngine={retry}
            studioTheme={theme}
          />
        </main>
      ) : (
        <main className="mx-auto w-full max-w-[1180px] flex-1 px-4 pb-16 pt-6 sm:px-6 sm:pt-8">
          {state.status === "loading" ? <LoadingScreen /> : null}
          {state.status === "error" ? (
            <ErrorScreen failure={state.failure} onRetry={retry} />
          ) : null}
          {state.status === "ready" ? (
            <Workspace
              engine={state.engine}
              active={active}
              onActiveChange={setActive}
              onOpenInStudio={(build) => {
                setStudioLaunchBuild(build);
                setStudioLaunchRev((n) => n + 1);
                setMode("studio");
              }}
            />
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
  mode,
  onModeChange,
  studioTheme,
  onToggleTheme,
}: {
  mode: WorkspaceMode;
  onModeChange: (next: WorkspaceMode) => void;
  studioTheme: StudioTheme;
  onToggleTheme: () => void;
}) {
  return (
    <header className="sticky top-0 z-30 h-14 border-b border-line bg-surface-panel">
      <div className="mx-auto flex h-full w-full items-center justify-between gap-4 px-5 sm:px-8">
        <button
          type="button"
          onClick={() => onModeChange("landing")}
          className="flex items-center gap-2.5 text-left"
        >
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
          <span className="font-mono text-sm font-semibold tracking-[0.26em] text-ink">
            RIGFIT
          </span>
        </button>

        <nav aria-label="Workspace mode" className="flex items-center gap-6">
          {(
            [
              { id: "studio", label: "Studio" },
              { id: "engine", label: "Verified Builds" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onModeChange(item.id)}
              aria-pressed={mode === item.id}
              className={cx(
                "text-xs font-medium tracking-tight transition-colors",
                mode === item.id
                  ? "text-ink"
                  : "text-ink-faint hover:text-ink-dim",
              )}
            >
              {item.label}
            </button>
          ))}

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={
              studioTheme === "light"
                ? "Switch studio lights to Obsidian Dark"
                : "Switch studio lights to Gallery Light"
            }
            title={
              studioTheme === "light"
                ? "Switch to Obsidian Dark studio"
                : "Switch to Gallery Light studio"
            }
            className="inline-flex size-8 items-center justify-center rounded-full border border-line bg-surface-recessed text-ink transition-colors hover:border-line-strong"
          >
            {studioTheme === "light" ? (
              <Moon className="size-3.5 text-ink-dim" aria-hidden="true" />
            ) : (
              <Sun className="size-3.5 text-accent" aria-hidden="true" />
            )}
          </button>
        </nav>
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
  onOpenInStudio,
}: {
  engine: RigFitEngine;
  active: string;
  onActiveChange: (id: string) => void;
  onOpenInStudio: (build: BuildState) => void;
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
                  "group relative flex min-h-[44px] items-center justify-between gap-2 border-b-2 bg-surface-panel px-4 py-3 text-left text-xs font-medium tracking-tight transition-colors",
                  "focus-visible:z-10",
                  isActive
                    ? "border-b-ink bg-surface-recessed/60 text-ink"
                    : "border-b-transparent text-ink-faint hover:bg-surface-recessed/40 hover:text-ink-dim",
                )}
              >
                <span>{scenario.label}</span>
                <span
                  aria-hidden="true"
                  className={cx(
                    "num-tech shrink-0 font-mono text-[10px]",
                    isActive ? "text-accent" : "text-ink-muted group-hover:text-ink-faint",
                  )}
                >
                  {String(index + 1).padStart(2, "0")}
                </span>
              </Tabs.Tab>
            );
          })}
        </Tabs.List>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface-recessed/40 px-4 py-2.5 text-xs leading-relaxed text-ink-dim">
          <div className="flex items-baseline gap-2">
            <span className="text-accent" aria-hidden="true">
              ▸
            </span>
            <p>{current.summary}</p>
          </div>
          <button
            type="button"
            onClick={() => onOpenInStudio(current.build)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-ink px-3.5 py-1.5 text-[11px] font-medium text-surface-panel transition-opacity hover:opacity-90"
          >
            <span>Open in 3D Studio</span>
            <span aria-hidden="true">→</span>
          </button>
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
