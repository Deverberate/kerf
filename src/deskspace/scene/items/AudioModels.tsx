import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

import type { DeskItem, LightingMood } from "../../core/types";
import { getRoundedBoxGeometry } from "../roundedBoxCache";
import { finishProps, MarkPlane } from "./itemHelpers";

function SpeakerUnit({
  item,
  w,
  d,
  h,
  xOffset,
}: {
  item: DeskItem;
  w: number;
  d: number;
  h: number;
  xOffset: number;
}) {
  const mat = finishProps(item.finishStyle, 0.55, 0.2);
  const footH = 0.004;
  const cabH = Math.max(0.04, h - footH);
  return (
    <group position={[xOffset, 0, 0]}>
      <mesh
        position={[0, footH + cabH / 2, 0]}
        geometry={getRoundedBoxGeometry(w, cabH, d, Math.min(w * 0.08, 0.006), 2)}
        castShadow
        receiveShadow
      >
        <meshPhysicalMaterial color={item.finishColor ?? "#181b20"} {...mat} />
      </mesh>
      <mesh position={[0, footH / 2, 0]}>
        <cylinderGeometry args={[Math.min(w, d) * 0.38, Math.min(w, d) * 0.4, footH, 16]} />
        <meshStandardMaterial color="#0b0d12" roughness={0.9} />
      </mesh>
      <mesh position={[0, h * 0.36, d / 2 + 0.001]}>
        <circleGeometry args={[Math.min(w, h) * 0.32, 24]} />
        <meshStandardMaterial color="#0d0f12" roughness={0.4} metalness={0.3} />
      </mesh>
      <mesh position={[0, h * 0.74, d / 2 + 0.001]}>
        <circleGeometry args={[Math.min(w, h) * 0.14, 20]} />
        <meshStandardMaterial color="#2b313c" roughness={0.3} metalness={0.6} />
      </mesh>
      <MarkPlane
        item={item}
        baseSize={w}
        position={[0, h * 0.12, d / 2 + 0.0015]}
        rotation={[0, 0, 0]}
      />
    </group>
  );
}

export function SpeakerModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const isPair = Boolean(item.speakerPair);
  const singleW = isPair ? (w - 0.06) / 2 : w;
  if (!isPair) return <SpeakerUnit item={item} w={singleW} d={d} h={h} xOffset={0} />;
  const offset = singleW / 2 + 0.03;
  return (
    <group>
      <SpeakerUnit item={item} w={singleW} d={d} h={h} xOffset={-offset} />
      <SpeakerUnit item={item} w={singleW} d={d} h={h} xOffset={offset} />
    </group>
  );
}

export function MicrophoneModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const baseR = Math.min(w, d) * 0.46;
  const color = item.finishColor ?? "#262c36";
  return (
    <group>
      <mesh position={[0, 0.01, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[baseR, baseR * 1.04, 0.02, 24]} />
        <meshPhysicalMaterial color={color} metalness={0.9} roughness={0.2} clearcoat={0.28} />
      </mesh>
      <mesh position={[0, h * 0.32, 0]} castShadow>
        <cylinderGeometry args={[0.008, 0.01, h * 0.55, 14]} />
        <meshPhysicalMaterial color="#3c4556" metalness={0.94} roughness={0.18} />
      </mesh>
      <mesh position={[0, h * 0.68, 0]} rotation={[0.15, 0, 0]} castShadow>
        <cylinderGeometry args={[0.024, 0.022, h * 0.36, 20]} />
        <meshPhysicalMaterial color={color} metalness={0.88} roughness={0.22} clearcoat={0.25} />
      </mesh>
      <mesh position={[0, h * 0.86, 0.01]} rotation={[0.15, 0, 0]} castShadow>
        <cylinderGeometry args={[0.024, 0.024, h * 0.18, 20]} />
        <meshPhysicalMaterial color="#586375" metalness={0.95} roughness={0.26} />
      </mesh>
    </group>
  );
}

export function MicArmModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const color = item.finishColor ?? "#2a313d";
  return (
    <group>
      <mesh position={[0, 0.018, -d * 0.4]} castShadow receiveShadow>
        <boxGeometry args={[Math.min(w, 0.07), 0.036, 0.07]} />
        <meshPhysicalMaterial color={color} metalness={0.9} roughness={0.2} clearcoat={0.25} />
      </mesh>
      <mesh position={[0, h * 0.42, -d * 0.25]} rotation={[-0.48, 0, 0]} castShadow>
        <boxGeometry args={[0.022, h * 0.72, 0.022]} />
        <meshPhysicalMaterial color={color} metalness={0.9} roughness={0.2} clearcoat={0.25} />
      </mesh>
      <mesh position={[0, h * 0.8, 0.02]} rotation={[1.18, 0, 0]} castShadow>
        <boxGeometry args={[0.018, d * 0.68, 0.018]} />
        <meshPhysicalMaterial color={color} metalness={0.92} roughness={0.18} clearcoat={0.25} />
      </mesh>
      <mesh position={[0, h * 0.66, d * 0.32]} rotation={[0.4, 0, 0]} castShadow>
        <cylinderGeometry args={[0.025, 0.025, 0.13, 18]} />
        <meshPhysicalMaterial color="#181e27" metalness={0.78} roughness={0.28} />
      </mesh>
    </group>
  );
}

export function AudioInterfaceModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  return (
    <group>
      <mesh
        position={[0, h / 2, 0]}
        geometry={getRoundedBoxGeometry(w, h, d, Math.min(h * 0.16, 0.005), 2)}
        castShadow
        receiveShadow
      >
        <meshPhysicalMaterial color={item.finishColor ?? "#2d3440"} metalness={0.78} roughness={0.28} clearcoat={0.25} />
      </mesh>
      <mesh position={[0, h / 2, d / 2 + 0.001]}>
        <planeGeometry args={[w * 0.94, h * 0.82]} />
        <meshPhysicalMaterial color="#121418" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[w * 0.26, h * 0.5, d / 2 + 0.008]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[h * 0.3, h * 0.3, 0.014, 20]} />
        <meshPhysicalMaterial color="#b4bcc8" metalness={0.92} roughness={0.2} />
      </mesh>
    </group>
  );
}

export function HeadphoneStandModel({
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
  const baseR = Math.min(w, d) * 0.45;
  const style = item.standStyle ?? "u_arch";
  const color = item.finishColor ?? "#2c333f";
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
    const hue = (clock.getElapsedTime() * 0.15) % 1;
    rgbMatsRef.current.forEach((mat, idx) => {
      if (!mat) return;
      rgbScratch.current.setHSL((hue + idx * 0.22) % 1, 0.95, 0.58);
      mat.color.copy(rgbScratch.current);
      mat.emissive.copy(rgbScratch.current);
    });
  });

  return (
    <group>
      <mesh position={[0, 0.008, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[baseR, baseR, 0.016, 24]} />
        <meshPhysicalMaterial color={color} metalness={0.85} roughness={0.26} />
      </mesh>
      <mesh position={[0, h * 0.48, 0]} castShadow>
        <cylinderGeometry args={[0.008, 0.01, h * 0.92, 14]} />
        <meshPhysicalMaterial color={color} metalness={0.88} roughness={0.22} />
      </mesh>
      {style === "u_arch" ? (
        <mesh position={[0, h * 0.92, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.025, 0.025, 0.04, 16, 1, false, 0, Math.PI]} />
          <meshPhysicalMaterial color={color} metalness={0.85} roughness={0.25} />
        </mesh>
      ) : (
        <mesh position={[0, h * 0.94, 0]} castShadow>
          <boxGeometry args={[0.06, 0.012, 0.045]} />
          <meshPhysicalMaterial color={color} metalness={0.85} roughness={0.25} />
        </mesh>
      )}
      <mesh position={[0, h * 0.86, 0]} castShadow>
        <torusGeometry args={[0.068, 0.01, 12, 24, Math.PI]} />
        <meshPhysicalMaterial color="#161920" roughness={0.5} metalness={0.2} />
      </mesh>
      <mesh position={[-0.068, h * 0.64, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.04, 0.04, 0.028, 20]} />
        <meshPhysicalMaterial color="#1c2028" roughness={0.45} metalness={0.3} />
      </mesh>
      <mesh position={[0.068, h * 0.64, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.04, 0.04, 0.028, 20]} />
        <meshPhysicalMaterial color="#1c2028" roughness={0.45} metalness={0.3} />
      </mesh>
      <group ref={rgbGroupRef} visible={rgbOn}>
        {/* Left earcup RGB ring */}
        <mesh
          position={[-0.083, h * 0.64, 0]}
          rotation={[0, Math.PI / 2, 0]}
          userData={{ skipToon: true, skipOutline: true }}
        >
          <torusGeometry args={[0.031, 0.0026, 8, 24]} />
          <meshStandardMaterial
            ref={(m) => {
              rgbMatsRef.current[0] = m;
            }}
            color="#38bdf8"
            emissive="#38bdf8"
            emissiveIntensity={rgbOn ? (isDark ? 2.4 : 1.5) : 0}
            roughness={0.25}
          />
        </mesh>
        {/* Right earcup RGB ring */}
        <mesh
          position={[0.083, h * 0.64, 0]}
          rotation={[0, Math.PI / 2, 0]}
          userData={{ skipToon: true, skipOutline: true }}
        >
          <torusGeometry args={[0.031, 0.0026, 8, 24]} />
          <meshStandardMaterial
            ref={(m) => {
              rgbMatsRef.current[1] = m;
            }}
            color="#a855f7"
            emissive="#a855f7"
            emissiveIntensity={rgbOn ? (isDark ? 2.4 : 1.5) : 0}
            roughness={0.25}
          />
        </mesh>
        {/* Stand base RGB ring */}
        <mesh
          position={[0, 0.0165, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          userData={{ skipToon: true, skipOutline: true }}
        >
          <torusGeometry args={[baseR * 0.96, 0.0024, 8, 28]} />
          <meshStandardMaterial
            ref={(m) => {
              rgbMatsRef.current[2] = m;
            }}
            color="#f43f5e"
            emissive="#f43f5e"
            emissiveIntensity={rgbOn ? (isDark ? 2.4 : 1.5) : 0}
            roughness={0.25}
          />
        </mesh>
      </group>
    </group>
  );
}
