import { ArrowLeft, Compass } from "lucide-react";

import { APP_NAME } from "@/deskspace/brand";

export function NotFoundPage({
  pathname,
  onGoHome,
  onOpenStudio,
}: {
  pathname: string;
  onGoHome: () => void;
  onOpenStudio: () => void;
}) {
  return (
    <main className="mx-auto flex w-full max-w-[680px] flex-1 flex-col items-center justify-center px-6 py-20 text-center">
      <span className="inline-flex size-12 items-center justify-center rounded-full border border-line bg-surface-recessed text-accent">
        <Compass className="size-5" aria-hidden="true" />
      </span>
      <p className="mt-5 font-mono text-[11px] uppercase tracking-[0.2em] text-ink-faint">
        404 · Route Not Found
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
        No desk space at {pathname}
      </h1>
      <p className="mt-3 max-w-[44ch] text-sm leading-relaxed text-ink-dim">
        That path does not match any {APP_NAME} view. Jump back to the 3D Desk Planner to continue
        configuring your layout.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={onOpenStudio}
          className="spring-pill inline-flex min-h-[44px] items-center gap-2 rounded-full bg-ink px-6 text-xs font-medium text-surface-panel hover:opacity-90"
        >
          Open Studio
        </button>
        <button
          type="button"
          onClick={onGoHome}
          className="spring-pill inline-flex min-h-[44px] items-center gap-2 rounded-full border border-line bg-surface-panel px-5 text-xs font-medium text-ink-dim hover:border-line-strong hover:text-ink"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          <span>Back to Home</span>
        </button>
      </div>
    </main>
  );
}
