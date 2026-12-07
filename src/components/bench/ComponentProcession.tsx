import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { ChevronLeft, ChevronRight, MoveHorizontal } from "lucide-react";

import type { Category } from "@/core/generated/Category";
import type { CandidateEntry } from "@/core/useWorkshopBuilder";
import { useReducedMotion } from "@/lib/useReducedMotion";

import {
  centerScrollFor,
  clamp,
  focalIndexFromScroll,
  measurableStep,
  nearestIndex,
  poseForOffset,
  transformForPose,
} from "./processionMath";
import { SpecimenSlab } from "./SpecimenSlab";

export interface ComponentProcessionProps {
  activeCategory: Category;
  categoryLabel: string;
  candidates: CandidateEntry[];
  searchQuery: string;
  focusedCandidateId: string | null;
  previewCandidateId: string | null;
  installedPartId: string | null;
  /** False while the engine is unavailable; install/replace/remove stay inert. */
  mutationsEnabled?: boolean;
  onClearSearch: () => void;
  onFocusCandidate: (partId: string) => void;
  onPreviewCandidate: (partId: string) => void;
  onInstallPart: (slot: Category, partId: string) => void;
  onRemovePart: (slot: Category) => void;
}

/**
 * M4.3 Component Procession — Depth where you choose. Flatness where you prove.
 *
 * Native horizontal scroll-snap stage driven by real Rust/WASM `CandidateEntry`
 * state. Coalesces scroll reads into a single rAF callback only on real scroll
 * events, respects `prefers-reduced-motion`, never intercepts vertical page
 * scrolling, and never mutates `BuildState` or calls WASM when browsing cards.
 */
export function ComponentProcession({
  activeCategory,
  categoryLabel,
  candidates,
  searchQuery,
  focusedCandidateId,
  previewCandidateId,
  installedPartId,
  mutationsEnabled = true,
  onClearSearch,
  onFocusCandidate,
  onPreviewCandidate,
  onInstallPart,
  onRemovePart,
}: ComponentProcessionProps) {
  const reducedMotion = useReducedMotion();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const slideRefs = useRef<Array<HTMLElement | null>>([]);
  const frameRef = useRef<number | null>(null);

  const resolvedIndex = Math.max(
    0,
    candidates.findIndex((entry) => entry.part.id === focusedCandidateId),
  );
  const propIndex = candidates.length > 0 ? clamp(resolvedIndex, 0, candidates.length - 1) : 0;
  const [focal, setFocal] = useState(propIndex);
  const activeIndexRef = useRef(propIndex);
  const prevPropRef = useRef({ category: activeCategory, focusedId: focusedCandidateId, propIndex });
  const candidatesSignature = candidates.map((entry) => entry.part.id).join("|");

  if (
    prevPropRef.current.category !== activeCategory ||
    prevPropRef.current.focusedId !== focusedCandidateId ||
    prevPropRef.current.propIndex !== propIndex
  ) {
    prevPropRef.current = { category: activeCategory, focusedId: focusedCandidateId, propIndex };
    activeIndexRef.current = propIndex;
  }

  const activeIndex = candidates.length > 0 ? clamp(activeIndexRef.current, 0, candidates.length - 1) : 0;

  const readStep = useCallback(() => {
    const first = slideRefs.current[0];
    const track = trackRef.current;
    let gapPx = Number.NaN;
    if (track && typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
      const style = window.getComputedStyle(track);
      const parsed = parseFloat(style.columnGap || style.gap || "");
      if (Number.isFinite(parsed)) {
        gapPx = parsed;
      }
    }
    return measurableStep(first?.offsetWidth ?? 0, gapPx);
  }, []);

  const scrollToIndex = useCallback(
    (targetIndex: number, options: { focusSlide: boolean }) => {
      if (candidates.length === 0) return;
      const clamped = clamp(Math.round(targetIndex), 0, candidates.length - 1);
      const targetCandidate = candidates[clamped];
      if (!targetCandidate) return;

      const track = trackRef.current;
      if (track) {
        const left = centerScrollFor(clamped, readStep(), candidates.length);
        if (typeof track.scrollTo === "function") {
          track.scrollTo({ left, behavior: reducedMotion ? "auto" : "smooth" });
        } else {
          track.scrollLeft = left;
        }
      }

      activeIndexRef.current = clamped;
      setFocal(clamped);
      onFocusCandidate(targetCandidate.part.id);

      if (options.focusSlide) {
        slideRefs.current[clamped]?.focus({ preventScroll: true });
      }
    },
    [candidates, onFocusCandidate, readStep, reducedMotion],
  );

  // Synchronize scroll center on category or candidate-filter changes without smooth jump.
  useLayoutEffect(() => {
    const track = trackRef.current;
    const target = activeIndexRef.current;
    if (track) {
      track.scrollLeft = centerScrollFor(target, readStep(), candidates.length);
    }
    setFocal(target);
  }, [activeCategory, candidatesSignature, candidates.length, readStep]);

  // Keep focal card centered cleanly across responsive breakpoint changes.
  useEffect(() => {
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === "undefined") return undefined;

    const observer = new ResizeObserver(() => {
      const target = activeIndexRef.current;
      track.scrollLeft = centerScrollFor(target, readStep(), candidates.length);
      setFocal(target);
    });
    observer.observe(track);
    return () => observer.disconnect();
  }, [candidates.length, readStep]);

  const handleScroll = useCallback(() => {
    if (frameRef.current !== null) return;
    frameRef.current = window.requestAnimationFrame(() => {
      frameRef.current = null;
      const track = trackRef.current;
      if (!track || candidates.length === 0) return;
      const nextFocal = focalIndexFromScroll(track.scrollLeft, readStep(), candidates.length);
      setFocal(nextFocal);
      const near = nearestIndex(nextFocal, candidates.length);
      if (near !== activeIndexRef.current) {
        activeIndexRef.current = near;
        const candidate = candidates[near];
        if (candidate) {
          onFocusCandidate(candidate.part.id);
        }
      }
    });
  }, [candidates, onFocusCandidate, readStep]);

  useEffect(
    () => () => {
      if (frameRef.current !== null) {
        window.cancelAnimationFrame(frameRef.current);
        // Reset the handle so the scroll coalescer still runs after a
        // StrictMode remount (a stale id would block every future scroll read).
        frameRef.current = null;
      }
    },
    [],
  );

  const handleTrackKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (candidates.length === 0) return;
    if (
      event.target instanceof HTMLInputElement ||
      event.target instanceof HTMLTextAreaElement
    ) {
      return;
    }

    const current = activeIndexRef.current;
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = Math.min(current + 1, candidates.length - 1);
    else if (event.key === "ArrowLeft") nextIndex = Math.max(current - 1, 0);
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = candidates.length - 1;

    if (nextIndex !== null && nextIndex !== current) {
      event.preventDefault();
      scrollToIndex(nextIndex, { focusSlide: true });
    }
  };

  if (candidates.length === 0) {
    return (
      <div className="procession-stage min-w-0 overflow-hidden px-4 py-8 text-center">
        <p className="font-mono text-xs text-ink-dim">
          No {categoryLabel} candidates match “{searchQuery}”.
        </p>
        {searchQuery ? (
          <button
            type="button"
            onClick={onClearSearch}
            className="mt-3 min-h-[44px] rounded-[2px] border border-line-strong bg-surface-panel px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-ink hover:border-accent-border xl:min-h-[32px]"
          >
            Reset search filter
          </button>
        ) : null}
      </div>
    );
  }

  const activeCandidate = candidates[activeIndex] ?? candidates[0];

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label={`${categoryLabel} candidate procession`}
      className="procession-stage relative min-w-0 overflow-hidden"
    >
      {/* Polite AT announcement on discrete focal candidate changes */}
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {activeCandidate
          ? `${activeCandidate.part.brand} ${activeCandidate.part.model}, slide ${activeIndex + 1} of ${candidates.length}`
          : ""}
      </p>

      {/* Procession Stage Controls Bar */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-line/80 bg-surface-panel/75 px-3 py-2 sm:px-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="label-drafting text-ink-faint">
            Procession · <span className="text-ink">{categoryLabel}</span>
          </span>
          <span className="num-tech rounded-[2px] border border-line bg-surface-recessed px-1.5 py-0.5 font-mono text-[10px] text-accent">
            {String(activeIndex + 1).padStart(2, "0")} / {String(candidates.length).padStart(2, "0")}
          </span>
          {activeCandidate ? (
            <span className="hidden truncate font-mono text-[11px] text-ink-dim lg:inline">
              {activeCandidate.part.brand} {activeCandidate.part.model}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-faint md:inline-flex">
            <MoveHorizontal className="size-3.5 text-accent" aria-hidden="true" />
            Scroll · click neighbor · arrows
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label={`Previous ${categoryLabel} candidate`}
              onClick={() => scrollToIndex(activeIndex - 1, { focusSlide: false })}
              disabled={activeIndex <= 0}
              className="inline-flex size-11 items-center justify-center rounded-[2px] border border-line bg-surface-recessed text-ink-dim transition-colors hover:border-line-strong hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-35 sm:size-8"
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={`Next ${categoryLabel} candidate`}
              onClick={() => scrollToIndex(activeIndex + 1, { focusSlide: false })}
              disabled={activeIndex >= candidates.length - 1}
              className="inline-flex size-11 items-center justify-center rounded-[2px] border border-line bg-surface-recessed text-ink-dim transition-colors hover:border-line-strong hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-35 sm:size-8"
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Perspective Stage + Rail Floor */}
      <div className="relative">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-[radial-gradient(60%_100%_at_50%_0%,rgb(229_143_60_/_0.09),transparent_70%)]"
        />
        <div
          aria-hidden="true"
          className="procession-floor pointer-events-none absolute inset-x-0 bottom-0 h-20 opacity-65"
        />

        <div
          ref={trackRef}
          role="group"
          aria-label={`${categoryLabel} hardware candidate slides`}
          onScroll={handleScroll}
          onKeyDown={handleTrackKeyDown}
          className="procession-track relative z-10 flex snap-x snap-mandatory gap-5 overflow-x-auto overflow-y-hidden pb-7 pt-7 [scrollbar-color:var(--color-line-strong)_transparent] [scrollbar-width:thin] sm:gap-6 sm:pt-8"
        >
          {candidates.map((entry, index) => {
            const pose = poseForOffset(index - focal);
            const isFocal = pose.isFocal;
            const isInstalled = entry.summary?.selected ?? installedPartId === entry.part.id;
            const isPreviewing = !isInstalled && previewCandidateId === entry.part.id;
            const hasOccupiedOtherPart =
              installedPartId !== null && installedPartId !== entry.part.id;

            return (
              <SpecimenSlab
                key={entry.part.id}
                entry={entry}
                index={index}
                total={candidates.length}
                isFocal={isFocal}
                isInstalled={isInstalled}
                isPreviewing={isPreviewing}
                slotEmpty={!installedPartId}
                canReplace={hasOccupiedOtherPart}
                slotLabel={categoryLabel}
                mutationsEnabled={mutationsEnabled}
                poseStyle={{
                  transform: transformForPose(pose, reducedMotion),
                  opacity: reducedMotion ? (isFocal ? 1 : 0.8) : pose.opacity,
                  zIndex: isFocal ? 20 : 10 - Math.min(Math.round(Math.abs(pose.offset)), 6),
                  pointerEvents: Math.abs(pose.offset) > 2.6 ? "none" : "auto",
                }}
                slideRef={(el) => {
                  slideRefs.current[index] = el;
                }}
                onFocusWithinSlide={() => {
                  if (index !== activeIndexRef.current) {
                    scrollToIndex(index, { focusSlide: false });
                  }
                }}
                onCenterNeighbor={() => scrollToIndex(index, { focusSlide: true })}
                onPreview={() => {
                  scrollToIndex(index, { focusSlide: false });
                  onPreviewCandidate(entry.part.id);
                }}
                onInstall={() => onInstallPart(activeCategory, entry.part.id)}
                onRemove={() => onRemovePart(activeCategory)}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
