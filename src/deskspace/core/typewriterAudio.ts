import { useEffect, useRef, useState } from "react";

import { useReducedMotion } from "@/lib/useReducedMotion";

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === "suspended") {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/**
 * Generates a subtle, non-copyrighted mechanical key tick using Web Audio API.
 */
export function playTypewriterTick(muted: boolean) {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(920 + Math.random() * 180, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.018);

    gain.gain.setValueAtTime(0.025, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.02);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.022);
  } catch {
    // Ignore audio errors in restricted environments
  }
}

let cachedNoiseBuf: AudioBuffer | null = null;

/**
 * Generates a subtle, non-copyrighted cartoon "woosh" sound using filtered noise.
 */
export function playWooshSound(muted: boolean) {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const duration = 0.16;
    if (!cachedNoiseBuf || cachedNoiseBuf.sampleRate !== ctx.sampleRate) {
      const length = Math.floor(ctx.sampleRate * duration);
      const buf = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      cachedNoiseBuf = buf;
    }

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = cachedNoiseBuf;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.setValueAtTime(1.8, now);
    filter.frequency.setValueAtTime(920, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration);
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
        // Sound is feedback, not motion: respect mute only.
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

// Unlock WebAudio on first user gesture (some browsers suspend until gesture).
export function unlockAudioFromGesture() {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    void ctx.resume().catch(() => {});
  }
}

/** Crisp tactile click when an item snaps onto a stand or alignment guide. */
export function playSnapSound(muted: boolean) {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.032);
    gain.gain.setValueAtTime(0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.045);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  } catch {
    // Ignore audio errors
  }
}

/** Soft low thud when dragging hits a desk edge or clearance conflict. */
export function playBumpSound(muted: boolean) {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(62, now + 0.06);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.07);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.075);
  } catch {
    // Ignore audio errors
  }
}
