import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import type { PanelMode } from "@/core/generated/PanelMode";
import { useReducedMotion } from "@/lib/useReducedMotion";

import type { CameraShotId } from "../benchSpecimens";
import type { CaseProofModel, Vec3 } from "./caseProof";
import { NOOP_RAYCAST, Nr200pExterior } from "./Nr200pExterior";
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

/** Camera presets mapped cleanly from bench `CameraShotId` framing choices. */
export const CAMERA_SHOT_PRESETS: Record<CameraShotId, StudioCameraPreset> = {
  overview: {
    position: [0.64, 0.34, 0.42],
    target: [0, 0.12, 0],
  },
  gpu_bay: {
    position: [0.58, 0.24, -0.05],
    target: [0, 0.11, 0.02],
  },
  cooler_bay: {
    position: [-0.52, 0.34, 0.48],
    target: [-0.04, 0.135, 0],
  },
  psu_bay: {
    position: [0.52, 0.27, 0.38],
    target: [0.1, 0.11, 0],
  },
};

export interface StudioFoundationCanvasProps {
  onContextLost: () => void;
  onContextRestored: () => void;
  onReady?: () => void;
  /** Optional M5.4 engine-backed proof model; omitted in bare studio mode. */
  proof?: CaseProofModel | null;
  panelMode?: PanelMode;
  activeShot?: CameraShotId;
  /** Monotonic revision counter allowing reselection of the active shot to re-center camera. */
  shotRevision?: number;
  presentationMode?: StudioPresentationMode;
  selectedRuleId?: string | null;
  onSelectRule?: (ruleId: string) => void;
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

const SHOT_TRANSITION_DURATION_S = 0.36;

function resolveInitialPreset(
  hasCloseSubject: boolean,
  activeShot: CameraShotId,
): StudioCameraPreset {
  if (!hasCloseSubject && activeShot === "overview") {
    return {
      position: [1.65, 1.15, 1.75],
      target: [0, 0.08, 0],
    };
  }
  return CAMERA_SHOT_PRESETS[activeShot];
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
  exteriorRendered,
}: {
  onReady?: () => void;
  activeShot: CameraShotId;
  shotRevision: number;
  hasCloseSubject: boolean;
  exteriorRendered: boolean;
}) {
  const { gl, scene, camera, invalidate } = useThree();
  const controlsRef = useRef<OrbitControls | null>(null);
  const reducedMotion = useReducedMotion();
  const prevShotKeyRef = useRef(`${activeShot}:${shotRevision}`);
  const prevHasCloseSubjectRef = useRef(hasCloseSubject);
  const userHasMovedCameraRef = useRef(false);
  const transitionRef = useRef<CameraTransitionState | null>(null);
  const stageFloorY = exteriorRendered ? NR200P_EXTERIOR_STAGE_POSITION[1] : 0;

  // Subtle calibrated RoomEnvironment reflection probe for graphite/anodized surfaces.
  useEffect(() => {
    const pmremGenerator = new THREE.PMREMGenerator(gl);
    pmremGenerator.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);

    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.42;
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

  // Demand-driven OrbitControls (zero idle frame polling; interrupts any active shot transition on drag).
  useEffect(() => {
    const controls = new OrbitControls(camera, gl.domElement);
    controls.enableDamping = false;
    controls.enablePan = true;
    controls.minDistance = 0.42;
    controls.maxDistance = 6.5;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.minPolarAngle = 0.18;

    const initialPreset = resolveInitialPreset(hasCloseSubject, activeShot);
    camera.position.set(...initialPreset.position);
    controls.target.set(...initialPreset.target);
    controls.update();

    const handleChange = () => {
      invalidate();
    };
    const handleStart = () => {
      userHasMovedCameraRef.current = true;
      if (transitionRef.current) {
        transitionRef.current.active = false;
      }
    };
    controls.addEventListener("change", handleChange);
    controls.addEventListener("start", handleStart);
    controlsRef.current = controls;

    return () => {
      transitionRef.current = null;
      controls.removeEventListener("change", handleChange);
      controls.removeEventListener("start", handleStart);
      controls.dispose();
      controlsRef.current = null;
    };
    // Initial mount camera/controls setup; subsequent shot changes flow through the transition effect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, gl, invalidate]);

  // Move camera smoothly (or immediately under reduced motion) whenever `activeShot` or `shotRevision` changes,
  // or when late-arriving `proof` populates the scene before the user has manually moved the camera.
  useEffect(() => {
    const shotKey = `${activeShot}:${shotRevision}`;
    const shotChanged = prevShotKeyRef.current !== shotKey;
    const lateSubjectArrived = !prevHasCloseSubjectRef.current && hasCloseSubject;

    prevShotKeyRef.current = shotKey;
    prevHasCloseSubjectRef.current = hasCloseSubject;

    if (!shotChanged && (!lateSubjectArrived || userHasMovedCameraRef.current)) {
      return;
    }

    if (shotChanged) {
      userHasMovedCameraRef.current = false;
    }

    const controls = controlsRef.current;
    if (!controls) {
      return;
    }

    const preset = CAMERA_SHOT_PRESETS[activeShot];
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
  }, [activeShot, shotRevision, hasCloseSubject, reducedMotion, camera, invalidate]);

  // Advance demand-driven camera interpolation until settled, then become completely idle.
  useFrame((_, delta) => {
    const tx = transitionRef.current;
    const controls = controlsRef.current;
    if (!tx || !tx.active || !controls) {
      return;
    }

    const step = stepCameraTransition(tx.elapsed, delta, tx.duration);
    tx.elapsed = step.nextElapsed;

    camera.position.lerpVectors(tx.startPos, tx.endPos, step.easedT);
    controls.target.lerpVectors(tx.startTarget, tx.endTarget, step.easedT);
    controls.update();

    if (step.done) {
      tx.active = false;
      invalidate();
      return;
    }
    invalidate();
  });

  // Technical floor grid & calibrated chassis_world [0,0,0] axis lines with explicit cleanup.
  const { gridHelper, crosshairGeometry, crosshairMaterial, axisXGeo, axisZGeo, accentMaterial } =
    useMemo(() => {
      const grid = new THREE.GridHelper(4.0, 20, 0x2c333b, 0x1b2026);
      grid.position.y = 0.001;

      const crossPts = [
        new THREE.Vector3(-0.24, 0.006, 0),
        new THREE.Vector3(0.24, 0.006, 0),
        new THREE.Vector3(0, 0.006, -0.24),
        new THREE.Vector3(0, 0.006, 0.24),
      ];
      const crossGeo = new THREE.BufferGeometry().setFromPoints(crossPts);
      const crossMat = new THREE.LineBasicMaterial({
        color: 0x5e6975,
        transparent: true,
        opacity: 0.7,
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

      const accentMat = new THREE.LineBasicMaterial({ color: 0xe58f3c });

      return {
        gridHelper: grid,
        crosshairGeometry: crossGeo,
        crosshairMaterial: crossMat,
        axisXGeo: xGeo,
        axisZGeo: zGeo,
        accentMaterial: accentMat,
      };
    }, []);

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

  return (
    <>
      <color attach="background" args={["#0a0b0d"]} />
      <fog attach="fog" args={["#0a0b0d", 6.5, 15]} />

      {/* Three-point architectural lighting rig with restrained rear rim definition */}
      <hemisphereLight args={["#dfe7f0", "#10141a", 0.62]} />
      <directionalLight position={[3.2, 4.8, 2.6]} intensity={1.35} color="#f5f7fa" />
      <directionalLight position={[-2.6, 2.8, -3.4]} intensity={0.85} color="#9eb8d6" />

      {/* Studio floor plane grounded cleanly below active feet / proof stage */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, stageFloorY, 0]}
        receiveShadow={false}
        raycast={NOOP_RAYCAST}
      >
        <planeGeometry args={[14, 14]} />
        <meshStandardMaterial color="#0f1114" roughness={0.92} metalness={0.08} />
      </mesh>

      {/* Recessed datum stage plinth shown when rendering bare ProofScene without exterior shell */}
      <mesh
        name="studio-datum-plinth"
        position={[0, 0.0025, 0]}
        visible={!exteriorRendered}
        raycast={NOOP_RAYCAST}
      >
        <boxGeometry args={[0.48, 0.005, 0.48]} />
        <meshStandardMaterial color="#14181d" roughness={0.78} metalness={0.22} />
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
  panelMode = "tempered_glass",
  activeShot = "overview",
  shotRevision = 0,
  presentationMode = "cutaway",
  selectedRuleId = null,
  onSelectRule,
}: StudioFoundationCanvasProps) {
  const cleanupRef = useRef<(() => void) | null>(null);
  const isLostRef = useRef(false);
  const callbacksRef = useRef({ onContextLost, onContextRestored });
  callbacksRef.current = { onContextLost, onContextRestored };

  useEffect(() => {
    return () => {
      isLostRef.current = false;
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, []);

  const hasCloseSubject = Boolean(proof?.gpuAssembly || proof?.partIds.caseId === "case-cm-nr200p");
  const initialPreset = resolveInitialPreset(hasCloseSubject, activeShot);
  const exteriorState = resolveExteriorRenderState(proof, panelMode, presentationMode);

  return (
    <Canvas
      frameloop="demand"
      dpr={[1, 1.5]}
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
        exteriorRendered={exteriorState.shouldRender}
      />
      {exteriorState.shouldRender ? (
        <group name="nr200p-visual-exterior-layer">
          <Nr200pExterior
            panelMode={exteriorState.panelMode}
            position={NR200P_EXTERIOR_STAGE_POSITION}
            showPrimarySidePanel={exteriorState.showPrimarySidePanel}
            primaryPanelOpacity={exteriorState.primaryPanelOpacity}
            oppositePanelOpacity={exteriorState.oppositePanelOpacity}
          />
        </group>
      ) : null}
      {proof ? (
        <ProofScene
          proof={proof}
          selectedRuleId={selectedRuleId}
          onSelectRule={onSelectRule}
        />
      ) : null}
    </Canvas>
  );
}
