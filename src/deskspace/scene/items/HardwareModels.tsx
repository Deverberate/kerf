import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

import type {
  ConsoleStyleKind,
  DeskItem,
  PcCaseStyleKind,
  Printer3dStyleKind,
  PrinterStyleKind,
  ScannerStyleKind,
} from "../../core/types";
import {
  getAioLcdTexture,
  getCaseMeshTexture,
  getGpuShroudTexture,
  getMotherboardPcbTexture,
  getPeiBedTexture,
  getPsuShroudTexture,
  getRgbGlowTexture,
  getWoodGrainTexture,
} from "../proceduralTextures";
import { getRoundedBoxGeometry } from "../roundedBoxCache";
import { finishProps, MarkPlane, SurfaceGlowPlane, WirelessDongle } from "./itemHelpers";

function CaseFanRotor({
  position,
  radius,
  rgbOn,
  reducedMotion,
  ringMatRef,
  fallbackColor,
  isDark,
  speed = 4.2,
}: {
  position: [number, number, number];
  radius: number;
  rgbOn: boolean;
  reducedMotion: boolean;
  ringMatRef?: React.RefObject<THREE.MeshStandardMaterial | null>;
  fallbackColor: string;
  isDark: boolean;
  speed?: number;
}) {
  const rotorRef = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (reducedMotion || !rotorRef.current) return;
    rotorRef.current.rotation.z -= Math.min(delta, 0.05) * speed;
  });

  const bladeLen = radius * 0.72;
  const bladeW = radius * 0.24;

  return (
    <group position={position}>
      {/* Square fan housing shroud */}
      <mesh position={[0, 0, -0.002]}>
        <boxGeometry args={[radius * 2.15, radius * 2.15, 0.004]} />
        <meshStandardMaterial color="#10141c" roughness={0.62} metalness={0.35} />
      </mesh>
      {/* Inner dark fan bore */}
      <mesh position={[0, 0, 0.0005]}>
        <circleGeometry args={[radius * 0.94, 24]} />
        <meshStandardMaterial color="#090c11" roughness={0.85} />
      </mesh>
      {/* Spinning 7-blade impeller */}
      <group ref={rotorRef} position={[0, 0, 0.002]}>
        {[0, 1, 2, 3, 4, 5, 6].map((idx) => {
          const angle = (idx / 7) * Math.PI * 2;
          return (
            <group key={idx} rotation={[0, 0, angle]}>
              <mesh position={[0, bladeLen * 0.52, 0]} rotation={[0, 0.35, 0.22]}>
                <boxGeometry args={[bladeW, bladeLen, 0.0014]} />
                <meshStandardMaterial
                  color={rgbOn ? "#4b5568" : "#222938"}
                  roughness={0.38}
                  metalness={0.35}
                />
              </mesh>
            </group>
          );
        })}
        {/* Metallic motor hub */}
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[radius * 0.26, radius * 0.28, 0.003, 16]} />
          <meshPhysicalMaterial color="#1b212d" roughness={0.28} metalness={0.78} />
        </mesh>
        <mesh position={[0, 0, 0.0018]}>
          <circleGeometry args={[radius * 0.14, 14]} />
          <meshStandardMaterial color="#7d8799" roughness={0.25} metalness={0.88} />
        </mesh>
      </group>
      {/* Outer RGB halo diffuser ring */}
      <mesh position={[0, 0, 0.0032]} userData={{ skipToon: true, skipOutline: true }}>
        <ringGeometry args={[radius * 0.84, radius * 1.0, 28]} />
        <meshStandardMaterial
          ref={ringMatRef}
          color={rgbOn ? fallbackColor : "#262e3d"}
          emissive={rgbOn ? fallbackColor : "#000000"}
          emissiveIntensity={rgbOn ? (isDark ? 2.8 : 1.9) : 0}
          roughness={0.42}
          metalness={0.4}
          toneMapped={!rgbOn}
        />
      </mesh>
    </group>
  );
}

export function ConsoleModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const style: ConsoleStyleKind = item.consoleStyle ?? "slim_media";
  const mat = finishProps(item.finishStyle, 0.4, 0.28);
  const bodyColor = item.finishColor ?? (style === "tower_blade" ? "#eef1f6" : "#1e222b");
  const accent = item.accentColor ?? (style === "tower_blade" ? "#38bdf8" : "#34d399");
  const ventStyle = item.ventStyle ?? "slots";
  const footH = Math.min(0.005, h * 0.06);
  const bodyH = Math.max(0.02, h - footH);
  const dotMeshTex = useMemo(
    () => (style === "monolith_cube" ? getCaseMeshTexture("#141820", "dots") : null),
    [style],
  );

  if (style === "tower_blade") {
    const baseH = Math.min(0.014, h * 0.05);
    const coreW = w * 0.56;
    const coreH = h - baseH;
    const wingW = w * 0.14;
    return (
      <group>
        {/* Circular pedestal base */}
        <mesh position={[0, baseH / 2, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[Math.max(w * 0.72, d * 0.44), Math.max(w * 0.78, d * 0.48), baseH, 28]} />
          <meshPhysicalMaterial color="#11151d" roughness={0.35} metalness={0.45} />
        </mesh>
        {/* Glossy obsidian inner core */}
        <mesh
          position={[0, baseH + coreH * 0.48, 0]}
          geometry={getRoundedBoxGeometry(coreW, coreH * 0.94, d * 0.9, 0.008, 2)}
          castShadow
          receiveShadow
        >
          <meshPhysicalMaterial color="#10131a" roughness={0.14} metalness={0.35} clearcoat={0.9} />
        </mesh>
        {/* Left & right sculpted flared outer faceplates */}
        {([-1, 1] as const).map((side) => (
          <group key={side}>
            <mesh
              position={[side * (coreW / 2 + wingW * 0.35), baseH + coreH * 0.5, 0]}
              rotation={[0, 0, -side * 0.045]}
              geometry={getRoundedBoxGeometry(wingW, coreH, d * 0.98, 0.005, 2)}
              castShadow
              receiveShadow
            >
              <meshPhysicalMaterial color={bodyColor} {...mat} />
            </mesh>
            {/* Vertical glowing intake LED strips */}
            <mesh
              position={[side * (coreW * 0.48), baseH + coreH * 0.62, d * 0.445]}
              userData={{ skipToon: true }}
            >
              <boxGeometry args={[0.0032, coreH * 0.56, 0.003]} />
              <meshStandardMaterial
                color={accent}
                emissive={accent}
                emissiveIntensity={1.9}
                toneMapped={false}
              />
            </mesh>
          </group>
        ))}
        {/* Front optical slot & USB-C/A ports */}
        <mesh position={[w * 0.16, baseH + coreH * 0.34, d * 0.452]}>
          <boxGeometry args={[0.003, coreH * 0.32, 0.002]} />
          <meshStandardMaterial color="#05070a" roughness={0.9} />
        </mesh>
        <mesh position={[0, baseH + coreH * 0.24, d * 0.454]}>
          <boxGeometry args={[0.008, 0.016, 0.002]} />
          <meshStandardMaterial color="#080a0f" roughness={0.7} />
        </mesh>
      </group>
    );
  }

  if (style === "monolith_cube") {
    const baseH = 0.008;
    const towerH = Math.max(0.08, h - baseH);
    return (
      <group>
        {/* Circular recessed plinth foot */}
        <mesh position={[0, baseH / 2, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[Math.min(w, d) * 0.44, Math.min(w, d) * 0.46, baseH, 28]} />
          <meshStandardMaterial color="#0b0d12" roughness={0.8} />
        </mesh>
        {/* Matte monolithic square prism */}
        <mesh
          position={[0, baseH + towerH / 2, 0]}
          geometry={getRoundedBoxGeometry(w, towerH, d, 0.006, 2)}
          castShadow
          receiveShadow
        >
          <meshPhysicalMaterial color={bodyColor} roughness={0.62} metalness={0.18} />
        </mesh>
        {/* Top concave exhaust grill + glowing inner accent ring */}
        <mesh position={[0, h + 0.0005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[w * 0.86, d * 0.86]} />
          <meshStandardMaterial
            color="#10141c"
            map={dotMeshTex ?? undefined}
            roughness={0.75}
            metalness={0.35}
          />
        </mesh>
        <mesh
          position={[0, h + 0.0012, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          userData={{ skipToon: true, skipOutline: true }}
        >
          <ringGeometry args={[Math.min(w, d) * 0.22, Math.min(w, d) * 0.3, 28]} />
          <meshStandardMaterial
            color={accent}
            emissive={accent}
            emissiveIntensity={1.6}
            toneMapped={false}
          />
        </mesh>
        {/* Glowing power emblem top-left front */}
        <mesh position={[-w * 0.3, baseH + towerH * 0.86, d / 2 + 0.0015]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.007, 0.007, 0.002, 16]} />
          <meshStandardMaterial color="#eef2f8" emissive="#eef2f8" emissiveIntensity={1.2} />
        </mesh>
        {/* Vertical disc slot lower-left */}
        <mesh position={[-w * 0.34, baseH + towerH * 0.24, d / 2 + 0.0012]}>
          <boxGeometry args={[0.003, towerH * 0.32, 0.0015]} />
          <meshStandardMaterial color="#05070a" roughness={0.9} />
        </mesh>
      </group>
    );
  }

  if (style === "handheld_dock") {
    const dockH = h * 0.64;
    const dockD = d * 0.82;
    const screenW = w * 0.68;
    const screenH = h * 0.78;
    const gripW = w * 0.145;
    return (
      <group>
        {/* Weighted dock cradle */}
        <mesh
          position={[0, dockH / 2, d * 0.08]}
          geometry={getRoundedBoxGeometry(w * 0.78, dockH, dockD, 0.006, 2)}
          castShadow
          receiveShadow
        >
          <meshPhysicalMaterial color={bodyColor} {...mat} />
        </mesh>
        {/* Dock front status LED */}
        <mesh position={[-w * 0.32, dockH * 0.28, d * 0.08 + dockD / 2 + 0.0015]} userData={{ skipToon: true }}>
          <boxGeometry args={[0.006, 0.003, 0.002]} />
          <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.8} toneMapped={false} />
        </mesh>
        {/* Docked handheld tablet body */}
        <mesh
          position={[0, h * 0.56, -d * 0.04]}
          geometry={getRoundedBoxGeometry(screenW, screenH, Math.max(0.012, d * 0.24), 0.005, 2)}
          castShadow
        >
          <meshPhysicalMaterial color="#141821" roughness={0.32} metalness={0.35} />
        </mesh>
        {/* Active top sliver of OLED screen peeking above dock */}
        <mesh position={[0, h * 0.74, -d * 0.04 + Math.max(0.0065, d * 0.125)]} userData={{ skipToon: true }}>
          <planeGeometry args={[screenW * 0.9, screenH * 0.44]} />
          <meshStandardMaterial
            color="#101c2b"
            emissive={accent}
            emissiveIntensity={0.45}
            roughness={0.1}
          />
        </mesh>
        {/* Left & right detachable controller grips with thumbsticks */}
        {([-1, 1] as const).map((side) => (
          <group key={side} position={[side * (screenW / 2 + gripW * 0.48), h * 0.56, -d * 0.04]}>
            <mesh
              geometry={getRoundedBoxGeometry(gripW, screenH * 0.96, Math.max(0.016, d * 0.28), 0.007, 2)}
              castShadow
            >
              <meshPhysicalMaterial
                color={side < 0 ? accent : "#ef4444"}
                roughness={0.44}
                metalness={0.14}
              />
            </mesh>
            {/* Analog thumbstick */}
            <mesh
              position={[0, side < 0 ? screenH * 0.16 : -screenH * 0.04, Math.max(0.01, d * 0.16)]}
              rotation={[Math.PI / 2, 0, 0]}
            >
              <cylinderGeometry args={[gripW * 0.26, gripW * 0.22, 0.007, 14]} />
              <meshStandardMaterial color="#181c24" roughness={0.75} />
            </mesh>
          </group>
        ))}
      </group>
    );
  }

  // Default: slim_media horizontal console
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
      <mesh position={[0, footH + bodyH * 0.8, d / 2 + 0.002]} userData={{ skipToon: true }}>
        <boxGeometry args={[w * 0.52, 0.0035, 0.0025]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.5} toneMapped={false} />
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
  const style: PcCaseStyleKind = item.pcCaseStyle ?? "fishtank";
  const finishColor = item.finishColor ?? "#232730";
  const panelLook = item.panelLook ?? "smoked_glass";
  const ledColor = !fits ? "#eb7366" : (item.accentColor ?? "#38bdf8");
  const ledIntensity = item.accentIntensity ?? 1.4;
  const rgbOn = Boolean(item.rgbEnabled);
  const isDark = lightingMood === "late_night";
  const isFishtank = style === "fishtank";
  const isAirflow = style === "airflow_mesh";
  const isNordic = style === "wood_nordic";
  const isSff = style === "sff_itx";
  const isWorkstation = style === "workstation";
  const useAio = isFishtank || isAirflow || isNordic;
  const showPsuShroud = !isSff;

  const glowTex = useMemo(() => getRgbGlowTexture(), []);
  const moboTex = useMemo(() => getMotherboardPcbTexture(ledColor), [ledColor]);
  const gpuTex = useMemo(() => getGpuShroudTexture(ledColor), [ledColor]);
  const psuTex = useMemo(() => getPsuShroudTexture(ledColor), [ledColor]);
  const aioLcdTex = useMemo(() => getAioLcdTexture(ledColor), [ledColor]);
  const honeycombTex = useMemo(
    () => (isAirflow ? getCaseMeshTexture(finishColor, "honeycomb") : null),
    [isAirflow, finishColor],
  );
  const dotMeshTex = useMemo(
    () => (isSff ? getCaseMeshTexture(finishColor, "dots") : null),
    [isSff, finishColor],
  );
  const walnutSlatTex = useMemo(
    () => (isNordic ? getWoodGrainTexture("#785134", "#3d2514") : null),
    [isNordic],
  );

  const rgbStripMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const rgbPowerMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const rgbFanTopRef = useRef<THREE.MeshStandardMaterial>(null);
  const rgbFanBotRef = useRef<THREE.MeshStandardMaterial>(null);
  const rgbRearFanRef = useRef<THREE.MeshStandardMaterial>(null);
  const rgbFrontFan1Ref = useRef<THREE.MeshStandardMaterial>(null);
  const rgbFrontFan2Ref = useRef<THREE.MeshStandardMaterial>(null);
  const rgbFrontFan3Ref = useRef<THREE.MeshStandardMaterial>(null);
  const rgbPumpRef = useRef<THREE.MeshStandardMaterial>(null);
  const rgbGpuRef = useRef<THREE.MeshStandardMaterial>(null);
  const rgbRamRef = useRef<THREE.MeshStandardMaterial>(null);
  const rgbInteriorGlowRef = useRef<THREE.MeshBasicMaterial>(null);
  const rgbSpillGlowRef = useRef<THREE.MeshBasicMaterial>(null);
  const glassMatRef = useRef<THREE.MeshPhysicalMaterial>(null);
  const frontGlassMatRef = useRef<THREE.MeshPhysicalMaterial>(null);
  const rgbGpuMeshRef = useRef<THREE.Mesh>(null);
  const rgbPumpMeshRef = useRef<THREE.Mesh>(null);
  const rgbInteriorMeshRef = useRef<THREE.Mesh>(null);
  const rgbSpillGroupRef = useRef<THREE.Group>(null);
  const rgbMixRef = useRef(rgbOn ? 1 : 0);
  const rgbScratch = useRef(new THREE.Color());
  const offFanColor = useMemo(() => new THREE.Color("#262e3d"), []);
  const ledBaseColor = useMemo(() => new THREE.Color(ledColor), [ledColor]);
  const rgbAccumRef = useRef(0);

  const shelfEnabled = Boolean(item.caseShelfEnabled) && item.placement === "under_desk";
  const footH = isWorkstation ? 0.018 : isSff ? 0.009 : 0.014;
  const bodyH = Math.max(0.12, h - footH);
  const bodyCY = footH + bodyH / 2;

  // Braided AIO coolant tubes + 12VHPWR GPU power cable geometries (local to left-side interior group)
  const { aioTube1Geo, aioTube2Geo, gpuCableGeo } = useMemo(() => {
    const t1 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-d * 0.06, bodyH * 0.13, 0.008),
      new THREE.Vector3(d * 0.06, bodyH * 0.24, 0.012),
      new THREE.Vector3(d * 0.14, bodyH * 0.34, 0.007),
      new THREE.Vector3(d * 0.21, bodyH * 0.39, 0.004),
    ]);
    const t2 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-d * 0.05, bodyH * 0.10, 0.008),
      new THREE.Vector3(d * 0.08, bodyH * 0.20, 0.013),
      new THREE.Vector3(d * 0.17, bodyH * 0.32, 0.007),
      new THREE.Vector3(d * 0.24, bodyH * 0.39, 0.004),
    ]);
    const gCable = new THREE.CatmullRomCurve3([
      new THREE.Vector3(d * 0.07, -bodyH * 0.08, 0.011),
      new THREE.Vector3(d * 0.12, -bodyH * 0.14, 0.013),
      new THREE.Vector3(d * 0.11, -bodyH * 0.23, 0.006),
    ]);
    return {
      aioTube1Geo: new THREE.TubeGeometry(t1, 18, 0.0042, 8, false),
      aioTube2Geo: new THREE.TubeGeometry(t2, 18, 0.0042, 8, false),
      gpuCableGeo: new THREE.TubeGeometry(gCable, 14, 0.0036, 7, false),
    };
  }, [d, bodyH]);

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
      if (rgbRamRef.current) {
        rgbRamRef.current.emissiveIntensity = active ? (isDark ? 2.5 : 1.7) * curMix : 0.45;
        if (!active) {
          rgbRamRef.current.color.copy(ledBaseColor);
          rgbRamRef.current.emissive.copy(ledBaseColor);
        }
      }
      if (rgbInteriorMeshRef.current) rgbInteriorMeshRef.current.visible = active;
      if (rgbInteriorGlowRef.current) {
        rgbInteriorGlowRef.current.opacity = (isDark ? 0.46 : 0.22) * curMix;
      }
      if (rgbSpillGroupRef.current) rgbSpillGroupRef.current.visible = active;
      if (rgbSpillGlowRef.current) {
        rgbSpillGlowRef.current.opacity = (isDark ? 0.42 : 0.18) * curMix;
      }
      const glassOp = THREE.MathUtils.lerp(0.28, 0.16, curMix);
      if (glassMatRef.current) glassMatRef.current.opacity = glassOp;
      if (frontGlassMatRef.current) frontGlassMatRef.current.opacity = glassOp;
      if (rgbStripMatRef.current) {
        const offInt = ledIntensity * 1.6;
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
      for (const ref of [
        rgbFanTopRef,
        rgbFanBotRef,
        rgbRearFanRef,
        rgbFrontFan1Ref,
        rgbFrontFan2Ref,
        rgbFrontFan3Ref,
      ]) {
        if (!ref.current) continue;
        ref.current.emissiveIntensity = fanTargetInt * curMix;
        if (!active) {
          ref.current.color.copy(offFanColor);
          ref.current.emissive.setHex(0x000000);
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
    setMat(rgbFanTopRef.current, 0.22, offFanColor);
    setMat(rgbFanBotRef.current, 0.36, offFanColor);
    setMat(rgbFrontFan1Ref.current, 0.18, offFanColor);
    setMat(rgbFrontFan2Ref.current, 0.34, offFanColor);
    setMat(rgbFrontFan3Ref.current, 0.5, offFanColor);
    setMat(rgbRamRef.current, 0.52, ledBaseColor);
    setMat(rgbPumpRef.current, 0.64);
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

  const fanR = Math.min(d, bodyH) * (isSff ? 0.135 : 0.115);

  return (
    <group>
      {shelfEnabled && (
        <group>
          {/* Under-desk steel suspension cradle & top mounting brackets */}
          <mesh position={[0, -0.006, 0]} castShadow receiveShadow>
            <boxGeometry args={[w + 0.024, 0.012, d * 0.86]} />
            <meshPhysicalMaterial color="#1f2530" roughness={0.38} metalness={0.75} />
          </mesh>
          {[-w / 2 - 0.008, w / 2 + 0.008].map((sx, i) => (
            <mesh key={i} position={[sx, h / 2 + 0.008, 0]} castShadow>
              <boxGeometry args={[0.012, h + 0.028, 0.042]} />
              <meshPhysicalMaterial color="#2d3442" roughness={0.32} metalness={0.82} />
            </mesh>
          ))}
          <mesh position={[0, h + 0.018, 0]} castShadow>
            <boxGeometry args={[w + 0.06, 0.008, 0.048]} />
            <meshPhysicalMaterial color="#252c38" roughness={0.35} metalness={0.8} />
          </mesh>
        </group>
      )}

      {/* Case feet (style-specific: brass-ring Nordic, machined workstation rails, or rubber/aluminum cylinders) */}
      {(
        [
          [-w * 0.36, -d * 0.38],
          [w * 0.36, -d * 0.38],
          [-w * 0.36, d * 0.38],
          [w * 0.36, d * 0.38],
        ] as const
      ).map(([fx, fz], i) => (
        <group key={i} position={[fx, footH / 2, fz]}>
          <mesh castShadow>
            <cylinderGeometry args={[isWorkstation ? 0.017 : 0.014, isWorkstation ? 0.019 : 0.016, footH, 16]} />
            <meshPhysicalMaterial
              color={isWorkstation ? "#6c7482" : "#12151b"}
              roughness={isWorkstation ? 0.28 : 0.68}
              metalness={isWorkstation ? 0.85 : 0.32}
            />
          </mesh>
          {isNordic && (
            <mesh position={[0, -footH * 0.12, 0]}>
              <cylinderGeometry args={[0.0155, 0.016, footH * 0.35, 16]} />
              <meshPhysicalMaterial color="#c8a26a" roughness={0.28} metalness={0.85} />
            </mesh>
          )}
        </group>
      ))}

      {/* Main rounded chassis shell */}
      <mesh
        position={[0, bodyCY, 0]}
        geometry={getRoundedBoxGeometry(w, bodyH, d, isSff ? 0.008 : 0.005)}
        castShadow
        receiveShadow
      >
        <meshPhysicalMaterial
          color={finishColor}
          metalness={isSff || isWorkstation ? 0.65 : 0.42}
          roughness={isSff || isWorkstation ? 0.34 : 0.48}
          clearcoat={isFishtank ? 0.25 : 0.14}
          clearcoatRoughness={0.42}
        />
      </mesh>

      {/* Top magnetic dust filter / radiator vent */}
      <mesh position={[0, h + 0.001, -d * 0.05]}>
        <boxGeometry args={[w * 0.76, 0.002, d * 0.68]} />
        <meshStandardMaterial
          color="#141820"
          map={dotMeshTex ?? honeycombTex ?? undefined}
          roughness={0.7}
          metalness={0.32}
        />
      </mesh>

      {/* Top-front I/O panel (power button + USB-C + USB-A + audio jacks) */}
      <group position={[0, h + 0.0015, d * 0.38]}>
        <mesh position={[-w * 0.24, 0, 0]}>
          <cylinderGeometry args={[0.006, 0.006, 0.0025, 16]} />
          <meshStandardMaterial
            ref={rgbPowerMatRef}
            color={ledColor}
            emissive={ledColor}
            emissiveIntensity={1.3}
          />
        </mesh>
        <mesh position={[-w * 0.1, 0, 0]}>
          <boxGeometry args={[0.012, 0.002, 0.004]} />
          <meshStandardMaterial color="#0b0d12" roughness={0.5} />
        </mesh>
        <mesh position={[-w * 0.02, 0, 0]}>
          <boxGeometry args={[0.014, 0.002, 0.005]} />
          <meshStandardMaterial color="#1f6feb" roughness={0.4} />
        </mesh>
      </group>

      {/* FRONT FASCIA — distinct architecture per chassis style */}
      <group position={[0, bodyCY, d / 2 + 0.001]}>
        {isFishtank && (
          <>
            {/* Pillar-less panoramic front glass viewing into the intake fans */}
            <mesh position={[-w * 0.07, 0, 0.0005]}>
              <planeGeometry args={[w * 0.74, bodyH * 0.88]} />
              <meshStandardMaterial color="#090c12" roughness={0.85} />
            </mesh>
            {/* Right-side dual-chamber brushed aluminum trim column */}
            <mesh position={[w * 0.38, 0, 0.0025]}>
              <boxGeometry args={[w * 0.16, bodyH * 0.92, 0.005]} />
              <meshPhysicalMaterial color={finishColor} roughness={0.34} metalness={0.58} />
            </mesh>
            {/* Front glass panel */}
            <mesh position={[-w * 0.07, 0, 0.005]}>
              <planeGeometry args={[w * 0.75, bodyH * 0.89]} />
              <meshPhysicalMaterial
                ref={frontGlassMatRef}
                color="#0b1018"
                metalness={0.14}
                roughness={0.05}
                transparent
                opacity={rgbOn ? 0.16 : 0.28}
                clearcoat={1}
                depthWrite={false}
              />
            </mesh>
            {/* Vertical RGB edge diffuser strip */}
            <mesh position={[w * 0.295, 0, 0.0055]} userData={{ skipToon: true }}>
              <boxGeometry args={[0.006, bodyH * 0.86, 0.004]} />
              <meshStandardMaterial
                ref={rgbStripMatRef}
                color={ledColor}
                emissive={ledColor}
                emissiveIntensity={rgbOn ? Math.max(ledIntensity * 1.9, isDark ? 2.8 : 2.2) : ledIntensity * 1.6}
                toneMapped={false}
              />
            </mesh>
          </>
        )}

        {isAirflow && (
          <>
            {/* Recessed dark intake cavity */}
            <mesh position={[0, 0, 0.0004]}>
              <planeGeometry args={[w * 0.84, bodyH * 0.88]} />
              <meshStandardMaterial color="#0b0e14" roughness={0.88} />
            </mesh>
            {/* 3 stacked front intake fan rings visible behind the honeycomb mesh */}
            {[
              { y: 0.26, ref: rgbFrontFan1Ref, col: "#38bdf8" },
              { y: 0.0, ref: rgbFrontFan2Ref, col: "#a855f7" },
              { y: -0.26, ref: rgbFrontFan3Ref, col: "#00f57a" },
            ].map((f, idx) => (
              <mesh key={idx} position={[0, bodyH * f.y, 0.0014]} userData={{ skipToon: true, skipOutline: true }}>
                <ringGeometry args={[w * 0.24, w * 0.34, 24]} />
                <meshStandardMaterial
                  ref={f.ref}
                  color={rgbOn ? f.col : "#262e3d"}
                  emissive={rgbOn ? f.col : "#000000"}
                  emissiveIntensity={rgbOn ? (isDark ? 2.6 : 1.8) : 0}
                  roughness={0.45}
                  toneMapped={!rgbOn}
                />
              </mesh>
            ))}
            {/* Perforated honeycomb front mesh grill */}
            <mesh position={[0, 0, 0.0028]}>
              <planeGeometry args={[w * 0.84, bodyH * 0.88]} />
              <meshPhysicalMaterial
                map={honeycombTex ?? undefined}
                color="#d8dee8"
                roughness={0.55}
                metalness={0.48}
                transparent
                opacity={0.86}
              />
            </mesh>
            {/* Bottom accent LED bar */}
            <mesh position={[0, -bodyH * 0.455, 0.004]} userData={{ skipToon: true }}>
              <boxGeometry args={[w * 0.72, 0.007, 0.004]} />
              <meshStandardMaterial
                ref={rgbStripMatRef}
                color={ledColor}
                emissive={ledColor}
                emissiveIntensity={rgbOn ? Math.max(ledIntensity * 1.9, isDark ? 2.8 : 2.2) : ledIntensity * 1.6}
                toneMapped={false}
              />
            </mesh>
          </>
        )}

        {isNordic && (
          <>
            {/* Dark acoustic backing behind the wooden slats */}
            <mesh position={[0, 0, 0.0005]}>
              <planeGeometry args={[w * 0.86, bodyH * 0.88]} />
              <meshStandardMaterial color="#0c0e12" roughness={0.88} />
            </mesh>
            {/* 7 vertical walnut wood slats (Nordic wood-slat aesthetic) */}
            {[-3, -2, -1, 0, 1, 2, 3].map((slot) => (
              <mesh key={slot} position={[slot * (w * 0.115), 0, 0.0045]} castShadow>
                <boxGeometry args={[w * 0.072, bodyH * 0.87, 0.008]} />
                <meshPhysicalMaterial
                  map={walnutSlatTex ?? undefined}
                  color="#c28d5e"
                  roughness={0.56}
                  metalness={0.04}
                  clearcoat={0.18}
                />
              </mesh>
            ))}
            {/* Warm brass accent trim bar at top of fascia */}
            <mesh position={[0, bodyH * 0.455, 0.0045]}>
              <boxGeometry args={[w * 0.84, 0.005, 0.005]} />
              <meshPhysicalMaterial color="#c8a26a" roughness={0.28} metalness={0.86} />
            </mesh>
            {/* Subtle warm/accent power indicator strip */}
            <mesh position={[0, -bodyH * 0.455, 0.004]} userData={{ skipToon: true }}>
              <boxGeometry args={[w * 0.34, 0.004, 0.003]} />
              <meshStandardMaterial
                ref={rgbStripMatRef}
                color={ledColor}
                emissive={ledColor}
                emissiveIntensity={rgbOn ? Math.max(ledIntensity * 1.7, 2.0) : ledIntensity * 1.2}
                toneMapped={false}
              />
            </mesh>
          </>
        )}

        {isSff && (
          <>
            {/* Minimal CNC anodized front slab with vertical chamfer groove */}
            <mesh position={[0, 0, 0.002]}>
              <boxGeometry args={[w * 0.92, bodyH * 0.92, 0.004]} />
              <meshPhysicalMaterial color={finishColor} roughness={0.28} metalness={0.74} />
            </mesh>
            {/* Center CNC reveal seam */}
            <mesh position={[0, 0, 0.0045]}>
              <boxGeometry args={[0.003, bodyH * 0.82, 0.001]} />
              <meshStandardMaterial color="#090c11" roughness={0.85} />
            </mesh>
            {/* Compact subtle LED accent pill */}
            <mesh position={[0, -bodyH * 0.36, 0.0048]} userData={{ skipToon: true }}>
              <boxGeometry args={[w * 0.24, 0.005, 0.003]} />
              <meshStandardMaterial
                ref={rgbStripMatRef}
                color={ledColor}
                emissive={ledColor}
                emissiveIntensity={rgbOn ? Math.max(ledIntensity * 1.8, 2.2) : ledIntensity * 1.5}
                toneMapped={false}
              />
            </mesh>
          </>
        )}

        {isWorkstation && (
          <>
            {/* Recessed acoustic intake channel */}
            <mesh position={[0, 0, 0.0005]}>
              <planeGeometry args={[w * 0.84, bodyH * 0.88]} />
              <meshStandardMaterial color="#0d1016" roughness={0.82} />
            </mesh>
            {/* Horizontal machined louver fins */}
            {[-0.36, -0.24, -0.12, 0, 0.12, 0.24, 0.36].map((yFrac, idx) => (
              <mesh key={idx} position={[0, bodyH * yFrac, 0.0035]}>
                <boxGeometry args={[w * 0.8, 0.009, 0.006]} />
                <meshPhysicalMaterial color="#303846" roughness={0.34} metalness={0.72} />
              </mesh>
            ))}
            {/* Precision status LED bar */}
            <mesh position={[0, bodyH * 0.44, 0.0045]} userData={{ skipToon: true }}>
              <boxGeometry args={[w * 0.68, 0.006, 0.003]} />
              <meshStandardMaterial
                ref={rgbStripMatRef}
                color={ledColor}
                emissive={ledColor}
                emissiveIntensity={rgbOn ? Math.max(ledIntensity * 1.8, 2.2) : ledIntensity * 1.4}
                toneMapped={false}
              />
            </mesh>
          </>
        )}
      </group>

      {/* Solid side panel perforated dots for SFF when in solid mode */}
      {panelLook === "solid" && isSff && dotMeshTex && (
        <mesh position={[-w / 2 - 0.0008, bodyCY, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[d * 0.86, bodyH * 0.84]} />
          <meshPhysicalMaterial map={dotMeshTex} roughness={0.42} metalness={0.58} />
        </mesh>
      )}

      {/* GLASS SIDE PANEL + HIGH-DETAIL TEXTURED 3D INTERNALS */}
      {panelLook === "smoked_glass" && (
        <group position={[-w / 2, bodyCY, 0]} rotation={[0, -Math.PI / 2, 0]}>
          {/* Dark interior cavity backdrop */}
          <mesh position={[0, 0, 0.0008]}>
            <planeGeometry args={[d * 0.88, bodyH * 0.88]} />
            <meshStandardMaterial color="#070a0f" roughness={0.88} />
          </mesh>

          {/* Textured Motherboard PCB (VRM heatsinks, copper traces, PCIe slots, M.2 shield, CMOS battery) */}
          <mesh position={[-d * 0.08, showPsuShroud ? bodyH * 0.07 : bodyH * 0.02, 0.002]}>
            <planeGeometry args={[d * 0.56, bodyH * (showPsuShroud ? 0.62 : 0.74)]} />
            <meshStandardMaterial
              map={moboTex}
              roughness={0.46}
              metalness={0.34}
            />
          </mesh>

          {/* 3D Brushed VRM Heatsinks (top + left of CPU socket) */}
          <mesh position={[-d * 0.14, bodyH * 0.29, 0.005]}>
            <boxGeometry args={[d * 0.22, bodyH * 0.055, 0.006]} />
            <meshPhysicalMaterial color="#2c3442" roughness={0.32} metalness={0.78} />
          </mesh>
          <mesh position={[-d * 0.29, bodyH * 0.14, 0.005]}>
            <boxGeometry args={[d * 0.075, bodyH * 0.26, 0.006]} />
            <meshPhysicalMaterial color="#252c38" roughness={0.34} metalness={0.72} />
          </mesh>

          {/* 4x 3D DDR5 RAM sticks with top RGB light diffusers */}
          {[0, 1, 2, 3].map((slot) => (
            <group key={slot} position={[d * 0.03 + slot * 0.011, bodyH * 0.14, 0.0055]}>
              <mesh>
                <boxGeometry args={[0.0055, bodyH * 0.21, 0.006]} />
                <meshPhysicalMaterial color="#181e28" roughness={0.38} metalness={0.62} />
              </mesh>
              <mesh position={[0, 0, 0.0036]} userData={{ skipToon: true, skipOutline: true }}>
                <boxGeometry args={[0.0038, bodyH * 0.195, 0.0022]} />
                <meshStandardMaterial
                  ref={slot === 0 ? rgbRamRef : undefined}
                  color={ledColor}
                  emissive={ledColor}
                  emissiveIntensity={rgbOn ? (isDark ? 2.5 : 1.7) : 0.45}
                  toneMapped={false}
                />
              </mesh>
            </group>
          ))}

          {/* CPU COOLER: AIO Pump with live OLED readout + braided tubes OR Dual-Tower Air Cooler */}
          {useAio ? (
            <group>
              {/* Top radiator fin-block */}
              <mesh position={[0, bodyH * 0.405, 0.0045]}>
                <boxGeometry args={[d * 0.68, bodyH * 0.05, 0.008]} />
                <meshStandardMaterial color="#141922" roughness={0.55} metalness={0.55} />
              </mesh>
              {/* Curved braided coolant tubes */}
              <mesh geometry={aioTube1Geo}>
                <meshStandardMaterial color="#171b24" roughness={0.78} metalness={0.12} />
              </mesh>
              <mesh geometry={aioTube2Geo}>
                <meshStandardMaterial color="#1b202b" roughness={0.78} metalness={0.12} />
              </mesh>
              {/* AIO pump housing */}
              <mesh position={[-d * 0.10, bodyH * 0.12, 0.0065]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.029, 0.031, 0.009, 24]} />
                <meshPhysicalMaterial color="#151922" roughness={0.32} metalness={0.62} clearcoat={0.5} />
              </mesh>
              {/* Live OLED temperature readout dial */}
              <mesh position={[-d * 0.10, bodyH * 0.12, 0.0114]} userData={{ skipToon: true, skipOutline: true }}>
                <circleGeometry args={[0.022, 24]} />
                <meshBasicMaterial map={aioLcdTex} toneMapped={false} />
              </mesh>
              {/* RGB pump halo ring */}
              <mesh
                ref={rgbPumpMeshRef}
                visible={rgbOn}
                position={[-d * 0.10, bodyH * 0.12, 0.0116]}
                userData={{ skipToon: true, skipOutline: true }}
              >
                <ringGeometry args={[0.022, 0.0285, 28]} />
                <meshStandardMaterial
                  ref={rgbPumpRef}
                  color="#e040fb"
                  emissive="#e040fb"
                  emissiveIntensity={rgbOn ? (isDark ? 2.8 : 1.9) : 0}
                  side={THREE.DoubleSide}
                  toneMapped={false}
                />
              </mesh>
            </group>
          ) : (
            <group position={[-d * 0.10, bodyH * 0.12, 0.0075]}>
              {/* Dual-tower brushed aluminum fin stack */}
              <mesh>
                <boxGeometry args={[0.068, 0.072, 0.012]} />
                <meshPhysicalMaterial color="#272e3b" roughness={0.36} metalness={0.78} />
              </mesh>
              {/* 6 copper heatpipe end-caps */}
              {[-0.022, -0.013, -0.004, 0.004, 0.013, 0.022].map((hx, idx) => (
                <mesh key={idx} position={[hx, 0.024, 0.0065]} rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.0026, 0.0026, 0.0025, 10]} />
                  <meshPhysicalMaterial color="#d48454" roughness={0.28} metalness={0.88} />
                </mesh>
              ))}
              {/* Subtle center heatsink badge */}
              <mesh position={[0, -0.006, 0.0065]}>
                <boxGeometry args={[0.036, 0.012, 0.0015]} />
                <meshPhysicalMaterial color="#6e7788" roughness={0.25} metalness={0.85} />
              </mesh>
            </group>
          )}

          {/* Chunky 3D RTX-style GPU with procedural shroud/fin texture + backplate + braided PCIe cable */}
          <group position={[-d * 0.06, showPsuShroud ? -bodyH * 0.095 : -bodyH * 0.18, 0.0085]}>
            {/* Main GPU shroud with exposed silver fin-stack & RTX badge texture */}
            <mesh>
              <boxGeometry args={[d * 0.56, 0.036, 0.011]} />
              <meshPhysicalMaterial
                map={gpuTex}
                roughness={0.36}
                metalness={0.58}
                clearcoat={0.25}
              />
            </mesh>
            {/* Brushed aluminum top backplate */}
            <mesh position={[0, 0.0195, -0.001]}>
              <boxGeometry args={[d * 0.565, 0.003, 0.011]} />
              <meshPhysicalMaterial color="#384152" roughness={0.3} metalness={0.82} />
            </mesh>
            {/* GPU side RGB accent bar */}
            <mesh
              ref={rgbGpuMeshRef}
              visible={rgbOn}
              position={[-d * 0.04, 0.004, 0.0062]}
              userData={{ skipToon: true, skipOutline: true }}
            >
              <boxGeometry args={[d * 0.42, 0.005, 0.002]} />
              <meshStandardMaterial
                ref={rgbGpuRef}
                color="#38bdf8"
                emissive="#38bdf8"
                emissiveIntensity={rgbOn ? (isDark ? 2.6 : 1.7) : 0}
                toneMapped={false}
              />
            </mesh>
          </group>

          {/* Curved 12VHPWR braided GPU power cable */}
          {showPsuShroud && (
            <mesh geometry={gpuCableGeo}>
              <meshStandardMaterial color="#1a1f29" roughness={0.78} metalness={0.14} />
            </mesh>
          )}

          {/* Textured PSU shroud with 850W Platinum window & louvers */}
          {showPsuShroud && (
            <mesh position={[0, -bodyH * 0.34, 0.0065]}>
              <boxGeometry args={[d * 0.84, bodyH * 0.16, 0.009]} />
              <meshPhysicalMaterial
                map={psuTex}
                roughness={0.44}
                metalness={0.46}
              />
            </mesh>
          )}

          {/* Spinning 3D Case Fans with RGB halo rings */}
          <CaseFanRotor
            position={[d * 0.31, bodyH * 0.14, 0.005]}
            radius={fanR}
            rgbOn={rgbOn}
            reducedMotion={reducedMotion}
            ringMatRef={rgbFanTopRef}
            fallbackColor="#00f57a"
            isDark={isDark}
            speed={4.4}
          />
          <CaseFanRotor
            position={[d * 0.31, -bodyH * 0.11, 0.005]}
            radius={fanR}
            rgbOn={rgbOn}
            reducedMotion={reducedMotion}
            ringMatRef={rgbFanBotRef}
            fallbackColor="#38bdf8"
            isDark={isDark}
            speed={4.0}
          />
          <CaseFanRotor
            position={[-d * 0.33, bodyH * 0.18, 0.005]}
            radius={fanR * 0.88}
            rgbOn={rgbOn}
            reducedMotion={reducedMotion}
            ringMatRef={rgbRearFanRef}
            fallbackColor="#ff2a6d"
            isDark={isDark}
            speed={4.8}
          />

          {/* Clearer framed tempered glass panel (depthWrite=false so internals stay sharp) */}
          <mesh position={[0, 0, 0.0135]}>
            <planeGeometry args={[d * 0.89, bodyH * 0.89]} />
            <meshPhysicalMaterial
              ref={glassMatRef}
              color="#0b1018"
              metalness={0.14}
              roughness={0.05}
              transparent
              opacity={rgbOn ? 0.16 : 0.28}
              clearcoat={1}
              depthWrite={false}
            />
          </mesh>

          {/* 4 corner knurled tempered-glass thumbscrews */}
          {(
            [
              [-d * 0.42, bodyH * 0.41],
              [d * 0.42, bodyH * 0.41],
              [-d * 0.42, -bodyH * 0.41],
              [d * 0.42, -bodyH * 0.41],
            ] as const
          ).map(([tx, ty], idx) => (
            <mesh key={idx} position={[tx, ty, 0.0145]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.0048, 0.0048, 0.003, 12]} />
              <meshPhysicalMaterial color="#6e7788" roughness={0.3} metalness={0.85} />
            </mesh>
          ))}

          {/* Lightweight additive RGB interior glow */}
          <mesh
            ref={rgbInteriorMeshRef}
            visible={rgbOn}
            position={[0, 0, 0.0155]}
            userData={{ skipToon: true, skipOutline: true }}
          >
            <planeGeometry args={[d * 0.9, bodyH * 0.88]} />
            <meshBasicMaterial
              ref={rgbInteriorGlowRef}
              map={glowTex}
              color="#7c3aed"
              transparent
              opacity={rgbOn ? (isDark ? 0.46 : 0.22) : 0}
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

      {/* Two 2.4 GHz wireless peripheral dongles plugged into top-front I/O */}
      <WirelessDongle position={[w * 0.14, h + 0.001, d * 0.36]} accentColor="#38bdf8" />
      <WirelessDongle position={[w * 0.27, h + 0.001, d * 0.36]} accentColor="#e58f3c" />
      <MarkPlane
        item={item}
        baseSize={Math.min(d, h)}
        position={[-w / 2 - 0.016, bodyCY, 0]}
        rotation={[0, -Math.PI / 2, 0]}
      />
    </group>
  );
}

export function PrinterModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const style: PrinterStyleKind = item.printerStyle ?? "all_in_one";
  const body = item.finishColor ?? (style === "photo_pro" ? "#1e232d" : "#d7dae0");
  const trim = style === "photo_pro" ? "#3a4250" : "#3d434d";
  const accent = item.accentColor ?? "#38bdf8";

  if (style === "laser_office") {
    return (
      <group>
        {/* Main compact laser body */}
        <mesh
          position={[0, h * 0.45, 0]}
          geometry={getRoundedBoxGeometry(w, h * 0.9, d, 0.007, 2)}
          castShadow
          receiveShadow
        >
          <meshPhysicalMaterial color={body} roughness={0.42} metalness={0.12} clearcoat={0.16} />
        </mesh>
        {/* Recessed top-center output tray */}
        <mesh position={[0, h * 0.905, 0.01]} rotation={[0.08, 0, 0]}>
          <boxGeometry args={[w * 0.72, 0.008, d * 0.62]} />
          <meshStandardMaterial color={trim} roughness={0.55} />
        </mesh>
        {/* Printed page resting in top output bin */}
        <mesh position={[0, h * 0.92, 0.025]} rotation={[0.1, 0, 0]} userData={{ skipOutline: true, skipToon: true }}>
          <boxGeometry args={[w * 0.56, 0.0018, d * 0.46]} />
          <meshStandardMaterial color="#f4f7fb" roughness={0.85} />
        </mesh>
        {/* Pull-out bottom paper cassette with grip handle */}
        <mesh position={[0, h * 0.18, d / 2 + 0.003]} castShadow>
          <boxGeometry args={[w * 0.78, h * 0.24, 0.012]} />
          <meshPhysicalMaterial color={body} roughness={0.46} metalness={0.1} />
        </mesh>
        <mesh position={[0, h * 0.2, d / 2 + 0.01]}>
          <boxGeometry args={[w * 0.24, h * 0.06, 0.004]} />
          <meshStandardMaterial color={trim} roughness={0.55} />
        </mesh>
        {/* Front angled status bar + mono LCD */}
        <mesh position={[0, h * 0.74, d / 2 + 0.006]} rotation={[-0.36, 0, 0]}>
          <boxGeometry args={[w * 0.86, h * 0.18, 0.012]} />
          <meshStandardMaterial color={trim} roughness={0.44} />
        </mesh>
        <mesh position={[-w * 0.16, h * 0.75, d / 2 + 0.014]} rotation={[-0.36, 0, 0]} userData={{ skipToon: true }}>
          <planeGeometry args={[w * 0.26, h * 0.1]} />
          <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.85} />
        </mesh>
        {[0.14, 0.24, 0.34].map((fx, idx) => (
          <mesh key={idx} position={[w * fx, h * 0.75, d / 2 + 0.014]} rotation={[Math.PI / 2 - 0.36, 0, 0]}>
            <cylinderGeometry args={[0.006, 0.006, 0.004, 12]} />
            <meshStandardMaterial color={idx === 2 ? "#22c55e" : "#cbd5e1"} roughness={0.4} />
          </mesh>
        ))}
      </group>
    );
  }

  if (style === "photo_pro") {
    return (
      <group>
        {/* Wide studio chassis */}
        <mesh
          position={[0, h * 0.38, 0]}
          geometry={getRoundedBoxGeometry(w, h * 0.76, d, 0.008, 2)}
          castShadow
          receiveShadow
        >
          <meshPhysicalMaterial color={body} roughness={0.38} metalness={0.28} clearcoat={0.22} />
        </mesh>
        {/* Brushed silver pro accent band */}
        <mesh position={[0, h * 0.62, d / 2 + 0.002]}>
          <boxGeometry args={[w * 0.96, h * 0.06, 0.004]} />
          <meshPhysicalMaterial color="#8d96a6" roughness={0.28} metalness={0.82} />
        </mesh>
        {/* Rear fine-art paper feed easel + sheet */}
        <mesh position={[0, h * 0.88, -d * 0.3]} rotation={[-0.42, 0, 0]} castShadow>
          <boxGeometry args={[w * 0.68, h * 0.42, 0.008]} />
          <meshPhysicalMaterial color={trim} roughness={0.48} metalness={0.3} />
        </mesh>
        <mesh position={[0, h * 0.92, -d * 0.27]} rotation={[-0.42, 0, 0]} userData={{ skipOutline: true, skipToon: true }}>
          <boxGeometry args={[w * 0.6, h * 0.38, 0.002]} />
          <meshStandardMaterial color="#fafbfd" roughness={0.3} />
        </mesh>
        {/* Front extendable photo output tray with glossy print */}
        <mesh position={[0, h * 0.14, d / 2 + d * 0.14]} castShadow>
          <boxGeometry args={[w * 0.78, h * 0.07, d * 0.28]} />
          <meshPhysicalMaterial color={trim} roughness={0.42} metalness={0.32} />
        </mesh>
        <mesh position={[0, h * 0.19, d / 2 + d * 0.14]} userData={{ skipOutline: true, skipToon: true }}>
          <boxGeometry args={[w * 0.58, 0.002, d * 0.26]} />
          <meshPhysicalMaterial color="#eef2f8" roughness={0.12} clearcoat={0.9} />
        </mesh>
        {/* Pro color OLED + CMYK ink status LEDs */}
        <mesh position={[w * 0.33, h * 0.44, d / 2 + 0.004]} userData={{ skipToon: true }}>
          <planeGeometry args={[w * 0.16, h * 0.14]} />
          <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.9} />
        </mesh>
        {["#06b6d4", "#ec4899", "#facc15", "#e2e8f0"].map((c, idx) => (
          <mesh key={idx} position={[-w * 0.38 + idx * 0.016, h * 0.44, d / 2 + 0.004]} userData={{ skipToon: true }}>
            <circleGeometry args={[0.0032, 10]} />
            <meshStandardMaterial color={c} emissive={c} emissiveIntensity={1.2} />
          </mesh>
        ))}
      </group>
    );
  }

  // Default: all_in_one multifunction printer with ADF
  return (
    <group>
      <mesh
        position={[0, h * 0.34, 0]}
        geometry={getRoundedBoxGeometry(w, h * 0.68, d, 0.006, 2)}
        castShadow
        receiveShadow
      >
        <meshPhysicalMaterial color={body} roughness={0.42} metalness={0.12} clearcoat={0.18} />
      </mesh>
      {/* Flatbed scanner unit & ADF top module */}
      <mesh position={[0, h * 0.76, -d * 0.02]} castShadow>
        <boxGeometry args={[w * 0.96, h * 0.16, d * 0.94]} />
        <meshPhysicalMaterial color={trim} roughness={0.5} metalness={0.25} />
      </mesh>
      <mesh position={[-w * 0.08, h * 0.89, -d * 0.04]} castShadow>
        <boxGeometry args={[w * 0.72, h * 0.12, d * 0.76]} />
        <meshPhysicalMaterial color={body} roughness={0.44} metalness={0.12} />
      </mesh>
      {/* Recessed paper output bay */}
      <mesh position={[0, h * 0.56, d / 2 + 0.002]} userData={{ skipOutline: true, skipToon: true }}>
        <boxGeometry args={[w * 0.62, h * 0.1, 0.004]} />
        <meshStandardMaterial color="#101216" roughness={0.55} />
      </mesh>
      <mesh position={[0, h * 0.15, d / 2 + d * 0.09]} castShadow>
        <boxGeometry args={[w * 0.74, h * 0.09, d * 0.2]} />
        <meshPhysicalMaterial color={body} roughness={0.45} metalness={0.1} />
      </mesh>
      <mesh position={[0, h * 0.21, d / 2 + d * 0.1]} rotation={[-0.1, 0, 0]} userData={{ skipOutline: true, skipToon: true }}>
        <boxGeometry args={[w * 0.58, 0.0015, d * 0.24]} />
        <meshStandardMaterial color="#f5f7fa" roughness={0.85} />
      </mesh>
      <mesh position={[0, h * 0.98, -d * 0.3]} rotation={[-0.62, 0, 0]} userData={{ skipOutline: true, skipToon: true }}>
        <boxGeometry args={[w * 0.62, 0.0015, d * 0.4]} />
        <meshStandardMaterial color="#eef1f6" roughness={0.85} />
      </mesh>
      {/* Tilted front touchscreen bezel */}
      <mesh position={[w * 0.34, h * 0.7, d / 2 + 0.006]} rotation={[-0.3, 0, 0]} userData={{ skipOutline: true, skipToon: true }}>
        <boxGeometry args={[w * 0.22, h * 0.16, 0.008]} />
        <meshStandardMaterial color={trim} roughness={0.4} />
      </mesh>
      <mesh position={[w * 0.34, h * 0.71, d / 2 + 0.011]} rotation={[-0.3, 0, 0]} userData={{ skipOutline: true, skipToon: true }}>
        <planeGeometry args={[w * 0.15, h * 0.1]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.8} roughness={0.3} />
      </mesh>
    </group>
  );
}

export function Printer3dModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const style: Printer3dStyleKind = item.printer3dStyle ?? "corexy_enclosed";
  const frame = item.finishColor ?? "#1d2129";
  const accent = item.accentColor ?? "#38bdf8";
  const peiTex = useMemo(() => getPeiBedTexture(), []);

  if (style === "corexy_enclosed") {
    const pillar = 0.022;
    const innerW = w - pillar * 2;
    const innerD = d - pillar * 2;
    const bedY = h * 0.24;
    const gantryY = h * 0.76;
    return (
      <group>
        {/* Base plinth & top collar */}
        <mesh position={[0, h * 0.05, 0]} geometry={getRoundedBoxGeometry(w, h * 0.1, d, 0.006, 2)} castShadow receiveShadow>
          <meshPhysicalMaterial color={frame} roughness={0.36} metalness={0.62} />
        </mesh>
        <mesh position={[0, h * 0.94, 0]} geometry={getRoundedBoxGeometry(w, h * 0.12, d, 0.006, 2)} castShadow>
          <meshPhysicalMaterial color={frame} roughness={0.36} metalness={0.62} />
        </mesh>
        {/* 4 chamfered corner aluminum pillars */}
        {([-1, 1] as const).map((sx) =>
          ([-1, 1] as const).map((sz) => (
            <mesh key={`${sx}-${sz}`} position={[sx * (w / 2 - pillar / 2), h * 0.5, sz * (d / 2 - pillar / 2)]} castShadow>
              <boxGeometry args={[pillar, h * 0.86, pillar]} />
              <meshPhysicalMaterial color={frame} roughness={0.32} metalness={0.72} />
            </mesh>
          )),
        )}
        {/* Solid dark back & right side panels */}
        <mesh position={[0, h * 0.5, -d / 2 + 0.004]}>
          <boxGeometry args={[innerW, h * 0.8, 0.006]} />
          <meshPhysicalMaterial color="#131720" roughness={0.55} metalness={0.42} />
        </mesh>
        <mesh position={[w / 2 - 0.004, h * 0.5, 0]}>
          <boxGeometry args={[0.006, h * 0.8, innerD]} />
          <meshPhysicalMaterial color={frame} roughness={0.42} metalness={0.55} />
        </mesh>
        {/* Textured PEI heated build plate + active 3D print */}
        <mesh position={[0, bedY, 0]} castShadow>
          <boxGeometry args={[innerW * 0.82, 0.012, innerD * 0.82]} />
          <meshStandardMaterial map={peiTex} roughness={0.45} metalness={0.45} />
        </mesh>
        <mesh position={[-w * 0.06, bedY + 0.028, 0.01]} castShadow>
          <boxGeometry args={[w * 0.18, 0.044, d * 0.18]} />
          <meshPhysicalMaterial color={accent} roughness={0.46} metalness={0.08} />
        </mesh>
        {/* CoreXY carbon rods + stealth toolhead */}
        <mesh position={[0, gantryY, 0]}>
          <boxGeometry args={[innerW * 0.92, 0.014, 0.018]} />
          <meshPhysicalMaterial color="#2b3240" roughness={0.35} metalness={0.75} />
        </mesh>
        <mesh position={[w * 0.08, gantryY - 0.024, 0.01]} castShadow>
          <boxGeometry args={[0.052, 0.058, 0.048]} />
          <meshPhysicalMaterial color="#242a35" roughness={0.35} metalness={0.62} />
        </mesh>
        <mesh position={[w * 0.08, gantryY - 0.024, 0.036]} userData={{ skipToon: true }}>
          <boxGeometry args={[0.032, 0.005, 0.003]} />
          <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.6} toneMapped={false} />
        </mesh>
        {/* Smoked glass front door & left window + top glass lid */}
        <mesh position={[0, h * 0.5, d / 2 - 0.003]}>
          <planeGeometry args={[innerW, h * 0.78]} />
          <meshPhysicalMaterial color="#0c121a" roughness={0.06} metalness={0.14} transparent opacity={0.28} clearcoat={1} depthWrite={false} />
        </mesh>
        <mesh position={[-w / 2 + 0.003, h * 0.5, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[innerD, h * 0.78]} />
          <meshPhysicalMaterial color="#0c121a" roughness={0.06} metalness={0.14} transparent opacity={0.24} clearcoat={1} depthWrite={false} />
        </mesh>
        <mesh position={[0, h + 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[innerW, innerD]} />
          <meshPhysicalMaterial color="#0c121a" roughness={0.06} metalness={0.14} transparent opacity={0.28} clearcoat={1} depthWrite={false} />
        </mesh>
        {/* Top-front color touchscreen */}
        <mesh position={[w * 0.22, h * 0.94, d / 2 + 0.004]} userData={{ skipToon: true }}>
          <planeGeometry args={[w * 0.28, h * 0.075]} />
          <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.85} />
        </mesh>
      </group>
    );
  }

  if (style === "resin_sla") {
    const baseH = h * 0.26;
    const hoodH = h * 0.72;
    return (
      <group>
        {/* Anodized tapered base */}
        <mesh
          position={[0, baseH / 2, 0]}
          geometry={getRoundedBoxGeometry(w, baseH, d, 0.008, 2)}
          castShadow
          receiveShadow
        >
          <meshPhysicalMaterial color={frame} roughness={0.34} metalness={0.68} />
        </mesh>
        {/* Front color touchscreen */}
        <mesh position={[0, baseH * 0.5, d / 2 + 0.003]} userData={{ skipToon: true }}>
          <planeGeometry args={[w * 0.42, baseH * 0.52]} />
          <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.9} />
        </mesh>
        {/* Anodized resin vat with dark liquid resin */}
        <mesh position={[0, baseH + 0.018, 0.01]} castShadow>
          <boxGeometry args={[w * 0.74, 0.032, d * 0.66]} />
          <meshPhysicalMaterial color="#181c24" roughness={0.35} metalness={0.72} />
        </mesh>
        <mesh position={[0, baseH + 0.035, 0.01]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[w * 0.66, d * 0.56]} />
          <meshPhysicalMaterial color="#1a2b36" roughness={0.08} metalness={0.2} clearcoat={1} />
        </mesh>
        {/* Vertical Z-axis linear rail column */}
        <mesh position={[0, baseH + hoodH * 0.46, -d * 0.28]} castShadow>
          <boxGeometry args={[w * 0.18, hoodH * 0.88, d * 0.14]} />
          <meshPhysicalMaterial color="#272e3a" roughness={0.32} metalness={0.78} />
        </mesh>
        {/* Cantilever build plate arm + inverted build platform */}
        <mesh position={[0, baseH + hoodH * 0.52, -d * 0.06]} castShadow>
          <boxGeometry args={[w * 0.16, 0.022, d * 0.36]} />
          <meshPhysicalMaterial color="#8c95a6" roughness={0.28} metalness={0.85} />
        </mesh>
        <mesh position={[0, baseH + hoodH * 0.46, 0.01]} castShadow>
          <boxGeometry args={[w * 0.56, 0.016, d * 0.44]} />
          <meshPhysicalMaterial color="#b5becb" roughness={0.28} metalness={0.86} />
        </mesh>
        {/* Translucent amber/tinted UV protective acrylic cover hood */}
        <mesh position={[0, baseH + hoodH / 2, 0]}>
          <boxGeometry args={[w * 0.94, hoodH, d * 0.94]} />
          <meshPhysicalMaterial
            color="#d97706"
            roughness={0.08}
            metalness={0.06}
            transparent
            opacity={0.32}
            clearcoat={0.95}
            depthWrite={false}
          />
        </mesh>
      </group>
    );
  }

  // Default: bedslinger open-frame gantry with PEI plate & filament spool
  const bedY = h * 0.16;
  const gantryY = h * 0.56;
  const backZ = -d * 0.16;
  return (
    <group>
      <mesh position={[0, h * 0.04, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h * 0.08, d]} />
        <meshPhysicalMaterial color={frame} metalness={0.72} roughness={0.34} />
      </mesh>
      {/* PEI magnetic build plate */}
      <mesh position={[0, bedY, d * 0.04]} castShadow>
        <boxGeometry args={[w * 0.64, 0.012, d * 0.58]} />
        <meshStandardMaterial map={peiTex} metalness={0.45} roughness={0.45} />
      </mesh>
      <mesh position={[-w * 0.08, bedY + 0.022, d * 0.06]} castShadow>
        <boxGeometry args={[w * 0.2, 0.032, d * 0.18]} />
        <meshPhysicalMaterial color={accent} roughness={0.5} metalness={0.05} />
      </mesh>
      <mesh position={[-w * 0.08, bedY + 0.045, d * 0.06]} castShadow>
        <sphereGeometry args={[w * 0.07, 14, 10]} />
        <meshPhysicalMaterial color={accent} roughness={0.5} metalness={0.05} />
      </mesh>
      {/* Aluminum extrusion Z-towers + top crossbar */}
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
      {/* Direct-drive toolhead + brass nozzle */}
      <mesh position={[w * 0.12, gantryY - 0.02, backZ + d * 0.12]} castShadow>
        <boxGeometry args={[0.048, 0.052, 0.042]} />
        <meshPhysicalMaterial color="#262b33" metalness={0.6} roughness={0.35} />
      </mesh>
      <mesh position={[w * 0.12, gantryY - 0.054, backZ + d * 0.12]}>
        <cylinderGeometry args={[0.0025, 0.0085, 0.018, 10]} />
        <meshPhysicalMaterial color="#d4a259" metalness={0.85} roughness={0.28} />
      </mesh>
      {/* Top filament spool */}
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
      {/* Front angled control LCD */}
      <mesh position={[w * 0.34, h * 0.09, d / 2 + 0.012]} rotation={[-0.45, 0, 0]} castShadow>
        <boxGeometry args={[w * 0.24, h * 0.12, 0.016]} />
        <meshStandardMaterial color="#1a1e26" roughness={0.45} />
      </mesh>
      <mesh position={[w * 0.34, h * 0.095, d / 2 + 0.022]} rotation={[-0.45, 0, 0]} userData={{ skipToon: true }}>
        <planeGeometry args={[w * 0.18, h * 0.08]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.85} />
      </mesh>
    </group>
  );
}

export function ScannerModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const style: ScannerStyleKind = item.scannerStyle ?? "flatbed_slim";
  const body = item.finishColor ?? (style === "photo_film" ? "#222731" : "#d2d6dd");
  const trim = "#23262d";
  const accent = item.accentColor ?? "#38bdf8";

  if (style === "sheet_fed") {
    return (
      <group>
        {/* Compact upright document scanner core */}
        <mesh
          position={[0, h * 0.34, 0]}
          geometry={getRoundedBoxGeometry(w, h * 0.68, d * 0.68, 0.008, 2)}
          castShadow
          receiveShadow
        >
          <meshPhysicalMaterial color={body} roughness={0.4} metalness={0.18} clearcoat={0.2} />
        </mesh>
        {/* Angled rear ADF paper chute + document stack */}
        <mesh position={[0, h * 0.74, -d * 0.2]} rotation={[-0.36, 0, 0]} castShadow>
          <boxGeometry args={[w * 0.86, h * 0.56, 0.01]} />
          <meshPhysicalMaterial color={trim} roughness={0.48} metalness={0.25} />
        </mesh>
        <mesh position={[0, h * 0.78, -d * 0.16]} rotation={[-0.36, 0, 0]} userData={{ skipOutline: true, skipToon: true }}>
          <boxGeometry args={[w * 0.76, h * 0.5, 0.004]} />
          <meshStandardMaterial color="#f4f7fb" roughness={0.85} />
        </mesh>
        {/* Front catch tray */}
        <mesh position={[0, h * 0.1, d * 0.38]} rotation={[0.14, 0, 0]} castShadow>
          <boxGeometry args={[w * 0.84, 0.008, d * 0.44]} />
          <meshPhysicalMaterial color={trim} roughness={0.46} metalness={0.24} />
        </mesh>
        {/* Illuminated scan button */}
        <mesh position={[w * 0.34, h * 0.46, d * 0.345]} rotation={[Math.PI / 2, 0, 0]} userData={{ skipToon: true }}>
          <cylinderGeometry args={[0.011, 0.011, 0.005, 16]} />
          <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.4} toneMapped={false} />
        </mesh>
      </group>
    );
  }

  if (style === "photo_film") {
    return (
      <group>
        {/* Heavy optical flatbed base */}
        <mesh
          position={[0, h * 0.28, 0]}
          geometry={getRoundedBoxGeometry(w, h * 0.56, d, 0.007, 2)}
          castShadow
          receiveShadow
        >
          <meshPhysicalMaterial color={body} roughness={0.38} metalness={0.28} clearcoat={0.22} />
        </mesh>
        {/* Brushed silver waist trim */}
        <mesh position={[0, h * 0.56, 0]}>
          <boxGeometry args={[w * 0.99, h * 0.06, d * 0.99]} />
          <meshPhysicalMaterial color="#9099a8" roughness={0.28} metalness={0.82} />
        </mesh>
        {/* Thick dual-lens TPU transparency lid */}
        <mesh
          position={[0, h * 0.78, 0]}
          geometry={getRoundedBoxGeometry(w * 0.98, h * 0.38, d * 0.98, 0.006, 2)}
          castShadow
        >
          <meshPhysicalMaterial color={body} roughness={0.36} metalness={0.24} clearcoat={0.28} />
        </mesh>
        {/* Recessed top window showing film negative strip holder */}
        <mesh position={[0, h * 0.975, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[w * 0.62, d * 0.72]} />
          <meshPhysicalMaterial color="#0c121a" roughness={0.08} metalness={0.25} clearcoat={0.95} />
        </mesh>
        {/* Front status LED bar */}
        <mesh position={[-w * 0.26, h * 0.28, d / 2 + 0.003]} userData={{ skipToon: true }}>
          <boxGeometry args={[w * 0.22, h * 0.07, 0.003]} />
          <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.2} toneMapped={false} />
        </mesh>
      </group>
    );
  }

  // Default: flatbed_slim
  return (
    <group>
      <mesh
        position={[0, h * 0.3, 0]}
        geometry={getRoundedBoxGeometry(w, h * 0.6, d, 0.005, 2)}
        castShadow
        receiveShadow
      >
        <meshPhysicalMaterial color={body} roughness={0.42} metalness={0.14} clearcoat={0.2} />
      </mesh>
      <mesh
        position={[0, h * 0.78, 0]}
        geometry={getRoundedBoxGeometry(w * 0.99, h * 0.36, d * 0.99, 0.004, 2)}
        castShadow
      >
        <meshPhysicalMaterial color={body} roughness={0.36} metalness={0.18} clearcoat={0.24} />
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
      <mesh position={[-w * 0.3, h * 0.3, d / 2 + 0.005]} userData={{ skipToon: true }}>
        <planeGeometry args={[w * 0.18, h * 0.2]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.85} roughness={0.3} />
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
