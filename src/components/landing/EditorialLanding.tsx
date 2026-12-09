import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowRight, AlertTriangle, Check, ShieldCheck } from "lucide-react";

import { StudioErrorBoundary } from "@/components/bench/studio/StudioErrorBoundary";
import { detectWebGLSupport } from "@/components/bench/studio/webglSupport";
import type { BuildState } from "@/core/generated/BuildState";
import { cx } from "@/lib/cx";
import type { StudioTheme } from "@/lib/useStudioTheme";

const LazyHeroCanvas = lazy(() => import("@/components/bench/studio/StudioFoundationCanvas"));

const HERO_SHOWCASE_FIT: BuildState = {
  case: "case-fractal-north",
  motherboard: "mb-msi-mag-z790-tomahawk",
  cpu: "cpu-intel-i7-14700k",
  cooler: "cooler-noctua-nh-d12l",
  memory: "mem-kingston-fury-beast-rgb-32gb",
  gpu: "gpu-nvidia-rtx-4080-super-fe",
  psu: "psu-msi-mag-a850gl",
  gpu_orientation: "horizontal",
  panel_mode: "tempered_glass",
  uses_riser: false,
  bios_pcie_link_speed: "unknown",
};

const HERO_SHOWCASE_BREACH: BuildState = {
  case: "case-cm-nr200p",
  motherboard: "mb-asus-rog-strix-b650e-i",
  cpu: "cpu-amd-ryzen-5-7600",
  cooler: "cooler-noctua-nh-l9x65",
  memory: "mem-gskill-trident-z5-32gb",
  gpu: "gpu-msi-rtx-4090-suprim-x",
  psu: "psu-corsair-sf750",
  gpu_orientation: "horizontal",
  panel_mode: "tempered_glass",
  uses_riser: false,
  bios_pcie_link_speed: "unknown",
};

export interface EditorialLandingProps {
  onOpenStudio: () => void;
  onOpenVerifiedBuilds: () => void;
  onOpenBuild?: (build: BuildState) => void;
  studioTheme: StudioTheme;
  partCount: number;
}

const SHOWCASE_PARTS = [
  { id: "case-cm-nr200p", label: "NR200P", sub: "330 mm GPU bay" },
  { id: "case-lian-li-a4-h2o", label: "A4-H2O", sub: "11L sandwich" },
  { id: "gpu-msi-rtx-4090-suprim-x", label: "RTX 4090 SUPRIM X", sub: "336 mm · 78 mm" },
  { id: "gpu-msi-rtx-4070-ti-super-ventus-3x", label: "RTX 4070 Ti SUPER", sub: "308 mm · 50 mm" },
  { id: "cooler-noctua-nh-l9x65", label: "Noctua NH-L9x65", sub: "65 mm height" },
  { id: "psu-corsair-sf750", label: "Corsair SF750", sub: "100 mm SFX" },
] as const;

const STORY_BEATS = [
  {
    id: 0,
    tag: "01 · The Mistake",
    title: "Six millimeters is all it takes.",
    body: "The MSI RTX 4090 SUPRIM X measures 336 mm long. The Cooler Master NR200P clears 330 mm. On paper they look close — in reality, the front panel won't close.",
  },
  {
    id: 1,
    tag: "02 · The Evidence",
    title: "Plain-English proof, not cryptic codes.",
    body: "Every rule runs locally in Rust WebAssembly against audited manufacturer specs. RigFit flags the exact parts in conflict and tells you in plain English why they fail.",
  },
  {
    id: 2,
    tag: "03 · The Verified Fix",
    title: "One click to a proven fit.",
    body: "Instead of guessing another card, RigFit simulates catalog swaps against all 14 physical and electrical constraints — landing cleanly on the 308 mm RTX 4070 Ti SUPER.",
  },
] as const;

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function useRevealInView<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { threshold: 0.16 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return { ref, visible };
}

export function EditorialLanding({
  onOpenStudio,
  onOpenVerifiedBuilds,
  onOpenBuild,
  studioTheme,
  partCount,
}: EditorialLandingProps) {
  const storyContainerRef = useRef<HTMLDivElement | null>(null);
  const heroLeftRef = useRef<HTMLDivElement | null>(null);
  const heroRightRef = useRef<HTMLDivElement | null>(null);
  const lastProgressRef = useRef<number>(0);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [heroDemoMode, setHeroDemoMode] = useState<"fit" | "breach">("fit");
  const [heroContextLost, setHeroContextLost] = useState(false);
  const webglSupported = useMemo(() => detectWebGLSupport().supported, []);
  const activeHeroBuild = heroDemoMode === "fit" ? HERO_SHOWCASE_FIT : HERO_SHOWCASE_BREACH;

  const paradeReveal = useRevealInView<HTMLElement>();
  const principlesReveal = useRevealInView<HTMLElement>();

  // Direct-DOM GPU parallax + rAF-throttled scroll progress (zero React re-renders outside sticky story).
  useEffect(() => {
    if (typeof window === "undefined") return;
    let rafId: number | null = null;

    const update = () => {
      rafId = null;
      const y = Math.min(400, Math.max(0, window.scrollY));
      if (heroLeftRef.current) {
        heroLeftRef.current.style.transform = `translate3d(0, ${(-y * 0.08).toFixed(1)}px, 0)`;
      }
      if (heroRightRef.current) {
        heroRightRef.current.style.transform = `translate3d(0, ${(y * 0.05).toFixed(1)}px, 0)`;
      }

      const el = storyContainerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.bottom < -120 || rect.top > window.innerHeight + 120) {
        return;
      }
      const totalScrollable = Math.max(1, el.offsetHeight - window.innerHeight);
      const nextProgress = clamp01(-rect.top / totalScrollable);
      if (Math.abs(nextProgress - lastProgressRef.current) >= 0.006 || nextProgress === 0 || nextProgress === 1) {
        lastProgressRef.current = nextProgress;
        setScrollProgress(nextProgress);
      }
    };

    const onScroll = () => {
      if (rafId === null) {
        rafId = requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  const jumpToBeat = (beatIndex: number) => {
    const el = storyContainerRef.current;
    if (!el || typeof window === "undefined") return;
    const totalScrollable = Math.max(1, el.offsetHeight - window.innerHeight);
    const targetFrac = beatIndex === 0 ? 0.1 : beatIndex === 1 ? 0.5 : 0.92;
    const top = el.getBoundingClientRect().top + window.scrollY + totalScrollable * targetFrac;
    window.scrollTo({ top, behavior: "smooth" });
  };

  // Continuous choreography curves derived from scrollProgress [0..1]
  const activeBeat = scrollProgress < 0.36 ? 0 : scrollProgress < 0.68 ? 1 : 2;
  const beatMeta = STORY_BEATS[activeBeat] ?? STORY_BEATS[0];

  // Beat 1: 4090 slides in from left (-90px -> 0px) across [0..0.28], then exits right on Beat 3 [0.64..0.82]
  const entry4090 = clamp01(scrollProgress / 0.26);
  const exit4090 = clamp01((scrollProgress - 0.64) / 0.18);
  const tx4090 = -84 * (1 - entry4090) + 70 * exit4090;
  const opacity4090 = 1 - exit4090;

  // Beat 2: Conflict callout stack fades/lifts in across [0.32..0.50] and fades out on Beat 3 [0.64..0.76]
  const evidenceOpacity =
    clamp01((scrollProgress - 0.3) / 0.14) * (1 - clamp01((scrollProgress - 0.64) / 0.12));

  // Beat 3: 4070 Ti SUPER glides smoothly into place across [0.68..0.88]
  const entry4070 = clamp01((scrollProgress - 0.68) / 0.18);
  const tx4070 = -64 * (1 - entry4070);
  const isFixedPhase = scrollProgress >= 0.72;

  return (
    <div id="top" className="flex w-full flex-1 flex-col bg-surface-panel text-ink">
      {/* CHAPTER 1: LOCKED 100DVH HERO WITH SUBTLE SCROLL PARALLAX */}
      <section className="relative mx-auto grid min-h-[calc(100dvh-56px)] w-full max-w-[1380px] grid-cols-1 items-center gap-12 px-6 py-12 sm:px-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:py-0">
        <div
          ref={heroLeftRef}
          className="flex flex-col items-start will-change-transform"
        >
          <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-ink-faint">
            Rust WASM Engine · {partCount} Audited Parts · 14 Physical Rules
          </span>

          <h1 className="mt-5 max-w-[13ch] text-5xl font-semibold leading-[0.96] tracking-[-0.038em] text-ink sm:text-6xl lg:text-[72px]">
            Measure before you build.
          </h1>

          <p className="mt-6 max-w-[44ch] text-base leading-relaxed text-ink-dim sm:text-lg">
            Exact manufacturer clearances in millimeters. See what fits inside your chassis, catch
            what breaches, and fix it in one click — before you spend a rupee.
          </p>

          <div className="mt-9 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={onOpenStudio}
              className="inline-flex min-h-[50px] items-center gap-2.5 rounded-full bg-ink px-7 text-sm font-medium text-surface-panel transition-all hover:opacity-90"
            >
              <span>Open Studio</span>
              <ArrowRight className="size-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onOpenVerifiedBuilds}
              className="inline-flex min-h-[50px] items-center gap-2 rounded-full border border-line px-6 text-sm font-medium text-ink-dim transition-colors hover:border-line-strong hover:text-ink"
            >
              <ShieldCheck className="size-4 text-pass" aria-hidden="true" />
              <span>Verified Proofs</span>
            </button>
          </div>
        </div>

        {/* Live Interactive 3D Hardware Hero Composition */}
        <div
          ref={heroRightRef}
          className="relative flex flex-col gap-3 will-change-transform"
        >
          {/* 1-click Fit vs Breach Showcase Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="group"
              aria-label="Hero showcase preset"
              className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-recessed p-1"
            >
              <button
                type="button"
                onClick={() => setHeroDemoMode("fit")}
                className={cx(
                  "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors",
                  heroDemoMode === "fit"
                    ? "bg-surface-panel text-ink shadow-xs"
                    : "text-ink-faint hover:text-ink",
                )}
              >
                <span className="size-1.5 rounded-full bg-pass" />
                <span>Clean Fit · North</span>
              </button>
              <button
                type="button"
                onClick={() => setHeroDemoMode("breach")}
                className={cx(
                  "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors",
                  heroDemoMode === "breach"
                    ? "bg-surface-panel text-ink shadow-xs"
                    : "text-ink-faint hover:text-ink",
                )}
              >
                <span className="size-1.5 rounded-full bg-fail" />
                <span>6 mm Breach · 4090</span>
              </button>
            </div>

            {onOpenBuild ? (
              <button
                type="button"
                onClick={() => onOpenBuild(activeHeroBuild)}
                className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.12em] text-accent transition-opacity hover:opacity-80"
              >
                <span>Open in Studio</span>
                <ArrowRight className="size-3" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <div className="relative h-[360px] w-full overflow-hidden rounded-[6px] border border-line bg-surface-recessed shadow-lg sm:h-[440px]">
            {webglSupported && !heroContextLost ? (
              <StudioErrorBoundary
                onRetry={() => setHeroContextLost(false)}
                onFallbackTo2D={() => setHeroContextLost(true)}
                fallbackContent={
                  <HeroStaticFallback heroDemoMode={heroDemoMode} studioTheme={studioTheme} />
                }
              >
                <Suspense
                  fallback={
                    <HeroStaticFallback heroDemoMode={heroDemoMode} studioTheme={studioTheme} />
                  }
                >
                  <LazyHeroCanvas
                    build={activeHeroBuild}
                    panelMode="tempered_glass"
                    presentationMode="cutaway"
                    activeShot="overview"
                    studioTheme={studioTheme}
                    rgbPresetId="amber"
                    autoRotate
                    onContextLost={() => setHeroContextLost(true)}
                    onContextRestored={() => setHeroContextLost(false)}
                  />
                </Suspense>
              </StudioErrorBoundary>
            ) : (
              <HeroStaticFallback heroDemoMode={heroDemoMode} studioTheme={studioTheme} />
            )}

            {/* Floating Live Millimetre Telemetry Overlay */}
            <div className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface-panel/90 px-3 py-1 backdrop-blur-sm">
                <span
                  className={cx(
                    "size-1.5 rounded-full",
                    heroDemoMode === "fit" ? "bg-pass" : "bg-fail",
                  )}
                />
                <span className="num-tech font-mono text-[10px] font-medium text-ink">
                  {heroDemoMode === "fit"
                    ? "GPU 304 / 355 mm · Cooler 145 / 170 mm"
                    : "GPU 336 / 330 mm · +6 mm Front Breach"}
                </span>
              </div>
              <span className="hidden rounded-full border border-line bg-surface-panel/85 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.14em] text-ink-faint backdrop-blur-sm sm:inline-flex">
                Drag to orbit · 1:1 mm
              </span>
            </div>
          </div>
        </div>

        {/* Quiet Scroll Cue at Bottom of Hero */}
        <button
          type="button"
          onClick={() => jumpToBeat(0)}
          className="absolute bottom-6 left-1/2 hidden -translate-x-1/2 items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-faint transition-colors hover:text-ink lg:inline-flex"
        >
          <span>Scroll to see the proof</span>
          <ArrowDown className="size-3.5 animate-bounce" aria-hidden="true" />
        </button>
      </section>

      {/* CHAPTER 2: APPLE-STYLE STICKY 3-BEAT SCROLL-SCRUBBED STORY */}
      <div
        ref={storyContainerRef}
        aria-label="Scroll-driven compatibility proof story"
        className="relative border-t border-line lg:h-[270vh]"
      >
        <div className="mx-auto flex w-full max-w-[1380px] flex-col justify-between px-6 py-16 sm:px-10 lg:sticky lg:top-14 lg:h-[calc(100dvh-56px)] lg:py-12">
          {/* Top Beat Progress Stepper (Clickable + Scroll-Synced) */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2 sm:gap-3">
              {STORY_BEATS.map((b, i) => {
                const active = activeBeat === i;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => jumpToBeat(i)}
                    className={cx(
                      "rounded-full border px-3 py-1 font-mono text-[10px] uppercase tracking-[0.12em] transition-all",
                      active
                        ? "border-ink bg-ink text-surface-panel"
                        : "border-line text-ink-faint hover:border-line-strong hover:text-ink",
                    )}
                  >
                    {b.tag}
                  </button>
                );
              })}
            </div>
            <span className="num-tech hidden font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint sm:inline">
              {Math.round(scrollProgress * 100)}% · Scroll to scrub
            </span>
          </div>

          {/* Center Choreographed Split Stage */}
          <div className="my-auto grid grid-cols-1 items-center gap-10 py-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
            {/* Left: Narrative Beat Copy */}
            <div className="flex flex-col items-start">
              <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-accent">
                {beatMeta.tag}
              </span>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight text-ink transition-all duration-300 sm:text-4xl lg:text-[44px] lg:leading-[1.04]">
                {beatMeta.title}
              </h2>
              <p className="mt-4 max-w-[44ch] text-sm leading-relaxed text-ink-dim sm:text-base">
                {beatMeta.body}
              </p>

              {/* Beat-specific live readout pill */}
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <span
                  className={cx(
                    "num-tech inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-xs font-medium transition-colors duration-300",
                    isFixedPhase
                      ? "bg-pass-surface text-pass"
                      : "bg-fail-surface text-fail",
                  )}
                >
                  {isFixedPhase ? (
                    <>
                      <Check className="size-3.5" aria-hidden="true" />
                      <span>308 mm / 330 mm · 22 mm CLEAR</span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="size-3.5" aria-hidden="true" />
                      <span>336 mm / 330 mm · +6.0 mm BREACH</span>
                    </>
                  )}
                </span>

                {isFixedPhase ? (
                  <button
                    type="button"
                    onClick={onOpenStudio}
                    className="inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-1.5 text-xs font-medium text-surface-panel transition-opacity hover:opacity-90"
                  >
                    <span>Try it in Studio</span>
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </div>

            {/* Right: Scroll-Scrubbed Visual Stage */}
            <div className="relative flex flex-col items-center">
              <div className="relative flex h-[300px] w-full max-w-[580px] items-center justify-center overflow-hidden sm:h-[370px]">
                {/* Dashed 330 mm Chassis Front Wall Reference Hairline */}
                <div
                  aria-hidden="true"
                  className={cx(
                    "pointer-events-none absolute bottom-10 top-6 right-[16%] z-20 border-r border-dashed transition-colors duration-300",
                    isFixedPhase ? "border-pass" : "border-fail",
                  )}
                >
                  <span
                    className={cx(
                      "absolute -top-5 right-0 translate-x-1/2 whitespace-nowrap font-mono text-[9px] uppercase tracking-[0.12em]",
                      isFixedPhase ? "text-pass" : "text-fail",
                    )}
                  >
                    330 mm wall
                  </span>
                </div>

                {/* Anchored NR200P Chassis Backdrop */}
                <img
                  src="/parts/case-cm-nr200p.webp"
                  alt="Cooler Master NR200P chassis"
                  draggable={false}
                  style={{
                    opacity: 0.28 + (1 - evidenceOpacity) * 0.22,
                  }}
                  className="pointer-events-none absolute right-[12%] top-6 h-[74%] w-auto select-none object-contain transition-opacity duration-200"
                />

                {/* 4090 SUPRIM X — Glides into breach on Beat 1, glides out on Beat 3 */}
                <img
                  src="/parts/gpu-msi-rtx-4090-suprim-x.webp"
                  alt="MSI RTX 4090 SUPRIM X 24G"
                  draggable={false}
                  style={{
                    transform: `translate3d(${tx4090.toFixed(1)}px, 16px, 0) scale(${(1 - exit4090 * 0.06).toFixed(3)})`,
                    opacity: opacity4090,
                  }}
                  className="pointer-events-none absolute left-[6%] z-10 h-[56%] w-[82%] select-none object-contain drop-shadow-[0_24px_24px_rgba(0,0,0,0.26)] will-change-transform"
                />

                {/* 4070 Ti SUPER — Glides cleanly into bay on Beat 3 */}
                <img
                  src="/parts/gpu-msi-rtx-4070-ti-super-ventus-3x.webp"
                  alt="MSI RTX 4070 Ti SUPER VENTUS 3X"
                  draggable={false}
                  style={{
                    transform: `translate3d(${tx4070.toFixed(1)}px, 18px, 0) scale(${(0.94 + entry4070 * 0.06).toFixed(3)})`,
                    opacity: entry4070,
                  }}
                  className="pointer-events-none absolute left-[4%] z-10 h-[52%] w-[76%] select-none object-contain drop-shadow-[0_24px_24px_rgba(0,0,0,0.24)] will-change-transform"
                />

                {/* Beat 2 Floating Plain-English Conflict Evidence Pills */}
                <div
                  style={{
                    opacity: evidenceOpacity,
                    transform: `translate3d(0, ${((1 - evidenceOpacity) * 18).toFixed(1)}px, 0)`,
                  }}
                  className="pointer-events-none absolute inset-x-4 bottom-6 z-30 flex flex-col gap-1.5 will-change-transform"
                >
                  {[
                    "GPU length: 336 mm exceeds NR200P 330 mm bay (+6.0 mm)",
                    "GPU thickness: 78 mm exceeds 60 mm 3-slot ceiling (+18.0 mm)",
                    "PSU floor: Corsair SF750 (750 W) is below 850 W minimum",
                  ].map((line) => (
                    <div
                      key={line}
                      className="flex items-center gap-2 rounded-full border border-fail-border bg-surface-panel/95 px-3.5 py-1.5 text-[11px] font-medium text-fail shadow-sm backdrop-blur-xs"
                    >
                      <AlertTriangle className="size-3 shrink-0" aria-hidden="true" />
                      <span className="truncate">{line}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Scroll-Scrubbed Caliper Bar */}
              <div className="mt-3 w-full max-w-[460px]">
                <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-surface-recessed">
                  <div
                    style={{
                      width: isFixedPhase
                        ? `${(84 + entry4070 * 3).toFixed(1)}%`
                        : `${(40 + entry4090 * 60).toFixed(1)}%`,
                    }}
                    className={cx(
                      "h-full rounded-full transition-colors duration-300",
                      isFixedPhase ? "bg-pass" : "bg-fail",
                    )}
                  />
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 top-0 left-[93%] w-[2px] bg-ink"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Hairline Story Progress Track */}
          <div className="h-[2px] w-full overflow-hidden bg-line">
            <div
              style={{ width: `${(scrollProgress * 100).toFixed(1)}%` }}
              className="h-full bg-ink transition-[width] duration-75"
            />
          </div>
        </div>
      </div>

      {/* CHAPTER 3: SCROLL-REVEALED HARDWARE PARADE */}
      <section
        ref={paradeReveal.ref}
        className="border-t border-line py-20"
      >
        <div
          className={cx(
            "mx-auto w-full max-w-[1380px] px-6 transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] sm:px-10",
            paradeReveal.visible ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0",
          )}
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-faint">
                Audited Catalog
              </p>
              <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
                Real dimensions. Zero made-up specs.
              </h2>
            </div>
            <button
              type="button"
              onClick={onOpenStudio}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-ink transition-opacity hover:opacity-70"
            >
              <span>Explore all {partCount} parts</span>
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-10 grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 lg:grid-cols-6">
            {SHOWCASE_PARTS.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={onOpenStudio}
                style={{ transitionDelay: `${idx * 55}ms` }}
                className={cx(
                  "group flex flex-col items-center text-center transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]",
                  paradeReveal.visible ? "translate-y-0 opacity-100" : "translate-y-5 opacity-0",
                )}
              >
                <div className="flex h-28 w-full items-center justify-center transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-1.5 sm:h-32">
                  <img
                    src={`/parts/${item.id}.webp`}
                    alt={item.label}
                    loading="lazy"
                    draggable={false}
                    className="h-full w-full select-none object-contain drop-shadow-[0_14px_14px_rgba(0,0,0,0.14)]"
                  />
                </div>
                <span className="mt-3 text-xs font-medium text-ink">{item.label}</span>
                <span className="mt-0.5 font-mono text-[10px] text-ink-faint">{item.sub}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* THREE QUIET ENGINEERING PRINCIPLES */}
      <section ref={principlesReveal.ref} className="border-t border-line py-20">
        <div
          className={cx(
            "mx-auto grid w-full max-w-[1380px] grid-cols-1 gap-10 px-6 transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] sm:px-10 md:grid-cols-3 md:gap-12",
            principlesReveal.visible ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0",
          )}
        >
          <div>
            <span className="font-mono text-[11px] text-ink-faint">01</span>
            <h3 className="mt-2 text-base font-semibold tracking-tight text-ink">
              Millimeter proof in Rust WASM
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-dim">
              Every GPU bay clearance, cooler ceiling, PSU depth, and power floor runs locally in
              compiled WebAssembly with exact signed millimeter deltas.
            </p>
          </div>

          <div>
            <span className="font-mono text-[11px] text-ink-faint">02</span>
            <h3 className="mt-2 text-base font-semibold tracking-tight text-ink">
              Honest refusals when data is missing
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-dim">
              If a manufacturer never published a clearance figure, RigFit never fakes a green
              checkmark — it tells you plainly what cannot be determined.
            </p>
          </div>

          <div>
            <span className="font-mono text-[11px] text-ink-faint">03</span>
            <h3 className="mt-2 text-base font-semibold tracking-tight text-ink">
              Verified one-click fixes
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-dim">
              When a part breaches the chassis, the engine simulates catalog replacements and
              surfaces only swaps proven to clear every constraint.
            </p>
          </div>
        </div>
      </section>

      {/* MINIMAL CLOSING CTA & FOOTER LINKS */}
      <footer className="border-t border-line py-14">
        <div className="mx-auto flex w-full max-w-[1380px] flex-col items-start justify-between gap-6 px-6 sm:flex-row sm:items-center sm:px-10">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-ink">
              Ready to test your build?
            </h2>
            <p className="mt-1 text-xs text-ink-faint">
              Zero accounts · Instant local Rust WASM verification · 2D Cutaway &amp; 3D Studio
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-4 font-mono text-[11px] text-ink-faint">
              <span>© {new Date().getFullYear()} RigFit</span>
              <button
                type="button"
                onClick={onOpenStudio}
                className="transition-colors hover:text-ink"
              >
                3D Studio
              </button>
              <button
                type="button"
                onClick={onOpenVerifiedBuilds}
                className="transition-colors hover:text-ink"
              >
                Verified Proofs
              </button>
              <a href="#top" className="transition-colors hover:text-ink">
                Back to top
              </a>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenStudio}
            className="spring-pill inline-flex min-h-[46px] items-center gap-2 rounded-full bg-ink px-6 text-xs font-medium text-surface-panel hover:opacity-90"
          >
            <span>Open Studio</span>
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </footer>
    </div>
  );
}

function HeroStaticFallback({
  heroDemoMode,
  studioTheme,
}: {
  heroDemoMode: "fit" | "breach";
  studioTheme: StudioTheme;
}) {
  const isFit = heroDemoMode === "fit";
  return (
    <div className="relative flex h-full w-full items-center justify-center">
      <img
        src={isFit ? "/parts/case-fractal-north.webp" : "/parts/case-cm-nr200p.webp"}
        alt={isFit ? "Fractal Design North" : "Cooler Master MasterBox NR200P"}
        draggable={false}
        className="pointer-events-none absolute right-6 top-6 h-[74%] w-auto select-none object-contain opacity-95 drop-shadow-[0_28px_32px_rgba(0,0,0,0.2)] sm:right-10"
      />
      <img
        src={isFit ? "/parts/gpu-nvidia-rtx-4080-super-fe.webp" : "/parts/gpu-msi-rtx-4090-suprim-x.webp"}
        alt={isFit ? "NVIDIA GeForce RTX 4080 SUPER Founders Edition" : "MSI GeForce RTX 4090 SUPRIM X 24G"}
        draggable={false}
        className="pointer-events-none relative z-10 -ml-14 mt-16 h-[52%] w-[78%] select-none object-contain drop-shadow-[0_26px_28px_rgba(0,0,0,0.28)] sm:-ml-20"
      />
      <div
        aria-hidden="true"
        style={{
          background:
            studioTheme === "dark"
              ? "radial-gradient(ellipse at center, rgba(0,0,0,0.62) 0%, rgba(0,0,0,0) 70%)"
              : "radial-gradient(ellipse at center, rgba(0,0,0,0.2) 0%, rgba(0,0,0,0) 70%)",
        }}
        className="pointer-events-none absolute bottom-6 left-1/2 h-8 w-4/5 -translate-x-1/2 rounded-full blur-[6px]"
      />
    </div>
  );
}
