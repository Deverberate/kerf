import * as THREE from "three";

import type { RenderStyle } from "../core/types";

const edgeGeoCache = new WeakMap<THREE.BufferGeometry, THREE.EdgesGeometry>();
const hullScaleCache = new WeakMap<THREE.BufferGeometry, [number, number, number] | null>();

const outlineMaterial = new THREE.LineBasicMaterial({
  color: "#05070c",
  transparent: true,
  opacity: 0.96,
});

const bpOutlineMaterial = new THREE.LineBasicMaterial({
  color: "#e0f2fe",
  transparent: true,
  opacity: 0.92,
});

const _bpFill = new THREE.Color("#0e346b");
const _bpEmissive = new THREE.Color("#061a3b");

const hullMaterial = new THREE.MeshBasicMaterial({
  color: "#06080d",
  side: THREE.BackSide,
});

function getHullScale(geometry: THREE.BufferGeometry): [number, number, number] | null {
  if (hullScaleCache.has(geometry)) {
    return hullScaleCache.get(geometry) ?? null;
  }
  geometry.computeBoundingBox();
  const bb = geometry.boundingBox;
  if (!bb) {
    hullScaleCache.set(geometry, null);
    return null;
  }
  const dx = bb.max.x - bb.min.x;
  const dy = bb.max.y - bb.min.y;
  const dz = bb.max.z - bb.min.z;
  // Skip flat/paper-thin planes or tiny micro details
  if (Math.min(dx, dy, dz) < 0.014 || Math.max(dx, dy, dz) > 4.5) {
    hullScaleCache.set(geometry, null);
    return null;
  }
  const maxDim = Math.max(dx, dy, dz);
  if (maxDim < 0.14) {
    hullScaleCache.set(geometry, null);
    return null;
  }
  const pad = Math.min(0.036, Math.max(0.012, maxDim * 0.022));
  const scale: [number, number, number] = [
    1 + pad / Math.max(0.02, dx),
    1 + pad / Math.max(0.02, dy),
    1 + pad / Math.max(0.02, dz),
  ];
  hullScaleCache.set(geometry, scale);
  return scale;
}

function syncMaterialToonSurface(mat: THREE.Material, style: RenderStyle): void {
  if (
    !(mat instanceof THREE.MeshStandardMaterial) &&
    !(mat instanceof THREE.MeshPhysicalMaterial)
  ) {
    return;
  }

  if (mat.userData._studioRoughness === undefined) {
    mat.userData._studioRoughness = mat.roughness;
    mat.userData._studioMetalness = mat.metalness;
    mat.userData._studioColor = mat.color.clone();
    mat.userData._studioEmissive = mat.emissive.clone();
    mat.userData._studioEmissiveIntensity = mat.emissiveIntensity;
    mat.userData._studioMap = mat.map;
    if (mat instanceof THREE.MeshPhysicalMaterial) {
      mat.userData._studioClearcoat = mat.clearcoat;
    }
  }

  if (style === "blueprint") {
    mat.color.copy(_bpFill);
    mat.emissive.copy(_bpEmissive);
    mat.emissiveIntensity = 0.35;
    if (mat.map !== null) {
      mat.map = null;
      mat.needsUpdate = true;
    }
    mat.roughness = 0.92;
    mat.metalness = 0.04;
    if (mat instanceof THREE.MeshPhysicalMaterial) {
      mat.clearcoat = 0;
    }
    return;
  }

  // Restore studio/original albedo + emissive + map when leaving blueprint
  if (mat.userData._studioColor instanceof THREE.Color) {
    mat.color.copy(mat.userData._studioColor);
  }
  if (mat.userData._studioEmissive instanceof THREE.Color) {
    mat.emissive.copy(mat.userData._studioEmissive);
  }
  if (mat.userData._studioEmissiveIntensity !== undefined) {
    mat.emissiveIntensity = mat.userData._studioEmissiveIntensity as number;
  }
  const origMap = (mat.userData._studioMap as THREE.Texture | null | undefined) ?? null;
  if (mat.map !== origMap) {
    mat.map = origMap;
    mat.needsUpdate = true;
  }

  if (style === "toon") {
    mat.roughness = 0.96;
    mat.metalness = 0.02;
    if (mat instanceof THREE.MeshPhysicalMaterial) {
      mat.clearcoat = 0;
    }
  } else {
    mat.roughness = mat.userData._studioRoughness as number;
    mat.metalness = mat.userData._studioMetalness as number;
    if (mat instanceof THREE.MeshPhysicalMaterial && mat.userData._studioClearcoat !== undefined) {
      mat.clearcoat = mat.userData._studioClearcoat as number;
    }
  }
}

/**
 * Adds/removes crisp ink edges + inverted-hull comic contours for toon mode.
 * Intentionally does NOT swap R3F-owned declarative materials.
 */
export function applyRenderStyleToGroup(root: THREE.Object3D | null, style: RenderStyle): void {
  if (!root) return;

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.userData.skipToon || obj.userData.isToonOutline || obj.userData.isToonHull) return;

    const currentMat = obj.material;
    if (Array.isArray(currentMat)) return;
    if (
      currentMat instanceof THREE.ShaderMaterial ||
      currentMat instanceof THREE.MeshBasicMaterial ||
      (currentMat as THREE.Material).transparent
    ) {
      return;
    }

    syncMaterialToonSurface(currentMat, style);

    let outline: THREE.LineSegments | null = null;
    let hull: THREE.Mesh | null = null;
    for (const child of obj.children) {
      if (child instanceof THREE.LineSegments && child.userData.isToonOutline) {
        outline = child;
      } else if (child instanceof THREE.Mesh && child.userData.isToonHull) {
        hull = child;
      }
    }

    if (style === "studio") {
      if (outline) outline.visible = false;
      if (hull) hull.visible = false;
      return;
    }

    if (obj.userData.skipOutline) return;

    if (!outline) {
      let edgeGeo = edgeGeoCache.get(obj.geometry);
      if (!edgeGeo) {
        const sharpSize = obj.geometry.userData?.sharpSize as [number, number, number] | undefined;
        if (sharpSize) {
          const boxGeo = new THREE.BoxGeometry(sharpSize[0], sharpSize[1], sharpSize[2]);
          edgeGeo = new THREE.EdgesGeometry(boxGeo, 20);
          boxGeo.dispose();
        } else {
          edgeGeo = new THREE.EdgesGeometry(obj.geometry, 20);
        }
        edgeGeoCache.set(obj.geometry, edgeGeo);
      }
      outline = new THREE.LineSegments(
        edgeGeo,
        style === "blueprint" ? bpOutlineMaterial : outlineMaterial,
      );
      outline.userData.isToonOutline = true;
      outline.raycast = () => {};
      outline.renderOrder = 2;
      obj.add(outline);
    } else {
      outline.material = style === "blueprint" ? bpOutlineMaterial : outlineMaterial;
    }
    outline.visible = true;

    if (style === "blueprint") {
      if (hull) hull.visible = false;
      return;
    }

    const hullScale = getHullScale(obj.geometry);
    if (hullScale) {
      if (!hull) {
        hull = new THREE.Mesh(obj.geometry, hullMaterial);
        hull.userData.isToonHull = true;
        hull.scale.set(hullScale[0], hullScale[1], hullScale[2]);
        hull.raycast = () => {};
        hull.castShadow = false;
        hull.receiveShadow = false;
        obj.add(hull);
      }
      hull.visible = true;
    }
  });
}
