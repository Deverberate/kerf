export interface AmbientTrack {
  id: "late_night_hum" | "studio_rain" | "analog_pad" | "focus_binaural";
  number: string;
  title: string;
  subtitle: string;
  vibe: string;
  accent: string;
}

export const AMBIENT_TRACKS: readonly AmbientTrack[] = [
  {
    id: "late_night_hum",
    number: "01",
    title: "Late Night Desk Hum",
    subtitle: "Warm sub chord + subtle vinyl warmth",
    vibe: "Deep Studio",
    accent: "#e58f3c",
  },
  {
    id: "studio_rain",
    number: "02",
    title: "Rain on Studio Glass",
    subtitle: "Filtered rainfall + soft low-end air",
    vibe: "Cozy Focus",
    accent: "#38bdf8",
  },
  {
    id: "analog_pad",
    number: "03",
    title: "Warm Analog Pad",
    subtitle: "Detuned fifths + slow filter sweep",
    vibe: "Synth Drift",
    accent: "#c084fc",
  },
  {
    id: "focus_binaural",
    number: "04",
    title: "Gamma Focus Drone",
    subtitle: "40 Hz harmonic pulse + breathing drone",
    vibe: "Flow State",
    accent: "#5ec79a",
  },
];

interface ActiveGraph {
  stop: () => void;
}

class AmbientSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private activeGraph: ActiveGraph | null = null;
  private currentTrackId: AmbientTrack["id"] = "late_night_hum";
  private isPlaying = false;
  private volume = 0.55;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;

    if (!this.ctx) {
      try {
        this.ctx = new Ctor();
        this.masterGain = this.ctx.createGain();
        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 64;
        this.analyser.smoothingTimeConstant = 0.82;
        this.masterGain.gain.value = 0;
        this.masterGain.connect(this.analyser);
        this.analyser.connect(this.ctx.destination);
      } catch {
        return null;
      }
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private effectiveGain(): number {
    if (!this.isPlaying || this.muted) return 0;
    return Math.max(0, Math.min(1, this.volume)) * 0.42;
  }

  private syncMasterGain() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.effectiveGain(), now, 0.14);
  }

  private buildTrackGraph(ctx: AudioContext, dest: AudioNode, trackId: AmbientTrack["id"]): ActiveGraph {
    const cleanups: Array<() => void> = [];
    const now = ctx.currentTime;

    const createNoiseBuffer = (seconds: number, pink: boolean): AudioBuffer => {
      const len = Math.floor(ctx.sampleRate * seconds);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        if (!pink) {
          data[i] = white;
        } else {
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
          b6 = white * 0.115926;
        }
      }
      return buf;
    };

    if (trackId === "late_night_hum") {
      // Warm Cmaj9 low drone + subtle filtered tape hiss
      const freqs = [65.41, 98.0, 146.83, 164.81]; // C2, G2, D3, E3
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(340, now);
      filter.Q.setValueAtTime(1.2, now);
      filter.connect(dest);

      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx === 0 ? "sine" : "triangle";
        osc.frequency.setValueAtTime(f, now);
        osc.detune.setValueAtTime((idx - 1.5) * 4.5, now);
        g.gain.setValueAtTime(idx === 0 ? 0.28 : 0.11, now);
        osc.connect(g);
        g.connect(filter);
        osc.start(now);
        cleanups.push(() => {
          try { osc.stop(); osc.disconnect(); g.disconnect(); } catch {}
        });
      });

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.setValueAtTime(0.09, now);
      lfoGain.gain.setValueAtTime(110, now);
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start(now);
      cleanups.push(() => {
        try { lfo.stop(); lfo.disconnect(); lfoGain.disconnect(); filter.disconnect(); } catch {}
      });
    } else if (trackId === "studio_rain") {
      // Filtered pink-noise rain with gentle breathing sweep
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = createNoiseBuffer(4, true);
      noiseSrc.loop = true;

      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(950, now);
      bp.Q.setValueAtTime(0.55, now);

      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(2400, now);

      const rainGain = ctx.createGain();
      rainGain.gain.setValueAtTime(0.75, now);

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.setValueAtTime(0.12, now);
      lfoGain.gain.setValueAtTime(260, now);
      lfo.connect(lfoGain);
      lfoGain.connect(bp.frequency);

      // Soft warm room sub underneath the rain
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = "sine";
      sub.frequency.setValueAtTime(73.42, now);
      subGain.gain.setValueAtTime(0.12, now);

      noiseSrc.connect(bp);
      bp.connect(lp);
      lp.connect(rainGain);
      rainGain.connect(dest);
      sub.connect(subGain);
      subGain.connect(dest);

      noiseSrc.start(now);
      lfo.start(now);
      sub.start(now);
      cleanups.push(() => {
        try {
          noiseSrc.stop(); lfo.stop(); sub.stop();
          noiseSrc.disconnect(); bp.disconnect(); lp.disconnect();
          rainGain.disconnect(); lfo.disconnect(); lfoGain.disconnect();
          sub.disconnect(); subGain.disconnect();
        } catch {}
      });
    } else if (trackId === "analog_pad") {
      // Lush detuned fifths pad with slow lowpass filter sweep
      const freqs = [110.0, 164.81, 220.0, 277.18]; // A2, E3, A3, C#4
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(480, now);
      filter.Q.setValueAtTime(2.2, now);
      filter.connect(dest);

      freqs.forEach((f, idx) => {
        const oscA = ctx.createOscillator();
        const oscB = ctx.createOscillator();
        const g = ctx.createGain();
        oscA.type = "sawtooth";
        oscB.type = "sawtooth";
        oscA.frequency.setValueAtTime(f, now);
        oscB.frequency.setValueAtTime(f, now);
        oscA.detune.setValueAtTime(-7 + idx * 1.5, now);
        oscB.detune.setValueAtTime(7 - idx * 1.5, now);
        g.gain.setValueAtTime(0.055, now);
        oscA.connect(g);
        oscB.connect(g);
        g.connect(filter);
        oscA.start(now);
        oscB.start(now);
        cleanups.push(() => {
          try { oscA.stop(); oscB.stop(); oscA.disconnect(); oscB.disconnect(); g.disconnect(); } catch {}
        });
      });

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.setValueAtTime(0.07, now);
      lfoGain.gain.setValueAtTime(280, now);
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start(now);
      cleanups.push(() => {
        try { lfo.stop(); lfo.disconnect(); lfoGain.disconnect(); filter.disconnect(); } catch {}
      });
    } else {
      // 40 Hz Gamma binaural focus drone (140 Hz + 180 Hz) + warm octave
      const oscL = ctx.createOscillator();
      const oscR = ctx.createOscillator();
      const oscBase = ctx.createOscillator();
      const g1 = ctx.createGain();
      const g2 = ctx.createGain();

      oscL.type = "sine";
      oscR.type = "sine";
      oscBase.type = "triangle";
      oscL.frequency.setValueAtTime(140, now);
      oscR.frequency.setValueAtTime(180, now);
      oscBase.frequency.setValueAtTime(70, now);

      g1.gain.setValueAtTime(0.14, now);
      g2.gain.setValueAtTime(0.18, now);

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(260, now);

      oscL.connect(g1);
      oscR.connect(g1);
      oscBase.connect(filter);
      filter.connect(g2);
      g1.connect(dest);
      g2.connect(dest);

      oscL.start(now);
      oscR.start(now);
      oscBase.start(now);
      cleanups.push(() => {
        try {
          oscL.stop(); oscR.stop(); oscBase.stop();
          oscL.disconnect(); oscR.disconnect(); oscBase.disconnect();
          g1.disconnect(); g2.disconnect(); filter.disconnect();
        } catch {}
      });
    }

    return {
      stop: () => {
        cleanups.forEach((fn) => fn());
      },
    };
  }

  play(trackId?: AmbientTrack["id"]) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    if (trackId) this.currentTrackId = trackId;

    this.activeGraph?.stop();
    this.activeGraph = this.buildTrackGraph(ctx, this.masterGain, this.currentTrackId);
    this.isPlaying = true;
    this.syncMasterGain();
  }

  pause() {
    this.isPlaying = false;
    this.syncMasterGain();
    window.setTimeout(() => {
      if (!this.isPlaying) {
        this.activeGraph?.stop();
        this.activeGraph = null;
      }
    }, 260);
  }

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    this.syncMasterGain();
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    this.syncMasterGain();
  }

  getFrequencyData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser || !this.isPlaying) return false;
    this.analyser.getByteFrequencyData(target);
    return true;
  }

  getTrackId(): AmbientTrack["id"] {
    return this.currentTrackId;
  }
}

export const ambientEngine = new AmbientSoundEngine();
