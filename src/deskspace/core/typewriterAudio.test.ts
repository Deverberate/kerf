import { beforeEach, describe, expect, it } from "vitest";

import {
  _resetAudioStateForTests,
  clampAudioParam,
  classifyItemAcoustic,
  playBumpSound,
  playDeleteSound,
  playDropSound,
  playLockSound,
  playModeSwitchSound,
  playNudgeTick,
  playPickupSound,
  playRotateSound,
  playSelectSound,
  playSnapSound,
  playTypewriterTick,
  playUiClickSound,
  playWooshSound,
  unlockAudioFromGesture,
} from "./typewriterAudio";

describe("architectural foley audio engine", () => {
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

  it("classifies desk and room items into distinct acoustic material profiles", () => {
    expect(classifyItemAcoustic("bed")).toBe("heavy");
    expect(classifyItemAcoustic("bookshelf")).toBe("heavy");
    expect(classifyItemAcoustic("pc_case")).toBe("heavy");
    expect(classifyItemAcoustic("monitor")).toBe("glass_metal");
    expect(classifyItemAcoustic("mirror")).toBe("glass_metal");
    expect(classifyItemAcoustic("rug")).toBe("soft");
    expect(classifyItemAcoustic("plant")).toBe("soft");
    expect(classifyItemAcoustic("keyboard")).toBe("tactile");
  });

  it("is a safe no-op when muted or when Web Audio is unavailable", () => {
    expect(() => unlockAudioFromGesture()).not.toThrow();
    expect(() => playTypewriterTick(true)).not.toThrow();
    expect(() => playWooshSound(true)).not.toThrow();
    expect(() => playSnapSound(true)).not.toThrow();
    expect(() => playBumpSound(true)).not.toThrow();
    expect(() => playSelectSound(false, "bookshelf", -0.2)).not.toThrow();
    expect(() => playPickupSound(false, "monitor", 0.1)).not.toThrow();
    expect(() => playDropSound(false, "walnut", 0.2, "keyboard")).not.toThrow();
    expect(() => playDropSound(false, "floor", -0.3, "bed")).not.toThrow();
    expect(() => playRotateSound(false, -0.3)).not.toThrow();
    expect(() => playLockSound(false, true, 0)).not.toThrow();
    expect(() => playLockSound(false, false, 0)).not.toThrow();
    expect(() => playDeleteSound(false, 0)).not.toThrow();
    expect(() => playModeSwitchSound(false, "blueprint")).not.toThrow();
    expect(() => playModeSwitchSound(false, "room")).not.toThrow();
    expect(() => playUiClickSound(false, "toggle_on")).not.toThrow();
    expect(() => playUiClickSound(false, "swatch")).not.toThrow();
    expect(() => playNudgeTick(false, 0)).not.toThrow();
  });
});
