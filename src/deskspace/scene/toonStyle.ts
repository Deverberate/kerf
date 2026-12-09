import * as THREE from "three";

import type { RenderStyle } from "../core/types";

let cachedGradientMap: THREE.DataTexture | null = null;
const edgeGeoCache = new WeakMap<THREE.BufferGeometry, THREE.EdgesGeometry>();
const outlineMaterial = new THREE.LineBasicMaterial({
  color: "#090b10",
  transparent: true,
  opacity: 0.88,
});

/**
 * 3-step nearest-neighbor cel-shading ramp for THREE.MeshToonMaterial.
 */
export function getToonGradientMap(): THREE.DataTexture {
  if (cachedGradientMap) return cachedGradientMap;
  const colors = new Uint8Array([
    105, 105, 105, 255,
    185, 185, 185, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(colors, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedGradientMap = tex;
  return tex;
}

function getEdgeGeometry(geometry: THREE.BufferGeometry): THREE.EdgesGeometry {
  let cached = edgeGeoCache.get(geometry);
  if (!cached) {
    cached = new THREE.EdgesGeometry(geometry, 26);
    edgeGeoCache.set(geometry, cached);
  }
  return cached;
}

function findOutlineChild(mesh: THREE.Mesh): THREE.LineSegments | null {
  for (const child of mesh.children) {
    if (child instanceof THREE.LineSegments && child.userData.isToonOutline) {
      return child;
    }
  }
  return null;
}

/**
 * Applies or reverts cel-shaded MeshToonMaterial + cached ink EdgesGeometry outlines
 * across an item or desk group without duplicating geometry or React sub-trees.
 */
export function applyRenderStyleToGroup(root: THREE.Object3D | null, style: RenderStyle): void {
  if (!root) return;
  const gradMap = style === "toon" ? getToonGradientMap() : null;

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.userData.skipToon || obj.userData.isToonOutline) return;

    const currentMat = obj.material;
    if (Array.isArray(currentMat)) return;

    // Remember the underlying React-owned studio material on first visit.
    if (!obj.userData.__studioMat) {
      obj.userData.__studioMat = currentMat;
    } else if (!(currentMat instanceof THREE.MeshToonMaterial)) {
      // React re-rendered and replaced mesh.material with a fresh studio material.
      obj.userData.__studioMat = currentMat;
    }

    const studioMat = obj.userData.__studioMat as THREE.Material;
    if (
      studioMat instanceof THREE.ShaderMaterial ||
      studioMat instanceof THREE.MeshBasicMaterial ||
      studioMat.transparent
    ) {
      return;
    }

    const outline = findOutlineChild(obj);

    if (style === "studio") {
      if (obj.material !== studioMat) {
        obj.material = studioMat;
      }
      if (outline) {
        outline.visible = false;
      }
      return;
    }

    // Toon mode: create or update cached MeshToonMaterial synced to studioMat
    const std = studioMat as THREE.MeshStandardMaterial;
    let toonMat = obj.userData.__toonMat as THREE.MeshToonMaterial | undefined;
    if (!toonMat) {
      toonMat = new THREE.MeshToonMaterial({
        color: std.color ? std.color.clone() : new THREE.Color("#ffffff"),
        map: std.map ?? null,
        emissive: std.emissive ? std.emissive.clone() : new THREE.Color("#000000"),
        emissiveIntensity: std.emissiveIntensity ?? 1,
        side: std.side,
        gradientMap: gradMap,
      });
      obj.userData.__toonMat = toonMat;
    } else {
      if (std.color) toonMat.color.copy(std.color);
      if (toonMat.map !== (std.map ?? null)) {
        toonMat.map = std.map ?? null;
        toonMat.needsUpdate = true;
      }
      if (std.emissive) toonMat.emissive.copy(std.emissive);
      toonMat.emissiveIntensity = std.emissiveIntensity ?? 1;
    }

    if (obj.material !== toonMat) {
      obj.material = toonMat;
    }

    if (!obj.userData.skipOutline) {
      let line = outline;
      if (!line) {
        line = new THREE.LineSegments(getEdgeGeometry(obj.geometry), outlineMaterial);
        line.userData.isToonOutline = true;
        line.raycast = () => {};
        line.renderOrder = 2;
        obj.add(line);
      }
      line.visible = true;
    }
  });
}
