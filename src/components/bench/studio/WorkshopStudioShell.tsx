import {
  Suspense,
  lazy,
  useCallback,
  useMemo,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import { AlertTriangle, Box, Layers, RotateCcw } from "lucide-react";

import { StudioErrorBoundary } from "./StudioErrorBoundary";
import type { StudioFoundationCanvasProps } from "./StudioFoundationCanvas";
import { detectWebGLSupport, type WebGLCapability } from "./webglSupport";

const LazyStudioFoundationCanvas = lazy(() => import("./StudioFoundationCanvas"));

interface WorkshopStudioShellProps {
  /** Renders the live interactive 2D orthographic proof as functional fallback. */
  renderFallbackProof: () => ReactNode;
  /** Returns the bench mode explicitly to 2D Orthographic Proof. */
  onSwitchTo2D: () => void;
  /** Optional test hook overriding pre-flight WebGL detection. */
  webglCheck?: () => WebGLCapability;
  /** Optional test hook overriding the lazy canvas component. */
  StudioCanvasComponent?: ComponentType<StudioFoundationCanvasProps>;
}

/**
 * M5.1 Rendering Foundation container.
 *
 * Gates 3D loading behind pre-flight WebGL capability checks, isolates Three.js
 * + `@react-three/fiber` behind `React.lazy` + `Suspense`, catches runtime init
 * failures and `webglcontextlost` events, and guarantees a functional 2D
 * orthographic fallback at every failure state.
 */
export function WorkshopStudioShell({
  renderFallbackProof,
  onSwitchTo2D,
  webglCheck = detectWebGLSupport,
  StudioCanvasComponent = LazyStudioFoundationCanvas,
}: WorkshopStudioShellProps) {
  const [attemptKey, setAttemptKey] = useState(0);
  const [contextLost, setContextLost] = useState(false);
  const [canvasReady, setCanvasReady] = useState(false);

  const capability = useMemo(() => {
    void attemptKey;
    return webglCheck();
  }, [webglCheck, attemptKey]);

  const handleRetry = useCallback(() => {
    setContextLost(false);
    setCanvasReady(false);
    setAttemptKey((prev) => prev + 1);
  }, []);

  const handleContextLost = useCallback(() => {
    setContextLost(true);
    setCanvasReady(false);
  }, []);

  const handleContextRestored = useCallback(() => {
    setContextLost(false);
    setCanvasReady(true);
  }, []);

  const handleCanvasReady = useCallback(() => {
    setCanvasReady(true);
  }, []);

  // Pre-flight gate: avoid importing/initializing Three.js when WebGL is absent.
  if (!capability.supported) {
    return (
      <section
        aria-label="3D Studio fallback"
        className="flex flex-col gap-3"
      >
        <FallbackNoticeBanner
          title="WebGL unavailable — 2D Orthographic Proof active"
          detail={
            capability.reason ??
            "This browser or device could not allocate a WebGL context. RigFit's 2D physical proof remains authoritative."
          }
          onRetry={handleRetry}
          onSwitchTo2D={onSwitchTo2D}
        />
        {renderFallbackProof()}
      </section>
    );
  }

  return (
    <section
      aria-label="3D Studio foundation"
      className="flex flex-col gap-3"
    >
      {contextLost ? (
        <FallbackNoticeBanner
          title="WebGL context lost — 2D Orthographic Proof active"
          detail="The GPU/browser reclaimed the WebGL context. Your build state is preserved and all orthographic clearance checks remain active below."
          onRetry={handleRetry}
          onSwitchTo2D={onSwitchTo2D}
        />
      ) : null}

      <StudioErrorBoundary
        key={attemptKey}
        onRetry={handleRetry}
        onFallbackTo2D={onSwitchTo2D}
        fallbackContent={renderFallbackProof()}
      >
        {contextLost ? (
          renderFallbackProof()
        ) : (
          <div className="relative overflow-hidden rounded-[2px] border border-line bg-carbon-950">
            {/* Minimal M5.1 Studio HUD overlay */}
            <div className="pointer-events-none relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-panel/90 px-3 py-2 font-mono text-[10px]">
              <div className="flex items-center gap-2 text-ink-dim">
                <Box className="size-3.5 text-accent" aria-hidden="true" />
                <span className="uppercase tracking-[0.12em] text-ink">
                  3D Studio · Foundation
                </span>
                <span className="rounded-[2px] border border-line bg-surface-recessed px-1.5 py-0.5 text-[9px] uppercase tracking-[0.1em] text-ink-faint">
                  {capability.contextVersion ?? "webgl"}
                </span>
              </div>
              <span className="text-[10px] text-ink-faint">
                {canvasReady
                  ? "On-Demand Render · Drag to Orbit · Scroll to Zoom"
                  : "Initializing WebGL Studio…"}
              </span>
            </div>

            <div className="relative h-[320px] w-full sm:h-[380px] lg:h-[420px]">
              <Suspense fallback={<StudioLoadingState />}>
                <StudioCanvasComponent
                  onContextLost={handleContextLost}
                  onContextRestored={handleContextRestored}
                  onReady={handleCanvasReady}
                />
              </Suspense>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface-panel/90 px-3 py-1.5 font-mono text-[10px] text-ink-faint">
              <span>Stage Datum: chassis_world [0, 0, 0] mm · Empty Bench Foundation (M5.1)</span>
              <span>Physical hardware meshes arrive in M5.3; 2D Proof holds full precision.</span>
            </div>
          </div>
        )}
      </StudioErrorBoundary>
    </section>
  );
}

function StudioLoadingState() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex h-full w-full flex-col items-center justify-center gap-2 bg-carbon-950 px-4 text-center"
    >
      <div className="h-5 w-5 animate-spin rounded-full border-2 border-line-strong border-t-accent" />
      <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-ink-dim">
        Loading 3D Studio Engine…
      </p>
      <p className="max-w-sm text-xs text-ink-faint">
        Fetching WebGL viewport module on demand while preserving Rust evaluation state.
      </p>
    </div>
  );
}

function FallbackNoticeBanner({
  title,
  detail,
  onRetry,
  onSwitchTo2D,
}: {
  title: string;
  detail: string;
  onRetry: () => void;
  onSwitchTo2D: () => void;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col gap-3 rounded-[2px] border border-warn-border bg-warn-surface px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden="true" />
        <div className="min-w-0">
          <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink">{title}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-ink-dim">{detail}</p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[2px] border border-line bg-surface-recessed px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-ink transition-colors hover:border-line-strong"
        >
          <RotateCcw className="size-3" aria-hidden="true" />
          <span>Retry 3D</span>
        </button>
        <button
          type="button"
          onClick={onSwitchTo2D}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[2px] border border-accent-border bg-accent-surface px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-ink transition-colors hover:border-accent"
        >
          <Layers className="size-3 text-accent" aria-hidden="true" />
          <span>Use 2D Proof</span>
        </button>
      </div>
    </div>
  );
}
