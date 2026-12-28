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

// Monotonic wall-clock origin so animated wallpapers never reset when R3F toggles
// frameloop between "demand" and "always" during object clicks, drags, or placements.
const WALLPAPER_CLOCK_ORIGIN_MS = typeof performance !== "undefined" ? performance.now() : 0;
function getMonotonicWallpaperTime(): number {
  return 2.4 + (typeof performance !== "undefined" ? performance.now() - WALLPAPER_CLOCK_ORIGIN_MS : 0) * 0.001;
}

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

  float fbm2(vec2 p) {
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    float v = 0.66 * noise2d(p);
    p = rot * p * 2.05 + vec2(17.1, 31.7);
    v += 0.34 * noise2d(p);
    return v;
  }

  void main() {
    vec2 uv = vUv;
    float safeAspect = clamp(uAspect, 0.35, 3.5);
    vec2 p = vec2((uv.x - 0.5) * safeAspect, uv.y - 0.5);
    vec3 base = vec3(0.018, 0.026, 0.044);
    vec3 col = base;

    if (uStyle == 0) {
      // Pure OLED Aurora: flowing 2-octave FBM ribbons with clear wave drift & breathing shimmer
      float flow = fbm2(vec2(p.x * 1.25 + uTime * 0.28, p.y * 1.6 - uTime * 0.16));
      float w1 = sin(uv.x * 3.4 + uTime * 0.95 + flow * 2.2) * 0.16 + (flow - 0.5) * 0.18;
      float w2 = cos(uv.x * 4.3 - uTime * 0.78 + flow * 1.8) * 0.13 - (flow - 0.5) * 0.15;
      float d1 = (uv.y - (0.56 + w1)) * 3.1;
      float d2 = (uv.y - (0.37 + w2)) * 3.6;
      float ds = (uv.y - (0.51 + w1 * 0.75)) * 9.0;
      float shimmer = 0.85 + 0.18 * sin(uTime * 1.4 + uv.x * 5.0);
      float band1 = exp(-(d1 * d1)) * shimmer;
      float band2 = exp(-(d2 * d2)) * (1.0 + 0.16 * cos(uTime * 1.15 - uv.x * 4.2));
      float sheen = exp(-(ds * ds)) * 0.34;

      vec3 warmMix = mix(uColor, vec3(0.98, 0.55, 0.24), 0.38);
      vec3 coolMix = mix(uColor, vec3(0.24, 0.78, 0.98), 0.50);
      vec3 highlight = mix(coolMix, vec3(1.0), 0.48);
      col += coolMix * band1 * 0.86 + warmMix * band2 * 0.58 + highlight * sheen;
      col += uColor * 0.18 * smoothstep(0.0, 1.0, 1.0 - abs(uv.y - 0.5) * 1.5);
    } else if (uStyle == 1) {
      // Silk Topographic Drift: 2-octave warped noise + sub-pixel contour lines
      float n1 = fbm2(p * 1.55 + vec2(uTime * 0.045, -uTime * 0.03));
      float fieldVal = fbm2(p * 1.50 + vec2(n1 * 1.35, -n1 * 1.1 + uTime * 0.035));
      float levels = fieldVal * 10.0;
      float fw = max(fwidth(levels), 0.015);
      float iso = 1.0 - smoothstep(0.0, fw * 1.35, abs(fract(levels) - 0.5));
      float majorIso = 1.0 - smoothstep(0.0, fw * 1.6, abs(fract(levels * 0.25) - 0.5));

      vec3 deepCol = mix(base, uColor * 0.44, smoothstep(0.18, 0.78, fieldVal));
      vec3 glowCol = mix(uColor, vec3(0.95, 0.64, 0.36), n1 * 0.48);
      col = deepCol + glowCol * smoothstep(0.42, 0.90, fieldVal) * 0.58;
      col += mix(uColor, vec3(1.0), 0.45) * (iso * 0.14 + majorIso * 0.24);
    } else if (uStyle == 2) {
      // Harmonic Ribbon Waves: 5 anti-aliased ribbons + volumetric glow
      for (int i = 0; i < 5; i++) {
        float fi = float(i);
        float phase = fi * 0.85 + uTime * (0.30 + fi * 0.05);
        float wave =
          sin(p.x * 2.5 + phase) * 0.068 +
          cos(p.x * 4.6 - phase * 0.7) * 0.022;
        float yOff = -0.24 + fi * 0.12 + wave;
        float dist = abs(p.y - yOff);
        float aa = max(fwidth(dist), 0.0018);
        float core = 1.0 - smoothstep(0.0028, 0.0028 + aa * 1.5, dist);
        float halo = exp(-dist * 22.0) * 0.26;
        vec3 waveCol = mix(uColor, vec3(0.95, 0.62, 0.34), fi * 0.13);
        col += waveCol * (core * (0.58 + fi * 0.08) + halo);
      }
      col += uColor * 0.16 * (1.0 - uv.y);
    } else if (uStyle == 3) {
      // Precision Studio CAD Grid: scrolling grid + crisp expanding radar pulse + glowing nodes
      vec2 coord = p * 7.5 + vec2(0.0, uTime * 0.42);
      vec2 fw = max(fwidth(coord), vec2(0.01));
      vec2 minorGrid = abs(fract(coord * 2.0 - 0.5) - 0.5) / (fw * 2.0);
      float minorLine = 1.0 - min(min(minorGrid.x, minorGrid.y), 1.0);
      vec2 majorGrid = abs(fract(coord - 0.5) - 0.5) / fw;
      float majorLine = 1.0 - min(min(majorGrid.x, majorGrid.y), 1.0);

      float rDist = length(p);
      float wave = 0.5 + 0.5 * sin(rDist * 11.0 - uTime * 3.2);
      float crest = wave * wave * wave;
      float pulse = mix(0.42, 1.65, crest);
      float ringGlow = exp(-pow(fract(rDist * 1.9 - uTime * 0.55) - 0.5, 2.0) * 90.0) * 0.45;

      vec2 nodeFrac = abs(fract(coord + 0.5) - 0.5);
      float nodeDot = 1.0 - smoothstep(0.0016, 0.0072, dot(nodeFrac, nodeFrac));
      col += uColor * (minorLine * 0.16 + majorLine * 0.46 * pulse + nodeDot * 0.48 * pulse + ringGlow);
      col += uColor * 0.10 * exp(-rDist * 1.7);
    } else {
      // Deep-Space Nebula + 2-Layer Drifting & Twinkling Parallax Starfield
      float neb = fbm2(p * 2.2 + vec2(uTime * 0.14, -uTime * 0.08));
      vec3 nebCol = mix(uColor, vec3(0.68, 0.38, 0.92), neb * 0.48);
      col += nebCol * (neb * neb) * 0.58;

      for (int layer = 0; layer < 2; layer++) {
        float fl = float(layer);
        float scale = 14.0 + fl * 15.0;
        vec2 st = p * scale + vec2(uTime * (0.42 + fl * 0.32), uTime * (0.08 + fl * 0.06) + fl * 7.3);
        vec2 id = floor(st);
        vec2 f = fract(st) - 0.5;
        float r = hash12(id + fl * 41.7);
        if (r > 0.70) {
          vec2 jitter = vec2(hash12(id + 1.3) - 0.5, hash12(id + 9.7) - 0.5) * 0.55;
          vec2 dVec = f - jitter;
          float d2 = dot(dVec, dVec);
          float twinkle = 0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * (2.6 + fl * 1.2) + r * 31.4));
          float core = smoothstep(0.024, 0.0004, d2);
          float flare = (r > 0.90) ? exp(-abs(dVec.x) * 24.0 - abs(dVec.y) * 5.5) + exp(-abs(dVec.y) * 24.0 - abs(dVec.x) * 5.5) : 0.0;
          float starIntensity = (core + flare * 0.55) * twinkle * (1.0 - fl * 0.20);
          vec3 starCol = mix(uColor, vec3(1.0), 0.65 + 0.35 * fract(r * 13.7));
          col += starCol * starIntensity * 0.95;
        }
      }
    }

    // Subtle OLED bezel vignette + filmic highlight roll-off + dither (eliminates banding)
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

    // Fast 3-tap diagonal unsharp mask for crisp 4K clarity with 40% fewer texture fetches
    vec3 d1 = texture2D(uMap, uv + uTexelSize).rgb;
    vec3 d2 = texture2D(uMap, uv - uTexelSize).rgb;
    vec3 blur = (d1 + d2) * 0.5;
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

const IS_MOBILE_SCREEN =
  typeof window !== "undefined" &&
  (window.innerWidth < 900 ||
    (typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches) ||
    (typeof navigator !== "undefined" && /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent)));

let cachedNoSignalTexture: THREE.CanvasTexture | null = null;
function getNoSignalTexture(): THREE.CanvasTexture {
  if (cachedNoSignalTexture) return cachedNoSignalTexture;
  const scale = IS_MOBILE_SCREEN ? 1 : 2;
  const canvas = document.createElement("canvas");
  canvas.width = 512 * scale;
  canvas.height = 288 * scale;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.scale(scale, scale);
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
  tex.anisotropy = IS_MOBILE_SCREEN ? 2 : 8;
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

let _sharedScreenLastAt = 0;
let _sharedScreenTimer: number | null = null;
const SHARED_SCREEN_INTERVAL_MS = IS_MOBILE_SCREEN ? 95 : 42;

/** Consolidates all animated screen invalidate() calls onto a single synchronized ~24fps tick. */
function requestSharedScreenInvalidate(invalidate: () => void): void {
  const now = performance.now();
  const elapsed = now - _sharedScreenLastAt;
  if (elapsed >= SHARED_SCREEN_INTERVAL_MS) {
    _sharedScreenLastAt = now;
    if (_sharedScreenTimer !== null) {
      window.clearTimeout(_sharedScreenTimer);
      _sharedScreenTimer = null;
    }
    invalidate();
  } else if (_sharedScreenTimer === null) {
    _sharedScreenTimer = window.setTimeout(() => {
      _sharedScreenTimer = null;
      _sharedScreenLastAt = performance.now();
      invalidate();
    }, Math.max(1, SHARED_SCREEN_INTERVAL_MS - elapsed));
  }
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
  const uniforms = useMemo(
    () => ({
      uTime: { value: getMonotonicWallpaperTime() },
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

  useFrame(() => {
    if (!matRef.current || reducedMotion) return;
    matRef.current.uniforms.uTime!.value = getMonotonicWallpaperTime();
    requestSharedScreenInvalidate(invalidate);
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
      if (elapsed >= 42) {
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
        }, Math.max(1, 42 - elapsed));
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
