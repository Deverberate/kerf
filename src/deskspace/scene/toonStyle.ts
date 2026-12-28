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

// 1x1 white texture used in blueprint mode when a material already has a map,
// so Three.js keeps USE_MAP enabled and avoids recompiling shaders on style switch.
const BLUEPRINT_BLANK_TEX = (() => {
  const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
})();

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
    mat.userData._appliedColor = mat.color.clone();
    mat.userData._appliedEmissive = mat.emissive.clone();
    mat.userData._appliedEmissiveIntensity = mat.emissiveIntensity;
    mat.userData._appliedMap = mat.map;
    if (mat instanceof THREE.MeshPhysicalMaterial) {
      mat.userData._studioClearcoat = mat.clearcoat;
    }
  } else {
    // Refresh the studio snapshot when JSX (mods/colors) changed the material
    // since our last sync — otherwise restoring _studioColor would revert
    // every user color change back to the first-synced color.
    if (
      mat.userData._appliedColor instanceof THREE.Color &&
      !mat.color.equals(mat.userData._appliedColor) &&
      mat.userData._studioColor instanceof THREE.Color
    ) {
      mat.userData._studioColor.copy(mat.color);
    }
    if (
      mat.userData._appliedEmissive instanceof THREE.Color &&
      !mat.emissive.equals(mat.userData._appliedEmissive) &&
      mat.userData._studioEmissive instanceof THREE.Color
    ) {
      mat.userData._studioEmissive.copy(mat.emissive);
    }
    if (
      mat.userData._appliedEmissiveIntensity !== undefined &&
      mat.emissiveIntensity !== mat.userData._appliedEmissiveIntensity
    ) {
      mat.userData._studioEmissiveIntensity = mat.emissiveIntensity;
    }
    if (mat.map !== mat.userData._appliedMap) {
      mat.userData._studioMap = mat.map;
    }
  }

  if (style === "blueprint") {
    mat.color.copy(_bpFill);
    mat.emissive.copy(_bpEmissive);
    mat.emissiveIntensity = 0.35;
    const hasStudioMap = Boolean(mat.userData._studioMap);
    const targetMap = hasStudioMap ? BLUEPRINT_BLANK_TEX : null;
    if (mat.map !== targetMap) {
      const hadMap = mat.map !== null;
      const hasTargetMap = targetMap !== null;
      mat.map = targetMap;
      if (hadMap !== hasTargetMap) {
        mat.needsUpdate = true;
      }
    }
    mat.roughness = 0.92;
    mat.metalness = 0.04;
    if (mat instanceof THREE.MeshPhysicalMaterial) {
      mat.clearcoat = 0;
    }
    if (mat.userData._appliedColor instanceof THREE.Color) {
      mat.userData._appliedColor.copy(mat.color);
    }
    if (mat.userData._appliedEmissive instanceof THREE.Color) {
      mat.userData._appliedEmissive.copy(mat.emissive);
    }
    mat.userData._appliedEmissiveIntensity = mat.emissiveIntensity;
    mat.userData._appliedMap = mat.map;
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
    const hadMap = mat.map !== null;
    const hasOrigMap = origMap !== null;
    mat.map = origMap;
    if (hadMap !== hasOrigMap) {
      mat.needsUpdate = true;
    }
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

  if (mat.userData._appliedColor instanceof THREE.Color) {
    mat.userData._appliedColor.copy(mat.color);
  }
  if (mat.userData._appliedEmissive instanceof THREE.Color) {
    mat.userData._appliedEmissive.copy(mat.emissive);
  }
  mat.userData._appliedEmissiveIntensity = mat.emissiveIntensity;
  mat.userData._appliedMap = mat.map;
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
      (currentMat as THREE.Material).transparent ||
      (currentMat as THREE.Material).colorWrite === false ||
      (currentMat as THREE.Material).opacity === 0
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

    // Never attach non-instanced outline/hull children to an InstancedMesh:
    // child meshes do not inherit instanceMatrix and would render a single
    // unscaled unit-geometry black box at the local origin.
    if (obj.userData.skipOutline || obj instanceof THREE.InstancedMesh) {
      if (outline) outline.visible = false;
      if (hull) hull.visible = false;
      return;
    }

    // Skip outline/hull generation on tiny decorative sub-meshes (screws, knobs, LEDs, keycaps)
    // so multi-model Toon/Blueprint scenes don't double/triple draw calls on invisible details.
    if (obj.geometry) {
      if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
      const bb = obj.geometry.boundingBox;
      if (bb) {
        const dx = bb.max.x - bb.min.x;
        const dy = bb.max.y - bb.min.y;
        const dz = bb.max.z - bb.min.z;
        if (Math.max(dx, dy, dz) < 0.04) {
          if (outline) outline.visible = false;
          if (hull) hull.visible = false;
          return;
        }
      }
    }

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

    if (!outline) {
      outline = new THREE.LineSegments(
        edgeGeo,
        style === "blueprint" ? bpOutlineMaterial : outlineMaterial,
      );
      outline.userData.isToonOutline = true;
      outline.userData.sourceGeometry = obj.geometry;
      outline.raycast = () => {};
      outline.renderOrder = 2;
      obj.add(outline);
    } else {
      if (outline.userData.sourceGeometry !== obj.geometry) {
        outline.geometry = edgeGeo;
        outline.userData.sourceGeometry = obj.geometry;
      }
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
      } else if (hull.geometry !== obj.geometry) {
        hull.geometry = obj.geometry;
        hull.scale.set(hullScale[0], hullScale[1], hullScale[2]);
      }
      hull.visible = true;
    } else if (hull) {
      hull.visible = false;
    }
  });
}

/**
 * Downgrades heavy MeshPhysicalMaterial shaders to MeshStandardMaterial on
 * mobile/low-end/non-Studio styles and trims castShadow on tiny sub-meshes.
 */
export function optimizeGroupForPerformance(
  root: THREE.Object3D | null,
  downgradeMaterials: boolean,
  trimSmallShadows: boolean,
): void {
  if (!root || (!downgradeMaterials && !trimSmallShadows)) return;

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.userData.isToonHull || obj.userData.isHitProxy) return;

    if (trimSmallShadows && obj.castShadow && obj.geometry) {
      if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
      const bb = obj.geometry.boundingBox;
      if (bb) {
        const dx = bb.max.x - bb.min.x;
        const dy = bb.max.y - bb.min.y;
        const dz = bb.max.z - bb.min.z;
        if (Math.max(dx, dy, dz) < 0.14) {
          obj.castShadow = false;
        }
      }
    }

    if (
      obj.material instanceof THREE.MeshPhysicalMaterial &&
      !obj.material.transparent &&
      (downgradeMaterials || obj.material.clearcoat < 0.35)
    ) {
      // Disable expensive physical extensions in place instead of replacing/disposing
      // the R3F-managed material, so live mod edits (finish/accent/style) always update.
      if (obj.material.userData._studioClearcoat === undefined) {
        obj.material.userData._studioClearcoat = obj.material.clearcoat;
      }
      if (obj.material.userData._studioSheen === undefined) {
        obj.material.userData._studioSheen = obj.material.sheen;
      }
      const hadClearcoat = obj.material.clearcoat > 0;
      const hadSheen = obj.material.sheen > 0;
      obj.material.clearcoat = 0;
      obj.material.sheen = 0;
      if (hadClearcoat || hadSheen) {
        obj.material.needsUpdate = true;
      }
    }
  });
}
