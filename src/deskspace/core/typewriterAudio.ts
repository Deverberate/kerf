import { useEffect, useRef, useState } from "react";

import { useReducedMotion } from "@/lib/useReducedMotion";
import type { DeskSpec } from "./types";

const MAX_CONCURRENT_VOICES = 12;

export type AcousticClass = "heavy" | "glass_metal" | "soft" | "tactile";
export type UiClickVariant =
  | "toggle_on"
  | "toggle_off"
  | "tab"
  | "swatch"
  | "stepper"
  | "template"
  | "confirm";
export type ModeSwitchKind = "studio" | "toon" | "blueprint" | "room";
export type DropSurfaceMaterial = DeskSpec["material"] | "floor";

let audioCtx: AudioContext | null = null;
let masterInput: GainNode | null = null;
let cachedNoiseBuf: AudioBuffer | null = null;
let cachedImpulseBuf: AudioBuffer | null = null;
let activeVoices = 0;
let lifecycleBound = false;
const lastEventAt = new Map<string, number>();

export function clampAudioParam(val: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

export function classifyItemAcoustic(kind?: string | null): AcousticClass {
  if (!kind) return "tactile";
  switch (kind) {
    case "bed":
    case "bookshelf":
    case "wardrobe":
    case "cabinet":
    case "sofa":
    case "desk":
    case "side_extension":
    case "drawer_unit":
    case "chair":
    case "pc_case":
    case "door":
    case "window":
    case "nightstand":
    case "dresser":
      return "heavy";
    case "monitor":
    case "laptop":
    case "desk_lamp":
    case "floor_lamp":
    case "mirror":
    case "wall_art":
    case "mic_arm":
    case "camera":
    case "dac_amp":
    case "speaker":
    case "studio_monitor":
    case "monitor_light":
      return "glass_metal";
    case "rug":
    case "plant":
    case "desk_mat":
    case "acoustic_panel":
    case "slat_panel":
    case "curtain":
      return "soft";
    default:
      return "tactile";
  }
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

function buildMicroRoomIR(ctx: AudioContext): AudioBuffer {
  const durationSec = 0.055;
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const ir = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = ir.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      // Smooth early-reflection decay with warm studio air rolloff
      const env = Math.pow(1 - t, 3.2) * (i < 48 ? i / 48 : 1);
      const raw = (Math.random() * 2 - 1) * env;
      lp = lp * 0.72 + raw * 0.28;
      data[i] = lp * 0.45;
    }
  }
  return ir;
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

      const input = audioCtx.createGain();
      input.gain.value = 0.92;

      const hp = audioCtx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 38;
      hp.Q.value = 0.7;

      const warmth = audioCtx.createBiquadFilter();
      warmth.type = "lowpass";
      warmth.frequency.value = 6400;
      warmth.Q.value = 0.55;

      const sumBus = audioCtx.createGain();
      sumBus.gain.value = 1.0;

      // Dry path
      input.connect(hp);
      hp.connect(warmth);
      warmth.connect(sumBus);

      // Subtle micro-studio early-reflection room send (gives physical space without reverb wash)
      if (typeof audioCtx.createConvolver === "function") {
        try {
          const conv = audioCtx.createConvolver();
          conv.buffer = buildMicroRoomIR(audioCtx);
          const wet = audioCtx.createGain();
          wet.gain.value = 0.16;
          warmth.connect(conv);
          conv.connect(wet);
          wet.connect(sumBus);
        } catch {
          // Fallback to dry path only
        }
      }

      if (typeof audioCtx.createDynamicsCompressor === "function") {
        const limiter = audioCtx.createDynamicsCompressor();
        limiter.threshold.value = -12;
        limiter.knee.value = 14;
        limiter.ratio.value = 4.5;
        limiter.attack.value = 0.003;
        limiter.release.value = 0.085;
        sumBus.connect(limiter);
        limiter.connect(audioCtx.destination);
      } else {
        sumBus.connect(audioCtx.destination);
      }
      masterInput = input;
    } catch {
      return null;
    }
  }

  if (audioCtx.state === "suspended") {
    void audioCtx.resume().catch(() => {});
  }
  return masterInput ? { ctx: audioCtx, bus: masterInput } : null;
}

/** Brown-pink velvety noise buffer for soft air / fabric brushes (no harsh white hiss). */
function getSoftNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedNoiseBuf && cachedNoiseBuf.sampleRate === ctx.sampleRate) {
    return cachedNoiseBuf;
  }
  const length = Math.max(1, Math.floor(ctx.sampleRate * 0.35));
  const buf = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.994 * b0 + white * 0.055;
    b1 = 0.955 * b1 + white * 0.11;
    b2 = 0.82 * b2 + white * 0.22;
    data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2) * 0.95));
  }
  cachedNoiseBuf = buf;
  return buf;
}

/** Crisp 4ms shaped physical contact impulse (for hardware detents, wood knocks, switches). */
function getImpulseBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedImpulseBuf && cachedImpulseBuf.sampleRate === ctx.sampleRate) {
    return cachedImpulseBuf;
  }
  const length = Math.max(16, Math.floor(ctx.sampleRate * 0.005));
  const buf = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < length; i++) {
    const u = i / length;
    // Fast attack, smooth exponential tail with subtle micro-texture
    const env = Math.sin(Math.min(1, u * 5) * (Math.PI / 2)) * Math.exp(-u * 6.5);
    const grain = 0.65 + 0.35 * Math.cos(u * Math.PI * 11) + (Math.random() * 2 - 1) * 0.28;
    data[i] = Math.max(-1, Math.min(1, env * grain));
  }
  cachedImpulseBuf = buf;
  return buf;
}

function connectWithPan(ctx: AudioContext, node: AudioNode, bus: AudioNode, pan = 0): AudioNode {
  const safePan = clampAudioParam(pan, -0.75, 0.75, 0);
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

/** Crisp, band-shaped physical contact impulse (no hiss, no beep). */
function playContactClick(
  ctx: AudioContext,
  bus: AudioNode,
  opts: {
    freq: number;
    q?: number;
    gain: number;
    pan?: number;
    offsetSec?: number;
    filterType?: BiquadFilterType;
  },
): void {
  const now = ctx.currentTime + (opts.offsetSec ?? 0);
  const jitter = 0.97 + Math.random() * 0.06;
  const f = clampAudioParam(opts.freq * jitter, 120, 9500, 1600);
  const g = clampAudioParam(opts.gain, 0, 0.6, 0.08);
  const q = clampAudioParam(opts.q ?? 2.4, 0.5, 10, 2.4);

  const src = ctx.createBufferSource();
  src.buffer = getImpulseBuffer(ctx);
  src.playbackRate.value = 0.96 + Math.random() * 0.08;

  const filter = ctx.createBiquadFilter();
  filter.type = opts.filterType ?? "bandpass";
  filter.frequency.setValueAtTime(f, now);
  filter.Q.setValueAtTime(q, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(g, now);

  src.connect(filter);
  filter.connect(gain);
  const out = connectWithPan(ctx, gain, bus, opts.pan ?? 0);
  scheduleReleaseCleanup(src, out === gain ? [src, filter, gain] : [src, filter, gain, out]);
  src.start(now);
}

/**
 * Multi-mode damped physical resonator (wood, aluminum, ceramic, brass).
 * Produces realistic organic body resonance without cheesy pitch-drop sine bloops.
 */
function playModalResonance(
  ctx: AudioContext,
  bus: AudioNode,
  opts: {
    fundamentalHz: number;
    ratios: readonly number[];
    gains: readonly number[];
    decaysSec: readonly number[];
    pan?: number;
    offsetSec?: number;
    pitchDropRatio?: number;
  },
): void {
  const now = ctx.currentTime + (opts.offsetSec ?? 0);
  const jitter = 0.975 + Math.random() * 0.05;
  const drop = clampAudioParam(opts.pitchDropRatio ?? 0.96, 0.72, 1.0, 0.96);

  for (let i = 0; i < opts.ratios.length; i++) {
    const ratio = opts.ratios[i] ?? 1;
    const peak = clampAudioParam(opts.gains[i] ?? 0.02, 0, 0.35, 0.02);
    const decay = clampAudioParam(opts.decaysSec[i] ?? 0.04, 0.01, 0.25, 0.04);
    if (peak <= 0.0005) continue;

    const f0 = clampAudioParam(opts.fundamentalHz * ratio * jitter, 45, 9000, 220);
    const f1 = clampAudioParam(f0 * drop, 40, 9000, f0 * 0.96);

    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(f0, now);
    if (f1 !== f0) {
      osc.frequency.exponentialRampToValueAtTime(f1, now + Math.min(decay, 0.028));
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.0018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + decay);

    osc.connect(gain);
    const out = connectWithPan(ctx, gain, bus, opts.pan ?? 0);
    scheduleReleaseCleanup(osc, out === gain ? [osc, gain] : [osc, gain, out]);
    osc.start(now);
    osc.stop(now + decay + 0.008);
  }
}

/** Velvety low-passed air glide for spatial camera transitions or soft fabric brushes. */
function playSoftAir(
  ctx: AudioContext,
  bus: AudioNode,
  opts: {
    startFreq: number;
    endFreq: number;
    q?: number;
    peakGain: number;
    attackSec: number;
    durationSec: number;
    pan?: number;
    offsetSec?: number;
    filterType?: BiquadFilterType;
  },
): void {
  const now = ctx.currentTime + (opts.offsetSec ?? 0);
  const dur = clampAudioParam(opts.durationSec, 0.025, 0.4, 0.14);
  const peak = clampAudioParam(opts.peakGain, 0, 0.35, 0.04);
  const fStart = clampAudioParam(opts.startFreq, 60, 4500, 520);
  const fEnd = clampAudioParam(opts.endFreq, 60, 4500, 180);

  const src = ctx.createBufferSource();
  src.buffer = getSoftNoiseBuffer(ctx);
  src.playbackRate.value = 0.92 + Math.random() * 0.14;

  const filter = ctx.createBiquadFilter();
  filter.type = opts.filterType ?? "lowpass";
  filter.Q.setValueAtTime(clampAudioParam(opts.q ?? 0.9, 0.4, 4, 0.9), now);
  filter.frequency.setValueAtTime(fStart, now);
  if (fEnd !== fStart) {
    filter.frequency.exponentialRampToValueAtTime(fEnd, now + dur);
  }

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(peak, now + Math.min(dur * 0.42, opts.attackSec));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

  src.connect(filter);
  filter.connect(gain);
  const out = connectWithPan(ctx, gain, bus, opts.pan ?? 0);
  scheduleReleaseCleanup(src, out === gain ? [src, filter, gain] : [src, filter, gain, out]);
  src.start(now);
  src.stop(now + dur + 0.015);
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

/** Creamy lubricated PBT mechanical keycap thock (for typewriter text). */
export function playTypewriterTick(muted: boolean): void {
  if (muted || !canPlayEvent("typewriter", 36)) return;
  const graph = getAudioGraph();
  if (!graph) return;
  try {
    playContactClick(graph.ctx, graph.bus, { freq: 2250, q: 1.9, gain: 0.065 });
    playModalResonance(graph.ctx, graph.bus, {
      fundamentalHz: 245,
      ratios: [1, 2.35],
      gains: [0.022, 0.009],
      decaysSec: [0.026, 0.012],
      pitchDropRatio: 0.94,
    });
  } catch {
    // Ignore audio errors
  }
}

/** Precision Leica/Digital Crown tactile detent when selecting any desk or room item. */
export function playSelectSound(muted: boolean, kind?: string | null, pan = 0): void {
  if (muted || !canPlayEvent("select", 55)) return;
  const graph = getAudioGraph();
  if (!graph) return;
  try {
    const cls = classifyItemAcoustic(kind);
    if (cls === "heavy") {
      playContactClick(graph.ctx, graph.bus, { freq: 1150, q: 1.8, gain: 0.085, pan });
      playModalResonance(graph.ctx, graph.bus, {
        fundamentalHz: 155,
        ratios: [1, 2.6],
        gains: [0.042, 0.012],
        decaysSec: [0.042, 0.018],
        pitchDropRatio: 0.95,
        pan,
      });
    } else if (cls === "glass_metal") {
      playContactClick(graph.ctx, graph.bus, { freq: 2600, q: 2.8, gain: 0.075, pan });
      playModalResonance(graph.ctx, graph.bus, {
        fundamentalHz: 640,
        ratios: [1, 2.14],
        gains: [0.022, 0.009],
        decaysSec: [0.028, 0.012],
        pitchDropRatio: 0.99,
        pan,
      });
    } else if (cls === "soft") {
      playSoftAir(graph.ctx, graph.bus, {
        startFreq: 640,
        endFreq: 260,
        q: 0.9,
        peakGain: 0.036,
        attackSec: 0.006,
        durationSec: 0.045,
        pan,
      });
      playModalResonance(graph.ctx, graph.bus, {
        fundamentalHz: 180,
        ratios: [1],
        gains: [0.024],
        decaysSec: [0.032],
        pitchDropRatio: 0.95,
        pan,
      });
    } else {
      playContactClick(graph.ctx, graph.bus, { freq: 1950, q: 2.3, gain: 0.078, pan });
      playModalResonance(graph.ctx, graph.bus, {
        fundamentalHz: 295,
        ratios: [1, 2.45],
        gains: [0.028, 0.01],
        decaysSec: [0.03, 0.013],
        pitchDropRatio: 0.97,
        pan,
      });
    }
  } catch {
    // Ignore audio errors
  }
}

/** Subtle physical unstick + micro-lift when grabbing a desk item, desk, or room item to drag. */
export function playPickupSound(muted: boolean, kind?: string | null, pan = 0): void {
  if (muted || !canPlayEvent("pickup", 90)) return;
  const graph = getAudioGraph();
  if (!graph) return;
  try {
    const cls = classifyItemAcoustic(kind);
    const baseHz = cls === "heavy" ? 165 : cls === "glass_metal" ? 410 : 265;
    playContactClick(graph.ctx, graph.bus, {
      freq: cls === "heavy" ? 980 : 1850,
      q: 2.0,
      gain: 0.068,
      pan,
    });
    playModalResonance(graph.ctx, graph.bus, {
      fundamentalHz: baseHz,
      ratios: [1, 1.52],
      gains: [0.028, 0.011],
      decaysSec: [0.032, 0.016],
      pitchDropRatio: 1.0,
      pan,
    });
    playSoftAir(graph.ctx, graph.bus, {
      startFreq: 320,
      endFreq: 760,
      q: 1.1,
      peakGain: 0.024,
      attackSec: 0.012,
      durationSec: 0.055,
      pan,
    });
  } catch {
    // Ignore audio errors
  }
}

/** Silky low-passed air-pressure glide for camera transitions and drawer reveals. */
export function playWooshSound(muted: boolean): void {
  if (muted || !canPlayEvent("woosh", 130)) return;
  const graph = getAudioGraph();
  if (!graph) return;
  try {
    playSoftAir(graph.ctx, graph.bus, {
      startFreq: 680,
      endFreq: 190,
      q: 0.95,
      peakGain: 0.055,
      attackSec: 0.042,
      durationSec: 0.165,
      filterType: "lowpass",
    });
    playModalResonance(graph.ctx, graph.bus, {
      fundamentalHz: 118,
      ratios: [1],
      gains: [0.016],
      decaysSec: [0.085],
      pitchDropRatio: 0.92,
    });
  } catch {
    // Ignore audio errors
  }
}

/** Crisp machined magnetic detent (MagSafe/Braun switch feel) when snapping to guides or stands. */
export function playSnapSound(muted: boolean, pan = 0): void {
  if (muted || !canPlayEvent("snap", 60)) return;
  const graph = getAudioGraph();
  if (!graph) return;
  try {
    // Two tightly coupled micro-contacts (approach + magnetic seat)
    playContactClick(graph.ctx, graph.bus, { freq: 2400, q: 2.8, gain: 0.082, pan });
    playContactClick(graph.ctx, graph.bus, {
      freq: 1450,
      q: 2.2,
      gain: 0.072,
      pan,
      offsetSec: 0.011,
    });
    playModalResonance(graph.ctx, graph.bus, {
      fundamentalHz: 330,
      ratios: [1, 2.22],
      gains: [0.032, 0.012],
      decaysSec: [0.032, 0.014],
      pitchDropRatio: 0.97,
      pan,
      offsetSec: 0.008,
    });
  } catch {
    // Ignore audio errors
  }
}

/** Damped rubberized edge-stop thud when dragging hits a clearance or desk boundary. */
export function playBumpSound(muted: boolean, pan = 0): void {
  if (muted || !canPlayEvent("bump", 95)) return;
  const graph = getAudioGraph();
  if (!graph) return;
  try {
    playModalResonance(graph.ctx, graph.bus, {
      fundamentalHz: 108,
      ratios: [1, 2.1],
      gains: [0.068, 0.016],
      decaysSec: [0.068, 0.022],
      pitchDropRatio: 0.86,
      pan,
    });
    playContactClick(graph.ctx, graph.bus, {
      freq: 520,
      q: 1.2,
      gain: 0.065,
      filterType: "lowpass",
      pan,
    });
  } catch {
    // Ignore audio errors
  }
}

/** Material- and weight-aware organic placement knock (walnut, birch, matte_black, or room floor). */
export function playDropSound(
  muted: boolean,
  material: DropSurfaceMaterial = "walnut",
  pan = 0,
  kind?: string | null,
): void {
  if (muted || !canPlayEvent("drop", 75)) return;
  const graph = getAudioGraph();
  if (!graph) return;
  try {
    const cls = classifyItemAcoustic(kind);
    const weightMul = cls === "heavy" ? 0.78 : cls === "glass_metal" ? 1.15 : cls === "soft" ? 0.86 : 1.0;

    const surface =
      material === "floor"
        ? { f0: 112, ratios: [1, 2.52, 4.4], click: 680, q: 1.5, decay: 0.078 }
        : material === "matte_black"
          ? { f0: 136, ratios: [1, 2.42, 4.1], click: 860, q: 1.7, decay: 0.062 }
          : material === "birch"
            ? { f0: 196, ratios: [1, 2.82, 5.2], click: 1280, q: 2.1, decay: 0.056 }
            : { f0: 162, ratios: [1, 2.74, 4.95], click: 1020, q: 1.9, decay: 0.066 };

    const bodyGain = cls === "heavy" ? 0.078 : cls === "soft" ? 0.044 : 0.058;
    playModalResonance(graph.ctx, graph.bus, {
      fundamentalHz: surface.f0 * weightMul,
      ratios: surface.ratios,
      gains: [bodyGain, bodyGain * 0.34, bodyGain * 0.14],
      decaysSec: [surface.decay, surface.decay * 0.42, surface.decay * 0.2],
      pitchDropRatio: 0.92,
      pan,
    });
    if (cls === "soft") {
      playSoftAir(graph.ctx, graph.bus, {
        startFreq: 520,
        endFreq: 180,
        q: 0.85,
        peakGain: 0.042,
        attackSec: 0.005,
        durationSec: 0.06,
        pan,
      });
    } else {
      playContactClick(graph.ctx, graph.bus, {
        freq: surface.click * weightMul,
        q: surface.q,
        gain: cls === "heavy" ? 0.1 : 0.085,
        pan,
      });
    }
  } catch {
    // Ignore audio errors
  }
}

/** Precision rotary encoder double-detent for 90° item rotation. */
export function playRotateSound(muted: boolean, pan = 0): void {
  if (muted || !canPlayEvent("rotate", 70)) return;
  const graph = getAudioGraph();
  if (!graph) return;
  try {
    playContactClick(graph.ctx, graph.bus, { freq: 1750, q: 2.5, gain: 0.068, pan });
    playContactClick(graph.ctx, graph.bus, {
      freq: 2250,
      q: 2.8,
      gain: 0.082,
      pan,
      offsetSec: 0.022,
    });
    playModalResonance(graph.ctx, graph.bus, {
      fundamentalHz: 280,
      ratios: [1, 2.1],
      gains: [0.026, 0.01],
      decaysSec: [0.036, 0.014],
      pitchDropRatio: 0.96,
      pan,
      offsetSec: 0.022,
    });
  } catch {
    // Ignore audio errors
  }
}

/** Two-stage machined brass/steel latch click when locking or unlocking an item. */
export function playLockSound(muted: boolean, locked: boolean, pan = 0): void {
  if (muted || !canPlayEvent("lock", 80)) return;
  const graph = getAudioGraph();
  if (!graph) return;
  try {
    if (locked) {
      // Pin engage -> solid damped bolt seat
      playContactClick(graph.ctx, graph.bus, { freq: 2650, q: 3.2, gain: 0.072, pan });
      playContactClick(graph.ctx, graph.bus, {
        freq: 1380,
        q: 2.2,
        gain: 0.09,
        pan,
        offsetSec: 0.024,
      });
      playModalResonance(graph.ctx, graph.bus, {
        fundamentalHz: 240,
        ratios: [1, 2.42],
        gains: [0.038, 0.014],
        decaysSec: [0.038, 0.015],
        pitchDropRatio: 0.96,
        pan,
        offsetSec: 0.024,
      });
    } else {
      // Spring release click -> lighter open tick
      playContactClick(graph.ctx, graph.bus, { freq: 1550, q: 2.4, gain: 0.072, pan });
      playContactClick(graph.ctx, graph.bus, {
        freq: 2350,
        q: 2.8,
        gain: 0.062,
        pan,
        offsetSec: 0.02,
      });
      playModalResonance(graph.ctx, graph.bus, {
        fundamentalHz: 360,
        ratios: [1, 2.15],
        gains: [0.022, 0.009],
        decaysSec: [0.028, 0.012],
        pitchDropRatio: 1.0,
        pan,
        offsetSec: 0.02,
      });
    }
  } catch {
    // Ignore audio errors
  }
}

/** Clean damped lift-away release when removing an item. */
export function playDeleteSound(muted: boolean, pan = 0): void {
  if (muted || !canPlayEvent("delete", 90)) return;
  const graph = getAudioGraph();
  if (!graph) return;
  try {
    playSoftAir(graph.ctx, graph.bus, {
      startFreq: 620,
      endFreq: 170,
      q: 0.9,
      peakGain: 0.044,
      attackSec: 0.008,
      durationSec: 0.095,
      pan,
    });
    playModalResonance(graph.ctx, graph.bus, {
      fundamentalHz: 158,
      ratios: [1],
      gains: [0.03],
      decaysSec: [0.045],
      pitchDropRatio: 0.88,
      pan,
    });
  } catch {
    // Ignore audio errors
  }
}

/** Architectural mode-switch foley for Studio / Toon / CAD render styles and Room Mode changes. */
export function playModeSwitchSound(muted: boolean, mode: ModeSwitchKind = "studio"): void {
  if (muted || !canPlayEvent(`mode-${mode}`, 110)) return;
  const graph = getAudioGraph();
  if (!graph) return;
  try {
    if (mode === "blueprint") {
      // Crisp drafting caliper / technical pen double-tick
      playContactClick(graph.ctx, graph.bus, { freq: 3100, q: 3.4, gain: 0.075 });
      playContactClick(graph.ctx, graph.bus, {
        freq: 2200,
        q: 2.8,
        gain: 0.068,
        offsetSec: 0.018,
      });
      playModalResonance(graph.ctx, graph.bus, {
        fundamentalHz: 520,
        ratios: [1, 2.14],
        gains: [0.022, 0.01],
        decaysSec: [0.032, 0.014],
        pitchDropRatio: 0.99,
        offsetSec: 0.018,
      });
    } else if (mode === "toon") {
      // Warm tactile studio woodblock / ceramic pop
      playContactClick(graph.ctx, graph.bus, { freq: 1520, q: 2.4, gain: 0.085 });
      playModalResonance(graph.ctx, graph.bus, {
        fundamentalHz: 340,
        ratios: [1, 2.76],
        gains: [0.042, 0.014],
        decaysSec: [0.046, 0.016],
        pitchDropRatio: 0.96,
      });
    } else if (mode === "room") {
      // Grounded spatial scene shift (warm low-passed air + damped wooden settle)
      playSoftAir(graph.ctx, graph.bus, {
        startFreq: 560,
        endFreq: 210,
        q: 0.85,
        peakGain: 0.046,
        attackSec: 0.022,
        durationSec: 0.13,
      });
      playContactClick(graph.ctx, graph.bus, {
        freq: 1320,
        q: 2.0,
        gain: 0.07,
        offsetSec: 0.016,
      });
      playModalResonance(graph.ctx, graph.bus, {
        fundamentalHz: 172,
        ratios: [1, 2.5],
        gains: [0.038, 0.012],
        decaysSec: [0.058, 0.02],
        pitchDropRatio: 0.94,
        offsetSec: 0.016,
      });
    } else {
      // Studio PBR: crisp prism camera shutter + grounded body
      playContactClick(graph.ctx, graph.bus, { freq: 2350, q: 2.6, gain: 0.082 });
      playContactClick(graph.ctx, graph.bus, {
        freq: 1180,
        q: 2.0,
        gain: 0.075,
        offsetSec: 0.014,
      });
      playModalResonance(graph.ctx, graph.bus, {
        fundamentalHz: 215,
        ratios: [1, 2.25],
        gains: [0.034, 0.012],
        decaysSec: [0.048, 0.018],
        pitchDropRatio: 0.95,
        offsetSec: 0.012,
      });
    }
  } catch {
    // Ignore audio errors
  }
}

/** Tactile hardware micro-switch for UI controls, toggles, tabs, swatches, steppers, and templates. */
export function playUiClickSound(muted: boolean, variant: UiClickVariant = "tab"): void {
  const cooldown = variant === "stepper" || variant === "swatch" ? 45 : 55;
  if (muted || !canPlayEvent(`ui-${variant}`, cooldown)) return;
  const graph = getAudioGraph();
  if (!graph) return;
  try {
    switch (variant) {
      case "toggle_on":
        playContactClick(graph.ctx, graph.bus, { freq: 2350, q: 2.6, gain: 0.072 });
        playModalResonance(graph.ctx, graph.bus, {
          fundamentalHz: 390,
          ratios: [1, 2.0],
          gains: [0.022, 0.008],
          decaysSec: [0.026, 0.012],
          pitchDropRatio: 1.0,
        });
        break;
      case "toggle_off":
        playContactClick(graph.ctx, graph.bus, { freq: 1580, q: 2.2, gain: 0.065 });
        playModalResonance(graph.ctx, graph.bus, {
          fundamentalHz: 270,
          ratios: [1],
          gains: [0.02],
          decaysSec: [0.024],
          pitchDropRatio: 0.94,
        });
        break;
      case "swatch":
        playContactClick(graph.ctx, graph.bus, { freq: 2050, q: 2.5, gain: 0.062 });
        playModalResonance(graph.ctx, graph.bus, {
          fundamentalHz: 320,
          ratios: [1, 2.4],
          gains: [0.018, 0.007],
          decaysSec: [0.022, 0.01],
          pitchDropRatio: 0.98,
        });
        break;
      case "stepper":
        playContactClick(graph.ctx, graph.bus, { freq: 1900, q: 2.8, gain: 0.052 });
        break;
      case "template":
        playContactClick(graph.ctx, graph.bus, { freq: 1650, q: 2.1, gain: 0.078 });
        playModalResonance(graph.ctx, graph.bus, {
          fundamentalHz: 210,
          ratios: [1, 2.76],
          gains: [0.036, 0.012],
          decaysSec: [0.052, 0.02],
          pitchDropRatio: 0.95,
        });
        break;
      case "confirm":
        playContactClick(graph.ctx, graph.bus, { freq: 2200, q: 2.6, gain: 0.07 });
        playModalResonance(graph.ctx, graph.bus, {
          fundamentalHz: 440,
          ratios: [1, 1.5],
          gains: [0.024, 0.014],
          decaysSec: [0.045, 0.032],
          pitchDropRatio: 1.0,
        });
        break;
      case "tab":
      default:
        playContactClick(graph.ctx, graph.bus, { freq: 1850, q: 2.4, gain: 0.058 });
        playModalResonance(graph.ctx, graph.bus, {
          fundamentalHz: 300,
          ratios: [1],
          gains: [0.016],
          decaysSec: [0.02],
          pitchDropRatio: 0.98,
        });
        break;
    }
  } catch {
    // Ignore audio errors
  }
}

/** Ultra-fine vernier caliper tick for rapid D-Pad / arrow nudging. */
export function playNudgeTick(muted: boolean, pan = 0): void {
  if (muted || !canPlayEvent("nudge", 60)) return;
  const graph = getAudioGraph();
  if (!graph) return;
  try {
    playContactClick(graph.ctx, graph.bus, { freq: 2100, q: 3.0, gain: 0.048, pan });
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
