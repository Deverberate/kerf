import { useEffect, useRef } from "react";
import {
  Disc3,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";

import { cx } from "@/lib/cx";
import { AMBIENT_TRACKS, ambientEngine, type AmbientTrack } from "../core/ambientAudio";
import { unlockAudioFromGesture } from "../core/typewriterAudio";

interface AmbientSoundDrawerProps {
  open: boolean;
  panelSurface: string;
  isPlaying: boolean;
  trackId: AmbientTrack["id"];
  volume: number;
  muted: boolean;
  onTogglePlay: () => void;
  onSelectTrack: (id: AmbientTrack["id"]) => void;
  onStepTrack: (dir: -1 | 1) => void;
  onChangeVolume: (v: number) => void;
  onToggleMuted: () => void;
  onClose: () => void;
}

export function AmbientSoundDrawer({
  open,
  panelSurface,
  isPlaying,
  trackId,
  volume,
  muted,
  onTogglePlay,
  onSelectTrack,
  onStepTrack,
  onChangeVolume,
  onToggleMuted,
  onClose,
}: AmbientSoundDrawerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeTrack = AMBIENT_TRACKS.find((t) => t.id === trackId) ?? AMBIENT_TRACKS[0]!;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const bars = 24;
    const freqData = new Uint8Array(32);
    let rafId = 0;

    const renderFrame = (now: number) => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const hasLive = ambientEngine.getFrequencyData(freqData);
      const barW = (w - (bars - 1) * 3) / bars;

      for (let i = 0; i < bars; i++) {
        let level = 0.12 + 0.08 * Math.sin(now * 0.0022 + i * 0.45);
        if (hasLive && isPlaying && !muted) {
          const bin = freqData[i % freqData.length] ?? 0;
          const live = bin / 255;
          const wave = 0.22 + 0.16 * Math.sin(now * 0.004 + i * 0.55);
          level = Math.max(0.1, Math.min(1, live * 0.85 + wave * 0.45));
        }
        const barH = Math.max(4, Math.round(level * (h - 10)));
        const x = i * (barW + 3);
        const y = h - barH;

        const grad = ctx.createLinearGradient(0, y, 0, h);
        grad.addColorStop(0, activeTrack.accent);
        grad.addColorStop(1, "rgba(255,255,255,0.16)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x, y, barW, barH, 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [open, isPlaying, muted, activeTrack.accent]);

  return (
    <>
      {open && (
        <div
          onClick={onClose}
          aria-hidden="true"
          className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[2px] transition-opacity"
        />
      )}

      <aside
        aria-label="Ambient Soundstage"
        aria-hidden={!open}
        className={cx(
          panelSurface,
          "fixed inset-y-3 right-3 z-50 flex w-[min(350px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
          open ? "pointer-events-auto translate-x-0" : "pointer-events-none translate-x-[112%]",
        )}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2">
            <Disc3
              className={cx("size-4 text-[#e58f3c]", isPlaying && !muted && "animate-spin")}
              style={{ animationDuration: "5s" }}
              aria-hidden="true"
            />
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-white">
              Soundstage
            </span>
            <span
              className={cx(
                "rounded-full px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.1em]",
                isPlaying && !muted
                  ? "bg-[#5ec79a]/20 text-[#5ec79a]"
                  : "bg-white/10 text-white/50",
              )}
            >
              {isPlaying && !muted ? "Live" : muted ? "Muted" : "Standby"}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Soundstage"
            className="rounded-full p-1 text-white/60 hover:bg-white/10 hover:text-white"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        {/* Visualizer + Active Track */}
        <div className="border-b border-white/10 bg-black/30 p-4">
          <div className="rounded-xl border border-white/10 bg-[#06080d]/90 p-3">
            <canvas
              ref={canvasRef}
              width={290}
              height={72}
              className="h-[72px] w-full"
              aria-hidden="true"
            />
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-white">{activeTrack.title}</p>
                <p className="truncate font-mono text-[10px] text-white/55">{activeTrack.subtitle}</p>
              </div>
              <span
                className="shrink-0 rounded-full px-2 py-0.5 font-mono text-[9px] font-semibold uppercase"
                style={{
                  backgroundColor: `${activeTrack.accent}22`,
                  color: activeTrack.accent,
                }}
              >
                {activeTrack.vibe}
              </span>
            </div>
          </div>

          {/* Transport Controls */}
          <div className="mt-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  unlockAudioFromGesture();
                  onStepTrack(-1);
                }}
                aria-label="Previous ambient track"
                className="flex size-9 items-center justify-center rounded-full border border-white/15 bg-white/8 text-white/80 hover:bg-white/15 hover:text-white"
              >
                <SkipBack className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  unlockAudioFromGesture();
                  onTogglePlay();
                }}
                aria-label={isPlaying ? "Pause ambient sound" : "Play ambient sound"}
                className="spring-pill flex h-9 items-center gap-1.5 rounded-full bg-[#e58f3c] px-4 font-mono text-[11px] font-semibold text-[#090b0e] hover:opacity-95"
              >
                {isPlaying ? (
                  <>
                    <Pause className="size-3.5 fill-current" aria-hidden="true" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="size-3.5 fill-current" aria-hidden="true" />
                    <span>Play</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  unlockAudioFromGesture();
                  onStepTrack(1);
                }}
                aria-label="Next ambient track"
                className="flex size-9 items-center justify-center rounded-full border border-white/15 bg-white/8 text-white/80 hover:bg-white/15 hover:text-white"
              >
                <SkipForward className="size-4" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              onClick={onToggleMuted}
              aria-label={muted ? "Unmute soundstage" : "Mute soundstage"}
              className={cx(
                "flex size-9 items-center justify-center rounded-full border transition-colors",
                muted
                  ? "border-[#eb7366]/45 bg-[#eb7366]/15 text-[#eb7366]"
                  : "border-white/15 bg-white/8 text-white/80 hover:bg-white/15",
              )}
            >
              {muted ? <VolumeX className="size-4" aria-hidden="true" /> : <Volume2 className="size-4" aria-hidden="true" />}
            </button>
          </div>

          {/* Volume Slider */}
          <div className="mt-3 flex items-center gap-2.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-white/50">
              Vol
            </span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(volume * 100)}
              onChange={(e) => onChangeVolume(Number(e.target.value) / 100)}
              aria-label="Ambient volume"
              className="h-1.5 flex-1 cursor-pointer accent-[#e58f3c]"
            />
            <span className="w-8 text-right font-mono text-[10px] text-white/65">
              {Math.round(volume * 100)}%
            </span>
          </div>
        </div>

        {/* Track List */}
        <div className="flex-1 space-y-2 overflow-y-auto p-4">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/45">
            Procedural Soundscapes
          </div>
          {AMBIENT_TRACKS.map((track) => {
            const selected = track.id === trackId;
            return (
              <button
                key={track.id}
                type="button"
                onClick={() => {
                  unlockAudioFromGesture();
                  onSelectTrack(track.id);
                }}
                className={cx(
                  "flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors",
                  selected
                    ? "border-white/25 bg-white/10"
                    : "border-white/10 bg-black/25 hover:border-white/20 hover:bg-white/6",
                )}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className="flex size-7 shrink-0 items-center justify-center rounded-lg font-mono text-[10px] font-semibold"
                    style={{
                      backgroundColor: selected ? `${track.accent}28` : "rgba(255,255,255,0.06)",
                      color: selected ? track.accent : "rgba(255,255,255,0.55)",
                    }}
                  >
                    {track.number}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-white">{track.title}</p>
                    <p className="truncate text-[11px] text-white/55">{track.subtitle}</p>
                  </div>
                </div>
                {selected && isPlaying && !muted && (
                  <span
                    className="size-2 shrink-0 animate-pulse rounded-full"
                    style={{ backgroundColor: track.accent }}
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      </aside>
    </>
  );
}
