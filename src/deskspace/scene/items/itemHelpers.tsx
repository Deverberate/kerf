import { useEffect, useMemo, type Ref } from "react";
import * as THREE from "three";

import type { DeskItem, SurfaceFinishStyle } from "../../core/types";
import { getContactShadowTexture, getLidMarkTexture } from "../proceduralTextures";
import { getRoundedBoxGeometry } from "../roundedBoxCache";

export const CM_TO_M = 0.01;

export function finishProps(style: SurfaceFinishStyle | undefined, baseRough = 0.35, baseMetal = 0.4) {
  if (style === "gloss") return { roughness: 0.14, metalness: 0.25, clearcoat: 0.9 };
  if (style === "soft_touch") return { roughness: 0.72, metalness: 0.06, clearcoat: 0.05 };
  return { roughness: baseRough, metalness: baseMetal, clearcoat: 0.22 };
}

export function MarkPlane({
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
      renderOrder={3}
    >
      <planeGeometry args={[size, size]} />
      <meshBasicMaterial
        map={tex}
        transparent
        opacity={opacity}
        depthWrite={false}
        side={THREE.DoubleSide}
        polygonOffset
        polygonOffsetFactor={-2}
      />
    </mesh>
  );
}

export function ContactShadowPlane({ w, d, opacity = 0.78 }: { w: number; d: number; opacity?: number }) {
  const shadowTex = useMemo(() => getContactShadowTexture(), []);
  return (
    <mesh position={[0, 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]} userData={{ skipToon: true }}>
      <planeGeometry args={[w * 1.18, d * 1.18]} />
      <meshBasicMaterial map={shadowTex} transparent opacity={opacity} depthWrite={false} />
    </mesh>
  );
}

/**
 * Detailed 2.4 GHz USB wireless receiver dongle (plugged into +Y in local space).
 */
export function WirelessDongle({
  position,
  rotation = [0, 0, 0],
  accentColor = "#38bdf8",
  bodyColor = "#1b2029",
}: {
  position: [number, number, number];
  rotation?: [number, number, number];
  accentColor?: string;
  bodyColor?: string;
}) {
  const bodyGeo = useMemo(() => getRoundedBoxGeometry(0.013, 0.015, 0.0065, 0.0015, 2), []);

  return (
    <group position={position} rotation={rotation}>
      {/* Port collar / bezel */}
      <mesh position={[0, 0.0008, 0]} userData={{ skipOutline: true }}>
        <boxGeometry args={[0.014, 0.0016, 0.0075]} />
        <meshStandardMaterial color="#0b0e14" roughness={0.65} metalness={0.35} />
      </mesh>
      {/* Brushed metal USB-A plug shroud */}
      <mesh position={[0, 0.0045, 0]} castShadow userData={{ skipOutline: true }}>
        <boxGeometry args={[0.0115, 0.0075, 0.005]} />
        <meshPhysicalMaterial color="#b9c2cf" metalness={0.88} roughness={0.22} clearcoat={0.25} />
      </mesh>
      {/* Inner USB tongue recess */}
      <mesh position={[0, 0.0045, 0]} userData={{ skipOutline: true }}>
        <boxGeometry args={[0.009, 0.0078, 0.002]} />
        <meshStandardMaterial color="#11161e" roughness={0.6} />
      </mesh>
      {/* Matte receiver housing */}
      <mesh position={[0, 0.0155, 0]} geometry={bodyGeo} castShadow userData={{ skipOutline: true }}>
        <meshPhysicalMaterial color={bodyColor} roughness={0.42} metalness={0.22} clearcoat={0.18} />
      </mesh>
      {/* Anodized accent collar band */}
      <mesh position={[0, 0.0092, 0]} userData={{ skipOutline: true }}>
        <boxGeometry args={[0.0134, 0.002, 0.0068]} />
        <meshStandardMaterial color={accentColor} roughness={0.32} metalness={0.55} />
      </mesh>
      {/* Tactile grip ridges on front/back */}
      {([-1, 1] as const).map((side) =>
        [0.0135, 0.016, 0.0185].map((ry, idx) => (
          <mesh
            key={`${side}-${idx}`}
            position={[0, ry, side * 0.0034]}
            userData={{ skipOutline: true }}
          >
            <boxGeometry args={[0.009, 0.0008, 0.0006]} />
            <meshStandardMaterial color="#2e3645" roughness={0.5} metalness={0.25} />
          </mesh>
        )),
      )}
      {/* Tiny status LED at tip */}
      <mesh position={[0, 0.0232, 0]} userData={{ skipToon: true, skipOutline: true }}>
        <boxGeometry args={[0.004, 0.0009, 0.002]} />
        <meshStandardMaterial
          color={accentColor}
          emissive={accentColor}
          emissiveIntensity={1.6}
          roughness={0.2}
        />
      </mesh>
    </group>
  );
}

/**
 * Surface-clipped additive glow plane that adapts to desk bounds so RGB and
 * screen lighting never float off the edge of the desk into mid-air.
 */
export function SurfaceGlowPlane({
  glowTex,
  color,
  opacity,
  size,
  localOffset = [0, 0],
  localY = 0.002,
  itemXCm = 0,
  itemZCm = 0,
  itemRotDeg = 0,
  deskWidthCm = 160,
  deskDepthCm = 80,
  clipToDesk = true,
  materialRef,
}: {
  glowTex: THREE.Texture;
  color: string;
  opacity: number;
  size: [number, number];
  localOffset?: [number, number];
  localY?: number;
  itemXCm?: number;
  itemZCm?: number;
  itemRotDeg?: number;
  deskWidthCm?: number;
  deskDepthCm?: number;
  clipToDesk?: boolean;
  materialRef?: Ref<THREE.MeshBasicMaterial>;
}) {
  const rotY = (-itemRotDeg * Math.PI) / 180;
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const [lx, lz] = localOffset;
  const [gw, gd] = size;

  const itemX = itemXCm * CM_TO_M;
  const itemZ = itemZCm * CM_TO_M;

  // Center of the glow in desk-local coordinates
  const cx = itemX + lx * cos + lz * sin;
  const cz = itemZ - lx * sin + lz * cos;

  // Effective axis-aligned half-extents in desk-local space
  const halfW = (Math.abs(gw * cos) + Math.abs(gd * sin)) * 0.5;
  const halfD = (Math.abs(gw * sin) + Math.abs(gd * cos)) * 0.5;

  const deskHalfW = deskWidthCm * CM_TO_M * 0.5;
  const deskHalfD = deskDepthCm * CM_TO_M * 0.5;

  const cMinX = clipToDesk ? Math.max(cx - halfW, -deskHalfW) : cx - halfW;
  const cMaxX = clipToDesk ? Math.min(cx + halfW, deskHalfW) : cx + halfW;
  const cMinZ = clipToDesk ? Math.max(cz - halfD, -deskHalfD) : cz - halfD;
  const cMaxZ = clipToDesk ? Math.min(cz + halfD, deskHalfD) : cz + halfD;

  const clippedW = cMaxX - cMinX;
  const clippedD = cMaxZ - cMinZ;
  const valid = clippedW > 0.008 && clippedD > 0.008;

  const u0 = valid ? (cMinX - (cx - halfW)) / Math.max(0.0001, 2 * halfW) : 0;
  const u1 = valid ? (cMaxX - (cx - halfW)) / Math.max(0.0001, 2 * halfW) : 1;
  const v0 = valid ? 1 - (cMaxZ - (cz - halfD)) / Math.max(0.0001, 2 * halfD) : 0;
  const v1 = valid ? 1 - (cMinZ - (cz - halfD)) / Math.max(0.0001, 2 * halfD) : 1;

  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(Math.max(0.01, clippedW), Math.max(0.01, clippedD));
    const uv = g.attributes.uv;
    if (uv) {
      uv.setXY(0, u0, v1);
      uv.setXY(1, u1, v1);
      uv.setXY(2, u0, v0);
      uv.setXY(3, u1, v0);
      uv.needsUpdate = true;
    }
    return g;
  }, [clippedW, clippedD, u0, u1, v0, v1]);

  useEffect(() => () => geo.dispose(), [geo]);

  if (!valid) return null;

  const clippedCx = (cMinX + cMaxX) * 0.5;
  const clippedCz = (cMinZ + cMaxZ) * 0.5;

  return (
    <group rotation={[0, -rotY, 0]}>
      <mesh
        position={[clippedCx - itemX, localY, clippedCz - itemZ]}
        rotation={[-Math.PI / 2, 0, 0]}
        geometry={geo}
        userData={{ skipToon: true, skipOutline: true }}
      >
        <meshBasicMaterial
          ref={materialRef}
          map={glowTex}
          color={color}
          transparent
          opacity={opacity}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}
