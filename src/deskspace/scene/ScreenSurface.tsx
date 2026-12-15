import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

import { useReducedMotion } from "@/lib/useReducedMotion";

import type { SpanSlice } from "../core/screenSpan";
import type {
  AnimatedWallpaperKind,
  LightingMood,
  ScreenModeKind,
  ScreenPatternKind,
} from "../core/types";
import { getScreenPatternTexture } from "./proceduralTextures";

const STYLE_INDEX: Record<AnimatedWallpaperKind, number> = {
  aurora: 0,
  drift: 1,
  waves: 2,
  grid_pulse: 3,
  starfield: 4,
};

const VERT_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAG_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uBrightness;
  uniform float uAspect;
  uniform int uStyle;
  varying vec2 vUv;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float noise2d(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash12(i);
    float b = hash12(i + vec2(1.0, 0.0));
    float c = hash12(i + vec2(0.0, 1.0));
    float d = hash12(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * noise2d(p);
      p = rot * p * 2.04 + vec2(17.1, 31.7);
      a *= 0.5;
    }
    return v;
  }

  float sdRoundedBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
  }

  void main() {
    vec2 uv = vUv;
    float safeAspect = clamp(uAspect, 0.35, 3.5);
    vec2 p = vec2((uv.x - 0.5) * safeAspect, uv.y - 0.5);
    vec3 base = vec3(0.018, 0.026, 0.044);
    vec3 col = base;

    if (uStyle == 0) {
      // 4K Studio OLED Aurora: multi-octave FBM ribbons + crisp glassmorphic window
      float flow = fbm(vec2(p.x * 1.45 + uTime * 0.06, p.y * 1.9 - uTime * 0.04));
      float w1 = sin(uv.x * 3.1 + uTime * 0.36 + flow * 2.1) * 0.14 + (flow - 0.5) * 0.18;
      float w2 = cos(uv.x * 4.3 - uTime * 0.28 + flow * 1.7) * 0.11 - (flow - 0.5) * 0.14;
      float band1 = exp(-pow((uv.y - (0.56 + w1)) * 3.4, 2.0));
      float band2 = exp(-pow((uv.y - (0.38 + w2)) * 4.0, 2.0));
      float sheen = exp(-pow((uv.y - (0.52 + w1 * 0.7)) * 11.0, 2.0)) * 0.32;

      vec3 warmMix = mix(uColor, vec3(0.98, 0.55, 0.24), 0.36);
      vec3 coolMix = mix(uColor, vec3(0.24, 0.78, 0.98), 0.48);
      vec3 highlight = mix(coolMix, vec3(1.0), 0.45);
      col += coolMix * band1 * 0.78 + warmMix * band2 * 0.52 + highlight * sheen;
      col += uColor * 0.14 * smoothstep(0.0, 1.0, 1.0 - abs(uv.y - 0.5) * 1.5);

      // Aspect-correct crisp floating glass card
      vec2 cardHalf = vec2(min(0.36 * safeAspect, 0.46), 0.28);
      float dBox = sdRoundedBox(p - vec2(0.0, -0.01), cardHalf, 0.032);
      float aa = max(fwidth(dBox), 0.0018);
      float cardMask = 1.0 - smoothstep(-aa, aa, dBox);
      float cardBorder = 1.0 - smoothstep(0.0, aa * 2.2, abs(dBox));
      vec3 cardBg = mix(col * 0.58, vec3(0.045, 0.064, 0.102), 0.52);
      float headerBar = smoothstep(cardHalf.y - 0.085, cardHalf.y - 0.078, p.y + 0.01) * cardMask;
      cardBg += mix(uColor, vec3(0.95, 0.68, 0.40), 0.35) * headerBar * 0.18;
      col = mix(col, cardBg, cardMask * 0.68);
      col += mix(uColor, vec3(1.0), 0.62) * cardBorder * 0.28;
    } else if (uStyle == 1) {
      // 4K Silk Topographic Drift: domain-warped FBM + sub-pixel contour lines
      vec2 q = vec2(
        fbm(p * 1.8 + vec2(uTime * 0.05, -uTime * 0.03)),
        fbm(p * 1.8 + vec2(5.2 - uTime * 0.04, 1.3 + uTime * 0.05))
      );
      float fieldVal = fbm(p * 1.65 + q * 1.55);
      float levels = fieldVal * 11.0;
      float fw = max(fwidth(levels), 0.015);
      float iso = 1.0 - smoothstep(0.0, fw * 1.35, abs(fract(levels) - 0.5));
      float majorIso = 1.0 - smoothstep(0.0, fw * 1.6, abs(fract(levels * 0.25) - 0.5));

      vec3 deepCol = mix(base, uColor * 0.42, smoothstep(0.18, 0.78, fieldVal));
      vec3 glowCol = mix(uColor, vec3(0.95, 0.64, 0.36), q.x * 0.45);
      col = deepCol + glowCol * smoothstep(0.45, 0.92, fieldVal) * 0.58;
      col += mix(uColor, vec3(1.0), 0.45) * (iso * 0.14 + majorIso * 0.24);
    } else if (uStyle == 2) {
      // 4K Harmonic Ribbon Waves: 7 anti-aliased ribbons + volumetric glow
      for (int i = 0; i < 7; i++) {
        float fi = float(i);
        float phase = fi * 0.72 + uTime * (0.28 + fi * 0.045);
        float wave =
          sin(p.x * 2.5 + phase) * 0.065 +
          cos(p.x * 4.8 - phase * 0.7) * 0.022;
        float yOff = -0.27 + fi * 0.09 + wave;
        float dist = abs(p.y - yOff);
        float aa = max(fwidth(dist), 0.0018);
        float core = 1.0 - smoothstep(0.0025, 0.0025 + aa * 1.5, dist);
        float halo = exp(-dist * 24.0) * 0.24;
        vec3 waveCol = mix(uColor, vec3(0.95, 0.62, 0.34), fi / 6.0 * 0.52);
        col += waveCol * (core * (0.55 + fi * 0.07) + halo);
      }
      col += uColor * 0.16 * (1.0 - uv.y);
    } else if (uStyle == 3) {
      // 4K Precision Studio CAD Grid: major + minor lines + radial pulse + node sparkles
      vec2 coord = p * 7.5;
      vec2 fw = max(fwidth(coord), vec2(0.01));
      vec2 minorGrid = abs(fract(coord * 2.0 - 0.5) - 0.5) / (fw * 2.0);
      float minorLine = 1.0 - min(min(minorGrid.x, minorGrid.y), 1.0);
      vec2 majorGrid = abs(fract(coord - 0.5) - 0.5) / fw;
      float majorLine = 1.0 - min(min(majorGrid.x, majorGrid.y), 1.0);

      float rDist = length(p);
      float wave = 0.5 + 0.5 * sin(rDist * 9.0 - uTime * 1.6);
      float pulse = mix(0.45, 1.15, pow(wave, 2.0));

      vec2 nodeFrac = abs(fract(coord + 0.5) - 0.5);
      float nodeDot = 1.0 - smoothstep(0.04, 0.08, length(nodeFrac));
      col += uColor * (minorLine * 0.14 + majorLine * 0.42 * pulse + nodeDot * 0.35 * pulse);
      col += uColor * 0.09 * exp(-rDist * 1.8);
    } else {
      // 4K Deep-Space Nebula + 3-Layer Parallax Starfield
      float neb1 = fbm(p * 2.2 + vec2(uTime * 0.015, 0.0));
      float neb2 = fbm(p * 3.6 - vec2(0.0, uTime * 0.012));
      vec3 nebCol = mix(uColor, vec3(0.68, 0.38, 0.92), neb2 * 0.45);
      col += nebCol * pow(neb1, 1.7) * 0.52;

      for (int layer = 0; layer < 3; layer++) {
        float fl = float(layer);
        float scale = 14.0 + fl * 13.0;
        vec2 st = p * scale + vec2(uTime * (0.04 + fl * 0.025), fl * 7.3);
        vec2 id = floor(st);
        vec2 f = fract(st) - 0.5;
        float r = hash12(id + fl * 41.7);
        if (r > 0.72) {
          vec2 jitter = vec2(hash12(id + 1.3) - 0.5, hash12(id + 9.7) - 0.5) * 0.55;
          vec2 dVec = f - jitter;
          float d = length(dVec);
          float twinkle = 0.65 + 0.35 * sin(uTime * (1.2 + fl * 0.5) + r * 31.4);
          float core = smoothstep(0.14, 0.015, d);
          float flare = exp(-abs(dVec.x) * 28.0) * exp(-abs(dVec.y) * 6.0)
                      + exp(-abs(dVec.y) * 28.0) * exp(-abs(dVec.x) * 6.0);
          float starIntensity = (core + flare * (r > 0.91 ? 0.45 : 0.0)) * twinkle * (1.0 - fl * 0.22);
          vec3 starCol = mix(uColor, vec3(1.0), 0.65 + 0.35 * fract(r * 13.7));
          col += starCol * starIntensity * 0.85;
        }
      }
    }

    // Subtle OLED bezel vignette + filmic highlight roll-off + 8-bit blue-noise-style dither (eliminates banding)
    float vig = smoothstep(0.98, 0.22, length((uv - 0.5) * vec2(1.02, 1.12)));
    col *= mix(0.84, 1.0, vig);
    col *= uBrightness;
    col = col / (1.0 + col * 0.14);
    float dither = (hash12(gl_FragCoord.xy + fract(uTime)) - 0.5) / 255.0;
    col = max(vec3(0.0), col + dither);
    gl_FragColor = vec4(col, 1.0);
  }
`;

const LOCAL_MEDIA_FRAG_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec2 uTexelSize;
  uniform float uScreenAspect;
  uniform float uMediaAspect;
  uniform float uBrightness;
  varying vec2 vUv;

  vec2 computeCoverUv(vec2 uv, float screenAsp, float mediaAsp) {
    vec2 centered = uv - 0.5;
    if (screenAsp > mediaAsp) {
      // Screen is wider than media: crop top/bottom cleanly
      centered.y *= mediaAsp / max(0.01, screenAsp);
    } else {
      // Screen is taller than media (e.g. Portrait monitor): crop left/right cleanly
      centered.x *= screenAsp / max(0.01, mediaAsp);
    }
    return centered + 0.5;
  }

  void main() {
    vec2 uv = computeCoverUv(vUv, uScreenAspect, uMediaAspect);
    vec3 center = texture2D(uMap, uv).rgb;

    // Subtle adaptive 5-tap unsharp mask for crisp 4K clarity on lower-res uploads
    vec3 n = texture2D(uMap, uv + vec2(0.0, uTexelSize.y)).rgb;
    vec3 s = texture2D(uMap, uv - vec2(0.0, uTexelSize.y)).rgb;
    vec3 e = texture2D(uMap, uv + vec2(uTexelSize.x, 0.0)).rgb;
    vec3 w = texture2D(uMap, uv - vec2(uTexelSize.x, 0.0)).rgb;
    vec3 blur = (n + s + e + w) * 0.25;
    vec3 detail = center - blur;
    vec3 col = clamp(center + detail * 0.34, 0.0, 1.0);

    // Adaptive OLED S-curve contrast + subtle vibrance boost
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    vec3 chroma = col - vec3(luma);
    float satBoost = mix(1.16, 1.04, smoothstep(0.25, 0.85, luma));
    col = clamp(vec3(luma) + chroma * satBoost, 0.0, 1.0);
    col = mix(col, smoothstep(0.02, 0.98, col), 0.16);

    // Subtle OLED bezel vignette + brightness scaling + highlight roll-off
    float vig = smoothstep(0.98, 0.22, length((vUv - 0.5) * vec2(1.02, 1.12)));
    col *= mix(0.86, 1.0, vig);
    col *= uBrightness;
    col = col / (1.0 + col * 0.14);
    gl_FragColor = vec4(col, 1.0);
  }
`;

function buildCurvedScreenGeometry(
  width: number,
  height: number,
  curveAmount: number,
  portrait: boolean,
  spanSlice?: SpanSlice,
): THREE.PlaneGeometry {
  const segs = curveAmount > 0.5 ? 24 : 1;
  const geo = new THREE.PlaneGeometry(width, height, segs, 1);
  if (curveAmount > 0.5) {
    const curveRad = (Math.min(100, Math.max(0, curveAmount)) / 100) * 0.52;
    const radius = width / curveRad;
    const pos = geo.attributes.position;
    if (pos) {
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const angle = x / radius;
        pos.setX(i, radius * Math.sin(angle));
        pos.setZ(i, radius * (1 - Math.cos(angle)));
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals();
    }
  }
  const uvAttr = geo.attributes.uv;
  if (uvAttr && (portrait || spanSlice)) {
    const uSpan = spanSlice ? spanSlice.u1 - spanSlice.u0 : 1;
    const vSpan = spanSlice ? spanSlice.v1 - spanSlice.v0 : 1;
    const u0 = spanSlice ? spanSlice.u0 : 0;
    const v0 = spanSlice ? spanSlice.v0 : 0;
    for (let i = 0; i < uvAttr.count; i++) {
      const rawU = uvAttr.getX(i);
      const rawV = uvAttr.getY(i);
      // Counter-rotate UVs for +90deg Z-rotated portrait monitors so wallpapers stay upright
      const u = portrait ? 1 - rawV : rawU;
      const v = portrait ? rawU : rawV;
      uvAttr.setXY(i, u0 + u * uSpan, v0 + v * vSpan);
    }
    uvAttr.needsUpdate = true;
  }
  return geo;
}

let cachedNoSignalTexture: THREE.CanvasTexture | null = null;
function getNoSignalTexture(): THREE.CanvasTexture {
  if (cachedNoSignalTexture) return cachedNoSignalTexture;
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 576;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.scale(2, 2);
    ctx.fillStyle = "#080b11";
    ctx.fillRect(0, 0, 512, 288);

    // Centered floating OSD standby card
    const x = 136;
    const y = 94;
    const w = 240;
    const h = 100;
    ctx.fillStyle = "rgba(18, 24, 34, 0.94)";
    ctx.strokeStyle = "rgba(229, 143, 60, 0.72)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();

    // Amber status dot
    ctx.fillStyle = "#e58f3c";
    ctx.beginPath();
    ctx.arc(x + 24, y + 32, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#f4f6fa";
    ctx.font = "600 18px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textBaseline = "middle";
    ctx.fillText("NO SIGNAL", x + 38, y + 32);

    ctx.fillStyle = "rgba(255, 255, 255, 0.62)";
    ctx.font = "500 12px ui-sans-serif, system-ui, sans-serif";
    ctx.fillText("Add PC, Laptop, or Console", x + 22, y + 66);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  cachedNoSignalTexture = tex;
  return tex;
}

export function ScreenSurface({
  width,
  height,
  position,
  isOff,
  noSignal = false,
  screenMode = "animated",
  screenPattern = "gradient",
  animatedWallpaper = "aurora",
  screenColor = "#2580c2",
  screenBrightness = 1.25,
  screenMediaUrl,
  screenMediaKind,
  lightingMood,
  curveAmount = 0,
  portrait = false,
  spanSlice,
}: {
  width: number;
  height: number;
  position: [number, number, number];
  isOff: boolean;
  noSignal?: boolean;
  screenMode?: ScreenModeKind;
  screenPattern?: ScreenPatternKind;
  animatedWallpaper?: AnimatedWallpaperKind;
  screenColor?: string;
  screenBrightness?: number;
  screenMediaUrl?: string;
  screenMediaKind?: "image" | "video";
  lightingMood: LightingMood;
  curveAmount?: number;
  portrait?: boolean;
  spanSlice?: SpanSlice;
}) {
  const reducedMotion = useReducedMotion();
  const effectiveMode: ScreenModeKind = isOff ? "off" : screenMode;
  const baseGlow =
    lightingMood === "late_night" ? 1.85 : lightingMood === "golden_hour" ? 1.45 : 1.55;
  const brightnessScale = Math.min(2.4, Math.max(0.2, screenBrightness));
  const glow = baseGlow * brightnessScale;
  const effectiveAspect = portrait
    ? height / Math.max(0.01, width)
    : width / Math.max(0.01, height);
  const u0 = spanSlice?.u0;
  const u1 = spanSlice?.u1;
  const v0 = spanSlice?.v0;
  const v1 = spanSlice?.v1;
  const geometry = useMemo(
    () => buildCurvedScreenGeometry(width, height, curveAmount, portrait, spanSlice),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [width, height, curveAmount, portrait, u0, u1, v0, v1],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);

  if (noSignal) {
    const osdTex = getNoSignalTexture();
    return (
      <mesh position={position} geometry={geometry} userData={{ skipToon: true }}>
        <meshPhysicalMaterial
          color="#0b0e14"
          map={osdTex}
          emissiveMap={osdTex}
          emissive="#ffffff"
          emissiveIntensity={0.95}
          roughness={0.07}
          metalness={0.12}
          clearcoat={1}
          envMapIntensity={0.5}
        />
      </mesh>
    );
  }

  if (effectiveMode === "off") {
    return (
      <mesh position={position} geometry={geometry} userData={{ skipToon: true }}>
        <meshPhysicalMaterial color="#07090d" roughness={0.07} metalness={0.12} clearcoat={1} envMapIntensity={0.5} />
      </mesh>
    );
  }

  if (effectiveMode === "color") {
    return (
      <mesh position={position} geometry={geometry} userData={{ skipToon: true }}>
        <meshPhysicalMaterial
          color="#10141c"
          emissive={screenColor}
          emissiveIntensity={glow * 0.88}
          roughness={0.08}
          clearcoat={1}
          envMapIntensity={0.45}
        />
      </mesh>
    );
  }

  if (effectiveMode === "local" && screenMediaUrl) {
    return (
      <LocalMediaScreen
        geometry={geometry}
        screenAspect={effectiveAspect}
        position={position}
        url={screenMediaUrl}
        kind={screenMediaKind ?? "image"}
        glow={glow}
        colorHex={screenColor}
        reducedMotion={reducedMotion}
      />
    );
  }

  if (effectiveMode === "animated") {
    return (
      <AnimatedShaderScreen
        geometry={geometry}
        position={position}
        style={animatedWallpaper}
        colorHex={screenColor}
        brightness={glow}
        aspect={effectiveAspect}
        reducedMotion={reducedMotion}
      />
    );
  }

  return (
    <StaticPatternScreen
      geometry={geometry}
      position={position}
      pattern={screenPattern}
      colorHex={screenColor}
      glow={glow}
    />
  );
}

function StaticPatternScreen({
  geometry,
  position,
  pattern,
  colorHex,
  glow,
}: {
  geometry: THREE.BufferGeometry;
  position: [number, number, number];
  pattern: ScreenPatternKind;
  colorHex: string;
  glow: number;
}) {
  const tex = useMemo(() => getScreenPatternTexture(pattern, colorHex), [pattern, colorHex]);
  return (
    <mesh position={position} geometry={geometry} userData={{ skipToon: true }}>
      <meshPhysicalMaterial
        color="#10141c"
        map={tex}
        emissiveMap={tex}
        emissive="#ffffff"
        emissiveIntensity={glow * 0.95}
        roughness={0.06}
        clearcoat={1}
        envMapIntensity={0.45}
      />
    </mesh>
  );
}

function AnimatedShaderScreen({
  geometry,
  position,
  style,
  colorHex,
  brightness,
  aspect,
  reducedMotion,
}: {
  geometry: THREE.BufferGeometry;
  position: [number, number, number];
  style: AnimatedWallpaperKind;
  colorHex: string;
  brightness: number;
  aspect: number;
  reducedMotion: boolean;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const lastFrameAtRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const uniforms = useMemo(
    () => ({
      uTime: { value: 2.4 },
      uColor: { value: new THREE.Color(colorHex) },
      uBrightness: { value: brightness * 0.95 },
      uAspect: { value: aspect },
      uStyle: { value: STYLE_INDEX[style] },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    if (!matRef.current) return;
    matRef.current.uniforms.uColor!.value.set(colorHex);
    matRef.current.uniforms.uBrightness!.value = brightness * 0.95;
    matRef.current.uniforms.uAspect!.value = aspect;
    matRef.current.uniforms.uStyle!.value = STYLE_INDEX[style];
    invalidate();
  }, [colorHex, brightness, aspect, style, invalidate]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  useFrame(({ clock }) => {
    if (!matRef.current || reducedMotion) return;
    matRef.current.uniforms.uTime!.value = 2.4 + clock.getElapsedTime();
    const now = performance.now();
    const elapsed = now - lastFrameAtRef.current;
    if (elapsed >= 32) {
      lastFrameAtRef.current = now;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      invalidate();
    } else if (timerRef.current === null) {
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        lastFrameAtRef.current = performance.now();
        invalidate();
      }, Math.max(1, 32 - elapsed));
    }
  });

  return (
    <mesh position={position} geometry={geometry}>
      <shaderMaterial
        ref={matRef}
        vertexShader={VERT_SHADER}
        fragmentShader={FRAG_SHADER}
        uniforms={uniforms}
        toneMapped={false}
      />
    </mesh>
  );
}

function LocalMediaScreen({
  geometry,
  screenAspect,
  position,
  url,
  kind,
  glow,
  colorHex,
  reducedMotion,
}: {
  geometry: THREE.BufferGeometry;
  screenAspect: number;
  position: [number, number, number];
  url: string;
  kind: "image" | "video";
  glow: number;
  colorHex: string;
  reducedMotion: boolean;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const gl = useThree((s) => s.gl);
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const [texture, setTexture] = useState<THREE.Texture | null>(null);
  const [mediaSize, setMediaSize] = useState<{ w: number; h: number }>({ w: 1920, h: 1080 });
  const [failed, setFailed] = useState(false);
  const lastFrameAtRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  const uniforms = useMemo(
    () => ({
      uMap: { value: null as THREE.Texture | null },
      uTexelSize: { value: new THREE.Vector2(1 / 1920, 1 / 1080) },
      uScreenAspect: { value: screenAspect },
      uMediaAspect: { value: 16 / 9 },
      uBrightness: { value: glow * 0.88 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    if (!matRef.current) return;
    matRef.current.uniforms.uMap!.value = texture;
    matRef.current.uniforms.uTexelSize!.value.set(
      1 / Math.max(1, mediaSize.w),
      1 / Math.max(1, mediaSize.h),
    );
    matRef.current.uniforms.uScreenAspect!.value = screenAspect;
    matRef.current.uniforms.uMediaAspect!.value = mediaSize.w / Math.max(1, mediaSize.h);
    matRef.current.uniforms.uBrightness!.value = glow * 0.88;
    invalidate();
  }, [texture, mediaSize, screenAspect, glow, invalidate]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  useFrame(() => {
    if (kind === "video" && !reducedMotion && !failed) {
      const now = performance.now();
      const elapsed = now - lastFrameAtRef.current;
      if (elapsed >= 32) {
        lastFrameAtRef.current = now;
        if (timerRef.current !== null) {
          window.clearTimeout(timerRef.current);
          timerRef.current = null;
        }
        invalidate();
      } else if (timerRef.current === null) {
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null;
          lastFrameAtRef.current = performance.now();
          invalidate();
        }, Math.max(1, 32 - elapsed));
      }
    }
  });

  useEffect(() => {
    let disposed = false;
    setFailed(false);
    setTexture(null);

    if (kind === "video") {
      const video = document.createElement("video");
      video.src = url;
      video.loop = true;
      video.muted = true;
      video.playsInline = true;
      const onLoadedMeta = () => {
        if (!disposed && video.videoWidth > 0 && video.videoHeight > 0) {
          setMediaSize({ w: video.videoWidth, h: video.videoHeight });
        }
      };
      const onError = () => {
        if (!disposed) setFailed(true);
      };
      video.addEventListener("loadedmetadata", onLoadedMeta);
      video.addEventListener("error", onError);
      void video.play().catch(() => {
        if (!disposed) setFailed(true);
      });
      const vTex = new THREE.VideoTexture(video);
      vTex.colorSpace = THREE.SRGBColorSpace;
      vTex.minFilter = THREE.LinearFilter;
      vTex.magFilter = THREE.LinearFilter;
      vTex.anisotropy = Math.min(16, gl.capabilities.getMaxAnisotropy());
      setTexture(vTex);
      invalidate();
      return () => {
        disposed = true;
        video.removeEventListener("loadedmetadata", onLoadedMeta);
        video.removeEventListener("error", onError);
        video.pause();
        video.src = "";
        vTex.dispose();
      };
    }

    const loader = new THREE.TextureLoader();
    loader.load(
      url,
      (loaded) => {
        if (disposed) {
          loaded.dispose();
          return;
        }
        const img = loaded.image as { width?: number; height?: number } | undefined;
        if (img?.width && img?.height) {
          setMediaSize({ w: img.width, h: img.height });
        }
        loaded.colorSpace = THREE.SRGBColorSpace;
        loaded.anisotropy = Math.min(16, gl.capabilities.getMaxAnisotropy());
        loaded.minFilter = THREE.LinearMipmapLinearFilter;
        loaded.magFilter = THREE.LinearFilter;
        loaded.generateMipmaps = true;
        loaded.needsUpdate = true;
        setTexture(loaded);
        invalidate();
      },
      undefined,
      () => {
        if (!disposed) setFailed(true);
      },
    );
    return () => {
      disposed = true;
    };
  }, [url, kind, gl, invalidate]);

  if (failed) {
    return (
      <AnimatedShaderScreen
        geometry={geometry}
        position={position}
        style="aurora"
        colorHex={colorHex}
        brightness={glow}
        aspect={screenAspect}
        reducedMotion={reducedMotion}
      />
    );
  }

  if (!texture) {
    return (
      <mesh position={position} geometry={geometry} userData={{ skipToon: true }}>
        <meshPhysicalMaterial
          color="#0b111a"
          emissive="#0b111a"
          emissiveIntensity={0.2}
          roughness={0.08}
          clearcoat={1}
          envMapIntensity={0.45}
        />
      </mesh>
    );
  }

  return (
    <mesh position={position} geometry={geometry} userData={{ skipToon: true }}>
      <shaderMaterial
        ref={matRef}
        vertexShader={VERT_SHADER}
        fragmentShader={LOCAL_MEDIA_FRAG_SHADER}
        uniforms={uniforms}
        toneMapped={false}
      />
    </mesh>
  );
}
