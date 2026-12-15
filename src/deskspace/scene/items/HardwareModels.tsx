import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

import type { DeskItem } from "../../core/types";
import { getRgbGlowTexture } from "../proceduralTextures";
import { getRoundedBoxGeometry } from "../roundedBoxCache";
import { CM_TO_M, finishProps, MarkPlane, SurfaceGlowPlane, WirelessDongle } from "./itemHelpers";

export function ConsoleModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const mat = finishProps(item.finishStyle, 0.4, 0.28);
  const bodyColor = item.finishColor ?? "#1e222b";
  const accent = item.accentColor ?? "#34d399";
  const ventStyle = item.ventStyle ?? "slots";
  const footH = Math.min(0.004, h * 0.06);
  const bodyH = h - footH;
  const bodyGeo = useMemo(
    () => getRoundedBoxGeometry(w, bodyH, d, Math.min(h * 0.18, 0.006), 2),
    [w, bodyH, d, h],
  );
  const faceplateGeo = useMemo(
    () => getRoundedBoxGeometry(w * 0.94, bodyH * 0.78, 0.004, 0.0015, 2),
    [w, bodyH],
  );

  return (
    <group>
      {/* Anti-vibration rubber feet */}
      {(
        [
          [-w * 0.38, -d * 0.36],
          [w * 0.38, -d * 0.36],
          [-w * 0.38, d * 0.36],
          [w * 0.38, d * 0.36],
        ] as const
      ).map(([fx, fz], idx) => (
        <mesh key={idx} position={[fx, footH / 2, fz]} castShadow>
          <cylinderGeometry args={[0.009, 0.011, footH, 12]} />
          <meshStandardMaterial color="#0b0d12" roughness={0.85} metalness={0.05} />
        </mesh>
      ))}
      {/* Main rounded chassis */}
      <mesh position={[0, footH + bodyH / 2, 0]} geometry={bodyGeo} castShadow receiveShadow>
        <meshPhysicalMaterial color={bodyColor} {...mat} />
      </mesh>
      {/* Recessed front fascia */}
      <mesh position={[0, footH + bodyH / 2, d / 2 - 0.0005]} geometry={faceplateGeo}>
        <meshPhysicalMaterial color="#12161f" roughness={0.5} metalness={0.35} />
      </mesh>
      {/* Optical / I/O recessed slot */}
      <mesh position={[-w * 0.14, footH + bodyH * 0.32, d / 2 + 0.002]}>
        <boxGeometry args={[w * 0.34, 0.0028, 0.0015]} />
        <meshStandardMaterial color="#06080c" roughness={0.9} />
      </mesh>
      {ventStyle === "slots" &&
        [-0.28, -0.14, 0, 0.14, 0.28].map((frac, idx) => (
          <mesh key={idx} position={[w * frac, h + 0.0004, 0]}>
            <boxGeometry args={[w * 0.055, 0.001, d * 0.68]} />
            <meshStandardMaterial color="#0b0d12" roughness={0.85} />
          </mesh>
        ))}
      {ventStyle === "dots" &&
        [-0.24, 0, 0.24].map((xf) =>
          [-0.2, 0, 0.2].map((zf) => (
            <mesh key={`${xf}-${zf}`} position={[w * xf, h + 0.0006, d * zf]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[Math.min(w, d) * 0.055, 12]} />
              <meshStandardMaterial color="#0b0d12" />
            </mesh>
          )),
        )}
      <mesh position={[0, footH + bodyH * 0.8, d / 2 + 0.002]}>
        <boxGeometry args={[w * 0.52, 0.0035, 0.0025]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.5} />
      </mesh>
      <MarkPlane
        item={item}
        baseSize={Math.min(w, d)}
        position={[0, h + 0.0012, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
      />
    </group>
  );
}

export function PcCaseModel({
  item,
  w,
  d,
  h,
  fits,
  reducedMotion,
  lightingMood = "studio_overcast",
  deskWidthCm = 160,
  deskDepthCm = 80,
  isLowEnd = false,
}: {
  item: DeskItem;
  w: number;
  d: number;
  h: number;
  fits: boolean;
  reducedMotion: boolean;
  lightingMood?: import("../../core/types").LightingMood;
  deskWidthCm?: number;
  deskDepthCm?: number;
  isLowEnd?: boolean;
}) {
  const finishColor = item.finishColor ?? "#2a2f38";
  const panelLook = item.panelLook ?? "smoked_glass";
  const ledColor = !fits ? "#eb7366" : (item.accentColor ?? "#38bdf8");
  const ledIntensity = item.accentIntensity ?? 1.4;
  const rgbOn = Boolean(item.rgbEnabled);
  const isDark = lightingMood === "late_night";
  const glowTex = useMemo(() => getRgbGlowTexture(), []);
  const rgbStripMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const rgbPowerMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const rgbFanTopRef = useRef<THREE.MeshStandardMaterial>(null);
  const rgbFanBotRef = useRef<THREE.MeshStandardMaterial>(null);
  const rgbRearFanRef = useRef<THREE.MeshStandardMaterial>(null);
  const rgbPumpRef = useRef<THREE.MeshStandardMaterial>(null);
  const rgbGpuRef = useRef<THREE.MeshStandardMaterial>(null);
  const rgbInteriorGlowRef = useRef<THREE.MeshBasicMaterial>(null);
  const rgbSpillGlowRef = useRef<THREE.MeshBasicMaterial>(null);
  const glassMatRef = useRef<THREE.MeshPhysicalMaterial>(null);
  const rgbGpuMeshRef = useRef<THREE.Mesh>(null);
  const rgbPumpMeshRef = useRef<THREE.Mesh>(null);
  const rgbInteriorMeshRef = useRef<THREE.Mesh>(null);
  const rgbSpillGroupRef = useRef<THREE.Group>(null);
  const rgbMixRef = useRef(rgbOn ? 1 : 0);
  const rgbScratch = useRef(new THREE.Color());
  const offFanColor = useMemo(() => new THREE.Color("#2a3240"), []);
  const ledBaseColor = useMemo(() => new THREE.Color(ledColor), [ledColor]);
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
      if (rgbGpuMeshRef.current) rgbGpuMeshRef.current.visible = active;
      if (rgbGpuRef.current) rgbGpuRef.current.emissiveIntensity = (isDark ? 2.6 : 1.7) * curMix;
      if (rgbPumpMeshRef.current) rgbPumpMeshRef.current.visible = active;
      if (rgbPumpRef.current) rgbPumpRef.current.emissiveIntensity = (isDark ? 2.8 : 1.9) * curMix;
      if (rgbInteriorMeshRef.current) rgbInteriorMeshRef.current.visible = active;
      if (rgbInteriorGlowRef.current) {
        rgbInteriorGlowRef.current.opacity = (isDark ? 0.55 : 0.28) * curMix;
      }
      if (rgbSpillGroupRef.current) rgbSpillGroupRef.current.visible = active;
      if (rgbSpillGlowRef.current) {
        rgbSpillGlowRef.current.opacity = (isDark ? 0.42 : 0.18) * curMix;
      }
      if (glassMatRef.current) {
        glassMatRef.current.opacity = THREE.MathUtils.lerp(0.72, 0.38, curMix);
      }
      if (rgbStripMatRef.current) {
        const offInt = ledIntensity * 1.75;
        const onInt = Math.max(ledIntensity * 1.9, isDark ? 2.8 : 2.2);
        rgbStripMatRef.current.emissiveIntensity = THREE.MathUtils.lerp(offInt, onInt, curMix);
        if (!active) {
          rgbStripMatRef.current.color.copy(ledBaseColor);
          rgbStripMatRef.current.emissive.copy(ledBaseColor);
        }
      }
      if (rgbPowerMatRef.current && !active) {
        rgbPowerMatRef.current.color.copy(ledBaseColor);
        rgbPowerMatRef.current.emissive.copy(ledBaseColor);
      }
      const fanTargetInt = isDark ? 2.8 : 1.9;
      if (rgbFanTopRef.current) {
        rgbFanTopRef.current.emissiveIntensity = fanTargetInt * curMix;
        if (!active) {
          rgbFanTopRef.current.color.copy(offFanColor);
          rgbFanTopRef.current.emissive.setHex(0x000000);
        }
      }
      if (rgbFanBotRef.current) {
        rgbFanBotRef.current.emissiveIntensity = fanTargetInt * curMix;
        if (!active) {
          rgbFanBotRef.current.color.copy(offFanColor);
          rgbFanBotRef.current.emissive.setHex(0x000000);
        }
      }
      if (rgbRearFanRef.current) {
        rgbRearFanRef.current.emissiveIntensity = (isDark ? 2.7 : 1.8) * curMix;
        if (!active) {
          rgbRearFanRef.current.color.copy(offFanColor);
          rgbRearFanRef.current.emissive.setHex(0x000000);
        }
      }
    }

    if (!active || reducedMotion) return;
    rgbAccumRef.current += delta;
    if (rgbAccumRef.current < (isLowEnd ? 0.12 : 0.06)) return;
    rgbAccumRef.current = 0;
    const t = clock.getElapsedTime() * 0.11;
    const setMat = (mat: THREE.MeshStandardMaterial | null, offset: number, baseOff?: THREE.Color) => {
      if (!mat) return;
      rgbScratch.current.setHSL((t + offset) % 1, 0.92, 0.56);
      if (baseOff && curMix < 0.999) {
        mat.color.copy(baseOff).lerp(rgbScratch.current, curMix);
        mat.emissive.copy(rgbScratch.current);
      } else {
        mat.color.copy(rgbScratch.current);
        mat.emissive.copy(rgbScratch.current);
      }
    };
    setMat(rgbStripMatRef.current, 0, ledBaseColor);
    setMat(rgbPowerMatRef.current, 0.12, ledBaseColor);
    setMat(rgbFanTopRef.current, 0.25, offFanColor);
    setMat(rgbFanBotRef.current, 0.45, offFanColor);
    setMat(rgbPumpRef.current, 0.62);
    setMat(rgbRearFanRef.current, 0.78, offFanColor);
    setMat(rgbGpuRef.current, 0.9);
    rgbScratch.current.setHSL((t + 0.5) % 1, 0.88, 0.6);
    if (rgbInteriorGlowRef.current) {
      rgbInteriorGlowRef.current.color.copy(rgbScratch.current);
    }
    if (rgbSpillGlowRef.current) {
      rgbSpillGlowRef.current.color.copy(rgbScratch.current);
    }
  });
  const shelfEnabled = Boolean(item.caseShelfEnabled) && item.placement === "under_desk";
  const shelfW = (item.caseShelfWidthCm ?? Math.max(item.widthCm + 10, 30)) * CM_TO_M;
  const shelfD = (item.caseShelfDepthCm ?? Math.max(item.depthCm + 10, 35)) * CM_TO_M;
  const shelfH = (item.caseShelfHeightCm ?? 8) * CM_TO_M;
  const footH = 0.012;
  const bodyH = Math.max(0.12, h - footH);
  const bodyCY = footH + bodyH / 2;

  return (
    <group>
      {shelfEnabled && (
        <group position={[0, -shelfH - 0.01, 0]}>
          <mesh position={[0, shelfH - 0.008, 0]} castShadow receiveShadow>
            <boxGeometry args={[shelfW, 0.016, shelfD]} />
            <meshPhysicalMaterial color="#2a2f39" roughness={0.42} metalness={0.35} />
          </mesh>
          {([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).map(([sx, sz], i) => (
            <mesh key={i} position={[sx * (shelfW / 2 - 0.02), (shelfH - 0.016) / 2, sz * (shelfD / 2 - 0.02)]} castShadow>
              <boxGeometry args={[0.02, shelfH - 0.016, 0.02]} />
              <meshPhysicalMaterial color="#6b7280" roughness={0.35} metalness={0.7} />
            </mesh>
          ))}
          <mesh position={[0, shelfH + 0.001, shelfD / 2 - 0.01]} castShadow>
            <boxGeometry args={[shelfW * 0.7, 0.01, 0.02]} />
            <meshPhysicalMaterial color="#11151c" roughness={0.5} metalness={0.2} />
          </mesh>
        </group>
      )}

      {(
        [
          [-w * 0.36, -d * 0.38],
          [w * 0.36, -d * 0.38],
          [-w * 0.36, d * 0.38],
          [w * 0.36, d * 0.38],
        ] as const
      ).map(([fx, fz], i) => (
        <mesh key={i} position={[fx, footH / 2, fz]} castShadow>
          <cylinderGeometry args={[0.014, 0.016, footH, 12]} />
          <meshStandardMaterial color="#12151b" roughness={0.7} metalness={0.3} />
        </mesh>
      ))}

      <mesh
        position={[0, bodyCY, 0]}
        geometry={getRoundedBoxGeometry(w, bodyH, d, 0.005)}
        castShadow
        receiveShadow
      >
        <meshPhysicalMaterial
          color={finishColor}
          metalness={0.4}
          roughness={0.52}
          clearcoat={0.14}
          clearcoatRoughness={0.55}
        />
      </mesh>

      <mesh position={[0, h + 0.001, -d * 0.06]}>
        <boxGeometry args={[w * 0.72, 0.002, d * 0.66]} />
        <meshStandardMaterial color="#141820" roughness={0.75} metalness={0.25} />
      </mesh>

      <group position={[0, bodyCY, d / 2 + 0.001]}>
        <mesh>
          <planeGeometry args={[w * 0.82, bodyH * 0.82]} />
          <meshStandardMaterial color="#12161e" roughness={0.72} metalness={0.28} />
        </mesh>
        {[-0.28, -0.14, 0, 0.14, 0.28].map((yFrac, idx) => (
          <mesh key={idx} position={[0, bodyH * yFrac, 0.002]}>
            <boxGeometry args={[w * 0.74, 0.006, 0.003]} />
            <meshStandardMaterial color="#1e2430" roughness={0.48} metalness={0.45} />
          </mesh>
        ))}
        <mesh position={[-w * 0.26, bodyH * 0.44, 0.002]}>
          <cylinderGeometry args={[0.006, 0.006, 0.004, 14]} />
          <meshStandardMaterial
            ref={rgbPowerMatRef}
            color={ledColor}
            emissive={ledColor}
            emissiveIntensity={1.2}
          />
        </mesh>
        <mesh position={[0.02, bodyH * 0.44, 0.002]}>
          <boxGeometry args={[0.036, 0.006, 0.003]} />
          <meshStandardMaterial color="#0b0d12" roughness={0.5} />
        </mesh>
      </group>

      {panelLook === "smoked_glass" && (
        <group position={[-w / 2, bodyCY, 0]} rotation={[0, -Math.PI / 2, 0]}>
          {/* Dark interior backdrop */}
          <mesh position={[0, 0, 0.001]}>
            <planeGeometry args={[d * 0.84, bodyH * 0.82]} />
            <meshStandardMaterial color="#0b0e14" roughness={0.85} />
          </mesh>
          {/* PSU shroud */}
          <mesh position={[0, -bodyH * 0.32, 0.003]}>
            <boxGeometry args={[d * 0.8, bodyH * 0.14, 0.005]} />
            <meshStandardMaterial color="#141820" roughness={0.6} metalness={0.35} />
          </mesh>
          {/* GPU + RGB side bar */}
          <mesh position={[-d * 0.06, -bodyH * 0.1, 0.004]}>
            <boxGeometry args={[d * 0.52, 0.028, 0.006]} />
            <meshStandardMaterial color="#1d232e" metalness={0.55} roughness={0.4} />
          </mesh>
          <mesh
            ref={rgbGpuMeshRef}
            visible={rgbOn}
            position={[-d * 0.06, -bodyH * 0.095, 0.0075]}
            userData={{ skipToon: true, skipOutline: true }}
          >
            <boxGeometry args={[d * 0.44, 0.006, 0.003]} />
            <meshStandardMaterial
              ref={rgbGpuRef}
              color="#38bdf8"
              emissive="#38bdf8"
              emissiveIntensity={rgbOn ? (isDark ? 2.6 : 1.7) : 0}
            />
          </mesh>
          {/* AIO CPU cooler pump block + RGB ring */}
          <mesh position={[-d * 0.08, bodyH * 0.1, 0.004]}>
            <cylinderGeometry args={[0.028, 0.028, 0.006, 18]} />
            <meshStandardMaterial color="#151922" roughness={0.4} metalness={0.5} />
          </mesh>
          <mesh
            ref={rgbPumpMeshRef}
            visible={rgbOn}
            position={[-d * 0.08, bodyH * 0.1, 0.0075]}
            userData={{ skipToon: true, skipOutline: true }}
          >
            <ringGeometry args={[0.017, 0.025, 22]} />
            <meshStandardMaterial
              ref={rgbPumpRef}
              color="#e040fb"
              emissive="#e040fb"
              emissiveIntensity={rgbOn ? (isDark ? 2.8 : 1.9) : 0}
              side={THREE.DoubleSide}
            />
          </mesh>
          {/* Front intake RGB fan rings */}
          {[
            { y: -0.14, ref: rgbFanBotRef, fallback: "#38bdf8" },
            { y: 0.12, ref: rgbFanTopRef, fallback: "#00f57a" },
          ].map((fan, i) => (
            <mesh
              key={i}
              position={[d * 0.28, bodyH * fan.y, 0.0045]}
              userData={{ skipToon: true, skipOutline: true }}
            >
              <ringGeometry args={[0.024, 0.038, 22]} />
              <meshStandardMaterial
                ref={fan.ref}
                color={rgbOn ? fan.fallback : "#2a3240"}
                emissive={rgbOn ? fan.fallback : "#000000"}
                emissiveIntensity={rgbOn ? (isDark ? 2.8 : 1.9) : 0}
                roughness={0.45}
                metalness={0.5}
              />
            </mesh>
          ))}
          {/* Rear exhaust RGB fan ring */}
          <mesh
            position={[-d * 0.3, bodyH * 0.18, 0.0045]}
            userData={{ skipToon: true, skipOutline: true }}
          >
            <ringGeometry args={[0.02, 0.032, 20]} />
            <meshStandardMaterial
              ref={rgbRearFanRef}
              color={rgbOn ? "#ff2a6d" : "#2a3240"}
              emissive={rgbOn ? "#ff2a6d" : "#000000"}
              emissiveIntensity={rgbOn ? (isDark ? 2.7 : 1.8) : 0}
              roughness={0.45}
              metalness={0.5}
            />
          </mesh>
          {/* Tempered glass panel (more transparent when RGB is on so interior glows visibly) */}
          <mesh position={[0, 0, 0.0085]}>
            <planeGeometry args={[d * 0.88, bodyH * 0.86]} />
            <meshPhysicalMaterial
              ref={glassMatRef}
              color="#070a0f"
              metalness={0.12}
              roughness={0.08}
              transparent
              opacity={rgbOn ? 0.38 : 0.72}
              clearcoat={0.9}
            />
          </mesh>
          {/* Lightweight additive RGB interior glow */}
          <mesh
            ref={rgbInteriorMeshRef}
            visible={rgbOn}
            position={[0, 0, 0.011]}
            userData={{ skipToon: true, skipOutline: true }}
          >
            <planeGeometry args={[d * 0.9, bodyH * 0.88]} />
            <meshBasicMaterial
              ref={rgbInteriorGlowRef}
              map={glowTex}
              color="#7c3aed"
              transparent
              opacity={rgbOn ? (isDark ? 0.55 : 0.28) : 0}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        </group>
      )}

      {panelLook === "smoked_glass" && (
        <group ref={rgbSpillGroupRef} visible={rgbOn}>
          <SurfaceGlowPlane
            glowTex={glowTex}
            color="#7c3aed"
            opacity={rgbOn ? (isDark ? 0.42 : 0.18) : 0}
            size={[0.52, d * 1.4]}
            localOffset={[-w / 2 - 0.18, 0]}
            localY={0.002}
            itemXCm={item.xCm}
            itemZCm={item.zCm}
            itemRotDeg={item.rotationDeg}
            deskWidthCm={deskWidthCm}
            deskDepthCm={deskDepthCm}
            clipToDesk={item.placement === "on_desk"}
            materialRef={rgbSpillGlowRef}
          />
        </group>
      )}

      <mesh position={[0, bodyCY, d / 2 + 0.003]} userData={{ skipToon: true }}>
        <boxGeometry args={[w * 0.78, 0.014, 0.006]} />
        <meshStandardMaterial
          ref={rgbStripMatRef}
          color={ledColor}
          emissive={ledColor}
          emissiveIntensity={rgbOn ? Math.max(ledIntensity * 1.9, isDark ? 2.8 : 2.2) : ledIntensity * 1.75}
        />
      </mesh>
      {/* Two 2.4 GHz wireless peripheral dongles plugged into top-front I/O */}
      <WirelessDongle position={[w * 0.14, h + 0.001, d * 0.36]} accentColor="#38bdf8" />
      <WirelessDongle position={[w * 0.27, h + 0.001, d * 0.36]} accentColor="#e58f3c" />
      <MarkPlane
        item={item}
        baseSize={Math.min(d, h)}
        position={[-w / 2 - 0.009, bodyCY, 0]}
        rotation={[0, -Math.PI / 2, 0]}
      />
    </group>
  );
}

export function PrinterModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const body = item.finishColor ?? "#d7dae0";
  const trim = "#3d434d";
  const accent = item.accentColor ?? "#38bdf8";
  return (
    <group>
      <mesh
        position={[0, h * 0.36, 0]}
        geometry={getRoundedBoxGeometry(w, h * 0.72, d, 0.006)}
        castShadow
        receiveShadow
      >
        <meshPhysicalMaterial color={body} roughness={0.42} metalness={0.12} clearcoat={0.18} />
      </mesh>
      <mesh position={[0, h * 0.8, -d * 0.02]} castShadow>
        <boxGeometry args={[w * 0.96, h * 0.17, d * 0.94]} />
        <meshPhysicalMaterial color={trim} roughness={0.5} metalness={0.25} />
      </mesh>
      <mesh position={[0, h * 0.58, d / 2 + 0.002]} userData={{ skipOutline: true, skipToon: true }}>
        <boxGeometry args={[w * 0.62, h * 0.1, 0.004]} />
        <meshStandardMaterial color="#101216" roughness={0.55} />
      </mesh>
      <mesh position={[0, h * 0.16, d / 2 + d * 0.09]} castShadow>
        <boxGeometry args={[w * 0.74, h * 0.09, d * 0.2]} />
        <meshPhysicalMaterial color={body} roughness={0.45} metalness={0.1} />
      </mesh>
      <mesh position={[0, h * 0.22, d / 2 + d * 0.1]} rotation={[-0.1, 0, 0]} userData={{ skipOutline: true, skipToon: true }}>
        <boxGeometry args={[w * 0.58, 0.0015, d * 0.24]} />
        <meshStandardMaterial color="#f5f7fa" roughness={0.85} />
      </mesh>
      <mesh position={[0, h * 0.98, -d * 0.3]} rotation={[-0.62, 0, 0]} userData={{ skipOutline: true, skipToon: true }}>
        <boxGeometry args={[w * 0.62, 0.0015, d * 0.4]} />
        <meshStandardMaterial color="#eef1f6" roughness={0.85} />
      </mesh>
      <mesh position={[w * 0.34, h * 0.72, d / 2 + 0.003]} userData={{ skipOutline: true, skipToon: true }}>
        <boxGeometry args={[w * 0.2, h * 0.16, 0.004]} />
        <meshStandardMaterial color={trim} roughness={0.4} />
      </mesh>
      <mesh position={[w * 0.34, h * 0.74, d / 2 + 0.006]} userData={{ skipOutline: true, skipToon: true }}>
        <planeGeometry args={[w * 0.13, h * 0.09]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.7} roughness={0.3} />
      </mesh>
    </group>
  );
}

export function Printer3dModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const frame = item.finishColor ?? "#1d2129";
  const accent = item.accentColor ?? "#38bdf8";
  const bedY = h * 0.16;
  const gantryY = h * 0.56;
  const backZ = -d * 0.16;
  return (
    <group>
      <mesh position={[0, h * 0.04, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h * 0.08, d]} />
        <meshPhysicalMaterial color={frame} metalness={0.72} roughness={0.34} />
      </mesh>
      <mesh position={[0, bedY, d * 0.04]} castShadow>
        <boxGeometry args={[w * 0.62, 0.012, d * 0.58]} />
        <meshPhysicalMaterial color="#343a44" metalness={0.55} roughness={0.42} />
      </mesh>
      <mesh position={[-w * 0.08, bedY + 0.022, d * 0.06]} castShadow>
        <boxGeometry args={[w * 0.2, 0.032, d * 0.18]} />
        <meshPhysicalMaterial color={accent} roughness={0.5} metalness={0.05} />
      </mesh>
      <mesh position={[-w * 0.08, bedY + 0.045, d * 0.06]} castShadow>
        <sphereGeometry args={[w * 0.07, 14, 10]} />
        <meshPhysicalMaterial color={accent} roughness={0.5} metalness={0.05} />
      </mesh>
      {([-1, 1] as const).map((side) => (
        <mesh key={side} position={[side * w * 0.36, h * 0.5, backZ]} castShadow>
          <boxGeometry args={[0.024, h * 0.84, 0.024]} />
          <meshPhysicalMaterial color={frame} metalness={0.78} roughness={0.3} />
        </mesh>
      ))}
      <mesh position={[0, h * 0.93, backZ]} castShadow>
        <boxGeometry args={[w * 0.78, 0.024, 0.024]} />
        <meshPhysicalMaterial color={frame} metalness={0.78} roughness={0.3} />
      </mesh>
      <mesh position={[w * 0.31, h * 0.5, backZ]}>
        <cylinderGeometry args={[0.005, 0.005, h * 0.8, 10]} />
        <meshPhysicalMaterial color="#8b939f" metalness={0.9} roughness={0.25} />
      </mesh>
      <mesh position={[0, gantryY, backZ + d * 0.12]} castShadow>
        <boxGeometry args={[w * 0.74, 0.02, 0.02]} />
        <meshPhysicalMaterial color={frame} metalness={0.78} roughness={0.3} />
      </mesh>
      <mesh position={[w * 0.12, gantryY - 0.02, backZ + d * 0.12]} castShadow>
        <boxGeometry args={[0.045, 0.05, 0.04]} />
        <meshPhysicalMaterial color="#262b33" metalness={0.6} roughness={0.35} />
      </mesh>
      <mesh position={[w * 0.12, gantryY - 0.052, backZ + d * 0.12]}>
        <cylinderGeometry args={[0.0035, 0.009, 0.018, 10]} />
        <meshPhysicalMaterial color={accent} metalness={0.4} roughness={0.35} />
      </mesh>
      <mesh position={[-w * 0.16, h * 0.97, backZ]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[h * 0.085, h * 0.085, w * 0.13, 22]} />
        <meshPhysicalMaterial color={accent} roughness={0.55} metalness={0.08} />
      </mesh>
      {([-1, 1] as const).map((side) => (
        <mesh
          key={side}
          position={[-w * 0.16 + side * w * 0.07, h * 0.97, backZ]}
          rotation={[0, 0, Math.PI / 2]}
        >
          <cylinderGeometry args={[h * 0.1, h * 0.1, 0.006, 22]} />
          <meshPhysicalMaterial color="#14171c" roughness={0.5} metalness={0.4} />
        </mesh>
      ))}
    </group>
  );
}

export function ScannerModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const body = item.finishColor ?? "#d2d6dd";
  const trim = "#23262d";
  const accent = item.accentColor ?? "#38bdf8";
  return (
    <group>
      <mesh position={[0, h * 0.3, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h * 0.6, d]} />
        <meshPhysicalMaterial color={body} roughness={0.42} metalness={0.12} clearcoat={0.18} />
      </mesh>
      <mesh position={[0, h * 0.78, 0]} castShadow>
        <boxGeometry args={[w * 1.0, h * 0.36, d * 1.0]} />
        <meshPhysicalMaterial color={body} roughness={0.38} metalness={0.14} clearcoat={0.22} />
      </mesh>
      <mesh position={[-w * 0.08, h * 0.965, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w * 0.68, d * 0.72]} />
        <meshPhysicalMaterial color="#101820" roughness={0.08} metalness={0.3} clearcoat={0.9} />
      </mesh>
      <mesh position={[0, h * 0.72, d / 2 + 0.002]}>
        <boxGeometry args={[w * 0.4, h * 0.12, 0.004]} />
        <meshStandardMaterial color={trim} roughness={0.5} />
      </mesh>
      <mesh position={[0, h * 0.3, d / 2 + 0.002]}>
        <boxGeometry args={[w * 0.92, h * 0.34, 0.004]} />
        <meshStandardMaterial color={trim} roughness={0.42} />
      </mesh>
      <mesh position={[-w * 0.3, h * 0.3, d / 2 + 0.005]}>
        <planeGeometry args={[w * 0.18, h * 0.2]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.65} roughness={0.3} />
      </mesh>
      {([0.02, 0.13, 0.24] as const).map((fx, idx) => (
        <mesh key={idx} position={[w * fx, h * 0.3, d / 2 + 0.006]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.007, 0.007, 0.005, 12]} />
          <meshStandardMaterial color="#c7ccd4" roughness={0.35} metalness={0.5} />
        </mesh>
      ))}
    </group>
  );
}
