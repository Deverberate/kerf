import { useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

import type { DeskItem } from "../../core/types";
import { getRoundedBoxGeometry } from "../roundedBoxCache";
import { ContactShadowPlane } from "./itemHelpers";

export function DeskShelfModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const topColor = item.finishColor ?? "#2f231b";
  const legColor = item.accentColor ?? "#1b1f26";
  const style = item.shelfStyle ?? "riser";
  const legW = 0.024;
  const topT = 0.018;

  return (
    <group>
      <mesh
        position={[0, h - topT / 2, 0]}
        geometry={getRoundedBoxGeometry(w, topT, d, 0.003)}
        castShadow
        receiveShadow
      >
        <meshPhysicalMaterial color={topColor} roughness={0.62} metalness={0.04} clearcoat={0.08} />
      </mesh>
      {style !== "riser" && (
        <mesh position={[0, h * 0.44, 0]} castShadow receiveShadow>
          <boxGeometry args={[w - legW * 2, 0.014, d * 0.92]} />
          <meshPhysicalMaterial color={topColor} roughness={0.65} metalness={0.05} />
        </mesh>
      )}
      {style === "cubby" &&
        [-w * 0.18, w * 0.18].map((dx, i) => (
          <mesh key={i} position={[dx, h * 0.7, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.014, h * 0.5, d * 0.9]} />
            <meshPhysicalMaterial color={topColor} roughness={0.65} />
          </mesh>
        ))}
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

export function DrawerUnitModel({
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
  const invalidate = useThree((s) => s.invalidate);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const clampScale = Math.max(0.08, Math.min(1, mechanismRatio));
    let moving = false;
    for (let idx = 0; idx < drawerCount; idx++) {
      const grp = drawerRefs.current[idx];
      if (!grp) continue;
      const openRatio =
        (drawerCount === 1 ? 0.56 : idx === drawerCount - 1 ? 0.62 : idx === 1 ? 0.34 : 0.16) *
        clampScale;
      const targetZ = isOpen ? d * openRatio : 0;
      const cur = drawerOffsetsRef.current[idx] ?? 0;
      if (reducedMotion) {
        drawerOffsetsRef.current[idx] = targetZ;
        grp.position.z = d / 2 + 0.005 + targetZ;
      } else if (Math.abs(cur - targetZ) > 0.0004) {
        const next = THREE.MathUtils.damp(cur, targetZ, 9.5, dt);
        drawerOffsetsRef.current[idx] = next;
        grp.position.z = d / 2 + 0.005 + next;
        moving = true;
      } else if (cur !== targetZ) {
        drawerOffsetsRef.current[idx] = targetZ;
        grp.position.z = d / 2 + 0.005 + targetZ;
        moving = true;
      }
    }
    if (moving) invalidate();
  });

  const boxDepth = d * 0.72;

  return (
    <group>
      <mesh
        position={[0, casterH + bodyH / 2, -0.004]}
        geometry={getRoundedBoxGeometry(w, bodyH, d - 0.008, 0.003)}
        castShadow
        receiveShadow
      >
        <meshPhysicalMaterial color={bodyColor} roughness={0.5} metalness={0.2} />
      </mesh>
      <mesh position={[0, casterH + bodyH / 2, d / 2 - 0.004]}>
        <planeGeometry args={[w * 0.88, bodyH * 0.9]} />
        <meshBasicMaterial color="#090b10" />
      </mesh>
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
            <mesh geometry={getRoundedBoxGeometry(w * 0.92, slotH * 0.88, 0.014, 0.0025, 2)} castShadow>
              <meshPhysicalMaterial color={bodyColor} roughness={0.42} metalness={0.25} />
            </mesh>
            <mesh position={[0, slotH * 0.22, 0.013]} geometry={getRoundedBoxGeometry(w * 0.36, 0.011, 0.012, 0.002, 2)}>
              <meshStandardMaterial
                color={selected && blocked ? "#eb7366" : accent}
                emissive={selected && blocked ? "#eb7366" : "#000000"}
                emissiveIntensity={selected && blocked ? 0.9 : 0}
                metalness={0.75}
                roughness={0.28}
              />
            </mesh>
            <group position={[0, -slotH * 0.1, -boxDepth / 2 - 0.006]}>
              <mesh position={[0, -trayH / 2 + 0.005, 0]}>
                <boxGeometry args={[trayW, 0.01, boxDepth]} />
                <meshStandardMaterial color="#181d26" roughness={0.65} />
              </mesh>
              <mesh position={[-trayW / 2 + 0.006, 0, 0]}>
                <boxGeometry args={[0.012, trayH, boxDepth]} />
                <meshStandardMaterial color="#212733" roughness={0.6} />
              </mesh>
              <mesh position={[trayW / 2 - 0.006, 0, 0]}>
                <boxGeometry args={[0.012, trayH, boxDepth]} />
                <meshStandardMaterial color="#212733" roughness={0.6} />
              </mesh>
              <mesh position={[0, 0, -boxDepth / 2 + 0.006]}>
                <boxGeometry args={[trayW, trayH, 0.012]} />
                <meshStandardMaterial color="#212733" roughness={0.6} />
              </mesh>
            </group>
          </group>
        );
      })}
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

export function SideExtensionModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const topColor = item.finishColor ?? "#2f231b";
  const frameColor = item.accentColor ?? "#1d222b";
  const style = item.extensionStyle ?? "l_wing";
  const topT = 0.028;
  const isFullTable = style === "full_table";
  const legInset = isFullTable ? 0.04 : 0.03;
  const legSize = isFullTable ? 0.036 : 0.032;

  return (
    <group>
      <mesh
        position={[0, h - topT / 2, 0]}
        geometry={getRoundedBoxGeometry(w, topT, d, isFullTable ? 0.003 : 0.004)}
        castShadow
        receiveShadow
      >
        <meshPhysicalMaterial color={topColor} roughness={0.62} metalness={0.04} clearcoat={0.14} />
      </mesh>
      {isFullTable && (
        <group>
          <mesh
            position={[0, h - topT - 0.004, 0]}
            geometry={getRoundedBoxGeometry(Math.max(0.16, w - 0.016), 0.008, Math.max(0.16, d - 0.016), 0.002, 1)}
            castShadow
          >
            <meshStandardMaterial color="#0b0d12" roughness={0.62} metalness={0.2} />
          </mesh>
          {/* Rear crossbar for realistic table rigidity */}
          <mesh position={[0, Math.min(0.22, h * 0.3), -d / 2 + legInset]} castShadow>
            <boxGeometry args={[Math.max(0.1, w - legInset * 2), 0.024, 0.02]} />
            <meshPhysicalMaterial color={frameColor} metalness={0.82} roughness={0.28} />
          </mesh>
          {/* Top under-apron rails */}
          <mesh position={[0, h - topT - 0.018, -d / 2 + legInset]} castShadow>
            <boxGeometry args={[Math.max(0.1, w - legInset * 2), 0.022, 0.022]} />
            <meshPhysicalMaterial color={frameColor} metalness={0.82} roughness={0.28} />
          </mesh>
          <mesh position={[0, h - topT - 0.018, d / 2 - legInset]} castShadow>
            <boxGeometry args={[Math.max(0.1, w - legInset * 2), 0.022, 0.022]} />
            <meshPhysicalMaterial color={frameColor} metalness={0.82} roughness={0.28} />
          </mesh>
        </group>
      )}
      {style === "open_shelf" && (
        <group>
          {[h * 0.22, h * 0.56].map((sy, i) => (
            <mesh key={i} position={[0, sy, 0]} geometry={getRoundedBoxGeometry(w - 0.04, 0.02, d - 0.04, 0.003, 2)} castShadow receiveShadow>
              <meshPhysicalMaterial color={topColor} roughness={0.68} />
            </mesh>
          ))}
          <mesh position={[-w * 0.18, h * 0.22 + 0.075, 0]} castShadow receiveShadow>
            <boxGeometry args={[w * 0.42, 0.13, d * 0.56]} />
            <meshStandardMaterial color="#343b46" roughness={0.86} />
          </mesh>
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
      {style === "peg_frame" && (
        <mesh position={[0, h + 0.18, -d / 2 + 0.015]} castShadow receiveShadow>
          <boxGeometry args={[w * 0.94, 0.36, 0.016]} />
          <meshPhysicalMaterial color={frameColor} roughness={0.48} metalness={0.55} />
        </mesh>
      )}
      {(
        [
          [-w / 2 + legInset, -d / 2 + legInset],
          [w / 2 - legInset, -d / 2 + legInset],
          [-w / 2 + legInset, d / 2 - legInset],
          [w / 2 - legInset, d / 2 - legInset],
        ] as const
      ).map(([lx, lz], i) => (
        <mesh key={i} position={[lx, (h - topT) / 2, lz]} castShadow receiveShadow>
          <boxGeometry args={[legSize, h - topT, legSize]} />
          <meshPhysicalMaterial color={frameColor} metalness={0.82} roughness={0.28} />
        </mesh>
      ))}
    </group>
  );
}

export function ChairModel({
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
    item.finishColor ??
    (style === "wooden" ? "#6e4e35" : style === "accent" ? "#3b4754" : "#1d222b");
  const accentColor =
    item.accentColor ??
    (style === "gaming" ? "#e05a47" : style === "accent" ? "#c2995f" : "#64748b");
  const hasArms = item.chairArmrests ?? style !== "stool";
  const hasHeadrest = item.chairHeadrest ?? (style === "gaming" || style === "ergo");
  const baseType = item.chairBase ?? (style === "wooden" ? "wooden_legs" : "casters");
  const chairAnimRef = useRef<THREE.Group>(null);
  const invalidate = useThree((s) => s.invalidate);

  useFrame((_, delta) => {
    const grp = chairAnimRef.current;
    if (!grp) return;
    const targetBackZ = selected ? -0.18 * mechanismRatio : 0;
    const cur = grp.position.z;
    if (reducedMotion) {
      if (cur !== targetBackZ) grp.position.z = targetBackZ;
    } else if (Math.abs(cur - targetBackZ) > 0.0004) {
      grp.position.z = THREE.MathUtils.damp(cur, targetBackZ, 7, Math.min(delta, 0.05));
      invalidate();
    } else if (cur !== targetBackZ) {
      grp.position.z = targetBackZ;
      invalidate();
    }
  });

  const seatY = style === "stool" ? h * 0.88 : Math.min(0.47, h * 0.43);
  const seatW = Math.min(w * 0.78, 0.52);
  const seatD = Math.min(d * 0.74, 0.5);
  const backH = Math.max(0.28, h - seatY - (hasHeadrest ? 0.14 : 0.04));
  const metalColor = style === "accent" ? "#94a3b8" : "#1a1e26";

  return (
    <group ref={chairAnimRef}>
      {/* ─── Base Assemblies ─── */}
      {baseType === "wooden_legs" ? (
        <group>
          {/* Under-seat mounting spider plate */}
          <mesh position={[0, seatY - 0.032, 0]} castShadow>
            <boxGeometry args={[seatW * 0.68, 0.016, seatD * 0.68]} />
            <meshStandardMaterial color="#181c24" metalness={0.78} roughness={0.32} />
          </mesh>
          {(
            [
              [-seatW * 0.36, -seatD * 0.36, -0.07, -0.07],
              [seatW * 0.36, -seatD * 0.36, 0.07, -0.07],
              [-seatW * 0.36, seatD * 0.36, -0.07, 0.07],
              [seatW * 0.36, seatD * 0.36, 0.07, 0.07],
            ] as const
          ).map(([lx, lz, rx, rz], i) => (
            <group key={i} position={[lx, 0, lz]} rotation={[rz, 0, -rx]}>
              <mesh position={[0, seatY * 0.5, 0]} castShadow receiveShadow>
                <cylinderGeometry args={[0.02, 0.013, seatY, 12]} />
                <meshPhysicalMaterial
                  color={style === "wooden" ? bodyColor : "#2b211a"}
                  roughness={0.56}
                />
              </mesh>
              {/* Brass/metallic floor ferrule */}
              <mesh position={[0, 0.025, 0]} castShadow>
                <cylinderGeometry args={[0.014, 0.013, 0.05, 12]} />
                <meshStandardMaterial color="#c49a52" metalness={0.85} roughness={0.25} />
              </mesh>
              <group position={[0, 0.001, 0]}>
                <ContactShadowPlane w={0.09} d={0.09} opacity={0.9} />
              </group>
            </group>
          ))}
        </group>
      ) : baseType === "sled" ? (
        <group>
          {[-seatW * 0.42, seatW * 0.42].map((lx, i) => (
            <group key={i}>
              {/* Horizontal floor runner */}
              <mesh position={[lx, 0.012, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                <cylinderGeometry args={[0.011, 0.011, seatD * 0.94, 10]} />
                <meshStandardMaterial color={metalColor} metalness={0.88} roughness={0.22} />
              </mesh>
              {/* Front vertical riser + bend */}
              <mesh position={[lx, seatY * 0.49, seatD * 0.45]} castShadow>
                <cylinderGeometry args={[0.011, 0.011, seatY * 0.95, 10]} />
                <meshStandardMaterial color={metalColor} metalness={0.88} roughness={0.22} />
              </mesh>
              {/* Top rail under seat */}
              <mesh position={[lx, seatY - 0.036, seatD * 0.14]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                <cylinderGeometry args={[0.011, 0.011, seatD * 0.62, 10]} />
                <meshStandardMaterial color={metalColor} metalness={0.88} roughness={0.22} />
              </mesh>
              <group position={[lx, 0.001, 0]}>
                <ContactShadowPlane w={0.1} d={seatD * 0.98} opacity={0.88} />
              </group>
            </group>
          ))}
          {/* Front & rear stabilizer crossbars */}
          <mesh position={[0, 0.012, -seatD * 0.45]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.01, 0.01, seatW * 0.84, 10]} />
            <meshStandardMaterial color={metalColor} metalness={0.88} roughness={0.22} />
          </mesh>
          <mesh position={[0, seatY - 0.036, -seatD * 0.16]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.01, 0.01, seatW * 0.84, 10]} />
            <meshStandardMaterial color={metalColor} metalness={0.88} roughness={0.22} />
          </mesh>
        </group>
      ) : (
        <group>
          {/* Telescopic gas lift outer cylinder + chrome inner piston */}
          <mesh position={[0, seatY * 0.34, 0]} castShadow>
            <cylinderGeometry args={[0.028, 0.032, seatY * 0.48, 14]} />
            <meshStandardMaterial color="#15181f" metalness={0.75} roughness={0.32} />
          </mesh>
          <mesh position={[0, seatY * 0.68, 0]} castShadow>
            <cylinderGeometry args={[0.018, 0.018, seatY * 0.44, 14]} />
            <meshStandardMaterial color="#b4becb" metalness={0.92} roughness={0.16} />
          </mesh>
          {/* Under-seat tilt mechanism housing + paddles + tension knob */}
          <mesh
            position={[0, seatY - 0.048, -0.01]}
            geometry={getRoundedBoxGeometry(0.14, 0.042, 0.18, 0.006, 2)}
            castShadow
          >
            <meshStandardMaterial color="#141820" metalness={0.7} roughness={0.35} />
          </mesh>
          <mesh position={[0, seatY - 0.072, 0.05]} castShadow>
            <cylinderGeometry args={[0.02, 0.016, 0.04, 10]} />
            <meshStandardMaterial color="#0f1218" roughness={0.5} />
          </mesh>
          {[-0.1, 0.1].map((px, i) => (
            <mesh key={i} position={[px, seatY - 0.046, 0.01]} castShadow>
              <boxGeometry args={[0.08, 0.008, 0.022]} />
              <meshStandardMaterial color="#1e2430" metalness={0.65} roughness={0.35} />
            </mesh>
          ))}
          {/* Stool 360° chrome foot-ring + radial spokes */}
          {style === "stool" && (
            <group position={[0, seatY * 0.38, 0]}>
              <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
                <torusGeometry args={[seatW * 0.46, 0.011, 10, 28]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.9} roughness={0.18} />
              </mesh>
              {[0, 1, 2, 3].map((spoke) => (
                <mesh key={spoke} rotation={[0, (spoke * Math.PI) / 2, 0]} castShadow>
                  <boxGeometry args={[seatW * 0.9, 0.009, 0.014]} />
                  <meshStandardMaterial color="#94a3b8" metalness={0.86} roughness={0.24} />
                </mesh>
              ))}
            </group>
          )}
          {/* 5-star die-cast base + hooded dual-wheel casters */}
          {[0, 1, 2, 3, 4].map((idx) => {
            const ang = (idx * Math.PI * 2) / 5;
            const legR = Math.min(w, d) * 0.43;
            return (
              <group key={idx} rotation={[0, ang, 0]}>
                <mesh position={[0, 0.068, legR * 0.5]} rotation={[0.16, 0, 0]} castShadow>
                  <boxGeometry args={[0.032, 0.024, legR]} />
                  <meshStandardMaterial color="#1d222c" metalness={0.82} roughness={0.26} />
                </mesh>
                {/* Caster hood */}
                <mesh position={[0, 0.036, legR * 0.94]} castShadow>
                  <boxGeometry args={[0.034, 0.026, 0.044]} />
                  <meshStandardMaterial color="#11141a" roughness={0.45} metalness={0.3} />
                </mesh>
                {/* Dual wheels */}
                {[-0.012, 0.012].map((wx, wi) => (
                  <mesh
                    key={wi}
                    position={[wx, 0.022, legR * 0.94]}
                    rotation={[0, 0, Math.PI / 2]}
                    castShadow
                  >
                    <cylinderGeometry args={[0.022, 0.022, 0.011, 14]} />
                    <meshStandardMaterial color="#0b0d12" roughness={0.55} />
                  </mesh>
                ))}
                {/* Gaming accent caster hub */}
                {style === "gaming" && (
                  <mesh position={[0, 0.022, legR * 0.94]} rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[0.01, 0.01, 0.038, 10]} />
                    <meshStandardMaterial color={accentColor} metalness={0.5} roughness={0.35} />
                  </mesh>
                )}
              </group>
            );
          })}
        </group>
      )}

      {/* ─── Seat Pan / Cushion ─── */}
      {style === "stool" ? (
        <group position={[0, seatY, 0]}>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[seatW * 0.49, seatW * 0.46, 0.072, 28]} />
            <meshPhysicalMaterial color={bodyColor} roughness={0.68} metalness={0.04} />
          </mesh>
          {/* Piped perimeter trim */}
          <mesh position={[0, 0.032, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[seatW * 0.47, 0.008, 8, 28]} />
            <meshPhysicalMaterial color={accentColor} roughness={0.55} />
          </mesh>
          {/* Low rear studio lumbar lip */}
          <mesh
            position={[0, 0.068, -seatW * 0.36]}
            geometry={getRoundedBoxGeometry(seatW * 0.52, 0.065, 0.045, 0.016, 2)}
            castShadow
          >
            <meshPhysicalMaterial color={bodyColor} roughness={0.66} />
          </mesh>
        </group>
      ) : style === "wooden" ? (
        <group position={[0, seatY, 0]}>
          {/* Solid sculpted timber seat frame */}
          <mesh
            geometry={getRoundedBoxGeometry(seatW, 0.036, seatD, 0.01)}
            castShadow
            receiveShadow
          >
            <meshPhysicalMaterial color={bodyColor} roughness={0.52} clearcoat={0.14} />
          </mesh>
          {/* Inset upholstered cushion pad */}
          <mesh
            position={[0, 0.022, 0.006]}
            geometry={getRoundedBoxGeometry(seatW * 0.88, 0.028, seatD * 0.86, 0.01)}
            castShadow
            receiveShadow
          >
            <meshPhysicalMaterial color={accentColor} roughness={0.82} />
          </mesh>
        </group>
      ) : (
        <group position={[0, seatY, 0]}>
          {/* Main seat cushion */}
          <mesh
            geometry={getRoundedBoxGeometry(seatW, 0.068, seatD, 0.016)}
            castShadow
            receiveShadow
          >
            <meshPhysicalMaterial
              color={bodyColor}
              roughness={style === "accent" ? 0.84 : 0.7}
              metalness={0.04}
            />
          </mesh>
          {/* Waterfall front edge roll for ergo/accent */}
          {(style === "ergo" || style === "accent") && (
            <mesh
              position={[0, -0.006, seatD * 0.44]}
              rotation={[0, 0, Math.PI / 2]}
              castShadow
            >
              <cylinderGeometry args={[0.028, 0.028, seatW * 0.94, 14]} />
              <meshPhysicalMaterial color={bodyColor} roughness={0.76} />
            </mesh>
          )}
          {/* Gaming angled thigh bolsters & racing stripe */}
          {style === "gaming" && (
            <>
              <mesh position={[0, 0.036, 0.01]}>
                <boxGeometry args={[0.07, 0.006, seatD * 0.88]} />
                <meshPhysicalMaterial color={accentColor} roughness={0.55} />
              </mesh>
              {[-seatW * 0.44, seatW * 0.44].map((bx, i) => (
                <mesh
                  key={i}
                  position={[bx, 0.026, 0.01]}
                  rotation={[0, 0, bx < 0 ? 0.22 : -0.22]}
                  geometry={getRoundedBoxGeometry(0.072, 0.062, seatD * 0.92, 0.014, 2)}
                  castShadow
                >
                  <meshPhysicalMaterial color="#13171f" roughness={0.58} />
                </mesh>
              ))}
            </>
          )}
        </group>
      )}

      {/* ─── Backrests ─── */}
      {style !== "stool" && (
        <group position={[0, seatY + backH / 2 + 0.04, -seatD / 2 + 0.03]} rotation={[-0.08, 0, 0]}>
          {style === "ergo" && (
            <group>
              {/* Y-frame die-cast aluminum spine */}
              <mesh
                position={[0, -backH * 0.26, -0.028]}
                geometry={getRoundedBoxGeometry(0.056, backH * 0.62, 0.026, 0.008, 2)}
                castShadow
              >
                <meshStandardMaterial color="#1f2530" metalness={0.82} roughness={0.26} />
              </mesh>
              {[-0.1, 0.1].map((sx, i) => (
                <mesh
                  key={i}
                  position={[sx, backH * 0.08, -0.026]}
                  rotation={[0, 0, sx < 0 ? 0.46 : -0.46]}
                  geometry={getRoundedBoxGeometry(0.034, backH * 0.44, 0.022, 0.006, 2)}
                  castShadow
                >
                  <meshStandardMaterial color="#1f2530" metalness={0.82} roughness={0.26} />
                </mesh>
              ))}
              {/* Open perimeter suspension frame (top, bottom, left, right rails) */}
              <mesh
                position={[0, backH * 0.48, 0]}
                geometry={getRoundedBoxGeometry(seatW * 0.86, 0.03, 0.028, 0.008, 2)}
                castShadow
              >
                <meshStandardMaterial color="#181c24" metalness={0.65} roughness={0.35} />
              </mesh>
              <mesh
                position={[0, -backH * 0.46, 0]}
                geometry={getRoundedBoxGeometry(seatW * 0.82, 0.03, 0.028, 0.008, 2)}
                castShadow
              >
                <meshStandardMaterial color="#181c24" metalness={0.65} roughness={0.35} />
              </mesh>
              {[-seatW * 0.42, seatW * 0.42].map((rx, i) => (
                <mesh
                  key={i}
                  position={[rx, 0.01, 0]}
                  geometry={getRoundedBoxGeometry(0.028, backH * 0.96, 0.028, 0.008, 2)}
                  castShadow
                >
                  <meshStandardMaterial color="#181c24" metalness={0.65} roughness={0.35} />
                </mesh>
              ))}
              {/* Tensioned breathable mesh panel */}
              <mesh position={[0, 0.01, 0.004]}>
                <planeGeometry args={[seatW * 0.8, backH * 0.9]} />
                <meshPhysicalMaterial
                  color="#262d38"
                  roughness={0.9}
                  metalness={0.05}
                  transparent
                  opacity={0.88}
                  depthWrite={false}
                  side={THREE.DoubleSide}
                />
              </mesh>
              {/* Dynamic floating lumbar support pad (offset cleanly ahead of mesh to prevent z-fighting) */}
              <mesh
                position={[0, -backH * 0.22, 0.022]}
                geometry={getRoundedBoxGeometry(seatW * 0.68, 0.085, 0.022, 0.009, 2)}
                castShadow
              >
                <meshPhysicalMaterial color={accentColor} roughness={0.5} metalness={0.22} />
              </mesh>
            </group>
          )}

          {style === "gaming" && (
            <group>
              {/* Rear spine */}
              <mesh
                position={[0, -backH * 0.25, -0.024]}
                geometry={getRoundedBoxGeometry(0.064, backH * 0.56, 0.028, 0.006, 2)}
                castShadow
              >
                <meshStandardMaterial color="#151921" metalness={0.78} roughness={0.3} />
              </mesh>
              {/* Tapered racing bucket shell (wider shoulders, narrower waist) */}
              <mesh
                position={[0, -backH * 0.16, 0]}
                geometry={getRoundedBoxGeometry(seatW * 0.84, backH * 0.66, 0.055, 0.012, 2)}
                castShadow
                receiveShadow
              >
                <meshPhysicalMaterial color={bodyColor} roughness={0.62} />
              </mesh>
              <mesh
                position={[0, backH * 0.24, 0]}
                geometry={getRoundedBoxGeometry(seatW * 0.94, backH * 0.52, 0.055, 0.014, 2)}
                castShadow
                receiveShadow
              >
                <meshPhysicalMaterial color={bodyColor} roughness={0.62} />
              </mesh>
              {/* Center accent racing stripe */}
              <mesh position={[0, 0.02, 0.029]}>
                <boxGeometry args={[0.072, backH * 0.92, 0.006]} />
                <meshPhysicalMaterial color={accentColor} roughness={0.5} />
              </mesh>
              {/* Twin harness pass-through grommets */}
              {[-0.085, 0.085].map((gx, i) => (
                <mesh
                  key={i}
                  position={[gx, backH * 0.34, 0.028]}
                  geometry={getRoundedBoxGeometry(0.068, 0.036, 0.012, 0.006, 2)}
                >
                  <meshStandardMaterial color="#11151d" metalness={0.6} roughness={0.35} />
                </mesh>
              ))}
              {/* Contoured side shoulder/torso bolsters */}
              {[-seatW * 0.43, seatW * 0.43].map((wx, i) => (
                <mesh
                  key={i}
                  position={[wx, backH * 0.08, 0.032]}
                  rotation={[0, wx < 0 ? 0.28 : -0.28, 0]}
                  geometry={getRoundedBoxGeometry(0.068, backH * 0.64, 0.056, 0.014, 2)}
                  castShadow
                >
                  <meshPhysicalMaterial color="#141820" roughness={0.55} />
                </mesh>
              ))}
              {/* Contoured lumbar pillow */}
              <mesh
                position={[0, -backH * 0.24, 0.044]}
                geometry={getRoundedBoxGeometry(seatW * 0.58, 0.11, 0.046, 0.016, 2)}
                castShadow
              >
                <meshPhysicalMaterial color={accentColor} roughness={0.62} />
              </mesh>
            </group>
          )}

          {style === "wooden" && (
            <group>
              {/* Twin tapered rear stiles */}
              {[-seatW * 0.38, seatW * 0.38].map((sx, i) => (
                <mesh key={i} position={[sx, 0, -0.008]} castShadow>
                  <cylinderGeometry args={[0.017, 0.019, backH, 10]} />
                  <meshPhysicalMaterial color={bodyColor} roughness={0.54} clearcoat={0.14} />
                </mesh>
              ))}
              {/* Steam-bent top crest rail + angled wings */}
              <mesh
                position={[0, backH * 0.42, 0.006]}
                geometry={getRoundedBoxGeometry(seatW * 0.88, 0.075, 0.026, 0.008, 2)}
                castShadow
              >
                <meshPhysicalMaterial color={bodyColor} roughness={0.52} clearcoat={0.14} />
              </mesh>
              {[-seatW * 0.44, seatW * 0.44].map((wx, i) => (
                <mesh
                  key={i}
                  position={[wx, backH * 0.42, 0.026]}
                  rotation={[0, wx < 0 ? 0.48 : -0.48, 0]}
                  geometry={getRoundedBoxGeometry(0.075, 0.072, 0.024, 0.007, 2)}
                  castShadow
                >
                  <meshPhysicalMaterial color={bodyColor} roughness={0.52} clearcoat={0.14} />
                </mesh>
              ))}
              {/* Sculpted vertical spindles */}
              {[-2, -1, 0, 1, 2].map((sp) => (
                <mesh key={sp} position={[sp * (seatW * 0.13), -backH * 0.04, 0]} castShadow>
                  <cylinderGeometry args={[0.008, 0.01, backH * 0.84, 8]} />
                  <meshPhysicalMaterial color={bodyColor} roughness={0.56} />
                </mesh>
              ))}
            </group>
          )}

          {style === "accent" && (
            <group>
              {/* Plush wraparound barrel backrest */}
              <mesh
                position={[0, -0.02, -0.01]}
                geometry={getRoundedBoxGeometry(seatW * 0.88, backH * 0.92, 0.068, 0.022, 2)}
                castShadow
                receiveShadow
              >
                <meshPhysicalMaterial color={bodyColor} roughness={0.84} />
              </mesh>
              {/* Curved side wrap wings */}
              {[-seatW * 0.44, seatW * 0.44].map((wx, i) => (
                <mesh
                  key={i}
                  position={[wx, -0.04, 0.048]}
                  rotation={[0, wx < 0 ? 0.56 : -0.56, 0]}
                  geometry={getRoundedBoxGeometry(0.14, backH * 0.84, 0.064, 0.02, 2)}
                  castShadow
                >
                  <meshPhysicalMaterial color={bodyColor} roughness={0.84} />
                </mesh>
              ))}
              {/* Accent lumbar throw pillow */}
              <mesh
                position={[0, -backH * 0.22, 0.046]}
                geometry={getRoundedBoxGeometry(seatW * 0.56, 0.14, 0.06, 0.02, 2)}
                castShadow
              >
                <meshPhysicalMaterial color={accentColor} roughness={0.86} />
              </mesh>
            </group>
          )}

          {/* ─── Headrests ─── */}
          {hasHeadrest && (
            <group position={[0, backH / 2 + 0.065, 0.016]}>
              {style === "ergo" && (
                <>
                  {[-0.055, 0.055].map((hx, i) => (
                    <mesh key={i} position={[hx, -0.048, -0.01]} castShadow>
                      <cylinderGeometry args={[0.007, 0.007, 0.075, 8]} />
                      <meshStandardMaterial color="#94a3b8" metalness={0.88} roughness={0.22} />
                    </mesh>
                  ))}
                  <mesh
                    geometry={getRoundedBoxGeometry(seatW * 0.46, 0.088, 0.036, 0.012, 2)}
                    castShadow
                  >
                    <meshPhysicalMaterial color="#1f2530" roughness={0.62} />
                  </mesh>
                </>
              )}
              {style === "gaming" && (
                <mesh
                  position={[0, 0.005, 0.02]}
                  geometry={getRoundedBoxGeometry(seatW * 0.48, 0.105, 0.052, 0.018, 2)}
                  castShadow
                >
                  <meshPhysicalMaterial color={accentColor} roughness={0.62} />
                </mesh>
              )}
              {style !== "ergo" && style !== "gaming" && (
                <mesh
                  geometry={getRoundedBoxGeometry(seatW * 0.44, 0.09, 0.045, 0.012, 2)}
                  castShadow
                >
                  <meshPhysicalMaterial color={bodyColor} roughness={0.72} />
                </mesh>
              )}
            </group>
          )}
        </group>
      )}

      {/* ─── Armrests ─── */}
      {hasArms &&
        [-seatW / 2 - 0.02, seatW / 2 + 0.02].map((ax, i) => (
          <group key={i} position={[ax, seatY, 0.01]}>
            <mesh position={[ax > 0 ? -0.022 : 0.022, -0.012, 0]} castShadow>
              <boxGeometry args={[0.055, 0.016, 0.03]} />
              <meshStandardMaterial color={metalColor} metalness={0.82} roughness={0.28} />
            </mesh>
            <mesh position={[0, 0.058, 0]} castShadow>
              <boxGeometry args={[0.024, 0.14, 0.03]} />
              <meshStandardMaterial color={metalColor} metalness={0.82} roughness={0.28} />
            </mesh>
            <mesh
              position={[0, 0.125, 0.02]}
              geometry={getRoundedBoxGeometry(
                0.064,
                style === "accent" ? 0.032 : 0.024,
                seatD * 0.54,
                0.008,
                2,
              )}
              castShadow
            >
              <meshPhysicalMaterial
                color={style === "wooden" || style === "accent" ? bodyColor : "#151920"}
                roughness={style === "accent" ? 0.82 : 0.48}
              />
            </mesh>
            {style === "gaming" && (
              <mesh position={[0, 0.112, 0.02]}>
                <boxGeometry args={[0.054, 0.006, seatD * 0.48]} />
                <meshStandardMaterial color={accentColor} metalness={0.4} roughness={0.4} />
              </mesh>
            )}
          </group>
        ))}
    </group>
  );
}
