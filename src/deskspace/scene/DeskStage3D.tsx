import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import { snapToGrid } from "../core/fitMath";
import type {
  CameraMode,
  DeskFitReport,
  DeskItem,
  DeskSpec,
  LightingMood,
  RenderStyle,
  RoomThemeSpec,
} from "../core/types";
import { DeskItemMesh } from "./DeskItemMesh";
import { getContactShadowTexture, getWoodGrainTexture } from "./proceduralTextures";
import { applyRenderStyleToGroup, getToonGradientMap } from "./toonStyle";

const CM_TO_M = 0.01;
const _dragHit = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _targetColorA = new THREE.Color();
const _targetColorB = new THREE.Color();
const _targetColorC = new THREE.Color();
const _targetColorD = new THREE.Color();
const _targetColorE = new THREE.Color();
const _targetColorF = new THREE.Color();

export interface SnapBurstSpec {
  xCm: number;
  zCm: number;
  yCm: number;
  color: string;
  seq: number;
}

interface DeskStage3DProps {
  desk: DeskSpec;
  items: readonly DeskItem[];
  fitReport: DeskFitReport;
  selectedId: string | null;
  cameraMode: CameraMode;
  roomTheme: RoomThemeSpec;
  resetRevision: number;
  renderStyle?: RenderStyle;
  explodeMode?: boolean;
  assembleRevision?: number;
  reducedMotion?: boolean;
  snapBurst?: SnapBurstSpec | null;
  onSelectItem: (id: string | null) => void;
  onMoveItem: (id: string, xCm: number, zCm: number) => void;
  onMoveDesk: (xCm: number, zCm: number) => void;
}

const DESK_SURFACE_COLORS: Record<DeskSpec["material"], { color: string; roughness: number }> = {
  walnut: { color: "#2b1b12", roughness: 0.76 },
  matte_black: { color: "#14171c", roughness: 0.72 },
  birch: { color: "#8f7456", roughness: 0.70 },
};

const MOOD_BG: Record<LightingMood, string> = {
  golden_hour: "#121012",
  studio_overcast: "#14181e",
  late_night: "#06080c",
};

export function DeskStage3D({
  desk,
  items,
  fitReport,
  selectedId,
  cameraMode,
  roomTheme,
  resetRevision,
  renderStyle = "toon",
  explodeMode = false,
  assembleRevision = 0,
  reducedMotion = false,
  snapBurst = null,
  onSelectItem,
  onMoveItem,
  onMoveDesk,
}: DeskStage3DProps) {
  const lightingMood = roomTheme.mood;
  const [draggingTarget, setDraggingTarget] = useState<string | null>(null);
  const dragOffsetRef = useRef<{ dx: number; dz: number }>({ dx: 0, dz: 0 });
  const dragStartClientRef = useRef<{ x: number; y: number; active: boolean }>({ x: 0, y: 0, active: false });
  const pendingMoveRef = useRef<{ x: number; z: number } | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const lastEmittedRef = useRef<{ target: string; x: number; z: number } | null>(null);

  const isCompact = typeof window !== "undefined" && window.innerWidth < 768;

  useEffect(() => {
    if (!draggingTarget) return;
    const cancelDrag = () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      pendingMoveRef.current = null;
      lastEmittedRef.current = null;
      setDraggingTarget(null);
    };
    window.addEventListener("pointerup", cancelDrag);
    window.addEventListener("pointercancel", cancelDrag);
    return () => {
      window.removeEventListener("pointerup", cancelDrag);
      window.removeEventListener("pointercancel", cancelDrag);
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [draggingTarget]);
  const itemPlane = useMemo(
    () => new THREE.Plane(new THREE.Vector3(0, 1, 0), -(desk.heightCm * CM_TO_M)),
    [desk.heightCm],
  );
  const floorPlane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), []);

  const itemsById = useMemo(() => new Map(items.map((it) => [it.id, it])), [items]);

  const toDeskLocalCm = (worldX: number, worldZ: number) => {
    const dx = worldX / CM_TO_M - desk.xCm;
    const dz = worldZ / CM_TO_M - desk.zCm;
    const rad = (desk.rotationDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    return {
      x: dx * cos + dz * sin,
      z: -dx * sin + dz * cos,
    };
  };

  const handleItemDragStart = (id: string, e: ThreeEvent<PointerEvent>) => {
    const item = itemsById.get(id);
    if (!item || item.locked) return;
    const plane = item.placement === "under_desk" ? floorPlane : itemPlane;
    if (e.ray.intersectPlane(plane, _dragHit)) {
      const local = toDeskLocalCm(_dragHit.x, _dragHit.z);
      dragOffsetRef.current = {
        dx: item.xCm - local.x,
        dz: item.zCm - local.z,
      };
    } else {
      dragOffsetRef.current = { dx: 0, dz: 0 };
    }
    dragStartClientRef.current = {
      x: e.nativeEvent?.clientX ?? e.clientX ?? 0,
      y: e.nativeEvent?.clientY ?? e.clientY ?? 0,
      active: false,
    };
    lastEmittedRef.current = null;
    setDraggingTarget(id);
  };

  const handleDeskDragStart = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    onSelectItem(null);
    if (desk.locked) return;
    if (e.ray.intersectPlane(floorPlane, _dragHit)) {
      dragOffsetRef.current = {
        dx: desk.xCm - _dragHit.x / CM_TO_M,
        dz: desk.zCm - _dragHit.z / CM_TO_M,
      };
    } else {
      dragOffsetRef.current = { dx: 0, dz: 0 };
    }
    dragStartClientRef.current = {
      x: e.nativeEvent?.clientX ?? e.clientX ?? 0,
      y: e.nativeEvent?.clientY ?? e.clientY ?? 0,
      active: false,
    };
    lastEmittedRef.current = null;
    setDraggingTarget("__desk__");
  };

  const screenBiasColor = useMemo(() => {
    const activeScreen = items.find(
      (it) =>
        (it.kind === "monitor" || it.kind === "laptop") &&
        it.screenMode !== "off" &&
        (it.screenMode !== "pattern" || it.screenPattern !== "off"),
    );
    return activeScreen?.screenColor || activeScreen?.accentColor || roomTheme.accentColor;
  }, [items, roomTheme.accentColor]);

  const bgColor = roomTheme.floorColor || MOOD_BG[lightingMood];
  const deskRotY = (-desk.rotationDeg * Math.PI) / 180;
  const isLowEnd =
    isCompact ||
    (typeof navigator !== "undefined" &&
      ((navigator.hardwareConcurrency ?? 8) <= 4 ||
        ((navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 8) <= 4));

  const initialBgRef = useRef(bgColor);

  return (
    <div style={{ touchAction: "none" }} className="relative h-full w-full select-none bg-[#07090d]">
      <Canvas
        shadows
        dpr={isLowEnd ? 1 : [1, 1.35]}
        camera={{ fov: 36, near: 0.05, far: 30, position: [1.1, 1.05, 1.5] }}
        gl={{
          antialias: !isLowEnd,
          powerPreference: "high-performance",
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.05,
        }}
        onPointerMissed={() => onSelectItem(null)}
        onPointerUp={() => setDraggingTarget(null)}
      >
        <color attach="background" args={[initialBgRef.current]} />
        <fog attach="fog" args={[initialBgRef.current, 3.6, 9.5]} />

        <StudioLighting
          lightingMood={lightingMood}
          accentColor={roomTheme.accentColor}
          bgColor={bgColor}
          desk={desk}
          shadowSize={isLowEnd ? 512 : 1024}
          reducedMotion={reducedMotion}
        />
        <CameraRig
          desk={desk}
          cameraMode={cameraMode}
          resetRevision={resetRevision}
          controlsEnabled={!draggingTarget}
          reducedMotion={reducedMotion}
        />

        {/* Room Floor + Two Smoothly Polished Corner Walls */}
        <RoomArchitecture
          desk={desk}
          roomTheme={roomTheme}
          biasGlowColor={screenBiasColor}
          renderStyle={renderStyle}
          isLowEnd={isLowEnd}
          reducedMotion={reducedMotion}
        />

        {/* Movable Desk Group — dragging or rotating moves all desk items together */}
        <group position={[desk.xCm * CM_TO_M, 0, desk.zCm * CM_TO_M]} rotation={[0, deskRotY, 0]}>
          <DeskMesh desk={desk} renderStyle={renderStyle} onDeskPointerDown={handleDeskDragStart} />

          <DragTrailAndSparks
            draggedItem={draggingTarget && draggingTarget !== "__desk__" ? itemsById.get(draggingTarget) ?? null : null}
            deskHeightCm={desk.heightCm}
            snapBurst={snapBurst}
            reducedMotion={reducedMotion}
          />

          {items.map((item, idx) => {
            const fit = fitReport.items[item.id];
            const stand = fit?.onStandId ? itemsById.get(fit.onStandId) : undefined;
            const standElev = stand ? stand.heightCm : 0;
            return (
              <DeskItemMesh
                key={item.id}
                item={item}
                deskHeightCm={desk.heightCm}
                standElevationCm={standElev}
                fitStatus={fit}
                selected={item.id === selectedId}
                lightingMood={lightingMood}
                renderStyle={renderStyle}
                explodeMode={explodeMode}
                assembleRevision={assembleRevision}
                itemIndex={idx}
                reducedMotion={reducedMotion}
                onSelect={onSelectItem}
                onDragStart={handleItemDragStart}
              />
            );
          })}
        </group>

        {/* Invisible Drag Plane for items or desk */}
        {draggingTarget && (
          <mesh
            position={[
              0,
              draggingTarget === "__desk__" ||
              itemsById.get(draggingTarget)?.placement === "under_desk"
                ? 0.002
                : desk.heightCm * CM_TO_M + 0.001,
              0,
            ]}
            rotation={[-Math.PI / 2, 0, 0]}
            onPointerMove={(e) => {
              e.stopPropagation();
              if (!dragStartClientRef.current.active) {
                const cx = e.nativeEvent?.clientX ?? e.clientX ?? 0;
                const cy = e.nativeEvent?.clientY ?? e.clientY ?? 0;
                if (
                  Math.hypot(cx - dragStartClientRef.current.x, cy - dragStartClientRef.current.y) < 5
                ) {
                  return;
                }
                dragStartClientRef.current.active = true;
              }
              pendingMoveRef.current = { x: e.point.x, z: e.point.z };
              if (rafIdRef.current !== null) return;
              rafIdRef.current = requestAnimationFrame(() => {
                rafIdRef.current = null;
                const pt = pendingMoveRef.current;
                if (!pt || !draggingTarget) return;
                if (draggingTarget === "__desk__") {
                  const nextX = snapToGrid(pt.x / CM_TO_M + dragOffsetRef.current.dx, 2);
                  const nextZ = snapToGrid(pt.z / CM_TO_M + dragOffsetRef.current.dz, 2);
                  const last = lastEmittedRef.current;
                  if (last && last.target === "__desk__" && last.x === nextX && last.z === nextZ) return;
                  lastEmittedRef.current = { target: "__desk__", x: nextX, z: nextZ };
                  onMoveDesk(nextX, nextZ);
                } else {
                  const local = toDeskLocalCm(pt.x, pt.z);
                  const nextX = snapToGrid(local.x + dragOffsetRef.current.dx, 1);
                  const nextZ = snapToGrid(local.z + dragOffsetRef.current.dz, 1);
                  const last = lastEmittedRef.current;
                  if (last && last.target === draggingTarget && last.x === nextX && last.z === nextZ) return;
                  lastEmittedRef.current = { target: draggingTarget, x: nextX, z: nextZ };
                  onMoveItem(draggingTarget, nextX, nextZ);
                }
              });
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              if (rafIdRef.current !== null) {
                cancelAnimationFrame(rafIdRef.current);
                rafIdRef.current = null;
              }
              pendingMoveRef.current = null;
              lastEmittedRef.current = null;
              setDraggingTarget(null);
            }}
          >
            <planeGeometry args={[16, 16]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        )}
      </Canvas>
    </div>
  );
}

const MOOD_LIGHT_SPEC: Record<
  LightingMood,
  {
    ambientIntensity: number;
    ambientColor: string;
    hemiIntensity: number;
    hemiSky: string;
    hemiGround: string;
    keyPos: [number, number, number];
    keyIntensity: number;
    keyColor: string;
    fillPos: [number, number, number];
    fillIntensity: number;
    spotIntensity: number;
  }
> = {
  golden_hour: {
    ambientIntensity: 0.38,
    ambientColor: "#b8c9e0",
    hemiIntensity: 0.48,
    hemiSky: "#cfe0ff",
    hemiGround: "#3b2c22",
    keyPos: [2.6, 1.35, 1.4],
    keyIntensity: 2.3,
    keyColor: "#ffb774",
    fillPos: [-2.0, 1.6, -1.6],
    fillIntensity: 0.72,
    spotIntensity: 0,
  },
  studio_overcast: {
    ambientIntensity: 0.46,
    ambientColor: "#e8eef7",
    hemiIntensity: 0.74,
    hemiSky: "#f7f9fc",
    hemiGround: "#252930",
    keyPos: [1.6, 2.8, 1.8],
    keyIntensity: 1.55,
    keyColor: "#ffffff",
    fillPos: [-1.8, 1.8, -1.4],
    fillIntensity: 0.75,
    spotIntensity: 0,
  },
  late_night: {
    ambientIntensity: 0.24,
    ambientColor: "#506a8c",
    hemiIntensity: 0.38,
    hemiSky: "#c5d6ee",
    hemiGround: "#161b24",
    keyPos: [0.4, 2.2, 0.9],
    keyIntensity: 0.65,
    keyColor: "#9abaf0",
    fillPos: [-2.2, 1.4, -1.6],
    fillIntensity: 0.65,
    spotIntensity: 2.2,
  },
};

function StudioLighting({
  lightingMood,
  accentColor,
  bgColor,
  desk,
  shadowSize,
  reducedMotion,
}: {
  lightingMood: LightingMood;
  accentColor: string;
  bgColor: string;
  desk: DeskSpec;
  shadowSize: number;
  reducedMotion: boolean;
}) {
  const { gl, scene } = useThree();
  const deskTopY = desk.heightCm * CM_TO_M;

  const ambientRef = useRef<THREE.AmbientLight>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const keyRef = useRef<THREE.DirectionalLight>(null);
  const fillRef = useRef<THREE.DirectionalLight>(null);
  const spotRef = useRef<THREE.SpotLight>(null);
  const lightingSettledRef = useRef(false);

  useEffect(() => {
    if (!gl || !scene || typeof gl.getActiveCubeFace !== "function") return;
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = new RoomEnvironment();
    const rt = pmrem.fromScene(env, 0.04);
    scene.environment = rt.texture;
    return () => {
      rt.dispose();
      env.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);

  useEffect(() => {
    lightingSettledRef.current = false;
  }, [lightingMood, accentColor, bgColor, reducedMotion]);

  useFrame((_, delta) => {
    if (lightingSettledRef.current) return;
    const spec = MOOD_LIGHT_SPEC[lightingMood];
    const dt = Math.min(delta, 0.05);
    const alpha = reducedMotion ? 1 : 1 - Math.exp(-5.5 * dt);

    _targetColorA.set(spec.ambientColor);
    _targetColorB.set(spec.hemiSky);
    _targetColorC.set(spec.hemiGround);
    _targetColorD.set(spec.keyColor);
    _targetColorE.set(accentColor);
    _targetColorF.set(bgColor);

    if (ambientRef.current) {
      ambientRef.current.intensity = THREE.MathUtils.lerp(
        ambientRef.current.intensity,
        spec.ambientIntensity,
        alpha,
      );
      ambientRef.current.color.lerp(_targetColorA, alpha);
    }
    if (hemiRef.current) {
      hemiRef.current.intensity = THREE.MathUtils.lerp(
        hemiRef.current.intensity,
        spec.hemiIntensity,
        alpha,
      );
      hemiRef.current.color.lerp(_targetColorB, alpha);
      hemiRef.current.groundColor.lerp(_targetColorC, alpha);
    }
    if (keyRef.current) {
      keyRef.current.position.x = THREE.MathUtils.lerp(keyRef.current.position.x, spec.keyPos[0], alpha);
      keyRef.current.position.y = THREE.MathUtils.lerp(keyRef.current.position.y, spec.keyPos[1], alpha);
      keyRef.current.position.z = THREE.MathUtils.lerp(keyRef.current.position.z, spec.keyPos[2], alpha);
      keyRef.current.intensity = THREE.MathUtils.lerp(keyRef.current.intensity, spec.keyIntensity, alpha);
      keyRef.current.color.lerp(_targetColorD, alpha);
    }
    if (fillRef.current) {
      fillRef.current.position.x = THREE.MathUtils.lerp(fillRef.current.position.x, spec.fillPos[0], alpha);
      fillRef.current.position.y = THREE.MathUtils.lerp(fillRef.current.position.y, spec.fillPos[1], alpha);
      fillRef.current.position.z = THREE.MathUtils.lerp(fillRef.current.position.z, spec.fillPos[2], alpha);
      fillRef.current.intensity = THREE.MathUtils.lerp(fillRef.current.intensity, spec.fillIntensity, alpha);
      fillRef.current.color.lerp(_targetColorE, alpha);
    }
    if (spotRef.current) {
      spotRef.current.intensity = THREE.MathUtils.lerp(spotRef.current.intensity, spec.spotIntensity, alpha);
    }
    if (scene.background instanceof THREE.Color) {
      scene.background.lerp(_targetColorF, alpha);
    }
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.lerp(_targetColorF, alpha);
    }

    if (
      reducedMotion ||
      (keyRef.current &&
        Math.abs(keyRef.current.intensity - spec.keyIntensity) < 0.005 &&
        Math.abs(keyRef.current.position.x - spec.keyPos[0]) < 0.005 &&
        (!spotRef.current || Math.abs(spotRef.current.intensity - spec.spotIntensity) < 0.005))
    ) {
      lightingSettledRef.current = true;
    }
  });

  const initialSpec = MOOD_LIGHT_SPEC[lightingMood];

  return (
    <>
      <ambientLight ref={ambientRef} intensity={initialSpec.ambientIntensity} color={initialSpec.ambientColor} />
      <hemisphereLight
        ref={hemiRef}
        args={[initialSpec.hemiSky, initialSpec.hemiGround, initialSpec.hemiIntensity]}
      />
      <directionalLight
        ref={keyRef}
        position={initialSpec.keyPos}
        intensity={initialSpec.keyIntensity}
        color={initialSpec.keyColor}
        castShadow
        shadow-mapSize-width={shadowSize}
        shadow-mapSize-height={shadowSize}
        shadow-camera-near={0.2}
        shadow-camera-far={8}
        shadow-camera-left={-2.2}
        shadow-camera-right={2.2}
        shadow-camera-top={2.2}
        shadow-camera-bottom={-2.2}
        shadow-bias={-0.0003}
      />
      <directionalLight
        ref={fillRef}
        position={initialSpec.fillPos}
        intensity={initialSpec.fillIntensity}
        color={accentColor}
      />
      <spotLight
        ref={spotRef}
        position={[desk.xCm * CM_TO_M, deskTopY + 0.85, desk.zCm * CM_TO_M + 0.12]}
        angle={0.58}
        penumbra={0.75}
        intensity={initialSpec.spotIntensity}
        distance={3.5}
        decay={1.8}
        color="#ffc994"
      />
    </>
  );
}

function RoomArchitecture({
  desk,
  roomTheme,
  biasGlowColor,
  renderStyle,
  isLowEnd,
  reducedMotion,
}: {
  desk: DeskSpec;
  roomTheme: RoomThemeSpec;
  biasGlowColor: string;
  renderStyle: RenderStyle;
  isLowEnd: boolean;
  reducedMotion: boolean;
}) {
  const wallBackZ = -(desk.depthCm * CM_TO_M) / 2 - 0.55;
  const wallLeftX = -(desk.widthCm * CM_TO_M) / 2 - 0.72;
  const wallH = 2.8;
  const wallLen = 8;
  const propsGroupRef = useRef<THREE.Group>(null);
  const washLightRef = useRef<THREE.PointLight>(null);
  const biasLightRef = useRef<THREE.PointLight>(null);
  const glowSettledRef = useRef(false);
  const gradMap = useMemo(() => (renderStyle === "toon" ? getToonGradientMap() : null), [renderStyle]);
  const isToon = renderStyle === "toon";

  useLayoutEffect(() => {
    applyRenderStyleToGroup(propsGroupRef.current, renderStyle);
  });

  useEffect(() => {
    glowSettledRef.current = false;
  }, [biasGlowColor, roomTheme.accentColor, reducedMotion]);

  useFrame((_, delta) => {
    if (glowSettledRef.current) return;
    const dt = Math.min(delta, 0.05);
    const alpha = reducedMotion ? 1 : 1 - Math.exp(-5 * dt);
    _targetColorA.set(roomTheme.accentColor);
    _targetColorB.set(biasGlowColor);

    if (washLightRef.current) {
      washLightRef.current.color.lerp(_targetColorA, alpha);
    }
    if (biasLightRef.current) {
      biasLightRef.current.color.lerp(_targetColorB, alpha);
    }

    if (
      reducedMotion ||
      (biasLightRef.current &&
        Math.abs(biasLightRef.current.color.r - _targetColorB.r) < 0.004 &&
        Math.abs(biasLightRef.current.color.g - _targetColorB.g) < 0.004 &&
        Math.abs(biasLightRef.current.color.b - _targetColorB.b) < 0.004)
    ) {
      glowSettledRef.current = true;
    }
  });

  return (
    <group>
      <mesh position={[0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[18, 18]} />
        {isToon ? (
          <meshToonMaterial color={roomTheme.floorColor} gradientMap={gradMap} />
        ) : isLowEnd ? (
          <meshStandardMaterial color={roomTheme.floorColor} roughness={0.6} metalness={0.1} />
        ) : (
          <meshPhysicalMaterial
            color={roomTheme.floorColor}
            roughness={0.55}
            metalness={0.12}
            clearcoat={0.25}
            clearcoatRoughness={0.45}
          />
        )}
      </mesh>
      {isToon && (
        <gridHelper
          args={[
            8,
            32,
            roomTheme.mood === "studio_overcast" ? "#b6c0ce" : "#283244",
            roomTheme.mood === "studio_overcast" ? "#cfd7e2" : "#181e29",
          ]}
          position={[0, 0.001, 0]}
        />
      )}
      <mesh position={[0, wallH / 2, wallBackZ]} receiveShadow>
        <planeGeometry args={[wallLen, wallH]} />
        {isToon ? (
          <meshToonMaterial color={roomTheme.wallColor} gradientMap={gradMap} />
        ) : isLowEnd ? (
          <meshStandardMaterial color={roomTheme.wallColor} roughness={0.26} metalness={0.18} />
        ) : (
          <meshPhysicalMaterial
            color={roomTheme.wallColor}
            roughness={0.18}
            metalness={0.22}
            clearcoat={0.82}
            clearcoatRoughness={0.14}
            reflectivity={0.85}
          />
        )}
      </mesh>
      <mesh position={[0, 0.035, wallBackZ + 0.006]} receiveShadow>
        <boxGeometry args={[wallLen, 0.07, 0.012]} />
        <meshStandardMaterial color="#141820" roughness={0.35} metalness={0.5} />
      </mesh>
      <mesh position={[wallLeftX, wallH / 2, 0]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[wallLen, wallH]} />
        {isToon ? (
          <meshToonMaterial color={roomTheme.wallColor} gradientMap={gradMap} />
        ) : isLowEnd ? (
          <meshStandardMaterial color={roomTheme.wallColor} roughness={0.26} metalness={0.18} />
        ) : (
          <meshPhysicalMaterial
            color={roomTheme.wallColor}
            roughness={0.18}
            metalness={0.22}
            clearcoat={0.82}
            clearcoatRoughness={0.14}
            reflectivity={0.85}
          />
        )}
      </mesh>
      <mesh position={[wallLeftX + 0.006, 0.035, 0]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
        <boxGeometry args={[wallLen, 0.07, 0.012]} />
        <meshStandardMaterial color="#141820" roughness={0.35} metalness={0.5} />
      </mesh>
      {isToon && (
        <mesh position={[wallLeftX + 0.008, wallH / 2, wallBackZ + 0.008]}>
          <boxGeometry args={[0.014, wallH, 0.014]} />
          <meshBasicMaterial color="#090b10" />
        </mesh>
      )}
      {/* Procedural Room Props (Area Rug, Back-Wall Shelf + Planter/Books, Pegboard, Framed Prints) */}
      <group ref={propsGroupRef}>
        {/* Under-Desk Woven Area Rug */}
        <mesh position={[0.08, 0.0025, 0.22]} receiveShadow>
          <boxGeometry args={[2.25, 0.005, 1.55]} />
          <meshStandardMaterial
            color={roomTheme.mood === "studio_overcast" ? "#3b4352" : "#1c222d"}
            roughness={0.92}
            metalness={0.02}
          />
        </mesh>
        <mesh position={[0.08, 0.0055, 0.22]} receiveShadow>
          <boxGeometry args={[2.12, 0.002, 1.42]} />
          <meshStandardMaterial
            color={roomTheme.mood === "studio_overcast" ? "#475163" : "#252c3a"}
            roughness={0.94}
            metalness={0.02}
          />
        </mesh>

        {/* Back-Wall Floating Shelf + Books + Geometric Planter */}
        <group position={[0.14, 1.46, wallBackZ + 0.11]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.92, 0.028, 0.2]} />
            <meshStandardMaterial color="#3c2a1e" roughness={0.68} />
          </mesh>
          {/* 3 Leaning Books */}
          <mesh position={[-0.3, 0.11, 0]} castShadow>
            <boxGeometry args={[0.04, 0.19, 0.14]} />
            <meshStandardMaterial color="#e58f3c" roughness={0.6} />
          </mesh>
          <mesh position={[-0.25, 0.1, 0]} castShadow>
            <boxGeometry args={[0.036, 0.17, 0.14]} />
            <meshStandardMaterial color="#38bdf8" roughness={0.6} />
          </mesh>
          <mesh position={[-0.19, 0.095, 0]} rotation={[0, 0, -0.18]} castShadow>
            <boxGeometry args={[0.034, 0.16, 0.13]} />
            <meshStandardMaterial color="#5ec79a" roughness={0.6} />
          </mesh>
          {/* Geometric Planter */}
          <group position={[0.28, 0.065, 0]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.055, 0.042, 0.1, 8]} />
              <meshStandardMaterial color="#d8dee8" roughness={0.55} />
            </mesh>
            <mesh position={[0, 0.085, 0]} rotation={[0.2, 0.4, 0.25]} castShadow>
              <coneGeometry args={[0.045, 0.11, 5]} />
              <meshStandardMaterial color="#42b883" roughness={0.65} />
            </mesh>
            <mesh position={[-0.03, 0.075, 0.015]} rotation={[-0.25, 0, 0.48]} castShadow>
              <coneGeometry args={[0.035, 0.09, 5]} />
              <meshStandardMaterial color="#5ec79a" roughness={0.65} />
            </mesh>
          </group>
        </group>

        {/* Back-Wall Modular Pegboard */}
        <group position={[-0.72, 1.24, wallBackZ + 0.02]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.52, 0.4, 0.018]} />
            <meshStandardMaterial color="#1d222c" roughness={0.55} />
          </mesh>
          <mesh position={[-0.1, 0.07, 0.04]} castShadow>
            <boxGeometry args={[0.18, 0.02, 0.07]} />
            <meshStandardMaterial color="#2c3442" roughness={0.45} />
          </mesh>
          <mesh position={[0.12, -0.06, 0.04]} castShadow>
            <boxGeometry args={[0.14, 0.02, 0.07]} />
            <meshStandardMaterial color="#38bdf8" roughness={0.45} />
          </mesh>
        </group>

        {/* Left-Wall Framed Minimal Geometric Prints */}
        {[
          { z: -0.32, accent: "#e58f3c" },
          { z: 0.24, accent: "#38bdf8" },
        ].map((frame, i) => (
          <group key={i} position={[wallLeftX + 0.016, 1.4, frame.z]} rotation={[0, Math.PI / 2, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.38, 0.48, 0.02]} />
              <meshStandardMaterial color="#12161e" roughness={0.45} />
            </mesh>
            <mesh position={[0, 0, 0.012]}>
              <planeGeometry args={[0.32, 0.42]} />
              <meshStandardMaterial color="#e6e9ef" roughness={0.85} />
            </mesh>
            <mesh position={[0, 0.04, 0.015]}>
              <circleGeometry args={[0.075, 24]} />
              <meshStandardMaterial color={frame.accent} roughness={0.6} />
            </mesh>
            <mesh position={[0, -0.1, 0.015]}>
              <planeGeometry args={[0.18, 0.022]} />
              <meshStandardMaterial color="#1d2330" roughness={0.7} />
            </mesh>
          </group>
        ))}
      </group>
      {/* Subtle Architectural Wall Accent Wash */}
      <pointLight
        ref={washLightRef}
        position={[wallLeftX + 0.35, 1.3, wallBackZ + 0.35]}
        color={roomTheme.accentColor}
        intensity={0.9}
        distance={3.6}
        decay={2}
      />
      {/* Screen-to-Wall Bias Glow */}
      <pointLight
        ref={biasLightRef}
        position={[desk.xCm * CM_TO_M, desk.heightCm * CM_TO_M + 0.34, wallBackZ + 0.28]}
        color={biasGlowColor}
        intensity={1.05}
        distance={2.8}
        decay={2}
      />
    </group>
  );
}

const TRAIL_COUNT = 18;
const SPARK_ANGLES = Array.from({ length: 10 }, (_, i) => (i / 10) * Math.PI * 2);

function DragTrailAndSparks({
  draggedItem,
  deskHeightCm,
  snapBurst,
  reducedMotion,
}: {
  draggedItem: DeskItem | null;
  deskHeightCm: number;
  snapBurst: SnapBurstSpec | null;
  reducedMotion: boolean;
}) {
  const lineRef = useRef<THREE.Line>(null);
  const trailPtsRef = useRef<Float32Array>(new Float32Array(TRAIL_COUNT * 3));
  const trailActiveRef = useRef(false);
  const trailOpacityRef = useRef(0);

  const lineObj = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(trailPtsRef.current, 3));
    const mat = new THREE.LineBasicMaterial({
      color: "#ff85b3",
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    return new THREE.Line(geo, mat);
  }, []);

  useEffect(() => {
    return () => {
      lineObj.geometry.dispose();
      (lineObj.material as THREE.Material).dispose();
    };
  }, [lineObj]);

  useEffect(() => {
    if (!draggedItem) return;
    const x = draggedItem.xCm * CM_TO_M;
    const z = draggedItem.zCm * CM_TO_M;
    const y = (draggedItem.placement === "under_desk" ? 2 : deskHeightCm + 1.5) * CM_TO_M;
    const arr = trailPtsRef.current;
    if (!trailActiveRef.current) {
      for (let i = 0; i < TRAIL_COUNT; i++) {
        arr[i * 3] = x;
        arr[i * 3 + 1] = y;
        arr[i * 3 + 2] = z;
      }
      trailActiveRef.current = true;
    } else {
      for (let i = TRAIL_COUNT - 1; i > 0; i--) {
        arr[i * 3] = arr[(i - 1) * 3]!;
        arr[i * 3 + 1] = arr[(i - 1) * 3 + 1]!;
        arr[i * 3 + 2] = arr[(i - 1) * 3 + 2]!;
      }
      arr[0] = x;
      arr[1] = y;
      arr[2] = z;
    }
    lineObj.geometry.attributes.position!.needsUpdate = true;
    trailOpacityRef.current = 0.92;
  }, [draggedItem, deskHeightCm, lineObj]);

  const sparkGroupRef = useRef<THREE.Group>(null);
  const sparkProgressRef = useRef(1);

  useEffect(() => {
    if (!snapBurst || reducedMotion) return;
    sparkProgressRef.current = 0;
  }, [snapBurst, reducedMotion]);

  useFrame((_, delta) => {
    if (!reducedMotion && trailOpacityRef.current > 0.01) {
      if (!draggedItem) {
        trailOpacityRef.current = THREE.MathUtils.damp(trailOpacityRef.current, 0, 9, delta);
        if (trailOpacityRef.current < 0.02) {
          trailOpacityRef.current = 0;
          trailActiveRef.current = false;
        }
      }
      const mat = lineObj.material as THREE.LineBasicMaterial;
      mat.opacity = trailOpacityRef.current;
    }

    const sg = sparkGroupRef.current;
    if (sg && sparkProgressRef.current < 1) {
      sparkProgressRef.current = Math.min(1, sparkProgressRef.current + Math.min(delta, 0.05) * 2.4);
      const t = sparkProgressRef.current;
      const ease = 1 - Math.pow(1 - t, 3);
      const scale = Math.max(0.001, (1 - t) * 1.15);
      for (let i = 0; i < sg.children.length; i++) {
        const child = sg.children[i]!;
        const ang = SPARK_ANGLES[i] ?? 0;
        const r = 0.04 + ease * 0.28;
        child.position.set(Math.cos(ang) * r, 0.02 + Math.sin(t * Math.PI) * 0.09, Math.sin(ang) * r);
        child.scale.setScalar(scale);
        child.visible = t < 0.98;
      }
    } else if (sg) {
      for (let i = 0; i < sg.children.length; i++) {
        sg.children[i]!.visible = false;
      }
    }
  });

  return (
    <>
      {!reducedMotion && <primitive ref={lineRef} object={lineObj} />}
      {snapBurst && !reducedMotion && (
        <group
          ref={sparkGroupRef}
          position={[snapBurst.xCm * CM_TO_M, snapBurst.yCm * CM_TO_M, snapBurst.zCm * CM_TO_M]}
        >
          {SPARK_ANGLES.map((_, idx) => (
            <mesh key={idx} visible={false}>
              <octahedronGeometry args={[0.014, 0]} />
              <meshBasicMaterial color={snapBurst.color} />
            </mesh>
          ))}
        </group>
      )}
    </>
  );
}

function DeskMesh({
  desk,
  renderStyle,
  onDeskPointerDown,
}: {
  desk: DeskSpec;
  renderStyle: RenderStyle;
  onDeskPointerDown: (e: ThreeEvent<PointerEvent>) => void;
}) {
  const deskGroupRef = useRef<THREE.Group>(null);
  const w = desk.widthCm * CM_TO_M;
  const d = desk.depthCm * CM_TO_M;
  const h = desk.heightCm * CM_TO_M;
  const topThickness = 0.028;
  const mat = DESK_SURFACE_COLORS[desk.material];
  const woodMap = useMemo(() => {
    if (desk.material === "walnut") return getWoodGrainTexture("#2b1b12", "#130b06");
    if (desk.material === "birch") return getWoodGrainTexture("#947858", "#6d543a");
    return null;
  }, [desk.material]);
  const contactTex = useMemo(() => getContactShadowTexture(), []);

  useLayoutEffect(() => {
    applyRenderStyleToGroup(deskGroupRef.current, renderStyle);
  });

  return (
    <group ref={deskGroupRef}>
      <mesh
        position={[0, h - topThickness / 2, 0]}
        castShadow
        receiveShadow
        onPointerDown={onDeskPointerDown}
      >
        <boxGeometry args={[w, topThickness, d]} />
        <meshPhysicalMaterial
          color={woodMap ? (desk.material === "walnut" ? "#d9c9bd" : "#e8dfd2") : mat.color}
          map={woodMap}
          roughness={mat.roughness}
          metalness={desk.material === "matte_black" ? 0.22 : 0.02}
          clearcoat={desk.material === "matte_black" ? 0.14 : 0.06}
          clearcoatRoughness={0.72}
        />
      </mesh>
      {(
        [
          [-w / 2 + 0.04, -d / 2 + 0.04],
          [w / 2 - 0.04, -d / 2 + 0.04],
          [-w / 2 + 0.04, d / 2 - 0.04],
          [w / 2 - 0.04, d / 2 - 0.04],
        ] as const
      ).map(([lx, lz], idx) => (
        <group key={idx} position={[lx, 0, lz]}>
          <mesh position={[0, (h - topThickness) / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.036, h - topThickness, 0.036]} />
            <meshPhysicalMaterial color="#15181e" metalness={0.85} roughness={0.26} clearcoat={0.2} />
          </mesh>
          <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.16, 0.16]} />
            <meshBasicMaterial map={contactTex} transparent opacity={0.88} depthWrite={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function CameraRig({
  desk,
  cameraMode,
  resetRevision,
  controlsEnabled,
  reducedMotion,
}: {
  desk: DeskSpec;
  cameraMode: CameraMode;
  resetRevision: number;
  controlsEnabled: boolean;
  reducedMotion: boolean;
}) {
  const { camera, gl } = useThree();
  const controlsRef = useRef<OrbitControls | null>(null);
  const presetTransitionRef = useRef(true);
  const sweepPhaseRef = useRef(0);
  const deskTopY = desk.heightCm * CM_TO_M;

  useEffect(() => {
    if (!camera || !gl?.domElement) return;
    const controls = new OrbitControls(camera, gl.domElement);
    controls.enableRotate = true;
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.enablePan = true;
    controls.screenSpacePanning = true;
    controls.panSpeed = 0.8;
    controls.enableZoom = true;
    controls.zoomSpeed = 0.85;
    controls.minDistance = 0.6;
    controls.maxDistance = 6.5;

    const onStart = () => {
      presetTransitionRef.current = false;
    };
    controls.addEventListener("start", onStart);
    controlsRef.current = controls;
    return () => {
      controls.removeEventListener("start", onStart);
      controls.dispose();
    };
  }, [camera, gl]);

  useEffect(() => {
    presetTransitionRef.current = true;
    sweepPhaseRef.current = 0;
  }, [cameraMode, resetRevision]);

  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.enabled = controlsEnabled;
    }
  }, [controlsEnabled]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;

    const deskSpan = Math.max(desk.widthCm, desk.depthCm) * CM_TO_M;
    const cx = desk.xCm * CM_TO_M;
    const cz = desk.zCm * CM_TO_M;

    if (presetTransitionRef.current) {
      _targetLook.set(cx, deskTopY + 0.12, cz);

      if (cameraMode === "top") {
        _targetPos.set(cx, deskTopY + deskSpan * 1.45, cz + 0.01);
        _targetLook.set(cx, deskTopY, cz);
      } else if (cameraMode === "seated") {
        _targetPos.set(cx, 1.2, cz + deskSpan * 0.72);
        _targetLook.set(cx, deskTopY + 0.24, cz - 0.15);
      } else if (cameraMode === "sweep") {
        if (reducedMotion) {
          _targetPos.set(cx - deskSpan * 0.85, deskTopY + 0.48, cz + deskSpan * 1.15);
          _targetLook.set(cx, deskTopY + 0.08, cz);
        } else {
          sweepPhaseRef.current += Math.min(delta, 0.05) * 0.32;
          const angle = 0.62 + Math.sin(sweepPhaseRef.current) * 0.56;
          const radius = deskSpan * 1.42;
          const elev = deskTopY + 0.56 + Math.cos(sweepPhaseRef.current * 0.8) * 0.16;
          _targetPos.set(cx + Math.sin(angle) * radius, elev, cz + Math.cos(angle) * radius);
          _targetLook.set(cx, deskTopY + 0.06, cz);
        }
      } else {
        _targetPos.set(cx + deskSpan * 1.05, deskTopY + 0.92, cz + deskSpan * 1.38);
        _targetLook.set(cx, deskTopY - 0.04, cz);
      }

      const dampSpeed = cameraMode === "sweep" && !reducedMotion ? 3.2 : 7;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetPos.x, dampSpeed, delta);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetPos.y, dampSpeed, delta);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetPos.z, dampSpeed, delta);
      controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLook.x, dampSpeed, delta);
      controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLook.y, dampSpeed, delta);
      controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLook.z, dampSpeed, delta);

      if ((cameraMode !== "sweep" || reducedMotion) && camera.position.distanceTo(_targetPos) < 0.015) {
        presetTransitionRef.current = false;
      }
    }

    controls.target.x = THREE.MathUtils.clamp(controls.target.x, cx - 1.8, cx + 1.8);
    controls.target.y = THREE.MathUtils.clamp(controls.target.y, 0.1, 1.5);
    controls.target.z = THREE.MathUtils.clamp(controls.target.z, cz - 1.5, cz + 1.5);

    controls.update();
  });

  return null;
}
