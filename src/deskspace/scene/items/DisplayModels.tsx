import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

import type { SharedScreenSource, SpanSlice } from "../../core/screenSpan";
import type { DeskItem, LaptopStandStyleKind, LightingMood } from "../../core/types";
import { getKeyboardRgbGlowTexture, getKeyboardTexture, getRgbGlowTexture, getWoodGrainTexture } from "../proceduralTextures";
import { ScreenSurface } from "../ScreenSurface";
import { getRoundedBoxGeometry } from "../roundedBoxCache";
import { CM_TO_M, MarkPlane, SurfaceGlowPlane, WirelessDongle } from "./itemHelpers";

function buildCurvedBezelGeometry(w: number, h: number, depth: number, curveAmount: number): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(w, h, depth, 24, 1, 1);
  const curveRad = (Math.min(100, Math.max(0, curveAmount)) / 100) * 0.52;
  const radius = w / curveRad;
  const pos = geo.attributes.position;
  if (pos) {
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const angle = x / radius;
      const r = radius - z;
      pos.setX(i, r * Math.sin(angle));
      pos.setZ(i, radius * (1 - Math.cos(angle)) + z * Math.cos(angle));
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }
  return geo;
}

export function MonitorModel({
  item,
  w,
  d,
  h: _h,
  lightingMood,
  reducedMotion = false,
  hasPcCase = true,
  hasDisplaySource = true,
  spanSlice,
  sharedScreen,
  deskWidthCm = 160,
  deskDepthCm = 80,
  isLowEnd = false,
  allowPointLight = true,
}: {
  item: DeskItem;
  w: number;
  d: number;
  h: number;
  lightingMood: LightingMood;
  reducedMotion?: boolean;
  hasPcCase?: boolean;
  hasDisplaySource?: boolean;
  spanSlice?: SpanSlice;
  sharedScreen?: SharedScreenSource | null;
  deskWidthCm?: number;
  deskDepthCm?: number;
  isLowEnd?: boolean;
  allowPointLight?: boolean;
}) {
  const style = item.monitorStyle ?? (item.widthCm >= 74 ? "ultrawide" : "office_minimal");
  const panelW = item.widthCm * CM_TO_M;
  const panelH = item.heightCm * CM_TO_M * 0.72;
  const standH = item.heightCm * CM_TO_M * 0.28;
  const isPortrait = item.monitorOrientation === "portrait";
  const panelPivotRef = useRef<THREE.Group>(null);
  const activeSrc = sharedScreen && spanSlice ? sharedScreen : null;
  const screenMode = activeSrc ? activeSrc.screenMode : (item.screenMode ?? "animated");
  const explicitOff = screenMode === "off" || item.screenPattern === "off";
  const noSignal = !explicitOff && !hasDisplaySource && !hasPcCase;
  const isOff = explicitOff || noSignal;
  const isDark = lightingMood === "late_night";
  const screenGlowColor =
    (activeSrc ? (activeSrc.screenColor ?? item.accentColor) : (item.screenColor ?? item.accentColor)) ??
    "#38bdf8";
  const glowTex = useMemo(() => getRgbGlowTexture(), []);
  const standType = item.standType ?? (style === "gaming_oled" ? "wide_legs" : "center_foot");

  const defaultBodyColor =
    style === "studio_pro"
      ? "#c5ccd6"
      : style === "gaming_oled"
        ? "#141821"
        : style === "creator_hdr"
          ? "#1b2029"
          : "#252b36";
  const bodyColor = item.finishColor ?? defaultBodyColor;
  const bezel = item.bezelColor ?? (style === "studio_pro" ? "#0a0d12" : "#11151c");
  const accentColor = item.accentColor ?? (style === "gaming_oled" ? "#f43f5e" : "#38bdf8");
  const isAluminum = style === "studio_pro";
  const bodyMetalness = isAluminum ? 0.88 : style === "gaming_oled" ? 0.52 : style === "creator_hdr" ? 0.42 : 0.68;
  const bodyRoughness = isAluminum ? 0.2 : style === "creator_hdr" ? 0.5 : 0.32;

  const panelThick =
    style === "gaming_oled"
      ? 0.011
      : style === "studio_pro"
        ? 0.015
        : style === "creator_hdr"
          ? 0.023
          : 0.017;

  const curveAmt = Math.min(100, Math.max(0, item.monitorCurve ?? 0));
  const curvedBezelGeo = useMemo(
    () => (curveAmt > 0.5 ? buildCurvedBezelGeometry(panelW, panelH, panelThick, curveAmt) : null),
    [panelW, panelH, panelThick, curveAmt],
  );
  const curvedChinGeo = useMemo(
    () =>
      style === "ultrawide" && curveAmt > 0.5
        ? buildCurvedBezelGeometry(panelW, 0.015, panelThick + 0.0025, curveAmt)
        : null,
    [style, panelW, panelThick, curveAmt],
  );
  const curvedHoodTopGeo = useMemo(
    () =>
      style === "creator_hdr" && curveAmt > 15
        ? buildCurvedBezelGeometry(panelW + 0.008, 0.005, 0.052, curveAmt)
        : null,
    [style, panelW, curveAmt],
  );
  useEffect(
    () => () => {
      curvedBezelGeo?.dispose();
      curvedChinGeo?.dispose();
      curvedHoodTopGeo?.dispose();
    },
    [curvedBezelGeo, curvedChinGeo, curvedHoodTopGeo],
  );

  const bezelGeo = curvedBezelGeo ?? getRoundedBoxGeometry(panelW, panelH, panelThick, style === "studio_pro" ? 0.0022 : 0.003);

  const rgbOn = Boolean(item.rgbEnabled) && !explicitOff;
  const rgbRingMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const rgbChevronLMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const rgbChevronRMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const rgbBarMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const rgbLightRef = useRef<THREE.PointLight>(null);
  const rgbScratch = useRef(new THREE.Color());
  const rgbAccumRef = useRef(0);

  const landscapePivotY = standH + panelH * 0.45;
  const portraitPivotY = Math.max(landscapePivotY, panelW * 0.5 + 0.045);
  const activePivotY = isPortrait ? portraitPivotY : landscapePivotY;
  const panelZ = -d * 0.08;
  const invalidate = useThree((s) => s.invalidate);

  useFrame(({ clock }, delta) => {
    const grp = panelPivotRef.current;
    if (grp) {
      const goalZ = isPortrait ? Math.PI / 2 : 0;
      const goalY = isPortrait ? portraitPivotY : landscapePivotY;
      if (
        Math.abs(goalZ - grp.rotation.z) >= 0.0005 ||
        Math.abs(goalY - grp.position.y) >= 0.0005
      ) {
        const dt = Math.min(delta, 0.05);
        grp.rotation.z = reducedMotion ? goalZ : THREE.MathUtils.damp(grp.rotation.z, goalZ, 10, dt);
        grp.position.y = reducedMotion ? goalY : THREE.MathUtils.damp(grp.position.y, goalY, 10, dt);
        invalidate();
      } else {
        if (grp.rotation.z !== goalZ) grp.rotation.z = goalZ;
        if (grp.position.y !== goalY) grp.position.y = goalY;
      }
    }

    if (rgbOn && !reducedMotion) {
      rgbAccumRef.current += delta;
      if (rgbAccumRef.current >= (isLowEnd ? 0.12 : 0.06)) {
        rgbAccumRef.current = 0;
        rgbScratch.current.setHSL((clock.getElapsedTime() * 0.13) % 1, 0.92, 0.6);
        if (rgbRingMatRef.current) rgbRingMatRef.current.color.copy(rgbScratch.current);
        if (rgbChevronLMatRef.current) rgbChevronLMatRef.current.color.copy(rgbScratch.current);
        if (rgbChevronRMatRef.current) rgbChevronRMatRef.current.color.copy(rgbScratch.current);
        if (rgbBarMatRef.current) rgbBarMatRef.current.color.copy(rgbScratch.current);
        if (rgbLightRef.current) rgbLightRef.current.color.copy(rgbScratch.current);
      }
    }
  });

  // Bezel insets & screen offset per monitor style
  const bezelPadX =
    style === "studio_pro" ? 0.011 : style === "gaming_oled" ? 0.01 : style === "creator_hdr" ? 0.018 : 0.013;
  const bezelPadTop = style === "studio_pro" ? 0.013 : style === "creator_hdr" ? 0.018 : 0.012;
  const bezelPadBottom =
    style === "ultrawide"
      ? 0.024
      : style === "creator_hdr"
        ? 0.024
        : style === "gaming_oled"
          ? 0.02
          : style === "studio_pro"
            ? 0.013
            : 0.019;
  const screenW = Math.max(0.08, panelW - bezelPadX * 2);
  const screenH = Math.max(0.08, panelH - bezelPadTop - bezelPadBottom);
  const screenOffsetY = (bezelPadBottom - bezelPadTop) * 0.5;

  // Rear electronics pack & VESA Z offsets
  const rearPackDepth =
    style === "gaming_oled"
      ? 0.022
      : style === "creator_hdr"
        ? 0.018
        : style === "studio_pro"
          ? 0.004
          : 0.012;
  const rearSurfaceZ = -panelThick * 0.5 - (style === "studio_pro" ? 0.001 : rearPackDepth);

  // Stand dimensions
  const baseWidth =
    style === "studio_pro"
      ? Math.min(w * 0.34, 0.21)
      : style === "ultrawide"
        ? Math.min(w * 0.44, 0.32)
        : style === "creator_hdr"
          ? Math.min(w * 0.38, 0.26)
          : Math.min(w * 0.38, 0.24);
  const baseDepth = style === "studio_pro" ? d * 0.78 : d * 0.84;
  const neckHeight = isPortrait ? portraitPivotY * 0.96 : standH * 1.18;
  const neckY = neckHeight * 0.5 + 0.008;
  const neckZ = -d * 0.24;

  // Articulated arm joint coordinates
  const armClampZ = -d * 0.44;
  const armElbowY = Math.max(0.11, activePivotY * 0.48);
  const armElbowX = Math.min(0.11, panelW * 0.17);
  const armElbowZ = -d * 0.38;
  const armMountZ = panelZ + rearSurfaceZ - 0.012;

  return (
    <group>
      {/* ==================== STAND VARIANTS ==================== */}
      {standType === "center_foot" && (
        <group>
          {style === "studio_pro" ? (
            <group>
              {/* Signature L-Profile Machined Aluminum Foot */}
              <mesh
                position={[0, 0.0045, -d * 0.02]}
                geometry={getRoundedBoxGeometry(baseWidth, 0.007, baseDepth, 0.002)}
                castShadow
                receiveShadow
              >
                <meshPhysicalMaterial color={bodyColor} metalness={0.9} roughness={0.18} clearcoat={0.25} />
              </mesh>
              {/* Flat Brushed-Aluminum Blade Neck */}
              <mesh
                position={[0, neckY, neckZ + 0.025]}
                rotation={[-0.08, 0, 0]}
                geometry={getRoundedBoxGeometry(baseWidth * 0.54, neckHeight, 0.009, 0.002)}
                castShadow
              >
                <meshPhysicalMaterial color={bodyColor} metalness={0.9} roughness={0.18} clearcoat={0.22} />
              </mesh>
              {/* Circular Cable Pass-Through Grommet */}
              <mesh position={[0, standH * 0.36, neckZ + 0.032]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.017, 0.017, 0.011, 20]} />
                <meshStandardMaterial color="#0e1218" roughness={0.85} metalness={0.1} />
              </mesh>
              <mesh position={[0, standH * 0.36, neckZ + 0.032]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.0175, 0.0022, 8, 20]} />
                <meshPhysicalMaterial color="#8f98a6" metalness={0.9} roughness={0.2} />
              </mesh>
              {/* Precision Rear Tilt Hinge Barrel */}
              <mesh position={[0, activePivotY, panelZ - panelThick * 0.5 - 0.014]} rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.011, 0.011, baseWidth * 0.5, 16]} />
                <meshPhysicalMaterial color={bodyColor} metalness={0.9} roughness={0.18} />
              </mesh>
            </group>
          ) : style === "creator_hdr" ? (
            <group>
              {/* Heavy Calibrated Pro Base */}
              <mesh
                position={[0, 0.007, 0]}
                geometry={getRoundedBoxGeometry(baseWidth, 0.014, baseDepth, 0.0025)}
                castShadow
                receiveShadow
              >
                <meshPhysicalMaterial color={bodyColor} metalness={0.72} roughness={0.32} />
              </mesh>
              {/* Front Degree Calibration Scale Strip */}
              <mesh position={[0, 0.0143, baseDepth * 0.42]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[baseWidth * 0.62, 0.005]} />
                <meshStandardMaterial color="#8e99aa" roughness={0.4} metalness={0.5} />
              </mesh>
              {/* Telescopic Dual-Stage Pro Column */}
              <mesh
                position={[0, neckY * 0.62, neckZ]}
                geometry={getRoundedBoxGeometry(0.056, neckHeight * 0.68, 0.036, 0.003)}
                castShadow
              >
                <meshPhysicalMaterial color={bodyColor} metalness={0.68} roughness={0.34} />
              </mesh>
              <mesh
                position={[0, neckY * 1.06, neckZ + 0.004]}
                geometry={getRoundedBoxGeometry(0.042, neckHeight * 0.56, 0.028, 0.002)}
                castShadow
              >
                <meshPhysicalMaterial color="#313947" metalness={0.78} roughness={0.26} />
              </mesh>
              {/* Height Scale Accent Line */}
              <mesh position={[0.022, neckY, neckZ + 0.004]}>
                <boxGeometry args={[0.002, neckHeight * 0.48, 0.006]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.7} roughness={0.3} />
              </mesh>
            </group>
          ) : (
            <group>
              {/* Sleek Beveled Base Foot (Ultrawide / Office / Gaming) */}
              <mesh
                position={[0, 0.0055, 0.005]}
                geometry={getRoundedBoxGeometry(baseWidth, 0.011, baseDepth, 0.003)}
                castShadow
                receiveShadow
              >
                <meshPhysicalMaterial color={bodyColor} metalness={0.82} roughness={0.26} clearcoat={0.22} />
              </mesh>
              {/* Subtle Recessed Base Accent Trim on Ultrawide */}
              {style === "ultrawide" && (
                <mesh position={[0, 0.0114, baseDepth * 0.36]}>
                  <boxGeometry args={[baseWidth * 0.78, 0.0018, 0.008]} />
                  <meshPhysicalMaterial color="#8a95a6" metalness={0.88} roughness={0.22} />
                </mesh>
              )}
              {/* Tapered Ergonomic Column */}
              <mesh
                position={[0, neckY, neckZ]}
                rotation={[-0.04, 0, 0]}
                geometry={getRoundedBoxGeometry(0.044, neckHeight, 0.028, 0.004)}
                castShadow
              >
                <meshPhysicalMaterial color={bodyColor} metalness={0.82} roughness={0.26} clearcoat={0.2} />
              </mesh>
              {/* Cable Management Slot & Clip */}
              <mesh position={[0, standH * 0.42, neckZ]}>
                <boxGeometry args={[0.018, 0.042, 0.031]} />
                <meshStandardMaterial color="#0b0e13" roughness={0.8} metalness={0.1} />
              </mesh>
              <mesh position={[0, standH * 0.32, neckZ - 0.017]}>
                <boxGeometry args={[0.032, 0.012, 0.008]} />
                <meshStandardMaterial color="#161b24" roughness={0.5} metalness={0.5} />
              </mesh>
            </group>
          )}
          {/* VESA Rear Mounting Yoke Bridge */}
          <mesh
            position={[0, activePivotY, (neckZ + panelZ + rearSurfaceZ) * 0.5]}
            geometry={getRoundedBoxGeometry(0.072, 0.072, Math.max(0.025, Math.abs(panelZ + rearSurfaceZ - neckZ)), 0.004)}
            castShadow
          >
            <meshPhysicalMaterial color="#1a202a" metalness={0.8} roughness={0.28} />
          </mesh>
        </group>
      )}

      {standType === "wide_legs" && (
        <group>
          {/* Sculpted Chamfered V-Blade Legs */}
          {[-1, 1].map((side) => (
            <group key={`vleg-${side}`}>
              <mesh
                position={[side * Math.min(w * 0.17, 0.115), 0.007, 0.012]}
                rotation={[0, side * 0.44, 0]}
                geometry={getRoundedBoxGeometry(0.024, 0.013, d * 0.95, 0.003)}
                castShadow
                receiveShadow
              >
                <meshPhysicalMaterial color={bodyColor} metalness={0.84} roughness={0.26} clearcoat={0.22} />
              </mesh>
              {/* Front Rubber Tip Pad */}
              <mesh position={[side * Math.min(w * 0.25, 0.175), 0.002, d * 0.42]}>
                <cylinderGeometry args={[0.008, 0.009, 0.004, 10]} />
                <meshStandardMaterial color="#0b0e12" roughness={0.92} />
              </mesh>
            </group>
          ))}
          {/* Center V-Hub Bridge */}
          <mesh
            position={[0, 0.012, -d * 0.21]}
            geometry={getRoundedBoxGeometry(0.088, 0.018, 0.068, 0.004)}
            castShadow
          >
            <meshPhysicalMaterial color="#1b212b" metalness={0.85} roughness={0.25} />
          </mesh>
          {/* Angular Sculpted Neck */}
          <mesh
            position={[0, neckY, neckZ]}
            rotation={[-0.06, 0, 0]}
            geometry={getRoundedBoxGeometry(0.048, neckHeight, 0.032, 0.004)}
            castShadow
          >
            <meshPhysicalMaterial color={bodyColor} metalness={0.8} roughness={0.28} />
          </mesh>
          {/* Gaming Neck Accent Stripe */}
          {style === "gaming_oled" && (
            <mesh position={[0, neckY * 0.9, neckZ - 0.017]} userData={{ skipToon: true }}>
              <boxGeometry args={[0.006, neckHeight * 0.62, 0.002]} />
              <meshBasicMaterial color={accentColor} />
            </mesh>
          )}
          {/* Cable Pass-Through Channel */}
          <mesh position={[0, standH * 0.38, neckZ]}>
            <boxGeometry args={[0.018, 0.048, 0.036]} />
            <meshStandardMaterial color="#0b0e12" roughness={0.85} />
          </mesh>
          {/* VESA Yoke Bridge */}
          <mesh
            position={[0, activePivotY, (neckZ + panelZ + rearSurfaceZ) * 0.5]}
            geometry={getRoundedBoxGeometry(0.078, 0.078, Math.max(0.028, Math.abs(panelZ + rearSurfaceZ - neckZ)), 0.004)}
            castShadow
          >
            <meshPhysicalMaterial color="#181e28" metalness={0.82} roughness={0.28} />
          </mesh>
        </group>
      )}

      {standType === "arm_plate" && (
        <group>
          {/* Heavy-Duty Desk-Edge C-Clamp */}
          <mesh
            position={[0, 0.009, armClampZ]}
            geometry={getRoundedBoxGeometry(0.092, 0.018, 0.076, 0.003)}
            castShadow
            receiveShadow
          >
            <meshPhysicalMaterial color="#1a1f28" metalness={0.85} roughness={0.28} />
          </mesh>
          {/* Clamp Rear Spine + Tension Bolt Cap */}
          <mesh position={[0, -0.014, armClampZ - 0.036]} castShadow>
            <boxGeometry args={[0.068, 0.042, 0.012]} />
            <meshPhysicalMaterial color="#151a22" metalness={0.85} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.022, armClampZ + 0.018]}>
            <cylinderGeometry args={[0.011, 0.011, 0.008, 14]} />
            <meshPhysicalMaterial color="#64748b" metalness={0.92} roughness={0.2} />
          </mesh>
          {/* Base Turret Collar */}
          <mesh position={[0, 0.048, armClampZ - 0.004]} castShadow>
            <cylinderGeometry args={[0.022, 0.024, 0.064, 16]} />
            <meshPhysicalMaterial color={bodyColor} metalness={0.85} roughness={0.25} />
          </mesh>
          {/* Lower Articulated Gas-Spring Arm Segment (Base -> Elbow) */}
          <mesh
            position={[armElbowX * 0.5, (0.068 + armElbowY) * 0.5, (armClampZ + armElbowZ) * 0.5]}
            rotation={[
              Math.atan2(armElbowZ - armClampZ, armElbowY - 0.068),
              0,
              -Math.atan2(armElbowX, Math.max(0.05, armElbowY - 0.068)),
            ]}
            geometry={getRoundedBoxGeometry(
              0.028,
              Math.hypot(armElbowX, armElbowY - 0.068, armElbowZ - armClampZ),
              0.032,
              0.005,
            )}
            castShadow
          >
            <meshPhysicalMaterial color={bodyColor} metalness={0.84} roughness={0.24} clearcoat={0.2} />
          </mesh>
          {/* Mid-Arm Machined Elbow Joint */}
          <mesh position={[armElbowX, armElbowY, armElbowZ]} castShadow>
            <cylinderGeometry args={[0.02, 0.02, 0.042, 16]} />
            <meshPhysicalMaterial color="#161b24" metalness={0.9} roughness={0.22} />
          </mesh>
          <mesh position={[armElbowX, armElbowY + 0.022, armElbowZ]}>
            <cylinderGeometry args={[0.014, 0.014, 0.004, 16]} />
            <meshPhysicalMaterial color="#94a3b8" metalness={0.92} roughness={0.18} />
          </mesh>
          {/* Upper Articulated Arm Segment (Elbow -> VESA Hub) */}
          <mesh
            position={[armElbowX * 0.5, (armElbowY + activePivotY) * 0.5, (armElbowZ + armMountZ) * 0.5]}
            rotation={[
              Math.atan2(armMountZ - armElbowZ, Math.max(0.05, activePivotY - armElbowY)),
              0,
              Math.atan2(armElbowX, Math.max(0.05, activePivotY - armElbowY)),
            ]}
            geometry={getRoundedBoxGeometry(
              0.024,
              Math.hypot(armElbowX, activePivotY - armElbowY, armMountZ - armElbowZ),
              0.028,
              0.005,
            )}
            castShadow
          >
            <meshPhysicalMaterial color={bodyColor} metalness={0.84} roughness={0.24} clearcoat={0.2} />
          </mesh>
          {/* VESA 100x100 Rear Plate */}
          <mesh
            position={[0, activePivotY, armMountZ + 0.006]}
            geometry={getRoundedBoxGeometry(0.105, 0.105, 0.014, 0.003)}
            castShadow
          >
            <meshPhysicalMaterial color="#171c25" metalness={0.86} roughness={0.26} />
          </mesh>
        </group>
      )}

      {/* ==================== PIVOTING DISPLAY PANEL ==================== */}
      <group
        ref={panelPivotRef}
        position={[0, activePivotY, panelZ]}
      >
        {/* Main Display Chassis / Bezel */}
        <mesh geometry={bezelGeo} castShadow receiveShadow>
          <meshPhysicalMaterial
            color={style === "studio_pro" ? bodyColor : bezel}
            metalness={style === "studio_pro" ? 0.88 : 0.45}
            roughness={style === "studio_pro" ? 0.2 : 0.36}
            clearcoat={0.32}
          />
        </mesh>

        {/* Studio Pro: Flush Edge-to-Edge Black Glass Front Frame */}
        {style === "studio_pro" && curveAmt <= 0.5 && (
          <mesh position={[0, 0, panelThick * 0.5 + 0.0004]}>
            <planeGeometry args={[panelW - 0.005, panelH - 0.005]} />
            <meshPhysicalMaterial color="#090c11" roughness={0.14} metalness={0.25} clearcoat={0.85} />
          </mesh>
        )}

        {/* Screen Surface (Off / Color / Pattern / GPU Animated / Local Media) */}
        <ScreenSurface
          width={screenW}
          height={screenH}
          position={[0, screenOffsetY, panelThick * 0.5 + 0.0014]}
          isOff={isOff}
          noSignal={noSignal}
          screenMode={screenMode}
          screenPattern={activeSrc ? activeSrc.screenPattern : item.screenPattern}
          animatedWallpaper={activeSrc ? activeSrc.animatedWallpaper : item.animatedWallpaper}
          screenColor={activeSrc ? (activeSrc.screenColor ?? item.accentColor) : (item.screenColor ?? item.accentColor)}
          screenBrightness={item.screenBrightness}
          screenMediaUrl={activeSrc ? activeSrc.screenMediaUrl : item.screenMediaUrl}
          screenMediaKind={activeSrc ? activeSrc.screenMediaKind : item.screenMediaKind}
          lightingMood={lightingMood}
          curveAmount={curveAmt}
          portrait={isPortrait}
          spanSlice={spanSlice}
        />

        {/* -------- STYLE-SPECIFIC FRONT DETAILS -------- */}
        {/* Studio Pro: Top Center Webcam Lens + Subtle Green/White Indicator */}
        {style === "studio_pro" && (
          <group position={[0, panelH * 0.5 - 0.0068, panelThick * 0.5 + 0.0016]}>
            <mesh>
              <circleGeometry args={[0.0026, 12]} />
              <meshPhysicalMaterial color="#16294a" metalness={0.2} roughness={0.08} clearcoat={1} />
            </mesh>
            {!explicitOff && (
              <mesh position={[0.007, 0, 0.0002]} userData={{ skipToon: true }}>
                <circleGeometry args={[0.0011, 8]} />
                <meshBasicMaterial color={noSignal ? "#e58f3c" : "#4ade80"} />
              </mesh>
            )}
          </group>
        )}

        {/* Ultrawide: Brushed Metallic Bottom Chin Bar + Micro-Speaker Strip + Center Emblem */}
        {style === "ultrawide" && (
          <group>
            {curvedChinGeo ? (
              <mesh position={[0, -panelH * 0.5 + 0.0075, 0.0008]} geometry={curvedChinGeo} castShadow>
                <meshPhysicalMaterial color={bodyColor} metalness={0.82} roughness={0.24} clearcoat={0.25} />
              </mesh>
            ) : (
              <mesh position={[0, -panelH * 0.5 + 0.0075, panelThick * 0.5 + 0.0012]}>
                <boxGeometry args={[panelW - 0.002, 0.015, 0.003]} />
                <meshPhysicalMaterial color={bodyColor} metalness={0.82} roughness={0.24} clearcoat={0.25} />
              </mesh>
            )}
            {/* Center Metallic Chin Emblem */}
            <mesh position={[0, -panelH * 0.5 + 0.0075, panelThick * 0.5 + 0.003]}>
              <boxGeometry args={[0.024, 0.0032, 0.001]} />
              <meshPhysicalMaterial color="#cbd5e1" metalness={0.92} roughness={0.18} />
            </mesh>
            {/* Under-Chin Subtle Soundbar Grille */}
            <mesh position={[0, -panelH * 0.5 - 0.0025, 0]}>
              <boxGeometry args={[panelW * 0.52, 0.004, panelThick * 0.65]} />
              <meshStandardMaterial color="#141820" roughness={0.75} metalness={0.35} />
            </mesh>
          </group>
        )}

        {/* Gaming OLED: Center Chin Accent Badge + Bottom OSD Joystick Nub */}
        {style === "gaming_oled" && (
          <group>
            <mesh position={[0, -panelH * 0.5 + 0.009, panelThick * 0.5 + 0.0018]} userData={{ skipToon: true }}>
              <boxGeometry args={[0.032, 0.0038, 0.0015]} />
              <meshBasicMaterial color={explicitOff ? "#2a313e" : accentColor} />
            </mesh>
            {/* Bottom-Center Tactile OSD Joystick */}
            <mesh position={[0, -panelH * 0.5 - 0.0032, -0.001]}>
              <cylinderGeometry args={[0.0035, 0.0045, 0.006, 10]} />
              <meshStandardMaterial color="#1a202b" roughness={0.5} metalness={0.5} />
            </mesh>
          </group>
        )}

        {/* Creator HDR: Detachable-Style Anti-Glare Shading Hood + Calibration Sensor Bar */}
        {style === "creator_hdr" && (
          <group>
            {curvedHoodTopGeo ? (
              <mesh position={[0, panelH * 0.5 + 0.0015, 0.028]} geometry={curvedHoodTopGeo} castShadow>
                <meshStandardMaterial color="#12161d" roughness={0.86} metalness={0.12} />
              </mesh>
            ) : (
              <group>
                {/* Top Visor */}
                <mesh position={[0, panelH * 0.5 + 0.002, panelThick * 0.5 + 0.03]} castShadow>
                  <boxGeometry args={[panelW + 0.01, 0.005, 0.062]} />
                  <meshStandardMaterial color="#12161d" roughness={0.88} metalness={0.1} />
                </mesh>
                {/* Left & Right Side Shading Wings */}
                {[-1, 1].map((side) => (
                  <mesh
                    key={`hood-side-${side}`}
                    position={[side * (panelW * 0.5 + 0.0025), panelH * 0.04, panelThick * 0.5 + 0.025]}
                    castShadow
                  >
                    <boxGeometry args={[0.005, panelH * 0.92, 0.052]} />
                    <meshStandardMaterial color="#12161d" roughness={0.88} metalness={0.1} />
                  </mesh>
                ))}
              </group>
            )}
            {/* Bottom Chin Calibration Sensor Puck + Tactile OSD Buttons */}
            <mesh position={[0, -panelH * 0.5 + 0.01, panelThick * 0.5 + 0.002]}>
              <boxGeometry args={[0.036, 0.006, 0.003]} />
              <meshPhysicalMaterial color="#2c3442" metalness={0.6} roughness={0.35} />
            </mesh>
            {[0.24, 0.28, 0.32, 0.36].map((bx, idx) => (
              <mesh
                key={`osd-${idx}`}
                position={[panelW * bx, -panelH * 0.5 + 0.01, panelThick * 0.5 + 0.0018]}
              >
                <boxGeometry args={[0.005, 0.0026, 0.0018]} />
                <meshStandardMaterial color="#64748b" roughness={0.4} metalness={0.6} />
              </mesh>
            ))}
          </group>
        )}

        {/* Bottom-right Bezel Power / Standby LED */}
        {!explicitOff && style !== "studio_pro" && (
          <mesh
            position={[panelW * 0.43, -panelH * 0.5 + 0.0085, panelThick * 0.5 + 0.002]}
            userData={{ skipToon: true }}
          >
            <boxGeometry args={[0.008, 0.0024, 0.0016]} />
            <meshBasicMaterial color={noSignal ? "#e58f3c" : "#5ec79a"} />
          </mesh>
        )}

        {/* -------- STYLE-SPECIFIC REAR CHASSIS DETAILS -------- */}
        {style === "studio_pro" && (
          <group>
            {/* Top Recessed Cooling Slot */}
            <mesh position={[0, panelH * 0.44, -panelThick * 0.5 - 0.0005]}>
              <boxGeometry args={[panelW * 0.56, 0.004, 0.0012]} />
              <meshStandardMaterial color="#141820" roughness={0.85} />
            </mesh>
            {/* Lower Center Thunderbolt / USB-C Port Array */}
            {[-0.024, -0.008, 0.008, 0.024].map((px, idx) => (
              <mesh key={`tb-${idx}`} position={[px, -panelH * 0.32, -panelThick * 0.5 - 0.0006]}>
                <boxGeometry args={[0.009, 0.0038, 0.0014]} />
                <meshStandardMaterial color="#0b0e14" roughness={0.5} metalness={0.6} />
              </mesh>
            ))}
          </group>
        )}

        {style === "gaming_oled" && (
          <group>
            {/* Stepped Faceted Rear Electronics Armor Pack */}
            <mesh
              position={[0, -panelH * 0.02, -panelThick * 0.5 - rearPackDepth * 0.5]}
              geometry={getRoundedBoxGeometry(panelW * 0.62, panelH * 0.66, rearPackDepth, 0.006)}
              castShadow
            >
              <meshPhysicalMaterial color={bodyColor} metalness={bodyMetalness} roughness={bodyRoughness} clearcoat={0.22} />
            </mesh>
            {/* Top Thermal Exhaust Gills */}
            {[-0.14, -0.07, 0, 0.07, 0.14].map((gx, idx) => (
              <mesh
                key={`gill-${idx}`}
                position={[panelW * gx, panelH * 0.27, -panelThick * 0.5 - rearPackDepth - 0.0006]}
              >
                <boxGeometry args={[panelW * 0.045, 0.007, 0.002]} />
                <meshStandardMaterial color="#090c10" roughness={0.8} />
              </mesh>
            ))}
            {/* Iconic Rear RGB Halo Ring around VESA Hub */}
            <mesh
              position={[0, 0, -panelThick * 0.5 - rearPackDepth - 0.0018]}
              userData={{ skipToon: true }}
            >
              <torusGeometry args={[Math.min(panelW, panelH) * 0.21, 0.0042, 10, 32]} />
              <meshBasicMaterial
                ref={rgbRingMatRef}
                color={rgbOn ? accentColor : "#273040"}
              />
            </mesh>
            {/* Flanking Diagonal RGB Wing Chevrons */}
            <mesh
              position={[-panelW * 0.22, 0.01, -panelThick * 0.5 - rearPackDepth - 0.0014]}
              rotation={[0, 0, 0.36]}
              userData={{ skipToon: true }}
            >
              <boxGeometry args={[0.005, panelH * 0.34, 0.002]} />
              <meshBasicMaterial ref={rgbChevronLMatRef} color={rgbOn ? accentColor : "#273040"} />
            </mesh>
            <mesh
              position={[panelW * 0.22, 0.01, -panelThick * 0.5 - rearPackDepth - 0.0014]}
              rotation={[0, 0, -0.36]}
              userData={{ skipToon: true }}
            >
              <boxGeometry args={[0.005, panelH * 0.34, 0.002]} />
              <meshBasicMaterial ref={rgbChevronRMatRef} color={rgbOn ? accentColor : "#273040"} />
            </mesh>
          </group>
        )}

        {(style === "ultrawide" || style === "office_minimal") && (
          <group>
            {/* Sculpted Rear Electronics Housing */}
            <mesh
              position={[0, -panelH * 0.03, -panelThick * 0.5 - rearPackDepth * 0.5]}
              geometry={getRoundedBoxGeometry(panelW * 0.68, panelH * 0.68, rearPackDepth, 0.006)}
              castShadow
            >
              <meshPhysicalMaterial color={bodyColor} metalness={bodyMetalness} roughness={bodyRoughness} />
            </mesh>
            {/* Horizontal Metallic Rear Accent Seam */}
            <mesh position={[0, panelH * 0.14, -panelThick * 0.5 - rearPackDepth - 0.0008]}>
              <boxGeometry args={[panelW * 0.58, 0.0035, 0.0014]} />
              <meshPhysicalMaterial color="#8c97a8" metalness={0.85} roughness={0.22} />
            </mesh>
            {/* Lower Recessed I/O Port Bay */}
            <mesh position={[0, -panelH * 0.26, -panelThick * 0.5 - rearPackDepth - 0.0005]}>
              <boxGeometry args={[0.095, 0.016, 0.0015]} />
              <meshStandardMaterial color="#0b0e14" roughness={0.75} />
            </mesh>
          </group>
        )}

        {style === "creator_hdr" && (
          <group>
            {/* Heavy-Duty Pro Rear Housing + Heatsink Block */}
            <mesh
              position={[0, 0, -panelThick * 0.5 - rearPackDepth * 0.5]}
              geometry={getRoundedBoxGeometry(panelW * 0.78, panelH * 0.78, rearPackDepth, 0.004)}
              castShadow
            >
              <meshPhysicalMaterial color={bodyColor} metalness={bodyMetalness} roughness={bodyRoughness} />
            </mesh>
            {/* Upper Heatsink Louver Strip */}
            {[-0.22, -0.11, 0, 0.11, 0.22].map((vx, idx) => (
              <mesh
                key={`hdr-vent-${idx}`}
                position={[panelW * vx, panelH * 0.28, -panelThick * 0.5 - rearPackDepth - 0.001]}
              >
                <boxGeometry args={[panelW * 0.075, 0.012, 0.002]} />
                <meshStandardMaterial color="#0a0d12" roughness={0.8} />
              </mesh>
            ))}
            {/* Side Quick-Access USB/SD Hub Ports */}
            {[-0.025, 0, 0.025].map((py, idx) => (
              <mesh key={`side-io-${idx}`} position={[-panelW * 0.5 - 0.0008, -panelH * 0.22 + py, 0]}>
                <boxGeometry args={[0.0015, 0.012, 0.005]} />
                <meshStandardMaterial color="#090c10" roughness={0.5} />
              </mesh>
            ))}
          </group>
        )}

        {/* Rear RGB Ambient Bias Strip (for non-gaming styles when RGB is enabled) */}
        {rgbOn && style !== "gaming_oled" && (
          <mesh
            position={[0, panelH * 0.04, rearSurfaceZ - 0.0018]}
            userData={{ skipToon: true }}
          >
            <boxGeometry args={[panelW * 0.64, 0.014, 0.0025]} />
            <meshBasicMaterial ref={rgbBarMatRef} color={accentColor} />
          </mesh>
        )}

        {/* Optional Original Mark on Rear of Display */}
        <MarkPlane
          item={item}
          baseSize={Math.min(panelW, panelH)}
          position={[0, style === "gaming_oled" ? panelH * 0.16 : 0, rearSurfaceZ - 0.0022]}
          rotation={[0, Math.PI, 0]}
        />
      </group>

      {/* Front Screen Desk Reflection Glow */}
      {!isOff && (
        <SurfaceGlowPlane
          glowTex={glowTex}
          color={screenGlowColor}
          opacity={isDark ? 0.34 : 0.12}
          size={[w * 1.15, 0.42]}
          localOffset={[0, d * 0.36]}
          localY={0.002}
          itemXCm={item.xCm}
          itemZCm={item.zCm}
          itemRotDeg={item.rotationDeg}
          deskWidthCm={deskWidthCm}
          deskDepthCm={deskDepthCm}
          clipToDesk={item.placement === "on_desk"}
        />
      )}

      {/* Rear Wall-Wash Ambient Bias Light (RGB or Late-Night Warm) */}
      {rgbOn && allowPointLight && !isLowEnd && (
        <pointLight
          ref={rgbLightRef}
          position={[0, activePivotY, panelZ - 0.1]}
          color={accentColor}
          intensity={isDark ? 1.15 : 0.48}
          distance={1.85}
          decay={2}
        />
      )}

      {!rgbOn && isDark && !isOff && (
        <>
          <mesh position={[0, activePivotY, panelZ + rearSurfaceZ - 0.002]}>
            <planeGeometry args={[w * 0.68, 0.016]} />
            <meshBasicMaterial color="#e58f3c" />
          </mesh>
          {allowPointLight && !isLowEnd && (
            <pointLight
              position={[0, activePivotY, panelZ - 0.09]}
              color="#ff9d4d"
              intensity={0.72}
              distance={1.6}
              decay={2}
            />
          )}
        </>
      )}
    </group>
  );
}

export function LaptopModel({
  item,
  w,
  d,
  h,
  lightingMood,
  selected,
  mechanismRatio,
  blocked,
  reducedMotion,
  hasPcCase = false,
  spanSlice,
  sharedScreen,
  deskWidthCm = 160,
  deskDepthCm = 80,
  isLowEnd = false,
}: {
  item: DeskItem;
  w: number;
  d: number;
  h: number;
  lightingMood: LightingMood;
  selected: boolean;
  mechanismRatio: number;
  blocked: boolean;
  reducedMotion: boolean;
  hasPcCase?: boolean;
  spanSlice?: SpanSlice;
  sharedScreen?: SharedScreenSource | null;
  deskWidthCm?: number;
  deskDepthCm?: number;
  isLowEnd?: boolean;
}) {
  const style = item.laptopStyle ?? "pro_studio";
  const isOpen = item.lidOpen ?? true;
  const finishColor =
    item.finishColor ?? (style === "rugged" ? "#1a1e24" : style === "gaming" ? "#1e232d" : "#2d3440");

  const deckH =
    style === "ultrabook"
      ? Math.min(0.0085, Math.max(0.006, h * 0.48))
      : style === "convertible"
        ? Math.min(0.0105, Math.max(0.0075, h * 0.52))
        : style === "gaming"
          ? Math.min(0.016, Math.max(0.011, h * 0.68))
          : style === "rugged"
            ? Math.min(0.018, Math.max(0.013, h * 0.72))
            : Math.min(0.012, Math.max(0.0085, h * 0.58));

  const lidThick =
    style === "ultrabook"
      ? 0.0045
      : style === "gaming"
        ? 0.0075
        : style === "rugged"
          ? 0.0085
          : 0.006;

  const hingeInset = style === "gaming" ? 0.022 : 0.005;
  const openLidH = style === "gaming" ? Math.max(d - 0.018, d * 0.9) : d;
  const activeSrc = sharedScreen && spanSlice ? sharedScreen : null;
  const screenMode = activeSrc ? activeSrc.screenMode : (item.screenMode ?? "animated");
  const kbVariant = `laptop_${style}` as const;
  const keyMap = useMemo(() => getKeyboardTexture(kbVariant), [kbVariant]);
  const rgbMap = useMemo(() => getKeyboardRgbGlowTexture(kbVariant), [kbVariant]);
  const glowTex = useMemo(() => getRgbGlowTexture(), []);
  const rgbOn = Boolean(item.rgbEnabled) && isOpen;
  const isDark = lightingMood === "late_night";
  const isOff = !isOpen || screenMode === "off" || item.screenPattern === "off";
  const screenGlowColor =
    (activeSrc ? (activeSrc.screenColor ?? item.accentColor) : (item.screenColor ?? item.accentColor)) ??
    "#38bdf8";
  const accentColor = item.accentColor ?? (style === "gaming" ? "#f43f5e" : "#38bdf8");

  const hingeRef = useRef<THREE.Group>(null);
  const rgbGlowMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const rgbGlowGroupRef = useRef<THREE.Group>(null);
  const rgbKeyMeshRef = useRef<THREE.Mesh>(null);
  const rgbKeyMatRef = useRef<THREE.MeshPhysicalMaterial>(null);
  const gamingLightbarMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const rgbMixRef = useRef(rgbOn ? 1 : 0);
  const rgbScratch = useRef(new THREE.Color());
  const rgbAccumRef = useRef(0);

  const customOpenRad = -(((item.lidAngleDeg ?? 108) - 90) * Math.PI) / 180;
  const clampedOpenAngle =
    selected && mechanismRatio < 0.99
      ? 0.42 - 0.74 * mechanismRatio
      : customOpenRad;
  const closedRad = Math.PI / 2 - 0.02;
  const targetHingeRotX = isOpen ? clampedOpenAngle : Math.PI / 2 - 0.015;
  const hingeRotX = targetHingeRotX;
  const invalidate = useThree((s) => s.invalidate);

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
    if (transitioning) invalidate();

    if (transitioning || active) {
      if (rgbKeyMeshRef.current) rgbKeyMeshRef.current.visible = active;
      if (rgbKeyMatRef.current) {
        rgbKeyMatRef.current.opacity = curMix;
        rgbKeyMatRef.current.emissiveIntensity = (isDark ? 2.2 : 1.5) * curMix;
      }
      if (rgbGlowGroupRef.current) rgbGlowGroupRef.current.visible = active;
      if (rgbGlowMatRef.current) {
        rgbGlowMatRef.current.opacity = (isDark ? 0.42 : 0.18) * curMix;
      }
      if (gamingLightbarMatRef.current) {
        gamingLightbarMatRef.current.opacity = 0.2 + 0.8 * curMix;
      }
    }

    if (active && !reducedMotion && (rgbGlowMatRef.current || gamingLightbarMatRef.current)) {
      rgbAccumRef.current += delta;
      if (rgbAccumRef.current >= (isLowEnd ? 0.12 : 0.06)) {
        rgbAccumRef.current = 0;
        rgbScratch.current.setHSL((clock.getElapsedTime() * 0.14) % 1, 0.9, 0.6);
        if (rgbGlowMatRef.current) rgbGlowMatRef.current.color.copy(rgbScratch.current);
        if (gamingLightbarMatRef.current) gamingLightbarMatRef.current.color.copy(rgbScratch.current);
      }
    }
    if (!hingeRef.current) return;
    const sweepOffset =
      isOpen && selected && !reducedMotion && mechanismRatio < 0.99
        ? Math.sin(clock.elapsedTime * 2.4) * 0.06
        : 0;
    const goal = isOpen ? targetHingeRotX + Math.max(0, sweepOffset) : closedRad;
    hingeRef.current.rotation.x = reducedMotion
      ? goal
      : THREE.MathUtils.damp(hingeRef.current.rotation.x, goal, 9, Math.min(delta, 0.05));
  });

  const kbWidth =
    style === "ultrabook"
      ? w * 0.91
      : style === "gaming"
        ? w * 0.89
        : style === "pro_studio"
          ? w * 0.78
          : w * 0.86;
  const kbDepth = style === "gaming" ? d * 0.42 : d * 0.44;
  const kbZ = style === "gaming" ? -d * 0.08 : -d * 0.12;
  const trackpadW = style === "pro_studio" ? w * 0.38 : style === "rugged" ? w * 0.28 : w * 0.34;
  const trackpadD = style === "pro_studio" ? d * 0.29 : style === "rugged" ? d * 0.22 : d * 0.26;
  const trackpadZ = style === "rugged" ? d * 0.30 : d * 0.27;

  const screenW =
    style === "ultrabook"
      ? w * 0.945
      : style === "convertible"
        ? w * 0.935
        : style === "rugged"
          ? w * 0.88
          : w * 0.92;
  const screenH =
    style === "ultrabook"
      ? openLidH * 0.91
      : style === "convertible"
        ? openLidH * 0.90
        : style === "rugged"
          ? openLidH * 0.84
          : openLidH * 0.88;

  const deckMatRoughness = style === "rugged" ? 0.68 : style === "gaming" ? 0.36 : 0.25;
  const deckMatMetalness = style === "rugged" ? 0.25 : style === "gaming" ? 0.62 : 0.84;

  return (
    <group>
      {/* 4 Corner Rubber Feet */}
      {(
        [
          [-w * 0.42, -d * 0.41],
          [w * 0.42, -d * 0.41],
          [-w * 0.42, d * 0.41],
          [w * 0.42, d * 0.41],
        ] as const
      ).map(([fx, fz], idx) => (
        <mesh key={idx} position={[fx, 0.0008, fz]}>
          <cylinderGeometry args={[0.006, 0.007, 0.0016, 10]} />
          <meshStandardMaterial color="#0b0d11" roughness={0.92} metalness={0.05} />
        </mesh>
      ))}

      {/* Base Deck */}
      <mesh
        position={[0, deckH / 2 + 0.001, 0]}
        geometry={getRoundedBoxGeometry(
          w,
          deckH,
          d,
          style === "ultrabook" ? 0.0016 : style === "rugged" ? 0.0018 : 0.0025,
        )}
        castShadow
        receiveShadow
      >
        <meshPhysicalMaterial
          color={finishColor}
          metalness={deckMatMetalness}
          roughness={deckMatRoughness}
          clearcoat={style === "rugged" ? 0.05 : 0.24}
        />
      </mesh>

      {/* Side I/O Ports (USB-C / HDMI / Audio) */}
      {[-0.025, -0.005, 0.018].map((pz, idx) => (
        <mesh key={`port-l-${idx}`} position={[-w / 2 - 0.0004, deckH * 0.55 + 0.001, -d * 0.22 + pz]}>
          <boxGeometry args={[0.001, deckH * 0.34, idx === 2 ? 0.004 : 0.011]} />
          <meshStandardMaterial color="#090c10" roughness={0.5} metalness={0.6} />
        </mesh>
      ))}
      {[-0.02, 0.008].map((pz, idx) => (
        <mesh key={`port-r-${idx}`} position={[w / 2 + 0.0004, deckH * 0.55 + 0.001, -d * 0.22 + pz]}>
          <boxGeometry args={[0.001, deckH * 0.34, 0.012]} />
          <meshStandardMaterial color="#090c10" roughness={0.5} metalness={0.6} />
        </mesh>
      ))}

      {/* Front Thumb-Scoop Notch (or Latch Lip for Rugged) */}
      {style === "rugged" ? (
        <mesh position={[0, deckH + 0.0012, d / 2 - 0.004]} castShadow>
          <boxGeometry args={[w * 0.22, 0.003, 0.009]} />
          <meshStandardMaterial color="#2a313c" roughness={0.45} metalness={0.6} />
        </mesh>
      ) : (
        <mesh position={[0, deckH + 0.0009, d / 2 - 0.003]}>
          <boxGeometry args={[w * 0.16, 0.0012, 0.007]} />
          <meshStandardMaterial color="#11151c" roughness={0.4} metalness={0.5} />
        </mesh>
      )}

      {/* Recessed Keyboard Well */}
      <mesh position={[0, deckH + 0.0012, kbZ]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[kbWidth + 0.008, kbDepth + 0.008]} />
        <meshStandardMaterial color="#0f131a" roughness={0.65} metalness={0.2} />
      </mesh>

      {/* Backlit QWERTY Keyboard Deck */}
      <mesh position={[0, deckH + 0.0015, kbZ]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[kbWidth, kbDepth]} />
        <meshPhysicalMaterial
          map={keyMap}
          emissiveMap={keyMap}
          emissive="#ffffff"
          emissiveIntensity={isOpen && isDark ? 0.16 : 0.03}
          roughness={0.48}
          metalness={0.12}
        />
      </mesh>
      <mesh
        ref={rgbKeyMeshRef}
        visible={rgbOn}
        position={[0, deckH + 0.0019, kbZ]}
        rotation={[-Math.PI / 2, 0, 0]}
        userData={{ skipToon: true, skipOutline: true }}
      >
        <planeGeometry args={[kbWidth, kbDepth]} />
        <meshPhysicalMaterial
          ref={rgbKeyMatRef}
          map={rgbMap}
          emissiveMap={rgbMap}
          emissive="#ffffff"
          emissiveIntensity={rgbOn ? (isDark ? 2.2 : 1.5) : 0}
          transparent
          opacity={rgbOn ? 1 : 0}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-1}
          roughness={0.48}
          metalness={0.12}
        />
      </mesh>

      {/* Pro Studio: Flanking Stereo Speaker Grilles */}
      {style === "pro_studio" &&
        [-1, 1].map((side) => (
          <mesh
            key={`spk-${side}`}
            position={[side * (kbWidth * 0.5 + (w * 0.88 - kbWidth) * 0.28), deckH + 0.0013, kbZ]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <planeGeometry args={[w * 0.055, kbDepth * 0.92]} />
            <meshStandardMaterial color="#161a22" roughness={0.75} metalness={0.3} />
          </mesh>
        ))}

      {/* Rugged Workstation: TrackPoint Nub + 3 Physical Clicker Buttons */}
      {style === "rugged" && (
        <group>
          <mesh position={[0, deckH + 0.0032, kbZ + 0.006]}>
            <cylinderGeometry args={[0.0036, 0.0036, 0.003, 12]} />
            <meshStandardMaterial color="#e11d48" roughness={0.65} metalness={0.08} />
          </mesh>
          {[-0.024, 0, 0.024].map((bx, idx) => (
            <mesh key={`btn-${idx}`} position={[bx, deckH + 0.0019, trackpadZ - trackpadD * 0.5 - 0.008]}>
              <boxGeometry args={[idx === 1 ? 0.016 : 0.024, 0.0016, 0.009]} />
              <meshStandardMaterial color="#151921" roughness={0.5} metalness={0.2} />
            </mesh>
          ))}
        </group>
      )}

      {/* Convertible 2-in-1: Docked Magnetic Stylus on Right Edge */}
      {style === "convertible" && (
        <group position={[w / 2 + 0.0045, deckH * 0.55 + 0.001, 0.01]} rotation={[Math.PI / 2, 0, 0]}>
          <mesh castShadow>
            <cylinderGeometry args={[0.0038, 0.0038, d * 0.52, 12]} />
            <meshPhysicalMaterial color="#cbd5e1" metalness={0.75} roughness={0.22} />
          </mesh>
          <mesh position={[0, d * 0.27, 0]}>
            <coneGeometry args={[0.0035, 0.009, 10]} />
            <meshStandardMaterial color="#1e293b" roughness={0.5} />
          </mesh>
        </group>
      )}

      {/* Gaming: Rear Thermal Exhaust Deck & Front-Edge RGB Lightbar */}
      {style === "gaming" && (
        <group>
          {[-0.09, -0.055, 0.055, 0.09].map((vx, idx) => (
            <group key={`vent-${idx}`} position={[vx, deckH * 0.55 + 0.001, -d / 2 - 0.0005]}>
              <mesh>
                <boxGeometry args={[0.028, deckH * 0.48, 0.0015]} />
                <meshStandardMaterial color="#0a0c10" roughness={0.6} />
              </mesh>
              <mesh position={[0, 0, -0.0006]}>
                <boxGeometry args={[0.022, deckH * 0.18, 0.001]} />
                <meshBasicMaterial color={accentColor} />
              </mesh>
            </group>
          ))}
          <mesh position={[0, deckH * 0.35 + 0.001, d / 2 + 0.0004]} userData={{ skipToon: true }}>
            <boxGeometry args={[w * 0.72, 0.0022, 0.0012]} />
            <meshBasicMaterial
              ref={gamingLightbarMatRef}
              color={accentColor}
              transparent
              opacity={rgbOn ? 1 : 0.2}
            />
          </mesh>
        </group>
      )}

      {/* Rugged: Protective Corner Bumpers on Deck */}
      {style === "rugged" &&
        (
          [
            [-w / 2 + 0.009, -d / 2 + 0.009],
            [w / 2 - 0.009, -d / 2 + 0.009],
            [-w / 2 + 0.009, d / 2 - 0.009],
            [w / 2 - 0.009, d / 2 - 0.009],
          ] as const
        ).map(([bx, bz], idx) => (
          <mesh key={`bumper-${idx}`} position={[bx, deckH / 2 + 0.0012, bz]} castShadow>
            <boxGeometry args={[0.022, deckH + 0.002, 0.022]} />
            <meshStandardMaterial color="#101318" roughness={0.85} metalness={0.08} />
          </mesh>
        ))}

      {/* RGB & Screen Desk Glow Planes */}
      <group ref={rgbGlowGroupRef} visible={rgbOn}>
        <SurfaceGlowPlane
          glowTex={glowTex}
          color="#38bdf8"
          opacity={rgbOn ? (isDark ? 0.42 : 0.18) : 0}
          size={[w * 1.25, d * 1.15]}
          localOffset={[0, -d * 0.08]}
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
      {!isOff && (
        <SurfaceGlowPlane
          glowTex={glowTex}
          color={screenGlowColor}
          opacity={isDark ? 0.26 : 0.09}
          size={[w * 1.15, 0.34]}
          localOffset={[0, d * 0.25]}
          localY={0.0022}
          itemXCm={item.xCm}
          itemZCm={item.zCm}
          itemRotDeg={item.rotationDeg}
          deskWidthCm={deskWidthCm}
          deskDepthCm={deskDepthCm}
          clipToDesk={item.placement === "on_desk"}
        />
      )}

      {/* Framed Glass Trackpad */}
      <mesh position={[0, deckH + 0.0012, trackpadZ]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[trackpadW + 0.003, trackpadD + 0.003]} />
        <meshStandardMaterial color="#11161e" roughness={0.4} metalness={0.5} />
      </mesh>
      <mesh position={[0, deckH + 0.0015, trackpadZ]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[trackpadW, trackpadD]} />
        <meshPhysicalMaterial
          color={style === "rugged" ? "#191e26" : "#1e242e"}
          roughness={style === "rugged" ? 0.35 : 0.12}
          metalness={0.35}
          clearcoat={style === "rugged" ? 0.25 : 0.85}
        />
      </mesh>

      {/* Machined Hinge Barrels */}
      {style === "ultrabook" ? (
        <mesh position={[0, deckH + 0.001, -d / 2 + hingeInset]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.0036, 0.0036, w * 0.72, 12]} />
          <meshPhysicalMaterial color="#161b24" metalness={0.85} roughness={0.22} />
        </mesh>
      ) : (
        [-w * 0.32, w * 0.32].map((hx, idx) => (
          <mesh key={`hinge-${idx}`} position={[hx, deckH + 0.0012, -d / 2 + hingeInset]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry
              args={[
                style === "rugged" ? 0.0062 : 0.0046,
                style === "rugged" ? 0.0062 : 0.0046,
                style === "convertible" ? 0.026 : 0.032,
                12,
              ]}
            />
            <meshPhysicalMaterial
              color={style === "convertible" ? "#cbd5e1" : style === "rugged" ? "#3b4252" : "#161b24"}
              metalness={0.9}
              roughness={0.18}
            />
          </mesh>
        ))
      )}

      {/* Side USB Wireless Dongles when running off the laptop (no PC chassis) */}
      {!hasPcCase && (
        <>
          <WirelessDongle
            position={[w / 2, deckH * 0.55 + 0.001, -d * 0.22]}
            rotation={[0, 0, -Math.PI / 2]}
            accentColor="#38bdf8"
          />
          <WirelessDongle
            position={[w / 2, deckH * 0.55 + 0.001, -d * 0.08]}
            rotation={[0, 0, -Math.PI / 2]}
            accentColor="#e58f3c"
          />
        </>
      )}

      {/* Hinged Lid (Open or Closed) */}
      <group ref={hingeRef} position={[0, deckH + 0.001, -d / 2 + hingeInset]} rotation={[hingeRotX, 0, 0]}>
        {selected && blocked && isOpen && (
          <mesh position={[0, openLidH, 0]} userData={{ skipToon: true }}>
            <boxGeometry args={[w * 0.96, 0.006, 0.01]} />
            <meshBasicMaterial color="#eb7366" />
          </mesh>
        )}
        <mesh
          position={[0, openLidH / 2, 0]}
          geometry={getRoundedBoxGeometry(
            w,
            openLidH,
            lidThick,
            style === "ultrabook" ? 0.0014 : 0.002,
          )}
          castShadow
          receiveShadow
        >
          <meshPhysicalMaterial
            color={finishColor}
            metalness={deckMatMetalness}
            roughness={deckMatRoughness}
            clearcoat={style === "rugged" ? 0.08 : 0.26}
          />
        </mesh>

        {/* Rugged: Lid Corner Bumpers */}
        {style === "rugged" &&
          (
            [
              [-w / 2 + 0.01, openLidH - 0.01],
              [w / 2 - 0.01, openLidH - 0.01],
            ] as const
          ).map(([bx, by], idx) => (
            <mesh key={`lid-bump-${idx}`} position={[bx, by, 0]}>
              <boxGeometry args={[0.022, 0.022, lidThick + 0.0025]} />
              <meshStandardMaterial color="#101318" roughness={0.85} />
            </mesh>
          ))}

        {/* Gaming: Geometric Lid Accent Lines */}
        {style === "gaming" &&
          [-1, 1].map((side) => (
            <mesh
              key={`lid-accent-${side}`}
              position={[side * w * 0.26, openLidH * 0.52, -lidThick / 2 - 0.0005]}
              rotation={[0, 0, side * 0.34]}
            >
              <boxGeometry args={[0.003, openLidH * 0.56, 0.001]} />
              <meshBasicMaterial color={accentColor} />
            </mesh>
          ))}

        {/* Dark Inner Bezel Rim */}
        <mesh position={[0, openLidH / 2, lidThick / 2 + 0.0004]}>
          <planeGeometry args={[w * 0.97, openLidH * 0.95]} />
          <meshStandardMaterial color="#090c10" roughness={0.5} metalness={0.2} />
        </mesh>

        {/* Front Screen */}
        <ScreenSurface
          width={screenW}
          height={screenH}
          position={[0, openLidH / 2, lidThick / 2 + 0.0009]}
          isOff={isOff}
          screenMode={screenMode}
          screenPattern={activeSrc ? activeSrc.screenPattern : item.screenPattern}
          animatedWallpaper={activeSrc ? activeSrc.animatedWallpaper : item.animatedWallpaper}
          screenColor={activeSrc ? (activeSrc.screenColor ?? item.accentColor) : (item.screenColor ?? item.accentColor)}
          screenBrightness={item.screenBrightness}
          screenMediaUrl={activeSrc ? activeSrc.screenMediaUrl : item.screenMediaUrl}
          screenMediaKind={activeSrc ? activeSrc.screenMediaKind : item.screenMediaKind}
          lightingMood={lightingMood}
          spanSlice={spanSlice}
        />

        {/* Webcam Notch/Pill & Lens */}
        {style === "pro_studio" && (
          <mesh position={[0, openLidH * 0.5 + screenH * 0.5 - 0.004, lidThick / 2 + 0.0011]}>
            <planeGeometry args={[0.026, 0.008]} />
            <meshBasicMaterial color="#090c10" />
          </mesh>
        )}
        <mesh position={[0, openLidH * 0.5 + screenH * 0.5 + (style === "pro_studio" ? -0.004 : 0.004), lidThick / 2 + 0.0013]}>
          <circleGeometry args={[0.0018, 10]} />
          <meshPhysicalMaterial color="#182b49" metalness={0.2} roughness={0.1} clearcoat={1} />
        </mesh>

        {/* Original Mark on Back of Lid */}
        <MarkPlane
          item={item}
          baseSize={Math.min(w, openLidH)}
          position={[0, openLidH / 2, -lidThick / 2 - 0.0008]}
          rotation={[0, Math.PI, 0]}
        />
      </group>
    </group>
  );
}

export function LaptopStandModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const style: LaptopStandStyleKind = item.laptopStandStyle ?? "a_frame";
  const color = item.finishColor ?? (style === "vertical_dock" ? "#222731" : "#aeb6c2");
  const angleDeg = Math.max(0, Math.min(45, item.standAngleDeg ?? 18));
  const angle = (angleDeg * Math.PI) / 180;
  const hingeY = h * 0.58;
  const walnutTex = useMemo(() => (style === "walnut_steel" ? getWoodGrainTexture("#785134", "#3d2514") : null), [style]);

  if (style === "vertical_dock") {
    const slotGap = Math.max(0.018, w * 0.24);
    const archH = Math.max(0.052, h * 0.92);
    return (
      <group>
        {/* Weighted CNC aluminum base slab */}
        <mesh position={[0, 0.009, 0]} geometry={getRoundedBoxGeometry(w, 0.018, d, 0.004)} castShadow receiveShadow>
          <meshPhysicalMaterial color={color} metalness={0.86} roughness={0.22} clearcoat={0.24} />
        </mesh>
        {/* Twin sculpted vertical clamshell arch walls with felt inner liners */}
        {([-1, 1] as const).map((side) => (
          <group key={side} position={[side * (slotGap * 0.5 + w * 0.16), archH * 0.5 + 0.014, 0]}>
            <mesh geometry={getRoundedBoxGeometry(w * 0.28, archH, d * 0.9, 0.005)} castShadow receiveShadow>
              <meshPhysicalMaterial color={color} metalness={0.86} roughness={0.22} clearcoat={0.24} />
            </mesh>
            <mesh position={[-side * (w * 0.142), 0, 0]}>
              <boxGeometry args={[0.003, archH * 0.88, d * 0.84]} />
              <meshStandardMaterial color="#13171f" roughness={0.94} metalness={0.02} />
            </mesh>
          </group>
        ))}
        {/* Recessed silicone floor channel */}
        <mesh position={[0, 0.019, 0]}>
          <boxGeometry args={[slotGap, 0.004, d * 0.86]} />
          <meshStandardMaterial color="#11151c" roughness={0.92} />
        </mesh>
      </group>
    );
  }

  if (style === "z_arm") {
    return (
      <group>
        {/* Heavy flat weighted aluminum base */}
        <mesh position={[0, 0.0055, 0]} geometry={getRoundedBoxGeometry(w * 0.86, 0.011, d * 0.88, 0.003)} castShadow receiveShadow>
          <meshPhysicalMaterial color={color} metalness={0.86} roughness={0.22} clearcoat={0.22} />
        </mesh>
        {/* Lower pivot barrel */}
        <mesh position={[0, 0.016, d * 0.18]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.011, 0.011, w * 0.42, 16]} />
          <meshPhysicalMaterial color="#1a202b" metalness={0.9} roughness={0.18} />
        </mesh>
        {/* Single heavy-duty swept Z-arm spine */}
        <mesh position={[0, hingeY * 0.56, 0]} rotation={[-0.36, 0, 0]} geometry={getRoundedBoxGeometry(w * 0.34, hingeY * 1.08, 0.016, 0.003)} castShadow>
          <meshPhysicalMaterial color={color} metalness={0.86} roughness={0.22} />
        </mesh>
        {/* Upper pivot barrel */}
        <mesh position={[0, hingeY, -d * 0.14]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.012, 0.012, w * 0.46, 16]} />
          <meshPhysicalMaterial color="#1a202b" metalness={0.9} roughness={0.18} />
        </mesh>
        {/* Ventilated tilting top tray */}
        <group position={[0, hingeY, -d * 0.14]} rotation={[angle, 0, 0]}>
          <mesh position={[0, 0, d * 0.18]} geometry={getRoundedBoxGeometry(w * 0.94, 0.009, d * 0.92, 0.003)} castShadow receiveShadow>
            <meshPhysicalMaterial color={color} metalness={0.86} roughness={0.22} clearcoat={0.22} />
          </mesh>
          {/* Cooling ventilation slots */}
          {[-0.22, 0, 0.22].map((fx, idx) => (
            <mesh key={idx} position={[w * fx, 0.0048, d * 0.14]}>
              <boxGeometry args={[w * 0.14, 0.0012, d * 0.46]} />
              <meshStandardMaterial color="#0f1319" roughness={0.8} />
            </mesh>
          ))}
          {/* Twin silicone retention hooks */}
          {([-w * 0.34, w * 0.34] as const).map((hx, idx) => (
            <mesh key={idx} position={[hx, 0.012, d * 0.62]} geometry={getRoundedBoxGeometry(0.026, 0.016, 0.016, 0.003)} castShadow>
              <meshStandardMaterial color="#151921" roughness={0.82} />
            </mesh>
          ))}
        </group>
      </group>
    );
  }

  if (style === "walnut_steel") {
    return (
      <group>
        {/* Bent brushed-steel rear spine & base runners */}
        {([-w * 0.38, w * 0.38] as const).map((sx, idx) => (
          <group key={idx} position={[sx, 0, 0]}>
            <mesh position={[0, 0.005, 0]} geometry={getRoundedBoxGeometry(0.016, 0.01, d * 0.88, 0.002)} castShadow receiveShadow>
              <meshPhysicalMaterial color="#1e232c" metalness={0.82} roughness={0.28} />
            </mesh>
            {/* Sculpted walnut wood side cheek */}
            <mesh position={[0, hingeY * 0.56, -d * 0.04]} rotation={[angle * 0.8, 0, 0]} geometry={getRoundedBoxGeometry(0.018, hingeY * 0.92, d * 0.86, 0.004)} castShadow>
              <meshPhysicalMaterial map={walnutTex ?? undefined} color="#b58355" roughness={0.52} metalness={0.05} clearcoat={0.22} />
            </mesh>
            {/* Brass side accent pin */}
            <mesh position={[idx === 0 ? -0.0095 : 0.0095, hingeY * 0.65, -d * 0.14]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.0045, 0.0045, 0.002, 12]} />
              <meshPhysicalMaterial color="#c8a26a" metalness={0.92} roughness={0.2} />
            </mesh>
          </group>
        ))}
        {/* Steel crossbar bridge */}
        <mesh position={[0, hingeY * 0.48, -d * 0.18]} geometry={getRoundedBoxGeometry(w * 0.74, 0.014, 0.022, 0.002)} castShadow>
          <meshPhysicalMaterial color="#1e232c" metalness={0.85} roughness={0.26} />
        </mesh>
        {/* Angled top steel + cork/felt pads */}
        <group position={[0, hingeY, -d * 0.12]} rotation={[angle, 0, 0]}>
          {([-w * 0.38, w * 0.38] as const).map((sx, idx) => (
            <mesh key={idx} position={[sx, 0.004, d * 0.18]}>
              <boxGeometry args={[0.019, 0.004, d * 0.76]} />
              <meshStandardMaterial color="#2d241e" roughness={0.92} />
            </mesh>
          ))}
          <mesh position={[0, 0.011, d * 0.56]} geometry={getRoundedBoxGeometry(w * 0.78, 0.014, 0.016, 0.003)} castShadow>
            <meshPhysicalMaterial color="#1e232c" metalness={0.82} roughness={0.28} />
          </mesh>
        </group>
      </group>
    );
  }

  // Default: "a_frame" — ventilated CNC aluminum open A-frame
  return (
    <group>
      {/* Twin beveled base rails + rear tie bar */}
      {([-w * 0.35, w * 0.35] as const).map((sx, idx) => (
        <mesh key={`rail-${idx}`} position={[sx, 0.0055, 0]} geometry={getRoundedBoxGeometry(0.026, 0.011, d * 0.9, 0.003)} castShadow receiveShadow>
          <meshPhysicalMaterial color={color} metalness={0.86} roughness={0.24} clearcoat={0.2} />
        </mesh>
      ))}
      <mesh position={[0, 0.0055, -d * 0.38]} geometry={getRoundedBoxGeometry(w * 0.72, 0.01, 0.024, 0.003)} castShadow>
        <meshPhysicalMaterial color={color} metalness={0.86} roughness={0.24} />
      </mesh>
      {/* Angled A-frame support legs */}
      {([-w * 0.35, w * 0.35] as const).map((sx, idx) => (
        <mesh key={`arm-${idx}`} position={[sx, hingeY * 0.52, -d * 0.1]} rotation={[-0.22, 0, 0]} geometry={getRoundedBoxGeometry(0.022, hingeY * 1.02, 0.026, 0.003)} castShadow>
          <meshPhysicalMaterial color={color} metalness={0.86} roughness={0.22} />
        </mesh>
      ))}
      {/* Machined Hinge Barrel */}
      <mesh position={[0, hingeY, -d * 0.14]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.01, 0.01, w * 0.76, 14]} />
        <meshPhysicalMaterial color="#181d26" metalness={0.9} roughness={0.2} />
      </mesh>
      {/* Open ventilated tilt cradle */}
      <group position={[0, hingeY, -d * 0.14]} rotation={[angle, 0, 0]}>
        {([-w * 0.35, w * 0.35] as const).map((sx, idx) => (
          <group key={`tray-${idx}`} position={[sx, 0, d * 0.18]}>
            <mesh geometry={getRoundedBoxGeometry(0.032, 0.009, d * 0.92, 0.003)} castShadow receiveShadow>
              <meshPhysicalMaterial color={color} metalness={0.86} roughness={0.22} clearcoat={0.22} />
            </mesh>
            <mesh position={[0, 0.0052, 0]}>
              <boxGeometry args={[0.016, 0.0018, d * 0.74]} />
              <meshStandardMaterial color="#11161d" roughness={0.92} />
            </mesh>
            {/* Curved front laptop catch hook */}
            <mesh position={[0, 0.012, d * 0.45]} geometry={getRoundedBoxGeometry(0.028, 0.016, 0.016, 0.003)} castShadow>
              <meshPhysicalMaterial color="#151921" metalness={0.4} roughness={0.55} />
            </mesh>
          </group>
        ))}
        {/* Center structural cross-brace */}
        <mesh position={[0, 0, d * 0.14]} geometry={getRoundedBoxGeometry(w * 0.7, 0.008, 0.036, 0.002)} castShadow>
          <meshPhysicalMaterial color={color} metalness={0.86} roughness={0.22} />
        </mesh>
      </group>
    </group>
  );
}

export function PhoneModel({
  item,
  w,
  d,
  h,
  lightingMood,
}: {
  item: DeskItem;
  w: number;
  d: number;
  h: number;
  lightingMood: LightingMood;
}) {
  const faceUp = item.phoneFaceUp ?? false;
  const camCount = item.phoneCameraCount ?? 3;
  const bodyColor = item.finishColor ?? "#202632";
  const screenMode = item.screenMode ?? "animated";
  const isOff = screenMode === "off" || item.screenPattern === "off";
  const bodyGeo = useMemo(
    () => getRoundedBoxGeometry(w, h, d, Math.min(h * 0.4, 0.003), 2),
    [w, d, h],
  );
  const bumpW = camCount === 1 ? w * 0.28 : w * 0.42;
  const bumpD = camCount === 1 ? w * 0.28 : camCount === 2 ? w * 0.42 : w * 0.44;
  const lensPositions: Array<[number, number]> =
    camCount === 1
      ? [[0, 0]]
      : camCount === 2
        ? [
            [0, -bumpD * 0.24],
            [0, bumpD * 0.24],
          ]
        : [
            [-bumpW * 0.22, -bumpD * 0.22],
            [-bumpW * 0.22, bumpD * 0.22],
            [bumpW * 0.22, 0],
          ];

  return (
    <group rotation={[faceUp ? 0 : Math.PI, 0, 0]} position={[0, h / 2, 0]}>
      {/* Chassis */}
      <mesh geometry={bodyGeo} castShadow receiveShadow>
        <meshPhysicalMaterial
          color={bodyColor}
          metalness={0.78}
          roughness={0.28}
          clearcoat={0.45}
        />
      </mesh>
      {/* Front Display */}
      <group position={[0, h / 2 + 0.0007, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ScreenSurface
          width={w * 0.9}
          height={d * 0.92}
          position={[0, 0, 0]}
          isOff={isOff}
          screenMode={screenMode}
          screenPattern={item.screenPattern ?? "gradient"}
          animatedWallpaper={item.animatedWallpaper ?? "aurora"}
          screenColor={item.screenColor ?? item.accentColor ?? "#38bdf8"}
          screenBrightness={item.screenBrightness}
          screenMediaUrl={item.screenMediaUrl}
          screenMediaKind={item.screenMediaKind}
          lightingMood={lightingMood}
        />
        <mesh position={[0, d * 0.42, 0.0005]}>
          <planeGeometry args={[w * 0.26, d * 0.025]} />
          <meshBasicMaterial color="#05070a" />
        </mesh>
      </group>
      {/* Rear Glass Backplate + Camera Island + Logo Mark */}
      <group position={[0, -h / 2 - 0.0007, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <MarkPlane
          item={item}
          baseSize={Math.min(w, d) * 1.15}
          position={[0, 0, 0.0012]}
          rotation={[0, 0, 0]}
        />
        <group position={[-w * 0.24, d * 0.3, 0.0018]}>
          <mesh castShadow>
            <boxGeometry args={[bumpW, bumpD, 0.0028]} />
            <meshPhysicalMaterial color={bodyColor} metalness={0.7} roughness={0.22} clearcoat={0.6} />
          </mesh>
          {lensPositions.map(([lx, ly], idx) => (
            <group key={idx} position={[lx, ly, 0.002]}>
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[w * 0.085, w * 0.085, 0.0018, 16]} />
                <meshStandardMaterial color="#090b10" metalness={0.85} roughness={0.18} />
              </mesh>
              <mesh position={[0, 0, 0.001]}>
                <circleGeometry args={[w * 0.055, 14]} />
                <meshPhysicalMaterial color="#182b49" metalness={0.2} roughness={0.08} clearcoat={1} />
              </mesh>
            </group>
          ))}
        </group>
      </group>
    </group>
  );
}
