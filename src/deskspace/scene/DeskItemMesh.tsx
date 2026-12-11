import { memo, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";

import type { ItemClearanceStatus } from "../core/clearanceMath";
import { effectiveBaseDimensions } from "../core/fitMath";
import type {
  DeskItem,
  ItemFitStatus,
  LightingMood,
  RenderStyle,
  SurfaceFinishStyle,
} from "../core/types";
import {
  getContactShadowTexture,
  getFabricTexture,
  getKeyboardTexture,
  getLidMarkTexture,
  getNotebookCoverTexture,
  getSteamPuffTexture,
} from "./proceduralTextures";
import { ScreenSurface } from "./ScreenSurface";
import { getRoundedBoxGeometry } from "./roundedBoxCache";
import { applyRenderStyleToGroup } from "./toonStyle";

const CM_TO_M = 0.01;

const EXPLODE_ELEVATION_M: Partial<Record<DeskItem["kind"], number>> = {
  monitor: 0.36,
  laptop: 0.3,
  desk_shelf: 0.16,
  laptop_stand: 0.14,
  pc_case: 0.22,
  lamp: 0.22,
  speaker: 0.2,
  microphone: 0.2,
  mic_arm: 0.22,
  headphone_stand: 0.2,
  keyboard: 0.1,
  mouse: 0.1,
  mousepad: 0.05,
  notebook: 0.1,
  audio_interface: 0.12,
  console: 0.16,
  phone: 0.12,
  mug: 0.14,
  pen: 0.1,
};

interface DeskItemMeshProps {
  item: DeskItem;
  deskHeightCm: number;
  standElevationCm?: number;
  standKind?: DeskItem["kind"];
  standDepthCm?: number;
  standTiltDeg?: number;
  fitStatus: ItemFitStatus | undefined;
  clearanceStatus?: ItemClearanceStatus;
  pulseWarning?: boolean;
  selected: boolean;
  lightingMood: LightingMood;
  renderStyle?: RenderStyle;
  explodeMode?: boolean;
  assembleRevision?: number;
  itemIndex?: number;
  reducedMotion?: boolean;
  onSelect: (id: string) => void;
  onDragStart: (id: string, e: ThreeEvent<PointerEvent>) => void;
  onHover?: (id: string, hovered: boolean) => void;
}

function finishProps(style: SurfaceFinishStyle | undefined, baseRough = 0.35, baseMetal = 0.4) {
  if (style === "gloss") return { roughness: 0.14, metalness: 0.25, clearcoat: 0.9 };
  if (style === "soft_touch") return { roughness: 0.72, metalness: 0.06, clearcoat: 0.05 };
  return { roughness: baseRough, metalness: baseMetal, clearcoat: 0.22 };
}

export const DeskItemMesh = memo(function DeskItemMesh({
  item,
  deskHeightCm,
  standElevationCm = 0,
  standKind,
  standDepthCm = 0,
  standTiltDeg = 0,
  fitStatus,
  clearanceStatus,
  pulseWarning = false,
  selected,
  lightingMood,
  renderStyle = "toon",
  explodeMode = false,
  assembleRevision = 0,
  itemIndex = 0,
  reducedMotion = false,
  onSelect,
  onDragStart,
  onHover,
}: DeskItemMeshProps) {
  const groupRef = useRef<THREE.Group>(null);
  const eff = effectiveBaseDimensions(item);
  const w = eff.w * CM_TO_M;
  const d = eff.d * CM_TO_M;
  const h = eff.h * CM_TO_M;

  const x = item.xCm * CM_TO_M;
  const z = item.zCm * CM_TO_M;
  const deskTopY = deskHeightCm * CM_TO_M;
  const onLaptopStand = item.kind === "laptop" && standKind === "laptop_stand" && standElevationCm > 0;
  const isUnderTray = item.kind === "drawer_unit" && item.drawerStyle === "under_tray";
  const baseY =
    item.placement === "under_desk"
      ? isUnderTray
        ? Math.max(0.05, deskTopY - 0.032 - h)
        : 0.002
      : onLaptopStand
        ? deskTopY + standElevationCm * CM_TO_M * 0.55
        : deskTopY + standElevationCm * CM_TO_M;
  const explodeOffsetM = explodeMode ? (EXPLODE_ELEVATION_M[item.kind] ?? 0) : 0;
  const targetY = baseY + explodeOffsetM;
  const rotY = (-item.rotationDeg * Math.PI) / 180;

  const animStateRef = useRef({
    elapsed: 0,
    settled: reducedMotion,
    currentY: reducedMotion
      ? targetY
      : isUnderTray
        ? Math.max(0.05, baseY - 0.14)
        : baseY + (item.placement === "under_desk" ? 0.18 : 0.48),
    currentScale: reducedMotion ? 1 : 0.86,
  });

  useEffect(() => {
    const st = animStateRef.current;
    if (reducedMotion) {
      st.settled = true;
      st.currentY = targetY;
      st.currentScale = 1;
      if (groupRef.current) {
        groupRef.current.position.y = targetY;
        groupRef.current.scale.setScalar(1);
      }
      return;
    }
    st.elapsed = 0;
    st.settled = false;
    st.currentY = isUnderTray
      ? Math.max(0.05, baseY - 0.14)
      : baseY + (item.placement === "under_desk" ? 0.18 : 0.48);
    st.currentScale = 0.86;
    if (groupRef.current) {
      groupRef.current.position.y = st.currentY;
      groupRef.current.scale.setScalar(st.currentScale);
    }
    // Only replay the drop-in intro when assembleRevision increments or reducedMotion changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assembleRevision, reducedMotion]);

  useEffect(() => {
    if (!reducedMotion) {
      animStateRef.current.settled = false;
    } else if (groupRef.current) {
      animStateRef.current.currentY = targetY;
      groupRef.current.position.y = targetY;
    }
  }, [targetY, reducedMotion]);

  useFrame((_, delta) => {
    const grp = groupRef.current;
    const st = animStateRef.current;
    if (!grp || st.settled) return;

    const dt = Math.min(delta, 0.05);
    st.elapsed += dt;
    const delay = itemIndex * 0.048;

    if (st.elapsed < delay) {
      grp.position.y = st.currentY;
      grp.scale.setScalar(st.currentScale);
      return;
    }

    st.currentY = THREE.MathUtils.damp(st.currentY, targetY, 8.5, dt);
    const popElapsed = Math.max(0, st.elapsed - delay);
    const targetPopScale = popElapsed < 0.22 ? 1.045 : 1;
    st.currentScale = THREE.MathUtils.damp(st.currentScale, targetPopScale, 12, dt);
    grp.position.y = st.currentY;
    grp.scale.setScalar(st.currentScale);

    if (
      popElapsed >= 0.22 &&
      Math.abs(st.currentY - targetY) < 0.0006 &&
      Math.abs(st.currentScale - 1) < 0.001
    ) {
      st.currentY = targetY;
      st.currentScale = 1;
      st.settled = true;
      grp.position.y = targetY;
      grp.scale.setScalar(1);
    }
  });

  useLayoutEffect(() => {
    applyRenderStyleToGroup(groupRef.current, renderStyle);
  });

  const fits = fitStatus?.fits ?? true;
  const hasClearanceConflict = Boolean(clearanceStatus?.hasConflict);
  const highlightColor =
    pulseWarning || !fits
      ? "#eb7366"
      : selected
        ? item.locked
          ? "#4ade80"
          : hasClearanceConflict
            ? "#eb7366"
            : "#e58f3c"
        : "#5ec79a";
  const showOutline = !fits || selected || pulseWarning;

  // Match LaptopStandModel's exact hinge pivot & tilted cradle surface when stacked.
  const standAngleRad = onLaptopStand
    ? (Math.max(0, Math.min(45, standTiltDeg)) * Math.PI) / 180
    : 0;
  const standDs = onLaptopStand ? standDepthCm * CM_TO_M : 0;

  return (
    <group
      ref={groupRef}
      position-x={x}
      position-z={z}
      rotation={[0, rotY, 0]}
      onPointerDown={(e) => {
        e.stopPropagation();
        onSelect(item.id);
        onDragStart(item.id, e);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        onHover?.(item.id, true);
      }}
      onPointerOut={() => {
        onHover?.(item.id, false);
      }}
    >
      <group
        position={onLaptopStand ? [0, 0, -standDs * 0.12] : [0, 0, 0]}
        rotation={[standAngleRad, 0, 0]}
      >
      <group position={onLaptopStand ? [0, 0.005, standDs * 0.18] : [0, 0, 0]}>
      {item.kind === "monitor" && (
        <MonitorModel item={item} w={w} d={d} h={h} lightingMood={lightingMood} />
      )}
      {item.kind === "laptop" && (
        <LaptopModel
          item={item}
          w={w}
          d={d}
          h={h}
          lightingMood={lightingMood}
          selected={selected}
          mechanismRatio={clearanceStatus?.mechanismMaxRatio ?? 1}
          blocked={hasClearanceConflict}
          reducedMotion={reducedMotion}
        />
      )}
      {item.kind === "laptop_stand" && <LaptopStandModel item={item} w={w} d={d} h={h} />}
      {item.kind === "keyboard" && <KeyboardModel item={item} w={w} d={d} h={h} />}
      {item.kind === "mouse" && <MouseModel item={item} w={w} d={d} h={h} />}
      {item.kind === "mousepad" && <MousepadModel item={item} w={w} d={d} h={h} />}
      {item.kind === "lamp" && <LampModel item={item} w={w} d={d} h={h} reducedMotion={reducedMotion} />}
      {item.kind === "speaker" && <SpeakerModel item={item} w={w} d={d} h={h} />}
      {item.kind === "console" && <ConsoleModel item={item} w={w} d={d} h={h} />}
      {item.kind === "microphone" && <MicrophoneModel item={item} w={w} d={d} h={h} />}
      {item.kind === "mic_arm" && <MicArmModel item={item} w={w} d={d} h={h} />}
      {item.kind === "audio_interface" && <AudioInterfaceModel item={item} w={w} d={d} h={h} />}
      {item.kind === "headphone_stand" && <HeadphoneStandModel item={item} w={w} d={d} h={h} />}
      {item.kind === "notebook" && <NotebookModel item={item} w={w} d={d} h={h} />}
      {item.kind === "phone" && (
        <PhoneModel item={item} w={w} d={d} h={h} lightingMood={lightingMood} />
      )}
      {item.kind === "mug" && (
        <MugModel item={item} w={w} d={d} h={h} reducedMotion={reducedMotion} />
      )}
      {item.kind === "pen" && <PenModel item={item} w={w} d={d} h={h} />}
      {item.kind === "pc_case" && <PcCaseModel item={item} w={w} d={d} h={h} fits={fits} />}
      {item.kind === "desk_shelf" && <DeskShelfModel item={item} w={w} d={d} h={h} />}
      {item.kind === "drawer_unit" && (
        <DrawerUnitModel
          item={item}
          w={w}
          d={d}
          h={h}
          selected={selected}
          mechanismRatio={clearanceStatus?.mechanismMaxRatio ?? 1}
          blocked={hasClearanceConflict}
          reducedMotion={reducedMotion}
        />
      )}
      {item.kind === "side_extension" && <SideExtensionModel item={item} w={w} d={d} h={h} />}
      {item.kind === "chair" && (
        <ChairModel
          item={item}
          w={w}
          d={d}
          h={h}
          selected={selected}
          mechanismRatio={clearanceStatus?.mechanismMaxRatio ?? 1}
          reducedMotion={reducedMotion}
        />
      )}
      </group>
      </group>

      {!isUnderTray && standElevationCm === 0 && <ContactShadowPlane w={w} d={d} />}

      <LaserFootprintOverlay
        w={w}
        d={d}
        y={isUnderTray ? h : 0.003}
        kind={item.kind}
        active={showOutline}
        fits={fits}
        color={highlightColor}
      />
    </group>
  );
});

function MarkPlane({
  item,
  baseSize,
  position,
  rotation,
}: {
  item: DeskItem;
  baseSize: number;
  position: [number, number, number];
  rotation: [number, number, number];
}) {
  const shape = item.markShape ?? "none";
  const tex = useMemo(
    () => (shape !== "none" ? getLidMarkTexture(shape, item.markInitials, item.markColor) : null),
    [shape, item.markInitials, item.markColor],
  );
  if (!tex) return null;

  const scale = item.markSize ?? 0.7;
  const opacity = item.markOpacity ?? 0.85;
  const ox = (item.markOffsetX ?? 0) * baseSize;
  const oy = (item.markOffsetY ?? 0) * baseSize;
  const size = baseSize * 0.42 * scale;

  return (
    <mesh
      position={[position[0] + ox, position[1] + oy, position[2]]}
      rotation={rotation}
    >
      <planeGeometry args={[size, size]} />
      <meshBasicMaterial map={tex} transparent opacity={opacity} depthWrite={false} />
    </mesh>
  );
}

function MonitorModel({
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
  const panelH = h * 0.72;
  const standH = h * 0.28;
  const screenMode = item.screenMode ?? "animated";
  const isOff = screenMode === "off" || item.screenPattern === "off";
  const standType = item.standType ?? "center_foot";
  const bezel = item.bezelColor ?? "#11151c";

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
        position={[0, standH * 0.65, standType === "arm_plate" ? -d * 0.36 : -d * 0.22]}
        castShadow
      >
        <boxGeometry args={[0.036, standH * 1.1, 0.026]} />
        <meshPhysicalMaterial color="#2a323f" metalness={0.85} roughness={0.26} clearcoat={0.2} />
      </mesh>

      {/* Display Bezel (Rounded 3mm bevel) */}
      <mesh
        position={[0, standH + panelH * 0.45, -d * 0.08]}
        geometry={getRoundedBoxGeometry(w, panelH, 0.018, 0.003)}
        castShadow
        receiveShadow
      >
        <meshPhysicalMaterial color={bezel} metalness={0.45} roughness={0.38} clearcoat={0.3} />
      </mesh>
      {/* Tiny Pastel Sticky Note on Lower-Right Bezel */}
      <mesh
        position={[w * 0.39, standH + panelH * 0.14, -d * 0.08 + 0.0105]}
        rotation={[0, 0, -0.06]}
        userData={{ skipOutline: true }}
      >
        <planeGeometry args={[0.036, 0.036]} />
        <meshStandardMaterial color="#fde047" roughness={0.85} />
      </mesh>

      {/* Screen Surface (Off / Color / Pattern / GPU Animated / Local Media) */}
      <ScreenSurface
        width={w - 0.014}
        height={panelH - 0.016}
        position={[0, standH + panelH * 0.45, -d * 0.08 + 0.01]}
        isOff={isOff}
        screenMode={screenMode}
        screenPattern={item.screenPattern}
        animatedWallpaper={item.animatedWallpaper}
        screenColor={item.screenColor ?? item.accentColor}
        screenMediaUrl={item.screenMediaUrl}
        screenMediaKind={item.screenMediaKind}
        lightingMood={lightingMood}
      />

      {/* Optional Original Mark on Rear of Display */}
      <MarkPlane
        item={item}
        baseSize={Math.min(w, panelH)}
        position={[0, standH + panelH * 0.45, -d * 0.08 - 0.0105]}
        rotation={[0, Math.PI, 0]}
      />

      {lightingMood === "late_night" && !isOff && (
        <>
          <mesh position={[0, standH + panelH * 0.45, -d * 0.08 - 0.011]}>
            <planeGeometry args={[w * 0.72, 0.018]} />
            <meshBasicMaterial color="#e58f3c" />
          </mesh>
          <pointLight
            position={[0, standH + panelH * 0.45, -d * 0.08 - 0.08]}
            color="#ff9d4d"
            intensity={0.72}
            distance={1.6}
            decay={2}
          />
        </>
      )}
    </group>
  );
}

function LaptopModel({
  item,
  w,
  d,
  h,
  lightingMood,
  selected,
  mechanismRatio,
  blocked,
  reducedMotion,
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
}) {
  const isOpen = item.lidOpen ?? true;
  const finishColor = item.finishColor ?? "#2d3440";
  const deckH = Math.min(0.012, Math.max(0.008, h * 0.58));
  const lidThick = 0.006;
  const openLidH = d;
  const screenMode = item.screenMode ?? "animated";
  const keyMap = useMemo(() => getKeyboardTexture("laptop"), []);
  const isOff = !isOpen || screenMode === "off" || item.screenPattern === "off";
  const hingeRef = useRef<THREE.Group>(null);

  // Hinge angle: open (-0.32 rad back) vs closed (+Math.PI / 2), clamped if rear obstacle limits lid arc.
  const clampedOpenAngle =
    selected && mechanismRatio < 0.99
      ? 0.42 - 0.74 * mechanismRatio
      : -0.32;
  const targetHingeRotX = isOpen ? clampedOpenAngle : Math.PI / 2 - 0.015;
  const hingeRotX = targetHingeRotX;

  useFrame(({ clock }, delta) => {
    if (!hingeRef.current || !isOpen) return;
    const sweepOffset =
      selected && !reducedMotion && mechanismRatio < 0.99
        ? Math.sin(clock.elapsedTime * 2.4) * 0.06
        : 0;
    const goal = targetHingeRotX + Math.max(0, sweepOffset);
    hingeRef.current.rotation.x = reducedMotion
      ? goal
      : THREE.MathUtils.damp(hingeRef.current.rotation.x, goal, 9, Math.min(delta, 0.05));
  });

  return (
    <group>
      {/* Base Deck (Rounded 2.5mm bevel) */}
      <mesh
        position={[0, deckH / 2, 0]}
        geometry={getRoundedBoxGeometry(w, deckH, d, 0.0025)}
        castShadow
        receiveShadow
      >
        <meshPhysicalMaterial
          color={finishColor}
          metalness={0.82}
          roughness={0.26}
          clearcoat={0.22}
        />
      </mesh>
      {/* Backlit QWERTY Keyboard Deck */}
      <mesh position={[0, deckH + 0.0008, -d * 0.12]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w * 0.88, d * 0.44]} />
        <meshPhysicalMaterial
          map={keyMap}
          emissiveMap={keyMap}
          emissive="#ffffff"
          emissiveIntensity={isOpen && lightingMood === "late_night" ? 0.16 : 0.03}
          roughness={0.48}
          metalness={0.12}
        />
      </mesh>
      {/* Glass Trackpad */}
      <mesh position={[0, deckH + 0.0006, d * 0.27]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w * 0.36, d * 0.28]} />
        <meshPhysicalMaterial color="#1e242e" roughness={0.14} metalness={0.35} clearcoat={0.8} />
      </mesh>

      {/* Hinged Lid (Open or Closed) */}
      <group ref={hingeRef} position={[0, deckH, -d / 2 + 0.004]} rotation={[hingeRotX, 0, 0]}>
        {selected && blocked && isOpen && (
          <mesh position={[0, openLidH, 0]} userData={{ skipToon: true }}>
            <boxGeometry args={[w * 0.96, 0.006, 0.01]} />
            <meshBasicMaterial color="#eb7366" />
          </mesh>
        )}
        <mesh
          position={[0, openLidH / 2, 0]}
          geometry={getRoundedBoxGeometry(w, openLidH, lidThick, 0.002)}
          castShadow
          receiveShadow
        >
          <meshPhysicalMaterial color={finishColor} metalness={0.82} roughness={0.26} clearcoat={0.25} />
        </mesh>
        {/* Front Screen */}
        <ScreenSurface
          width={w * 0.92}
          height={openLidH * 0.88}
          position={[0, openLidH / 2, lidThick / 2 + 0.0008]}
          isOff={isOff}
          screenMode={screenMode}
          screenPattern={item.screenPattern}
          animatedWallpaper={item.animatedWallpaper}
          screenColor={item.screenColor ?? item.accentColor}
          screenMediaUrl={item.screenMediaUrl}
          screenMediaKind={item.screenMediaKind}
          lightingMood={lightingMood}
        />
        {/* Original Mark on Back of Lid (clearly visible on top when closed!) */}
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

function LaptopStandModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const color = item.finishColor ?? "#2c333f";
  const angleDeg = Math.max(0, Math.min(45, item.standAngleDeg ?? 18));
  const angle = (angleDeg * Math.PI) / 180;
  const hingeY = h * 0.55;
  return (
    <group>
      {/* Base Foot */}
      <mesh position={[0, 0.006, 0]} castShadow receiveShadow>
        <boxGeometry args={[w * 0.92, 0.012, d * 0.9]} />
        <meshPhysicalMaterial color={color} metalness={0.85} roughness={0.26} />
      </mesh>
      {/* Support Arms */}
      <mesh position={[-w * 0.32, hingeY * 0.5, -d * 0.05]} rotation={[-0.12, 0, 0]} castShadow>
        <boxGeometry args={[0.022, hingeY, 0.028]} />
        <meshPhysicalMaterial color={color} metalness={0.85} roughness={0.24} />
      </mesh>
      <mesh position={[w * 0.32, hingeY * 0.5, -d * 0.05]} rotation={[-0.12, 0, 0]} castShadow>
        <boxGeometry args={[0.022, hingeY, 0.028]} />
        <meshPhysicalMaterial color={color} metalness={0.85} roughness={0.24} />
      </mesh>
      {/* Tilt platform (editable angle) */}
      <group position={[0, hingeY, -d * 0.12]} rotation={[angle, 0, 0]}>
        <mesh position={[0, 0, d * 0.18]} castShadow receiveShadow>
          <boxGeometry args={[w * 0.94, 0.01, d * 0.92]} />
          <meshPhysicalMaterial color={color} metalness={0.85} roughness={0.24} clearcoat={0.2} />
        </mesh>
        {/* Front lip */}
        <mesh position={[0, 0.012, d * 0.6]} castShadow>
          <boxGeometry args={[w * 0.72, 0.014, 0.02]} />
          <meshPhysicalMaterial color="#11161d" metalness={0.4} roughness={0.35} />
        </mesh>
      </group>
    </group>
  );
}

function KeyboardModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const keyMap = useMemo(() => getKeyboardTexture("tkl"), []);
  const hasWrist = Boolean(item.wristRest);
  const bodyD = hasWrist ? Math.max(0.08, d - 0.07) : d;
  const bodyZ = hasWrist ? -0.035 : 0;
  const frameColor = item.finishColor ?? "#222832";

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
            emissiveIntensity={0.09}
            roughness={0.44}
            metalness={0.06}
          />
        </mesh>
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

function MouseModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const color = item.finishColor ?? "#1f242d";
  return (
    <group>
      <mesh position={[0, h * 0.44, 0]} scale={[w * 0.5, h * 0.52, d * 0.5]} castShadow receiveShadow>
        <sphereGeometry args={[1, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
        <meshPhysicalMaterial color={color} roughness={0.32} metalness={0.18} clearcoat={0.3} />
      </mesh>
      <mesh position={[0, 0.004, 0]} scale={[w * 0.48, 0.008, d * 0.48]} receiveShadow>
        <cylinderGeometry args={[1, 1, 1, 24]} />
        <meshPhysicalMaterial color="#12151b" roughness={0.6} metalness={0.2} />
      </mesh>
      <mesh position={[0, h * 0.78, -d * 0.22]}>
        <boxGeometry args={[0.002, 0.004, d * 0.34]} />
        <meshStandardMaterial color="#0b0d11" />
      </mesh>
      <mesh position={[0, h * 0.83, -d * 0.22]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.006, 0.006, 0.008, 16]} />
        <meshPhysicalMaterial color="#98a2b3" metalness={0.9} roughness={0.2} />
      </mesh>
    </group>
  );
}

function MousepadModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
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

function ContactShadowPlane({ w, d, opacity = 0.78 }: { w: number; d: number; opacity?: number }) {
  const shadowTex = useMemo(() => getContactShadowTexture(), []);
  return (
    <mesh position={[0, 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]} userData={{ skipToon: true }}>
      <planeGeometry args={[w * 1.18, d * 1.18]} />
      <meshBasicMaterial map={shadowTex} transparent opacity={opacity} depthWrite={false} />
    </mesh>
  );
}

function LaserFootprintOverlay({
  w,
  d,
  y = 0.003,
  kind,
  active,
  fits,
  color,
}: {
  w: number;
  d: number;
  y?: number;
  kind: DeskItem["kind"];
  active: boolean;
  fits: boolean;
  color: string;
}) {
  const matRef = useRef<THREE.MeshBasicMaterial>(null);
  const arcRef = useRef<THREE.MeshBasicMaterial>(null);

  useFrame((_, delta) => {
    const targetOpacity = active ? (fits ? 0.85 : 0.95) : 0;
    if (matRef.current && Math.abs(matRef.current.opacity - targetOpacity) > 0.002) {
      matRef.current.opacity = THREE.MathUtils.damp(matRef.current.opacity, targetOpacity, 10, delta);
    }
    const targetArcOpacity = active ? 0.16 : 0;
    if (arcRef.current && Math.abs(arcRef.current.opacity - targetArcOpacity) > 0.002) {
      arcRef.current.opacity = THREE.MathUtils.damp(arcRef.current.opacity, targetArcOpacity, 8, delta);
    }
  });

  const padW = w + 0.012;
  const padD = d + 0.012;
  const lineT = 0.0035;

  return (
    <group position={[0, y, 0]}>
      <mesh position={[0, 0, -padD / 2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[padW, lineT]} />
        <meshBasicMaterial ref={matRef} color={color} transparent opacity={0} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0, padD / 2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[padW, lineT]} />
        <meshBasicMaterial color={color} transparent opacity={active ? 0.85 : 0} depthWrite={false} />
      </mesh>
      <mesh position={[-padW / 2, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[lineT, padD]} />
        <meshBasicMaterial color={color} transparent opacity={active ? 0.85 : 0} depthWrite={false} />
      </mesh>
      <mesh position={[padW / 2, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[lineT, padD]} />
        <meshBasicMaterial color={color} transparent opacity={active ? 0.85 : 0} depthWrite={false} />
      </mesh>
      {(kind === "monitor" || kind === "keyboard") && (
        <mesh position={[0, -0.0005, d / 2]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.24, 0.48, 36, 1, 0, Math.PI]} />
          <meshBasicMaterial
            ref={arcRef}
            color={color}
            transparent
            opacity={0}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  );
}

function LampModel({
  item,
  w,
  d,
  h,
  reducedMotion,
}: {
  item: DeskItem;
  w: number;
  d: number;
  h: number;
  reducedMotion: boolean;
}) {
  const baseR = Math.min(w, d) * 0.46;
  const isOn = item.lampOn ?? true;
  const finish = item.finishColor ?? "#1b1f26";
  const bulbMatRef = useRef<THREE.MeshStandardMaterial>(null);

  useFrame(({ clock }) => {
    if (!isOn || reducedMotion || !bulbMatRef.current) return;
    const t = clock.elapsedTime;
    const flicker = 1 + Math.sin(t * 17.3) * 0.002 + Math.sin(t * 29.7) * 0.0015;
    bulbMatRef.current.emissiveIntensity = 2.35 * flicker;
  });

  return (
    <group>
      <mesh position={[0, 0.009, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[baseR, baseR * 1.04, 0.018, 28]} />
        <meshPhysicalMaterial color={finish} metalness={0.92} roughness={0.2} clearcoat={0.35} />
      </mesh>
      <mesh position={[0, h * 0.45, -baseR * 0.35]} rotation={[0.14, 0, 0]} castShadow>
        <cylinderGeometry args={[0.007, 0.009, h * 0.86, 12]} />
        <meshPhysicalMaterial color="#3c4556" metalness={0.95} roughness={0.18} clearcoat={0.25} />
      </mesh>
      <mesh position={[0, h * 0.86, baseR * 0.12]} rotation={[0.3, 0, 0]} castShadow>
        <cylinderGeometry args={[0.032, 0.068, 0.075, 24]} />
        <meshPhysicalMaterial color={finish} metalness={0.88} roughness={0.22} clearcoat={0.35} />
      </mesh>
      {/* Warm Diffuser Bulb */}
      <mesh position={[0, h * 0.82, baseR * 0.14]}>
        <sphereGeometry args={[0.02, 14, 14]} />
        <meshStandardMaterial
          ref={bulbMatRef}
          color={isOn ? "#ffcf8c" : "#3a3d45"}
          emissive={isOn ? "#ffaa55" : "#000000"}
          emissiveIntensity={isOn ? 2.35 : 0}
        />
      </mesh>
      {isOn && (
        <pointLight
          position={[0, h * 0.78, baseR * 0.2]}
          color="#ffb15e"
          intensity={2.1}
          distance={1.9}
          decay={1.8}
        />
      )}
    </group>
  );
}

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
  return (
    <group position={[xOffset, 0, 0]}>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <meshPhysicalMaterial color={item.finishColor ?? "#181b20"} {...mat} />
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

function SpeakerModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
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

/**
 * 100% original generic geometric console (no third-party curves/logos).
 */
function ConsoleModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const mat = finishProps(item.finishStyle, 0.42, 0.25);
  const bodyColor = item.finishColor ?? "#1e222b";
  const accent = item.accentColor ?? "#34d399";
  const ventStyle = item.ventStyle ?? "slots";

  return (
    <group>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <meshPhysicalMaterial color={bodyColor} {...mat} />
      </mesh>
      {/* Subtle Recessed Top/Front Vent Trim */}
      {ventStyle === "slots" &&
        [-0.28, -0.14, 0, 0.14, 0.28].map((frac, idx) => (
          <mesh key={idx} position={[w * frac, h + 0.0005, 0]}>
            <boxGeometry args={[w * 0.06, 0.001, d * 0.72]} />
            <meshStandardMaterial color="#0b0d12" roughness={0.8} />
          </mesh>
        ))}
      {ventStyle === "dots" &&
        [-0.24, 0, 0.24].map((xf) =>
          [-0.2, 0, 0.2].map((zf) => (
            <mesh key={`${xf}-${zf}`} position={[w * xf, h + 0.0008, d * zf]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[Math.min(w, d) * 0.06, 12]} />
              <meshStandardMaterial color="#0b0d12" />
            </mesh>
          )),
        )}
      {/* Clean Accent Status Line */}
      <mesh position={[0, h * 0.82, d / 2 + 0.001]}>
        <boxGeometry args={[w * 0.55, 0.004, 0.003]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.4} />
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

function MicrophoneModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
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

function MicArmModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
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

function AudioInterfaceModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  return (
    <group>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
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

function HeadphoneStandModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const baseR = Math.min(w, d) * 0.45;
  const style = item.standStyle ?? "u_arch";
  const color = item.finishColor ?? "#2c333f";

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
    </group>
  );
}

function NotebookModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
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

function PcCaseModel({
  item,
  w,
  d,
  h,
  fits,
}: {
  item: DeskItem;
  w: number;
  d: number;
  h: number;
  fits: boolean;
}) {
  const finishColor = item.finishColor ?? "#2a2f38";
  const panelLook = item.panelLook ?? "smoked_glass";
  const ledColor = !fits ? "#eb7366" : (item.accentColor ?? "#38bdf8");
  const ledIntensity = item.accentIntensity ?? 1.4;
  const shelfEnabled = Boolean(item.caseShelfEnabled) && item.placement === "under_desk";
  const shelfW = ((item.caseShelfWidthCm ?? Math.max(item.widthCm + 10, 30)) * CM_TO_M);
  const shelfD = ((item.caseShelfDepthCm ?? Math.max(item.depthCm + 10, 35)) * CM_TO_M);
  const shelfH = ((item.caseShelfHeightCm ?? 8) * CM_TO_M);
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
          {([[-1,-1],[1,-1],[-1,1],[1,1]] as const).map(([sx,sz],i)=>(
            <mesh key={i} position={[sx*(shelfW/2-0.02), (shelfH-0.016)/2, sz*(shelfD/2-0.02)]} castShadow>
              <boxGeometry args={[0.02, shelfH - 0.016, 0.02]} />
              <meshPhysicalMaterial color="#6b7280" roughness={0.35} metalness={0.7} />
            </mesh>
          ))}
          <mesh position={[0, shelfH + 0.001, shelfD/2 - 0.01]} castShadow>
            <boxGeometry args={[shelfW * 0.7, 0.01, 0.02]} />
            <meshPhysicalMaterial color="#11151c" roughness={0.5} metalness={0.2} />
          </mesh>
        </group>
      )}

      {/* 4 Machined Chassis Feet */}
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

      {/* Main Satin Anodized Chassis (never clips pure white) */}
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

      {/* Top Perforated Magnetic Dust Filter */}
      <mesh position={[0, h + 0.001, -d * 0.06]}>
        <boxGeometry args={[w * 0.72, 0.002, d * 0.66]} />
        <meshStandardMaterial color="#141820" roughness={0.75} metalness={0.25} />
      </mesh>

      {/* Recessed Front Mesh Intake Grille + Louvers + Front I/O Bar */}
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
        {/* Top Front I/O Strip: Power Button + USB ports */}
        <mesh position={[-w * 0.26, bodyH * 0.44, 0.002]}>
          <cylinderGeometry args={[0.006, 0.006, 0.004, 14]} />
          <meshStandardMaterial color={ledColor} emissive={ledColor} emissiveIntensity={1.2} />
        </mesh>
        <mesh position={[0.02, bodyH * 0.44, 0.002]}>
          <boxGeometry args={[0.036, 0.006, 0.003]} />
          <meshStandardMaterial color="#0b0d12" roughness={0.5} />
        </mesh>
      </group>

      {/* Side Panel + Interior Hardware Silhouettes */}
      {panelLook === "smoked_glass" && (
        <group position={[-w / 2, bodyCY, 0]} rotation={[0, -Math.PI / 2, 0]}>
          {/* Dark Recessed Interior Backing */}
          <mesh position={[0, 0, 0.001]}>
            <planeGeometry args={[d * 0.84, bodyH * 0.82]} />
            <meshStandardMaterial color="#0b0e14" roughness={0.85} />
          </mesh>
          {/* Interior GPU Shroud & Twin Fan Rings */}
          <mesh position={[-d * 0.06, -bodyH * 0.12, 0.004]}>
            <boxGeometry args={[d * 0.52, 0.028, 0.006]} />
            <meshStandardMaterial color="#1d232e" metalness={0.55} roughness={0.4} />
          </mesh>
          {[-0.14, 0.12].map((fanY, i) => (
            <mesh key={i} position={[d * 0.28, bodyH * fanY, 0.004]}>
              <ringGeometry args={[0.022, 0.034, 18]} />
              <meshStandardMaterial color="#2a3240" roughness={0.45} metalness={0.5} />
            </mesh>
          ))}
          {/* Smoked Glass Overlay */}
          <mesh position={[0, 0, 0.008]}>
            <planeGeometry args={[d * 0.88, bodyH * 0.86]} />
            <meshPhysicalMaterial
              color="#070a0f"
              metalness={0.12}
              roughness={0.08}
              transparent
              opacity={0.72}
              clearcoat={0.9}
            />
          </mesh>
        </group>
      )}

      {/* Thick Softly Glowing Vertical Accent LED Strip along Front Bezel */}
      <mesh position={[0, bodyCY, d / 2 + 0.003]} userData={{ skipToon: true }}>
        <boxGeometry args={[w * 0.78, 0.014, 0.006]} />
        <meshStandardMaterial color={ledColor} emissive={ledColor} emissiveIntensity={ledIntensity * 1.75} />
      </mesh>
      <MarkPlane
        item={item}
        baseSize={Math.min(d, h)}
        position={[-w / 2 - 0.009, bodyCY, 0]}
        rotation={[0, -Math.PI / 2, 0]}
      />
    </group>
  );
}

function DeskShelfModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const topColor = item.finishColor ?? "#2f231b";
  const legColor = item.accentColor ?? "#1b1f26";
  const style = item.shelfStyle ?? "riser";
  const legW = 0.024;
  const topT = 0.018;

  return (
    <group>
      {/* Top shelf (Rounded 3mm bevel) */}
      <mesh
        position={[0, h - topT / 2, 0]}
        geometry={getRoundedBoxGeometry(w, topT, d, 0.003)}
        castShadow
        receiveShadow
      >
        <meshPhysicalMaterial color={topColor} roughness={0.62} metalness={0.04} clearcoat={0.08} />
      </mesh>
      {/* Mid shelf for dual_tier or cubby */}
      {style !== "riser" && (
        <mesh position={[0, h * 0.44, 0]} castShadow receiveShadow>
          <boxGeometry args={[w - legW * 2, 0.014, d * 0.92]} />
          <meshPhysicalMaterial color={topColor} roughness={0.65} metalness={0.05} />
        </mesh>
      )}
      {/* Cubby vertical dividers */}
      {style === "cubby" &&
        [-w * 0.18, w * 0.18].map((dx, i) => (
          <mesh key={i} position={[dx, h * 0.7, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.014, h * 0.5, d * 0.9]} />
            <meshPhysicalMaterial color={topColor} roughness={0.65} />
          </mesh>
        ))}
      {/* Support legs */}
      {(
        [
          [-w / 2 + legW / 2, -d / 2 + legW / 2],
          [w / 2 - legW / 2, -d / 2 + legW / 2],
          [-w / 2 + legW / 2, d / 2 - legW / 2],
          [w / 2 - legW / 2, d / 2 - legW / 2],
        ] as const
      ).map(([lx, lz], i) => (
        <mesh key={i} position={[lx, (h - topT) / 2, lz]} castShadow receiveShadow>
          <boxGeometry args={[legW, h - topT, legW]} />
          <meshPhysicalMaterial color={legColor} roughness={0.35} metalness={0.75} />
        </mesh>
      ))}
    </group>
  );
}

function DrawerUnitModel({
  item,
  w,
  d,
  h,
  selected,
  mechanismRatio,
  blocked,
  reducedMotion,
}: {
  item: DeskItem;
  w: number;
  d: number;
  h: number;
  selected: boolean;
  mechanismRatio: number;
  blocked: boolean;
  reducedMotion: boolean;
}) {
  const bodyColor = item.finishColor ?? "#252932";
  const accent = item.accentColor ?? "#9aa4b2";
  const style = item.drawerStyle ?? "3_drawer";
  const casterH = style === "under_tray" ? 0 : 0.04;
  const bodyH = Math.max(0.08, h - casterH);
  const drawerCount = style === "under_tray" ? 1 : style === "2_drawer_file" ? 2 : 3;
  const isOpen = Boolean(item.drawersOpen) || selected;

  const drawerRefs = useRef<Array<THREE.Group | null>>([]);
  const drawerOffsetsRef = useRef<number[]>([0, 0, 0]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const clampScale = Math.max(0.08, Math.min(1, mechanismRatio));
    for (let idx = 0; idx < drawerCount; idx++) {
      const grp = drawerRefs.current[idx];
      if (!grp) continue;
      // Top drawer (highest idx) slides out furthest, clamped by clearance available distance
      const openRatio = (drawerCount === 1 ? 0.56 : idx === drawerCount - 1 ? 0.62 : idx === 1 ? 0.34 : 0.16) * clampScale;
      const targetZ = isOpen ? d * openRatio : 0;
      const cur = drawerOffsetsRef.current[idx] ?? 0;
      if (reducedMotion) {
        drawerOffsetsRef.current[idx] = targetZ;
        grp.position.z = d / 2 + 0.005 + targetZ;
      } else if (Math.abs(cur - targetZ) > 0.0004) {
        const next = THREE.MathUtils.damp(cur, targetZ, 9.5, dt);
        drawerOffsetsRef.current[idx] = next;
        grp.position.z = d / 2 + 0.005 + next;
      } else if (cur !== targetZ) {
        drawerOffsetsRef.current[idx] = targetZ;
        grp.position.z = d / 2 + 0.005 + targetZ;
      }
    }
  });

  const boxDepth = d * 0.72;

  return (
    <group>
      {/* Main cabinet shell (Rounded 3mm bevel) */}
      <mesh
        position={[0, casterH + bodyH / 2, -0.004]}
        geometry={getRoundedBoxGeometry(w, bodyH, d - 0.008, 0.003)}
        castShadow
        receiveShadow
      >
        <meshPhysicalMaterial color={bodyColor} roughness={0.5} metalness={0.2} />
      </mesh>
      {/* Dark interior shadow face behind sliding drawers */}
      <mesh position={[0, casterH + bodyH / 2, d / 2 - 0.004]}>
        <planeGeometry args={[w * 0.88, bodyH * 0.9]} />
        <meshBasicMaterial color="#090b10" />
      </mesh>
      {/* Sliding Drawer Boxes + Fronts + Handles */}
      {Array.from({ length: drawerCount }).map((_, idx) => {
        const slotH = (bodyH - 0.02) / drawerCount;
        const cy = casterH + 0.01 + slotH * (idx + 0.5);
        const trayH = slotH * 0.62;
        const trayW = w * 0.84;
        return (
          <group
            key={idx}
            ref={(el) => {
              drawerRefs.current[idx] = el;
            }}
            position={[0, cy, d / 2 + 0.005]}
          >
            {/* Front face */}
            <mesh castShadow>
              <boxGeometry args={[w * 0.92, slotH * 0.88, 0.014]} />
              <meshPhysicalMaterial color={bodyColor} roughness={0.42} metalness={0.25} />
            </mesh>
            {/* Metallic Handle + Contact Red Highlight when obstructed */}
            <mesh position={[0, slotH * 0.22, 0.013]}>
              <boxGeometry args={[w * 0.36, 0.011, 0.012]} />
              <meshStandardMaterial
                color={selected && blocked ? "#eb7366" : accent}
                emissive={selected && blocked ? "#eb7366" : "#000000"}
                emissiveIntensity={selected && blocked ? 0.9 : 0}
                metalness={0.75}
                roughness={0.28}
              />
            </mesh>
            {/* Hollow Drawer Tray Body (visible when slid open) */}
            <group position={[0, -slotH * 0.1, -boxDepth / 2 - 0.006]}>
              {/* Bottom */}
              <mesh position={[0, -trayH / 2 + 0.005, 0]}>
                <boxGeometry args={[trayW, 0.01, boxDepth]} />
                <meshStandardMaterial color="#181d26" roughness={0.65} />
              </mesh>
              {/* Left & right drawer walls */}
              <mesh position={[-trayW / 2 + 0.006, 0, 0]}>
                <boxGeometry args={[0.012, trayH, boxDepth]} />
                <meshStandardMaterial color="#212733" roughness={0.6} />
              </mesh>
              <mesh position={[trayW / 2 - 0.006, 0, 0]}>
                <boxGeometry args={[0.012, trayH, boxDepth]} />
                <meshStandardMaterial color="#212733" roughness={0.6} />
              </mesh>
              {/* Back wall */}
              <mesh position={[0, 0, -boxDepth / 2 + 0.006]}>
                <boxGeometry args={[trayW, trayH, 0.012]} />
                <meshStandardMaterial color="#212733" roughness={0.6} />
              </mesh>
            </group>
          </group>
        );
      })}
      {/* Mounting brackets locking flush to table underside for Hanging Tray */}
      {style === "under_tray" && (
        <group>
          <mesh position={[0, bodyH + 0.004, 0]}>
            <boxGeometry args={[w * 0.96, 0.008, d * 0.88]} />
            <meshStandardMaterial color="#141820" metalness={0.85} roughness={0.3} />
          </mesh>
          {[-w * 0.48, w * 0.48].map((bx, i) => (
            <mesh key={i} position={[bx, bodyH + 0.008, 0]} castShadow>
              <boxGeometry args={[0.014, 0.022, d * 0.84]} />
              <meshStandardMaterial color="#1c222d" metalness={0.88} roughness={0.26} />
            </mesh>
          ))}
        </group>
      )}
      {/* Casters for floor pedestals */}
      {style !== "under_tray" &&
        (
          [
            [-w / 2 + 0.04, -d / 2 + 0.04],
            [w / 2 - 0.04, -d / 2 + 0.04],
            [-w / 2 + 0.04, d / 2 - 0.04],
            [w / 2 - 0.04, d / 2 - 0.04],
          ] as const
        ).map(([cx, cz], i) => (
          <mesh key={i} position={[cx, casterH / 2, cz]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[casterH / 2, casterH / 2, 0.022, 12]} />
            <meshStandardMaterial color="#111419" roughness={0.5} metalness={0.4} />
          </mesh>
        ))}
    </group>
  );
}

function SideExtensionModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const topColor = item.finishColor ?? "#2f231b";
  const frameColor = item.accentColor ?? "#1d222b";
  const style = item.extensionStyle ?? "l_wing";
  const topT = 0.028;

  return (
    <group>
      {/* Top surface (Rounded 4mm bevel) */}
      <mesh
        position={[0, h - topT / 2, 0]}
        geometry={getRoundedBoxGeometry(w, topT, d, 0.004)}
        castShadow
        receiveShadow
      >
        <meshPhysicalMaterial color={topColor} roughness={0.68} metalness={0.04} clearcoat={0.06} />
      </mesh>
      {/* Open shelf tiers + furnished shelf props */}
      {style === "open_shelf" && (
        <group>
          {[h * 0.22, h * 0.56].map((sy, i) => (
            <mesh key={i} position={[0, sy, 0]} castShadow receiveShadow>
              <boxGeometry args={[w - 0.04, 0.02, d - 0.04]} />
              <meshPhysicalMaterial color={topColor} roughness={0.68} />
            </mesh>
          ))}
          {/* Fabric storage bin on lower shelf */}
          <mesh position={[-w * 0.18, h * 0.22 + 0.075, 0]} castShadow receiveShadow>
            <boxGeometry args={[w * 0.42, 0.13, d * 0.56]} />
            <meshStandardMaterial color="#343b46" roughness={0.86} />
          </mesh>
          {/* Books stacked on middle shelf */}
          <mesh position={[w * 0.16, h * 0.56 + 0.075, 0.02]} castShadow>
            <boxGeometry args={[0.04, 0.13, 0.16]} />
            <meshStandardMaterial color="#d98236" roughness={0.68} />
          </mesh>
          <mesh position={[w * 0.21, h * 0.56 + 0.068, 0.02]} castShadow>
            <boxGeometry args={[0.036, 0.115, 0.15]} />
            <meshStandardMaterial color="#4e9b78" roughness={0.68} />
          </mesh>
        </group>
      )}
      {/* Pegboard / back rail frame */}
      {style === "peg_frame" && (
        <mesh position={[0, h + 0.18, -d / 2 + 0.015]} castShadow receiveShadow>
          <boxGeometry args={[w * 0.94, 0.36, 0.016]} />
          <meshPhysicalMaterial color={frameColor} roughness={0.48} metalness={0.55} />
        </mesh>
      )}
      {/* 4 steel legs */}
      {(
        [
          [-w / 2 + 0.03, -d / 2 + 0.03],
          [w / 2 - 0.03, -d / 2 + 0.03],
          [-w / 2 + 0.03, d / 2 - 0.03],
          [w / 2 - 0.03, d / 2 - 0.03],
        ] as const
      ).map(([lx, lz], i) => (
        <mesh key={i} position={[lx, (h - topT) / 2, lz]} castShadow receiveShadow>
          <boxGeometry args={[0.032, h - topT, 0.032]} />
          <meshPhysicalMaterial color={frameColor} metalness={0.82} roughness={0.28} />
        </mesh>
      ))}
    </group>
  );
}

function ChairModel({
  item,
  w,
  d,
  h,
  selected,
  mechanismRatio,
  reducedMotion,
}: {
  item: DeskItem;
  w: number;
  d: number;
  h: number;
  selected: boolean;
  mechanismRatio: number;
  reducedMotion: boolean;
}) {
  const style = item.chairStyle ?? "ergo";
  const bodyColor =
    item.finishColor ?? (style === "wooden" ? "#6e4e35" : style === "accent" ? "#3b4754" : "#1d222b");
  const accentColor = item.accentColor ?? (style === "gaming" ? "#333b48" : "#64748b");
  const hasArms = item.chairArmrests ?? style !== "stool";
  const hasHeadrest = item.chairHeadrest ?? (style === "gaming" || style === "ergo");
  const baseType = item.chairBase ?? (style === "wooden" ? "wooden_legs" : "casters");
  const chairAnimRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    if (!chairAnimRef.current) return;
    // Gently pull back slightly when selected, stopped cleanly at available clearance ratio
    const targetBackZ = selected ? -0.18 * mechanismRatio : 0;
    chairAnimRef.current.position.z = reducedMotion
      ? targetBackZ
      : THREE.MathUtils.damp(chairAnimRef.current.position.z, targetBackZ, 7, Math.min(delta, 0.05));
  });

  const seatY = style === "stool" ? h * 0.88 : Math.min(0.47, h * 0.43);
  const seatW = Math.min(w * 0.78, 0.52);
  const seatD = Math.min(d * 0.74, 0.5);
  const backH = Math.max(0.28, h - seatY - (hasHeadrest ? 0.14 : 0.04));

  return (
    <group ref={chairAnimRef}>
      {/* Base */}
      {baseType === "wooden_legs" ? (
        (
          [
            [-seatW * 0.4, -seatD * 0.4],
            [seatW * 0.4, -seatD * 0.4],
            [-seatW * 0.4, seatD * 0.4],
            [seatW * 0.4, seatD * 0.4],
          ] as const
        ).map(([lx, lz], i) => (
          <group key={i} position={[lx, 0, lz]}>
            <mesh position={[0, seatY / 2, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.018, 0.014, seatY, 10]} />
              <meshPhysicalMaterial color={style === "wooden" ? bodyColor : "#20252e"} roughness={0.62} />
            </mesh>
            <group position={[0, 0.001, 0]}>
              <ContactShadowPlane w={0.09} d={0.09} opacity={0.9} />
            </group>
          </group>
        ))
      ) : baseType === "sled" ? (
        <group>
          {[-seatW * 0.42, seatW * 0.42].map((lx, i) => (
            <group key={i}>
              <mesh position={[lx, 0.012, 0]} castShadow>
                <boxGeometry args={[0.022, 0.02, seatD * 0.96]} />
                <meshStandardMaterial color="#181c24" metalness={0.88} roughness={0.22} />
              </mesh>
              <mesh position={[lx, seatY / 2, seatD * 0.36]} castShadow>
                <boxGeometry args={[0.022, seatY, 0.022]} />
                <meshStandardMaterial color="#181c24" metalness={0.88} roughness={0.22} />
              </mesh>
              <group position={[lx, 0.001, 0]}>
                <ContactShadowPlane w={0.1} d={seatD * 0.98} opacity={0.88} />
              </group>
            </group>
          ))}
        </group>
      ) : (
        <group>
          {/* Central gas lift cylinder */}
          <mesh position={[0, seatY * 0.52, 0]} castShadow>
            <cylinderGeometry args={[0.026, 0.032, seatY * 0.85, 12]} />
            <meshStandardMaterial color="#181c22" metalness={0.8} roughness={0.28} />
          </mesh>
          {/* Footrest ring for drafting stool */}
          {style === "stool" && (
            <mesh position={[0, seatY * 0.38, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[seatW * 0.44, 0.012, 8, 24]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.25} />
            </mesh>
          )}
          {/* 5-star caster legs */}
          {[0, 1, 2, 3, 4].map((idx) => {
            const ang = (idx * Math.PI * 2) / 5;
            const legR = Math.min(w, d) * 0.42;
            return (
              <group key={idx} rotation={[0, ang, 0]}>
                <mesh position={[0, 0.055, legR / 2]} rotation={[0.14, 0, 0]} castShadow>
                  <boxGeometry args={[0.032, 0.022, legR]} />
                  <meshStandardMaterial color="#1b2028" metalness={0.75} roughness={0.3} />
                </mesh>
                <mesh position={[0, 0.022, legR * 0.92]} rotation={[0, 0, Math.PI / 2]} castShadow>
                  <cylinderGeometry args={[0.022, 0.022, 0.02, 10]} />
                  <meshStandardMaterial color="#0f1217" roughness={0.5} />
                </mesh>
              </group>
            );
          })}
        </group>
      )}

      {/* Seat cushion (keyed separately so switching between chair & stool cleanly swaps geometry in R3F) */}
      {style === "stool" ? (
        <mesh key="stool-seat" position={[0, seatY, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[seatW * 0.48, seatW * 0.46, 0.065, 24]} />
          <meshPhysicalMaterial
            color={bodyColor}
            roughness={0.72}
            metalness={0.04}
          />
        </mesh>
      ) : (
        <mesh
          key="chair-seat"
          position={[0, seatY, 0]}
          geometry={getRoundedBoxGeometry(seatW, 0.068, seatD, 0.012)}
          castShadow
          receiveShadow
        >
          <meshPhysicalMaterial
            color={bodyColor}
            roughness={style === "wooden" ? 0.58 : 0.72}
            metalness={0.04}
          />
        </mesh>
      )}

      {/* Gaming side bolsters */}
      {style === "gaming" && (
        <>
          {[-seatW * 0.44, seatW * 0.44].map((bx, i) => (
            <mesh key={i} position={[bx, seatY + 0.022, 0]} castShadow>
              <boxGeometry args={[0.065, 0.055, seatD * 0.92]} />
              <meshPhysicalMaterial color={accentColor} roughness={0.55} />
            </mesh>
          ))}
        </>
      )}

      {/* Backrest (all except stool) */}
      {style !== "stool" && (
        <group position={[0, seatY + backH / 2 + 0.04, -seatD / 2 + 0.03]} rotation={[-0.08, 0, 0]}>
          {/* Spine */}
          <mesh position={[0, -backH * 0.25, -0.022]} castShadow>
            <boxGeometry args={[0.06, backH * 0.55, 0.028]} />
            <meshStandardMaterial color="#181c22" metalness={0.75} roughness={0.3} />
          </mesh>
          {/* Main backrest: ergonomic frame + breathable mesh inset + curved lumbar support */}
          {style === "ergo" ? (
            <group>
              <mesh
                geometry={getRoundedBoxGeometry(seatW * 0.88, backH, 0.036, 0.01)}
                castShadow
                receiveShadow
              >
                <meshPhysicalMaterial color="#181c24" roughness={0.52} metalness={0.18} />
              </mesh>
              <mesh position={[0, 0.01, 0.016]}>
                <planeGeometry args={[seatW * 0.74, backH * 0.84]} />
                <meshStandardMaterial color="#252b36" roughness={0.88} metalness={0.08} />
              </mesh>
              <mesh position={[0, -backH * 0.24, 0.022]} castShadow>
                <boxGeometry args={[seatW * 0.68, 0.075, 0.024]} />
                <meshPhysicalMaterial color={accentColor} roughness={0.58} metalness={0.15} />
              </mesh>
            </group>
          ) : (
            <mesh
              geometry={getRoundedBoxGeometry(seatW * (style === "accent" ? 1.04 : 0.9), backH, 0.055, 0.01)}
              castShadow
              receiveShadow
            >
              <meshPhysicalMaterial
                color={bodyColor}
                roughness={style === "wooden" ? 0.58 : 0.68}
                metalness={0.04}
              />
            </mesh>
          )}
          {/* Gaming shoulder wings + lumbar stripe */}
          {style === "gaming" && (
            <>
              <mesh position={[0, -backH * 0.24, 0.036]} castShadow>
                <boxGeometry args={[seatW * 0.58, 0.11, 0.045]} />
                <meshPhysicalMaterial color={accentColor} roughness={0.62} />
              </mesh>
              {[-seatW * 0.42, seatW * 0.42].map((wx, i) => (
                <mesh key={i} position={[wx, backH * 0.14, 0.025]} castShadow>
                  <boxGeometry args={[0.065, backH * 0.56, 0.055]} />
                  <meshPhysicalMaterial color={accentColor} roughness={0.55} />
                </mesh>
              ))}
            </>
          )}
          {/* Headrest */}
          {hasHeadrest && (
            <mesh
              position={[0, backH / 2 + 0.065, 0.018]}
              geometry={getRoundedBoxGeometry(seatW * 0.46, 0.1, 0.048, 0.008)}
              castShadow
            >
              <meshPhysicalMaterial color={style === "gaming" ? accentColor : bodyColor} roughness={0.64} />
            </mesh>
          )}
        </group>
      )}

      {/* Armrests anchored cleanly down into the seat pan underside */}
      {hasArms &&
        [-seatW / 2 - 0.018, seatW / 2 + 0.018].map((ax, i) => (
          <group key={i} position={[ax, seatY, 0.01]}>
            {/* Horizontal bracket tying post underneath the seat pan */}
            <mesh position={[ax > 0 ? -0.022 : 0.022, -0.012, 0]} castShadow>
              <boxGeometry args={[0.055, 0.016, 0.03]} />
              <meshStandardMaterial color="#181c22" metalness={0.78} roughness={0.3} />
            </mesh>
            {/* Vertical riser post */}
            <mesh position={[0, 0.058, 0]} castShadow>
              <boxGeometry args={[0.024, 0.14, 0.03]} />
              <meshStandardMaterial color="#181c22" metalness={0.78} roughness={0.3} />
            </mesh>
            {/* Armrest pad */}
            <mesh
              position={[0, 0.125, 0.02]}
              geometry={getRoundedBoxGeometry(0.062, 0.024, seatD * 0.52, 0.005)}
              castShadow
            >
              <meshPhysicalMaterial
                color={style === "wooden" ? bodyColor : "#151920"}
                roughness={0.52}
              />
            </mesh>
          </group>
        ))}
    </group>
  );
}

function PhoneModel({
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
      {/* Front Display Facing +Y when rotation X is 0 */}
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
          screenMediaUrl={item.screenMediaUrl}
          screenMediaKind={item.screenMediaKind}
          lightingMood={lightingMood}
        />
        {/* Minimal speaker / camera island cutout */}
        <mesh position={[0, d * 0.42, 0.0005]}>
          <planeGeometry args={[w * 0.26, d * 0.025]} />
          <meshBasicMaterial color="#05070a" />
        </mesh>
      </group>
      {/* Rear Glass Backplate + Camera Island + Logo Mark (facing -Y in local coords -> +Y when faceUp=false!) */}
      <group position={[0, -h / 2 - 0.0007, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <MarkPlane
          item={item}
          baseSize={Math.min(w, d) * 0.85}
          position={[0, 0, 0.0005]}
          rotation={[0, 0, 0]}
        />
        {/* Camera Bump */}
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

const DRINK_STYLE: Record<
  NonNullable<DeskItem["mugDrink"]>,
  { color: string; fogColor: string; vaporMode: "hot" | "cool" | "none"; fogScale: number }
> = {
  coffee: { color: "#2d1910", fogColor: "#ffffff", vaporMode: "hot", fogScale: 1.0 },
  matcha: { color: "#5e8f3c", fogColor: "#dcf2d2", vaporMode: "hot", fogScale: 0.9 },
  tea: { color: "#9c551c", fogColor: "#fff1d6", vaporMode: "hot", fogScale: 0.85 },
  cocoa: { color: "#3d2015", fogColor: "#ffece0", vaporMode: "hot", fogScale: 1.25 },
  iced: { color: "#5c3018", fogColor: "#cbe7ff", vaporMode: "cool", fogScale: 0.95 },
  water: { color: "#b6e1fa", fogColor: "#e8f6ff", vaporMode: "none", fogScale: 0 },
};

function MugModel({
  item,
  w,
  d,
  h,
  reducedMotion,
}: {
  item: DeskItem;
  w: number;
  d: number;
  h: number;
  reducedMotion: boolean;
}) {
  const style = item.mugStyle ?? "classic";
  const drink = item.mugDrink ?? "coffee";
  const fillPct = Math.max(0, Math.min(100, item.mugFillPct ?? 78));
  const bodyColor = item.finishColor ?? "#e6e8ed";
  const drinkInfo = DRINK_STYLE[drink];
  const steamTex = useMemo(() => getSteamPuffTexture(), []);
  const steamARef = useRef<THREE.Sprite>(null);
  const steamBRef = useRef<THREE.Sprite>(null);

  const cupH = style === "espresso" ? h * 0.78 : h;
  const saucerH = style === "espresso" ? h * 0.14 : 0;
  const rTop =
    style === "espresso"
      ? Math.min(w, d) * 0.34
      : style === "travel"
        ? Math.min(w, d) * 0.44
        : style === "barrel"
          ? Math.min(w, d) * 0.42
          : Math.min(w, d) * 0.44;
  const rBot = style === "travel" ? rTop * 0.8 : style === "barrel" ? rTop * 0.9 : rTop * 0.88;
  const liquidMaxY = cupH * 0.88;
  const liquidMinY = cupH * 0.12;
  const liquidY = saucerH + THREE.MathUtils.lerp(liquidMinY, liquidMaxY, fillPct / 100);
  const liquidRadius = THREE.MathUtils.lerp(rBot * 0.86, rTop * 0.88, fillPct / 100);
  const showFog = !reducedMotion && fillPct > 5 && drinkInfo.vaporMode !== "none";

  useFrame(({ clock }) => {
    if (!showFog) return;
    const t = clock.elapsedTime;
    const fillBoost = 0.45 + (fillPct / 100) * 0.55;
    const baseOpacity = 0.42 * drinkInfo.fogScale * fillBoost;

    if (drinkInfo.vaporMode === "cool") {
      // Chill mist gently hovers & spills down past the rim
      if (steamARef.current) {
        const p = (t * 0.22) % 1;
        steamARef.current.position.y = saucerH + cupH + 0.012 - p * 0.032;
        steamARef.current.position.x = Math.sin(t * 1.1) * 0.012 + p * 0.015;
        steamARef.current.material.opacity = Math.sin(p * Math.PI) * baseOpacity * 0.9;
        const s = 0.048 + p * 0.035;
        steamARef.current.scale.set(s, s, 1);
      }
      if (steamBRef.current) {
        const p = (t * 0.22 + 0.5) % 1;
        steamBRef.current.position.y = saucerH + cupH + 0.01 - p * 0.03;
        steamBRef.current.position.x = -Math.cos(t * 0.9) * 0.014 - p * 0.015;
        steamBRef.current.material.opacity = Math.sin(p * Math.PI) * baseOpacity * 0.8;
        const s = 0.044 + p * 0.032;
        steamBRef.current.scale.set(s, s, 1);
      }
      return;
    }

    // Hot rising steam wisps
    if (steamARef.current) {
      const p = (t * 0.28) % 1;
      steamARef.current.position.y = saucerH + cupH + 0.012 + p * 0.08;
      steamARef.current.position.x = Math.sin(t * 1.4) * 0.007;
      steamARef.current.material.opacity = Math.sin(p * Math.PI) * baseOpacity;
      const s = 0.042 + p * 0.03;
      steamARef.current.scale.set(s, s, 1);
    }
    if (steamBRef.current) {
      const p = (t * 0.28 + 0.5) % 1;
      steamBRef.current.position.y = saucerH + cupH + 0.014 + p * 0.08;
      steamBRef.current.position.x = -Math.sin(t * 1.2 + 1) * 0.007;
      steamBRef.current.material.opacity = Math.sin(p * Math.PI) * baseOpacity * 0.85;
      const s = 0.038 + p * 0.026;
      steamBRef.current.scale.set(s, s, 1);
    }
  });

  return (
    <group>
      {/* Espresso Saucer */}
      {style === "espresso" && (
        <mesh position={[0, saucerH * 0.5, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[Math.min(w, d) * 0.48, Math.min(w, d) * 0.34, saucerH, 22]} />
          <meshPhysicalMaterial color={bodyColor} roughness={0.28} metalness={0.04} clearcoat={0.25} />
        </mesh>
      )}

      {/* Outer Mug / Tumbler Body */}
      <mesh position={[0, saucerH + cupH / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry
          args={[rTop, rBot, cupH, 22]}
        />
        <meshPhysicalMaterial
          color={bodyColor}
          roughness={style === "travel" ? 0.36 : 0.32}
          metalness={style === "travel" ? 0.65 : 0.06}
          clearcoat={style === "travel" ? 0.2 : 0.3}
        />
      </mesh>

      {/* Travel Silicone Sleeve + Rim Ring */}
      {style === "travel" && (
        <>
          <mesh position={[0, cupH * 0.52, 0]}>
            <cylinderGeometry args={[rTop * 0.96, rBot * 1.04, cupH * 0.34, 22]} />
            <meshStandardMaterial color="#181d25" roughness={0.85} />
          </mesh>
          <mesh position={[0, cupH - 0.008, 0]}>
            <cylinderGeometry args={[rTop * 1.02, rTop * 1.01, 0.016, 22]} />
            <meshStandardMaterial color="#161920" roughness={0.45} metalness={0.3} />
          </mesh>
        </>
      )}

      {/* Hollow Ceramic Rim Interior */}
      <mesh position={[0, saucerH + cupH * 0.92, 0]}>
        <cylinderGeometry args={[rTop * 0.88, rTop * 0.84, cupH * 0.16, 20]} />
        <meshStandardMaterial color="#1a1817" roughness={0.75} />
      </mesh>

      {/* Dynamic Drink Surface (scales inside cup by fillPct) */}
      {fillPct > 2 && (
        <group position={[0, liquidY, 0]}>
          <mesh>
            <cylinderGeometry args={[liquidRadius, liquidRadius * 0.98, 0.006, 20]} />
            <meshPhysicalMaterial
              color={drinkInfo.color}
              roughness={drink === "water" || drink === "iced" ? 0.08 : 0.22}
              metalness={0.05}
              clearcoat={0.75}
              transparent={drink === "water"}
              opacity={drink === "water" ? 0.82 : 1}
            />
          </mesh>
          {/* Marshmallows in Hot Cocoa */}
          {drink === "cocoa" &&
            (
              [
                [-rTop * 0.24, -rTop * 0.12],
                [rTop * 0.22, -rTop * 0.18],
                [rTop * 0.04, rTop * 0.26],
              ] as const
            ).map(([mx, mz], idx) => (
              <mesh key={idx} position={[mx, 0.005, mz]}>
                <cylinderGeometry args={[0.007, 0.007, 0.008, 10]} />
                <meshStandardMaterial color="#fff7ed" roughness={0.85} />
              </mesh>
            ))}
          {/* Ice Cubes in Iced Drink */}
          {drink === "iced" &&
            (
              [
                [-rTop * 0.22, 0.08],
                [rTop * 0.18, -0.18],
              ] as const
            ).map(([ix, iz], idx) => (
              <mesh key={idx} position={[ix, 0.004, iz]} rotation={[0.18, idx * 0.8, 0.15]}>
                <boxGeometry args={[0.015, 0.012, 0.015]} />
                <meshPhysicalMaterial color="#e0f2fe" roughness={0.08} transparent opacity={0.72} />
              </mesh>
            ))}
        </group>
      )}

      {/* Handle (Classic / Espresso / Barrel) */}
      {style !== "travel" && (
        <mesh
          position={[rTop * 0.96, saucerH + cupH * 0.54, 0]}
          rotation={[0, 0, -Math.PI / 2]}
          castShadow
        >
          <torusGeometry
            args={[cupH * (style === "espresso" ? 0.26 : 0.24), style === "barrel" ? 0.0065 : 0.005, 8, 16, Math.PI]}
          />
          <meshPhysicalMaterial color={bodyColor} roughness={0.32} metalness={0.06} />
        </mesh>
      )}

      {/* Adaptive Drink Steam / Chill Fog */}
      {showFog && (
        <>
          <sprite ref={steamARef} position={[0, saucerH + cupH + 0.02, 0]} scale={[0.045, 0.045, 1]}>
            <spriteMaterial
              map={steamTex}
              color={drinkInfo.fogColor}
              transparent
              opacity={0.32}
              depthWrite={false}
            />
          </sprite>
          <sprite ref={steamBRef} position={[0, saucerH + cupH + 0.035, 0]} scale={[0.04, 0.04, 1]}>
            <spriteMaterial
              map={steamTex}
              color={drinkInfo.fogColor}
              transparent
              opacity={0.28}
              depthWrite={false}
            />
          </sprite>
        </>
      )}
    </group>
  );
}

function PenModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const style = item.penStyle ?? "pen";
  const bodyColor = item.finishColor ?? (style === "pencil" ? "#eab308" : "#c9a36b");
  const accentColor = item.accentColor ?? "#1f242d";
  const r = Math.max(0.0038, Math.min(w, h) * 0.36);
  const shaftLen = Math.max(0.06, d * 0.78);

  if (style === "pencil") {
    return (
      <group position={[0, r + 0.001, 0]}>
        {/* Hexagonal Wood/Painted Pencil Shaft */}
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[r, r, shaftLen, 6]} />
          <meshStandardMaterial color={bodyColor} roughness={0.62} metalness={0.04} />
        </mesh>
        {/* Sharpened Wood Cone + Graphite Tip (+Z) */}
        <mesh position={[0, 0, shaftLen / 2 + d * 0.09]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <coneGeometry args={[r, d * 0.18, 12]} />
          <meshStandardMaterial color="#d8b688" roughness={0.78} />
        </mesh>
        <mesh position={[0, 0, shaftLen / 2 + d * 0.155]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[r * 0.34, d * 0.055, 10]} />
          <meshStandardMaterial color="#1f232b" roughness={0.45} />
        </mesh>
        {/* Brass Ferrule + Pink Eraser (-Z) */}
        <mesh position={[0, 0, -shaftLen / 2 - 0.007]} rotation={[Math.PI / 2, 0, 0]} castShadow>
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
      {/* Main Barrel */}
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[r, r, shaftLen, 14]} />
        <meshPhysicalMaterial
          color={bodyColor}
          metalness={style === "stylus" ? 0.35 : 0.78}
          roughness={style === "stylus" ? 0.55 : 0.28}
        />
      </mesh>
      {/* Nib Tip Cone (+Z) */}
      <mesh position={[0, 0, shaftLen / 2 + d * 0.08]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <coneGeometry args={[r, d * 0.16, 14]} />
        <meshPhysicalMaterial
          color={style === "stylus" ? "#1e242d" : "#cbd5e1"}
          metalness={style === "stylus" ? 0.3 : 0.92}
          roughness={0.22}
        />
      </mesh>
      {/* Pocket Clip for Executive Pen */}
      {style === "pen" && (
        <>
          <mesh position={[0, r + 0.0012, -shaftLen * 0.22]} castShadow>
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
