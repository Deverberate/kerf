import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

import type { DeskItem, LightingMood } from "../../core/types";
import {
  getFabricTexture,
  getKeyboardRgbGlowTexture,
  getKeyboardTexture,
  getNotebookCoverTexture,
  getRgbGlowTexture,
} from "../proceduralTextures";
import { getRoundedBoxGeometry } from "../roundedBoxCache";
import { SurfaceGlowPlane } from "./itemHelpers";

export function KeyboardModel({
  item,
  w,
  d,
  h,
  lightingMood,
  reducedMotion = false,
  deskWidthCm = 160,
  deskDepthCm = 80,
  isLowEnd = false,
}: {
  item: DeskItem;
  w: number;
  d: number;
  h: number;
  lightingMood: LightingMood;
  reducedMotion?: boolean;
  deskWidthCm?: number;
  deskDepthCm?: number;
  isLowEnd?: boolean;
}) {
  const keyMap = useMemo(() => getKeyboardTexture("tkl"), []);
  const rgbMap = useMemo(() => getKeyboardRgbGlowTexture("tkl"), []);
  const glowTex = useMemo(() => getRgbGlowTexture(), []);
  const hasWrist = Boolean(item.wristRest);
  const bodyD = hasWrist ? Math.max(0.08, d - 0.07) : d;
  const bodyZ = hasWrist ? -0.035 : 0;
  const frameColor = item.finishColor ?? "#222832";
  const rgbOn = Boolean(item.rgbEnabled);
  const isDark = lightingMood === "late_night";

  const rgbGlowMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const rgbKeyMeshRef = useRef<THREE.Mesh>(null);
  const rgbKeyMatRef = useRef<THREE.MeshPhysicalMaterial>(null);
  const rgbEffectsGroupRef = useRef<THREE.Group>(null);
  const stripMatsRef = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const rgbMixRef = useRef(rgbOn ? 1 : 0);
  const rgbScratch = useRef(new THREE.Color());
  const rgbAccumRef = useRef(0);

  useFrame(({ clock }, delta) => {
    const target = rgbOn ? 1 : 0;
    const prevMix = rgbMixRef.current;
    const nextMix = reducedMotion
      ? target
      : THREE.MathUtils.damp(prevMix, target, 6.5, Math.min(delta, 0.05));
    const settled = Math.abs(nextMix - target) < 0.002;
    const curMix = settled ? target : nextMix;
    rgbMixRef.current = curMix;
    const active = curMix > 0.005;
    const transitioning = Math.abs(curMix - prevMix) > 0.0001 || (settled && prevMix !== target);

    if (transitioning || active) {
      if (rgbKeyMeshRef.current) rgbKeyMeshRef.current.visible = active;
      if (rgbKeyMatRef.current) {
        rgbKeyMatRef.current.opacity = curMix;
        rgbKeyMatRef.current.emissiveIntensity = (isDark ? 2.4 : 1.6) * curMix;
      }
      if (rgbEffectsGroupRef.current) rgbEffectsGroupRef.current.visible = active;
      if (rgbGlowMatRef.current) {
        rgbGlowMatRef.current.opacity = (isDark ? 0.48 : 0.22) * curMix;
      }
      const stripInt = (isDark ? 2.4 : 1.4) * curMix;
      stripMatsRef.current.forEach((mat) => {
        if (mat) mat.emissiveIntensity = stripInt;
      });
    }

    if (!active || reducedMotion) return;
    rgbAccumRef.current += delta;
    if (rgbAccumRef.current < (isLowEnd ? 0.12 : 0.06)) return;
    rgbAccumRef.current = 0;
    const hue = (clock.getElapsedTime() * 0.14) % 1;
    rgbScratch.current.setHSL(hue, 0.92, 0.6);
    if (rgbGlowMatRef.current) {
      rgbGlowMatRef.current.color.copy(rgbScratch.current);
    }
    stripMatsRef.current.forEach((mat, idx) => {
      if (!mat) return;
      const stripHue = (hue + idx * 0.22) % 1;
      rgbScratch.current.setHSL(stripHue, 0.95, 0.58);
      mat.color.copy(rgbScratch.current);
      mat.emissive.copy(rgbScratch.current);
    });
  });

  return (
    <group>
      <group position={[0, 0, bodyZ]}>
        <mesh
          position={[0, h * 0.4, 0]}
          geometry={getRoundedBoxGeometry(w, h * 0.8, bodyD, 0.003)}
          castShadow
          receiveShadow
        >
          <meshPhysicalMaterial color={frameColor} metalness={0.78} roughness={0.3} clearcoat={0.25} />
        </mesh>
        <mesh position={[0, h * 0.82, 0]} castShadow>
          <boxGeometry args={[w * 0.94, h * 0.2, bodyD * 0.86]} />
          <meshPhysicalMaterial color="#12161d" roughness={0.55} metalness={0.08} />
        </mesh>
        <mesh position={[0, h * 0.925, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[w * 0.93, bodyD * 0.84]} />
          <meshPhysicalMaterial
            map={keyMap}
            emissiveMap={keyMap}
            emissive="#ffffff"
            emissiveIntensity={isDark ? 0.16 : 0.09}
            roughness={0.44}
            metalness={0.06}
          />
        </mesh>
        <mesh
          ref={rgbKeyMeshRef}
          visible={rgbOn}
          position={[0, h * 0.9255, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          userData={{ skipToon: true, skipOutline: true }}
        >
          <planeGeometry args={[w * 0.93, bodyD * 0.84]} />
          <meshPhysicalMaterial
            ref={rgbKeyMatRef}
            map={rgbMap}
            emissiveMap={rgbMap}
            emissive="#ffffff"
            emissiveIntensity={rgbOn ? (isDark ? 2.4 : 1.6) : 0}
            transparent
            opacity={rgbOn ? 1 : 0}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-1}
            roughness={0.44}
            metalness={0.06}
          />
        </mesh>
        <group ref={rgbEffectsGroupRef} visible={rgbOn}>
          <mesh
            position={[0, h * 0.22, bodyD / 2 + 0.0008]}
            userData={{ skipToon: true, skipOutline: true }}
          >
            <boxGeometry args={[w * 0.92, 0.0032, 0.0018]} />
            <meshStandardMaterial
              ref={(m) => {
                stripMatsRef.current[0] = m;
              }}
              color="#38bdf8"
              emissive="#38bdf8"
              emissiveIntensity={rgbOn ? (isDark ? 2.4 : 1.4) : 0}
              roughness={0.25}
            />
          </mesh>
          <mesh
            position={[-w / 2 - 0.0008, h * 0.22, 0]}
            userData={{ skipToon: true, skipOutline: true }}
          >
            <boxGeometry args={[0.0018, 0.0032, bodyD * 0.88]} />
            <meshStandardMaterial
              ref={(m) => {
                stripMatsRef.current[1] = m;
              }}
              color="#a855f7"
              emissive="#a855f7"
              emissiveIntensity={rgbOn ? (isDark ? 2.4 : 1.4) : 0}
              roughness={0.25}
            />
          </mesh>
          <mesh
            position={[w / 2 + 0.0008, h * 0.22, 0]}
            userData={{ skipToon: true, skipOutline: true }}
          >
            <boxGeometry args={[0.0018, 0.0032, bodyD * 0.88]} />
            <meshStandardMaterial
              ref={(m) => {
                stripMatsRef.current[2] = m;
              }}
              color="#f43f5e"
              emissive="#f43f5e"
              emissiveIntensity={rgbOn ? (isDark ? 2.4 : 1.4) : 0}
              roughness={0.25}
            />
          </mesh>
          <SurfaceGlowPlane
            glowTex={glowTex}
            color="#38bdf8"
            opacity={rgbOn ? (isDark ? 0.48 : 0.22) : 0}
            size={[w * 1.38, bodyD * 1.55]}
            localOffset={[0, bodyZ]}
            localY={0.0018}
            itemXCm={item.xCm}
            itemZCm={item.zCm}
            itemRotDeg={item.rotationDeg}
            deskWidthCm={deskWidthCm}
            deskDepthCm={deskDepthCm}
            clipToDesk={item.placement === "on_desk"}
            materialRef={rgbGlowMatRef}
          />
        </group>
      </group>
      {hasWrist && (
        <mesh position={[0, h * 0.35, bodyD / 2 + 0.004]} castShadow receiveShadow>
          <boxGeometry args={[w, h * 0.68, 0.066]} />
          <meshPhysicalMaterial color="#1a1d24" roughness={0.85} metalness={0.04} />
        </mesh>
      )}
    </group>
  );
}

export function MouseModel({
  item,
  w,
  d,
  h,
  lightingMood = "late_night",
  reducedMotion = false,
  isLowEnd = false,
}: {
  item: DeskItem;
  w: number;
  d: number;
  h: number;
  lightingMood?: LightingMood;
  reducedMotion?: boolean;
  isLowEnd?: boolean;
}) {
  const style = item.mouseStyle ?? "ergo";
  const color = item.finishColor ?? "#1f242d";
  const accent = item.accentColor ?? "#38bdf8";
  const rgbOn = Boolean(item.rgbEnabled);
  const isDark = lightingMood === "late_night";
  const rgbGroupRef = useRef<THREE.Group>(null);
  const rgbMatsRef = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const rgbMixRef = useRef(rgbOn ? 1 : 0);
  const rgbScratch = useRef(new THREE.Color());
  const rgbAccumRef = useRef(0);

  useFrame(({ clock }, delta) => {
    const target = rgbOn ? 1 : 0;
    const prevMix = rgbMixRef.current;
    const nextMix = reducedMotion
      ? target
      : THREE.MathUtils.damp(prevMix, target, 6.5, Math.min(delta, 0.05));
    const settled = Math.abs(nextMix - target) < 0.002;
    const curMix = settled ? target : nextMix;
    rgbMixRef.current = curMix;
    const active = curMix > 0.005;
    const transitioning = Math.abs(curMix - prevMix) > 0.0001 || (settled && prevMix !== target);

    if (transitioning || active) {
      if (rgbGroupRef.current) rgbGroupRef.current.visible = active;
      const intensity = (isDark ? 2.4 : 1.5) * curMix;
      rgbMatsRef.current.forEach((mat) => {
        if (mat) mat.emissiveIntensity = intensity;
      });
    }

    if (!active || reducedMotion) return;
    rgbAccumRef.current += delta;
    if (rgbAccumRef.current < (isLowEnd ? 0.12 : 0.06)) return;
    rgbAccumRef.current = 0;
    const hue = (clock.getElapsedTime() * 0.16) % 1;
    rgbMatsRef.current.forEach((mat, idx) => {
      if (!mat) return;
      rgbScratch.current.setHSL((hue + idx * 0.18) % 1, 0.95, 0.58);
      mat.color.copy(rgbScratch.current);
      mat.emissive.copy(rgbScratch.current);
    });
  });

  const rgbIntensity = rgbOn ? (isDark ? 2.4 : 1.5) : 0;

  if (style === "gaming") {
    return (
      <group>
        {/* Base chassis + PTFE glide skates */}
        <mesh position={[0, 0.0035, 0]} scale={[w * 0.47, 0.007, d * 0.48]} receiveShadow>
          <cylinderGeometry args={[1, 1, 1, 24]} />
          <meshPhysicalMaterial color="#101318" roughness={0.55} metalness={0.22} />
        </mesh>
        {([-1, 1] as const).map((sz) => (
          <mesh key={sz} position={[0, 0.0012, sz * d * 0.36]}>
            <boxGeometry args={[w * 0.48, 0.002, d * 0.08]} />
            <meshPhysicalMaterial color="#e2e8f0" roughness={0.2} metalness={0.05} />
          </mesh>
        ))}

        {/* Symmetrical low-hump shell */}
        <mesh position={[0, h * 0.4, d * 0.04]} scale={[w * 0.47, h * 0.54, d * 0.46]} castShadow receiveShadow>
          <sphereGeometry args={[1, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
          <meshPhysicalMaterial color={color} roughness={0.34} metalness={0.14} clearcoat={0.22} />
        </mesh>

        {/* Separated left & right trigger paddles */}
        {([-1, 1] as const).map((side) => (
          <mesh
            key={side}
            position={[side * w * 0.21, h * 0.58, -d * 0.25]}
            rotation={[0.24, 0, side * -0.05]}
            geometry={getRoundedBoxGeometry(w * 0.36, h * 0.18, d * 0.38, 0.004)}
            castShadow
          >
            <meshPhysicalMaterial color={color} roughness={0.28} metalness={0.18} clearcoat={0.35} />
          </mesh>
        ))}

        {/* Center split groove */}
        <mesh position={[0, h * 0.72, -d * 0.24]} rotation={[0.24, 0, 0]}>
          <boxGeometry args={[0.0025, 0.005, d * 0.36]} />
          <meshStandardMaterial color="#090b0f" />
        </mesh>

        {/* Vented honeycomb-style recessed rear palm inlay */}
        <mesh position={[0, h * 0.73, d * 0.19]} rotation={[0.36, 0, 0]} scale={[w * 0.3, h * 0.14, d * 0.22]}>
          <sphereGeometry args={[1, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
          <meshPhysicalMaterial color="#0e1117" roughness={0.6} metalness={0.25} />
        </mesh>
        {([-1, 0, 1] as const).map((i) => (
          <mesh key={i} position={[0, h * 0.8 + (1 - Math.abs(i)) * 0.002, d * (0.13 + i * 0.05)]} rotation={[0.36, 0, 0]}>
            <boxGeometry args={[w * 0.34, 0.002, 0.003]} />
            <meshStandardMaterial color={color} roughness={0.35} metalness={0.2} />
          </mesh>
        ))}

        {/* Notched rubberized scroll wheel + DPI switch */}
        <mesh position={[0, h * 0.78, -d * 0.23]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.0065, 0.0065, 0.0075, 18]} />
          <meshPhysicalMaterial color="#1e242e" roughness={0.7} metalness={0.2} />
        </mesh>
        <mesh position={[0, h * 0.78, -d * 0.23]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.0045, 0.0045, 0.0085, 14]} />
          <meshPhysicalMaterial color="#94a3b8" metalness={0.9} roughness={0.2} />
        </mesh>
        <mesh position={[0, h * 0.86, -d * 0.08]}>
          <boxGeometry args={[0.004, 0.004, 0.009]} />
          <meshPhysicalMaterial color="#64748b" metalness={0.7} roughness={0.3} />
        </mesh>

        {/* Twin left-side thumb buttons */}
        {([-1, 1] as const).map((idx) => (
          <mesh
            key={idx}
            position={[-w * 0.45, h * 0.46, -d * 0.06 + idx * d * 0.095]}
            geometry={getRoundedBoxGeometry(0.003, 0.0055, d * 0.12, 0.001)}
          >
            <meshPhysicalMaterial color="#334155" metalness={0.5} roughness={0.3} />
          </mesh>
        ))}

        <group ref={rgbGroupRef} visible={rgbOn}>
          <mesh position={[0, h * 0.78, -d * 0.23]} rotation={[0, Math.PI / 2, 0]} userData={{ skipToon: true, skipOutline: true }}>
            <torusGeometry args={[0.0068, 0.0014, 8, 18]} />
            <meshStandardMaterial
              ref={(m) => { rgbMatsRef.current[0] = m; }}
              color="#38bdf8"
              emissive="#38bdf8"
              emissiveIntensity={rgbIntensity}
              roughness={0.25}
            />
          </mesh>
          <mesh position={[0, h * 0.84, d * 0.16]} rotation={[0.36, 0, 0]} userData={{ skipToon: true, skipOutline: true }}>
            <boxGeometry args={[w * 0.26, 0.0025, 0.006]} />
            <meshStandardMaterial
              ref={(m) => { rgbMatsRef.current[1] = m; }}
              color="#a855f7"
              emissive="#a855f7"
              emissiveIntensity={rgbIntensity}
              roughness={0.25}
            />
          </mesh>
          <mesh position={[0, 0.005, 0]} scale={[w * 0.48, 1, d * 0.49]} rotation={[Math.PI / 2, 0, 0]} userData={{ skipToon: true, skipOutline: true }}>
            <torusGeometry args={[1, 0.045, 8, 28]} />
            <meshStandardMaterial
              ref={(m) => { rgbMatsRef.current[2] = m; }}
              color="#f43f5e"
              emissive="#f43f5e"
              emissiveIntensity={rgbIntensity}
              roughness={0.25}
            />
          </mesh>
        </group>
      </group>
    );
  }

  if (style === "minimal") {
    return (
      <group>
        {/* Anodized aluminum ultra-slim wedge base */}
        <mesh position={[0, h * 0.28, 0]} scale={[w * 0.49, h * 0.36, d * 0.49]} castShadow receiveShadow>
          <cylinderGeometry args={[0.96, 1, 1, 28]} />
          <meshPhysicalMaterial color="#cbd5e1" metalness={0.86} roughness={0.24} clearcoat={0.2} />
        </mesh>
        {/* Seamless curved glass/acrylic multi-touch top shell */}
        <mesh position={[0, h * 0.42, 0]} scale={[w * 0.485, h * 0.56, d * 0.485]} castShadow receiveShadow>
          <sphereGeometry args={[1, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.48]} />
          <meshPhysicalMaterial color={color} roughness={0.08} metalness={0.12} clearcoat={0.95} clearcoatRoughness={0.06} />
        </mesh>
        {/* Subtle top micro-groove */}
        <mesh position={[0, h * 0.94, -d * 0.2]}>
          <boxGeometry args={[0.0014, 0.0015, d * 0.22]} />
          <meshStandardMaterial color="#0b0d12" transparent opacity={0.55} />
        </mesh>
        {/* Low-profile PTFE runner rails */}
        {([-1, 1] as const).map((side) => (
          <mesh key={side} position={[side * w * 0.32, 0.001, 0]}>
            <boxGeometry args={[0.004, 0.002, d * 0.64]} />
            <meshStandardMaterial color="#181c24" roughness={0.4} />
          </mesh>
        ))}

        <group ref={rgbGroupRef} visible={rgbOn}>
          <mesh position={[0, h * 0.96, -d * 0.26]} userData={{ skipToon: true, skipOutline: true }}>
            <boxGeometry args={[w * 0.28, 0.0018, 0.003]} />
            <meshStandardMaterial
              ref={(m) => { rgbMatsRef.current[0] = m; }}
              color="#38bdf8"
              emissive="#38bdf8"
              emissiveIntensity={rgbIntensity}
              roughness={0.25}
            />
          </mesh>
          <mesh position={[0, h * 0.72, d * 0.26]} rotation={[0.25, 0, 0]} userData={{ skipToon: true, skipOutline: true }}>
            <boxGeometry args={[w * 0.22, 0.0018, 0.003]} />
            <meshStandardMaterial
              ref={(m) => { rgbMatsRef.current[1] = m; }}
              color="#a855f7"
              emissive="#a855f7"
              emissiveIntensity={rgbIntensity}
              roughness={0.25}
            />
          </mesh>
          <mesh position={[0, h * 0.26, 0]} scale={[w * 0.5, 1, d * 0.5]} rotation={[Math.PI / 2, 0, 0]} userData={{ skipToon: true, skipOutline: true }}>
            <torusGeometry args={[1, 0.032, 8, 28]} />
            <meshStandardMaterial
              ref={(m) => { rgbMatsRef.current[2] = m; }}
              color="#f43f5e"
              emissive="#f43f5e"
              emissiveIntensity={rgbIntensity}
              roughness={0.25}
            />
          </mesh>
        </group>
      </group>
    );
  }

  if (style === "vertical") {
    return (
      <group>
        {/* Contoured base plate */}
        <mesh position={[0, 0.0045, 0]} scale={[w * 0.49, 0.009, d * 0.49]} receiveShadow castShadow>
          <cylinderGeometry args={[0.96, 1, 1, 24]} />
          <meshPhysicalMaterial color="#12151b" roughness={0.55} metalness={0.25} />
        </mesh>

        {/* 57-degree tilted ergonomic handshake body */}
        <group position={[0, h * 0.46, 0]} rotation={[0, 0, -0.42]}>
          <mesh scale={[w * 0.34, h * 0.48, d * 0.44]} castShadow receiveShadow>
            <sphereGeometry args={[1, 24, 18]} />
            <meshPhysicalMaterial color={color} roughness={0.36} metalness={0.14} clearcoat={0.25} />
          </mesh>

          {/* Angled right-slope click paddles */}
          {([-1, 1] as const).map((idx) => (
            <mesh
              key={idx}
              position={[w * 0.26, idx * h * 0.14, -d * 0.18]}
              rotation={[0.14, 0.12, -0.15]}
              geometry={getRoundedBoxGeometry(0.008, h * 0.22, d * 0.36, 0.003)}
              castShadow
            >
              <meshPhysicalMaterial color={color} roughness={0.3} metalness={0.18} clearcoat={0.3} />
            </mesh>
          ))}

          {/* Side-mounted knurled aluminum scroll wheel */}
          <mesh position={[w * 0.3, h * 0.01, -d * 0.24]} rotation={[0, 0, 0]} castShadow>
            <cylinderGeometry args={[0.007, 0.007, 0.0075, 18]} />
            <meshPhysicalMaterial color="#cbd5e1" metalness={0.92} roughness={0.2} />
          </mesh>

          {/* Top metallic DPI/pair button */}
          <mesh position={[0, h * 0.47, -d * 0.05]}>
            <cylinderGeometry args={[0.0055, 0.0055, 0.005, 14]} />
            <meshPhysicalMaterial color="#94a3b8" metalness={0.85} roughness={0.22} />
          </mesh>

          {/* Left thumb groove + twin side buttons */}
          <mesh position={[-w * 0.28, -h * 0.06, -d * 0.02]} scale={[0.008, h * 0.2, d * 0.24]}>
            <sphereGeometry args={[1, 12, 10]} />
            <meshPhysicalMaterial color="#11141a" roughness={0.75} metalness={0.08} />
          </mesh>
          {([-1, 1] as const).map((idx) => (
            <mesh
              key={idx}
              position={[-w * 0.31, h * 0.08, -d * 0.04 + idx * d * 0.1]}
              geometry={getRoundedBoxGeometry(0.0035, 0.007, d * 0.11, 0.001)}
            >
              <meshPhysicalMaterial color="#475569" metalness={0.6} roughness={0.3} />
            </mesh>
          ))}
        </group>

        <group ref={rgbGroupRef} visible={rgbOn}>
          <mesh position={[w * 0.12, h * 0.47, -d * 0.24]} rotation={[0, 0, -0.42]} userData={{ skipToon: true, skipOutline: true }}>
            <torusGeometry args={[0.0074, 0.0015, 8, 18]} />
            <meshStandardMaterial
              ref={(m) => { rgbMatsRef.current[0] = m; }}
              color="#38bdf8"
              emissive="#38bdf8"
              emissiveIntensity={rgbIntensity}
              roughness={0.25}
            />
          </mesh>
          <mesh position={[-w * 0.14, h * 0.68, d * 0.18]} rotation={[0.3, 0, -0.42]} userData={{ skipToon: true, skipOutline: true }}>
            <boxGeometry args={[0.004, h * 0.28, 0.004]} />
            <meshStandardMaterial
              ref={(m) => { rgbMatsRef.current[1] = m; }}
              color="#a855f7"
              emissive="#a855f7"
              emissiveIntensity={rgbIntensity}
              roughness={0.25}
            />
          </mesh>
          <mesh position={[0, 0.006, 0]} scale={[w * 0.5, 1, d * 0.5]} rotation={[Math.PI / 2, 0, 0]} userData={{ skipToon: true, skipOutline: true }}>
            <torusGeometry args={[1, 0.042, 8, 28]} />
            <meshStandardMaterial
              ref={(m) => { rgbMatsRef.current[2] = m; }}
              color="#f43f5e"
              emissive="#f43f5e"
              emissiveIntensity={rgbIntensity}
              roughness={0.25}
            />
          </mesh>
        </group>
      </group>
    );
  }

  if (style === "trackball") {
    const ballR = Math.min(w, d) * 0.175;
    const ballPos: [number, number, number] = [-w * 0.23, h * 0.5, -d * 0.08];
    return (
      <group>
        {/* Contoured tilted palm base + metallic hinge plate */}
        <mesh position={[0, 0.0045, 0]} scale={[w * 0.49, 0.009, d * 0.48]} receiveShadow>
          <cylinderGeometry args={[0.98, 1, 1, 26]} />
          <meshPhysicalMaterial color="#141820" roughness={0.55} metalness={0.35} />
        </mesh>
        <mesh position={[w * 0.04, h * 0.4, d * 0.06]} rotation={[0, 0, -0.18]} scale={[w * 0.44, h * 0.48, d * 0.45]} castShadow receiveShadow>
          <sphereGeometry args={[1, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
          <meshPhysicalMaterial color={color} roughness={0.34} metalness={0.15} clearcoat={0.25} />
        </mesh>

        {/* Left thumb shelf extension */}
        <mesh position={[-w * 0.22, h * 0.26, -d * 0.02]} scale={[w * 0.28, h * 0.26, d * 0.36]} castShadow receiveShadow>
          <sphereGeometry args={[1, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
          <meshPhysicalMaterial color="#161a22" roughness={0.65} metalness={0.1} />
        </mesh>

        {/* Machined metallic socket collar + glossy thumb trackball sphere */}
        <mesh position={ballPos} rotation={[Math.PI / 2, 0, -0.25]}>
          <torusGeometry args={[ballR * 1.03, 0.0028, 10, 24]} />
          <meshPhysicalMaterial color="#94a3b8" metalness={0.9} roughness={0.2} />
        </mesh>
        <mesh position={ballPos} castShadow>
          <sphereGeometry args={[ballR, 24, 18]} />
          <meshPhysicalMaterial color={accent} roughness={0.06} metalness={0.08} clearcoat={1} clearcoatRoughness={0.04} />
        </mesh>

        {/* Twin sculpted click paddles on right side */}
        {([-1, 1] as const).map((side) => (
          <mesh
            key={side}
            position={[w * 0.08 + side * w * 0.13, h * 0.64, -d * 0.25]}
            rotation={[0.2, 0, -0.18]}
            geometry={getRoundedBoxGeometry(w * 0.22, h * 0.14, d * 0.34, 0.003)}
            castShadow
          >
            <meshPhysicalMaterial color={color} roughness={0.28} metalness={0.18} clearcoat={0.32} />
          </mesh>
        ))}

        {/* Compact center scroll wheel + precision mode button */}
        <mesh position={[w * 0.08, h * 0.72, -d * 0.24]} rotation={[0, 0, Math.PI / 2 - 0.18]} castShadow>
          <cylinderGeometry args={[0.006, 0.006, 0.008, 16]} />
          <meshPhysicalMaterial color="#cbd5e1" metalness={0.92} roughness={0.2} />
        </mesh>
        <mesh position={[-w * 0.14, h * 0.48, -d * 0.3]}>
          <cylinderGeometry args={[0.004, 0.004, 0.004, 12]} />
          <meshPhysicalMaterial color="#64748b" metalness={0.75} roughness={0.3} />
        </mesh>

        <group ref={rgbGroupRef} visible={rgbOn}>
          <mesh position={ballPos} rotation={[Math.PI / 2, 0, -0.25]} userData={{ skipToon: true, skipOutline: true }}>
            <torusGeometry args={[ballR * 1.12, 0.0018, 8, 24]} />
            <meshStandardMaterial
              ref={(m) => { rgbMatsRef.current[0] = m; }}
              color="#38bdf8"
              emissive="#38bdf8"
              emissiveIntensity={rgbIntensity}
              roughness={0.25}
            />
          </mesh>
          <mesh position={[w * 0.08, h * 0.72, -d * 0.24]} rotation={[0, Math.PI / 2, -0.18]} userData={{ skipToon: true, skipOutline: true }}>
            <torusGeometry args={[0.0064, 0.0014, 8, 18]} />
            <meshStandardMaterial
              ref={(m) => { rgbMatsRef.current[1] = m; }}
              color="#a855f7"
              emissive="#a855f7"
              emissiveIntensity={rgbIntensity}
              roughness={0.25}
            />
          </mesh>
          <mesh position={[0, 0.006, 0]} scale={[w * 0.5, 1, d * 0.49]} rotation={[Math.PI / 2, 0, 0]} userData={{ skipToon: true, skipOutline: true }}>
            <torusGeometry args={[1, 0.042, 8, 28]} />
            <meshStandardMaterial
              ref={(m) => { rgbMatsRef.current[2] = m; }}
              color="#f43f5e"
              emissive="#f43f5e"
              emissiveIntensity={rgbIntensity}
              roughness={0.25}
            />
          </mesh>
        </group>
      </group>
    );
  }

  // Default: "ergo" (MX Master style)
  return (
    <group>
      {/* Contoured base chassis */}
      <mesh position={[0, 0.004, 0]} scale={[w * 0.48, 0.008, d * 0.48]} receiveShadow>
        <cylinderGeometry args={[1, 1, 1, 24]} />
        <meshPhysicalMaterial color="#12151b" roughness={0.6} metalness={0.2} />
      </mesh>

      {/* Flared left thumb rest shelf */}
      <mesh position={[-w * 0.34, h * 0.16, d * 0.04]} scale={[w * 0.22, h * 0.2, d * 0.34]} castShadow receiveShadow>
        <sphereGeometry args={[1, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
        <meshPhysicalMaterial color="#151922" roughness={0.72} metalness={0.08} />
      </mesh>

      {/* Sculpted asymmetric palm arch */}
      <mesh position={[w * 0.05, h * 0.42, d * 0.04]} rotation={[0, 0, -0.14]} scale={[w * 0.42, h * 0.56, d * 0.46]} castShadow receiveShadow>
        <sphereGeometry args={[1, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.6]} />
        <meshPhysicalMaterial color={color} roughness={0.32} metalness={0.18} clearcoat={0.3} />
      </mesh>

      {/* Separated sculpted click paddles */}
      {([-1, 1] as const).map((side) => (
        <mesh
          key={side}
          position={[w * 0.05 + side * w * 0.17, h * 0.65, -d * 0.24]}
          rotation={[0.22, 0, -0.12]}
          geometry={getRoundedBoxGeometry(w * 0.28, h * 0.15, d * 0.36, 0.003)}
          castShadow
        >
          <meshPhysicalMaterial color={color} roughness={0.28} metalness={0.2} clearcoat={0.35} />
        </mesh>
      ))}
      <mesh position={[w * 0.05, h * 0.76, -d * 0.23]} rotation={[0.22, 0, -0.12]}>
        <boxGeometry args={[0.0022, 0.004, d * 0.34]} />
        <meshStandardMaterial color="#0b0d11" />
      </mesh>

      {/* Machined knurled metal scroll wheel + mode-shift button */}
      <mesh position={[w * 0.05, h * 0.81, -d * 0.22]} rotation={[0, 0, Math.PI / 2 - 0.12]} castShadow>
        <cylinderGeometry args={[0.0068, 0.0068, 0.0085, 18]} />
        <meshPhysicalMaterial color="#cbd5e1" metalness={0.94} roughness={0.18} />
      </mesh>
      <mesh position={[w * 0.05, h * 0.88, -d * 0.08]} rotation={[0, 0, -0.12]}>
        <boxGeometry args={[0.0045, 0.004, 0.009]} />
        <meshPhysicalMaterial color="#94a3b8" metalness={0.8} roughness={0.25} />
      </mesh>

      {/* Horizontal anodized thumb wheel + twin side back/forward buttons */}
      <mesh position={[-w * 0.35, h * 0.44, -d * 0.05]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.0045, 0.0045, 0.015, 14]} />
        <meshPhysicalMaterial color="#cbd5e1" metalness={0.9} roughness={0.22} />
      </mesh>
      {([-1, 1] as const).map((idx) => (
        <mesh
          key={idx}
          position={[-w * 0.34, h * 0.38, d * 0.07 + idx * d * 0.07]}
          geometry={getRoundedBoxGeometry(0.003, 0.0045, d * 0.09, 0.001)}
        >
          <meshPhysicalMaterial color="#475569" metalness={0.6} roughness={0.3} />
        </mesh>
      ))}

      <group ref={rgbGroupRef} visible={rgbOn}>
        <mesh position={[w * 0.05, h * 0.81, -d * 0.22]} rotation={[0, Math.PI / 2, -0.12]} userData={{ skipToon: true, skipOutline: true }}>
          <torusGeometry args={[0.0072, 0.0014, 8, 18]} />
          <meshStandardMaterial
            ref={(m) => { rgbMatsRef.current[0] = m; }}
            color="#38bdf8"
            emissive="#38bdf8"
            emissiveIntensity={rgbIntensity}
            roughness={0.25}
          />
        </mesh>
        <mesh position={[-w * 0.36, h * 0.24, d * 0.04]} rotation={[0, 0.15, 0]} userData={{ skipToon: true, skipOutline: true }}>
          <boxGeometry args={[0.003, 0.0025, d * 0.36]} />
          <meshStandardMaterial
            ref={(m) => { rgbMatsRef.current[1] = m; }}
            color="#a855f7"
            emissive="#a855f7"
            emissiveIntensity={rgbIntensity}
            roughness={0.25}
          />
        </mesh>
        <mesh position={[0, 0.0055, 0]} scale={[w * 0.49, 1, d * 0.49]} rotation={[Math.PI / 2, 0, 0]} userData={{ skipToon: true, skipOutline: true }}>
          <torusGeometry args={[1, 0.045, 8, 28]} />
          <meshStandardMaterial
            ref={(m) => { rgbMatsRef.current[2] = m; }}
            color="#f43f5e"
            emissive="#f43f5e"
            emissiveIntensity={rgbIntensity}
            roughness={0.25}
          />
        </mesh>
      </group>
    </group>
  );
}

export function MousepadModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const fabricMap = useMemo(() => getFabricTexture(), []);
  return (
    <mesh position={[0, h / 2, 0]} receiveShadow>
      <boxGeometry args={[w, Math.max(0.003, h), d]} />
      <meshPhysicalMaterial
        color={item.finishColor ?? "#ffffff"}
        map={fabricMap}
        roughness={0.92}
        metalness={0.02}
        sheen={0.45}
        sheenRoughness={0.8}
        sheenColor="#3a4252"
      />
    </mesh>
  );
}

export function NotebookModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const coverColor = item.finishColor ?? "#2c333f";
  const coverTex = useMemo(
    () => getNotebookCoverTexture(item.noteTitle ?? "", item.noteBody ?? "", coverColor),
    [item.noteTitle, item.noteBody, coverColor],
  );
  return (
    <group>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <meshPhysicalMaterial color={coverColor} roughness={0.74} metalness={0.08} />
      </mesh>
      <mesh position={[0, h + 0.0005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w * 0.96, d * 0.96]} />
        <meshPhysicalMaterial map={coverTex} roughness={0.7} metalness={0.05} />
      </mesh>
    </group>
  );
}

export function PianoKeyboardModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const body = item.finishColor ?? "#17181c";
  const accent = item.accentColor ?? "#38bdf8";
  const keySpan = w * 0.74;
  const whiteCount = Math.max(14, Math.min(52, Math.round(keySpan / 0.0236)));
  const keyW = keySpan / whiteCount;
  const keyTopY = h * 0.55;
  const blackKeyIndices = useMemo(
    () =>
      Array.from({ length: whiteCount }, (_, i) => i).filter(
        (i) => i < whiteCount - 1 && i % 7 !== 2 && i % 7 !== 6,
      ),
    [whiteCount],
  );
  const whiteMeshRef = useRef<THREE.InstancedMesh>(null);
  const blackMeshRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    if (whiteMeshRef.current) {
      for (let i = 0; i < whiteCount; i++) {
        dummy.position.set(-keySpan / 2 + keyW * (i + 0.5), keyTopY + 0.007, d * 0.12);
        dummy.updateMatrix();
        whiteMeshRef.current.setMatrixAt(i, dummy.matrix);
      }
      whiteMeshRef.current.instanceMatrix.needsUpdate = true;
    }
    if (blackMeshRef.current) {
      blackKeyIndices.forEach((keyIdx, idx) => {
        dummy.position.set(-keySpan / 2 + keyW * (keyIdx + 1), keyTopY + 0.017, -d * 0.02);
        dummy.updateMatrix();
        blackMeshRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      blackMeshRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [whiteCount, blackKeyIndices, keySpan, keyW, keyTopY, d]);

  return (
    <group>
      {/* Cabinet */}
      <mesh position={[0, h * 0.275, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h * 0.55, d]} />
        <meshPhysicalMaterial color={body} roughness={0.42} metalness={0.18} clearcoat={0.35} />
      </mesh>
      {/* Fall board behind the keys */}
      <mesh position={[0, keyTopY + h * 0.08, -d * 0.2]} castShadow>
        <boxGeometry args={[keySpan + keyW * 2, h * 0.2, d * 0.08]} />
        <meshPhysicalMaterial color={body} roughness={0.45} metalness={0.15} clearcoat={0.3} />
      </mesh>
      {/* Cheek blocks */}
      {([-1, 1] as const).map((side) => (
        <mesh key={side} position={[side * (keySpan / 2 + keyW * 0.9), keyTopY + 0.008, d * 0.08]} castShadow>
          <boxGeometry args={[keyW * 1.6, 0.016, d * 0.66]} />
          <meshPhysicalMaterial color={body} roughness={0.45} metalness={0.15} />
        </mesh>
      ))}
      {/* White keys (instanced) */}
      <instancedMesh
        ref={whiteMeshRef}
        args={[undefined, undefined, whiteCount]}
        userData={{ skipOutline: true }}
      >
        <boxGeometry args={[keyW * 0.92, 0.014, d * 0.56]} />
        <meshPhysicalMaterial color="#f4f1ea" roughness={0.32} metalness={0.02} clearcoat={0.4} />
      </instancedMesh>
      {/* Black keys (instanced) */}
      <instancedMesh
        ref={blackMeshRef}
        args={[undefined, undefined, blackKeyIndices.length]}
        userData={{ skipOutline: true }}
      >
        <boxGeometry args={[keyW * 0.55, 0.02, d * 0.34]} />
        <meshPhysicalMaterial color="#0c0d10" roughness={0.38} metalness={0.08} clearcoat={0.3} />
      </instancedMesh>
      {/* Music rest */}
      <mesh position={[0, h * 0.82, -d * 0.32]} rotation={[-0.32, 0, 0]} castShadow>
        <boxGeometry args={[w * 0.46, h * 0.34, 0.004]} />
        <meshPhysicalMaterial color={body} roughness={0.45} metalness={0.15} />
      </mesh>
      <mesh position={[0, h * 0.68, -d * 0.27]} rotation={[-0.32, 0, 0]}>
        <boxGeometry args={[w * 0.46, 0.012, 0.02]} />
        <meshPhysicalMaterial color={body} roughness={0.45} metalness={0.15} />
      </mesh>
      {/* Side control panels: display + buttons */}
      <mesh position={[-w * 0.44, keyTopY + 0.004, d * 0.1]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w * 0.07, d * 0.3]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.55} roughness={0.3} />
      </mesh>
      {([0.16, 0.08, 0.0, -0.08] as const).map((fz, idx) => (
        <mesh key={idx} position={[w * 0.44, keyTopY + 0.005, d * fz]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.006, 0.006, 0.006, 10]} />
          <meshStandardMaterial color="#3a3f47" roughness={0.4} metalness={0.4} />
        </mesh>
      ))}
    </group>
  );
}

export function PenModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const style = item.penStyle ?? "pen";
  const bodyColor = item.finishColor ?? (style === "pencil" ? "#eab308" : "#c9a36b");
  const accentColor = item.accentColor ?? "#1f242d";
  const r = Math.max(0.0038, Math.min(w, h) * 0.36);
  const shaftLen = Math.max(0.06, d * 0.78);

  if (style === "pencil") {
    return (
      <group position={[0, r + 0.001, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[r, r, shaftLen, 6]} />
          <meshStandardMaterial color={bodyColor} roughness={0.62} metalness={0.04} />
        </mesh>
        <mesh position={[0, 0, shaftLen / 2 + d * 0.09]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[r, d * 0.18, 12]} />
          <meshStandardMaterial color="#d8b688" roughness={0.78} />
        </mesh>
        <mesh position={[0, 0, shaftLen / 2 + d * 0.155]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[r * 0.34, d * 0.055, 10]} />
          <meshStandardMaterial color="#1f232b" roughness={0.45} />
        </mesh>
        <mesh position={[0, 0, -shaftLen / 2 - 0.007]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[r * 1.03, r * 1.03, 0.014, 12]} />
          <meshPhysicalMaterial color="#c9a45c" metalness={0.85} roughness={0.28} />
        </mesh>
        <mesh position={[0, 0, -shaftLen / 2 - 0.018]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[r * 0.96, r * 0.96, 0.01, 12]} />
          <meshStandardMaterial color="#ec8f9e" roughness={0.85} />
        </mesh>
      </group>
    );
  }

  return (
    <group position={[0, r + 0.001, 0]}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[r, r, shaftLen, 14]} />
        <meshPhysicalMaterial
          color={bodyColor}
          metalness={style === "stylus" ? 0.35 : 0.78}
          roughness={style === "stylus" ? 0.55 : 0.28}
        />
      </mesh>
      <mesh position={[0, 0, shaftLen / 2 + d * 0.08]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[r, d * 0.16, 14]} />
        <meshPhysicalMaterial
          color={style === "stylus" ? "#1e242d" : "#cbd5e1"}
          metalness={style === "stylus" ? 0.3 : 0.92}
          roughness={0.22}
        />
      </mesh>
      {style === "pen" && (
        <>
          <mesh position={[0, r + 0.0012, -shaftLen * 0.22]}>
            <boxGeometry args={[0.0028, 0.002, shaftLen * 0.32]} />
            <meshPhysicalMaterial color={accentColor} metalness={0.88} roughness={0.24} />
          </mesh>
          <mesh position={[0, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[r * 1.05, r * 1.05, 0.006, 14]} />
            <meshPhysicalMaterial color={accentColor} metalness={0.9} roughness={0.22} />
          </mesh>
        </>
      )}
    </group>
  );
}
