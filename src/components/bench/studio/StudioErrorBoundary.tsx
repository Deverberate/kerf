import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, Layers, RotateCcw } from "lucide-react";

interface StudioErrorBoundaryProps {
  children: ReactNode;
  onError?: (error: Error) => void;
  onRetry?: () => void;
  onFallbackTo2D: () => void;
  fallbackContent?: ReactNode;
}

interface StudioErrorBoundaryState {
  error: Error | null;
}

/**
 * Error boundary isolating 3D WebGL / React Three Fiber initialization and
 * rendering failures so the workshop shell never crashes and preserves the
 * interactive 2D orthographic proof fallback.
 */
export class StudioErrorBoundary extends Component<
  StudioErrorBoundaryProps,
  StudioErrorBoundaryState
> {
  state: StudioErrorBoundaryState = {
    error: null,
  };

  static getDerivedStateFromError(error: Error): StudioErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, _info: ErrorInfo): void {
    this.props.onError?.(error);
  }

  private handleRetry = (): void => {
    this.setState({ error: null });
    this.props.onRetry?.();
  };

  render(): ReactNode {
    if (!this.state.error) {
      return this.props.children;
    }

    return (
      <div className="flex flex-col gap-3" role="alert" aria-live="polite">
        <div className="flex flex-col gap-3 rounded-[2px] border border-warn-border bg-warn-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink">
                3D Studio initialization failed
              </p>
              <p className="mt-1 text-xs leading-relaxed text-ink-dim">
                {this.state.error.message ||
                  "The WebGL studio viewport could not be initialized. Orthographic 2D proof remains fully operational."}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={this.handleRetry}
              aria-label="Retry 3D studio initialization"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[2px] border border-line bg-surface-recessed px-3 font-mono text-[10px] uppercase tracking-[0.1em] text-ink transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent xl:min-h-[34px]"
            >
              <RotateCcw className="size-3" aria-hidden="true" />
              <span>Retry 3D</span>
            </button>
            <button
              type="button"
              onClick={this.props.onFallbackTo2D}
              aria-label="Switch to 2D Proof"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[2px] border border-accent-border bg-accent-surface px-3 font-mono text-[10px] uppercase tracking-[0.1em] text-ink transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent xl:min-h-[34px]"
            >
              <Layers className="size-3 text-accent" aria-hidden="true" />
              <span>Switch to 2D Proof</span>
            </button>
          </div>
        </div>

        {this.props.fallbackContent}
      </div>
    );
  }
}
