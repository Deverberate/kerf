import { useCallback, useEffect, useState } from "react";

import { EngineFailure, loadEngine, resetEngine, type RigFitEngine } from "./engine";

export type EngineState =
  | { status: "loading" }
  | { status: "ready"; engine: RigFitEngine }
  | { status: "error"; failure: EngineFailure };

/**
 * Owns the engine's lifecycle. The component tree never sees a rejected
 * promise: a failure becomes a value it can render.
 */
export function useEngine() {
  const [state, setState] = useState<EngineState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setState({ status: "loading" });

    loadEngine().then(
      (engine) => {
        if (live) setState({ status: "ready", engine });
      },
      (cause: unknown) => {
        if (!live) return;
        const failure =
          cause instanceof EngineFailure
            ? cause
            : new EngineFailure("init", "The compatibility engine could not be loaded.", String(cause));
        setState({ status: "error", failure });
      },
    );

    return () => {
      live = false;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    resetEngine();
    setAttempt((n) => n + 1);
  }, []);

  return { state, retry };
}
