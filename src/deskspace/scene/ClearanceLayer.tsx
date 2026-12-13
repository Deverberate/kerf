import { memo } from "react";

import * as THREE from "three";

import type { ClearanceEvaluation } from "../core/clearanceMath";

const CM_TO_M = 0.01;

/**
 * Flat, floor-level clearance footprints.
 *
 * These used to be translucent wireframe boxes; at desk scale they read as
 * giant blocks floating through the room. Draw the same information as a
 * crisp edge + a whisper-thin tint on the supporting surface instead.
 */
function RectOutline({
  width,
  depth,
  color,
  opacity,
}: {
  width: number;
  depth: number;
  color: string;
  opacity: number;
}) {
  // 1.2 cm strips read as a clean drawn line without needing linewidth support.
  const edgeW = 0.012;
  const edgeH = 0.004;
  return (
    <group userData={{ skipToon: true }}>
      {(
        [
          [0, -depth / 2],
          [0, depth / 2],
          [-width / 2, 0],
          [width / 2, 0],
        ] as Array<[number, number]>
      ).map(([x, z], i) => {
        const alongX = i < 2;
        return (
          <mesh key={i} position={[x, edgeH / 2, z]}>
            <boxGeometry
              args={[
                alongX ? width : edgeW,
                edgeH,
                alongX ? edgeW : depth,
              ]}
            />
            <meshBasicMaterial
              color={color}
              transparent
              opacity={opacity}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        );
      })}
    </group>
  );
}

export const ClearanceLayer = memo(function ClearanceLayer({
  clearance,
  selectedId,
  showAll,
  pulseItemId,
  isBlueprint = false,
}: {
  clearance: ClearanceEvaluation;
  selectedId: string | null;
  showAll: boolean;
  pulseItemId?: string | null;
  isBlueprint?: boolean;
}) {
  const palette = isBlueprint
    ? { blocked: "#ff9d7a", ok: "#8be9c0", swing: "#ffd166", knee: "#8be9c0" }
    : { blocked: "#eb7366", ok: "#5ec79a", swing: "#a78bfa", knee: "#5ec79a" };

  const visibleStatuses = Object.values(clearance.items).filter(
    (st) => showAll || st.itemId === selectedId || st.itemId === pulseItemId,
  );

  const knee = clearance.kneeZone;

  return (
    <group>
      {visibleStatuses.flatMap((st) =>
        st.zones.map((z, idx) => {
          // Top headroom is reported in the HUD; a floating quad adds noise in 3D.
          if (z.kind === "top") return null;
          const isPulse = st.itemId === pulseItemId;
          const color = z.blocked ? palette.blocked : z.kind === "swing" ? palette.swing : palette.ok;
          const cx = z.centerCm[0] * CM_TO_M;
          const cz = z.centerCm[2] * CM_TO_M;
          const y = z.bottomYCm * CM_TO_M + 0.0012;
          const sx = Math.max(0.02, z.sizeCm[0] * CM_TO_M);
          const sz = Math.max(0.02, z.sizeCm[2] * CM_TO_M);
          const rotY = (-z.rotationDeg * Math.PI) / 180;
          const outlineOpacity = Math.min(1, (z.blocked ? 0.95 : 0.72) + (isPulse ? 0.05 : 0));
          const fillOpacity = (z.blocked ? 0.08 : 0.045) + (isPulse ? 0.03 : 0);

          if (z.kind === "swing") {
            const r = Math.max(0.05, z.requiredCm * CM_TO_M);
            return (
              <group key={`${st.itemId}-swing-${idx}`} position={[cx, y, cz]}>
                <mesh rotation={[-Math.PI / 2, 0, 0]} userData={{ skipToon: true }}>
                  <ringGeometry args={[Math.max(0.02, r - 0.012), r, 64]} />
                  <meshBasicMaterial
                    color={color}
                    transparent
                    opacity={Math.min(1, outlineOpacity + 0.05)}
                    side={THREE.DoubleSide}
                    depthWrite={false}
                    toneMapped={false}
                  />
                </mesh>
                <mesh rotation={[-Math.PI / 2, 0, 0]} userData={{ skipToon: true }}>
                  <circleGeometry args={[r, 64]} />
                  <meshBasicMaterial
                    color={color}
                    transparent
                    opacity={fillOpacity * 0.8}
                    side={THREE.DoubleSide}
                    depthWrite={false}
                    toneMapped={false}
                  />
                </mesh>
              </group>
            );
          }

          return (
            <group
              key={`${st.itemId}-${z.kind}-${idx}`}
              position={[cx, y, cz]}
              rotation={[0, rotY, 0]}
            >
              <mesh rotation={[-Math.PI / 2, 0, 0]} userData={{ skipToon: true }}>
                <planeGeometry args={[sx, sz]} />
                <meshBasicMaterial
                  color={color}
                  transparent
                  opacity={fillOpacity}
                  side={THREE.DoubleSide}
                  depthWrite={false}
                  toneMapped={false}
                />
              </mesh>
              <RectOutline width={sx} depth={sz} color={color} opacity={outlineOpacity} />
            </group>
          );
        }),
      )}

      {/* Under-desk knee bay: flat plan outline, never a box. */}
      {showAll && knee.widthCm >= 12 && (
        <group
          position={[
            knee.centerXCm * CM_TO_M,
            0.0015,
            knee.centerZCm * CM_TO_M,
          ]}
        >
          <mesh rotation={[-Math.PI / 2, 0, 0]} userData={{ skipToon: true }}>
            <planeGeometry
              args={[knee.widthCm * CM_TO_M, knee.depthCm * CM_TO_M]}
            />
            <meshBasicMaterial
              color={knee.comfortable ? palette.knee : "#e0b354"}
              transparent
              opacity={0.04}
              side={THREE.DoubleSide}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
          <RectOutline
            width={knee.widthCm * CM_TO_M}
            depth={knee.depthCm * CM_TO_M}
            color={knee.comfortable ? palette.knee : "#e0b354"}
            opacity={0.55}
          />
        </group>
      )}
    </group>
  );
});
