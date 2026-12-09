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
