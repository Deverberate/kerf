import { beforeEach, describe, expect, it } from "vitest";

import {
  _resetAudioStateForTests,
  clampAudioParam,
  playBumpSound,
  playDeleteSound,
  playDropSound,
  playLockSound,
  playNudgeTick,
  playRotateSound,
  playSnapSound,
  playTypewriterTick,
  playWooshSound,
  unlockAudioFromGesture,
} from "./typewriterAudio";

describe("organic foley audio engine", () => {
  beforeEach(() => {
    _resetAudioStateForTests();
  });

  it("clamps unsafe DSP values and rejects NaN/Infinity", () => {
    expect(clampAudioParam(Number.NaN, 0, 1, 0.5)).toBe(0.5);
    expect(clampAudioParam(Number.POSITIVE_INFINITY, 40, 14000, 800)).toBe(800);
    expect(clampAudioParam(-2, -0.8, 0.8, 0)).toBe(-0.8);
    expect(clampAudioParam(3, -0.8, 0.8, 0)).toBe(0.8);
    expect(clampAudioParam(0.35, 0, 0.5, 0.1)).toBe(0.35);
  });

  it("is a safe no-op when muted or when Web Audio is unavailable", () => {
    expect(() => unlockAudioFromGesture()).not.toThrow();
    expect(() => playTypewriterTick(true)).not.toThrow();
    expect(() => playWooshSound(true)).not.toThrow();
    expect(() => playSnapSound(true)).not.toThrow();
    expect(() => playBumpSound(true)).not.toThrow();
    expect(() => playDropSound(false, "walnut", 0.2)).not.toThrow();
    expect(() => playRotateSound(false, -0.3)).not.toThrow();
    expect(() => playLockSound(false, true, 0)).not.toThrow();
    expect(() => playDeleteSound(false, 0)).not.toThrow();
    expect(() => playNudgeTick(false, 0)).not.toThrow();
  });
});
