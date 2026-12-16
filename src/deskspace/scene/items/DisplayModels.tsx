import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

import type { SharedScreenSource, SpanSlice } from "../../core/screenSpan";
import type { DeskItem, LightingMood } from "../../core/types";
import { getKeyboardRgbGlowTexture, getKeyboardTexture, getRgbGlowTexture } from "../proceduralTextures";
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
  hasPcCase = true,
  hasDisplaySource = true,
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
  hasPcCase?: boolean;
  hasDisplaySource?: boolean;
  spanSlice?: SpanSlice;
  sharedScreen?: SharedScreenSource | null;
  deskWidthCm?: number;
  deskDepthCm?: number;
  isLowEnd?: boolean;
}) {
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
  const screenGlowColor =
    (activeSrc ? (activeSrc.screenColor ?? item.accentColor) : (item.screenColor ?? item.accentColor)) ??
    "#38bdf8";
  const glowTex = useMemo(() => getRgbGlowTexture(), []);
  const standType = item.standType ?? "center_foot";
  const bezel = item.bezelColor ?? "#11151c";
  const curveAmt = Math.min(100, Math.max(0, item.monitorCurve ?? 0));
  const curvedBezelGeo = useMemo(
    () => (curveAmt > 0.5 ? buildCurvedBezelGeometry(panelW, panelH, 0.018, curveAmt) : null),
    [panelW, panelH, curveAmt],
  );
  useEffect(() => () => curvedBezelGeo?.dispose(), [curvedBezelGeo]);
  const bezelGeo = curvedBezelGeo ?? getRoundedBoxGeometry(panelW, panelH, 0.018, 0.003);

  const landscapePivotY = standH + panelH * 0.45;
  const portraitPivotY = Math.max(landscapePivotY, panelW * 0.5 + 0.045);

  useFrame((_, delta) => {
    if (!panelPivotRef.current) return;
    const goalZ = isPortrait ? Math.PI / 2 : 0;
    const goalY = isPortrait ? portraitPivotY : landscapePivotY;
    const dt = Math.min(delta, 0.05);
    panelPivotRef.current.rotation.z = THREE.MathUtils.damp(panelPivotRef.current.rotation.z, goalZ, 10, dt);
    panelPivotRef.current.position.y = THREE.MathUtils.damp(panelPivotRef.current.position.y, goalY, 10, dt);
  });

  return (
    <group>
      {/* Stand Base Variants */}
      {standType === "center_foot" && (
        <mesh position={[0, 0.006, 0]} castShadow receiveShadow>
          <boxGeometry args={[Math.min(w * 0.42, 0.26), 0.012, d * 0.85]} />
          <meshPhysicalMaterial color="#212731" metalness={0.85} roughness={0.28} clearcoat={0.25} />
        </mesh>
      )}
      {standType === "wide_legs" && (
        <group>
          <mesh position={[-0.08, 0.006, 0.01]} rotation={[0, -0.35, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.022, 0.012, d * 0.92]} />
            <meshPhysicalMaterial color="#212731" metalness={0.85} roughness={0.28} />
          </mesh>
          <mesh position={[0.08, 0.006, 0.01]} rotation={[0, 0.35, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.022, 0.012, d * 0.92]} />
            <meshPhysicalMaterial color="#212731" metalness={0.85} roughness={0.28} />
          </mesh>
        </group>
      )}
      {standType === "arm_plate" && (
        <mesh position={[0, 0.008, -d * 0.36]} castShadow receiveShadow>
          <boxGeometry args={[0.1, 0.016, 0.08]} />
          <meshPhysicalMaterial color="#1b2029" metalness={0.85} roughness={0.28} />
        </mesh>
      )}

      {/* Neck */}
      <mesh
        position={[0, (isPortrait ? portraitPivotY * 0.52 : standH * 0.65), standType === "arm_plate" ? -d * 0.36 : -d * 0.22]}
        castShadow
      >
        <boxGeometry args={[0.036, isPortrait ? portraitPivotY * 0.92 : standH * 1.1, 0.026]} />
        <meshPhysicalMaterial color="#2a323f" metalness={0.85} roughness={0.26} clearcoat={0.2} />
      </mesh>

      {/* Pivoting Display Panel (Landscape ↔ Portrait 90° spin on arm) */}
      <group
        ref={panelPivotRef}
        position={[0, isPortrait ? portraitPivotY : landscapePivotY, -d * 0.08]}
      >
        {/* Display Bezel */}
        <mesh geometry={bezelGeo} castShadow receiveShadow>
          <meshPhysicalMaterial color={bezel} metalness={0.45} roughness={0.38} clearcoat={0.3} />
        </mesh>

        {/* Screen Surface (Off / Color / Pattern / GPU Animated / Local Media) */}
        <ScreenSurface
          width={panelW - 0.014}
          height={panelH - 0.016}
          position={[0, 0, 0.01]}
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

        {/* Bottom-right Bezel Power / Standby LED */}
        {!explicitOff && (
          <mesh position={[panelW * 0.43, -panelH * 0.45, 0.0105]} userData={{ skipToon: true }}>
            <boxGeometry args={[0.008, 0.0025, 0.002]} />
            <meshBasicMaterial color={noSignal ? "#e58f3c" : "#5ec79a"} />
          </mesh>
        )}

        {/* Optional Original Mark on Rear of Display */}
        <MarkPlane
          item={item}
          baseSize={Math.min(panelW, panelH)}
          position={[0, 0, -0.0105]}
          rotation={[0, Math.PI, 0]}
        />
      </group>

      {!isOff && (
        <SurfaceGlowPlane
          glowTex={glowTex}
          color={screenGlowColor}
          opacity={lightingMood === "late_night" ? 0.34 : 0.12}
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

      {lightingMood === "late_night" && !isOff && (
        <>
          <mesh position={[0, standH + panelH * 0.45, -d * 0.08 - 0.011]}>
            <planeGeometry args={[w * 0.72, 0.018]} />
            <meshBasicMaterial color="#e58f3c" />
          </mesh>
          {!isLowEnd && (
            <pointLight
              position={[0, standH + panelH * 0.45, -d * 0.08 - 0.08]}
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
  const color = item.finishColor ?? "#2c333f";
  const angleDeg = Math.max(0, Math.min(45, item.standAngleDeg ?? 18));
  const angle = (angleDeg * Math.PI) / 180;
  const hingeY = h * 0.55;
  const baseGeo = useMemo(() => getRoundedBoxGeometry(w * 0.92, 0.011, d * 0.9, 0.003, 2), [w, d]);
  const armGeo = useMemo(() => getRoundedBoxGeometry(0.022, hingeY, 0.028, 0.003, 2), [hingeY]);
  const plateGeo = useMemo(() => getRoundedBoxGeometry(w * 0.94, 0.01, d * 0.92, 0.003, 2), [w, d]);
  const lipGeo = useMemo(() => getRoundedBoxGeometry(w * 0.72, 0.014, 0.02, 0.003, 2), [w]);

  return (
    <group>
      {/* Beveled Base Foot */}
      <mesh position={[0, 0.0055, 0]} geometry={baseGeo} castShadow receiveShadow>
        <meshPhysicalMaterial color={color} metalness={0.85} roughness={0.26} clearcoat={0.18} />
      </mesh>
      {/* Beveled Support Arms */}
      <mesh position={[-w * 0.32, hingeY * 0.5, -d * 0.05]} rotation={[-0.12, 0, 0]} geometry={armGeo} castShadow>
        <meshPhysicalMaterial color={color} metalness={0.85} roughness={0.24} />
      </mesh>
      <mesh position={[w * 0.32, hingeY * 0.5, -d * 0.05]} rotation={[-0.12, 0, 0]} geometry={armGeo} castShadow>
        <meshPhysicalMaterial color={color} metalness={0.85} roughness={0.24} />
      </mesh>
      {/* Machined Hinge Barrel */}
      <mesh position={[0, hingeY, -d * 0.12]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.011, 0.011, w * 0.74, 14]} />
        <meshPhysicalMaterial color="#181d26" metalness={0.9} roughness={0.2} />
      </mesh>
      {/* Tilt platform (editable angle) */}
      <group position={[0, hingeY, -d * 0.12]} rotation={[angle, 0, 0]}>
        <mesh position={[0, 0, d * 0.18]} geometry={plateGeo} castShadow receiveShadow>
          <meshPhysicalMaterial color={color} metalness={0.85} roughness={0.24} clearcoat={0.22} />
        </mesh>
        {/* Anti-slip silicone strips */}
        {[-w * 0.34, w * 0.34].map((sx, idx) => (
          <mesh key={idx} position={[sx, 0.0055, d * 0.18]}>
            <boxGeometry args={[0.014, 0.0015, d * 0.68]} />
            <meshStandardMaterial color="#11161d" roughness={0.92} metalness={0.04} />
          </mesh>
        ))}
        {/* Front lip */}
        <mesh position={[0, 0.011, d * 0.6]} geometry={lipGeo} castShadow>
          <meshPhysicalMaterial color="#11161d" metalness={0.35} roughness={0.45} />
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
