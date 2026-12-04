import { useEffect, useMemo, useRef } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import type { CaseProofModel } from "./caseProof";
import { ProofScene } from "./ProofScene";

export interface StudioFoundationCanvasProps {
  onContextLost: () => void;
  onContextRestored: () => void;
  onReady?: () => void;
  /** Optional M5.4 engine-backed proof model; omitted in bare studio mode. */
  proof?: CaseProofModel | null;
  selectedRuleId?: string | null;
  onSelectRule?: (ruleId: string) => void;
}

/**
 * Calibrated studio lighting, PMREM environment, demand-driven orbit controls,
 * dark architectural graphite floor, grid, and origin datum marker.
 *
 * Intentionally contains zero PC hardware geometry (M5.1 Foundation only).
 */
function StudioEnvironment({ onReady }: { onReady?: () => void }) {
  const { gl, scene, camera, invalidate } = useThree();
  const controlsRef = useRef<OrbitControls | null>(null);

  // Subtle calibrated RoomEnvironment reflection probe for graphite/anodized surfaces.
  useEffect(() => {
    const pmremGenerator = new THREE.PMREMGenerator(gl);
    pmremGenerator.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);

    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.35;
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

  // Demand-driven OrbitControls (zero idle frame polling).
  useEffect(() => {
    const controls = new OrbitControls(camera, gl.domElement);
    controls.enableDamping = false;
    controls.enablePan = true;
    controls.minDistance = 0.45;
    controls.maxDistance = 6.5;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.minPolarAngle = 0.18;
    controls.target.set(0, 0.08, 0);
    controls.update();

    const handleChange = () => {
      invalidate();
    };
    controls.addEventListener("change", handleChange);
    controlsRef.current = controls;

    return () => {
      controls.removeEventListener("change", handleChange);
      controls.dispose();
      controlsRef.current = null;
    };
  }, [camera, gl, invalidate]);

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

      {/* Three-point architectural lighting rig */}
      <hemisphereLight args={["#d8e0ea", "#0d1014", 0.5]} />
      <directionalLight position={[3.2, 4.8, 2.6]} intensity={1.35} color="#f5f7fa" />
      <directionalLight position={[-3.0, 2.2, -2.4]} intensity={0.55} color="#8ca8c7" />

      {/* Studio floor plane */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow={false}>
        <planeGeometry args={[14, 14]} />
        <meshStandardMaterial color="#0f1114" roughness={0.92} metalness={0.08} />
      </mesh>

      {/* Recessed datum stage plinth (pure reference datum, non-hardware) */}
      <mesh position={[0, 0.0025, 0]}>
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
  selectedRuleId = null,
  onSelectRule,
}: StudioFoundationCanvasProps) {
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, []);

  return (
    <Canvas
      frameloop="demand"
      dpr={[1, 1.5]}
      shadows={false}
      camera={{
        position: proof?.gpuAssembly ? [0.58, 0.40, 0.64] : [2.1, 1.45, 2.25],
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
      onCreated={({ gl, invalidate }) => {
        cleanupRef.current?.();
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;

        const domElement = gl.domElement;
        const handleContextLost = (event: Event) => {
          event.preventDefault();
          onContextLost();
        };
        const handleContextRestored = () => {
          onContextRestored();
          invalidate();
        };

        domElement.addEventListener("webglcontextlost", handleContextLost, false);
        domElement.addEventListener("webglcontextrestored", handleContextRestored, false);

        cleanupRef.current = () => {
          domElement.removeEventListener("webglcontextlost", handleContextLost, false);
          domElement.removeEventListener("webglcontextrestored", handleContextRestored, false);
        };
      }}
    >
      <StudioEnvironment onReady={onReady} />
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
