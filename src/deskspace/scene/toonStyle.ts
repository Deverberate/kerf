import * as THREE from "three";

import type { RenderStyle } from "../core/types";

const edgeGeoCache = new WeakMap<THREE.BufferGeometry, THREE.EdgesGeometry>();
const outlineMaterial = new THREE.LineBasicMaterial({
  color: "#090b10",
  transparent: true,
  opacity: 0.88,
});

/**
 * Adds/removes lightweight ink outlines for toon mode.
 * Intentionally does NOT swap materials because DeskSpace meshes are R3F-owned
 * declarative materials; swapping them at runtime can crash reconciliation.
 */
export function applyRenderStyleToGroup(root: THREE.Object3D | null, style: RenderStyle): void {
  if (!root) return;

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.userData.skipToon || obj.userData.isToonOutline) return;

    const currentMat = obj.material;
    if (Array.isArray(currentMat)) return;
    if (
      currentMat instanceof THREE.ShaderMaterial ||
      currentMat instanceof THREE.MeshBasicMaterial ||
      (currentMat as THREE.Material).transparent
    ) {
      return;
    }

    // Find existing outline child
    let outline: THREE.LineSegments | null = null;
    for (const child of obj.children) {
      if (child instanceof THREE.LineSegments && child.userData.isToonOutline) {
        outline = child;
        break;
      }
    }

    if (style !== "toon") {
      if (outline) outline.visible = false;
      return;
    }

    if (obj.userData.skipOutline) return;

    if (!outline) {
      let edgeGeo = edgeGeoCache.get(obj.geometry);
      if (!edgeGeo) {
        const sharpSize = obj.geometry.userData?.sharpSize as [number, number, number] | undefined;
        if (sharpSize) {
          const boxGeo = new THREE.BoxGeometry(sharpSize[0], sharpSize[1], sharpSize[2]);
          edgeGeo = new THREE.EdgesGeometry(boxGeo, 26);
          boxGeo.dispose();
        } else {
          edgeGeo = new THREE.EdgesGeometry(obj.geometry, 26);
        }
        edgeGeoCache.set(obj.geometry, edgeGeo);
      }
      outline = new THREE.LineSegments(edgeGeo, outlineMaterial);
      outline.userData.isToonOutline = true;
      outline.raycast = () => {};
      outline.renderOrder = 2;
      obj.add(outline);
    }
    outline.visible = true;
  });
}
