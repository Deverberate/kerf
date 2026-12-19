import { useEffect, useRef, useState } from "react";

import { useReducedMotion } from "@/lib/useReducedMotion";
import type { DeskSpec } from "./types";

const MAX_CONCURRENT_VOICES = 8;

let audioCtx: AudioContext | null = null;
let masterInput: GainNode | null = null;
let cachedNoiseBuf: AudioBuffer | null = null;
let activeVoices = 0;
let lifecycleBound = false;
const lastEventAt = new Map<string, number>();

export function clampAudioParam(val: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function canPlayEvent(eventKey: string, cooldownMs: number): boolean {
  if (activeVoices >= MAX_CONCURRENT_VOICES) return false;
  const nowMs = typeof performance !== "undefined" ? performance.now() : Date.now();
  const prev = lastEventAt.get(eventKey) ?? -Infinity;
  if (nowMs - prev < cooldownMs) return false;
  lastEventAt.set(eventKey, nowMs);
  return true;
}

/** Test helper: resets cooldown registry and voice counter between tests. */
export function _resetAudioStateForTests(): void {
  lastEventAt.clear();
  activeVoices = 0;
}

function bindLifecycleResume(): void {
  if (lifecycleBound || typeof document === "undefined") return;
  lifecycleBound = true;
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && audioCtx && audioCtx.state === "suspended") {
      void audioCtx.resume().catch(() => {});
    }
  });
}

function getAudioGraph(): { ctx: AudioContext; bus: AudioNode } | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;

  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
      bindLifecycleResume();

      const gain = audioCtx.createGain();
      gain.gain.value = 0.85;

      const warmth = audioCtx.createBiquadFilter();
      warmth.type = "lowpass";
      warmth.frequency.value = 5200;
      warmth.Q.value = 0.65;

      if (typeof audioCtx.createDynamicsCompressor === "function") {
        const limiter = audioCtx.createDynamicsCompressor();
        limiter.threshold.value = -14;
        limiter.knee.value = 12;
        limiter.ratio.value = 6;
        limiter.attack.value = 0.004;
        limiter.release.value = 0.09;
        gain.connect(warmth);
        warmth.connect(limiter);
        limiter.connect(audioCtx.destination);
      } else {
        gain.connect(warmth);
        warmth.connect(audioCtx.destination);
      }
      masterInput = gain;
    } catch {
      return null;
    }
  }

  if (audioCtx.state === "suspended") {
    void audioCtx.resume().catch(() => {});
  }
  return masterInput ? { ctx: audioCtx, bus: masterInput } : null;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedNoiseBuf && cachedNoiseBuf.sampleRate === ctx.sampleRate) {
    return cachedNoiseBuf;
  }
  const length = Math.max(1, Math.floor(ctx.sampleRate * 0.25));
  const buf = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buf.getChannelData(0);
  // Gently pink-ish weighted noise feels warmer and less digital than flat white noise.
  let b0 = 0;
  let b1 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.992 * b0 + white * 0.08;
    b1 = 0.94 * b1 + white * 0.16;
    data[i] = Math.max(-1, Math.min(1, (b0 + b1 + white * 0.35) * 1.1));
  }
  cachedNoiseBuf = buf;
  return buf;
}

function connectWithPan(ctx: AudioContext, node: AudioNode, bus: AudioNode, pan = 0): AudioNode {
  const safePan = clampAudioParam(pan, -0.8, 0.8, 0);
  if (safePan !== 0 && typeof ctx.createStereoPanner === "function") {
    const panner = ctx.createStereoPanner();
    panner.pan.value = safePan;
    node.connect(panner);
    panner.connect(bus);
    return panner;
  }
  node.connect(bus);
  return node;
}

function scheduleReleaseCleanup(
  src: AudioScheduledSourceNode,
  nodesToDisconnect: AudioNode[],
): void {
  activeVoices++;
  let cleaned = false;
  src.onended = () => {
    if (cleaned) return;
    cleaned = true;
    activeVoices = Math.max(0, activeVoices - 1);
    for (const n of nodesToDisconnect) {
      try {
        n.disconnect();
      } catch {
        // Ignore already disconnected nodes
      }
    }
  };
}

function playFilteredBurst(
  ctx: AudioContext,
  bus: AudioNode,
  opts: {
    freq: number;
    endFreq?: number;
    q: number;
    filterType: BiquadFilterType;
    peakGain: number;
    attackSec: number;
    durationSec: number;
    pan?: number;
    offsetSec?: number;
  },
): void {
  const now = ctx.currentTime + (opts.offsetSec ?? 0);
  const dur = clampAudioParam(opts.durationSec, 0.015, 0.45, 0.05);
  const peak = clampAudioParam(opts.peakGain, 0, 0.5, 0.04);
  const fStart = clampAudioParam(opts.freq, 40, 14000, 800);
  const fEnd = clampAudioParam(opts.endFreq ?? fStart, 40, 14000, fStart);

  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);
  src.playbackRate.value = 0.94 + Math.random() * 0.12;

  const filter = ctx.createBiquadFilter();
  filter.type = opts.filterType;
  filter.Q.setValueAtTime(clampAudioParam(opts.q, 0.3, 12, 1.5), now);
  filter.frequency.setValueAtTime(fStart, now);
  if (fEnd !== fStart) {
    filter.frequency.exponentialRampToValueAtTime(fEnd, now + dur);
  }

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(peak, now + Math.min(dur * 0.45, opts.attackSec));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

  src.connect(filter);
  filter.connect(gain);
  const out = connectWithPan(ctx, gain, bus, opts.pan ?? 0);
  scheduleReleaseCleanup(src, out === gain ? [src, filter, gain] : [src, filter, gain, out]);
  src.start(now);
  src.stop(now + dur + 0.01);
}

function playBodyThump(
  ctx: AudioContext,
  bus: AudioNode,
  opts: {
    startFreq: number;
    endFreq: number;
    peakGain: number;
    durationSec: number;
    type?: OscillatorType;
    pan?: number;
  },
): void {
  const now = ctx.currentTime;
  const dur = clampAudioParam(opts.durationSec, 0.015, 0.45, 0.06);
  const peak = clampAudioParam(opts.peakGain, 0, 0.5, 0.04);
  const jitter = 0.95 + Math.random() * 0.1;
  const fStart = clampAudioParam(opts.startFreq * jitter, 40, 12000, 160);
  const fEnd = clampAudioParam(opts.endFreq * jitter, 40, 12000, 70);

  const osc = ctx.createOscillator();
  osc.type = opts.type ?? "triangle";
  osc.frequency.setValueAtTime(fStart, now);
  osc.frequency.exponentialRampToValueAtTime(fEnd, now + dur);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(peak, now + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

  osc.connect(gain);
  const out = connectWithPan(ctx, gain, bus, opts.pan ?? 0);
  scheduleReleaseCleanup(osc, out === gain ? [osc, gain] : [osc, gain, out]);
  osc.start(now);
  osc.stop(now + dur + 0.01);
}

/** Unlock Web Audio cleanly on first user gesture (including iOS Safari silent warm-up). */
export function unlockAudioFromGesture(): void {
  const graph = getAudioGraph();
  if (!graph) return;
  const { ctx } = graph;
  try {
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    // 1-sample silent buffer unlocks iOS Safari hardware output immediately.
    const silent = ctx.createBuffer(1, 1, ctx.sampleRate);
    const src = ctx.createBufferSource();
    src.buffer = silent;
    src.connect(ctx.destination);
    src.onended = () => {
      try {
        src.disconnect();
      } catch {
        // Ignore
      }
    };
    src.start(0);
  } catch {
    // Ignore restricted environments
  }
}

/** Subtle organic keycap tick (filtered transient + soft wooden body). */
export function playTypewriterTick(muted: boolean): void {
  if (muted || !canPlayEvent("typewriter", 38)) return;
  const graph = getAudioGraph();
  if (!graph) return;
  try {
    playFilteredBurst(graph.ctx, graph.bus, {
      freq: 2100 + Math.random() * 500,
      endFreq: 950,
      q: 2.2,
      filterType: "bandpass",
      peakGain: 0.032,
      attackSec: 0.002,
      durationSec: 0.022,
    });
    playBodyThump(graph.ctx, graph.bus, {
      startFreq: 320,
      endFreq: 140,
      peakGain: 0.014,
      durationSec: 0.02,
      type: "sine",
    });
  } catch {
    // Ignore audio errors
  }
}

/** Soft silky air brush for camera transitions and drawer reveals. */
export function playWooshSound(muted: boolean): void {
  if (muted || !canPlayEvent("woosh", 120)) return;
  const graph = getAudioGraph();
  if (!graph) return;
  try {
    playFilteredBurst(graph.ctx, graph.bus, {
      freq: 760,
      endFreq: 210,
      q: 1.35,
      filterType: "bandpass",
      peakGain: 0.052,
      attackSec: 0.04,
      durationSec: 0.16,
    });
  } catch {
    // Ignore audio errors
  }
}

/** Warm tactile magnetic detent when snapping to guides or stands. */
export function playSnapSound(muted: boolean, pan = 0): void {
  if (muted || !canPlayEvent("snap", 65)) return;
  const graph = getAudioGraph();
  if (!graph) return;
  try {
    playFilteredBurst(graph.ctx, graph.bus, {
      freq: 1650,
      endFreq: 780,
      q: 2.6,
      filterType: "bandpass",
      peakGain: 0.042,
      attackSec: 0.002,
      durationSec: 0.028,
      pan,
    });
    playBodyThump(graph.ctx, graph.bus, {
      startFreq: 260,
      endFreq: 150,
      peakGain: 0.026,
      durationSec: 0.035,
      type: "sine",
      pan,
    });
  } catch {
    // Ignore audio errors
  }
}

/** Soft muffled thud when dragging bumps an edge or clearance boundary. */
export function playBumpSound(muted: boolean, pan = 0): void {
  if (muted || !canPlayEvent("bump", 95)) return;
  const graph = getAudioGraph();
  if (!graph) return;
  try {
    playBodyThump(graph.ctx, graph.bus, {
      startFreq: 138,
      endFreq: 56,
      peakGain: 0.048,
      durationSec: 0.075,
      type: "triangle",
      pan,
    });
    playFilteredBurst(graph.ctx, graph.bus, {
      freq: 420,
      endFreq: 150,
      q: 1.1,
      filterType: "lowpass",
      peakGain: 0.028,
      attackSec: 0.004,
      durationSec: 0.055,
      pan,
    });
  } catch {
    // Ignore audio errors
  }
}

/** Material-aware organic desk placement knock (walnut, birch, matte_black). */
export function playDropSound(
  muted: boolean,
  material: DeskSpec["material"] = "walnut",
  pan = 0,
): void {
  if (muted || !canPlayEvent("drop", 80)) return;
  const graph = getAudioGraph();
  if (!graph) return;
  try {
    const profile =
      material === "matte_black"
        ? { body: 145, end: 68, burst: 680, q: 1.6 }
        : material === "birch"
          ? { body: 210, end: 98, burst: 920, q: 2.0 }
          : { body: 172, end: 78, burst: 760, q: 1.8 };
    playBodyThump(graph.ctx, graph.bus, {
      startFreq: profile.body,
      endFreq: profile.end,
      peakGain: 0.05,
      durationSec: 0.07,
      type: "sine",
      pan,
    });
    playFilteredBurst(graph.ctx, graph.bus, {
      freq: profile.burst,
      endFreq: profile.burst * 0.45,
      q: profile.q,
      filterType: "bandpass",
      peakGain: 0.036,
      attackSec: 0.002,
      durationSec: 0.032,
      pan,
    });
  } catch {
    // Ignore audio errors
  }
}

/** Soft friction turn + detent for 90° item rotation. */
export function playRotateSound(muted: boolean, pan = 0): void {
  if (muted || !canPlayEvent("rotate", 70)) return;
  const graph = getAudioGraph();
  if (!graph) return;
  try {
    playFilteredBurst(graph.ctx, graph.bus, {
      freq: 980,
      endFreq: 520,
      q: 1.6,
      filterType: "bandpass",
      peakGain: 0.034,
      attackSec: 0.008,
      durationSec: 0.055,
      pan,
    });
    playBodyThump(graph.ctx, graph.bus, {
      startFreq: 310,
      endFreq: 195,
      peakGain: 0.018,
      durationSec: 0.03,
      type: "sine",
      pan,
    });
  } catch {
    // Ignore audio errors
  }
}

/** Subtle brass-latch click when locking or unlocking an item. */
export function playLockSound(muted: boolean, locked: boolean, pan = 0): void {
  if (muted || !canPlayEvent("lock", 80)) return;
  const graph = getAudioGraph();
  if (!graph) return;
  try {
    playFilteredBurst(graph.ctx, graph.bus, {
      freq: locked ? 1900 : 1250,
      endFreq: locked ? 980 : 620,
      q: 3.0,
      filterType: "bandpass",
      peakGain: 0.032,
      attackSec: 0.002,
      durationSec: 0.024,
      pan,
    });
    playBodyThump(graph.ctx, graph.bus, {
      startFreq: locked ? 420 : 280,
      endFreq: locked ? 260 : 165,
      peakGain: 0.022,
      durationSec: 0.032,
      type: "sine",
      pan,
    });
  } catch {
    // Ignore audio errors
  }
}

/** Quiet lift-away brush when removing an item from the desk. */
export function playDeleteSound(muted: boolean, pan = 0): void {
  if (muted || !canPlayEvent("delete", 90)) return;
  const graph = getAudioGraph();
  if (!graph) return;
  try {
    playFilteredBurst(graph.ctx, graph.bus, {
      freq: 580,
      endFreq: 210,
      q: 1.2,
      filterType: "bandpass",
      peakGain: 0.036,
      attackSec: 0.006,
      durationSec: 0.08,
      pan,
    });
  } catch {
    // Ignore audio errors
  }
}

/** Ultra-light tactile tick for rapid D-Pad / arrow nudging. */
export function playNudgeTick(muted: boolean, pan = 0): void {
  if (muted || !canPlayEvent("nudge", 75)) return;
  const graph = getAudioGraph();
  if (!graph) return;
  try {
    playFilteredBurst(graph.ctx, graph.bus, {
      freq: 1450,
      endFreq: 720,
      q: 2.0,
      filterType: "bandpass",
      peakGain: 0.018,
      attackSec: 0.002,
      durationSec: 0.018,
      pan,
    });
  } catch {
    // Ignore audio errors
  }
}

export function useTypewriterText(
  fullText: string,
  triggerKey: string | null,
  muted: boolean,
): { displayText: string; isTyping: boolean } {
  const reducedMotion = useReducedMotion();
  const [count, setCount] = useState(fullText.length);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  useEffect(() => {
    if (!triggerKey || reducedMotion) {
      setCount(fullText.length);
      return;
    }

    setCount(0);
    let i = 0;
    const timer = window.setInterval(() => {
      i += 2;
      if (i >= fullText.length) {
        setCount(fullText.length);
        window.clearInterval(timer);
        return;
      }
      setCount(i);
      if (i % 4 === 0) {
        playTypewriterTick(mutedRef.current);
      }
    }, 22);

    return () => window.clearInterval(timer);
  }, [fullText, triggerKey, reducedMotion]);

  return {
    displayText: fullText.slice(0, count),
    isTyping: count < fullText.length,
  };
}
