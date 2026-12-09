import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import type { BuildState } from "@/core/generated/BuildState";
import type { Category } from "@/core/generated/Category";
import type { PanelMode } from "@/core/generated/PanelMode";
import { useReducedMotion } from "@/lib/useReducedMotion";
import type { StudioTheme } from "@/lib/useStudioTheme";

import type { CameraShotId } from "../benchSpecimens";
import type { CaseProofModel, Vec3 } from "./caseProof";
import { FormaAssembly3D } from "./FormaAssembly3D";
import { hasFormaCaseModel, type FormaRgbPresetId } from "./formaMountAnchors";
import { NOOP_RAYCAST, Nr200pExterior } from "./Nr200pExterior";
import { UniversalCaseExterior3D, hasUniversalCaseExterior } from "./UniversalCaseExterior3D";
import { ProofScene } from "./ProofScene";

export type StudioPresentationMode = "cutaway" | "assembled" | "proof_only";

export interface StudioCameraPreset {
  readonly position: Vec3;
  readonly target: Vec3;
}

/**
 * Calibrated visual stage placement seating the NR200P chassis floor pan / lower
 * window rail top (`local Y = 0.027 m`) flush at `PLINTH_TOP_Y_M` (`0.005 m`),
 * with the exterior feet grounded at `Y = -0.022 m`. Completely isolated from `CaseProofModel`.
 */
export const NR200P_EXTERIOR_STAGE_POSITION: Vec3 = [0, -0.022, 0];

/** Camera presets mapped cleanly from bench `CameraShotId` framing choices (all on `+Z` glass viewing side). */
export const CAMERA_SHOT_PRESETS: Record<CameraShotId, StudioCameraPreset> = {
  overview: {
    position: [0.46, 0.28, 0.58],
    target: [0, 0.14, 0],
  },
  gpu_bay: {
    position: [0.08, 0.14, 0.44],
    target: [0, 0.09, 0],
  },
  cooler_bay: {
    position: [-0.12, 0.24, 0.42],
    target: [-0.03, 0.17, 0],
  },
  psu_bay: {
    position: [0.22, 0.19, 0.44],
    target: [0.07, 0.14, 0],
  },
};

export const CAMERA_SHOT_PRESETS_ATX: Record<CameraShotId, StudioCameraPreset> = {
  overview: {
    position: [0.60, 0.36, 0.74],
    target: [0, 0.22, 0],
  },
  gpu_bay: {
    position: [0.22, 0.22, 0.45],
    target: [0, 0.17, 0],
  },
  cooler_bay: {
    position: [-0.08, 0.36, 0.48],
    target: [-0.02, 0.29, 0.02],
  },
  psu_bay: {
    position: [0.26, 0.14, 0.48],
    target: [0.01, 0.08, 0.06],
  },
};

function isTallTowerCase(caseId: string | null | undefined): boolean {
  return caseId === "case-fractal-north" || caseId === "case-lian-li-o11-vision";
}

function resolveShotPresetForCase(
  activeShot: CameraShotId,
  caseId: string | null | undefined,
): StudioCameraPreset {
  return isTallTowerCase(caseId)
    ? CAMERA_SHOT_PRESETS_ATX[activeShot]
    : CAMERA_SHOT_PRESETS[activeShot];
}

export interface StudioFoundationCanvasProps {
  onContextLost: () => void;
  onContextRestored: () => void;
  onReady?: () => void;
  /** Optional M5.4 engine-backed proof model; omitted in bare studio mode. */
  proof?: CaseProofModel | null;
  /** Canonical BuildState driving modular Forma 3D part placement. */
  build?: BuildState | null;
  panelMode?: PanelMode;
  activeShot?: CameraShotId;
  /** Monotonic revision counter allowing reselection of the active shot to re-center camera. */
  shotRevision?: number;
  presentationMode?: StudioPresentationMode;
  selectedRuleId?: string | null;
  onSelectRule?: (ruleId: string) => void;
  studioTheme?: StudioTheme;
  /** 0 = assembled/cutaway, 1 = fully exploded along physical removal axes. */
  explodeFactor?: number;
  /** When explodeFactor is 0, smoothly pulls out only this selected component for inspection. */
  highlightedSlot?: Category | null;
  /** Hybrid Realism interior RGB lighting preset. */
  rgbPresetId?: FormaRgbPresetId;
  /** Gentle idle turntable rotation (used on landing hero showcase). */
  autoRotate?: boolean;
}

interface CameraTransitionState {
  active: boolean;
  elapsed: number;
  duration: number;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  startTarget: THREE.Vector3;
  endTarget: THREE.Vector3;
}

const SHOT_TRANSITION_DURATION_S = 0.48;

function resolveInitialPreset(
  hasCloseSubject: boolean,
  activeShot: CameraShotId,
  caseId?: string | null,
): StudioCameraPreset {
  if (!hasCloseSubject && activeShot === "overview") {
    return {
      position: [1.65, 1.15, 1.75],
      target: [0, 0.08, 0],
    };
  }
  return resolveShotPresetForCase(activeShot, caseId);
}

export interface ExteriorRenderState {
  readonly shouldRender: boolean;
  readonly panelMode: PanelMode;
  readonly showPrimarySidePanel: boolean;
  readonly primaryPanelOpacity: number;
  readonly oppositePanelOpacity: number;
}

/**
 * Resolves purely visual exterior visibility and panel presentation from the
 * active case identity, explicit panel choice, and workshop presentation mode.
 * Never infers panel choice or modifies `CaseProofModel`.
 */
export function resolveExteriorRenderState(
  proof: CaseProofModel | null | undefined,
  panelMode: PanelMode,
  presentationMode: StudioPresentationMode,
): ExteriorRenderState {
  const isNr200p = proof?.partIds.caseId === "case-cm-nr200p";
  if (!isNr200p || presentationMode === "proof_only") {
    return {
      shouldRender: false,
      panelMode,
      showPrimarySidePanel: false,
      primaryPanelOpacity: 0,
      oppositePanelOpacity: 1,
    };
  }

  if (presentationMode === "assembled") {
    return {
      shouldRender: true,
      panelMode,
      showPrimarySidePanel: true,
      primaryPanelOpacity: 1,
      oppositePanelOpacity: 1,
    };
  }

  // Cutaway mode keeps tempered glass (low-opacity with depthWrite=false) visible,
  // removes opaque steel primary panels, and tints the opposite panel translucent
  // so interior proof geometry remains legible from Cooler & RAM (`-X`) angles.
  return {
    shouldRender: true,
    panelMode,
    showPrimarySidePanel: panelMode === "tempered_glass",
    primaryPanelOpacity: panelMode === "tempered_glass" ? 1 : 0,
    oppositePanelOpacity: 0.16,
  };
}

export function stepCameraTransition(
  elapsed: number,
  delta: number,
  duration: number,
): { nextElapsed: number; easedT: number; done: boolean } {
  if (duration <= 0) {
    return { nextElapsed: 0, easedT: 1, done: true };
  }
  const nextElapsed = Math.min(elapsed + Math.max(0, Math.min(delta, 0.05)), duration);
  const rawT = Math.min(nextElapsed / duration, 1);
  const easedT = rawT * rawT * (3 - 2 * rawT);
  return {
    nextElapsed,
    easedT,
    done: rawT >= 1,
  };
}

/**
 * Calibrated studio lighting, PMREM environment, demand-driven orbit controls,
 * shot camera transitions, architectural graphite floor, grid, and datum marker.
 */
function StudioEnvironment({
  onReady,
  activeShot,
  shotRevision,
  hasCloseSubject,
  activeCaseId,
  exteriorRendered,
  studioTheme,
  autoRotate,
}: {
  onReady?: () => void;
  activeShot: CameraShotId;
  shotRevision: number;
  hasCloseSubject: boolean;
  activeCaseId: string | null;
  exteriorRendered: boolean;
  studioTheme: StudioTheme;
  autoRotate: boolean;
}) {
  const { gl, scene, camera, invalidate } = useThree();
  const controlsRef = useRef<OrbitControls | null>(null);
  const reducedMotion = useReducedMotion();
  const prevShotKeyRef = useRef(`${activeShot}:${shotRevision}`);
  const prevHasCloseSubjectRef = useRef(hasCloseSubject);
  const prevCaseIdRef = useRef(activeCaseId);
  const userHasMovedCameraRef = useRef(false);
  const dampingActiveRef = useRef(false);
  const transitionRef = useRef<CameraTransitionState | null>(null);
  const stageFloorY = exteriorRendered ? NR200P_EXTERIOR_STAGE_POSITION[1] : 0;
  const isLight = studioTheme === "light";

  // Subtle calibrated RoomEnvironment reflection probe for graphite/anodized surfaces.
  useEffect(() => {
    const pmremGenerator = new THREE.PMREMGenerator(gl);
    pmremGenerator.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);

    scene.environment = envTarget.texture;
    scene.environmentIntensity = isLight ? 0.72 : 0.45;
    invalidate();
    onReady?.();

    return () => {
      if (scene.environment === envTarget.texture) {
        scene.environment = null;
      }
      envTarget.dispose();
      roomEnv.dispose();
      pmremGenerator.dispose();
    };
  }, [gl, scene, invalidate, onReady]);

  // Demand-driven OrbitControls with smooth damping & optional turntable auto-rotate.
  useEffect(() => {
    const controls = new OrbitControls(camera, gl.domElement);
    controls.enableDamping = !reducedMotion;
    controls.dampingFactor = 0.085;
    controls.enablePan = true;
    controls.autoRotate = autoRotate && !reducedMotion;
    controls.autoRotateSpeed = 0.75;
    controls.minDistance = 0.36;
    controls.maxDistance = 6.5;
    controls.maxPolarAngle = Math.PI * 0.488;
    controls.minPolarAngle = 0.16;

    const initialPreset = resolveInitialPreset(hasCloseSubject, activeShot, activeCaseId);
    camera.position.set(...initialPreset.position);
    controls.target.set(...initialPreset.target);
    controls.update();

    const handleChange = () => {
      dampingActiveRef.current = true;
      invalidate();
    };
    const handleStart = () => {
      userHasMovedCameraRef.current = true;
      dampingActiveRef.current = true;
      if (transitionRef.current) {
        transitionRef.current.active = false;
      }
    };
    controls.addEventListener("change", handleChange);
    controls.addEventListener("start", handleStart);
    controlsRef.current = controls;

    return () => {
      transitionRef.current = null;
      dampingActiveRef.current = false;
      controls.removeEventListener("change", handleChange);
      controls.removeEventListener("start", handleStart);
      controls.dispose();
      controlsRef.current = null;
    };
    // Initial mount camera/controls setup; subsequent shot changes flow through the transition effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, gl, invalidate]);

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    controls.enableDamping = !reducedMotion;
    controls.autoRotate = autoRotate && !reducedMotion;
    if (controls.autoRotate) {
      invalidate();
    }
  }, [autoRotate, reducedMotion, invalidate]);

  // Move camera smoothly (or immediately under reduced motion) whenever `activeShot`, `shotRevision`, or `activeCaseId` changes.
  useEffect(() => {
    const shotKey = `${activeShot}:${shotRevision}`;
    const shotChanged = prevShotKeyRef.current !== shotKey;
    const caseChanged = prevCaseIdRef.current !== activeCaseId;
    const lateSubjectArrived = !prevHasCloseSubjectRef.current && hasCloseSubject;

    prevShotKeyRef.current = shotKey;
    prevCaseIdRef.current = activeCaseId;
    prevHasCloseSubjectRef.current = hasCloseSubject;

    if (!shotChanged && !caseChanged && (!lateSubjectArrived || userHasMovedCameraRef.current)) {
      return;
    }
    if (caseChanged && !shotChanged && userHasMovedCameraRef.current) {
      return;
    }

    if (shotChanged) {
      userHasMovedCameraRef.current = false;
    }

    const controls = controlsRef.current;
    if (!controls) {
      return;
    }

    const preset = resolveShotPresetForCase(activeShot, activeCaseId);
    if (reducedMotion) {
      transitionRef.current = null;
      camera.position.set(...preset.position);
      controls.target.set(...preset.target);
      controls.update();
      invalidate();
      return;
    }

    transitionRef.current = {
      active: true,
      elapsed: 0,
      duration: SHOT_TRANSITION_DURATION_S,
      startPos: camera.position.clone(),
      endPos: new THREE.Vector3(...preset.position),
      startTarget: controls.target.clone(),
      endTarget: new THREE.Vector3(...preset.target),
    };
    invalidate();
  }, [activeShot, shotRevision, activeCaseId, hasCloseSubject, reducedMotion, camera, invalidate]);

  // Advance demand-driven camera interpolation & damping until settled, then become idle.
  useFrame((_, delta) => {
    const tx = transitionRef.current;
    const controls = controlsRef.current;
    if (!controls) {
      return;
    }

    if (tx && tx.active) {
      const step = stepCameraTransition(tx.elapsed, delta, tx.duration);
      tx.elapsed = step.nextElapsed;

      camera.position.lerpVectors(tx.startPos, tx.endPos, step.easedT);
      controls.target.lerpVectors(tx.startTarget, tx.endTarget, step.easedT);
      controls.update();

      if (step.done) {
        tx.active = false;
        dampingActiveRef.current = false;
        invalidate();
        return;
      }
      invalidate();
      return;
    }

    if (controls.autoRotate || dampingActiveRef.current) {
      const moved = controls.update();
      if (moved || controls.autoRotate) {
        invalidate();
      } else {
        dampingActiveRef.current = false;
      }
    }
  });

  // Sync environment intensity and demand re-render whenever studio lights switch.
  useEffect(() => {
    scene.environmentIntensity = isLight ? 0.72 : 0.45;
    invalidate();
  }, [isLight, scene, invalidate]);

  // Technical floor grid & calibrated chassis_world [0,0,0] axis lines with explicit cleanup.
  const { gridHelper, crosshairGeometry, crosshairMaterial, axisXGeo, axisZGeo, accentMaterial } =
    useMemo(() => {
      const grid = new THREE.GridHelper(
        4.0,
        20,
        isLight ? 0xd4d0c7 : 0x2c333b,
        isLight ? 0xe5e2da : 0x1b2026,
      );
      grid.position.y = 0.001;

      const crossPts = [
        new THREE.Vector3(-0.24, 0.006, 0),
        new THREE.Vector3(0.24, 0.006, 0),
        new THREE.Vector3(0, 0.006, -0.24),
        new THREE.Vector3(0, 0.006, 0.24),
      ];
      const crossGeo = new THREE.BufferGeometry().setFromPoints(crossPts);
      const crossMat = new THREE.LineBasicMaterial({
        color: isLight ? 0x8f969e : 0x5e6975,
        transparent: true,
        opacity: isLight ? 0.55 : 0.7,
      });

      const xAxisPts = [
        new THREE.Vector3(0, 0.007, 0),
        new THREE.Vector3(0.28, 0.007, 0),
      ];
      const xGeo = new THREE.BufferGeometry().setFromPoints(xAxisPts);

      const zAxisPts = [
        new THREE.Vector3(0, 0.007, 0),
        new THREE.Vector3(0, 0.007, 0.28),
      ];
      const zGeo = new THREE.BufferGeometry().setFromPoints(zAxisPts);

      const accentMat = new THREE.LineBasicMaterial({
        color: isLight ? 0xb85d19 : 0xe58f3c,
      });

      return {
        gridHelper: grid,
        crosshairGeometry: crossGeo,
        crosshairMaterial: crossMat,
        axisXGeo: xGeo,
        axisZGeo: zGeo,
        accentMaterial: accentMat,
      };
    }, [isLight]);

  useEffect(() => {
    gridHelper.position.y = stageFloorY + 0.001;
    invalidate();
  }, [gridHelper, stageFloorY, invalidate]);

  useEffect(() => {
    return () => {
      gridHelper.geometry.dispose();
      if (Array.isArray(gridHelper.material)) {
        for (const mat of gridHelper.material) {
          mat.dispose();
        }
      } else {
        gridHelper.material.dispose();
      }
      crosshairGeometry.dispose();
      crosshairMaterial.dispose();
      axisXGeo.dispose();
      axisZGeo.dispose();
      accentMaterial.dispose();
    };
  }, [
    gridHelper,
    crosshairGeometry,
    crosshairMaterial,
    axisXGeo,
    axisZGeo,
    accentMaterial,
  ]);

  const shadowTex = useMemo(() => {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
    grad.addColorStop(0, "rgba(0,0,0,0.42)");
    grad.addColorStop(0.55, "rgba(0,0,0,0.16)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }, []);

  useEffect(() => {
    return () => shadowTex?.dispose();
  }, [shadowTex]);

  const bgHex = isLight ? "#f2f0eb" : "#0b0d11";
  const floorHex = isLight ? "#e8e5de" : "#111419";
  const plinthHex = isLight ? "#dedad0" : "#171c23";

  return (
    <>
      <color attach="background" args={[bgHex]} />
      <fog attach="fog" args={[bgHex, 6.5, 15]} />

      {/* Switchable Gallery Light / Obsidian Dark three-point + rim studio lighting rig */}
      <hemisphereLight
        args={isLight ? ["#ffffff", "#d4cfc4", 1.15] : ["#e4ecf7", "#181d26", 0.92]}
      />
      <directionalLight
        position={[3.4, 5.2, 2.8]}
        intensity={isLight ? 1.8 : 1.7}
        color={isLight ? "#fffdf9" : "#f6f8fb"}
      />
      <directionalLight
        position={[-2.6, 3.0, -3.2]}
        intensity={isLight ? 1.05 : 1.45}
        color={isLight ? "#dbe6f2" : "#a8c6ea"}
      />
      <directionalLight
        position={[0.4, 1.4, -3.6]}
        intensity={isLight ? 0.55 : 0.85}
        color={isLight ? "#f5e9dc" : "#e59e58"}
      />

      {/* Studio floor plane grounded cleanly below active feet / proof stage */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, stageFloorY, 0]}
        receiveShadow={false}
        raycast={NOOP_RAYCAST}
      >
        <planeGeometry args={[14, 14]} />
        <meshStandardMaterial color={floorHex} roughness={0.92} metalness={isLight ? 0.02 : 0.08} />
      </mesh>

      {/* Soft grounded studio contact shadow under active chassis */}
      {shadowTex ? (
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, stageFloorY + 0.0008, 0]}
          raycast={NOOP_RAYCAST}
        >
          <planeGeometry args={[0.72, 0.72]} />
          <meshBasicMaterial
            map={shadowTex}
            transparent
            opacity={isLight ? 0.68 : 0.9}
            depthWrite={false}
          />
        </mesh>
      ) : null}

      {/* Recessed datum stage plinth shown when rendering bare ProofScene without exterior shell */}
      <mesh
        name="studio-datum-plinth"
        position={[0, 0.0025, 0]}
        visible={!exteriorRendered}
        raycast={NOOP_RAYCAST}
      >
        <boxGeometry args={[0.48, 0.005, 0.48]} />
        <meshStandardMaterial color={plinthHex} roughness={0.78} metalness={isLight ? 0.06 : 0.22} />
      </mesh>

      {/* Technical reference grid & chassis_world [0, 0, 0] crosshairs */}
      <primitive object={gridHelper} />
      <lineSegments geometry={crosshairGeometry} material={crosshairMaterial} />
      <lineSegments geometry={axisXGeo} material={accentMaterial} />
      <lineSegments geometry={axisZGeo} material={accentMaterial} />
    </>
  );
}

/**
 * Lazy-loaded Three.js / React Three Fiber 3D Studio canvas foundation.
 *
 * Uses `frameloop="demand"` and bounded `dpr={[1, 1.5]}` to eliminate idle GPU
 * spinning while providing reliable WebGL lifecycle management and disposal.
 */
export default function StudioFoundationCanvas({
  onContextLost,
  onContextRestored,
  onReady,
  proof = null,
  build = null,
  panelMode = "tempered_glass",
  activeShot = "overview",
  shotRevision = 0,
  presentationMode = "cutaway",
  selectedRuleId = null,
  onSelectRule,
  studioTheme = "light",
  explodeFactor = 0,
  highlightedSlot = null,
  rgbPresetId = "amber",
  autoRotate = false,
}: StudioFoundationCanvasProps) {
  const cleanupRef = useRef<(() => void) | null>(null);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const isLostRef = useRef(false);
  const callbacksRef = useRef({ onContextLost, onContextRestored });
  callbacksRef.current = { onContextLost, onContextRestored };
  const [formaLoaded, setFormaLoaded] = useState(false);
  const [isInView, setIsInView] = useState(true);
  const [isCompactViewport, setIsCompactViewport] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth < 768 : false,
  );

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const onResize = () => setIsCompactViewport(window.innerWidth < 768);
    window.addEventListener("resize", onResize, { passive: true });
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return undefined;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]) setIsInView(entries[0].isIntersecting);
      },
      { threshold: 0.05 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const activeCaseId = build?.case ?? proof?.partIds.caseId ?? null;
  const canUseForma = Boolean(build && hasFormaCaseModel(activeCaseId) && presentationMode !== "proof_only");

  useEffect(() => {
    if (!canUseForma) {
      setFormaLoaded(false);
    }
  }, [canUseForma, activeCaseId]);

  useEffect(() => {
    return () => {
      isLostRef.current = false;
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, []);

  const hasCloseSubject = Boolean(proof?.gpuAssembly || hasFormaCaseModel(activeCaseId));
  const initialPreset = resolveInitialPreset(hasCloseSubject, activeShot, activeCaseId);
  const exteriorState = resolveExteriorRenderState(proof, panelMode, presentationMode);
  const showProofOverlay = Boolean(
    proof &&
      (!formaLoaded ||
        presentationMode === "proof_only" ||
        selectedRuleId != null),
  );

  return (
    <div ref={hostRef} className="relative h-full w-full">
      <Canvas
        frameloop="demand"
        dpr={isCompactViewport ? [1, 1.35] : [1, 2]}
        shadows={false}
      camera={{
        position: [...initialPreset.position],
        fov: 36,
        near: 0.02,
        far: 30,
      }}
      gl={{
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
        preserveDrawingBuffer: false,
      }}
      onCreated={({ gl }) => {
        cleanupRef.current?.();
        isLostRef.current = false;
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;

        const domElement = gl.domElement;
        const handleContextLost = (event: Event) => {
          event.preventDefault();
          if (isLostRef.current) {
            return;
          }
          isLostRef.current = true;
          callbacksRef.current.onContextLost();
        };
        const handleContextRestored = () => {
          if (!isLostRef.current) {
            return;
          }
          isLostRef.current = false;
          callbacksRef.current.onContextRestored();
        };

        domElement.addEventListener("webglcontextlost", handleContextLost, false);
        domElement.addEventListener("webglcontextrestored", handleContextRestored, false);

        cleanupRef.current = () => {
          domElement.removeEventListener("webglcontextlost", handleContextLost, false);
          domElement.removeEventListener("webglcontextrestored", handleContextRestored, false);
        };
      }}
    >
      <StudioEnvironment
        onReady={onReady}
        activeShot={activeShot}
        shotRevision={shotRevision}
        hasCloseSubject={hasCloseSubject}
        activeCaseId={activeCaseId}
        exteriorRendered={exteriorState.shouldRender || formaLoaded}
        studioTheme={studioTheme}
        autoRotate={autoRotate && isInView}
      />
      {canUseForma && build && activeCaseId ? (
        <FormaAssembly3D
          caseId={activeCaseId}
          build={build}
          panelMode={panelMode}
          presentationMode={presentationMode}
          explodeFactor={explodeFactor}
          highlightedSlot={highlightedSlot}
          rgbPresetId={rgbPresetId}
          onLoadedChange={setFormaLoaded}
        />
      ) : null}
      {!formaLoaded && exteriorState.shouldRender ? (
        <group name="nr200p-visual-exterior-layer">
          <Nr200pExterior
            panelMode={exteriorState.panelMode}
            position={NR200P_EXTERIOR_STAGE_POSITION}
            showPrimarySidePanel={exteriorState.showPrimarySidePanel}
            primaryPanelOpacity={exteriorState.primaryPanelOpacity}
            oppositePanelOpacity={exteriorState.oppositePanelOpacity}
          />
        </group>
      ) : !formaLoaded && hasUniversalCaseExterior(proof?.partIds.caseId) ? (
        <UniversalCaseExterior3D
          caseId={proof!.partIds.caseId!}
          presentationMode={presentationMode}
        />
      ) : null}
      {showProofOverlay && proof ? (
        <ProofScene
          proof={proof}
          selectedRuleId={selectedRuleId}
          onSelectRule={onSelectRule}
        />
      ) : null}
      </Canvas>
    </div>
  );
}
