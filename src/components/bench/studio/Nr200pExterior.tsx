import { useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";

import type { PanelMode } from "@/core/generated/PanelMode";

import {
  buildNr200pExteriorSpec,
  type ExteriorBoxElement,
  type ExteriorCylinderElement,
  type ExteriorMaterialRole,
  type ExteriorVec3,
  type Nr200pExteriorSpec,
} from "./nr200pGeometry";

/**
 * M5.6a — Procedural Three.js / React Three Fiber NR200P Visual Exterior Shell.
 *
 * Strictly visual-only stage shell:
 * - Coordinates come solely from `nr200pGeometry.ts` (`visual_exterior_stage`),
 *   never from `CaseProofModel` or compatibility rules.
 * - Raycasting is disabled on every exterior primitive (`raycast={NOOP_RAYCAST}`)
 *   so 3D proof selection and hover events pass straight through to proof geometry.
 * - Zero external textures, zero network calls, zero per-frame animations.
 */

export const EXTERIOR_PALETTE = {
  frame: "#1a1e24",
  shell: "#242a34",
  recess: "#0d1015",
  foot: "#14181e",
  mesh: "#363f4c",
  cutout: "#090b0e",
  glass: "#151d26",
  frit: "#0c0f13",
  fastener: "#758292",
  accent: "#e58f3c",
  silhouetteEdge: "#485260",
} as const;

/** Disables Three.js raycast hit-testing on decorative/structural exterior geometry. */
export const NOOP_RAYCAST = (): void => {};

export interface Nr200pExteriorProps {
  /** Controlled visual panel variant (`tempered_glass` vs `steel`). */
  panelMode?: PanelMode;
  /** Visual stage placement offset (defaults to stage origin `[0, 0, 0]`). */
  position?: ExteriorVec3;
  /** Toggles overall shell visibility without unmounting geometries. */
  visible?: boolean;
  /** Allows interior-cutaway states to hide the showcase side panel (`+X`). */
  showPrimarySidePanel?: boolean;
  /** Clamped scalar `[0..1]` for showcase side panel opacity modulation. */
  primaryPanelOpacity?: number;
  /** Clamped scalar `[0..1]` for opposite motherboard-tray side panel (`-X`) opacity modulation. */
  oppositePanelOpacity?: number;
}

/**
 * Builds a small procedural perforated-steel pattern on an offscreen 2D canvas.
 * Returns `null` cleanly in headless/test DOMs lacking Canvas 2D support.
 */
export function createPerforatedSteelTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") {
    return null;
  }

  let canvas: HTMLCanvasElement;
  try {
    canvas = document.createElement("canvas");
  } catch {
    return null;
  }

  if (typeof canvas.getContext !== "function") {
    return null;
  }

  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext("2d");
  } catch {
    return null;
  }
  if (!ctx) {
    return null;
  }

  const size = 64;
  canvas.width = size;
  canvas.height = size;

  // Neutral high-value metallic webbing multiplied cleanly by `material.color` (avoids dark×dark crush)
  ctx.fillStyle = "#e2e8f0";
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = "#222831";
  const step = 12;
  for (let row = 0; row < 6; row++) {
    const xOffset = row % 2 === 0 ? 0 : step / 2;
    for (let col = -1; col < 7; col++) {
      const cx = col * step + xOffset;
      const cy = row * step + step / 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(8, 5);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

interface ExteriorMaterialSet {
  byRole: Record<ExteriorMaterialRole, THREE.Material>;
  glassMat: THREE.MeshStandardMaterial;
  steelPanelMeshMat: THREE.MeshStandardMaterial;
  steelPanelShellMat: THREE.MeshStandardMaterial;
  oppositePanelMat: THREE.MeshStandardMaterial;
  edgeLineMat: THREE.LineBasicMaterial;
  perforatedTexture: THREE.CanvasTexture | null;
}

function createExteriorMaterials(
  perforatedTexture: THREE.CanvasTexture | null,
): ExteriorMaterialSet {
  const frame = new THREE.MeshStandardMaterial({
    color: EXTERIOR_PALETTE.frame,
    roughness: 0.72,
    metalness: 0.34,
  });
  const shell = new THREE.MeshStandardMaterial({
    color: EXTERIOR_PALETTE.shell,
    roughness: 0.66,
    metalness: 0.28,
  });
  const recess = new THREE.MeshStandardMaterial({
    color: EXTERIOR_PALETTE.recess,
    roughness: 0.85,
    metalness: 0.15,
  });
  const foot = new THREE.MeshStandardMaterial({
    color: EXTERIOR_PALETTE.foot,
    roughness: 0.88,
    metalness: 0.1,
  });
  const mesh = new THREE.MeshStandardMaterial({
    color: EXTERIOR_PALETTE.mesh,
    map: perforatedTexture,
    roughness: 0.58,
    metalness: 0.42,
  });
  const cutout = new THREE.MeshStandardMaterial({
    color: EXTERIOR_PALETTE.cutout,
    roughness: 0.94,
    metalness: 0.05,
  });
  const frit = new THREE.MeshStandardMaterial({
    color: EXTERIOR_PALETTE.frit,
    roughness: 0.45,
    metalness: 0.15,
    transparent: true,
    opacity: 0.8,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: EXTERIOR_PALETTE.glass,
    roughness: 0.1,
    metalness: 0.14,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });
  const steelPanelMeshMat = new THREE.MeshStandardMaterial({
    color: EXTERIOR_PALETTE.mesh,
    map: perforatedTexture,
    roughness: 0.56,
    metalness: 0.44,
    transparent: true,
    opacity: 1,
  });
  const steelPanelShellMat = new THREE.MeshStandardMaterial({
    color: EXTERIOR_PALETTE.shell,
    roughness: 0.64,
    metalness: 0.3,
    transparent: true,
    opacity: 1,
  });
  const oppositePanelMat = new THREE.MeshStandardMaterial({
    color: EXTERIOR_PALETTE.shell,
    roughness: 0.66,
    metalness: 0.28,
    transparent: true,
    opacity: 1,
    depthWrite: true,
  });
  const fastener = new THREE.MeshStandardMaterial({
    color: EXTERIOR_PALETTE.fastener,
    roughness: 0.35,
    metalness: 0.72,
  });
  const accent = new THREE.MeshBasicMaterial({
    color: EXTERIOR_PALETTE.accent,
  });
  const edgeLineMat = new THREE.LineBasicMaterial({
    color: EXTERIOR_PALETTE.silhouetteEdge,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });

  return {
    byRole: {
      frame,
      shell,
      recess,
      foot,
      mesh,
      cutout,
      glass: glassMat,
      frit,
      fastener,
      accent,
    },
    glassMat,
    steelPanelMeshMat,
    steelPanelShellMat,
    oppositePanelMat,
    edgeLineMat,
    perforatedTexture,
  };
}

function disposeExteriorMaterials(set: ExteriorMaterialSet): void {
  const unique = new Set<THREE.Material>([
    ...Object.values(set.byRole),
    set.glassMat,
    set.steelPanelMeshMat,
    set.steelPanelShellMat,
    set.oppositePanelMat,
    set.edgeLineMat,
  ]);
  for (const material of unique) {
    material.dispose();
  }
  set.perforatedTexture?.dispose();
}

function ExteriorBox({
  element,
  material,
}: {
  element: ExteriorBoxElement;
  material: THREE.Material;
}) {
  return (
    <mesh
      name={element.id}
      position={[element.center[0], element.center[1], element.center[2]]}
      material={material}
      raycast={NOOP_RAYCAST}
    >
      <boxGeometry args={[element.size[0], element.size[1], element.size[2]]} />
    </mesh>
  );
}

function ExteriorCylinder({
  element,
  material,
}: {
  element: ExteriorCylinderElement;
  material: THREE.Material;
}) {
  return (
    <mesh
      name={element.id}
      position={[element.center[0], element.center[1], element.center[2]]}
      material={material}
      raycast={NOOP_RAYCAST}
    >
      <cylinderGeometry args={[element.radiusTop, element.radiusBottom, element.height, 20]} />
    </mesh>
  );
}

function ExteriorSilhouetteOutline({
  spec,
  material,
}: {
  spec: Nr200pExteriorSpec;
  material: THREE.LineBasicMaterial;
}) {
  const { widthM, bodyHeightM, depthM, bodyMinYM } = spec.overallEnvelope;
  const centerY = bodyMinYM + bodyHeightM / 2;

  const edgesGeo = useMemo(() => {
    const box = new THREE.BoxGeometry(widthM, bodyHeightM, depthM);
    const edges = new THREE.EdgesGeometry(box);
    box.dispose();
    return edges;
  }, [widthM, bodyHeightM, depthM]);

  useEffect(() => () => edgesGeo.dispose(), [edgesGeo]);

  return (
    <lineSegments
      name="nr200p-silhouette-edges"
      position={[0, centerY, 0]}
      geometry={edgesGeo}
      material={material}
      raycast={NOOP_RAYCAST}
    />
  );
}

/**
 * Renders the authored Cooler Master NR200P visual shell completely isolated
 * from `CaseProofModel` and interaction raycasting.
 */
export function Nr200pExterior({
  panelMode = "tempered_glass",
  position = [0, 0, 0],
  visible = true,
  showPrimarySidePanel = true,
  primaryPanelOpacity = 1,
  oppositePanelOpacity = 1,
}: Nr200pExteriorProps) {
  const invalidate = useThree((state) => state.invalidate);
  const spec = useMemo(() => buildNr200pExteriorSpec(panelMode), [panelMode]);

  const materials = useMemo(() => {
    const tex = createPerforatedSteelTexture();
    return createExteriorMaterials(tex);
  }, []);

  useEffect(() => {
    return () => {
      disposeExteriorMaterials(materials);
    };
  }, [materials]);

  const clampedOpacity = Math.max(0, Math.min(1, primaryPanelOpacity));
  const clampedOppositeOpacity = Math.max(0, Math.min(1, oppositePanelOpacity));

  useEffect(() => {
    materials.glassMat.opacity = 0.16 * clampedOpacity;
    materials.steelPanelMeshMat.opacity = clampedOpacity;
    materials.steelPanelShellMat.opacity = clampedOpacity;
    materials.oppositePanelMat.opacity = clampedOppositeOpacity;
    materials.oppositePanelMat.depthWrite = clampedOppositeOpacity >= 0.99;
    materials.oppositePanelMat.needsUpdate = true;
    materials.byRole.frit.opacity = 0.8 * clampedOpacity;
    invalidate();
  }, [
    materials,
    clampedOpacity,
    clampedOppositeOpacity,
    spec,
    visible,
    showPrimarySidePanel,
    position[0],
    position[1],
    position[2],
    invalidate,
  ]);

  return (
    <group
      name="nr200p-exterior-visual-shell"
      position={[position[0], position[1], position[2]]}
      visible={visible}
      userData={{ disclosure: spec.disclosure }}
    >
      <ExteriorSilhouetteOutline spec={spec} material={materials.edgeLineMat} />

      <group name="nr200p-feet">
        {spec.feet.map((foot) => (
          <ExteriorCylinder
            key={foot.id}
            element={foot}
            material={materials.byRole[foot.role]}
          />
        ))}
      </group>

      <group name="nr200p-frame">
        {spec.frameBars.map((bar) => (
          <ExteriorBox
            key={bar.id}
            element={bar}
            material={materials.byRole[bar.role]}
          />
        ))}
      </group>

      <group name="nr200p-front-fascia">
        <ExteriorBox
          element={spec.frontAssembly.mainFascia}
          material={materials.byRole[spec.frontAssembly.mainFascia.role]}
        />
        {spec.frontAssembly.perimeterSeam.map((seam) => (
          <ExteriorBox
            key={seam.id}
            element={seam}
            material={materials.byRole[seam.role]}
          />
        ))}
        <ExteriorBox
          element={spec.frontAssembly.chinRecess}
          material={materials.byRole[spec.frontAssembly.chinRecess.role]}
        />
        <ExteriorBox
          element={spec.frontAssembly.chinUnderLip}
          material={materials.byRole[spec.frontAssembly.chinUnderLip.role]}
        />
      </group>

      <group name="nr200p-top-shroud">
        {spec.topAssembly.shroudRails.map((rail) => (
          <ExteriorBox
            key={rail.id}
            element={rail}
            material={materials.byRole[rail.role]}
          />
        ))}
        <ExteriorBox
          element={spec.topAssembly.topMeshInset}
          material={materials.byRole[spec.topAssembly.topMeshInset.role]}
        />
        <ExteriorBox
          element={spec.topAssembly.ioBezel}
          material={materials.byRole[spec.topAssembly.ioBezel.role]}
        />
        <ExteriorCylinder
          element={spec.topAssembly.powerButtonBody}
          material={materials.byRole[spec.topAssembly.powerButtonBody.role]}
        />
        <ExteriorCylinder
          element={spec.topAssembly.powerButtonRing}
          material={materials.byRole[spec.topAssembly.powerButtonRing.role]}
        />
        {spec.topAssembly.usbPorts.map((port) => (
          <ExteriorBox
            key={port.id}
            element={port}
            material={materials.byRole[port.role]}
          />
        ))}
      </group>

      <group name="nr200p-rear-bulkhead">
        {spec.rearAssembly.bulkheadPanels.map((panel) => (
          <ExteriorBox
            key={panel.id}
            element={panel}
            material={materials.byRole[panel.role]}
          />
        ))}
        <ExteriorBox
          element={spec.rearAssembly.rearIoCutout}
          material={materials.byRole[spec.rearAssembly.rearIoCutout.role]}
        />
        <ExteriorBox
          element={spec.rearAssembly.rearPsuInletCutout}
          material={materials.byRole[spec.rearAssembly.rearPsuInletCutout.role]}
        />
        <ExteriorBox
          element={spec.rearAssembly.rearFanVent}
          material={materials.byRole[spec.rearAssembly.rearFanVent.role]}
        />
        <group name="nr200p-pcie-slots">
          {spec.rearAssembly.pcieSlots.map((slot) => (
            <group key={slot.id} name={`${slot.id}-group`}>
              <ExteriorBox
                element={{
                  id: slot.id,
                  role: "cutout",
                  center: slot.center,
                  size: slot.size,
                }}
                material={materials.byRole.cutout}
              />
              {slot.dividerRib ? (
                <ExteriorBox
                  element={slot.dividerRib}
                  material={materials.byRole[slot.dividerRib.role]}
                />
              ) : null}
            </group>
          ))}
        </group>
      </group>

      <group name="nr200p-opposite-side-panel">
        {spec.oppositeSidePanel.map((panel) => (
          <ExteriorBox
            key={panel.id}
            element={panel}
            material={materials.oppositePanelMat}
          />
        ))}
      </group>

      {showPrimarySidePanel ? (
        <group name={`nr200p-primary-panel-${spec.primarySidePanel.kind}`}>
          {spec.primarySidePanel.kind === "tempered_glass" ? (
            <>
              <ExteriorBox
                element={spec.primarySidePanel.glassPane}
                material={materials.glassMat}
              />
              {spec.primarySidePanel.fritBorder.map((strip) => (
                <ExteriorBox
                  key={strip.id}
                  element={strip}
                  material={materials.byRole.frit}
                />
              ))}
              {spec.primarySidePanel.fasteners.map((pin) => (
                <ExteriorCylinder
                  key={pin.id}
                  element={pin}
                  material={materials.byRole.fastener}
                />
              ))}
            </>
          ) : (
            <>
              {spec.primarySidePanel.surroundFrames.map((frame) => (
                <ExteriorBox
                  key={frame.id}
                  element={frame}
                  material={materials.steelPanelShellMat}
                />
              ))}
              <ExteriorBox
                element={spec.primarySidePanel.perforatedPlate}
                material={materials.steelPanelMeshMat}
              />
              <ExteriorBox
                element={spec.primarySidePanel.pullTabRecess}
                material={materials.byRole.recess}
              />
            </>
          )}
        </group>
      ) : null}
    </group>
  );
}
