import { useEffect, useMemo } from "react";
import { useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";

import type { Axis } from "@/core/generated/Axis";

import type {
  CaseProofModel,
  GpuOverhangSlab3D,
  ProofBox3D,
  ProofLimitPlane,
  SpatialRuleProof,
  SupportedSpatialRuleId,
  Vec3,
} from "./caseProof";

/**
 * M5.4a — Engine-Backed 3D Proof Visualization.
 *
 * Pure visual projection of `CaseProofModel` (`caseProof.ts`) onto local
 * calibrated datum coordinates:
 * - Zero compatibility decisions or invented coordinates.
 * - GPU envelope, measured GPU volume, limit planes, and independent breach
 *   slabs use exact local GPU datum positions/sizes in metres.
 * - Cooler (`cooler_height`, Y) and PSU (`psu_length`, Z) remain strict 1D
 *   datum gauges rather than fabricated 3D hardware boxes.
 * - Missing, disputed, stale, or insufficient evidence produces no geometry.
 */

export const MAX_CLICK_DRAG_PX = 4;

/**
 * Guards against selecting a 3D proof element at the end of an OrbitControls
 * drag gesture. R3F computes pointer travel `event.delta` in CSS pixels between
 * pointerdown and click without suppressing hits.
 */
export function isDragInteraction(delta: number | undefined): boolean {
  return typeof delta === "number" && Number.isFinite(delta) && delta > MAX_CLICK_DRAG_PX;
}

export const PROOF_PALETTE = {
  envelope: "#e58f3c",
  breach: "#eb7366",
  pass: "#5ec79a",
  warn: "#e0b354",
  partBody: "#171b20",
  partEdge: "#838f9c",
  gaugeRail: "#5e6975",
} as const;

const PLINTH_TOP_Y_M = 0.005;
const COOLER_RAIL_X_M = -0.18;
const PSU_RAIL_X_M = 0.18;

export interface LimitPlaneVisual {
  ruleId: "gpu_length" | "gpu_height" | "gpu_thickness";
  axis: Axis;
  positionM: Vec3;
  rotationEuler: Vec3;
  size2DM: [number, number];
  exceeds: boolean;
}

export interface OverhangVisual {
  ruleId: "gpu_length" | "gpu_height" | "gpu_thickness";
  axis: Axis;
  excessMm: number;
  box: ProofBox3D;
}

export interface DatumGauge1DVisual {
  ruleId: "cooler_height" | "psu_length";
  axis: "y" | "z";
  originM: Vec3;
  actualEndM: Vec3;
  limitTickStartM: Vec3;
  limitTickEndM: Vec3;
  breachSegment: { startM: Vec3; endM: Vec3 } | null;
  exceeds: boolean;
  actualMm: number;
  limitMm: number;
  deltaMm: number;
}

export interface ProofVisualSceneDescriptor {
  hasGpuAssembly: boolean;
  gpuDatumOriginM: Vec3;
  gpuBox: ProofBox3D | null;
  clearanceEnvelopeBox: ProofBox3D | null;
  limitPlanes: LimitPlaneVisual[];
  overhangs: OverhangVisual[];
  gauges1D: DatumGauge1DVisual[];
}

function buildLimitPlaneVisual(
  ruleId: "gpu_length" | "gpu_height" | "gpu_thickness",
  plane: ProofLimitPlane,
  envSize: Vec3,
  exceeds: boolean,
): LimitPlaneVisual {
  const [envW, envH, envD] = envSize;
  switch (plane.axis) {
    case "x":
      return {
        ruleId,
        axis: "x",
        positionM: [plane.offsetM, envH / 2, envD / 2],
        rotationEuler: [0, Math.PI / 2, 0],
        size2DM: [envD, envH],
        exceeds,
      };
    case "y":
      return {
        ruleId,
        axis: "y",
        positionM: [envW / 2, plane.offsetM, envD / 2],
        rotationEuler: [-Math.PI / 2, 0, 0],
        size2DM: [envW, envD],
        exceeds,
      };
    case "z":
      return {
        ruleId,
        axis: "z",
        positionM: [envW / 2, envH / 2, plane.offsetM],
        rotationEuler: [0, 0, 0],
        size2DM: [envW, envH],
        exceeds,
      };
  }
}

function build1DGaugeVisual(finding: SpatialRuleProof): DatumGauge1DVisual | null {
  if (finding.ruleId !== "cooler_height" && finding.ruleId !== "psu_length") {
    return null;
  }

  const actualM = finding.actualMm * 0.001;
  const limitM = finding.limitMm * 0.001;

  if (finding.ruleId === "cooler_height" && finding.axis === "y") {
    const x = COOLER_RAIL_X_M;
    return {
      ruleId: "cooler_height",
      axis: "y",
      originM: [x, PLINTH_TOP_Y_M, 0],
      actualEndM: [x, PLINTH_TOP_Y_M + actualM, 0],
      limitTickStartM: [x - 0.018, PLINTH_TOP_Y_M + limitM, 0],
      limitTickEndM: [x + 0.018, PLINTH_TOP_Y_M + limitM, 0],
      breachSegment: finding.breach
        ? {
            startM: [x, PLINTH_TOP_Y_M + finding.breach.startM, 0],
            endM: [x, PLINTH_TOP_Y_M + finding.breach.endM, 0],
          }
        : null,
      exceeds: finding.exceeds,
      actualMm: finding.actualMm,
      limitMm: finding.limitMm,
      deltaMm: finding.deltaMm,
    };
  }

  if (finding.ruleId === "psu_length" && finding.axis === "z") {
    const x = PSU_RAIL_X_M;
    const y = PLINTH_TOP_Y_M + 0.004;
    const zStart = -limitM / 2;
    return {
      ruleId: "psu_length",
      axis: "z",
      originM: [x, y, zStart],
      actualEndM: [x, y, zStart + actualM],
      limitTickStartM: [x - 0.018, y, zStart + limitM],
      limitTickEndM: [x + 0.018, y, zStart + limitM],
      breachSegment: finding.breach
        ? {
            startM: [x, y, zStart + finding.breach.startM],
            endM: [x, y, zStart + finding.breach.endM],
          }
        : null,
      exceeds: finding.exceeds,
      actualMm: finding.actualMm,
      limitMm: finding.limitMm,
      deltaMm: finding.deltaMm,
    };
  }

  return null;
}

/**
 * Derives exact stage visuals strictly from `CaseProofModel`.
 * Exposed as a pure helper so axis mapping, bounds, and absent-evidence
 * suppression can be verified cleanly outside WebGL.
 */
export function deriveProofVisuals(
  proof: CaseProofModel | null | undefined,
): ProofVisualSceneDescriptor {
  if (!proof || proof.verdict === null) {
    return {
      hasGpuAssembly: false,
      gpuDatumOriginM: [0, PLINTH_TOP_Y_M, 0],
      gpuBox: null,
      clearanceEnvelopeBox: null,
      limitPlanes: [],
      overhangs: [],
      gauges1D: [],
    };
  }

  const assembly = proof.gpuAssembly;
  let gpuDatumOriginM: Vec3 = [0, PLINTH_TOP_Y_M, 0];
  let limitPlanes: LimitPlaneVisual[] = [];
  let overhangs: OverhangVisual[] = [];

  if (assembly) {
    const [envW, , envD] = assembly.clearanceEnvelopeBox.sizeM;
    // Frame the local GPU bay datum comfortably over the studio plinth without
    // inventing NR200P chassis coordinates.
    gpuDatumOriginM = [-envW / 2, PLINTH_TOP_Y_M, -envD / 2];

    const findingByRule = new Map<SupportedSpatialRuleId, SpatialRuleProof>(
      proof.spatialFindings.map((f) => [f.ruleId, f]),
    );

    limitPlanes = [
      buildLimitPlaneVisual(
        "gpu_thickness",
        assembly.limitPlanes.x,
        assembly.clearanceEnvelopeBox.sizeM,
        Boolean(findingByRule.get("gpu_thickness")?.exceeds),
      ),
      buildLimitPlaneVisual(
        "gpu_height",
        assembly.limitPlanes.y,
        assembly.clearanceEnvelopeBox.sizeM,
        Boolean(findingByRule.get("gpu_height")?.exceeds),
      ),
      buildLimitPlaneVisual(
        "gpu_length",
        assembly.limitPlanes.z,
        assembly.clearanceEnvelopeBox.sizeM,
        Boolean(findingByRule.get("gpu_length")?.exceeds),
      ),
    ];

    overhangs = assembly.overhangs.map((slab: GpuOverhangSlab3D) => ({
      ruleId: slab.ruleId,
      axis: slab.axis,
      excessMm: slab.excessMm,
      box: slab.box,
    }));
  }

  const gauges1D = proof.spatialFindings
    .map((finding) => build1DGaugeVisual(finding))
    .filter((gauge): gauge is DatumGauge1DVisual => gauge !== null);

  return {
    hasGpuAssembly: Boolean(assembly),
    gpuDatumOriginM,
    gpuBox: assembly ? assembly.gpuBox : null,
    clearanceEnvelopeBox: assembly ? assembly.clearanceEnvelopeBox : null,
    limitPlanes,
    overhangs,
    gauges1D,
  };
}

/** Builds an `EdgesGeometry` and immediately disposes the temporary `BoxGeometry`. */
export function createBoxEdgesGeometry(size: Vec3): THREE.EdgesGeometry {
  const box = new THREE.BoxGeometry(size[0], size[1], size[2]);
  const edges = new THREE.EdgesGeometry(box);
  box.dispose();
  return edges;
}

function BoxOutlineMesh({
  size,
  position,
  color,
  opacity = 1,
}: {
  size: Vec3;
  position: Vec3;
  color: string;
  opacity?: number;
}) {
  const geometry = useMemo(
    () => createBoxEdgesGeometry(size),
    // Primitive dimensions stabilize memo across parent re-renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [size[0], size[1], size[2]],
  );

  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <lineSegments position={position} geometry={geometry} raycast={() => null}>
      <lineBasicMaterial
        color={color}
        transparent={opacity < 1}
        opacity={opacity}
        depthWrite={false}
      />
    </lineSegments>
  );
}

function DatumGauge1DPrimitive({
  gauge,
  selected,
  onSelect,
}: {
  gauge: DatumGauge1DVisual;
  selected: boolean;
  onSelect?: (ruleId: string) => void;
}) {
  const { railGeo, tickGeo, breachGeo } = useMemo(() => {
    const rail = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(...gauge.originM),
      new THREE.Vector3(...gauge.actualEndM),
    ]);
    const tick = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(...gauge.limitTickStartM),
      new THREE.Vector3(...gauge.limitTickEndM),
    ]);
    const breach = gauge.breachSegment
      ? new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(...gauge.breachSegment.startM),
          new THREE.Vector3(...gauge.breachSegment.endM),
        ])
      : null;

    return { railGeo: rail, tickGeo: tick, breachGeo: breach };
  }, [gauge]);

  useEffect(() => {
    return () => {
      railGeo.dispose();
      tickGeo.dispose();
      breachGeo?.dispose();
    };
  }, [railGeo, tickGeo, breachGeo]);

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    if (isDragInteraction(event.delta)) {
      return;
    }
    event.stopPropagation();
    onSelect?.(gauge.ruleId);
  };

  const markerColor = gauge.exceeds ? PROOF_PALETTE.breach : PROOF_PALETTE.pass;
  const tickColor = selected ? "#edf1f5" : PROOF_PALETTE.envelope;

  return (
    <group name={`datum-gauge-${gauge.ruleId}`} onClick={handleClick}>
      <lineSegments geometry={railGeo}>
        <lineBasicMaterial color={selected ? "#edf1f5" : markerColor} />
      </lineSegments>
      <lineSegments geometry={tickGeo}>
        <lineBasicMaterial color={tickColor} />
      </lineSegments>
      {breachGeo ? (
        <lineSegments geometry={breachGeo}>
          <lineBasicMaterial color={PROOF_PALETTE.breach} />
        </lineSegments>
      ) : null}
      <mesh position={gauge.actualEndM}>
        <boxGeometry args={[0.012, 0.012, 0.012]} />
        <meshBasicMaterial color={markerColor} />
      </mesh>
    </group>
  );
}

export interface ProofSceneProps {
  proof: CaseProofModel | null;
  selectedRuleId?: string | null;
  onSelectRule?: (ruleId: string) => void;
}

/**
 * Renders verified 3D GPU clearance proofs and 1D datum gauges inside the lazy
 * Studio Canvas while keeping compatibility authority strictly in Rust.
 */
export function ProofScene({
  proof,
  selectedRuleId = null,
  onSelectRule,
}: ProofSceneProps) {
  const { invalidate, raycaster } = useThree();
  const scene = useMemo(() => deriveProofVisuals(proof), [proof]);

  // Calibrate Three.js line picking from default 1.0 m down to 15 mm for millimetre-scale proofs.
  useEffect(() => {
    const lineParams = raycaster?.params?.Line;
    if (!lineParams) return undefined;
    const prevThreshold = lineParams.threshold;
    lineParams.threshold = 0.015;
    return () => {
      lineParams.threshold = prevThreshold;
    };
  }, [raycaster]);

  // Demand-driven render update whenever proof or active rule selection changes.
  useEffect(() => {
    invalidate();
  }, [scene, selectedRuleId, invalidate]);

  const selectRule = (ruleId: string) => (event: ThreeEvent<MouseEvent>) => {
    if (isDragInteraction(event.delta)) {
      return;
    }
    event.stopPropagation();
    onSelectRule?.(ruleId);
  };

  return (
    <group name="engine-proof-stage">
      {scene.hasGpuAssembly && scene.gpuBox && scene.clearanceEnvelopeBox ? (
        <group name="gpu-datum-bay" position={scene.gpuDatumOriginM}>
          {/* Documented GPU clearance envelope wireframe */}
          <BoxOutlineMesh
            size={scene.clearanceEnvelopeBox.sizeM}
            position={scene.clearanceEnvelopeBox.centerM}
            color={PROOF_PALETTE.envelope}
            opacity={0.92}
          />

          {/* Measured component volume (pushed slightly back in depth buffer via polygonOffset so coplanar limits/overhangs render cleanly without z-fighting or changing coordinates) */}
          <mesh
            name="gpu-measured-volume"
            position={scene.gpuBox.centerM}
            renderOrder={1}
          >
            <boxGeometry args={scene.gpuBox.sizeM} />
            <meshStandardMaterial
              color={PROOF_PALETTE.partBody}
              roughness={0.44}
              metalness={0.52}
              polygonOffset
              polygonOffsetFactor={2}
              polygonOffsetUnits={2}
            />
          </mesh>
          <BoxOutlineMesh
            size={scene.gpuBox.sizeM}
            position={scene.gpuBox.centerM}
            color={PROOF_PALETTE.partEdge}
            opacity={0.65}
          />

          {/* Modeled limit planes along X, Y, Z */}
          {scene.limitPlanes.map((plane) => {
            const isSelected = selectedRuleId === plane.ruleId;
            return (
              <mesh
                key={plane.ruleId}
                name={`limit-plane-${plane.ruleId}`}
                position={plane.positionM}
                rotation={plane.rotationEuler}
                renderOrder={2}
                onClick={selectRule(plane.ruleId)}
              >
                <planeGeometry args={plane.size2DM} />
                <meshBasicMaterial
                  color={plane.exceeds ? PROOF_PALETTE.envelope : PROOF_PALETTE.pass}
                  transparent
                  opacity={isSelected ? 0.24 : plane.exceeds ? 0.14 : 0.05}
                  side={THREE.DoubleSide}
                  depthWrite={false}
                  polygonOffset
                  polygonOffsetFactor={-1}
                  polygonOffsetUnits={-1}
                />
              </mesh>
            );
          })}

          {/* Independent clearance-limit breach slabs (not confirmed physical collisions) */}
          {scene.overhangs.map((overhang, index) => {
            const isSelected = selectedRuleId === overhang.ruleId;
            const depthPull = -2 - index * 2;
            return (
              <group key={overhang.ruleId} name={`limit-breach-${overhang.ruleId}`}>
                <mesh
                  position={overhang.box.centerM}
                  renderOrder={3 + index}
                  onClick={selectRule(overhang.ruleId)}
                >
                  <boxGeometry args={overhang.box.sizeM} />
                  <meshBasicMaterial
                    color={PROOF_PALETTE.breach}
                    transparent
                    opacity={isSelected ? 0.56 : 0.34}
                    side={THREE.FrontSide}
                    depthWrite={false}
                    polygonOffset
                    polygonOffsetFactor={depthPull}
                    polygonOffsetUnits={depthPull}
                  />
                </mesh>
                <BoxOutlineMesh
                  size={overhang.box.sizeM}
                  position={overhang.box.centerM}
                  color={isSelected ? "#edf1f5" : PROOF_PALETTE.breach}
                  opacity={isSelected ? 1 : 0.9}
                />
              </group>
            );
          })}
        </group>
      ) : null}

      {/* 1D datum gauges for Cooler height (Y) and PSU length (Z) */}
      {scene.gauges1D.map((gauge) => (
        <DatumGauge1DPrimitive
          key={gauge.ruleId}
          gauge={gauge}
          selected={selectedRuleId === gauge.ruleId}
          onSelect={onSelectRule}
        />
      ))}
    </group>
  );
}
