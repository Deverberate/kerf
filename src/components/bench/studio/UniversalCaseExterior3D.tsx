import { useMemo } from "react";
import * as THREE from "three";

import { NOOP_RAYCAST } from "./Nr200pExterior";

export interface UniversalCaseExterior3DProps {
  caseId: string;
  presentationMode: "cutaway" | "assembled" | "proof_only";
}

interface CaseShellSpec {
  widthM: number;
  heightM: number;
  depthM: number;
  bodyColor: string;
  accentColor: string;
  glassTint: string;
  glassOpacity: number;
  threeSideGlass?: boolean;
  splitHalfMesh?: boolean;
}

const CASE_SHELL_SPECS: Record<string, CaseShellSpec> = {
  // Lian Li Q58: 170 W x 250 H x 342 D mm — signature half-glass / half-mesh sandwich
  "case-lian-li-q58": {
    widthM: 0.17,
    heightM: 0.25,
    depthM: 0.342,
    bodyColor: "#1a1d22",
    accentColor: "#2d323b",
    glassTint: "#0e1217",
    glassOpacity: 0.26,
    splitHalfMesh: true,
  },
  // Lian Li A4-H2O: 140 W x 244 H x 326 D mm — compact brushed dark-aluminum 11L sandwich
  "case-lian-li-a4-h2o": {
    widthM: 0.14,
    heightM: 0.244,
    depthM: 0.326,
    bodyColor: "#242830",
    accentColor: "#3a404b",
    glassTint: "#161a20",
    glassOpacity: 0.18,
  },
  // Lian Li O11 Vision: 304 W x 464.5 H x 480 D mm — panoramic 3-sided frameless glass showcase
  "case-lian-li-o11-vision": {
    widthM: 0.304,
    heightM: 0.42,
    depthM: 0.45,
    bodyColor: "#e6e8ec",
    accentColor: "#cfd4dc",
    glassTint: "#dce6f2",
    glassOpacity: 0.2,
    threeSideGlass: true,
  },
};

export function hasUniversalCaseExterior(caseId: string | null | undefined): boolean {
  return Boolean(caseId && caseId in CASE_SHELL_SPECS);
}

/**
 * Architectural 3D cutaway exterior shells for non-NR200P catalog cases
 * (Lian Li Q58, A4-H2O, O11 Vision). Strictly visual (raycast disabled) so
 * Rust/WASM proof picking inside ProofScene is never occluded.
 */
export function UniversalCaseExterior3D({
  caseId,
  presentationMode,
}: UniversalCaseExterior3DProps) {
  const spec = CASE_SHELL_SPECS[caseId];
  const edgesGeo = useMemo(() => {
    if (!spec) return null;
    const box = new THREE.BoxGeometry(spec.widthM, spec.heightM, spec.depthM);
    const edges = new THREE.EdgesGeometry(box);
    box.dispose();
    return edges;
  }, [spec]);

  if (!spec || presentationMode === "proof_only") {
    return null;
  }

  const { widthM: w, heightM: h, depthM: d } = spec;
  const wallT = 0.006;
  const footH = 0.012;
  const isAssembled = presentationMode === "assembled";
  const sideOpacity = isAssembled ? 0.55 : spec.glassOpacity;

  return (
    <group
      name={`case-exterior-${caseId}`}
      position={[0, 0.005 + h / 2 + footH, 0]}
    >
      {/* Clean crisp architectural wireframe outline */}
      {edgesGeo ? (
        <lineSegments geometry={edgesGeo} raycast={NOOP_RAYCAST}>
          <lineBasicMaterial color={spec.accentColor} transparent opacity={0.65} />
        </lineSegments>
      ) : null}

      {/* Bottom floor plate */}
      <mesh position={[0, -h / 2 + wallT / 2, 0]} raycast={NOOP_RAYCAST}>
        <boxGeometry args={[w, wallT, d]} />
        <meshStandardMaterial color={spec.bodyColor} roughness={0.45} metalness={0.55} />
      </mesh>

      {/* Four rubber/anodized feet */}
      {[
        [-w / 2 + 0.022, -h / 2 - footH / 2, -d / 2 + 0.028],
        [w / 2 - 0.022, -h / 2 - footH / 2, -d / 2 + 0.028],
        [-w / 2 + 0.022, -h / 2 - footH / 2, d / 2 - 0.028],
        [w / 2 - 0.022, -h / 2 - footH / 2, d / 2 - 0.028],
      ].map((pos, i) => (
        <mesh key={i} position={pos as [number, number, number]} raycast={NOOP_RAYCAST}>
          <cylinderGeometry args={[0.011, 0.012, footH, 16]} />
          <meshStandardMaterial color="#121418" roughness={0.7} metalness={0.2} />
        </mesh>
      ))}

      {/* Top panel (glass on O11 Vision, ventilated anodized metal on Q58/A4-H2O) */}
      <mesh position={[0, h / 2 - wallT / 2, 0]} raycast={NOOP_RAYCAST}>
        <boxGeometry args={[w, wallT, d]} />
        {spec.threeSideGlass ? (
          <meshPhysicalMaterial
            color={spec.glassTint}
            transparent
            opacity={isAssembled ? 0.35 : 0.16}
            roughness={0.08}
            metalness={0.1}
            depthWrite={false}
          />
        ) : (
          <meshStandardMaterial color={spec.bodyColor} roughness={0.38} metalness={0.62} />
        )}
      </mesh>

      {/* Rear panel */}
      <mesh position={[0, 0, -d / 2 + wallT / 2]} raycast={NOOP_RAYCAST}>
        <boxGeometry args={[w, h - wallT * 2, wallT]} />
        <meshStandardMaterial color={spec.bodyColor} roughness={0.5} metalness={0.5} />
      </mesh>

      {/* Front panel (frameless glass on O11 Vision, brushed aluminum on Q58/A4-H2O) */}
      <mesh position={[0, 0, d / 2 - wallT / 2]} raycast={NOOP_RAYCAST}>
        <boxGeometry args={[w, h - wallT * 2, wallT]} />
        {spec.threeSideGlass ? (
          <meshPhysicalMaterial
            color={spec.glassTint}
            transparent
            opacity={isAssembled ? 0.35 : 0.16}
            roughness={0.08}
            metalness={0.1}
            depthWrite={false}
          />
        ) : (
          <meshStandardMaterial color={spec.bodyColor} roughness={0.35} metalness={0.68} />
        )}
      </mesh>

      {/* Opposite side wall (ghosted in cutaway so interior stays readable) */}
      <mesh position={[-w / 2 + wallT / 2, 0, 0]} raycast={NOOP_RAYCAST}>
        <boxGeometry args={[wallT, h - wallT * 2, d - wallT * 2]} />
        <meshStandardMaterial
          color={spec.bodyColor}
          transparent
          opacity={isAssembled ? 0.92 : 0.18}
          roughness={0.48}
          metalness={0.5}
          depthWrite={isAssembled}
        />
      </mesh>

      {/* Primary viewing side panel (split half-mesh/half-glass for Q58, glass for O11/A4-H2O) */}
      {spec.splitHalfMesh ? (
        <>
          <mesh position={[w / 2 - wallT / 2, h / 4, 0]} raycast={NOOP_RAYCAST}>
            <boxGeometry args={[wallT, h / 2 - wallT, d - wallT * 2]} />
            <meshPhysicalMaterial
              color={spec.glassTint}
              transparent
              opacity={sideOpacity}
              roughness={0.08}
              metalness={0.1}
              depthWrite={false}
            />
          </mesh>
          <mesh position={[w / 2 - wallT / 2, -h / 4, 0]} raycast={NOOP_RAYCAST}>
            <boxGeometry args={[wallT, h / 2 - wallT, d - wallT * 2]} />
            <meshStandardMaterial
              color={spec.accentColor}
              transparent
              opacity={isAssembled ? 0.88 : 0.22}
              roughness={0.55}
              metalness={0.45}
              depthWrite={false}
            />
          </mesh>
        </>
      ) : (
        <mesh position={[w / 2 - wallT / 2, 0, 0]} raycast={NOOP_RAYCAST}>
          <boxGeometry args={[wallT, h - wallT * 2, d - wallT * 2]} />
          <meshPhysicalMaterial
            color={spec.glassTint}
            transparent
            opacity={sideOpacity}
            roughness={0.08}
            metalness={0.1}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  );
}
