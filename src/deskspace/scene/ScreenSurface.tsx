import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

import { useReducedMotion } from "@/lib/useReducedMotion";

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
}) {
  const reducedMotion = useReducedMotion();
  const effectiveMode: ScreenModeKind = isOff ? "off" : screenMode;
  const glow =
    lightingMood === "late_night" ? 1.85 : lightingMood === "golden_hour" ? 1.45 : 1.55;

  if (effectiveMode === "off") {
    return (
      <mesh position={position}>
        <planeGeometry args={[width, height]} />
        <meshPhysicalMaterial color="#07090d" roughness={0.07} metalness={0.12} clearcoat={1} />
      </mesh>
    );
  }

  if (effectiveMode === "color") {
    return (
      <mesh position={position}>
        <planeGeometry args={[width, height]} />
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
        width={width}
        height={height}
        position={position}
        url={screenMediaUrl}
        kind={screenMediaKind ?? "image"}
        glow={glow}
      />
    );
  }

  if (effectiveMode === "animated") {
    return (
      <AnimatedShaderScreen
        width={width}
        height={height}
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
      width={width}
      height={height}
      position={position}
      pattern={screenPattern}
      colorHex={screenColor}
      glow={glow}
    />
  );
}

function StaticPatternScreen({
  width,
  height,
  position,
  pattern,
  colorHex,
  glow,
}: {
  width: number;
  height: number;
  position: [number, number, number];
  pattern: ScreenPatternKind;
  colorHex: string;
  glow: number;
}) {
  const tex = useMemo(() => getScreenPatternTexture(pattern, colorHex), [pattern, colorHex]);
  return (
    <mesh position={position}>
      <planeGeometry args={[width, height]} />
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
  width,
  height,
  position,
  style,
  colorHex,
  brightness,
  reducedMotion,
}: {
  width: number;
  height: number;
  position: [number, number, number];
  style: AnimatedWallpaperKind;
  colorHex: string;
  brightness: number;
  reducedMotion: boolean;
}) {
  const matRef = useRef<THREE.ShaderMaterial>(null);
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

  useFrame((_, delta) => {
    if (!matRef.current || reducedMotion) return;
    matRef.current.uniforms.uTime!.value += delta;
  });

  return (
    <mesh position={position}>
      <planeGeometry args={[width, height]} />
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
  width,
  height,
  position,
  url,
  kind,
  glow,
}: {
  width: number;
  height: number;
  position: [number, number, number];
  url: string;
  kind: "image" | "video";
  glow: number;
}) {
  const [texture, setTexture] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    let disposed = false;
    if (kind === "video") {
      const video = document.createElement("video");
      video.src = url;
      video.loop = true;
      video.muted = true;
      video.playsInline = true;
      void video.play().catch(() => {});
      const vTex = new THREE.VideoTexture(video);
      vTex.colorSpace = THREE.SRGBColorSpace;
      setTexture(vTex);
      return () => {
        disposed = true;
        video.pause();
        video.src = "";
        vTex.dispose();
      };
    }

    const loader = new THREE.TextureLoader();
    loader.load(url, (loaded) => {
      if (disposed) {
        loaded.dispose();
        return;
      }
      loaded.colorSpace = THREE.SRGBColorSpace;
      setTexture(loaded);
    });
    return () => {
      disposed = true;
    };
  }, [url, kind]);

  return (
    <mesh position={position}>
      <planeGeometry args={[width, height]} />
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
