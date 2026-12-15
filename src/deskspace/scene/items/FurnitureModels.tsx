import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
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

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const clampScale = Math.max(0.08, Math.min(1, mechanismRatio));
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
      } else if (cur !== targetZ) {
        drawerOffsetsRef.current[idx] = targetZ;
        grp.position.z = d / 2 + 0.005 + targetZ;
      }
    }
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

  return (
    <group>
      <mesh
        position={[0, h - topT / 2, 0]}
        geometry={getRoundedBoxGeometry(w, topT, d, 0.004)}
        castShadow
        receiveShadow
      >
        <meshPhysicalMaterial color={topColor} roughness={0.68} metalness={0.04} clearcoat={0.06} />
      </mesh>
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
          [-w / 2 + 0.03, -d / 2 + 0.03],
          [w / 2 - 0.03, -d / 2 + 0.03],
          [-w / 2 + 0.03, d / 2 - 0.03],
          [w / 2 - 0.03, d / 2 - 0.03],
        ] as const
      ).map(([lx, lz], i) => (
        <mesh key={i} position={[lx, (h - topT) / 2, lz]} castShadow receiveShadow>
          <boxGeometry args={[0.032, h - topT, 0.032]} />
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
    item.finishColor ?? (style === "wooden" ? "#6e4e35" : style === "accent" ? "#3b4754" : "#1d222b");
  const accentColor = item.accentColor ?? (style === "gaming" ? "#333b48" : "#64748b");
  const hasArms = item.chairArmrests ?? style !== "stool";
  const hasHeadrest = item.chairHeadrest ?? (style === "gaming" || style === "ergo");
  const baseType = item.chairBase ?? (style === "wooden" ? "wooden_legs" : "casters");
  const chairAnimRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    if (!chairAnimRef.current) return;
    const targetBackZ = selected ? -0.18 * mechanismRatio : 0;
    chairAnimRef.current.position.z = reducedMotion
      ? targetBackZ
      : THREE.MathUtils.damp(chairAnimRef.current.position.z, targetBackZ, 7, Math.min(delta, 0.05));
  });

  const seatY = style === "stool" ? h * 0.88 : Math.min(0.47, h * 0.43);
  const seatW = Math.min(w * 0.78, 0.52);
  const seatD = Math.min(d * 0.74, 0.5);
  const backH = Math.max(0.28, h - seatY - (hasHeadrest ? 0.14 : 0.04));

  return (
    <group ref={chairAnimRef}>
      {baseType === "wooden_legs" ? (
        (
          [
            [-seatW * 0.4, -seatD * 0.4],
            [seatW * 0.4, -seatD * 0.4],
            [-seatW * 0.4, seatD * 0.4],
            [seatW * 0.4, seatD * 0.4],
          ] as const
        ).map(([lx, lz], i) => (
          <group key={i} position={[lx, 0, lz]}>
            <mesh position={[0, seatY / 2, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.018, 0.014, seatY, 10]} />
              <meshPhysicalMaterial color={style === "wooden" ? bodyColor : "#20252e"} roughness={0.62} />
            </mesh>
            <group position={[0, 0.001, 0]}>
              <ContactShadowPlane w={0.09} d={0.09} opacity={0.9} />
            </group>
          </group>
        ))
      ) : baseType === "sled" ? (
        <group>
          {[-seatW * 0.42, seatW * 0.42].map((lx, i) => (
            <group key={i}>
              <mesh position={[lx, 0.012, 0]} castShadow>
                <boxGeometry args={[0.022, 0.02, seatD * 0.96]} />
                <meshStandardMaterial color="#181c24" metalness={0.88} roughness={0.22} />
              </mesh>
              <mesh position={[lx, seatY / 2, seatD * 0.36]} castShadow>
                <boxGeometry args={[0.022, seatY, 0.022]} />
                <meshStandardMaterial color="#181c24" metalness={0.88} roughness={0.22} />
              </mesh>
              <group position={[lx, 0.001, 0]}>
                <ContactShadowPlane w={0.1} d={seatD * 0.98} opacity={0.88} />
              </group>
            </group>
          ))}
        </group>
      ) : (
        <group>
          <mesh position={[0, seatY * 0.52, 0]} castShadow>
            <cylinderGeometry args={[0.026, 0.032, seatY * 0.85, 12]} />
            <meshStandardMaterial color="#181c22" metalness={0.8} roughness={0.28} />
          </mesh>
          {style === "stool" && (
            <mesh position={[0, seatY * 0.38, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[seatW * 0.44, 0.012, 8, 24]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.25} />
            </mesh>
          )}
          {[0, 1, 2, 3, 4].map((idx) => {
            const ang = (idx * Math.PI * 2) / 5;
            const legR = Math.min(w, d) * 0.42;
            return (
              <group key={idx} rotation={[0, ang, 0]}>
                <mesh position={[0, 0.055, legR / 2]} rotation={[0.14, 0, 0]} castShadow>
                  <boxGeometry args={[0.032, 0.022, legR]} />
                  <meshStandardMaterial color="#1b2028" metalness={0.75} roughness={0.3} />
                </mesh>
                <mesh position={[0, 0.022, legR * 0.92]} rotation={[0, 0, Math.PI / 2]} castShadow>
                  <cylinderGeometry args={[0.022, 0.022, 0.02, 10]} />
                  <meshStandardMaterial color="#0f1217" roughness={0.5} />
                </mesh>
              </group>
            );
          })}
        </group>
      )}

      {style === "stool" ? (
        <mesh key="stool-seat" position={[0, seatY, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[seatW * 0.48, seatW * 0.46, 0.065, 24]} />
          <meshPhysicalMaterial color={bodyColor} roughness={0.72} metalness={0.04} />
        </mesh>
      ) : (
        <mesh
          key="chair-seat"
          position={[0, seatY, 0]}
          geometry={getRoundedBoxGeometry(seatW, 0.068, seatD, 0.012)}
          castShadow
          receiveShadow
        >
          <meshPhysicalMaterial
            color={bodyColor}
            roughness={style === "wooden" ? 0.58 : 0.72}
            metalness={0.04}
          />
        </mesh>
      )}

      {style === "gaming" && (
        <>
          {[-seatW * 0.44, seatW * 0.44].map((bx, i) => (
            <mesh key={i} position={[bx, seatY + 0.022, 0]} geometry={getRoundedBoxGeometry(0.065, 0.055, seatD * 0.92, 0.012, 2)} castShadow>
              <meshPhysicalMaterial color={accentColor} roughness={0.55} />
            </mesh>
          ))}
        </>
      )}

      {style !== "stool" && (
        <group position={[0, seatY + backH / 2 + 0.04, -seatD / 2 + 0.03]} rotation={[-0.08, 0, 0]}>
          <mesh position={[0, -backH * 0.25, -0.022]} geometry={getRoundedBoxGeometry(0.06, backH * 0.55, 0.028, 0.006, 2)} castShadow>
            <meshStandardMaterial color="#181c22" metalness={0.75} roughness={0.3} />
          </mesh>
          {style === "ergo" ? (
            <group>
              <mesh
                geometry={getRoundedBoxGeometry(seatW * 0.88, backH, 0.036, 0.01)}
                castShadow
                receiveShadow
              >
                <meshPhysicalMaterial color="#181c24" roughness={0.52} metalness={0.18} />
              </mesh>
              <mesh position={[0, 0.01, 0.016]}>
                <planeGeometry args={[seatW * 0.74, backH * 0.84]} />
                <meshStandardMaterial color="#252b36" roughness={0.88} metalness={0.08} />
              </mesh>
              <mesh position={[0, -backH * 0.24, 0.022]} geometry={getRoundedBoxGeometry(seatW * 0.68, 0.075, 0.024, 0.008, 2)} castShadow>
                <meshPhysicalMaterial color={accentColor} roughness={0.58} metalness={0.15} />
              </mesh>
            </group>
          ) : (
            <mesh
              geometry={getRoundedBoxGeometry(seatW * (style === "accent" ? 1.04 : 0.9), backH, 0.055, 0.01)}
              castShadow
              receiveShadow
            >
              <meshPhysicalMaterial
                color={bodyColor}
                roughness={style === "wooden" ? 0.58 : 0.68}
                metalness={0.04}
              />
            </mesh>
          )}
          {style === "gaming" && (
            <>
              <mesh position={[0, -backH * 0.24, 0.036]} geometry={getRoundedBoxGeometry(seatW * 0.58, 0.11, 0.045, 0.014, 2)} castShadow>
                <meshPhysicalMaterial color={accentColor} roughness={0.62} />
              </mesh>
              {[-seatW * 0.42, seatW * 0.42].map((wx, i) => (
                <mesh key={i} position={[wx, backH * 0.14, 0.025]} geometry={getRoundedBoxGeometry(0.065, backH * 0.56, 0.055, 0.012, 2)} castShadow>
                  <meshPhysicalMaterial color={accentColor} roughness={0.55} />
                </mesh>
              ))}
            </>
          )}
          {hasHeadrest && (
            <mesh
              position={[0, backH / 2 + 0.065, 0.018]}
              geometry={getRoundedBoxGeometry(seatW * 0.46, 0.1, 0.048, 0.008)}
              castShadow
            >
              <meshPhysicalMaterial color={style === "gaming" ? accentColor : bodyColor} roughness={0.64} />
            </mesh>
          )}
        </group>
      )}

      {hasArms &&
        [-seatW / 2 - 0.018, seatW / 2 + 0.018].map((ax, i) => (
          <group key={i} position={[ax, seatY, 0.01]}>
            <mesh position={[ax > 0 ? -0.022 : 0.022, -0.012, 0]} castShadow>
              <boxGeometry args={[0.055, 0.016, 0.03]} />
              <meshStandardMaterial color="#181c22" metalness={0.78} roughness={0.3} />
            </mesh>
            <mesh position={[0, 0.058, 0]} castShadow>
              <boxGeometry args={[0.024, 0.14, 0.03]} />
              <meshStandardMaterial color="#181c22" metalness={0.78} roughness={0.3} />
            </mesh>
            <mesh
              position={[0, 0.125, 0.02]}
              geometry={getRoundedBoxGeometry(0.062, 0.024, seatD * 0.52, 0.005)}
              castShadow
            >
              <meshPhysicalMaterial
                color={style === "wooden" ? bodyColor : "#151920"}
                roughness={0.52}
              />
            </mesh>
          </group>
        ))}
    </group>
  );
}
