import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

import type { ClearanceEvaluation } from "../core/clearanceMath";

const CM_TO_M = 0.01;

export function ClearanceLayer({
  clearance,
  selectedId,
  showAll,
  pulseItemId,
  reducedMotion,
}: {
  clearance: ClearanceEvaluation;
  selectedId: string | null;
  showAll: boolean;
  pulseItemId?: string | null;
  reducedMotion?: boolean;
}) {
  const pulseMatRefs = useRef<Array<THREE.MeshBasicMaterial | null>>([]);

  useFrame(({ clock }) => {
    if (reducedMotion) return;
    const pulse = 0.18 + Math.sin(clock.elapsedTime * 5.2) * 0.09;
    for (const m of pulseMatRefs.current) {
      if (m) m.opacity = pulse;
    }
  });

  const visibleStatuses = Object.values(clearance.items).filter(
    (st) => showAll || st.itemId === selectedId || st.itemId === pulseItemId,
  );

  const knee = clearance.kneeZone;
  let pulseIdx = 0;

  return (
    <group>
      {visibleStatuses.flatMap((st) =>
        st.zones.map((z, idx) => {
          const isPulse = st.itemId === pulseItemId && z.blocked;
          const color = z.blocked
            ? "#eb7366"
            : z.kind === "swing"
              ? "#a78bfa"
              : "#38bdf8";
          const cx = z.centerCm[0] * CM_TO_M;
          const cy = z.centerCm[1] * CM_TO_M;
          const cz = z.centerCm[2] * CM_TO_M;
          const sx = Math.max(0.02, z.sizeCm[0] * CM_TO_M);
          const sy = Math.max(0.02, z.sizeCm[1] * CM_TO_M);
          const sz = Math.max(0.02, z.sizeCm[2] * CM_TO_M);
          const rotY = (-z.rotationDeg * Math.PI) / 180;
          const currentPulseIdx = isPulse ? pulseIdx++ : -1;

          if (z.kind === "swing") {
            const r = z.requiredCm * CM_TO_M;
            return (
              <group key={`${st.itemId}-swing-${idx}`} position={[cx, cy, cz]}>
                <mesh rotation={[-Math.PI / 2, 0, 0]} userData={{ skipToon: true }}>
                  <ringGeometry args={[Math.max(0.02, r - 0.008), r, 36]} />
                  <meshBasicMaterial
                    color={color}
                    transparent
                    opacity={0.75}
                    side={THREE.DoubleSide}
                    depthWrite={false}
                  />
                </mesh>
                <mesh rotation={[-Math.PI / 2, 0, 0]} userData={{ skipToon: true }}>
                  <circleGeometry args={[r, 36]} />
                  <meshBasicMaterial
                    color={color}
                    transparent
                    opacity={z.blocked ? 0.16 : 0.08}
                    side={THREE.DoubleSide}
                    depthWrite={false}
                  />
                </mesh>
              </group>
            );
          }

          return (
            <group
              key={`${st.itemId}-${z.kind}-${idx}`}
              position={[cx, cy, cz]}
              rotation={[0, rotY, 0]}
            >
              <mesh userData={{ skipToon: true }}>
                <boxGeometry args={[sx, sy, sz]} />
                <meshBasicMaterial
                  ref={(el) => {
                    if (currentPulseIdx >= 0) pulseMatRefs.current[currentPulseIdx] = el;
                  }}
                  color={color}
                  transparent
                  opacity={z.blocked ? 0.22 : 0.11}
                  depthWrite={false}
                />
              </mesh>
              <mesh userData={{ skipToon: true }}>
                <boxGeometry args={[sx, sy, sz]} />
                <meshBasicMaterial
                  color={color}
                  wireframe
                  transparent
                  opacity={z.blocked ? 0.65 : 0.35}
                />
              </mesh>
            </group>
          );
        }),
      )}

      {showAll && knee.widthCm >= 12 && (
        <group
          position={[
            knee.centerXCm * CM_TO_M,
            (knee.heightCm * 0.5) * CM_TO_M,
            knee.centerZCm * CM_TO_M,
          ]}
        >
          <mesh userData={{ skipToon: true }}>
            <boxGeometry
              args={[
                knee.widthCm * CM_TO_M,
                knee.heightCm * CM_TO_M,
                knee.depthCm * CM_TO_M,
              ]}
            />
            <meshBasicMaterial
              color={knee.comfortable ? "#5ec79a" : "#e0b354"}
              transparent
              opacity={0.08}
              depthWrite={false}
            />
          </mesh>
          <mesh userData={{ skipToon: true }}>
            <boxGeometry
              args={[
                knee.widthCm * CM_TO_M,
                knee.heightCm * CM_TO_M,
                knee.depthCm * CM_TO_M,
              ]}
            />
            <meshBasicMaterial
              color={knee.comfortable ? "#5ec79a" : "#e0b354"}
              wireframe
              transparent
              opacity={0.35}
            />
          </mesh>
        </group>
      )}
    </group>
  );
}
