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
  uniform int uStyle;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float sdRoundedBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
  }

  void main() {
    vec2 uv = vUv;
    vec3 base = vec3(0.024, 0.034, 0.056);
    vec3 col = base;

    if (uStyle == 0) {
      // Smooth OLED aurora mesh + anti-aliased floating glass window
      float w1 = sin(uv.x * 3.2 + uTime * 0.42) * 0.13 + cos(uv.x * 1.7 - uTime * 0.22) * 0.05;
      float w2 = cos(uv.x * 4.6 - uTime * 0.31) * 0.10 + sin(uv.x * 2.1 + uTime * 0.18) * 0.04;
      float band1 = exp(-pow((uv.y - (0.54 + w1)) * 3.6, 2.0));
      float band2 = exp(-pow((uv.y - (0.39 + w2)) * 4.2, 2.0));
      vec3 warmMix = mix(uColor, vec3(0.95, 0.56, 0.24), 0.32);
      vec3 coolMix = mix(uColor, vec3(0.28, 0.72, 0.96), 0.42);
      col += coolMix * band1 * 0.72 + warmMix * band2 * 0.46;
      col += uColor * 0.14 * smoothstep(0.0, 1.0, 1.0 - abs(uv.y - 0.5) * 1.6);

      // Anti-aliased rounded floating studio card
      float dBox = sdRoundedBox(uv - vec2(0.5, 0.49), vec2(0.34, 0.29), 0.03);
      float cardMask = 1.0 - smoothstep(-0.004, 0.004, dBox);
      float cardBorder = smoothstep(0.009, 0.002, abs(dBox));
      vec3 cardBg = mix(col * 0.52, vec3(0.055, 0.075, 0.115), 0.45);
      float headerBar = smoothstep(0.70, 0.715, uv.y) * cardMask;
      cardBg += mix(uColor, vec3(0.92, 0.65, 0.38), 0.35) * headerBar * 0.16;
      col = mix(col, cardBg, cardMask * 0.65);
      col += mix(uColor, vec3(1.0), 0.55) * cardBorder * 0.22;
    } else if (uStyle == 1) {
      // Ambient gradient drift + smooth topographic contour lines
      vec2 c1 = vec2(0.5 + sin(uTime * 0.25) * 0.28, 0.5 + cos(uTime * 0.2) * 0.22);
      vec2 c2 = vec2(0.5 - cos(uTime * 0.18) * 0.25, 0.5 - sin(uTime * 0.22) * 0.22);
      float d1 = smoothstep(0.98, 0.0, length(uv - c1));
      float d2 = smoothstep(0.92, 0.0, length(uv - c2));
      float field = (d1 - d2) * 4.5;
      float fw = max(fwidth(field), 0.02);
      float topo = 1.0 - smoothstep(0.0, fw * 1.4, abs(fract(field) - 0.5));
      col += uColor * d1 * 0.68 + (uColor * 0.6 + vec3(0.18, 0.28, 0.38)) * d2 * 0.46 + vec3(0.16) * topo;
    } else if (uStyle == 2) {
      // Smooth layered sine waves + horizon glow
      for (int i = 0; i < 5; i++) {
        float fi = float(i);
        float yOff = 0.24 + fi * 0.12 + sin(uv.x * 4.2 + uTime * (0.38 + fi * 0.08) + fi) * 0.058;
        float dist = abs(uv.y - yOff);
        float line = smoothstep(0.016, 0.002, dist);
        float halo = exp(-dist * 26.0) * 0.28;
        vec3 waveCol = mix(uColor, vec3(0.92, 0.62, 0.32), fi * 0.14);
        col += waveCol * (line * (0.45 + fi * 0.12) + halo);
      }
      col += uColor * 0.16 * (1.0 - uv.y);
    } else if (uStyle == 3) {
      // Anti-aliased grid pulse
      vec2 coord = uv * vec2(14.0, 9.0);
      vec2 fw = max(fwidth(coord), vec2(0.015));
      vec2 grid = abs(fract(coord - 0.5) - 0.5) / fw;
      float line = 1.0 - min(min(grid.x, grid.y), 1.0);
      float pulse = 0.55 + 0.45 * sin(uv.x * 4.0 + uv.y * 3.0 - uTime * 1.1);
      col += uColor * line * 0.44 * pulse + uColor * 0.10;
    } else {
      // Starfield / soft bokeh + subtle nebula
      float neb = exp(-pow(length(uv - vec2(0.46, 0.52)) * 2.1, 2.0));
      col += uColor * neb * 0.26;
      vec2 st = uv * vec2(18.0, 11.0);
      vec2 id = floor(st);
      vec2 f = fract(st) - 0.5;
      float r = hash(id);
      if (r > 0.70) {
        vec2 drift = vec2(sin(uTime * 0.35 + r * 12.0), cos(uTime * 0.28 + r * 9.0)) * 0.16;
        float d = length(f - drift);
        float glow = smoothstep(0.24, 0.02, d) * (0.55 + 0.45 * sin(uTime * 1.4 + r * 20.0));
        col += mix(uColor, vec3(1.0), 0.4) * glow * 0.78;
      }
    }

    // Subtle OLED bezel vignette + soft highlight roll-off (prevents bloom washout)
    float vig = smoothstep(0.98, 0.22, length((uv - 0.5) * vec2(1.02, 1.12)));
    col *= mix(0.82, 1.0, vig);
    col *= uBrightness;
    col = col / (1.0 + col * 0.16);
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
  canvas.width = 512;
  canvas.height = 288;
  const ctx = canvas.getContext("2d");
  if (ctx) {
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
        width={width}
        height={height}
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
  reducedMotion,
}: {
  geometry: THREE.BufferGeometry;
  position: [number, number, number];
  style: AnimatedWallpaperKind;
  colorHex: string;
  brightness: number;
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
      uStyle: { value: STYLE_INDEX[style] },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    if (!matRef.current) return;
    matRef.current.uniforms.uColor!.value.set(colorHex);
    matRef.current.uniforms.uBrightness!.value = brightness * 0.95;
    matRef.current.uniforms.uStyle!.value = STYLE_INDEX[style];
  }, [colorHex, brightness, style]);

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
  position,
  url,
  kind,
  glow,
  colorHex,
  reducedMotion,
}: {
  geometry: THREE.BufferGeometry;
  width: number;
  height: number;
  position: [number, number, number];
  url: string;
  kind: "image" | "video";
  glow: number;
  colorHex: string;
  reducedMotion: boolean;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const gl = useThree((s) => s.gl);
  const [texture, setTexture] = useState<THREE.Texture | null>(null);
  const [failed, setFailed] = useState(false);
  const lastFrameAtRef = useRef(0);
  const timerRef = useRef<number | null>(null);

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
      const onError = () => {
        if (!disposed) setFailed(true);
      };
      video.addEventListener("error", onError);
      void video.play().catch(() => {
        if (!disposed) setFailed(true);
      });
      const vTex = new THREE.VideoTexture(video);
      vTex.colorSpace = THREE.SRGBColorSpace;
      vTex.minFilter = THREE.LinearFilter;
      vTex.magFilter = THREE.LinearFilter;
      vTex.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
      setTexture(vTex);
      invalidate();
      return () => {
        disposed = true;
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
        loaded.colorSpace = THREE.SRGBColorSpace;
        loaded.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
        loaded.minFilter = THREE.LinearMipmapLinearFilter;
        loaded.magFilter = THREE.LinearFilter;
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
  }, [url, kind]);

  if (failed) {
    return (
      <AnimatedShaderScreen
        geometry={geometry}
        position={position}
        style="aurora"
        colorHex={colorHex}
        brightness={glow}
        reducedMotion={reducedMotion}
      />
    );
  }

  return (
    <mesh position={position} geometry={geometry} userData={{ skipToon: true }}>
      <meshPhysicalMaterial
        key={texture ? "media-loaded" : "media-loading"}
        color={texture ? "#10141c" : "#0b111a"}
        map={texture}
        emissiveMap={texture}
        emissive={texture ? "#ffffff" : "#0b111a"}
        emissiveIntensity={texture ? glow * 0.95 : 0.2}
        roughness={0.08}
        clearcoat={1}
        envMapIntensity={0.45}
      />
    </mesh>
  );
}
