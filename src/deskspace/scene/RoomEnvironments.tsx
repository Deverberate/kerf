import { memo, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import type { RenderStyle, RoomItem, RoomWall } from "../core/types";
import { getPatternedRugTexture } from "./proceduralTextures";
import { getRoundedBoxGeometry } from "./roundedBoxCache";

const CM_TO_M = 0.01;
const NOOP_RAYCAST = () => {};
const SHARED_UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const SHARED_EDGE_BOX = new THREE.EdgesGeometry(SHARED_UNIT_BOX);
const _instDummy = new THREE.Object3D();
const _instColor = new THREE.Color();

// Cached sculpted organic leaf geometries (created once, shared by all plants)
let _fiddleLeafGeo: THREE.BufferGeometry | null = null;
function getFiddleLeafGeometry(): THREE.BufferGeometry {
  if (_fiddleLeafGeo) return _fiddleLeafGeo;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(0.055, 0.03, 0.088, 0.11, 0.072, 0.19);
  shape.bezierCurveTo(0.058, 0.255, 0.025, 0.295, 0, 0.315);
  shape.bezierCurveTo(-0.025, 0.295, -0.058, 0.255, -0.072, 0.19);
  shape.bezierCurveTo(-0.088, 0.11, -0.055, 0.03, 0, 0);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.0045,
    bevelEnabled: true,
    bevelThickness: 0.0015,
    bevelSize: 0.0015,
    bevelSegments: 1,
    curveSegments: 10,
  });
  // Slight natural cup/arch along the leaf length
  const pos = geo.attributes.position!;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const arch = Math.sin((y / 0.315) * Math.PI) * 0.022;
    const cup = (x * x) * 1.4;
    pos.setZ(i, z + arch - cup);
  }
  geo.computeVertexNormals();
  _fiddleLeafGeo = geo;
  return geo;
}

let _snakeBladeGeo: THREE.BufferGeometry | null = null;
function getSnakeBladeGeometry(): THREE.BufferGeometry {
  if (_snakeBladeGeo) return _snakeBladeGeo;
  const shape = new THREE.Shape();
  shape.moveTo(-0.024, 0);
  shape.bezierCurveTo(-0.032, 0.14, -0.028, 0.31, 0, 0.44);
  shape.bezierCurveTo(0.028, 0.31, 0.032, 0.14, 0.024, 0);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.004,
    bevelEnabled: true,
    bevelThickness: 0.001,
    bevelSize: 0.001,
    bevelSegments: 1,
    curveSegments: 8,
  });
  const pos = geo.attributes.position!;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const twist = Math.sin((y / 0.44) * Math.PI) * 0.014;
    pos.setZ(i, z + twist + Math.abs(x) * 0.18);
  }
  geo.computeVertexNormals();
  _snakeBladeGeo = geo;
  return geo;
}

export interface RoomBounds {
  wallBackZ: number;
  wallLeftX: number;
  wallRightX: number;
  wallFrontZ: number;
  roomCenterX: number;
  roomCenterZ: number;
  wallH: number;
}

function getWallPlacement(
  wall: RoomWall,
  alongCm: number,
  yCm: number,
  bounds: RoomBounds,
  inset = 0.02,
): { pos: [number, number, number]; rotY: number } {
  const along = alongCm * CM_TO_M;
  const y = yCm * CM_TO_M;
  if (wall === "left") {
    return { pos: [bounds.wallLeftX + inset, y, bounds.roomCenterZ + along], rotY: Math.PI / 2 };
  }
  if (wall === "right") {
    return { pos: [bounds.wallRightX - inset, y, bounds.roomCenterZ + along], rotY: -Math.PI / 2 };
  }
  if (wall === "front") {
    return { pos: [bounds.roomCenterX + along, y, bounds.wallFrontZ - inset], rotY: Math.PI };
  }
  return { pos: [bounds.roomCenterX + along, y, bounds.wallBackZ + inset], rotY: 0 };
}

function useOvercastWindowTexture(): THREE.CanvasTexture {
  return useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0, "#8eb4d8");
      grad.addColorStop(0.5, "#bfd6ec");
      grad.addColorStop(1, "#e7eff8");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);

      ctx.fillStyle = "rgba(255,255,255,0.42)";
      ctx.beginPath();
      ctx.ellipse(72, 76, 56, 20, 0, 0, Math.PI * 2);
      ctx.ellipse(186, 108, 66, 22, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, []);
}

// =============================================================================
// 1. BED (mods: platform, slatted, minimal)
// =============================================================================
function BedMesh({ item, isLowEnd }: { item: RoomItem; isLowEnd: boolean }) {
  const w = item.widthCm * CM_TO_M;
  const d = item.depthCm * CM_TO_M;
  const h = item.heightCm * CM_TO_M;
  const isSlatted = item.mod === "slatted";
  const isMinimal = item.mod === "minimal";

  const frameH = 0.16;
  const legH = isMinimal ? 0.08 : 0.15;
  const mattressH = Math.max(0.2, h * 0.44);
  const headboardH = isMinimal ? 0.46 : 0.78;
  const slatCount = isLowEnd ? 7 : 11;

  const platformGeo = useMemo(() => getRoundedBoxGeometry(w, frameH, d, 0.014, 2), [w, d]);
  const mattressGeo = useMemo(
    () => getRoundedBoxGeometry(w - 0.08, mattressH, d - 0.1, 0.055, 2),
    [w, d, mattressH],
  );
  const duvetGeo = useMemo(
    () => getRoundedBoxGeometry(w - 0.03, mattressH * 0.72, d * 0.66, 0.045, 2),
    [w, d, mattressH],
  );
  const cuffGeo = useMemo(
    () => getRoundedBoxGeometry(w - 0.025, 0.05, 0.22, 0.022, 2),
    [w],
  );
  const throwGeo = useMemo(
    () => getRoundedBoxGeometry(w - 0.015, 0.028, 0.34, 0.012, 2),
    [w],
  );
  const pillowGeo = useMemo(
    () => getRoundedBoxGeometry(w * 0.36, 0.135, 0.36, 0.055, 2),
    [w],
  );
  const accentPillowGeo = useMemo(
    () => getRoundedBoxGeometry(w * 0.24, 0.11, 0.22, 0.045, 2),
    [w],
  );
  const headboardGeo = useMemo(
    () => getRoundedBoxGeometry(w + 0.04, headboardH, 0.068, 0.016, 2),
    [w, headboardH],
  );
  const cushionSegGeo = useMemo(
    () => getRoundedBoxGeometry((w - 0.1) / 3, headboardH - 0.14, 0.04, 0.018, 2),
    [w, headboardH],
  );

  const slatsRef = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    if (!isSlatted) return;
    const mesh = slatsRef.current;
    if (!mesh) return;
    for (let i = 0; i < slatCount; i++) {
      const frac = slatCount > 1 ? i / (slatCount - 1) - 0.5 : 0;
      _instDummy.position.set(frac * (w - 0.14), legH + frameH + headboardH * 0.45, -d / 2 + 0.068);
      _instDummy.rotation.set(0, 0, 0);
      _instDummy.scale.set(0.042, headboardH - 0.12, 0.022);
      _instDummy.updateMatrix();
      mesh.setMatrixAt(i, _instDummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [isSlatted, slatCount, w, d, legH, frameH, headboardH]);

  const legOffsets: [number, number, number][] = [
    [-w / 2 + 0.09, legH / 2, -d / 2 + 0.09],
    [w / 2 - 0.09, legH / 2, -d / 2 + 0.09],
    [-w / 2 + 0.09, legH / 2, d / 2 - 0.09],
    [w / 2 - 0.09, legH / 2, d / 2 - 0.09],
  ];

  return (
    <group>
      {/* Legs or recessed floating plinth */}
      {isMinimal ? (
        <mesh position={[0, legH / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[w - 0.22, legH, d - 0.22]} />
          <meshStandardMaterial color="#1a1817" roughness={0.78} />
        </mesh>
      ) : (
        legOffsets.map(([lx, ly, lz], i) => (
          <mesh key={i} position={[lx, ly, lz]} castShadow>
            <cylinderGeometry args={[0.028, 0.02, legH, 12]} />
            <meshStandardMaterial color="#2b211a" roughness={0.68} />
          </mesh>
        ))
      )}

      {/* Beveled Platform Base */}
      <mesh position={[0, legH + frameH / 2, 0]} geometry={platformGeo} castShadow receiveShadow>
        <meshStandardMaterial color={item.color} roughness={0.64} metalness={0.04} />
      </mesh>

      {/* Plush Mattress */}
      <mesh position={[0, legH + frameH + mattressH / 2 - 0.015, 0.015]} geometry={mattressGeo} castShadow receiveShadow>
        <meshStandardMaterial color="#eeeae2" roughness={0.93} />
      </mesh>

      {/* Draped Duvet */}
      <mesh position={[0, legH + frameH + mattressH * 0.68, d * 0.14]} geometry={duvetGeo} castShadow receiveShadow>
        <meshStandardMaterial color={item.accentColor} roughness={0.9} />
      </mesh>

      {/* Folded Top Cuff */}
      <mesh position={[0, legH + frameH + mattressH * 0.99, -d * 0.14]} geometry={cuffGeo} receiveShadow>
        <meshStandardMaterial color="#e5dfd5" roughness={0.92} />
      </mesh>

      {/* Foot-of-Bed Accent Throw */}
      <mesh position={[0, legH + frameH + mattressH * 1.04, d * 0.33]} geometry={throwGeo} receiveShadow>
        <meshStandardMaterial color={item.color} roughness={0.94} />
      </mesh>

      {/* Two Plush Pillows */}
      {[-w * 0.22, w * 0.22].map((px, i) => (
        <mesh
          key={i}
          position={[px, legH + frameH + mattressH + 0.04, -d / 2 + 0.27]}
          rotation={[0.24, i === 0 ? 0.06 : -0.06, 0]}
          geometry={pillowGeo}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial color="#f5f1ea" roughness={0.92} />
        </mesh>
      ))}

      {/* Center Accent Throw Pillow */}
      <mesh
        position={[0, legH + frameH + mattressH + 0.055, -d / 2 + 0.42]}
        rotation={[0.38, 0, 0]}
        geometry={accentPillowGeo}
        castShadow
      >
        <meshStandardMaterial color={item.accentColor} roughness={0.88} />
      </mesh>

      {/* Headboard */}
      <mesh position={[0, legH + frameH + headboardH / 2 - 0.04, -d / 2 + 0.034]} geometry={headboardGeo} castShadow receiveShadow>
        <meshStandardMaterial color={item.color} roughness={0.62} />
      </mesh>

      {/* Slatted headboard ribs (instanced — 1 draw call) */}
      {isSlatted && (
        <instancedMesh
          ref={slatsRef}
          key={`bed-slats-${slatCount}`}
          args={[SHARED_UNIT_BOX, undefined, slatCount]}
          receiveShadow
        >
          <meshStandardMaterial color="#3c2b1e" roughness={0.62} />
        </instancedMesh>
      )}

      {/* Upholstered tufted channels for Platform mod */}
      {!isSlatted && !isMinimal && [-1, 0, 1].map((idx) => (
        <mesh
          key={idx}
          position={[idx * ((w - 0.08) / 3), legH + frameH + headboardH * 0.48, -d / 2 + 0.072]}
          geometry={cushionSegGeo}
          receiveShadow
        >
          <meshStandardMaterial color={item.accentColor} roughness={0.88} />
        </mesh>
      ))}
    </group>
  );
}

// =============================================================================
// 2. DOOR (mods: panel, flush, glass)
// =============================================================================
function DoorMesh({ item, isBlueprint }: { item: RoomItem; isBlueprint: boolean }) {
  const w = item.widthCm * CM_TO_M;
  const h = item.heightCm * CM_TO_M;
  const pivotRef = useRef<THREE.Group>(null);
  const openTarget = item.doorOpen ? 1.15 : 0;
  const { gl, invalidate } = useThree();

  const slabGeo = useMemo(() => getRoundedBoxGeometry(w, h, 0.044, 0.005, 2), [w, h]);
  const stileGeo = useMemo(() => getRoundedBoxGeometry(w - 0.22, h * 0.34, 0.008, 0.003, 1), [w, h]);
  const lowerPanelGeo = useMemo(() => getRoundedBoxGeometry(w - 0.22, h * 0.3, 0.008, 0.003, 1), [w, h]);

  useFrame((_, delta) => {
    const pivot = pivotRef.current;
    if (!pivot) return;
    const diff = openTarget - pivot.rotation.y;
    if (Math.abs(diff) < 0.0008) {
      if (pivot.rotation.y !== openTarget) {
        pivot.rotation.y = openTarget;
        gl.shadowMap.needsUpdate = true;
      }
      return;
    }
    const dt = Math.min(delta, 0.05);
    pivot.rotation.y += diff * (1 - Math.exp(-7 * dt));
    gl.shadowMap.needsUpdate = true;
    invalidate();
  });

  const casingColor = isBlueprint ? "#0c3266" : "#1f242e";
  const hardwareColor = isBlueprint ? "#38bdf8" : item.accentColor;

  return (
    <group position={[0, h / 2, 0]}>
      {/* Architectural Casing Trim (Left, Right, Top Header) */}
      <mesh position={[-w / 2 - 0.038, 0, 0.012]}>
        <boxGeometry args={[0.072, h + 0.07, 0.058]} />
        <meshStandardMaterial color={casingColor} roughness={0.54} />
      </mesh>
      <mesh position={[w / 2 + 0.038, 0, 0.012]}>
        <boxGeometry args={[0.072, h + 0.07, 0.058]} />
        <meshStandardMaterial color={casingColor} roughness={0.54} />
      </mesh>
      <mesh position={[0, h / 2 + 0.036, 0.014]}>
        <boxGeometry args={[w + 0.15, 0.072, 0.062]} />
        <meshStandardMaterial color={casingColor} roughness={0.54} />
      </mesh>
      {/* Brushed Metal Floor Threshold */}
      <mesh position={[0, -h / 2 + 0.004, 0.014]} userData={{ skipOutline: true }}>
        <boxGeometry args={[w + 0.02, 0.008, 0.07]} />
        <meshStandardMaterial color="#6e7684" roughness={0.34} metalness={0.78} />
      </mesh>

      {/* Three Cylindrical Barrel Hinges */}
      {[-h * 0.34, 0, h * 0.34].map((hy, idx) => (
        <mesh key={idx} position={[-w / 2 - 0.002, hy, 0.038]} userData={{ skipOutline: true }}>
          <cylinderGeometry args={[0.009, 0.009, 0.075, 10]} />
          <meshStandardMaterial color={hardwareColor} roughness={0.3} metalness={0.85} />
        </mesh>
      ))}

      {/* Hinged Door Leaf */}
      <group ref={pivotRef} position={[-w / 2, 0, 0.015]}>
        <group position={[w / 2, 0, 0]}>
          {/* Main Beveled Door Slab */}
          <mesh geometry={slabGeo} castShadow receiveShadow>
            <meshStandardMaterial color={item.color} roughness={0.58} metalness={0.04} />
          </mesh>

          {/* Shaker Panel Mod: Upper & Lower Recessed Moldings */}
          {item.mod === "panel" && (
            <>
              {[0.024, -0.024].map((zSide, si) => (
                <group key={si} position={[0, 0, zSide]}>
                  {/* Upper Molding Frame + Inset */}
                  <mesh position={[0, h * 0.18, 0]} geometry={stileGeo}>
                    <meshStandardMaterial color={item.color} roughness={0.5} />
                  </mesh>
                  <mesh position={[0, h * 0.18, zSide > 0 ? 0.002 : -0.002]} userData={{ skipOutline: true }}>
                    <boxGeometry args={[w - 0.28, h * 0.28, 0.005]} />
                    <meshStandardMaterial color={isBlueprint ? "#082047" : "#221a15"} roughness={0.72} />
                  </mesh>
                  {/* Lower Molding Frame + Inset */}
                  <mesh position={[0, -h * 0.22, 0]} geometry={lowerPanelGeo}>
                    <meshStandardMaterial color={item.color} roughness={0.5} />
                  </mesh>
                  <mesh position={[0, -h * 0.22, zSide > 0 ? 0.002 : -0.002]} userData={{ skipOutline: true }}>
                    <boxGeometry args={[w - 0.28, h * 0.24, 0.005]} />
                    <meshStandardMaterial color={isBlueprint ? "#082047" : "#221a15"} roughness={0.72} />
                  </mesh>
                </group>
              ))}
            </>
          )}

          {/* Frosted Glass Mod: Framed Recessed Lite + Architectural Mullions */}
          {item.mod === "glass" && (
            <group position={[0, h * 0.14, 0]}>
              {/* Outer glass stop frame */}
              <mesh>
                <boxGeometry args={[w * 0.62, h * 0.44, 0.052]} />
                <meshStandardMaterial color={casingColor} roughness={0.52} />
              </mesh>
              {/* Frosted glass pane */}
              <mesh position={[0, 0, 0]} userData={{ skipOutline: true }}>
                <boxGeometry args={[w * 0.54, h * 0.38, 0.056]} />
                <meshStandardMaterial
                  color={isBlueprint ? "#0e4382" : "#dbe7f4"}
                  emissive={isBlueprint ? "#1e63b5" : "#c7dcf2"}
                  emissiveIntensity={0.22}
                  roughness={0.18}
                  metalness={0.1}
                  transparent
                  opacity={0.86}
                />
              </mesh>
              {/* Crisp horizontal muntin bars */}
              {[-h * 0.075, h * 0.075].map((my, mi) => (
                <mesh key={mi} position={[0, my, 0]} userData={{ skipOutline: true }}>
                  <boxGeometry args={[w * 0.56, 0.02, 0.06]} />
                  <meshStandardMaterial color={casingColor} roughness={0.52} />
                </mesh>
              ))}
            </group>
          )}

          {/* Flush Mod: Sleek Brushed-Metal Horizontal Inlay Reveals */}
          {item.mod === "flush" && (
            <>
              {[-h * 0.26, 0.02, h * 0.28].map((iy, idx) => (
                <mesh key={idx} position={[0, iy, 0.023]} userData={{ skipOutline: true }}>
                  <boxGeometry args={[w - 0.06, 0.008, 0.003]} />
                  <meshStandardMaterial color={hardwareColor} roughness={0.32} metalness={0.8} />
                </mesh>
              ))}
            </>
          )}

          {/* Sculpted Lever Handle + Circular Rosette + Keyhole (Front & Back) */}
          {[1, -1].map((dir) => (
            <group key={dir} position={[w / 2 - 0.085, -0.04, dir * 0.024]}>
              {/* Rosette Escutcheon */}
              <mesh rotation={[Math.PI / 2, 0, 0]} userData={{ skipOutline: true }}>
                <cylinderGeometry args={[0.026, 0.028, 0.008, 18]} />
                <meshStandardMaterial color={hardwareColor} roughness={0.25} metalness={0.88} />
              </mesh>
              {/* Neck Stem */}
              <mesh position={[0, 0, dir * 0.02]} rotation={[Math.PI / 2, 0, 0]} userData={{ skipOutline: true }}>
                <cylinderGeometry args={[0.009, 0.009, 0.036, 12]} />
                <meshStandardMaterial color={hardwareColor} roughness={0.25} metalness={0.88} />
              </mesh>
              {/* Contoured Lever Grip */}
              <mesh position={[-0.048, 0, dir * 0.038]} userData={{ skipOutline: true }}>
                <boxGeometry args={[0.115, 0.017, 0.014]} />
                <meshStandardMaterial color={hardwareColor} roughness={0.22} metalness={0.9} />
              </mesh>
              {/* Keyhole Cylinder Rosette below */}
              <mesh position={[0, -0.062, 0]} rotation={[Math.PI / 2, 0, 0]} userData={{ skipOutline: true }}>
                <cylinderGeometry args={[0.016, 0.017, 0.007, 14]} />
                <meshStandardMaterial color={hardwareColor} roughness={0.28} metalness={0.85} />
              </mesh>
            </group>
          ))}
        </group>
      </group>
    </group>
  );
}

// =============================================================================
// 3. WINDOW (mods: modern, grid, tall)
// =============================================================================
function WindowMesh({
  item,
  isBlueprint,
  isToon,
  skyTex,
}: {
  item: RoomItem;
  isBlueprint: boolean;
  isToon: boolean;
  skyTex: THREE.CanvasTexture;
}) {
  const w = item.widthCm * CM_TO_M;
  const h = item.heightCm * CM_TO_M;
  const leftCurtainRef = useRef<THREE.Group>(null);
  const rightCurtainRef = useRef<THREE.Group>(null);

  const hasCurtains = item.curtains !== false;
  const isOpen = item.curtainsOpen !== false;
  const { gl, invalidate } = useThree();

  const sillGeo = useMemo(() => getRoundedBoxGeometry(w + 0.14, 0.036, 0.14, 0.006, 2), [w]);

  useFrame((_, delta) => {
    if (!hasCurtains) return;
    const left = leftCurtainRef.current;
    const right = rightCurtainRef.current;
    if (!left && !right) return;
    const targetScaleX = isOpen ? 0.44 : 1.04;
    const targetOffsetX = isOpen ? w * 0.49 : w * 0.255;

    const settled =
      (!left || (Math.abs(left.scale.x - targetScaleX) < 0.0008 && Math.abs(left.position.x + targetOffsetX) < 0.0008)) &&
      (!right || (Math.abs(right.scale.x - targetScaleX) < 0.0008 && Math.abs(right.position.x - targetOffsetX) < 0.0008));

    if (settled) {
      if (left && (left.scale.x !== targetScaleX || left.position.x !== -targetOffsetX)) {
        left.scale.x = targetScaleX;
        left.position.x = -targetOffsetX;
        gl.shadowMap.needsUpdate = true;
      }
      if (right && (right.scale.x !== targetScaleX || right.position.x !== targetOffsetX)) {
        right.scale.x = targetScaleX;
        right.position.x = targetOffsetX;
        gl.shadowMap.needsUpdate = true;
      }
      return;
    }

    const dt = Math.min(delta, 0.05);
    const alpha = 1 - Math.exp(-6.5 * dt);
    if (left) {
      left.scale.x = THREE.MathUtils.lerp(left.scale.x, targetScaleX, alpha);
      left.position.x = THREE.MathUtils.lerp(left.position.x, -targetOffsetX, alpha);
    }
    if (right) {
      right.scale.x = THREE.MathUtils.lerp(right.scale.x, targetScaleX, alpha);
      right.position.x = THREE.MathUtils.lerp(right.position.x, targetOffsetX, alpha);
    }
    gl.shadowMap.needsUpdate = true;
    invalidate();
  });

  const frameT = 0.055;
  const curtainH = h + 0.34;
  const curtainW = w * 0.48;
  const rodW = w + 0.34;

  return (
    <group>
      {/* Perimeter Window Frame (4 crisp members forming a real recess) */}
      <mesh position={[-w / 2 + frameT / 2, 0, 0.01]} castShadow receiveShadow>
        <boxGeometry args={[frameT, h, 0.068]} />
        <meshStandardMaterial color={item.color} roughness={0.55} />
      </mesh>
      <mesh position={[w / 2 - frameT / 2, 0, 0.01]} castShadow receiveShadow>
        <boxGeometry args={[frameT, h, 0.068]} />
        <meshStandardMaterial color={item.color} roughness={0.55} />
      </mesh>
      <mesh position={[0, h / 2 - frameT / 2, 0.01]} castShadow receiveShadow>
        <boxGeometry args={[w, frameT, 0.068]} />
        <meshStandardMaterial color={item.color} roughness={0.55} />
      </mesh>
      <mesh position={[0, -h / 2 + frameT / 2, 0.01]} castShadow receiveShadow>
        <boxGeometry args={[w, frameT, 0.068]} />
        <meshStandardMaterial color={item.color} roughness={0.55} />
      </mesh>

      {/* Projecting Architectural Window Sill Ledge */}
      <mesh position={[0, -h / 2 - 0.016, 0.045]} geometry={sillGeo} castShadow receiveShadow>
        <meshStandardMaterial color={item.color} roughness={0.5} />
      </mesh>

      {/* Recessed Sky Glass Pane */}
      <mesh position={[0, 0, 0.016]} userData={{ skipOutline: true }}>
        <planeGeometry args={[w - frameT * 1.9, h - frameT * 1.9]} />
        <meshStandardMaterial
          map={isBlueprint ? null : skyTex}
          color={isBlueprint ? "#0c3266" : "#f1f5f9"}
          emissive={isBlueprint ? "#1a569e" : "#dce8f5"}
          emissiveIntensity={isBlueprint ? 0.22 : isToon ? 0.2 : 0.46}
          roughness={0.18}
        />
      </mesh>

      {/* Center Vertical Mullion */}
      <mesh position={[0, 0, 0.028]} userData={{ skipOutline: true }}>
        <boxGeometry args={[0.028, h - frameT * 1.8, 0.026]} />
        <meshStandardMaterial color={item.color} roughness={0.52} />
      </mesh>

      {/* Grid Mod: 3x2 Architectural Muntins */}
      {item.mod === "grid" && (
        <>
          <mesh position={[0, 0, 0.028]} userData={{ skipOutline: true }}>
            <boxGeometry args={[w - frameT * 1.8, 0.024, 0.022]} />
            <meshStandardMaterial color={item.color} roughness={0.52} />
          </mesh>
          <mesh position={[-w * 0.25, 0, 0.028]} userData={{ skipOutline: true }}>
            <boxGeometry args={[0.018, h - frameT * 1.8, 0.02]} />
            <meshStandardMaterial color={item.color} roughness={0.52} />
          </mesh>
          <mesh position={[w * 0.25, 0, 0.028]} userData={{ skipOutline: true }}>
            <boxGeometry args={[0.018, h - frameT * 1.8, 0.02]} />
            <meshStandardMaterial color={item.color} roughness={0.52} />
          </mesh>
        </>
      )}

      {/* Tall Mod: Upper Transom Rail */}
      {item.mod === "tall" && (
        <mesh position={[0, h * 0.24, 0.028]} userData={{ skipOutline: true }}>
          <boxGeometry args={[w - frameT * 1.8, 0.026, 0.024]} />
          <meshStandardMaterial color={item.color} roughness={0.52} />
        </mesh>
      )}

      {/* Curtains with Rod, Mounting Brackets, Finials & Sculpted Pleats */}
      {hasCurtains && (
        <group>
          {/* Curtain Rod */}
          <mesh position={[0, h / 2 + 0.12, 0.095]} rotation={[0, 0, Math.PI / 2]} userData={{ skipOutline: true }}>
            <cylinderGeometry args={[0.011, 0.011, rodW, 12]} />
            <meshStandardMaterial color="#1f242c" roughness={0.32} metalness={0.78} />
          </mesh>
          {/* Finials + Wall Brackets */}
          {[-1, 1].map((side) => (
            <group key={side}>
              <mesh position={[side * (rodW / 2 + 0.015), h / 2 + 0.12, 0.095]} userData={{ skipOutline: true }}>
                <sphereGeometry args={[0.021, 12, 12]} />
                <meshStandardMaterial color="#1f242c" roughness={0.3} metalness={0.82} />
              </mesh>
              <mesh position={[side * (w / 2 + 0.08), h / 2 + 0.12, 0.05]} userData={{ skipOutline: true }}>
                <boxGeometry args={[0.016, 0.022, 0.095]} />
                <meshStandardMaterial color="#1f242c" roughness={0.35} metalness={0.75} />
              </mesh>
            </group>
          ))}

          {/* Left Pleated Curtain Panel */}
          <group
            ref={leftCurtainRef}
            position={[-(isOpen ? w * 0.49 : w * 0.255), -0.05, 0.085]}
            scale={[isOpen ? 0.44 : 1.04, 1, 1]}
          >
            {[-0.36, -0.12, 0.12, 0.36].map((frac, pi) => (
              <mesh key={pi} position={[frac * curtainW, 0, pi % 2 === 0 ? 0.012 : -0.008]} castShadow receiveShadow>
                <cylinderGeometry args={[curtainW * 0.145, curtainW * 0.16, curtainH, 10]} />
                <meshStandardMaterial color={item.accentColor} roughness={0.94} />
              </mesh>
            ))}
          </group>

          {/* Right Pleated Curtain Panel */}
          <group
            ref={rightCurtainRef}
            position={[isOpen ? w * 0.49 : w * 0.255, -0.05, 0.085]}
            scale={[isOpen ? 0.44 : 1.04, 1, 1]}
          >
            {[-0.36, -0.12, 0.12, 0.36].map((frac, pi) => (
              <mesh key={pi} position={[frac * curtainW, 0, pi % 2 === 0 ? 0.012 : -0.008]} castShadow receiveShadow>
                <cylinderGeometry args={[curtainW * 0.145, curtainW * 0.16, curtainH, 10]} />
                <meshStandardMaterial color={item.accentColor} roughness={0.94} />
              </mesh>
            ))}
          </group>
        </group>
      )}
    </group>
  );
}

// =============================================================================
// 4. PLANT (mods: fiddle, snake, bonsai) — Sculpted Organic Foliage
// =============================================================================
function PlantMesh({ item, isLowEnd }: { item: RoomItem; isLowEnd: boolean }) {
  const s = Math.max(0.65, item.heightCm / 76);
  const isSnake = item.mod === "snake";
  const isBonsai = item.mod === "bonsai";

  const fiddleGeo = useMemo(() => getFiddleLeafGeometry(), []);
  const snakeGeo = useMemo(() => getSnakeBladeGeometry(), []);

  // Golden-angle spiral leaf placements for natural botanical fullness
  const fiddleLeaves = useMemo(() => {
    const count = isLowEnd ? 8 : 13;
    const out: Array<{ pos: [number, number, number]; rot: [number, number, number]; scale: number }> = [];
    const golden = 2.39996;
    for (let i = 0; i < count; i++) {
      const t = i / Math.max(1, count - 1);
      const angle = i * golden;
      const y = 0.35 + t * 0.32;
      const r = 0.022 + (1 - t * 0.45) * 0.025;
      const tiltOut = 0.42 + (1 - t) * 0.58;
      out.push({
        pos: [Math.cos(angle) * r, y, Math.sin(angle) * r],
        rot: [Math.cos(angle) * tiltOut, -angle + Math.PI / 2, Math.sin(angle) * 0.16],
        scale: 0.72 + (1 - Math.abs(t - 0.55)) * 0.46,
      });
    }
    return out;
  }, [isLowEnd]);

  const snakeBlades = useMemo(() => {
    const count = isLowEnd ? 7 : 11;
    const out: Array<{ pos: [number, number, number]; rot: [number, number, number]; scale: [number, number, number] }> = [];
    const golden = 2.39996;
    for (let i = 0; i < count; i++) {
      const t = i / Math.max(1, count - 1);
      const angle = i * golden;
      const r = 0.015 + t * 0.068;
      const lean = 0.05 + t * 0.24;
      out.push({
        pos: [Math.cos(angle) * r, 0.3, Math.sin(angle) * r],
        rot: [Math.sin(angle) * lean, angle, -Math.cos(angle) * lean],
        scale: [0.9 + (i % 3) * 0.12, 0.75 + (1 - t * 0.35) * 0.45, 1],
      });
    }
    return out;
  }, [isLowEnd]);

  const fiddleInstRef = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    if (isSnake || isBonsai) return;
    const mesh = fiddleInstRef.current;
    if (!mesh) return;
    for (let i = 0; i < fiddleLeaves.length; i++) {
      const leaf = fiddleLeaves[i]!;
      _instDummy.position.set(leaf.pos[0], leaf.pos[1], leaf.pos[2]);
      _instDummy.rotation.set(leaf.rot[0], leaf.rot[1], leaf.rot[2]);
      _instDummy.scale.setScalar(leaf.scale);
      _instDummy.updateMatrix();
      mesh.setMatrixAt(i, _instDummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [isSnake, isBonsai, fiddleLeaves]);

  const snakeInstRef = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    if (!isSnake) return;
    const mesh = snakeInstRef.current;
    if (!mesh) return;
    for (let i = 0; i < snakeBlades.length; i++) {
      const b = snakeBlades[i]!;
      _instDummy.position.set(b.pos[0], b.pos[1], b.pos[2]);
      _instDummy.rotation.set(b.rot[0], b.rot[1], b.rot[2]);
      _instDummy.scale.set(b.scale[0], b.scale[1], b.scale[2]);
      _instDummy.updateMatrix();
      mesh.setMatrixAt(i, _instDummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [isSnake, snakeBlades]);

  const segs = isLowEnd ? 16 : 24;

  return (
    <group scale={s}>
      {/* Ceramic Saucer Plate */}
      <mesh position={[0, 0.012, 0]} receiveShadow>
        <cylinderGeometry args={[0.145, 0.132, 0.024, segs]} />
        <meshStandardMaterial color={item.color} roughness={0.68} />
      </mesh>
      {/* Tapered Smooth Ceramic Pot */}
      <mesh position={[0, 0.165, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.15, 0.112, 0.3, segs]} />
        <meshStandardMaterial color={item.color} roughness={0.62} />
      </mesh>
      {/* Rounded Pot Collar Rim */}
      <mesh position={[0, 0.312, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.148, 0.014, 10, segs]} />
        <meshStandardMaterial color={item.color} roughness={0.56} />
      </mesh>
      {/* Organic Soil Mound */}
      <mesh position={[0, 0.295, 0]} scale={[1, 0.25, 1]} userData={{ skipOutline: true }}>
        <sphereGeometry args={[0.138, 16, 10]} />
        <meshStandardMaterial color="#2b2019" roughness={0.96} />
      </mesh>

      {/* Fiddle-Leaf Fig: Multi-stem Woody Trunk + Sculpted Teardrop Leaves */}
      {!isSnake && !isBonsai && (
        <>
          <mesh position={[0, 0.44, 0]} rotation={[0.04, 0, 0.05]} userData={{ skipOutline: true }}>
            <cylinderGeometry args={[0.011, 0.019, 0.34, 8]} />
            <meshStandardMaterial color="#4f3b2b" roughness={0.86} />
          </mesh>
          <mesh position={[0.022, 0.41, -0.015]} rotation={[-0.14, 0, -0.18]} userData={{ skipOutline: true }}>
            <cylinderGeometry args={[0.008, 0.013, 0.22, 7]} />
            <meshStandardMaterial color="#4f3b2b" roughness={0.86} />
          </mesh>
          <instancedMesh
            ref={fiddleInstRef}
            key={`fiddle-${fiddleLeaves.length}`}
            args={[fiddleGeo, undefined, fiddleLeaves.length]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial color={item.accentColor} roughness={0.48} metalness={0.03} side={THREE.DoubleSide} />
          </instancedMesh>
        </>
      )}

      {/* Snake Plant: Arching Pointed Sword Blades */}
      {isSnake && (
        <instancedMesh
          ref={snakeInstRef}
          key={`snake-${snakeBlades.length}`}
          args={[snakeGeo, undefined, snakeBlades.length]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial color={item.accentColor} roughness={0.44} metalness={0.04} side={THREE.DoubleSide} />
        </instancedMesh>
      )}

      {/* Bonsai / Olive Cluster: Twin Sculpted Trunks + Layered Foliage Canopy */}
      {isBonsai && (
        <group>
          <mesh position={[-0.01, 0.39, 0]} rotation={[0.05, 0, 0.16]} userData={{ skipOutline: true }}>
            <cylinderGeometry args={[0.014, 0.024, 0.22, 8]} />
            <meshStandardMaterial color="#4b3829" roughness={0.88} />
          </mesh>
          <mesh position={[0.04, 0.42, 0.02]} rotation={[0.12, 0, -0.38]} userData={{ skipOutline: true }}>
            <cylinderGeometry args={[0.009, 0.015, 0.18, 7]} />
            <meshStandardMaterial color="#4b3829" roughness={0.88} />
          </mesh>
          {[
            { pos: [0, 0.54, 0] as [number, number, number], r: 0.135, sy: 0.72 },
            { pos: [0.11, 0.48, 0.04] as [number, number, number], r: 0.105, sy: 0.68 },
            { pos: [-0.1, 0.49, -0.03] as [number, number, number], r: 0.11, sy: 0.7 },
            { pos: [0.03, 0.5, -0.09] as [number, number, number], r: 0.095, sy: 0.68 },
            { pos: [-0.04, 0.58, 0.05] as [number, number, number], r: 0.088, sy: 0.68 },
          ].map((c, ci) => (
            <mesh key={ci} position={c.pos} scale={[1, c.sy, 1]} castShadow receiveShadow>
              <dodecahedronGeometry args={[c.r, 1]} />
              <meshStandardMaterial color={item.accentColor} roughness={0.72} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
}

// =============================================================================
// 5. SLAT PANEL (mods: with_led, clean) — Instanced Wood Slats
// =============================================================================
function SlatPanelMesh({
  item,
  isBlueprint,
  isToon,
  isLowEnd,
}: {
  item: RoomItem;
  isBlueprint: boolean;
  isToon: boolean;
  isLowEnd: boolean;
}) {
  const w = item.widthCm * CM_TO_M;
  const h = item.heightCm * CM_TO_M;
  const count = isLowEnd ? 11 : Math.max(8, Math.min(24, Math.round(w * 8)));
  const accent = isBlueprint ? "#38bdf8" : item.accentColor;
  const slatsRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const mesh = slatsRef.current;
    if (!mesh) return;
    for (let i = 0; i < count; i++) {
      const x = (i / (count - 1) - 0.5) * (w - 0.08);
      _instDummy.position.set(x, 0, 0.022);
      _instDummy.rotation.set(0, 0, 0);
      _instDummy.scale.set(0.044, h - 0.02, 0.028);
      _instDummy.updateMatrix();
      mesh.setMatrixAt(i, _instDummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [count, w, h]);

  return (
    <group>
      {/* Dark Acoustic Felt Backing */}
      <mesh receiveShadow>
        <boxGeometry args={[w, h, 0.018]} />
        <meshStandardMaterial color="#0e1219" roughness={0.96} />
      </mesh>
      {/* Instanced Wood Slats (1 draw call) */}
      <instancedMesh
        ref={slatsRef}
        key={`slats-${count}`}
        args={[SHARED_UNIT_BOX, undefined, count]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color={item.color} roughness={0.58} metalness={0.05} />
      </instancedMesh>
      {/* Optional LED Cove Diffuser Channels */}
      {item.mod === "with_led" && (
        <>
          <mesh position={[0, h / 2 + 0.01, 0.018]} userData={{ skipOutline: true }}>
            <boxGeometry args={[w - 0.04, 0.016, 0.014]} />
            <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={isBlueprint ? 0.4 : isToon ? 0.35 : 0.9} roughness={0.28} />
          </mesh>
          <mesh position={[0, -h / 2 - 0.01, 0.018]} userData={{ skipOutline: true }}>
            <boxGeometry args={[w - 0.04, 0.014, 0.014]} />
            <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={isBlueprint ? 0.3 : isToon ? 0.25 : 0.65} roughness={0.28} />
          </mesh>
        </>
      )}
    </group>
  );
}

// =============================================================================
// 6. RUG (mods: woven, bordered, striped, round, shag)
// =============================================================================
function RugMesh({ item, isBlueprint }: { item: RoomItem; isBlueprint: boolean }) {
  const w = item.widthCm * CM_TO_M;
  const d = item.depthCm * CM_TO_M;
  const h = Math.max(0.005, item.heightCm * CM_TO_M);
  const rugTex = useMemo(() => {
    const borderCol = isBlueprint ? "#38bdf8" : item.accentColor;
    const baseCol = isBlueprint ? "#0c2b59" : item.color;
    return getPatternedRugTexture(baseCol, borderCol, borderCol);
  }, [isBlueprint, item.color, item.accentColor]);

  const baseGeo = useMemo(() => getRoundedBoxGeometry(w, h, d, 0.012, 2), [w, h, d]);

  const stripesRef = useRef<THREE.InstancedMesh>(null);
  const stripeCount = 5;
  const stripeDepth = d / (stripeCount * 2 + 1);
  useLayoutEffect(() => {
    if (item.mod !== "striped") return;
    const mesh = stripesRef.current;
    if (!mesh) return;
    const sw = Math.max(0.1, w - 0.08);
    for (let i = 0; i < stripeCount; i++) {
      const zOff = -d / 2 + stripeDepth * (i * 2 + 1.5);
      _instDummy.position.set(0, h + 0.001, zOff);
      _instDummy.rotation.set(0, 0, 0);
      _instDummy.scale.set(sw, 0.002, stripeDepth * 0.92);
      _instDummy.updateMatrix();
      mesh.setMatrixAt(i, _instDummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [item.mod, w, d, h, stripeDepth]);

  if (item.mod === "round") {
    const radius = Math.min(w, d) / 2;
    return (
      <group>
        <mesh position={[0, h / 2, 0]} receiveShadow>
          <cylinderGeometry args={[radius, radius, h, 40]} />
          <meshStandardMaterial color={isBlueprint ? "#0c2b59" : item.color} roughness={0.95} metalness={0.02} />
        </mesh>
        <mesh position={[0, h + 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow userData={{ skipOutline: true }}>
          <ringGeometry args={[radius * 0.78, radius * 0.9, 40]} />
          <meshStandardMaterial color={isBlueprint ? "#38bdf8" : item.accentColor} roughness={0.92} metalness={0.02} />
        </mesh>
        <mesh position={[0, h + 0.0012, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow userData={{ skipOutline: true }}>
          <circleGeometry args={[radius * 0.76, 40]} />
          <meshStandardMaterial map={rugTex} color="#ffffff" roughness={0.96} metalness={0.02} />
        </mesh>
      </group>
    );
  }

  if (item.mod === "shag") {
    const pileH = Math.max(0.016, h * 1.4);
    return (
      <group>
        <mesh position={[0, pileH * 0.35, 0]} receiveShadow>
          <boxGeometry args={[w, pileH * 0.7, d]} />
          <meshStandardMaterial color={isBlueprint ? "#0c2b59" : item.color} roughness={0.98} metalness={0.0} />
        </mesh>
        <mesh position={[0, pileH * 0.85, 0]} receiveShadow userData={{ skipOutline: true }}>
          <boxGeometry args={[Math.max(0.1, w - 0.06), pileH * 0.45, Math.max(0.1, d - 0.06)]} />
          <meshStandardMaterial map={rugTex} color="#ffffff" roughness={1.0} metalness={0.0} />
        </mesh>
      </group>
    );
  }

  if (item.mod === "striped") {
    return (
      <group>
        <mesh position={[0, h / 2, 0]} geometry={baseGeo} receiveShadow>
          <meshStandardMaterial color={isBlueprint ? "#0c2b59" : item.color} roughness={0.95} metalness={0.02} />
        </mesh>
        <instancedMesh
          ref={stripesRef}
          args={[SHARED_UNIT_BOX, undefined, stripeCount]}
          receiveShadow
          userData={{ skipOutline: true }}
        >
          <meshStandardMaterial color={isBlueprint ? "#38bdf8" : item.accentColor} roughness={0.94} metalness={0.02} />
        </instancedMesh>
      </group>
    );
  }

  if (item.mod === "bordered") {
    return (
      <group>
        <mesh position={[0, h / 2, 0]} geometry={baseGeo} receiveShadow>
          <meshStandardMaterial color={isBlueprint ? "#0c2b59" : item.accentColor} roughness={0.94} metalness={0.02} />
        </mesh>
        <mesh position={[0, h + 0.001, 0]} receiveShadow userData={{ skipOutline: true }}>
          <boxGeometry args={[Math.max(0.1, w - 0.18), 0.002, Math.max(0.1, d - 0.18)]} />
          <meshStandardMaterial color={isBlueprint ? "#082047" : item.color} roughness={0.96} metalness={0.02} />
        </mesh>
      </group>
    );
  }

  // Default: "woven" patterned area rug
  return (
    <group>
      <mesh position={[0, h / 2, 0]} geometry={baseGeo} receiveShadow>
        <meshStandardMaterial color={isBlueprint ? "#0c2b59" : item.color} roughness={0.94} metalness={0.02} />
      </mesh>
      <mesh position={[0, h + 0.0012, 0]} receiveShadow userData={{ skipOutline: true }}>
        <boxGeometry args={[Math.max(0.12, w - 0.12), 0.002, Math.max(0.12, d - 0.12)]} />
        <meshStandardMaterial map={rugTex} color="#ffffff" roughness={0.95} metalness={0.02} />
      </mesh>
    </group>
  );
}

// =============================================================================
// 7. NIGHTSTAND (mods: with_lamp, clean)
// =============================================================================
function NightstandMesh({
  item,
  isBlueprint,
  isToon,
}: {
  item: RoomItem;
  isBlueprint: boolean;
  isToon: boolean;
}) {
  const w = item.widthCm * CM_TO_M;
  const d = item.depthCm * CM_TO_M;
  const h = item.heightCm * CM_TO_M;
  const legH = 0.13;
  const bodyH = h - legH - 0.024;

  const bodyGeo = useMemo(() => getRoundedBoxGeometry(w, bodyH, d, 0.01, 2), [w, bodyH, d]);
  const topGeo = useMemo(() => getRoundedBoxGeometry(w + 0.032, 0.028, d + 0.032, 0.008, 2), [w, d]);
  const drawerGeo = useMemo(
    () => getRoundedBoxGeometry(w - 0.048, bodyH * 0.42, 0.018, 0.004, 1),
    [w, bodyH],
  );

  return (
    <group>
      {/* 4 Tapered Splayed Legs */}
      {[
        [-w / 2 + 0.06, legH / 2, -d / 2 + 0.06],
        [w / 2 - 0.06, legH / 2, -d / 2 + 0.06],
        [-w / 2 + 0.06, legH / 2, d / 2 - 0.06],
        [w / 2 - 0.06, legH / 2, d / 2 - 0.06],
      ].map(([lx, ly, lz], idx) => (
        <mesh key={idx} position={[lx!, ly!, lz!]} castShadow>
          <cylinderGeometry args={[0.016, 0.01, legH, 10]} />
          <meshStandardMaterial color="#1f1a16" roughness={0.62} />
        </mesh>
      ))}
      {/* Beveled Carcass */}
      <mesh position={[0, legH + bodyH / 2, 0]} geometry={bodyGeo} castShadow receiveShadow>
        <meshStandardMaterial color={item.color} roughness={0.62} />
      </mesh>
      {/* Overhanging Beveled Top */}
      <mesh position={[0, h - 0.012, 0]} geometry={topGeo} castShadow receiveShadow>
        <meshStandardMaterial color={item.color} roughness={0.5} />
      </mesh>
      {/* Two Recessed Beveled Drawers + Brushed Metal Pulls */}
      {[0.28, 0.72].map((frac, idx) => {
        const dy = legH + bodyH * frac;
        return (
          <group key={idx} position={[0, dy, d / 2 + 0.006]}>
            <mesh geometry={drawerGeo} receiveShadow>
              <meshStandardMaterial color={item.color} roughness={0.58} />
            </mesh>
            <mesh position={[0, 0.004, 0.014]} userData={{ skipOutline: true }}>
              <boxGeometry args={[Math.min(0.15, w * 0.34), 0.012, 0.014]} />
              <meshStandardMaterial color={item.accentColor} roughness={0.28} metalness={0.82} />
            </mesh>
          </group>
        );
      })}
      {/* Sculpted Ceramic Table Lamp */}
      {item.mod === "with_lamp" && (
        <group position={[0, h, -0.02]}>
          {/* Ceramic Ribbed Base */}
          <mesh position={[0, 0.065, 0]} castShadow>
            <cylinderGeometry args={[0.036, 0.056, 0.13, 18]} />
            <meshStandardMaterial color="#d8cfc3" roughness={0.65} />
          </mesh>
          {/* Brass Neck Collar */}
          <mesh position={[0, 0.155, 0]} userData={{ skipOutline: true }}>
            <cylinderGeometry args={[0.01, 0.012, 0.06, 12]} />
            <meshStandardMaterial color="#c9a56b" roughness={0.28} metalness={0.85} />
          </mesh>
          {/* Tapered Linen Drum Shade */}
          <mesh position={[0, 0.25, 0]} castShadow>
            <cylinderGeometry args={[0.095, 0.132, 0.17, 22, 1, true]} />
            <meshStandardMaterial
              color={isBlueprint ? "#38bdf8" : "#fff2dc"}
              emissive={isBlueprint ? "#38bdf8" : "#ffbe73"}
              emissiveIntensity={isBlueprint ? 0.35 : isToon ? 0.42 : 0.88}
              roughness={0.58}
              side={THREE.DoubleSide}
            />
          </mesh>
          {/* Warm Inner Bulb Diffuser */}
          <mesh position={[0, 0.22, 0]} userData={{ skipOutline: true }}>
            <sphereGeometry args={[0.028, 12, 12]} />
            <meshStandardMaterial
              color="#fff6e0"
              emissive="#ffcf8c"
              emissiveIntensity={isBlueprint ? 0.4 : 1.3}
              roughness={0.2}
            />
          </mesh>
        </group>
      )}
    </group>
  );
}

// =============================================================================
// 8. WARDROBE (mods: double, sliding)
// =============================================================================
function WardrobeMesh({ item }: { item: RoomItem }) {
  const w = item.widthCm * CM_TO_M;
  const d = item.depthCm * CM_TO_M;
  const h = item.heightCm * CM_TO_M;
  const plinthH = 0.08;
  const bodyH = h - plinthH - 0.024;
  const isSliding = item.mod === "sliding";

  const bodyGeo = useMemo(() => getRoundedBoxGeometry(w, bodyH, d, 0.008, 2), [w, bodyH, d]);
  const crownGeo = useMemo(() => getRoundedBoxGeometry(w + 0.036, 0.03, d + 0.032, 0.006, 2), [w, d]);
  const doorGeo = useMemo(() => getRoundedBoxGeometry(w * 0.486, bodyH - 0.024, 0.02, 0.004, 1), [w, bodyH]);

  return (
    <group>
      {/* Recessed Toe-Kick Plinth */}
      <mesh position={[0, plinthH / 2, -0.02]} receiveShadow>
        <boxGeometry args={[w - 0.05, plinthH, d - 0.05]} />
        <meshStandardMaterial color="#14171e" roughness={0.78} />
      </mesh>
      {/* Main Cabinet Body */}
      <mesh position={[0, plinthH + bodyH / 2, 0]} geometry={bodyGeo} castShadow receiveShadow>
        <meshStandardMaterial color={item.color} roughness={0.62} />
      </mesh>
      {/* Crown Top Trim */}
      <mesh position={[0, h - 0.012, 0.004]} geometry={crownGeo} castShadow receiveShadow>
        <meshStandardMaterial color={item.color} roughness={0.54} />
      </mesh>

      {isSliding ? (
        <>
          {/* Top & Bottom Aluminum Sliding Tracks */}
          {[plinthH + 0.008, h - 0.03].map((ty, idx) => (
            <mesh key={idx} position={[0, ty, d / 2 + 0.008]} userData={{ skipOutline: true }}>
              <boxGeometry args={[w - 0.02, 0.014, 0.026]} />
              <meshStandardMaterial color="#8f97a3" roughness={0.32} metalness={0.82} />
            </mesh>
          ))}
          {/* Overlapping Sliding Doors with Recessed Finger Pulls */}
          <mesh position={[-w * 0.24, plinthH + bodyH / 2, d / 2 + 0.004]} geometry={doorGeo} receiveShadow>
            <meshStandardMaterial color={item.color} roughness={0.58} />
          </mesh>
          <mesh position={[w * 0.24, plinthH + bodyH / 2, d / 2 + 0.018]} geometry={doorGeo} receiveShadow>
            <meshStandardMaterial color={item.color} roughness={0.54} />
          </mesh>
          <mesh position={[-w * 0.44, plinthH + bodyH * 0.5, d / 2 + 0.016]} userData={{ skipOutline: true }}>
            <boxGeometry args={[0.012, 0.34, 0.006]} />
            <meshStandardMaterial color={item.accentColor} roughness={0.3} metalness={0.8} />
          </mesh>
          <mesh position={[w * 0.44, plinthH + bodyH * 0.5, d / 2 + 0.03]} userData={{ skipOutline: true }}>
            <boxGeometry args={[0.012, 0.34, 0.006]} />
            <meshStandardMaterial color={item.accentColor} roughness={0.3} metalness={0.8} />
          </mesh>
        </>
      ) : (
        <>
          {/* Twin Beveled Doors + Tall Brushed Bar Pulls */}
          {[-1, 1].map((side) => (
            <group key={side}>
              <mesh position={[side * (w * 0.247), plinthH + bodyH / 2, d / 2 + 0.008]} geometry={doorGeo} receiveShadow>
                <meshStandardMaterial color={item.color} roughness={0.58} />
              </mesh>
              <mesh position={[side * 0.055, plinthH + bodyH * 0.52, d / 2 + 0.028]} userData={{ skipOutline: true }}>
                <cylinderGeometry args={[0.007, 0.007, 0.32, 10]} />
                <meshStandardMaterial color={item.accentColor} roughness={0.26} metalness={0.86} />
              </mesh>
            </group>
          ))}
        </>
      )}
    </group>
  );
}

// =============================================================================
// 9. BOOKSHELF (mods: open, wood) — Instanced Varied Books + Steel/Wood Frame
// =============================================================================
const BOOK_PALETTE = ["#c85a3a", "#3d6b8e", "#5b7d59", "#d4a259", "#6f4e6d", "#2f3d4c", "#b87344", "#8a4242"];

function BookshelfMesh({ item }: { item: RoomItem }) {
  const w = item.widthCm * CM_TO_M;
  const d = item.depthCm * CM_TO_M;
  const h = item.heightCm * CM_TO_M;
  const isWood = item.mod === "wood";

  const shelfFracs = [0.06, 0.29, 0.52, 0.75, 0.97];
  const shelfGeo = useMemo(() => getRoundedBoxGeometry(w - 0.04, 0.026, d - 0.01, 0.004, 1), [w, d]);

  // Precompute varied books across the 3 middle shelves (instanced in 1 draw call!)
  const books = useMemo(() => {
    const out: Array<{ pos: [number, number, number]; scale: [number, number, number]; rotZ: number; color: string }> = [];
    const usableW = Math.max(0.25, w - 0.14);
    const activeShelves = [0.29, 0.52, 0.75];
    activeShelves.forEach((frac, sIdx) => {
      const baseY = h * frac + 0.013;
      let cursorX = -usableW / 2 + 0.03;
      const maxX = usableW / 2 - 0.06;
      let bIdx = 0;
      while (cursorX < maxX && bIdx < 8) {
        const seed = sIdx * 13 + bIdx * 7;
        // Leave an airy gap on one side for a curated look
        if ((sIdx === 1 && bIdx === 4) || (sIdx === 2 && bIdx === 2)) {
          cursorX += 0.09;
          bIdx++;
          continue;
        }
        const bw = 0.022 + (seed % 4) * 0.007;
        const bh = 0.16 + ((seed * 3) % 5) * 0.022;
        const bd = d * (0.64 + (seed % 3) * 0.07);
        const tilt = bIdx === 6 && sIdx === 0 ? -0.18 : 0;
        out.push({
          pos: [cursorX + bw / 2, baseY + bh / 2, (seed % 2 === 0 ? 0.01 : -0.01)],
          scale: [bw, bh, bd],
          rotZ: tilt,
          color: BOOK_PALETTE[seed % BOOK_PALETTE.length]!,
        });
        cursorX += bw + 0.004;
        bIdx++;
      }
    });
    return out;
  }, [w, d, h]);

  const booksInstRef = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = booksInstRef.current;
    if (!mesh) return;
    for (let i = 0; i < books.length; i++) {
      const b = books[i]!;
      _instDummy.position.set(b.pos[0], b.pos[1], b.pos[2]);
      _instDummy.rotation.set(0, 0, b.rotZ);
      _instDummy.scale.set(b.scale[0], b.scale[1], b.scale[2]);
      _instDummy.updateMatrix();
      mesh.setMatrixAt(i, _instDummy.matrix);
      _instColor.set(b.color);
      mesh.setColorAt(i, _instColor);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [books]);

  return (
    <group>
      {isWood ? (
        <>
          {/* Full Wood Side Panels + Backboard */}
          {[-w / 2 + 0.015, w / 2 - 0.015].map((sx, idx) => (
            <mesh key={idx} position={[sx, h / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.03, h, d]} />
              <meshStandardMaterial color={item.color} roughness={0.62} />
            </mesh>
          ))}
          <mesh position={[0, h / 2, -d / 2 + 0.01]} receiveShadow>
            <boxGeometry args={[w - 0.04, h - 0.04, 0.018]} />
            <meshStandardMaterial color={item.color} roughness={0.74} />
          </mesh>
        </>
      ) : (
        <>
          {/* Open Powder-Coated Steel Frame Uprights */}
          {[
            [-w / 2 + 0.014, h / 2, -d / 2 + 0.014],
            [w / 2 - 0.014, h / 2, -d / 2 + 0.014],
            [-w / 2 + 0.014, h / 2, d / 2 - 0.014],
            [w / 2 - 0.014, h / 2, d / 2 - 0.014],
          ].map(([ux, uy, uz], idx) => (
            <mesh key={idx} position={[ux!, uy!, uz!]} castShadow>
              <boxGeometry args={[0.024, h, 0.024]} />
              <meshStandardMaterial color={item.accentColor} roughness={0.38} metalness={0.72} />
            </mesh>
          ))}
          {/* Diagonal Steel X-Brace on Back */}
          {[1, -1].map((dir) => (
            <mesh
              key={dir}
              position={[0, h * 0.52, -d / 2 + 0.012]}
              rotation={[0, 0, dir * Math.atan2(w * 0.85, h * 0.72)]}
              userData={{ skipOutline: true }}
            >
              <cylinderGeometry args={[0.005, 0.005, Math.hypot(w * 0.88, h * 0.76), 6]} />
              <meshStandardMaterial color={item.accentColor} roughness={0.36} metalness={0.75} />
            </mesh>
          ))}
        </>
      )}

      {/* Beveled Shelves */}
      {shelfFracs.map((frac, idx) => (
        <mesh key={idx} position={[0, h * frac, 0]} geometry={shelfGeo} castShadow receiveShadow>
          <meshStandardMaterial color={item.color} roughness={0.58} />
        </mesh>
      ))}

      {/* Instanced Varied Books (1 draw call!) */}
      {books.length > 0 && (
        <instancedMesh
          ref={booksInstRef}
          key={`books-${books.length}`}
          args={[SHARED_UNIT_BOX, undefined, books.length]}
          receiveShadow
          userData={{ skipOutline: true }}
        >
          <meshStandardMaterial roughness={0.74} />
        </instancedMesh>
      )}
    </group>
  );
}

// =============================================================================
// 10. LOUNGE SEAT (mods: armchair, loveseat, beanbag)
// =============================================================================
function LoungeChairMesh({ item }: { item: RoomItem }) {
  const w = item.widthCm * CM_TO_M;
  const d = item.depthCm * CM_TO_M;
  const h = item.heightCm * CM_TO_M;
  const isBeanbag = item.mod === "beanbag";
  const isLoveseat = item.mod === "loveseat";

  const baseFrameGeo = useMemo(() => getRoundedBoxGeometry(w, 0.09, d * 0.9, 0.014, 2), [w, d]);
  const seatGeo = useMemo(
    () => getRoundedBoxGeometry(isLoveseat ? (w - 0.24) / 2 : w - 0.18, 0.16, d * 0.78, 0.05, 2),
    [w, d, isLoveseat],
  );
  const backGeo = useMemo(
    () => getRoundedBoxGeometry(w - 0.18, h * 0.5, 0.17, 0.055, 2),
    [w, h],
  );
  const armGeo = useMemo(() => getRoundedBoxGeometry(0.11, h * 0.36, d * 0.86, 0.035, 2), [h, d]);
  const pillowGeo = useMemo(() => getRoundedBoxGeometry(0.26, 0.24, 0.1, 0.04, 2), []);

  if (isBeanbag) {
    return (
      <group>
        {/* Organic Multi-lobe Pouf Base */}
        <mesh position={[0, h * 0.34, 0.02]} scale={[w * 0.52, h * 0.4, d * 0.52]} castShadow receiveShadow>
          <sphereGeometry args={[1, 24, 18]} />
          <meshStandardMaterial color={item.color} roughness={0.94} />
        </mesh>
        {/* Sculpted Backrest Crest */}
        <mesh position={[0, h * 0.62, -d * 0.18]} scale={[w * 0.36, h * 0.34, d * 0.28]} castShadow receiveShadow>
          <sphereGeometry args={[1, 20, 16]} />
          <meshStandardMaterial color={item.color} roughness={0.94} />
        </mesh>
        {/* Top Stitched Handle Tab */}
        <mesh position={[0, h * 0.92, -d * 0.2]} userData={{ skipOutline: true }}>
          <boxGeometry args={[0.06, 0.045, 0.018]} />
          <meshStandardMaterial color={item.accentColor} roughness={0.85} />
        </mesh>
      </group>
    );
  }

  return (
    <group>
      {/* Tapered Splayed Hardwood Legs */}
      {[
        [-w / 2 + 0.08, 0.1, -d / 2 + 0.08],
        [w / 2 - 0.08, 0.1, -d / 2 + 0.08],
        [-w / 2 + 0.08, 0.1, d / 2 - 0.08],
        [w / 2 - 0.08, 0.1, d / 2 - 0.08],
      ].map(([lx, ly, lz], idx) => (
        <mesh key={idx} position={[lx!, ly!, lz!]} castShadow>
          <cylinderGeometry args={[0.022, 0.013, 0.2, 12]} />
          <meshStandardMaterial color={item.accentColor} roughness={0.56} />
        </mesh>
      ))}
      {/* Hardwood Base Rail */}
      <mesh position={[0, 0.22, 0]} geometry={baseFrameGeo} castShadow receiveShadow>
        <meshStandardMaterial color={item.accentColor} roughness={0.58} />
      </mesh>
      {/* Plush Seat Cushion(s) */}
      {isLoveseat ? (
        [-1, 1].map((side) => (
          <mesh
            key={side}
            position={[side * ((w - 0.22) / 4), 0.34, 0.04]}
            geometry={seatGeo}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial color={item.color} roughness={0.88} />
          </mesh>
        ))
      ) : (
        <mesh position={[0, 0.34, 0.04]} geometry={seatGeo} castShadow receiveShadow>
          <meshStandardMaterial color={item.color} roughness={0.88} />
        </mesh>
      )}
      {/* Reclined Plush Backrest Cushion */}
      <mesh position={[0, 0.36 + h * 0.25, -d / 2 + 0.14]} rotation={[-0.18, 0, 0]} geometry={backGeo} castShadow receiveShadow>
        <meshStandardMaterial color={item.color} roughness={0.88} />
      </mesh>
      {/* Rounded Armrests */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (w / 2 - 0.055), 0.3 + h * 0.16, 0.01]} geometry={armGeo} castShadow receiveShadow>
          <meshStandardMaterial color={item.color} roughness={0.86} />
        </mesh>
      ))}
      {/* Accent Throw Pillow */}
      <mesh position={[-w * 0.22, 0.5, -d * 0.14]} rotation={[-0.22, 0.35, 0.08]} geometry={pillowGeo} castShadow>
        <meshStandardMaterial color={item.accentColor} roughness={0.9} />
      </mesh>
    </group>
  );
}

// =============================================================================
// 11. CREDENZA / CABINET (mods: credenza, mini_fridge, drawers)
// =============================================================================
function CredenzaMesh({ item }: { item: RoomItem }) {
  const w = item.widthCm * CM_TO_M;
  const d = item.depthCm * CM_TO_M;
  const h = item.heightCm * CM_TO_M;
  const isFridge = item.mod === "mini_fridge";
  const isDrawers = item.mod === "drawers";

  const fridgeBodyGeo = useMemo(() => getRoundedBoxGeometry(w, h - 0.025, d, 0.022, 2), [w, h, d]);
  const fridgeDoorGeo = useMemo(() => getRoundedBoxGeometry(w - 0.014, h - 0.06, 0.028, 0.014, 2), [w, h]);
  const cabBodyGeo = useMemo(() => getRoundedBoxGeometry(w, h - 0.16, d, 0.01, 2), [w, h, d]);
  const cabTopGeo = useMemo(() => getRoundedBoxGeometry(w + 0.028, 0.026, d + 0.028, 0.006, 2), [w, d]);
  const drawerFrontGeo = useMemo(() => getRoundedBoxGeometry(w - 0.05, (h - 0.22) / 3 - 0.014, 0.018, 0.004, 1), [w, h]);
  const cabDoorGeo = useMemo(() => getRoundedBoxGeometry(w * 0.47, h - 0.21, 0.018, 0.004, 1), [w, h]);

  if (isFridge) {
    return (
      <group>
        {/* Rubber Leveling Feet */}
        {[
          [-w / 2 + 0.06, 0.012, -d / 2 + 0.06],
          [w / 2 - 0.06, 0.012, -d / 2 + 0.06],
          [-w / 2 + 0.06, 0.012, d / 2 - 0.06],
          [w / 2 - 0.06, 0.012, d / 2 - 0.06],
        ].map(([fx, fy, fz], idx) => (
          <mesh key={idx} position={[fx!, fy!, fz!]}>
            <cylinderGeometry args={[0.022, 0.024, 0.024, 10]} />
            <meshStandardMaterial color="#111317" roughness={0.85} />
          </mesh>
        ))}
        {/* Rounded Appliance Cabinet */}
        <mesh position={[0, h / 2 + 0.01, 0]} geometry={fridgeBodyGeo} castShadow receiveShadow>
          <meshStandardMaterial color={item.color} roughness={0.26} metalness={0.48} />
        </mesh>
        {/* Beveled Door Slab */}
        <mesh position={[0, h / 2 + 0.015, d / 2 + 0.008]} geometry={fridgeDoorGeo} receiveShadow>
          <meshStandardMaterial color={item.color} roughness={0.22} metalness={0.52} />
        </mesh>
        {/* Tubular Chrome Handle */}
        <mesh position={[w / 2 - 0.055, h * 0.62, d / 2 + 0.042]} userData={{ skipOutline: true }}>
          <cylinderGeometry args={[0.009, 0.009, Math.min(0.28, h * 0.34), 12]} />
          <meshStandardMaterial color={item.accentColor} roughness={0.18} metalness={0.92} />
        </mesh>
        {/* Subtle Status LED */}
        <mesh position={[-w / 2 + 0.06, h - 0.05, d / 2 + 0.024]} userData={{ skipOutline: true }}>
          <boxGeometry args={[0.026, 0.006, 0.004]} />
          <meshStandardMaterial color="#38bdf8" emissive="#38bdf8" emissiveIntensity={1.1} />
        </mesh>
      </group>
    );
  }

  return (
    <group>
      {/* Tapered Splayed Legs */}
      {[
        [-w / 2 + 0.08, 0.08, -d / 2 + 0.07],
        [w / 2 - 0.08, 0.08, -d / 2 + 0.07],
        [-w / 2 + 0.08, 0.08, d / 2 - 0.07],
        [w / 2 - 0.08, 0.08, d / 2 - 0.07],
      ].map(([lx, ly, lz], idx) => (
        <mesh key={idx} position={[lx!, ly!, lz!]} castShadow>
          <cylinderGeometry args={[0.018, 0.011, 0.16, 10]} />
          <meshStandardMaterial color="#1a1817" roughness={0.62} />
        </mesh>
      ))}
      {/* Main Beveled Body */}
      <mesh position={[0, 0.16 + (h - 0.16) / 2, 0]} geometry={cabBodyGeo} castShadow receiveShadow>
        <meshStandardMaterial color={item.color} roughness={0.6} />
      </mesh>
      {/* Overhanging Top */}
      <mesh position={[0, h - 0.01, 0]} geometry={cabTopGeo} castShadow receiveShadow>
        <meshStandardMaterial color={item.color} roughness={0.48} />
      </mesh>
      {isDrawers ? (
        [0.2, 0.5, 0.8].map((frac, idx) => {
          const dy = 0.17 + (h - 0.2) * frac;
          return (
            <group key={idx} position={[0, dy, d / 2 + 0.008]}>
              <mesh geometry={drawerFrontGeo} receiveShadow>
                <meshStandardMaterial color={item.color} roughness={0.56} />
              </mesh>
              <mesh position={[0, 0.006, 0.014]} userData={{ skipOutline: true }}>
                <boxGeometry args={[Math.min(0.24, w * 0.28), 0.012, 0.014]} />
                <meshStandardMaterial color={item.accentColor} roughness={0.28} metalness={0.85} />
              </mesh>
            </group>
          );
        })
      ) : (
        [-1, 1].map((side) => (
          <group key={side}>
            <mesh position={[side * (w * 0.242), 0.16 + (h - 0.18) / 2, d / 2 + 0.008]} geometry={cabDoorGeo} receiveShadow>
              <meshStandardMaterial color={item.color} roughness={0.56} />
            </mesh>
            <mesh position={[side * 0.045, 0.16 + (h - 0.18) * 0.62, d / 2 + 0.024]} userData={{ skipOutline: true }}>
              <cylinderGeometry args={[0.007, 0.007, 0.12, 10]} />
              <meshStandardMaterial color={item.accentColor} roughness={0.26} metalness={0.86} />
            </mesh>
          </group>
        ))
      )}
    </group>
  );
}

// =============================================================================
// 12. FLOOR LAMP (mods: drum, arc, led_bar)
// =============================================================================
function FloorLampMesh({
  item,
  isBlueprint,
  isToon,
}: {
  item: RoomItem;
  isBlueprint: boolean;
  isToon: boolean;
}) {
  const h = item.heightCm * CM_TO_M;
  const isArc = item.mod === "arc";
  const isLedBar = item.mod === "led_bar";

  const arcTubeGeo = useMemo(() => {
    if (!isArc) return null;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.04, 0),
      new THREE.Vector3(0, h * 0.72, 0),
      new THREE.Vector3(0, h * 0.96, 0.12),
      new THREE.Vector3(0, h * 0.98, 0.34),
      new THREE.Vector3(0, h * 0.87, 0.44),
    ]);
    return new THREE.TubeGeometry(curve, 24, 0.011, 10, false);
  }, [isArc, h]);

  const ledBaseGeo = useMemo(() => getRoundedBoxGeometry(0.22, 0.024, 0.22, 0.006, 2), []);

  if (isLedBar) {
    return (
      <group>
        <mesh position={[0, 0.012, 0]} geometry={ledBaseGeo} castShadow receiveShadow>
          <meshStandardMaterial color={item.color} roughness={0.4} metalness={0.68} />
        </mesh>
        <mesh position={[0, h / 2, 0]} castShadow>
          <boxGeometry args={[0.036, h, 0.036]} />
          <meshStandardMaterial color={item.color} roughness={0.34} metalness={0.78} />
        </mesh>
        <mesh position={[0, h / 2, 0.019]} userData={{ skipOutline: true }}>
          <boxGeometry args={[0.018, h - 0.08, 0.006]} />
          <meshStandardMaterial
            color={item.accentColor}
            emissive={item.accentColor}
            emissiveIntensity={isBlueprint ? 0.45 : isToon ? 0.45 : 1.15}
            roughness={0.2}
          />
        </mesh>
      </group>
    );
  }

  return (
    <group>
      {/* Weighted Stepped Marble/Metal Base */}
      <mesh position={[0, 0.016, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.165, 0.175, 0.032, 24]} />
        <meshStandardMaterial color={item.color} roughness={0.38} metalness={0.62} />
      </mesh>
      <mesh position={[0, 0.036, 0]} userData={{ skipOutline: true }}>
        <cylinderGeometry args={[0.035, 0.048, 0.018, 16]} />
        <meshStandardMaterial color="#c9a56b" roughness={0.28} metalness={0.84} />
      </mesh>

      {isArc && arcTubeGeo ? (
        <>
          <mesh geometry={arcTubeGeo} castShadow>
            <meshStandardMaterial color={item.color} roughness={0.3} metalness={0.82} />
          </mesh>
          {/* Domed Metal Cap + Opal Diffuser Globe */}
          <mesh position={[0, h * 0.85, 0.44]} castShadow>
            <sphereGeometry args={[0.125, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55]} />
            <meshStandardMaterial color={item.color} roughness={0.32} metalness={0.76} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, h * 0.81, 0.44]} userData={{ skipOutline: true }}>
            <sphereGeometry args={[0.082, 16, 14]} />
            <meshStandardMaterial
              color={isBlueprint ? "#38bdf8" : item.accentColor}
              emissive={isBlueprint ? "#38bdf8" : item.accentColor}
              emissiveIntensity={isBlueprint ? 0.35 : isToon ? 0.4 : 0.95}
              roughness={0.3}
            />
          </mesh>
        </>
      ) : (
        <>
          {/* Slim Pole with Brass Joint Collar */}
          <mesh position={[0, h * 0.44, 0]} castShadow>
            <cylinderGeometry args={[0.012, 0.014, h * 0.84, 12]} />
            <meshStandardMaterial color={item.color} roughness={0.32} metalness={0.8} />
          </mesh>
          <mesh position={[0, h * 0.56, 0]} userData={{ skipOutline: true }}>
            <cylinderGeometry args={[0.017, 0.017, 0.035, 12]} />
            <meshStandardMaterial color="#c9a56b" roughness={0.28} metalness={0.85} />
          </mesh>
          {/* Tapered Open-Ended Linen Drum Shade */}
          <mesh position={[0, h - 0.14, 0]} castShadow>
            <cylinderGeometry args={[0.145, 0.195, 0.27, 24, 1, true]} />
            <meshStandardMaterial
              color={isBlueprint ? "#38bdf8" : item.accentColor}
              emissive={isBlueprint ? "#38bdf8" : item.accentColor}
              emissiveIntensity={isBlueprint ? 0.35 : isToon ? 0.38 : 0.85}
              roughness={0.58}
              side={THREE.DoubleSide}
            />
          </mesh>
          {/* Warm Inner Bulb */}
          <mesh position={[0, h - 0.17, 0]} userData={{ skipOutline: true }}>
            <sphereGeometry args={[0.036, 12, 12]} />
            <meshStandardMaterial
              color="#fff6e0"
              emissive="#ffcf8c"
              emissiveIntensity={isBlueprint ? 0.4 : 1.35}
              roughness={0.2}
            />
          </mesh>
        </>
      )}
    </group>
  );
}

// =============================================================================
// 13. MIRROR (mods: rect, arched)
// =============================================================================
function MirrorMesh({ item, isBlueprint }: { item: RoomItem; isBlueprint: boolean }) {
  const w = item.widthCm * CM_TO_M;
  const h = item.heightCm * CM_TO_M;
  const isArched = item.mod === "arched";

  const archGeos = useMemo(() => {
    if (!isArched) return null;
    const r = w / 2;
    const rectH = Math.max(0.1, h - r);
    const makeArch = (width: number, totalH: number, depth: number) => {
      const rad = width / 2;
      const bodyH = Math.max(0.05, totalH - rad);
      const s = new THREE.Shape();
      s.moveTo(-rad, -totalH / 2);
      s.lineTo(rad, -totalH / 2);
      s.lineTo(rad, -totalH / 2 + bodyH);
      s.absarc(0, -totalH / 2 + bodyH, rad, 0, Math.PI, false);
      s.closePath();
      return new THREE.ExtrudeGeometry(s, {
        depth,
        bevelEnabled: true,
        bevelThickness: 0.004,
        bevelSize: 0.004,
        bevelSegments: 2,
        curveSegments: 22,
      });
    };
    return {
      frame: makeArch(w, h, 0.026),
      glass: makeArch(Math.max(0.08, w - 0.055), Math.max(0.12, h - 0.055), 0.006),
      rectH,
    };
  }, [isArched, w, h]);

  const rectFrameGeo = useMemo(() => getRoundedBoxGeometry(w, h, 0.032, 0.008, 2), [w, h]);

  if (isArched && archGeos) {
    return (
      <group>
        <mesh geometry={archGeos.frame} castShadow receiveShadow>
          <meshStandardMaterial color={item.color} roughness={0.34} metalness={0.68} />
        </mesh>
        <mesh position={[0, 0, 0.027]} geometry={archGeos.glass} userData={{ skipOutline: true }}>
          <meshStandardMaterial
            color={isBlueprint ? "#1c5a9e" : item.accentColor}
            roughness={0.05}
            metalness={0.94}
          />
        </mesh>
      </group>
    );
  }

  return (
    <group>
      <mesh geometry={rectFrameGeo} castShadow receiveShadow>
        <meshStandardMaterial color={item.color} roughness={0.36} metalness={0.62} />
      </mesh>
      <mesh position={[0, 0, 0.017]} userData={{ skipOutline: true }}>
        <planeGeometry args={[w - 0.06, h - 0.06]} />
        <meshStandardMaterial
          color={isBlueprint ? "#1c5a9e" : item.accentColor}
          roughness={0.05}
          metalness={0.94}
        />
      </mesh>
    </group>
  );
}

// =============================================================================
// 14. WALL ART (mods: minimal, pegboard, neon)
// =============================================================================
function WallArtMesh({
  item,
  isBlueprint,
  isToon,
}: {
  item: RoomItem;
  isBlueprint: boolean;
  isToon: boolean;
}) {
  const w = item.widthCm * CM_TO_M;
  const h = item.heightCm * CM_TO_M;
  const isPegboard = item.mod === "pegboard";
  const isNeon = item.mod === "neon";

  const frameGeo = useMemo(() => getRoundedBoxGeometry(w, h, 0.032, 0.006, 2), [w, h]);
  const pegGeo = useMemo(() => getRoundedBoxGeometry(w, h, 0.02, 0.014, 2), [w, h]);

  const pegHolesRef = useRef<THREE.InstancedMesh>(null);
  const pegCols = Math.max(4, Math.min(10, Math.round(w * 9)));
  const pegRows = Math.max(3, Math.min(7, Math.round(h * 8)));
  const pegTotal = pegCols * pegRows;

  useLayoutEffect(() => {
    if (!isPegboard) return;
    const mesh = pegHolesRef.current;
    if (!mesh) return;
    let idx = 0;
    for (let r = 0; r < pegRows; r++) {
      const y = (r / Math.max(1, pegRows - 1) - 0.5) * (h - 0.12);
      for (let c = 0; c < pegCols; c++) {
        const x = (c / Math.max(1, pegCols - 1) - 0.5) * (w - 0.12);
        _instDummy.position.set(x, y, 0.012);
        _instDummy.rotation.set(0, 0, 0);
        _instDummy.scale.set(0.008, 0.02, 0.004);
        _instDummy.updateMatrix();
        mesh.setMatrixAt(idx++, _instDummy.matrix);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [isPegboard, pegCols, pegRows, w, h]);

  if (isNeon) {
    return (
      <group>
        {/* Dark Acrylic Backing Plate */}
        <mesh>
          <boxGeometry args={[w, h * 0.55, 0.01]} />
          <meshStandardMaterial color="#0b0f17" roughness={0.35} metalness={0.3} transparent opacity={0.78} />
        </mesh>
        {/* Glowing Neon Tube Bar */}
        <mesh position={[0, 0, 0.02]} rotation={[0, 0, Math.PI / 2]} userData={{ skipOutline: true }}>
          <capsuleGeometry args={[0.014, Math.max(0.1, w - 0.12), 8, 14]} />
          <meshStandardMaterial
            color={item.accentColor}
            emissive={item.accentColor}
            emissiveIntensity={isBlueprint ? 0.5 : isToon ? 0.5 : 1.5}
            roughness={0.18}
          />
        </mesh>
      </group>
    );
  }

  if (isPegboard) {
    return (
      <group>
        <mesh geometry={pegGeo} castShadow receiveShadow>
          <meshStandardMaterial color={item.color} roughness={0.62} />
        </mesh>
        {/* Instanced Pegboard Slots (1 draw call) */}
        <instancedMesh
          ref={pegHolesRef}
          key={`pegs-${pegTotal}`}
          args={[SHARED_UNIT_BOX, undefined, pegTotal]}
          userData={{ skipOutline: true }}
        >
          <meshStandardMaterial color="#0b0e14" roughness={0.9} />
        </instancedMesh>
        {/* Two Clip-on Mini Organizer Shelves */}
        <mesh position={[-w * 0.2, -h * 0.16, 0.052]} castShadow>
          <boxGeometry args={[w * 0.36, 0.014, 0.088]} />
          <meshStandardMaterial color={item.accentColor} roughness={0.45} metalness={0.35} />
        </mesh>
        <mesh position={[w * 0.22, h * 0.18, 0.044]} castShadow>
          <boxGeometry args={[w * 0.28, 0.014, 0.072]} />
          <meshStandardMaterial color={item.accentColor} roughness={0.45} metalness={0.35} />
        </mesh>
      </group>
    );
  }

  // Minimal: Deep Gallery Shadowbox + Mat Board + Abstract Composition
  return (
    <group>
      <mesh geometry={frameGeo} castShadow receiveShadow>
        <meshStandardMaterial color={item.color} roughness={0.5} />
      </mesh>
      {/* Off-white Gallery Mat */}
      <mesh position={[0, 0, 0.017]} userData={{ skipOutline: true }}>
        <planeGeometry args={[w - 0.065, h - 0.065]} />
        <meshStandardMaterial color="#ece8df" roughness={0.92} />
      </mesh>
      {/* Layered Geometric Minimalist Artwork */}
      <mesh position={[-w * 0.06, -h * 0.04, 0.0185]} userData={{ skipOutline: true }}>
        <circleGeometry args={[Math.min(w, h) * 0.24, 28]} />
        <meshStandardMaterial color={item.accentColor} roughness={0.85} />
      </mesh>
      <mesh position={[w * 0.12, h * 0.1, 0.0195]} userData={{ skipOutline: true }}>
        <planeGeometry args={[w * 0.26, h * 0.36]} />
        <meshStandardMaterial color={item.color} roughness={0.88} />
      </mesh>
    </group>
  );
}

// =============================================================================
// ROOM ITEM WRAPPER (Selection, Dragging, Clean EdgesGeometry Highlight)
// =============================================================================
const RoomItemInstance = memo(function RoomItemInstance({
  item,
  bounds,
  renderStyle,
  isLowEnd,
  skyTex,
  isSelected = false,
  isDragging = false,
  onSelect,
  onDragStart,
  itemGroupsRef,
}: {
  item: RoomItem;
  bounds: RoomBounds;
  renderStyle: RenderStyle;
  isLowEnd: boolean;
  skyTex: THREE.CanvasTexture;
  isSelected?: boolean;
  isDragging?: boolean;
  onSelect?: (id: string) => void;
  onDragStart?: (id: string, e: ThreeEvent<PointerEvent>) => void;
  itemGroupsRef?: React.MutableRefObject<Map<string, THREE.Group>>;
}) {
  const isBlueprint = renderStyle === "blueprint";
  const isToon = renderStyle === "toon";
  const w = item.widthCm * CM_TO_M;
  const d = item.depthCm * CM_TO_M;
  const h = item.heightCm * CM_TO_M;

  const isWallItem =
    item.kind === "door" ||
    item.kind === "window" ||
    item.kind === "mirror" ||
    item.kind === "slat_panel" ||
    item.kind === "wall_art";

  let position: [number, number, number] = [item.xCm * CM_TO_M, 0, item.zCm * CM_TO_M];
  let rotY = (-item.rotationDeg * Math.PI) / 180;

  if (isWallItem && item.wall) {
    const alongCm = item.xCm;
    const yCm = item.kind === "door" ? 0 : item.yCm ?? (item.kind === "mirror" ? 84 : 142);
    const placement = getWallPlacement(item.wall, alongCm, yCm, bounds, item.kind === "slat_panel" ? 0.018 : 0.025);
    position = placement.pos;
    rotY = placement.rotY;
  }

  const visualGroupRef = useRef<THREE.Group>(null);
  const invalidate = useThree((s) => s.invalidate);
  const wiggleRef = useRef<{ active: boolean; elapsed: number }>({ active: false, elapsed: 0 });
  const prevSelectedRef = useRef(isSelected);
  const prevRotRef = useRef(item.rotationDeg);
  const canWiggle = item.kind !== "door" && item.kind !== "window" && item.kind !== "rug";

  // Trigger a crisp damped spring wiggle on select or rotate
  useLayoutEffect(() => {
    if (!canWiggle) return;
    const justSelected = isSelected && !prevSelectedRef.current;
    const justRotated = item.rotationDeg !== prevRotRef.current;
    prevSelectedRef.current = isSelected;
    prevRotRef.current = item.rotationDeg;
    if (justSelected || justRotated) {
      wiggleRef.current.active = true;
      wiggleRef.current.elapsed = 0;
      invalidate();
    }
  }, [canWiggle, isSelected, item.rotationDeg, invalidate]);

  useFrame((_, delta) => {
    const wState = wiggleRef.current;
    const g = visualGroupRef.current;
    if (!wState.active || !g) return;
    if (isDragging) {
      wState.active = false;
      g.position.y = 0;
      g.rotation.z = 0;
      g.scale.set(1, 1, 1);
      return;
    }
    wState.elapsed += Math.min(delta, 0.05);
    const t = wState.elapsed;
    if (t >= 0.48) {
      wState.active = false;
      g.position.y = 0;
      g.rotation.z = 0;
      g.scale.set(1, 1, 1);
      return;
    }
    const env = Math.exp(-t * 9.5);
    g.rotation.z = Math.sin(t * 28) * env * 0.055;
    g.position.y = Math.max(0, Math.sin(t * 16) * env * 0.024);
    const sy = 1 + Math.sin(t * 22) * env * 0.032;
    const sxz = 1 / Math.sqrt(sy);
    g.scale.set(sxz, sy, sxz);
    invalidate();
  });

  // Disable raycasting on all high-poly visual child meshes — only the single 12-triangle proxy hitbox below is raycasted
  useLayoutEffect(() => {
    visualGroupRef.current?.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Sprite) {
        obj.raycast = NOOP_RAYCAST;
      }
    });
  }, [item.kind, item.mod, item.curtains, isLowEnd]);

  const highlightCenterY =
    item.kind === "window" || item.kind === "mirror" || item.kind === "slat_panel" || item.kind === "wall_art"
      ? 0
      : h / 2;

  const hitW = Math.max(0.02, w);
  const hitH = Math.max(0.01, h);
  const hitD = Math.max(isWallItem ? 0.04 : 0.02, d);

  return (
    <group
      ref={(node) => {
        if (!itemGroupsRef) return;
        if (node) itemGroupsRef.current.set(item.id, node);
        else itemGroupsRef.current.delete(item.id);
      }}
      position={position}
      rotation={[0, rotY, 0]}
      name={`room-item-${item.id}`}
      userData={{ isSelectableRoomItem: true }}
    >
      {/* Lightweight 12-triangle proxy hitbox matching exact component dimensions (omitted for fixed door/window) */}
      {item.kind !== "door" && item.kind !== "window" && (
        <mesh
          geometry={SHARED_UNIT_BOX}
          position={[0, highlightCenterY, isWallItem ? hitD / 2 : 0]}
          scale={[hitW, hitH, hitD]}
          userData={{ skipOutline: true, skipToon: true, isSelectableRoomItem: true }}
          onPointerDown={(e) => {
            e.stopPropagation();
            if (onDragStart) {
              onDragStart(item.id, e);
            } else {
              onSelect?.(item.id);
            }
          }}
          onPointerOver={(e) => {
            e.stopPropagation();
            document.body.style.cursor = item.locked
              ? "pointer"
              : isDragging
                ? "grabbing"
                : "grab";
          }}
          onPointerOut={() => {
            if (!isDragging) document.body.style.cursor = "";
          }}
        >
          <meshBasicMaterial colorWrite={false} depthWrite={false} />
        </mesh>
      )}

      {/* Crisp 12-edge architectural selection box (no diagonal triangle wireframe!) */}
      {isSelected && (
        <lineSegments
          geometry={SHARED_EDGE_BOX}
          position={[0, highlightCenterY, isWallItem ? 0.04 : 0]}
          scale={[w + 0.06, Math.max(0.05, h + 0.06), Math.max(0.07, d + 0.06)]}
          userData={{ skipOutline: true, skipToon: true }}
          raycast={NOOP_RAYCAST}
        >
          <lineBasicMaterial
            color={item.locked ? "#4ade80" : isBlueprint ? "#7dd3fc" : "#f59e0b"}
            transparent
            opacity={0.88}
            depthWrite={false}
          />
        </lineSegments>
      )}
      <group ref={visualGroupRef}>
        {item.kind === "bed" && <BedMesh item={item} isLowEnd={isLowEnd} />}
        {item.kind === "door" && <DoorMesh item={item} isBlueprint={isBlueprint} />}
        {item.kind === "window" && <WindowMesh item={item} isBlueprint={isBlueprint} isToon={isToon} skyTex={skyTex} />}
        {item.kind === "plant" && <PlantMesh item={item} isLowEnd={isLowEnd} />}
        {item.kind === "slat_panel" && <SlatPanelMesh item={item} isBlueprint={isBlueprint} isToon={isToon} isLowEnd={isLowEnd} />}
        {item.kind === "nightstand" && <NightstandMesh item={item} isBlueprint={isBlueprint} isToon={isToon} />}
        {item.kind === "wardrobe" && <WardrobeMesh item={item} />}
        {item.kind === "bookshelf" && <BookshelfMesh item={item} />}
        {item.kind === "lounge_chair" && <LoungeChairMesh item={item} />}
        {item.kind === "credenza" && <CredenzaMesh item={item} />}
        {item.kind === "floor_lamp" && <FloorLampMesh item={item} isBlueprint={isBlueprint} isToon={isToon} />}
        {item.kind === "mirror" && <MirrorMesh item={item} isBlueprint={isBlueprint} />}
        {item.kind === "wall_art" && <WallArtMesh item={item} isBlueprint={isBlueprint} isToon={isToon} />}
        {item.kind === "rug" && <RugMesh item={item} isBlueprint={isBlueprint} />}
      </group>
    </group>
  );
});

export const RoomItemsRenderer = memo(function RoomItemsRenderer({
  items,
  bounds,
  renderStyle,
  isLowEnd,
  selectedRoomItemId = null,
  draggingRoomItemId = null,
  onSelectRoomItem,
  onDragRoomItemStart,
  itemGroupsRef,
}: {
  items: RoomItem[];
  bounds: RoomBounds;
  renderStyle: RenderStyle;
  isLowEnd: boolean;
  selectedRoomItemId?: string | null;
  draggingRoomItemId?: string | null;
  onSelectRoomItem?: (id: string) => void;
  onDragRoomItemStart?: (id: string, e: ThreeEvent<PointerEvent>) => void;
  itemGroupsRef?: React.MutableRefObject<Map<string, THREE.Group>>;
}) {
  const skyTex = useOvercastWindowTexture();

  return (
    <group name="room-dynamic-items">
      {items.map((item) => (
        <RoomItemInstance
          key={item.id}
          item={item}
          bounds={bounds}
          renderStyle={renderStyle}
          isLowEnd={isLowEnd}
          skyTex={skyTex}
          isSelected={selectedRoomItemId === item.id}
          isDragging={draggingRoomItemId === item.id}
          onSelect={onSelectRoomItem}
          onDragStart={onDragRoomItemStart}
          itemGroupsRef={itemGroupsRef}
        />
      ))}
    </group>
  );
});
