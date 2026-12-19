import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

import type { DeskItem, KeyboardStyleKind, LightingMood, MousepadStyleKind, NotebookStyleKind, PianoStyleKind } from "../../core/types";
import {
  getFabricTexture,
  getKeyboardRgbGlowTexture,
  getNotebookCoverTexture,
  getRgbGlowTexture,
  getWoodGrainTexture,
} from "../proceduralTextures";
import { getRoundedBoxGeometry } from "../roundedBoxCache";
import { SurfaceGlowPlane } from "./itemHelpers";

interface KeyCapSpec {
  /** Center X in key-unit coordinates relative to block center */
  uX: number;
  /** Center Z in key-unit coordinates relative to block center */
  uZ: number;
  /** Width in key units */
  uW: number;
  /** Depth in key units */
  uD: number;
  /** Row index (0 = back/top, higher = front/bottom) */
  row: number;
  /** Visual role for multi-tone keycap sets */
  role: "alpha" | "mod" | "accent";
  /** Optional half offset sign (-1 left, +1 right) for split ergo halves */
  halfOffsetX?: number;
}

function buildRow(
  rowIdx: number,
  zUnit: number,
  startX: number,
  keys: Array<{ w: number; d?: number; gap?: number; role?: "alpha" | "mod" | "accent"; zOffset?: number }>,
): KeyCapSpec[] {
  const out: KeyCapSpec[] = [];
  let cursor = startX;
  for (const k of keys) {
    if (k.gap) {
      cursor += k.gap;
      continue;
    }
    out.push({
      uX: cursor + k.w / 2,
      uZ: zUnit + (k.zOffset ?? 0),
      uW: k.w,
      uD: k.d ?? 1,
      row: rowIdx,
      role: k.role ?? "alpha",
    });
    cursor += k.w;
  }
  return out;
}

function buildKeyboardLayout(style: KeyboardStyleKind): {
  keys: KeyCapSpec[];
  totalUnitsX: number;
  totalUnitsZ: number;
} {
  if (style === "compact_60") {
    const rows = [
      buildRow(0, -2, -7.5, [
        { w: 1, role: "accent" },
        ...Array.from({ length: 12 }, () => ({ w: 1, role: "alpha" as const })),
        { w: 2, role: "mod" },
      ]),
      buildRow(1, -1, -7.5, [
        { w: 1.5, role: "mod" },
        ...Array.from({ length: 12 }, () => ({ w: 1, role: "alpha" as const })),
        { w: 1.5, role: "mod" },
      ]),
      buildRow(2, 0, -7.5, [
        { w: 1.75, role: "mod" },
        ...Array.from({ length: 11 }, () => ({ w: 1, role: "alpha" as const })),
        { w: 2.25, role: "accent" },
      ]),
      buildRow(3, 1, -7.5, [
        { w: 2.25, role: "mod" },
        ...Array.from({ length: 10 }, () => ({ w: 1, role: "alpha" as const })),
        { w: 2.75, role: "mod" },
      ]),
      buildRow(4, 2, -7.5, [
        { w: 1.25, role: "mod" },
        { w: 1.25, role: "mod" },
        { w: 1.25, role: "mod" },
        { w: 6.25, role: "accent" },
        { w: 1.25, role: "mod" },
        { w: 1.25, role: "mod" },
        { w: 1.25, role: "mod" },
        { w: 1.25, role: "mod" },
      ]),
    ];
    return { keys: rows.flat(), totalUnitsX: 15, totalUnitsZ: 5 };
  }

  if (style === "custom_mech") {
    const rows = [
      buildRow(0, -2.6, -8, [
        { w: 1, role: "accent" },
        { w: 0, gap: 0.4 },
        { w: 1 }, { w: 1 }, { w: 1 }, { w: 1 },
        { w: 0, gap: 0.3 },
        { w: 1, role: "mod" }, { w: 1, role: "mod" }, { w: 1, role: "mod" }, { w: 1, role: "mod" },
        { w: 0, gap: 0.3 },
        { w: 1 }, { w: 1 }, { w: 1 }, { w: 1 },
      ]),
      buildRow(1, -1.45, -8, [
        { w: 1 },
        ...Array.from({ length: 12 }, () => ({ w: 1, role: "alpha" as const })),
        { w: 2, role: "mod" },
        { w: 0, gap: 0.2 },
        { w: 1, role: "mod" },
      ]),
      buildRow(2, -0.45, -8, [
        { w: 1.5, role: "mod" },
        ...Array.from({ length: 12 }, () => ({ w: 1, role: "alpha" as const })),
        { w: 1.5, role: "mod" },
        { w: 0, gap: 0.2 },
        { w: 1, role: "mod" },
      ]),
      buildRow(3, 0.55, -8, [
        { w: 1.75, role: "mod" },
        ...Array.from({ length: 11 }, () => ({ w: 1, role: "alpha" as const })),
        { w: 2.25, role: "accent" },
        { w: 0, gap: 0.2 },
        { w: 1, role: "mod" },
      ]),
      buildRow(4, 1.55, -8, [
        { w: 2.25, role: "mod" },
        ...Array.from({ length: 10 }, () => ({ w: 1, role: "alpha" as const })),
        { w: 1.75, role: "mod" },
        { w: 0, gap: 0.2 },
        { w: 1, role: "accent" },
        { w: 0, gap: 0.2 },
      ]),
      buildRow(5, 2.55, -8, [
        { w: 1.25, role: "mod" },
        { w: 1.25, role: "mod" },
        { w: 1.25, role: "mod" },
        { w: 6.25, role: "alpha" },
        { w: 1, role: "mod" },
        { w: 1, role: "mod" },
        { w: 0, gap: 1.2 },
        { w: 1, role: "accent" },
        { w: 1, role: "accent" },
        { w: 1, role: "accent" },
      ]),
    ];
    return { keys: rows.flat(), totalUnitsX: 16.4, totalUnitsZ: 6.25 };
  }

  if (style === "tkl" || style === "full") {
    const isFull = style === "full";
    const totalX = isFull ? 22.75 : 18.25;
    const x0 = -totalX / 2;
    const rows = [
      buildRow(0, -2.65, x0, [
        { w: 1, role: "accent" },
        { w: 0, gap: 1 },
        { w: 1 }, { w: 1 }, { w: 1 }, { w: 1 },
        { w: 0, gap: 0.5 },
        { w: 1, role: "mod" }, { w: 1, role: "mod" }, { w: 1, role: "mod" }, { w: 1, role: "mod" },
        { w: 0, gap: 0.5 },
        { w: 1 }, { w: 1 }, { w: 1 }, { w: 1 },
        { w: 0, gap: 0.25 },
        { w: 1, role: "mod" }, { w: 1, role: "mod" }, { w: 1, role: "mod" },
      ]),
      buildRow(1, -1.45, x0, [
        { w: 1 },
        ...Array.from({ length: 12 }, () => ({ w: 1, role: "alpha" as const })),
        { w: 2, role: "mod" },
        { w: 0, gap: 0.25 },
        { w: 1, role: "mod" }, { w: 1, role: "mod" }, { w: 1, role: "mod" },
        ...(isFull
          ? [
              { w: 0, gap: 0.5 },
              { w: 1, role: "mod" as const },
              { w: 1, role: "mod" as const },
              { w: 1, role: "mod" as const },
              { w: 1, role: "mod" as const },
            ]
          : []),
      ]),
      buildRow(2, -0.45, x0, [
        { w: 1.5, role: "mod" },
        ...Array.from({ length: 12 }, () => ({ w: 1, role: "alpha" as const })),
        { w: 1.5, role: "mod" },
        { w: 0, gap: 0.25 },
        { w: 1, role: "mod" }, { w: 1, role: "mod" }, { w: 1, role: "mod" },
        ...(isFull
          ? [
              { w: 0, gap: 0.5 },
              { w: 1 }, { w: 1 }, { w: 1 },
              { w: 1, d: 2, zOffset: 0.5, role: "mod" as const },
            ]
          : []),
      ]),
      buildRow(3, 0.55, x0, [
        { w: 1.75, role: "mod" },
        ...Array.from({ length: 11 }, () => ({ w: 1, role: "alpha" as const })),
        { w: 2.25, role: "accent" },
        ...(isFull
          ? [
              { w: 0, gap: 3.75 },
              { w: 1 }, { w: 1 }, { w: 1 },
            ]
          : []),
      ]),
      buildRow(4, 1.55, x0, [
        { w: 2.25, role: "mod" },
        ...Array.from({ length: 10 }, () => ({ w: 1, role: "alpha" as const })),
        { w: 2.75, role: "mod" },
        { w: 0, gap: 1.25 },
        { w: 1, role: "accent" },
        ...(isFull
          ? [
              { w: 0, gap: 1.5 },
              { w: 1 }, { w: 1 }, { w: 1 },
              { w: 1, d: 2, zOffset: 0.5, role: "accent" as const },
            ]
          : []),
      ]),
      buildRow(5, 2.55, x0, [
        { w: 1.25, role: "mod" },
        { w: 1.25, role: "mod" },
        { w: 1.25, role: "mod" },
        { w: 6.25, role: "alpha" },
        { w: 1.25, role: "mod" },
        { w: 1.25, role: "mod" },
        { w: 1.25, role: "mod" },
        { w: 1.25, role: "mod" },
        { w: 0, gap: 0.25 },
        { w: 1, role: "accent" }, { w: 1, role: "accent" }, { w: 1, role: "accent" },
        ...(isFull
          ? [
              { w: 0, gap: 0.5 },
              { w: 2 },
              { w: 1 },
            ]
          : []),
      ]),
    ];
    return { keys: rows.flat(), totalUnitsX: totalX, totalUnitsZ: 6.3 };
  }

  // ergo_split: two 7.5u-wide halves
  const leftKeys = [
    buildRow(0, -2, -3.75, [
      { w: 1, role: "accent" }, { w: 1 }, { w: 1 }, { w: 1 }, { w: 1 }, { w: 1 }, { w: 1 },
    ]),
    buildRow(1, -1, -3.75, [
      { w: 1.5, role: "mod" }, { w: 1 }, { w: 1 }, { w: 1 }, { w: 1 }, { w: 1 }, { w: 1 },
    ]),
    buildRow(2, 0, -3.75, [
      { w: 1.75, role: "mod" }, { w: 1 }, { w: 1 }, { w: 1 }, { w: 1 }, { w: 1 }, { w: 0.75, role: "mod" },
    ]),
    buildRow(3, 1, -3.75, [
      { w: 2, role: "mod" }, { w: 1 }, { w: 1 }, { w: 1 }, { w: 1 }, { w: 1 },
    ]),
    buildRow(4, 2, -3.75, [
      { w: 1.25, role: "mod" }, { w: 1.25, role: "mod" },
      { w: 0, gap: 1.25 },
      { w: 1.5, role: "accent" }, { w: 2, role: "accent" },
    ]),
  ].flat();

  const rightKeys = [
    buildRow(0, -2, -3.75, [
      { w: 1 }, { w: 1 }, { w: 1 }, { w: 1 }, { w: 1 }, { w: 1 }, { w: 1.5, role: "mod" },
    ]),
    buildRow(1, -1, -3.75, [
      { w: 1 }, { w: 1 }, { w: 1 }, { w: 1 }, { w: 1 }, { w: 1 }, { w: 1.5, role: "mod" },
    ]),
    buildRow(2, 0, -3.75, [
      { w: 1 }, { w: 1 }, { w: 1 }, { w: 1 }, { w: 1 }, { w: 2.25, role: "accent" },
    ]),
    buildRow(3, 1, -3.75, [
      { w: 1 }, { w: 1 }, { w: 1 }, { w: 1 }, { w: 1 }, { w: 2.5, role: "mod" },
    ]),
    buildRow(4, 2, -3.75, [
      { w: 2, role: "accent" }, { w: 1.5, role: "accent" },
      { w: 0, gap: 1.5 },
      { w: 1.25, role: "mod" }, { w: 1.25, role: "mod" },
    ]),
  ].flat();

  return {
    keys: [
      ...leftKeys.map((k) => ({ ...k, halfOffsetX: -1 })),
      ...rightKeys.map((k) => ({ ...k, halfOffsetX: 1 })),
    ],
    totalUnitsX: 7.5,
    totalUnitsZ: 5.2,
  };
}

export function KeyboardModel({
  item,
  w,
  d,
  h,
  lightingMood,
  reducedMotion = false,
  deskWidthCm = 160,
  deskDepthCm = 80,
  isLowEnd = false,
}: {
  item: DeskItem;
  w: number;
  d: number;
  h: number;
  lightingMood: LightingMood;
  reducedMotion?: boolean;
  deskWidthCm?: number;
  deskDepthCm?: number;
  isLowEnd?: boolean;
}) {
  const style: KeyboardStyleKind = item.keyboardStyle ?? "tkl";
  const rgbMap = useMemo(() => getKeyboardRgbGlowTexture("tkl"), []);
  const glowTex = useMemo(() => getRgbGlowTexture(), []);
  const hasWrist = Boolean(item.wristRest);
  const bodyD = hasWrist ? Math.max(0.08, d - 0.07) : d;
  const bodyZ = hasWrist ? -0.035 : 0;
  const frameColor = item.finishColor ?? "#222832";
  const accentColor = item.accentColor ?? "#e58f3c";
  const rgbOn = Boolean(item.rgbEnabled);
  const isDark = lightingMood === "late_night";

  const { alphaKeys, modKeys, accentKeys, totalUnitsX, totalUnitsZ } = useMemo(() => {
    const layout = buildKeyboardLayout(style);
    return {
      alphaKeys: layout.keys.filter((k) => k.role === "alpha"),
      modKeys: layout.keys.filter((k) => k.role === "mod"),
      accentKeys: layout.keys.filter((k) => k.role === "accent"),
      totalUnitsX: layout.totalUnitsX,
      totalUnitsZ: layout.totalUnitsZ,
    };
  }, [style]);

  const alphaRef = useRef<THREE.InstancedMesh>(null);
  const modRef = useRef<THREE.InstancedMesh>(null);
  const accentRef = useRef<THREE.InstancedMesh>(null);
  const rgbGlowMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const rgbPlateMeshRef = useRef<THREE.Mesh>(null);
  const rgbPlateMatRef = useRef<THREE.MeshPhysicalMaterial>(null);
  const rgbEffectsGroupRef = useRef<THREE.Group>(null);
  const stripMatsRef = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const rgbMixRef = useRef(rgbOn ? 1 : 0);
  const rgbScratch = useRef(new THREE.Color());
  const rgbAccumRef = useRef(0);

  const keycapGeo = useMemo(() => {
    const geo = new THREE.CylinderGeometry(0.54, 0.7, 1, 4, 1);
    geo.rotateY(Math.PI / 4);
    geo.computeVertexNormals();
    return geo;
  }, []);

  const isSplit = style === "ergo_split";
  const halfW = isSplit ? w * 0.44 : w;
  const halfOffset = isSplit ? w * 0.275 : 0;
  const keyAreaW = (isSplit ? halfW : w) * 0.92;
  const keyAreaD = bodyD * 0.85;
  const uW = keyAreaW / totalUnitsX;
  const uD = keyAreaD / totalUnitsZ;
  const keyH = Math.max(0.0065, h * 0.28);
  const plateY = h * 0.68;

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const q = new THREE.Quaternion();
    const euler = new THREE.Euler();

    const populate = (mesh: THREE.InstancedMesh | null, list: KeyCapSpec[]) => {
      if (!mesh) return;
      list.forEach((k, idx) => {
        const localX = k.uX * uW;
        const localZ = k.uZ * uD;
        const rowLift = Math.max(0, (3 - k.row) * 0.0007);
        const localY = plateY + keyH * 0.5 + rowLift;

        if (isSplit && k.halfOffsetX) {
          const sign = k.halfOffsetX < 0 ? -1 : 1;
          const yaw = sign * -0.14;
          const tent = sign * -0.05;
          euler.set(0.06, yaw, tent, "YXZ");
          q.setFromEuler(euler);
          const pos = new THREE.Vector3(localX, localY, localZ).applyQuaternion(q);
          dummy.position.set(sign * halfOffset + pos.x, pos.y, pos.z);
          dummy.quaternion.copy(q);
        } else {
          dummy.position.set(localX, localY, localZ);
          dummy.rotation.set(0.055, 0, 0);
        }
        dummy.scale.set(k.uW * uW * 0.88, keyH, k.uD * uD * 0.86);
        dummy.updateMatrix();
        mesh.setMatrixAt(idx, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    };

    populate(alphaRef.current, alphaKeys);
    populate(modRef.current, modKeys);
    populate(accentRef.current, accentKeys);
  }, [alphaKeys, modKeys, accentKeys, uW, uD, keyH, plateY, isSplit, halfOffset]);

  useFrame(({ clock }, delta) => {
    const target = rgbOn ? 1 : 0;
    const prevMix = rgbMixRef.current;
    const nextMix = reducedMotion
      ? target
      : THREE.MathUtils.damp(prevMix, target, 6.5, Math.min(delta, 0.05));
    const settled = Math.abs(nextMix - target) < 0.002;
    const curMix = settled ? target : nextMix;
    rgbMixRef.current = curMix;
    const active = curMix > 0.005;
    const transitioning = Math.abs(curMix - prevMix) > 0.0001 || (settled && prevMix !== target);

    if (transitioning || active) {
      if (rgbPlateMeshRef.current) rgbPlateMeshRef.current.visible = active;
      if (rgbPlateMatRef.current) {
        rgbPlateMatRef.current.opacity = curMix;
        rgbPlateMatRef.current.emissiveIntensity = (isDark ? 2.6 : 1.7) * curMix;
      }
      if (rgbEffectsGroupRef.current) rgbEffectsGroupRef.current.visible = active;
      if (rgbGlowMatRef.current) {
        rgbGlowMatRef.current.opacity = (isDark ? 0.5 : 0.24) * curMix;
      }
      const stripInt = (isDark ? 2.5 : 1.45) * curMix;
      stripMatsRef.current.forEach((mat) => {
        if (mat) mat.emissiveIntensity = stripInt;
      });
    }

    if (!active || reducedMotion) return;
    rgbAccumRef.current += delta;
    if (rgbAccumRef.current < (isLowEnd ? 0.12 : 0.06)) return;
    rgbAccumRef.current = 0;
    const hue = (clock.getElapsedTime() * 0.14) % 1;
    rgbScratch.current.setHSL(hue, 0.92, 0.6);
    if (rgbGlowMatRef.current) {
      rgbGlowMatRef.current.color.copy(rgbScratch.current);
    }
    stripMatsRef.current.forEach((mat, idx) => {
      if (!mat) return;
      const stripHue = (hue + idx * 0.22) % 1;
      rgbScratch.current.setHSL(stripHue, 0.95, 0.58);
      mat.color.copy(rgbScratch.current);
      mat.emissive.copy(rgbScratch.current);
    });
  });

  const alphaColor = style === "custom_mech" ? "#e5e0d8" : style === "compact_60" ? "#2a303c" : "#1e232d";
  const modColor = style === "custom_mech" ? "#3b4252" : style === "compact_60" ? "#161922" : "#141820";
  const rgbInt = rgbOn ? (isDark ? 2.5 : 1.45) : 0;

  return (
    <group>
      <group position={[0, 0, bodyZ]}>
        {isSplit ? (
          <>
            {([-1, 1] as const).map((sign) => (
              <group
                key={sign}
                position={[sign * halfOffset, 0, 0]}
                rotation={[0.05, sign * -0.14, sign * -0.05]}
              >
                <mesh
                  position={[0, h * 0.34, 0]}
                  geometry={getRoundedBoxGeometry(halfW, h * 0.64, bodyD, 0.004)}
                  castShadow
                  receiveShadow
                >
                  <meshPhysicalMaterial color={frameColor} metalness={0.76} roughness={0.32} clearcoat={0.22} />
                </mesh>
                <mesh position={[0, plateY - 0.001, 0]}>
                  <boxGeometry args={[halfW * 0.92, 0.003, bodyD * 0.86]} />
                  <meshPhysicalMaterial color="#101319" metalness={0.4} roughness={0.45} />
                </mesh>
              </group>
            ))}
            <mesh position={[0, h * 0.55, -bodyD * 0.28]} rotation={[Math.PI * 0.38, 0, 0]} castShadow>
              <torusGeometry args={[w * 0.095, 0.0026, 8, 20, Math.PI]} />
              <meshStandardMaterial color="#181c24" roughness={0.5} metalness={0.2} />
            </mesh>
          </>
        ) : (
          <>
            <mesh
              position={[0, h * 0.34, 0]}
              rotation={[0.05, 0, 0]}
              geometry={getRoundedBoxGeometry(w, h * 0.64, bodyD, 0.0035)}
              castShadow
              receiveShadow
            >
              <meshPhysicalMaterial
                color={frameColor}
                metalness={style === "compact_60" ? 0.35 : 0.78}
                roughness={style === "compact_60" ? 0.4 : 0.28}
                clearcoat={0.28}
              />
            </mesh>

            <mesh position={[0, plateY - 0.001, 0]} rotation={[0.05, 0, 0]}>
              <boxGeometry args={[w * 0.94, 0.003, bodyD * 0.88]} />
              <meshPhysicalMaterial
                color={style === "tkl" ? "#94a3b8" : "#11151c"}
                metalness={style === "tkl" ? 0.85 : 0.3}
                roughness={style === "tkl" ? 0.25 : 0.5}
              />
            </mesh>

            {style === "compact_60" && (
              <mesh position={[0, h * 0.14, 0]} rotation={[0.05, 0, 0]}>
                <boxGeometry args={[w * 1.005, h * 0.16, bodyD * 1.005]} />
                <meshPhysicalMaterial
                  color="#cbd5e1"
                  roughness={0.25}
                  transmission={0.55}
                  transparent
                  opacity={0.75}
                />
              </mesh>
            )}

            {style === "custom_mech" && (
              <>
                <mesh
                  position={[w * 0.425, plateY + keyH * 0.75, -bodyD * 0.34]}
                  castShadow
                >
                  <cylinderGeometry args={[0.009, 0.0095, keyH * 1.4, 20]} />
                  <meshPhysicalMaterial color="#d4a359" metalness={0.92} roughness={0.2} />
                </mesh>
                <mesh
                  position={[w * 0.33, plateY + 0.002, -bodyD * 0.34]}
                  rotation={[-Math.PI / 2 + 0.05, 0, 0]}
                >
                  <planeGeometry args={[0.02, 0.011]} />
                  <meshStandardMaterial
                    color={accentColor}
                    emissive={accentColor}
                    emissiveIntensity={isDark ? 1.4 : 0.75}
                    roughness={0.2}
                  />
                </mesh>
                <mesh position={[0, h * 0.32, -bodyD * 0.502]} rotation={[0.05, 0, 0]}>
                  <boxGeometry args={[w * 0.52, h * 0.24, 0.003]} />
                  <meshPhysicalMaterial color="#d4a359" metalness={0.92} roughness={0.22} />
                </mesh>
                <group position={[-w * 0.32, h * 0.22, -bodyD * 0.55]}>
                  <mesh rotation={[Math.PI / 2, 0, 0]}>
                    <cylinderGeometry args={[0.003, 0.003, 0.016, 10]} />
                    <meshPhysicalMaterial color="#cbd5e1" metalness={0.9} roughness={0.2} />
                  </mesh>
                  <mesh position={[0.032, 0, -0.012]} rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[0.0055, 0.0055, 0.052, 12]} />
                    <meshStandardMaterial color={accentColor} roughness={0.55} />
                  </mesh>
                  <mesh position={[0.072, 0, -0.012]} rotation={[0, 0, Math.PI / 2]}>
                    <cylinderGeometry args={[0.0042, 0.0042, 0.02, 12]} />
                    <meshPhysicalMaterial color="#94a3b8" metalness={0.92} roughness={0.18} />
                  </mesh>
                </group>
              </>
            )}

            {style === "full" && (
              <>
                <mesh
                  position={[w * 0.44, plateY + 0.004, -bodyD * 0.37]}
                  rotation={[0, 0, Math.PI / 2]}
                >
                  <cylinderGeometry args={[0.0045, 0.0045, 0.022, 14]} />
                  <meshPhysicalMaterial color="#cbd5e1" metalness={0.9} roughness={0.22} />
                </mesh>
                {([-1, 0, 1] as const).map((i) => (
                  <mesh key={i} position={[w * 0.35 + i * 0.008, plateY + 0.0025, -bodyD * 0.37]}>
                    <boxGeometry args={[0.0025, 0.002, 0.004]} />
                    <meshStandardMaterial
                      color={i === 0 ? "#5ec79a" : "#334155"}
                      emissive={i === 0 ? "#5ec79a" : "#000000"}
                      emissiveIntensity={i === 0 ? 1.2 : 0}
                    />
                  </mesh>
                ))}
              </>
            )}

            {style === "tkl" && (
              <>
                {([-1, 0, 1] as const).map((i) => (
                  <mesh key={i} position={[w * 0.37 + i * 0.007, plateY + 0.0025, -bodyD * 0.36]}>
                    <boxGeometry args={[0.0022, 0.002, 0.0035]} />
                    <meshStandardMaterial
                      color={i === -1 ? accentColor : "#334155"}
                      emissive={i === -1 ? accentColor : "#000000"}
                      emissiveIntensity={i === -1 ? 1.1 : 0}
                    />
                  </mesh>
                ))}
              </>
            )}

            <mesh
              ref={rgbPlateMeshRef}
              visible={rgbOn}
              position={[0, plateY + 0.001, 0]}
              rotation={[-Math.PI / 2 + 0.05, 0, 0]}
              userData={{ skipToon: true, skipOutline: true }}
            >
              <planeGeometry args={[w * 0.92, bodyD * 0.84]} />
              <meshPhysicalMaterial
                ref={rgbPlateMatRef}
                map={rgbMap}
                emissiveMap={rgbMap}
                emissive="#ffffff"
                emissiveIntensity={rgbOn ? (isDark ? 2.6 : 1.7) : 0}
                transparent
                opacity={rgbOn ? 1 : 0}
                depthWrite={false}
                polygonOffset
                polygonOffsetFactor={-1}
                roughness={0.35}
              />
            </mesh>
          </>
        )}

        <instancedMesh
          ref={alphaRef}
          args={[keycapGeo, undefined, alphaKeys.length]}
          castShadow
          receiveShadow
          userData={{ skipOutline: true }}
        >
          <meshPhysicalMaterial color={alphaColor} roughness={0.44} metalness={0.05} clearcoat={0.12} />
        </instancedMesh>
        <instancedMesh
          ref={modRef}
          args={[keycapGeo, undefined, modKeys.length]}
          castShadow
          receiveShadow
          userData={{ skipOutline: true }}
        >
          <meshPhysicalMaterial color={modColor} roughness={0.46} metalness={0.08} clearcoat={0.12} />
        </instancedMesh>
        <instancedMesh
          ref={accentRef}
          args={[keycapGeo, undefined, accentKeys.length]}
          castShadow
          receiveShadow
          userData={{ skipOutline: true }}
        >
          <meshPhysicalMaterial color={accentColor} roughness={0.38} metalness={0.1} clearcoat={0.2} />
        </instancedMesh>

        <group ref={rgbEffectsGroupRef} visible={rgbOn}>
          <mesh
            position={[0, h * 0.16, bodyD / 2 + 0.001]}
            userData={{ skipToon: true, skipOutline: true }}
          >
            <boxGeometry args={[w * 0.92, 0.0032, 0.0018]} />
            <meshStandardMaterial
              ref={(m) => {
                stripMatsRef.current[0] = m;
              }}
              color="#38bdf8"
              emissive="#38bdf8"
              emissiveIntensity={rgbInt}
              roughness={0.25}
            />
          </mesh>
          <mesh
            position={[-w / 2 - 0.001, h * 0.16, 0]}
            userData={{ skipToon: true, skipOutline: true }}
          >
            <boxGeometry args={[0.0018, 0.0032, bodyD * 0.88]} />
            <meshStandardMaterial
              ref={(m) => {
                stripMatsRef.current[1] = m;
              }}
              color="#a855f7"
              emissive="#a855f7"
              emissiveIntensity={rgbInt}
              roughness={0.25}
            />
          </mesh>
          <mesh
            position={[w / 2 + 0.001, h * 0.16, 0]}
            userData={{ skipToon: true, skipOutline: true }}
          >
            <boxGeometry args={[0.0018, 0.0032, bodyD * 0.88]} />
            <meshStandardMaterial
              ref={(m) => {
                stripMatsRef.current[2] = m;
              }}
              color="#f43f5e"
              emissive="#f43f5e"
              emissiveIntensity={rgbInt}
              roughness={0.25}
            />
          </mesh>
          <SurfaceGlowPlane
            glowTex={glowTex}
            color="#38bdf8"
            opacity={rgbOn ? (isDark ? 0.5 : 0.24) : 0}
            size={[w * 1.38, bodyD * 1.55]}
            localOffset={[0, bodyZ]}
            localY={0.0018}
            itemXCm={item.xCm}
            itemZCm={item.zCm}
            itemRotDeg={item.rotationDeg}
            deskWidthCm={deskWidthCm}
            deskDepthCm={deskDepthCm}
            clipToDesk={item.placement === "on_desk"}
            materialRef={rgbGlowMatRef}
          />
        </group>
      </group>

      {hasWrist &&
        (isSplit ? (
          ([-1, 1] as const).map((sign) => (
            <mesh
              key={sign}
              position={[sign * halfOffset, h * 0.28, bodyD / 2 + 0.006]}
              rotation={[0.04, sign * -0.14, 0]}
              geometry={getRoundedBoxGeometry(halfW, h * 0.52, 0.064, 0.004)}
              castShadow
              receiveShadow
            >
              <meshPhysicalMaterial color="#1a1d24" roughness={0.82} metalness={0.04} sheen={0.3} />
            </mesh>
          ))
        ) : (
          <mesh
            position={[0, h * 0.28, bodyD / 2 + 0.006]}
            geometry={getRoundedBoxGeometry(w, h * 0.52, 0.064, 0.004)}
            castShadow
            receiveShadow
          >
            <meshPhysicalMaterial color="#1a1d24" roughness={0.82} metalness={0.04} sheen={0.3} />
          </mesh>
        ))}
    </group>
  );
}

export function MouseModel({
  item,
  w,
  d,
  h,
  lightingMood = "late_night",
  reducedMotion = false,
  isLowEnd = false,
}: {
  item: DeskItem;
  w: number;
  d: number;
  h: number;
  lightingMood?: LightingMood;
  reducedMotion?: boolean;
  isLowEnd?: boolean;
}) {
  const style = item.mouseStyle ?? "ergo";
  const color = item.finishColor ?? "#1f242d";
  const accent = item.accentColor ?? "#38bdf8";
  const rgbOn = Boolean(item.rgbEnabled);
  const isDark = lightingMood === "late_night";
  const rgbGroupRef = useRef<THREE.Group>(null);
  const rgbMatsRef = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const rgbMixRef = useRef(rgbOn ? 1 : 0);
  const rgbScratch = useRef(new THREE.Color());
  const rgbAccumRef = useRef(0);

  useFrame(({ clock }, delta) => {
    const target = rgbOn ? 1 : 0;
    const prevMix = rgbMixRef.current;
    const nextMix = reducedMotion
      ? target
      : THREE.MathUtils.damp(prevMix, target, 6.5, Math.min(delta, 0.05));
    const settled = Math.abs(nextMix - target) < 0.002;
    const curMix = settled ? target : nextMix;
    rgbMixRef.current = curMix;
    const active = curMix > 0.005;
    const transitioning = Math.abs(curMix - prevMix) > 0.0001 || (settled && prevMix !== target);

    if (transitioning || active) {
      if (rgbGroupRef.current) rgbGroupRef.current.visible = active;
      const intensity = (isDark ? 2.4 : 1.5) * curMix;
      rgbMatsRef.current.forEach((mat) => {
        if (mat) mat.emissiveIntensity = intensity;
      });
    }

    if (!active || reducedMotion) return;
    rgbAccumRef.current += delta;
    if (rgbAccumRef.current < (isLowEnd ? 0.12 : 0.06)) return;
    rgbAccumRef.current = 0;
    const hue = (clock.getElapsedTime() * 0.16) % 1;
    rgbMatsRef.current.forEach((mat, idx) => {
      if (!mat) return;
      rgbScratch.current.setHSL((hue + idx * 0.18) % 1, 0.95, 0.58);
      mat.color.copy(rgbScratch.current);
      mat.emissive.copy(rgbScratch.current);
    });
  });

  const rgbIntensity = rgbOn ? (isDark ? 2.4 : 1.5) : 0;

  if (style === "gaming") {
    return (
      <group>
        {/* Base chassis + PTFE glide skates */}
        <mesh position={[0, 0.0035, 0]} scale={[w * 0.47, 0.007, d * 0.48]} receiveShadow>
          <cylinderGeometry args={[1, 1, 1, 24]} />
          <meshPhysicalMaterial color="#101318" roughness={0.55} metalness={0.22} />
        </mesh>
        {([-1, 1] as const).map((sz) => (
          <mesh key={sz} position={[0, 0.0012, sz * d * 0.36]}>
            <boxGeometry args={[w * 0.48, 0.002, d * 0.08]} />
            <meshPhysicalMaterial color="#e2e8f0" roughness={0.2} metalness={0.05} />
          </mesh>
        ))}

        {/* Symmetrical low-hump shell */}
        <mesh position={[0, h * 0.4, d * 0.04]} scale={[w * 0.47, h * 0.54, d * 0.46]} castShadow receiveShadow>
          <sphereGeometry args={[1, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
          <meshPhysicalMaterial color={color} roughness={0.34} metalness={0.14} clearcoat={0.22} />
        </mesh>

        {/* Separated left & right trigger paddles */}
        {([-1, 1] as const).map((side) => (
          <mesh
            key={side}
            position={[side * w * 0.21, h * 0.58, -d * 0.25]}
            rotation={[0.24, 0, side * -0.05]}
            geometry={getRoundedBoxGeometry(w * 0.36, h * 0.18, d * 0.38, 0.004)}
            castShadow
          >
            <meshPhysicalMaterial color={color} roughness={0.28} metalness={0.18} clearcoat={0.35} />
          </mesh>
        ))}

        {/* Center split groove */}
        <mesh position={[0, h * 0.72, -d * 0.24]} rotation={[0.24, 0, 0]}>
          <boxGeometry args={[0.0025, 0.005, d * 0.36]} />
          <meshStandardMaterial color="#090b0f" />
        </mesh>

        {/* Vented honeycomb-style recessed rear palm inlay */}
        <mesh position={[0, h * 0.73, d * 0.19]} rotation={[0.36, 0, 0]} scale={[w * 0.3, h * 0.14, d * 0.22]}>
          <sphereGeometry args={[1, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
          <meshPhysicalMaterial color="#0e1117" roughness={0.6} metalness={0.25} />
        </mesh>
        {([-1, 0, 1] as const).map((i) => (
          <mesh key={i} position={[0, h * 0.8 + (1 - Math.abs(i)) * 0.002, d * (0.13 + i * 0.05)]} rotation={[0.36, 0, 0]}>
            <boxGeometry args={[w * 0.34, 0.002, 0.003]} />
            <meshStandardMaterial color={color} roughness={0.35} metalness={0.2} />
          </mesh>
        ))}

        {/* Notched rubberized scroll wheel + DPI switch */}
        <mesh position={[0, h * 0.78, -d * 0.23]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.0065, 0.0065, 0.0075, 18]} />
          <meshPhysicalMaterial color="#1e242e" roughness={0.7} metalness={0.2} />
        </mesh>
        <mesh position={[0, h * 0.78, -d * 0.23]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.0045, 0.0045, 0.0085, 14]} />
          <meshPhysicalMaterial color="#94a3b8" metalness={0.9} roughness={0.2} />
        </mesh>
        <mesh position={[0, h * 0.86, -d * 0.08]}>
          <boxGeometry args={[0.004, 0.004, 0.009]} />
          <meshPhysicalMaterial color="#64748b" metalness={0.7} roughness={0.3} />
        </mesh>

        {/* Twin left-side thumb buttons */}
        {([-1, 1] as const).map((idx) => (
          <mesh
            key={idx}
            position={[-w * 0.45, h * 0.46, -d * 0.06 + idx * d * 0.095]}
            geometry={getRoundedBoxGeometry(0.003, 0.0055, d * 0.12, 0.001)}
          >
            <meshPhysicalMaterial color="#334155" metalness={0.5} roughness={0.3} />
          </mesh>
        ))}

        <group ref={rgbGroupRef} visible={rgbOn}>
          <mesh position={[0, h * 0.78, -d * 0.23]} rotation={[0, Math.PI / 2, 0]} userData={{ skipToon: true, skipOutline: true }}>
            <torusGeometry args={[0.0068, 0.0014, 8, 18]} />
            <meshStandardMaterial
              ref={(m) => { rgbMatsRef.current[0] = m; }}
              color="#38bdf8"
              emissive="#38bdf8"
              emissiveIntensity={rgbIntensity}
              roughness={0.25}
            />
          </mesh>
          <mesh position={[0, h * 0.84, d * 0.16]} rotation={[0.36, 0, 0]} userData={{ skipToon: true, skipOutline: true }}>
            <boxGeometry args={[w * 0.26, 0.0025, 0.006]} />
            <meshStandardMaterial
              ref={(m) => { rgbMatsRef.current[1] = m; }}
              color="#a855f7"
              emissive="#a855f7"
              emissiveIntensity={rgbIntensity}
              roughness={0.25}
            />
          </mesh>
          <mesh position={[0, 0.005, 0]} scale={[w * 0.48, d * 0.49, 0.04]} rotation={[Math.PI / 2, 0, 0]} userData={{ skipToon: true, skipOutline: true }}>
            <torusGeometry args={[1, 0.045, 8, 28]} />
            <meshStandardMaterial
              ref={(m) => { rgbMatsRef.current[2] = m; }}
              color="#f43f5e"
              emissive="#f43f5e"
              emissiveIntensity={rgbIntensity}
              roughness={0.25}
            />
          </mesh>
        </group>
      </group>
    );
  }

  if (style === "minimal") {
    return (
      <group>
        {/* Anodized aluminum ultra-slim wedge base */}
        <mesh position={[0, h * 0.28, 0]} scale={[w * 0.49, h * 0.36, d * 0.49]} castShadow receiveShadow>
          <cylinderGeometry args={[0.96, 1, 1, 28]} />
          <meshPhysicalMaterial color="#cbd5e1" metalness={0.86} roughness={0.24} clearcoat={0.2} />
        </mesh>
        {/* Seamless curved glass/acrylic multi-touch top shell */}
        <mesh position={[0, h * 0.42, 0]} scale={[w * 0.485, h * 0.56, d * 0.485]} castShadow receiveShadow>
          <sphereGeometry args={[1, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.48]} />
          <meshPhysicalMaterial color={color} roughness={0.08} metalness={0.12} clearcoat={0.95} clearcoatRoughness={0.06} />
        </mesh>
        {/* Subtle top micro-groove */}
        <mesh position={[0, h * 0.94, -d * 0.2]}>
          <boxGeometry args={[0.0014, 0.0015, d * 0.22]} />
          <meshStandardMaterial color="#0b0d12" transparent opacity={0.55} />
        </mesh>
        {/* Low-profile PTFE runner rails */}
        {([-1, 1] as const).map((side) => (
          <mesh key={side} position={[side * w * 0.32, 0.001, 0]}>
            <boxGeometry args={[0.004, 0.002, d * 0.64]} />
            <meshStandardMaterial color="#181c24" roughness={0.4} />
          </mesh>
        ))}

        <group ref={rgbGroupRef} visible={rgbOn}>
          <mesh position={[0, h * 0.96, -d * 0.26]} userData={{ skipToon: true, skipOutline: true }}>
            <boxGeometry args={[w * 0.28, 0.0018, 0.003]} />
            <meshStandardMaterial
              ref={(m) => { rgbMatsRef.current[0] = m; }}
              color="#38bdf8"
              emissive="#38bdf8"
              emissiveIntensity={rgbIntensity}
              roughness={0.25}
            />
          </mesh>
          <mesh position={[0, h * 0.72, d * 0.26]} rotation={[0.25, 0, 0]} userData={{ skipToon: true, skipOutline: true }}>
            <boxGeometry args={[w * 0.22, 0.0018, 0.003]} />
            <meshStandardMaterial
              ref={(m) => { rgbMatsRef.current[1] = m; }}
              color="#a855f7"
              emissive="#a855f7"
              emissiveIntensity={rgbIntensity}
              roughness={0.25}
            />
          </mesh>
          <mesh position={[0, h * 0.26, 0]} scale={[w * 0.5, d * 0.5, 0.04]} rotation={[Math.PI / 2, 0, 0]} userData={{ skipToon: true, skipOutline: true }}>
            <torusGeometry args={[1, 0.032, 8, 28]} />
            <meshStandardMaterial
              ref={(m) => { rgbMatsRef.current[2] = m; }}
              color="#f43f5e"
              emissive="#f43f5e"
              emissiveIntensity={rgbIntensity}
              roughness={0.25}
            />
          </mesh>
        </group>
      </group>
    );
  }

  if (style === "vertical") {
    return (
      <group>
        {/* Contoured base plate */}
        <mesh position={[0, 0.0045, 0]} scale={[w * 0.49, 0.009, d * 0.49]} receiveShadow castShadow>
          <cylinderGeometry args={[0.96, 1, 1, 24]} />
          <meshPhysicalMaterial color="#12151b" roughness={0.55} metalness={0.25} />
        </mesh>

        {/* 57-degree tilted ergonomic handshake body */}
        <group position={[0, h * 0.46, 0]} rotation={[0, 0, -0.42]}>
          <mesh scale={[w * 0.34, h * 0.48, d * 0.44]} castShadow receiveShadow>
            <sphereGeometry args={[1, 24, 18]} />
            <meshPhysicalMaterial color={color} roughness={0.36} metalness={0.14} clearcoat={0.25} />
          </mesh>

          {/* Angled right-slope click paddles */}
          {([-1, 1] as const).map((idx) => (
            <mesh
              key={idx}
              position={[w * 0.26, idx * h * 0.14, -d * 0.18]}
              rotation={[0.14, 0.12, -0.15]}
              geometry={getRoundedBoxGeometry(0.008, h * 0.22, d * 0.36, 0.003)}
              castShadow
            >
              <meshPhysicalMaterial color={color} roughness={0.3} metalness={0.18} clearcoat={0.3} />
            </mesh>
          ))}

          {/* Side-mounted knurled aluminum scroll wheel */}
          <mesh position={[w * 0.3, h * 0.01, -d * 0.24]} rotation={[0, 0, 0]} castShadow>
            <cylinderGeometry args={[0.007, 0.007, 0.0075, 18]} />
            <meshPhysicalMaterial color="#cbd5e1" metalness={0.92} roughness={0.2} />
          </mesh>

          {/* Top metallic DPI/pair button */}
          <mesh position={[0, h * 0.47, -d * 0.05]}>
            <cylinderGeometry args={[0.0055, 0.0055, 0.005, 14]} />
            <meshPhysicalMaterial color="#94a3b8" metalness={0.85} roughness={0.22} />
          </mesh>

          {/* Left thumb groove + twin side buttons */}
          <mesh position={[-w * 0.28, -h * 0.06, -d * 0.02]} scale={[0.008, h * 0.2, d * 0.24]}>
            <sphereGeometry args={[1, 12, 10]} />
            <meshPhysicalMaterial color="#11141a" roughness={0.75} metalness={0.08} />
          </mesh>
          {([-1, 1] as const).map((idx) => (
            <mesh
              key={idx}
              position={[-w * 0.31, h * 0.08, -d * 0.04 + idx * d * 0.1]}
              geometry={getRoundedBoxGeometry(0.0035, 0.007, d * 0.11, 0.001)}
            >
              <meshPhysicalMaterial color="#475569" metalness={0.6} roughness={0.3} />
            </mesh>
          ))}
        </group>

        <group ref={rgbGroupRef} visible={rgbOn}>
          <mesh position={[w * 0.12, h * 0.47, -d * 0.24]} rotation={[0, 0, -0.42]} userData={{ skipToon: true, skipOutline: true }}>
            <torusGeometry args={[0.0074, 0.0015, 8, 18]} />
            <meshStandardMaterial
              ref={(m) => { rgbMatsRef.current[0] = m; }}
              color="#38bdf8"
              emissive="#38bdf8"
              emissiveIntensity={rgbIntensity}
              roughness={0.25}
            />
          </mesh>
          <mesh position={[-w * 0.14, h * 0.68, d * 0.18]} rotation={[0.3, 0, -0.42]} userData={{ skipToon: true, skipOutline: true }}>
            <boxGeometry args={[0.004, h * 0.28, 0.004]} />
            <meshStandardMaterial
              ref={(m) => { rgbMatsRef.current[1] = m; }}
              color="#a855f7"
              emissive="#a855f7"
              emissiveIntensity={rgbIntensity}
              roughness={0.25}
            />
          </mesh>
          <mesh position={[0, 0.006, 0]} scale={[w * 0.5, d * 0.5, 0.04]} rotation={[Math.PI / 2, 0, 0]} userData={{ skipToon: true, skipOutline: true }}>
            <torusGeometry args={[1, 0.042, 8, 28]} />
            <meshStandardMaterial
              ref={(m) => { rgbMatsRef.current[2] = m; }}
              color="#f43f5e"
              emissive="#f43f5e"
              emissiveIntensity={rgbIntensity}
              roughness={0.25}
            />
          </mesh>
        </group>
      </group>
    );
  }

  if (style === "trackball") {
    const ballR = Math.min(w, d) * 0.175;
    const ballPos: [number, number, number] = [-w * 0.23, h * 0.5, -d * 0.08];
    return (
      <group>
        {/* Contoured tilted palm base + metallic hinge plate */}
        <mesh position={[0, 0.0045, 0]} scale={[w * 0.49, 0.009, d * 0.48]} receiveShadow>
          <cylinderGeometry args={[0.98, 1, 1, 26]} />
          <meshPhysicalMaterial color="#141820" roughness={0.55} metalness={0.35} />
        </mesh>
        <mesh position={[w * 0.04, h * 0.4, d * 0.06]} rotation={[0, 0, -0.18]} scale={[w * 0.44, h * 0.48, d * 0.45]} castShadow receiveShadow>
          <sphereGeometry args={[1, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
          <meshPhysicalMaterial color={color} roughness={0.34} metalness={0.15} clearcoat={0.25} />
        </mesh>

        {/* Left thumb shelf extension */}
        <mesh position={[-w * 0.22, h * 0.26, -d * 0.02]} scale={[w * 0.28, h * 0.26, d * 0.36]} castShadow receiveShadow>
          <sphereGeometry args={[1, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
          <meshPhysicalMaterial color="#161a22" roughness={0.65} metalness={0.1} />
        </mesh>

        {/* Machined metallic socket collar + glossy thumb trackball sphere */}
        <mesh position={ballPos} rotation={[Math.PI / 2, 0, -0.25]}>
          <torusGeometry args={[ballR * 1.03, 0.0028, 10, 24]} />
          <meshPhysicalMaterial color="#94a3b8" metalness={0.9} roughness={0.2} />
        </mesh>
        <mesh position={ballPos} castShadow>
          <sphereGeometry args={[ballR, 24, 18]} />
          <meshPhysicalMaterial color={accent} roughness={0.06} metalness={0.08} clearcoat={1} clearcoatRoughness={0.04} />
        </mesh>

        {/* Twin sculpted click paddles on right side */}
        {([-1, 1] as const).map((side) => (
          <mesh
            key={side}
            position={[w * 0.08 + side * w * 0.13, h * 0.64, -d * 0.25]}
            rotation={[0.2, 0, -0.18]}
            geometry={getRoundedBoxGeometry(w * 0.22, h * 0.14, d * 0.34, 0.003)}
            castShadow
          >
            <meshPhysicalMaterial color={color} roughness={0.28} metalness={0.18} clearcoat={0.32} />
          </mesh>
        ))}

        {/* Compact center scroll wheel + precision mode button */}
        <mesh position={[w * 0.08, h * 0.72, -d * 0.24]} rotation={[0, 0, Math.PI / 2 - 0.18]} castShadow>
          <cylinderGeometry args={[0.006, 0.006, 0.008, 16]} />
          <meshPhysicalMaterial color="#cbd5e1" metalness={0.92} roughness={0.2} />
        </mesh>
        <mesh position={[-w * 0.14, h * 0.48, -d * 0.3]}>
          <cylinderGeometry args={[0.004, 0.004, 0.004, 12]} />
          <meshPhysicalMaterial color="#64748b" metalness={0.75} roughness={0.3} />
        </mesh>

        <group ref={rgbGroupRef} visible={rgbOn}>
          <mesh position={ballPos} rotation={[Math.PI / 2, 0, -0.25]} userData={{ skipToon: true, skipOutline: true }}>
            <torusGeometry args={[ballR * 1.12, 0.0018, 8, 24]} />
            <meshStandardMaterial
              ref={(m) => { rgbMatsRef.current[0] = m; }}
              color="#38bdf8"
              emissive="#38bdf8"
              emissiveIntensity={rgbIntensity}
              roughness={0.25}
            />
          </mesh>
          <mesh position={[w * 0.08, h * 0.72, -d * 0.24]} rotation={[0, Math.PI / 2, -0.18]} userData={{ skipToon: true, skipOutline: true }}>
            <torusGeometry args={[0.0064, 0.0014, 8, 18]} />
            <meshStandardMaterial
              ref={(m) => { rgbMatsRef.current[1] = m; }}
              color="#a855f7"
              emissive="#a855f7"
              emissiveIntensity={rgbIntensity}
              roughness={0.25}
            />
          </mesh>
          <mesh position={[0, 0.006, 0]} scale={[w * 0.5, d * 0.49, 0.04]} rotation={[Math.PI / 2, 0, 0]} userData={{ skipToon: true, skipOutline: true }}>
            <torusGeometry args={[1, 0.042, 8, 28]} />
            <meshStandardMaterial
              ref={(m) => { rgbMatsRef.current[2] = m; }}
              color="#f43f5e"
              emissive="#f43f5e"
              emissiveIntensity={rgbIntensity}
              roughness={0.25}
            />
          </mesh>
        </group>
      </group>
    );
  }

  // Default: "ergo" (MX Master style)
  return (
    <group>
      {/* Contoured base chassis */}
      <mesh position={[0, 0.004, 0]} scale={[w * 0.48, 0.008, d * 0.48]} receiveShadow>
        <cylinderGeometry args={[1, 1, 1, 24]} />
        <meshPhysicalMaterial color="#12151b" roughness={0.6} metalness={0.2} />
      </mesh>

      {/* Flared left thumb rest shelf */}
      <mesh position={[-w * 0.34, h * 0.16, d * 0.04]} scale={[w * 0.22, h * 0.2, d * 0.34]} castShadow receiveShadow>
        <sphereGeometry args={[1, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
        <meshPhysicalMaterial color="#151922" roughness={0.72} metalness={0.08} />
      </mesh>

      {/* Sculpted asymmetric palm arch */}
      <mesh position={[w * 0.05, h * 0.42, d * 0.04]} rotation={[0, 0, -0.14]} scale={[w * 0.42, h * 0.56, d * 0.46]} castShadow receiveShadow>
        <sphereGeometry args={[1, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.6]} />
        <meshPhysicalMaterial color={color} roughness={0.32} metalness={0.18} clearcoat={0.3} />
      </mesh>

      {/* Separated sculpted click paddles */}
      {([-1, 1] as const).map((side) => (
        <mesh
          key={side}
          position={[w * 0.05 + side * w * 0.17, h * 0.65, -d * 0.24]}
          rotation={[0.22, 0, -0.12]}
          geometry={getRoundedBoxGeometry(w * 0.28, h * 0.15, d * 0.36, 0.003)}
          castShadow
        >
          <meshPhysicalMaterial color={color} roughness={0.28} metalness={0.2} clearcoat={0.35} />
        </mesh>
      ))}
      <mesh position={[w * 0.05, h * 0.76, -d * 0.23]} rotation={[0.22, 0, -0.12]}>
        <boxGeometry args={[0.0022, 0.004, d * 0.34]} />
        <meshStandardMaterial color="#0b0d11" />
      </mesh>

      {/* Machined knurled metal scroll wheel + mode-shift button */}
      <mesh position={[w * 0.05, h * 0.81, -d * 0.22]} rotation={[0, 0, Math.PI / 2 - 0.12]} castShadow>
        <cylinderGeometry args={[0.0068, 0.0068, 0.0085, 18]} />
        <meshPhysicalMaterial color="#cbd5e1" metalness={0.94} roughness={0.18} />
      </mesh>
      <mesh position={[w * 0.05, h * 0.88, -d * 0.08]} rotation={[0, 0, -0.12]}>
        <boxGeometry args={[0.0045, 0.004, 0.009]} />
        <meshPhysicalMaterial color="#94a3b8" metalness={0.8} roughness={0.25} />
      </mesh>

      {/* Horizontal anodized thumb wheel + twin side back/forward buttons */}
      <mesh position={[-w * 0.35, h * 0.44, -d * 0.05]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.0045, 0.0045, 0.015, 14]} />
        <meshPhysicalMaterial color="#cbd5e1" metalness={0.9} roughness={0.22} />
      </mesh>
      {([-1, 1] as const).map((idx) => (
        <mesh
          key={idx}
          position={[-w * 0.34, h * 0.38, d * 0.07 + idx * d * 0.07]}
          geometry={getRoundedBoxGeometry(0.003, 0.0045, d * 0.09, 0.001)}
        >
          <meshPhysicalMaterial color="#475569" metalness={0.6} roughness={0.3} />
        </mesh>
      ))}

      <group ref={rgbGroupRef} visible={rgbOn}>
        <mesh position={[w * 0.05, h * 0.81, -d * 0.22]} rotation={[0, Math.PI / 2, -0.12]} userData={{ skipToon: true, skipOutline: true }}>
          <torusGeometry args={[0.0072, 0.0014, 8, 18]} />
          <meshStandardMaterial
            ref={(m) => { rgbMatsRef.current[0] = m; }}
            color="#38bdf8"
            emissive="#38bdf8"
            emissiveIntensity={rgbIntensity}
            roughness={0.25}
          />
        </mesh>
        <mesh position={[-w * 0.36, h * 0.24, d * 0.04]} rotation={[0, 0.15, 0]} userData={{ skipToon: true, skipOutline: true }}>
          <boxGeometry args={[0.003, 0.0025, d * 0.36]} />
          <meshStandardMaterial
            ref={(m) => { rgbMatsRef.current[1] = m; }}
            color="#a855f7"
            emissive="#a855f7"
            emissiveIntensity={rgbIntensity}
            roughness={0.25}
          />
        </mesh>
        <mesh position={[0, 0.0055, 0]} scale={[w * 0.49, d * 0.49, 0.04]} rotation={[Math.PI / 2, 0, 0]} userData={{ skipToon: true, skipOutline: true }}>
          <torusGeometry args={[1, 0.045, 8, 28]} />
          <meshStandardMaterial
            ref={(m) => { rgbMatsRef.current[2] = m; }}
            color="#f43f5e"
            emissive="#f43f5e"
            emissiveIntensity={rgbIntensity}
            roughness={0.25}
          />
        </mesh>
      </group>
    </group>
  );
}

export function MousepadModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const style: MousepadStyleKind = item.mousepadStyle ?? "fabric_stitched";
  const fabricMap = useMemo(() => getFabricTexture(), []);
  const padH = Math.max(0.0035, h);
  const finish = item.finishColor ?? (style === "leather_felt" ? "#2a2623" : style === "glass_speed" ? "#161b24" : "#ffffff");
  const accent = item.accentColor ?? "#38bdf8";
  const borderT = 0.0032;

  if (style === "glass_speed") {
    return (
      <group>
        {/* 4 low-profile silicone corner feet */}
        {([
          [-w * 0.44, -d * 0.42],
          [w * 0.44, -d * 0.42],
          [-w * 0.44, d * 0.42],
          [w * 0.44, d * 0.42],
        ] as const).map(([fx, fz], idx) => (
          <mesh key={idx} position={[fx, 0.0008, fz]}>
            <cylinderGeometry args={[0.008, 0.008, 0.0016, 10]} />
            <meshStandardMaterial color="#0b0e12" roughness={0.9} />
          </mesh>
        ))}
        {/* Tempered aluminosilicate esports glass slab */}
        <mesh position={[0, padH * 0.5 + 0.001, 0]} geometry={getRoundedBoxGeometry(w, padH, d, Math.min(padH * 0.45, 0.002))} receiveShadow>
          <meshPhysicalMaterial
            color={finish}
            roughness={0.08}
            metalness={0.18}
            clearcoat={1}
            clearcoatRoughness={0.05}
          />
        </mesh>
        {/* Subtle etched corner speed mark */}
        <mesh position={[w * 0.41, padH + 0.0012, d * 0.39]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.006, 0.0085, 16]} />
          <meshStandardMaterial color="#64748b" roughness={0.3} metalness={0.6} />
        </mesh>
      </group>
    );
  }

  if (style === "leather_felt") {
    return (
      <group>
        {/* Warm architectural wool felt base layer */}
        <mesh position={[0, padH * 0.35, 0]} geometry={getRoundedBoxGeometry(w, padH * 0.7, d, 0.002)} receiveShadow>
          <meshPhysicalMaterial color="#4a505c" map={fabricMap} roughness={0.95} metalness={0.01} sheen={0.5} />
        </mesh>
        {/* Inset stitched vegan-leather top desk pad */}
        <mesh position={[0, padH * 0.78, 0]} geometry={getRoundedBoxGeometry(w * 0.96, padH * 0.45, d * 0.94, 0.0018)} receiveShadow>
          <meshPhysicalMaterial color={finish} roughness={0.54} metalness={0.05} clearcoat={0.18} />
        </mesh>
        {/* Brass corner accent rivet */}
        <mesh position={[-w * 0.44, padH + 0.0005, d * 0.41]}>
          <cylinderGeometry args={[0.004, 0.004, 0.0012, 12]} />
          <meshPhysicalMaterial color="#c8a26a" metalness={0.9} roughness={0.22} />
        </mesh>
      </group>
    );
  }

  if (style === "rgb_edge") {
    const rgbCol = item.rgbEnabled ? accent : "#334155";
    const emissiveInt = item.rgbEnabled ? 2.1 : 0.35;
    return (
      <group>
        {/* Micro-textured dark gaming surface */}
        <mesh position={[0, padH * 0.5, 0]} receiveShadow>
          <boxGeometry args={[w - borderT * 2, padH, d - borderT * 2]} />
          <meshPhysicalMaterial color={finish === "#ffffff" ? "#1c212b" : finish} map={fabricMap} roughness={0.86} metalness={0.04} />
        </mesh>
        {/* Perimeter glowing fiber-optic RGB light-pipe */}
        <mesh position={[0, padH * 0.55, d * 0.5 - borderT * 0.5]} userData={{ skipToon: true }}>
          <boxGeometry args={[w, padH * 0.85, borderT]} />
          <meshStandardMaterial color={rgbCol} emissive={rgbCol} emissiveIntensity={emissiveInt} toneMapped={false} />
        </mesh>
        <mesh position={[0, padH * 0.55, -d * 0.5 + borderT * 0.5]} userData={{ skipToon: true }}>
          <boxGeometry args={[w, padH * 0.85, borderT]} />
          <meshStandardMaterial color={rgbCol} emissive={rgbCol} emissiveIntensity={emissiveInt} toneMapped={false} />
        </mesh>
        <mesh position={[-w * 0.5 + borderT * 0.5, padH * 0.55, 0]} userData={{ skipToon: true }}>
          <boxGeometry args={[borderT, padH * 0.85, d]} />
          <meshStandardMaterial color={rgbCol} emissive={rgbCol} emissiveIntensity={emissiveInt} toneMapped={false} />
        </mesh>
        <mesh position={[w * 0.5 - borderT * 0.5, padH * 0.55, 0]} userData={{ skipToon: true }}>
          <boxGeometry args={[borderT, padH * 0.85, d]} />
          <meshStandardMaterial color={rgbCol} emissive={rgbCol} emissiveIntensity={emissiveInt} toneMapped={false} />
        </mesh>
        {/* Top-left USB RGB controller pod */}
        <mesh position={[-w * 0.44, padH + 0.004, -d * 0.45]} geometry={getRoundedBoxGeometry(0.036, 0.008, 0.022, 0.002)} castShadow>
          <meshPhysicalMaterial color="#141820" roughness={0.35} metalness={0.5} />
        </mesh>
      </group>
    );
  }

  // Default: "fabric_stitched" — woven cloth surface with raised stitched perimeter & rubber base
  return (
    <group>
      <mesh position={[0, padH * 0.25, 0]} receiveShadow>
        <boxGeometry args={[w, padH * 0.48, d]} />
        <meshStandardMaterial color="#0f1218" roughness={0.95} />
      </mesh>
      <mesh position={[0, padH * 0.65, 0]} receiveShadow>
        <boxGeometry args={[w - borderT, padH * 0.56, d - borderT]} />
        <meshPhysicalMaterial
          color={finish}
          map={fabricMap}
          roughness={0.92}
          metalness={0.02}
          sheen={0.45}
          sheenRoughness={0.8}
          sheenColor="#3a4252"
        />
      </mesh>
      {/* Raised perimeter overlock stitching rim */}
      <mesh position={[0, padH * 0.62, d * 0.5 - 0.0014]}>
        <boxGeometry args={[w, padH * 0.72, 0.0028]} />
        <meshStandardMaterial color="#181c24" roughness={0.9} />
      </mesh>
      <mesh position={[0, padH * 0.62, -d * 0.5 + 0.0014]}>
        <boxGeometry args={[w, padH * 0.72, 0.0028]} />
        <meshStandardMaterial color="#181c24" roughness={0.9} />
      </mesh>
      <mesh position={[-w * 0.5 + 0.0014, padH * 0.62, 0]}>
        <boxGeometry args={[0.0028, padH * 0.72, d]} />
        <meshStandardMaterial color="#181c24" roughness={0.9} />
      </mesh>
      <mesh position={[w * 0.5 - 0.0014, padH * 0.62, 0]}>
        <boxGeometry args={[0.0028, padH * 0.72, d]} />
        <meshStandardMaterial color="#181c24" roughness={0.9} />
      </mesh>
      {/* Subtle woven corner brand label */}
      <mesh position={[w * 0.43, padH + 0.0005, d * 0.44]}>
        <boxGeometry args={[0.024, 0.001, 0.009]} />
        <meshStandardMaterial color="#272d3a" roughness={0.7} />
      </mesh>
    </group>
  );
}

export function NotebookModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const style: NotebookStyleKind = item.notebookStyle ?? "hardcover";
  const coverColor = item.finishColor ?? (style === "leather_folio" ? "#4e3222" : "#2c333f");
  const accent = item.accentColor ?? "#c8a26a";
  const coverTex = useMemo(
    () => getNotebookCoverTexture(item.noteTitle ?? "", item.noteBody ?? "", coverColor),
    [item.noteTitle, item.noteBody, coverColor],
  );

  if (style === "spiral_pad") {
    const ringCount = 9;
    return (
      <group>
        {/* Stacked cream page block */}
        <mesh position={[0.004, h * 0.48, 0]} castShadow receiveShadow>
          <boxGeometry args={[w * 0.94, h * 0.72, d * 0.96]} />
          <meshStandardMaterial color="#f4efe4" roughness={0.86} />
        </mesh>
        {/* Top & bottom textured covers */}
        <mesh position={[0.004, h * 0.9, 0]} castShadow>
          <boxGeometry args={[w * 0.96, h * 0.14, d]} />
          <meshPhysicalMaterial color={coverColor} roughness={0.72} metalness={0.06} />
        </mesh>
        <mesh position={[0.004, h * 0.98, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[w * 0.92, d * 0.94]} />
          <meshPhysicalMaterial map={coverTex} roughness={0.68} metalness={0.04} />
        </mesh>
        <mesh position={[0.004, h * 0.08, 0]} receiveShadow>
          <boxGeometry args={[w * 0.96, h * 0.12, d]} />
          <meshPhysicalMaterial color={coverColor} roughness={0.76} />
        </mesh>
        {/* Twin metallic Wire-O spiral rings along left spine */}
        {Array.from({ length: ringCount }, (_, i) => {
          const zPos = -d * 0.42 + (i / (ringCount - 1)) * d * 0.84;
          return (
            <mesh key={i} position={[-w * 0.47, h * 0.5, zPos]} rotation={[0, Math.PI / 2, 0]} castShadow>
              <torusGeometry args={[h * 0.56, 0.0018, 8, 16]} />
              <meshPhysicalMaterial color="#c4ccd6" metalness={0.92} roughness={0.18} />
            </mesh>
          );
        })}
      </group>
    );
  }

  if (style === "open_spread") {
    return (
      <group>
        {/* Flat open hardcover backing */}
        <mesh position={[0, h * 0.14, 0]} geometry={getRoundedBoxGeometry(w, h * 0.24, d, 0.002)} castShadow receiveShadow>
          <meshPhysicalMaterial color={coverColor} roughness={0.72} metalness={0.06} />
        </mesh>
        {/* Left & Right gently canted open cream page blocks */}
        {([-1, 1] as const).map((side) => (
          <group key={side} position={[side * w * 0.24, h * 0.52, 0]} rotation={[0, 0, side * -0.04]}>
            <mesh castShadow receiveShadow>
              <boxGeometry args={[w * 0.46, h * 0.62, d * 0.92]} />
              <meshStandardMaterial color="#f7f3e8" roughness={0.85} />
            </mesh>
            {/* Subtle ruled ink lines across page */}
            {[-0.32, -0.18, -0.04, 0.1, 0.24].map((rz, rIdx) => (
              <mesh key={rIdx} position={[0, h * 0.315, d * rz]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[w * 0.36, 0.0014]} />
                <meshBasicMaterial color="#b8c0cc" />
              </mesh>
            ))}
          </group>
        ))}
        {/* Center spine gutter & bookmark ribbon */}
        <mesh position={[0, h * 0.42, 0]}>
          <boxGeometry args={[0.006, h * 0.54, d * 0.93]} />
          <meshStandardMaterial color="#d9d2c3" roughness={0.9} />
        </mesh>
        <mesh position={[0.003, h * 0.5, d * 0.08]}>
          <boxGeometry args={[0.005, 0.0015, d * 1.06]} />
          <meshStandardMaterial color={accent} roughness={0.75} />
        </mesh>
      </group>
    );
  }

  if (style === "leather_folio") {
    return (
      <group>
        {/* Supple rounded leather folio cover */}
        <mesh position={[0, h * 0.5, 0]} geometry={getRoundedBoxGeometry(w, h, d, Math.min(h * 0.35, 0.004))} castShadow receiveShadow>
          <meshPhysicalMaterial color={coverColor} roughness={0.56} metalness={0.05} clearcoat={0.18} />
        </mesh>
        <mesh position={[0, h + 0.0005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[w * 0.9, d * 0.9]} />
          <meshPhysicalMaterial map={coverTex} roughness={0.58} metalness={0.04} />
        </mesh>
        {/* Wrap-over magnetic clasp strap + brass snap */}
        <mesh position={[w * 0.42, h * 0.54, 0]} geometry={getRoundedBoxGeometry(w * 0.22, h * 1.08, d * 0.18, 0.002)} castShadow>
          <meshPhysicalMaterial color={coverColor} roughness={0.5} clearcoat={0.22} />
        </mesh>
        <mesh position={[w * 0.35, h + 0.002, 0]}>
          <cylinderGeometry args={[0.006, 0.006, 0.0025, 14]} />
          <meshPhysicalMaterial color="#c8a26a" metalness={0.92} roughness={0.2} />
        </mesh>
        {/* Side leather pen loop */}
        <mesh position={[w * 0.51, h * 0.5, -d * 0.2]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.0065, 0.0018, 8, 14]} />
          <meshStandardMaterial color={coverColor} roughness={0.6} />
        </mesh>
      </group>
    );
  }

  // Default: "hardcover" — Moleskine-style with inset cream pages, elastic band & ribbon
  return (
    <group>
      {/* Inset cream page block */}
      <mesh position={[0.002, h * 0.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[w * 0.96, h * 0.72, d * 0.95]} />
        <meshStandardMaterial color="#f4efe2" roughness={0.86} />
      </mesh>
      {/* Top & bottom hardcover boards + spine */}
      <mesh position={[0, h * 0.9, 0]} geometry={getRoundedBoxGeometry(w, h * 0.16, d, 0.002)} castShadow receiveShadow>
        <meshPhysicalMaterial color={coverColor} roughness={0.7} metalness={0.06} />
      </mesh>
      <mesh position={[0, h * 0.1, 0]} geometry={getRoundedBoxGeometry(w, h * 0.16, d, 0.002)} receiveShadow>
        <meshPhysicalMaterial color={coverColor} roughness={0.74} metalness={0.06} />
      </mesh>
      <mesh position={[-w * 0.485, h * 0.5, 0]} geometry={getRoundedBoxGeometry(0.008, h * 0.96, d, 0.002)} castShadow>
        <meshPhysicalMaterial color={coverColor} roughness={0.68} metalness={0.06} />
      </mesh>
      <mesh position={[0, h + 0.0005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w * 0.94, d * 0.94]} />
        <meshPhysicalMaterial map={coverTex} roughness={0.68} metalness={0.05} />
      </mesh>
      {/* Elastic closure band along right side */}
      <mesh position={[w * 0.38, h * 0.5, 0]}>
        <boxGeometry args={[0.008, h * 1.04, d * 1.006]} />
        <meshStandardMaterial color="#14171f" roughness={0.88} />
      </mesh>
      {/* Woven ribbon bookmark tail */}
      <mesh position={[-w * 0.12, h * 0.46, d * 0.52]}>
        <boxGeometry args={[0.006, 0.0012, 0.024]} />
        <meshStandardMaterial color={accent} roughness={0.8} />
      </mesh>
    </group>
  );
}

export function PianoKeyboardModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const style: PianoStyleKind = item.pianoStyle ?? "stage_piano";
  const body = item.finishColor ?? (style === "midi_synth" ? "#181c24" : "#17181c");
  const accent = item.accentColor ?? "#38bdf8";
  const walnutTex = useMemo(() => (style !== "midi_synth" ? getWoodGrainTexture("#785134", "#3d2514") : null), [style]);
  const isMidi = style === "midi_synth";
  const isConsole = style === "digital_console";
  const keySpan = isMidi ? w * 0.88 : isConsole ? w * 0.86 : w * 0.78;
  const whiteCount = Math.max(14, Math.min(52, Math.round(keySpan / 0.0236)));
  const keyW = keySpan / whiteCount;
  const keyTopY = h * 0.55;
  const blackKeyIndices = useMemo(
    () =>
      Array.from({ length: whiteCount }, (_, i) => i).filter(
        (i) => i < whiteCount - 1 && i % 7 !== 2 && i % 7 !== 6,
      ),
    [whiteCount],
  );
  const whiteMeshRef = useRef<THREE.InstancedMesh>(null);
  const blackMeshRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const keyZ = isMidi ? d * 0.18 : d * 0.14;
    if (whiteMeshRef.current) {
      for (let i = 0; i < whiteCount; i++) {
        dummy.position.set(-keySpan / 2 + keyW * (i + 0.5), keyTopY + 0.007, keyZ);
        dummy.updateMatrix();
        whiteMeshRef.current.setMatrixAt(i, dummy.matrix);
      }
      whiteMeshRef.current.instanceMatrix.needsUpdate = true;
    }
    if (blackMeshRef.current) {
      blackKeyIndices.forEach((keyIdx, idx) => {
        dummy.position.set(-keySpan / 2 + keyW * (keyIdx + 1), keyTopY + 0.017, keyZ - d * 0.14);
        dummy.updateMatrix();
        blackMeshRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      blackMeshRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [whiteCount, blackKeyIndices, keySpan, keyW, keyTopY, d, isMidi]);

  return (
    <group>
      {/* Rounded main cabinet */}
      <mesh position={[0, h * 0.28, 0]} geometry={getRoundedBoxGeometry(w, h * 0.56, d, 0.005)} castShadow receiveShadow>
        <meshPhysicalMaterial color={body} roughness={0.38} metalness={0.22} clearcoat={0.34} />
      </mesh>

      {/* End cheeks: wooden side cheeks for stage_piano/digital_console, matte synth cheeks for midi_synth */}
      {([-1, 1] as const).map((side) => (
        <mesh
          key={side}
          position={[side * (w * 0.5 - 0.012), h * 0.38, 0]}
          geometry={getRoundedBoxGeometry(0.024, h * 0.68, d * 1.005, 0.003)}
          castShadow
        >
          <meshPhysicalMaterial
            map={!isMidi ? walnutTex ?? undefined : undefined}
            color={!isMidi ? "#9c6b43" : body}
            roughness={!isMidi ? 0.48 : 0.42}
            metalness={!isMidi ? 0.05 : 0.25}
            clearcoat={0.22}
          />
        </mesh>
      ))}

      {/* Crimson keybed felt strip behind keys */}
      <mesh position={[0, keyTopY + 0.008, isMidi ? -d * 0.08 : -d * 0.14]}>
        <boxGeometry args={[keySpan, 0.004, 0.006]} />
        <meshStandardMaterial color="#8f1d2c" roughness={0.92} />
      </mesh>

      {/* Rear control deck / fallboard */}
      <mesh position={[0, keyTopY + h * 0.07, -d * 0.26]} geometry={getRoundedBoxGeometry(w * 0.94, h * 0.18, d * 0.36, 0.004)} castShadow>
        <meshPhysicalMaterial color={body} roughness={0.4} metalness={0.22} clearcoat={0.28} />
      </mesh>

      {/* White & black keys (instanced) */}
      <instancedMesh ref={whiteMeshRef} args={[undefined, undefined, whiteCount]} userData={{ skipOutline: true }}>
        <boxGeometry args={[keyW * 0.92, 0.014, isMidi ? d * 0.48 : d * 0.54]} />
        <meshPhysicalMaterial color="#f4f1ea" roughness={0.3} metalness={0.02} clearcoat={0.42} />
      </instancedMesh>
      <instancedMesh ref={blackMeshRef} args={[undefined, undefined, blackKeyIndices.length]} userData={{ skipOutline: true }}>
        <boxGeometry args={[keyW * 0.55, 0.02, isMidi ? d * 0.3 : d * 0.34]} />
        <meshPhysicalMaterial color="#0c0d10" roughness={0.36} metalness={0.08} clearcoat={0.32} />
      </instancedMesh>

      {isMidi ? (
        <group>
          {/* 2x4 RGB velocity drum pads on upper-left deck */}
          {[0, 1].map((row) =>
            [0, 1, 2, 3].map((col) => {
              const padCols = ["#f43f5e", "#fb923c", "#38bdf8", "#a855f7"];
              const pCol = padCols[(col + row * 2) % padCols.length];
              return (
                <mesh
                  key={`pad-${row}-${col}`}
                  position={[-w * 0.38 + col * (w * 0.062), keyTopY + h * 0.165, -d * 0.33 + row * (d * 0.12)]}
                  userData={{ skipToon: true }}
                >
                  <boxGeometry args={[w * 0.048, 0.006, d * 0.092]} />
                  <meshStandardMaterial color={pCol} emissive={pCol} emissiveIntensity={0.95} roughness={0.35} />
                </mesh>
              );
            }),
          )}
          {/* 8 rotary macro encoder knobs along upper-right deck */}
          {Array.from({ length: 8 }, (_, idx) => (
            <mesh key={`knob-${idx}`} position={[w * 0.02 + idx * (w * 0.055), keyTopY + h * 0.18, -d * 0.28]} castShadow>
              <cylinderGeometry args={[0.008, 0.009, 0.014, 14]} />
              <meshPhysicalMaterial color="#2b3240" metalness={0.78} roughness={0.28} />
            </mesh>
          ))}
          {/* Center OLED patch screen */}
          <mesh position={[-w * 0.09, keyTopY + h * 0.165, -d * 0.28]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[w * 0.09, d * 0.12]} />
            <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.85} />
          </mesh>
        </group>
      ) : isConsole ? (
        <group>
          {/* Flanking woven stereo speaker grilles */}
          {([-1, 1] as const).map((side) => (
            <mesh key={`sp-${side}`} position={[side * w * 0.34, keyTopY + h * 0.164, -d * 0.28]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[w * 0.22, d * 0.24]} />
              <meshStandardMaterial color="#11141a" roughness={0.9} />
            </mesh>
          ))}
          {/* Center brushed aluminum control strip + OLED */}
          <mesh position={[0, keyTopY + h * 0.165, -d * 0.26]}>
            <boxGeometry args={[w * 0.2, 0.003, d * 0.12]} />
            <meshPhysicalMaterial color="#8f98a6" metalness={0.85} roughness={0.24} />
          </mesh>
          {/* Sheet music stand + open score pages */}
          <mesh position={[0, h * 0.88, -d * 0.38]} rotation={[-0.28, 0, 0]} castShadow>
            <boxGeometry args={[w * 0.42, h * 0.38, 0.005]} />
            <meshPhysicalMaterial color={body} roughness={0.42} metalness={0.18} />
          </mesh>
          <mesh position={[0, h * 0.9, -d * 0.37]} rotation={[-0.28, 0, 0]}>
            <boxGeometry args={[w * 0.3, h * 0.3, 0.003]} />
            <meshStandardMaterial color="#f7f3e8" roughness={0.85} />
          </mesh>
        </group>
      ) : (
        <group>
          {/* Stage Piano: Pitch & Mod wheels on left cheek */}
          {([-0.016, 0.008] as const).map((ox, idx) => (
            <mesh key={`whl-${idx}`} position={[-keySpan * 0.5 - 0.032 + ox, keyTopY + 0.012, d * 0.12]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.014, 0.014, 0.01, 16]} />
              <meshPhysicalMaterial color="#272d38" roughness={0.45} metalness={0.4} />
            </mesh>
          ))}
          {/* Center OLED patch screen + rotary knobs */}
          <mesh position={[0, keyTopY + h * 0.165, -d * 0.26]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[w * 0.11, d * 0.14]} />
            <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.75} roughness={0.3} />
          </mesh>
          {([-0.26, -0.2, -0.14, 0.14, 0.2, 0.26] as const).map((fx, idx) => (
            <mesh key={`kn-${idx}`} position={[w * fx, keyTopY + h * 0.175, -d * 0.26]} castShadow>
              <cylinderGeometry args={[0.007, 0.008, 0.012, 12]} />
              <meshPhysicalMaterial color="#cbd5e1" metalness={0.85} roughness={0.22} />
            </mesh>
          ))}
          {/* Detachable music rest */}
          <mesh position={[0, h * 0.84, -d * 0.34]} rotation={[-0.32, 0, 0]} castShadow>
            <boxGeometry args={[w * 0.44, h * 0.32, 0.004]} />
            <meshPhysicalMaterial color={body} roughness={0.45} metalness={0.2} />
          </mesh>
        </group>
      )}
    </group>
  );
}

export function PenModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const style = item.penStyle ?? "pen";
  const bodyColor = item.finishColor ?? (style === "pencil" ? "#eab308" : "#c9a36b");
  const accentColor = item.accentColor ?? "#1f242d";
  const r = Math.max(0.0038, Math.min(w, h) * 0.36);
  const shaftLen = Math.max(0.06, d * 0.78);

  if (style === "pencil") {
    return (
      <group position={[0, r + 0.001, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[r, r, shaftLen, 6]} />
          <meshStandardMaterial color={bodyColor} roughness={0.62} metalness={0.04} />
        </mesh>
        <mesh position={[0, 0, shaftLen / 2 + d * 0.09]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[r, d * 0.18, 12]} />
          <meshStandardMaterial color="#d8b688" roughness={0.78} />
        </mesh>
        <mesh position={[0, 0, shaftLen / 2 + d * 0.155]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[r * 0.34, d * 0.055, 10]} />
          <meshStandardMaterial color="#1f232b" roughness={0.45} />
        </mesh>
        <mesh position={[0, 0, -shaftLen / 2 - 0.007]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[r * 1.03, r * 1.03, 0.014, 12]} />
          <meshPhysicalMaterial color="#c9a45c" metalness={0.85} roughness={0.28} />
        </mesh>
        <mesh position={[0, 0, -shaftLen / 2 - 0.018]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[r * 0.96, r * 0.96, 0.01, 12]} />
          <meshStandardMaterial color="#ec8f9e" roughness={0.85} />
        </mesh>
      </group>
    );
  }

  return (
    <group position={[0, r + 0.001, 0]}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[r, r, shaftLen, 14]} />
        <meshPhysicalMaterial
          color={bodyColor}
          metalness={style === "stylus" ? 0.35 : 0.78}
          roughness={style === "stylus" ? 0.55 : 0.28}
        />
      </mesh>
      <mesh position={[0, 0, shaftLen / 2 + d * 0.08]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[r, d * 0.16, 14]} />
        <meshPhysicalMaterial
          color={style === "stylus" ? "#1e242d" : "#cbd5e1"}
          metalness={style === "stylus" ? 0.3 : 0.92}
          roughness={0.22}
        />
      </mesh>
      {style === "pen" && (
        <>
          <mesh position={[0, r + 0.0012, -shaftLen * 0.22]}>
            <boxGeometry args={[0.0028, 0.002, shaftLen * 0.32]} />
            <meshPhysicalMaterial color={accentColor} metalness={0.88} roughness={0.24} />
          </mesh>
          <mesh position={[0, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[r * 1.05, r * 1.05, 0.006, 14]} />
            <meshPhysicalMaterial color={accentColor} metalness={0.9} roughness={0.22} />
          </mesh>
        </>
      )}
    </group>
  );
}
