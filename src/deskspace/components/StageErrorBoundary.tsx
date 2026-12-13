import { Component, type ErrorInfo, type ReactNode } from "react";

interface StageErrorBoundaryProps {
  children: ReactNode;
  onEnableLiteAndRetry?: () => void;
  onResetLayoutAndReload?: () => void;
}

interface StageErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class StageErrorBoundary extends Component<
  StageErrorBoundaryProps,
  StageErrorBoundaryState
> {
  state: StageErrorBoundaryState = {
    hasError: false,
    errorMessage: "",
  };

  static getDerivedStateFromError(error: Error): StageErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || "WebGL 3D stage failed to initialize.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("DeskStage3D error:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full w-full flex-col items-center justify-center bg-[#07090d] px-6 text-center text-[#edf1f5]">
          <div className="max-w-sm rounded-2xl border border-white/15 bg-[#0e1218] p-5 shadow-2xl">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#eb7366]">
              3D Viewport Unavailable
            </p>
            <h2 className="mt-1.5 text-base font-semibold text-white">
              3D stage could not render
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-white/65">
              A graphics context issue or invalid layout data interrupted rendering. Your layout
              is safely saved locally.
            </p>
            {this.state.errorMessage && (
              <p className="mt-2 rounded-lg bg-black/40 px-2.5 py-1.5 font-mono text-[10px] text-white/50">
                {this.state.errorMessage}
              </p>
            )}
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, errorMessage: "" })}
                className="inline-flex items-center justify-center rounded-xl bg-[#e58f3c] px-4 py-2 font-mono text-xs font-semibold text-[#090b0e] hover:opacity-90"
              >
                Retry 3D Stage
              </button>
              {this.props.onEnableLiteAndRetry && (
                <button
                  type="button"
                  onClick={() => {
                    this.props.onEnableLiteAndRetry?.();
                    this.setState({ hasError: false, errorMessage: "" });
                  }}
                  className="inline-flex items-center justify-center rounded-xl border border-[#5ec79a]/40 bg-[#5ec79a]/15 px-4 py-2 font-mono text-xs text-[#5ec79a] hover:bg-[#5ec79a]/25"
                >
                  Enable Lite Mode &amp; Retry
                </button>
              )}
              {this.props.onResetLayoutAndReload && (
                <button
                  type="button"
                  onClick={() => {
                    this.props.onResetLayoutAndReload?.();
                    this.setState({ hasError: false, errorMessage: "" });
                  }}
                  className="inline-flex items-center justify-center rounded-xl border border-white/15 bg-white/5 px-4 py-2 font-mono text-xs text-white/75 hover:text-white"
                >
                  Reset Saved Layout &amp; Reload
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
