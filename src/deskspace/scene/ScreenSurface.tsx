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

  void main() {
    vec2 uv = vUv;
    vec3 base = vec3(0.03, 0.045, 0.07);
    vec3 col = base;

    if (uStyle == 0) {
      // Aurora mesh + subtle editorial workspace UI panes & horizon lines
      float w1 = sin(uv.x * 3.5 + uTime * 0.45) * 0.15;
      float w2 = cos(uv.x * 5.2 - uTime * 0.35) * 0.11;
      float band1 = exp(-pow((uv.y - (0.52 + w1)) * 4.0, 2.0));
      float band2 = exp(-pow((uv.y - (0.40 + w2)) * 4.8, 2.0));
      vec3 warmMix = mix(uColor, vec3(0.95, 0.56, 0.24), 0.36);
      float gridY = smoothstep(0.012, 0.0, abs(fract(uv.y * 5.0 + w1 * 0.35) - 0.5)) * 0.16;
      col += uColor * band1 * 0.78 + warmMix * band2 * 0.48 + mix(uColor, warmMix, uv.x) * gridY;

      // Subtle floating studio window card + top bar hint
      vec2 cardMin = vec2(0.14, 0.18);
      vec2 cardMax = vec2(0.86, 0.80);
      if (uv.x > cardMin.x && uv.x < cardMax.x && uv.y > cardMin.y && uv.y < cardMax.y) {
        col = mix(col, col * 0.55 + vec3(0.06, 0.08, 0.12), 0.42);
        if (uv.y > 0.72) {
          col += mix(uColor, vec3(0.9, 0.65, 0.35), 0.4) * 0.18;
        }
        float edge = min(min(uv.x - cardMin.x, cardMax.x - uv.x), min(uv.y - cardMin.y, cardMax.y - uv.y));
        if (edge < 0.008) col += vec3(0.22);
      }
    } else if (uStyle == 1) {
      // Ambient gradient drift + topographic contour lines
      vec2 c1 = vec2(0.5 + sin(uTime * 0.25) * 0.28, 0.5 + cos(uTime * 0.2) * 0.22);
      vec2 c2 = vec2(0.5 - cos(uTime * 0.18) * 0.25, 0.5 - sin(uTime * 0.22) * 0.22);
      float d1 = smoothstep(0.95, 0.0, length(uv - c1));
      float d2 = smoothstep(0.9, 0.0, length(uv - c2));
      float topo = smoothstep(0.04, 0.0, abs(fract((d1 - d2) * 4.5) - 0.5));
      col += uColor * d1 * 0.7 + (uColor * 0.6 + vec3(0.18, 0.28, 0.38)) * d2 * 0.48 + vec3(0.18) * topo;
    } else if (uStyle == 2) {
      // Soft sine waves + horizon glow
      for (int i = 0; i < 5; i++) {
        float fi = float(i);
        float yOff = 0.24 + fi * 0.12 + sin(uv.x * 4.5 + uTime * (0.4 + fi * 0.1) + fi) * 0.06;
        float line = smoothstep(0.022, 0.0, abs(uv.y - yOff));
        col += mix(uColor, vec3(0.92, 0.62, 0.32), fi * 0.14) * line * (0.38 + fi * 0.14);
      }
      col += uColor * 0.15 * (1.0 - uv.y);
    } else if (uStyle == 3) {
      // Grid pulse
      vec2 grid = abs(fract(uv * vec2(12.0, 8.0) - 0.5) - 0.5) / fwidth(uv * vec2(12.0, 8.0));
      float line = 1.0 - min(min(grid.x, grid.y), 1.0);
      float pulse = 0.55 + 0.45 * sin(uv.x * 4.0 + uv.y * 3.0 - uTime * 1.1);
      col += uColor * line * 0.38 * pulse + uColor * 0.08;
    } else {
      // Starfield / soft bokeh
      vec2 st = uv * vec2(18.0, 11.0);
      vec2 id = floor(st);
      vec2 f = fract(st) - 0.5;
      float r = hash(id);
      if (r > 0.72) {
        vec2 drift = vec2(sin(uTime * 0.35 + r * 12.0), cos(uTime * 0.28 + r * 9.0)) * 0.18;
        float d = length(f - drift);
        float glow = smoothstep(0.28, 0.02, d) * (0.5 + 0.5 * sin(uTime * 1.4 + r * 20.0));
        col += mix(uColor, vec3(1.0), 0.35) * glow * 0.85;
      }
    }

    gl_FragColor = vec4(col * uBrightness, 1.0);
  }
`;

function buildCurvedScreenGeometry(
  width: number,
  height: number,
  curveAmount: number,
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
  if (spanSlice) {
    const uvAttr = geo.attributes.uv;
    if (uvAttr) {
      const uSpan = spanSlice.u1 - spanSlice.u0;
      const vSpan = spanSlice.v1 - spanSlice.v0;
      for (let i = 0; i < uvAttr.count; i++) {
        const u = uvAttr.getX(i);
        const v = uvAttr.getY(i);
        uvAttr.setXY(i, spanSlice.u0 + u * uSpan, spanSlice.v0 + v * vSpan);
      }
      uvAttr.needsUpdate = true;
    }
  }
  return geo;
}

export function ScreenSurface({
  width,
  height,
  position,
  isOff,
  screenMode = "animated",
  screenPattern = "gradient",
  animatedWallpaper = "aurora",
  screenColor = "#2580c2",
  screenMediaUrl,
  screenMediaKind,
  lightingMood,
  curveAmount = 0,
  spanSlice,
}: {
  width: number;
  height: number;
  position: [number, number, number];
  isOff: boolean;
  screenMode?: ScreenModeKind;
  screenPattern?: ScreenPatternKind;
  animatedWallpaper?: AnimatedWallpaperKind;
  screenColor?: string;
  screenMediaUrl?: string;
  screenMediaKind?: "image" | "video";
  lightingMood: LightingMood;
  curveAmount?: number;
  spanSlice?: SpanSlice;
}) {
  const reducedMotion = useReducedMotion();
  const effectiveMode: ScreenModeKind = isOff ? "off" : screenMode;
  const glow =
    lightingMood === "late_night" ? 1.85 : lightingMood === "golden_hour" ? 1.45 : 1.55;
  const u0 = spanSlice?.u0;
  const u1 = spanSlice?.u1;
  const v0 = spanSlice?.v0;
  const v1 = spanSlice?.v1;
  const geometry = useMemo(
    () => buildCurvedScreenGeometry(width, height, curveAmount, spanSlice),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [width, height, curveAmount, u0, u1, v0, v1],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);

  if (effectiveMode === "off") {
    return (
      <mesh position={position} geometry={geometry}>
        <meshPhysicalMaterial color="#07090d" roughness={0.07} metalness={0.12} clearcoat={1} />
      </mesh>
    );
  }

  if (effectiveMode === "color") {
    return (
      <mesh position={position} geometry={geometry}>
        <meshPhysicalMaterial
          color={screenColor}
          emissive={screenColor}
          emissiveIntensity={glow * 1.15}
          roughness={0.08}
          clearcoat={1}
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
    <mesh position={position} geometry={geometry}>
      <meshPhysicalMaterial
        map={tex}
        emissiveMap={tex}
        emissive="#ffffff"
        emissiveIntensity={glow * 1.2}
        roughness={0.06}
        clearcoat={1}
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
      uBrightness: { value: brightness * 1.35 },
      uStyle: { value: STYLE_INDEX[style] },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    if (!matRef.current) return;
    matRef.current.uniforms.uColor!.value.set(colorHex);
    matRef.current.uniforms.uBrightness!.value = brightness * 1.35;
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
      setTexture(vTex);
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
        setTexture(loaded);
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
    <mesh position={position} geometry={geometry}>
      <meshPhysicalMaterial
        map={texture}
        emissiveMap={texture}
        emissive={texture ? "#ffffff" : "#0b111a"}
        emissiveIntensity={texture ? glow * 1.15 : 0.2}
        roughness={0.08}
        clearcoat={1}
      />
    </mesh>
  );
}
