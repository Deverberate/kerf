import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

import type { BuildState } from "@/core/generated/BuildState";
import type { Category } from "@/core/generated/Category";
import type { PanelMode } from "@/core/generated/PanelMode";
import { useReducedMotion } from "@/lib/useReducedMotion";

import { NOOP_RAYCAST } from "./Nr200pExterior";
import type { StudioPresentationMode } from "./StudioFoundationCanvas";
import {
  FORMA_CASE_ANCHORS,
  FORMA_CASE_MODELS,
  FORMA_PART_MODELS,
  getFormaRgbPreset,
  type FormaRgbPreset,
  type FormaRgbPresetId,
  type MountTransform,
} from "./formaMountAnchors";

const gltfCache = new Map<string, Promise<THREE.Group>>();

function loadGlbPrototype(url: string): Promise<THREE.Group> {
  const cached = gltfCache.get(url);
  if (cached) {
    return cached;
  }
  const loader = new GLTFLoader();
  const promise = new Promise<THREE.Group>((resolve, reject) => {
    loader.load(
      url,
      (gltf) => resolve(gltf.scene),
      undefined,
      (err) => {
        gltfCache.delete(url);
        reject(err);
      },
    );
  });
  gltfCache.set(url, promise);
  return promise;
}

const DYNAMIC_MATERIAL_NAMES = new Set(["rgb_led", "smoked_glass", "mesh_translucent"]);

export function preloadFormaBuildModels(build: BuildState | null | undefined): void {
  if (!build || typeof window === "undefined") return;
  const urls: string[] = [];
  if (build.case && FORMA_CASE_MODELS[build.case]) {
    urls.push(FORMA_CASE_MODELS[build.case]!);
  }
  for (const slot of HARDWARE_SLOTS) {
    const id = build[slot];
    if (id && FORMA_PART_MODELS[id]) {
      urls.push(FORMA_PART_MODELS[id]!);
    }
  }
  for (const url of urls) {
    void loadGlbPrototype(url).catch(() => {});
  }
}

function clonePreparedGlb(proto: THREE.Group): THREE.Group {
  const clone = proto.clone(true);
  clone.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.raycast = NOOP_RAYCAST;
      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map((m) =>
          m && DYNAMIC_MATERIAL_NAMES.has(m.name) ? m.clone() : m,
        );
      } else if (mesh.material && DYNAMIC_MATERIAL_NAMES.has(mesh.material.name)) {
        mesh.material = mesh.material.clone();
      }
    }
  });
  return clone;
}

function disposeClonedGlb(root: THREE.Group): void {
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      if (Array.isArray(mesh.material)) {
        for (const m of mesh.material) {
          if (m && DYNAMIC_MATERIAL_NAMES.has(m.name)) m.dispose();
        }
      } else if (mesh.material && DYNAMIC_MATERIAL_NAMES.has(mesh.material.name)) {
        mesh.material.dispose();
      }
    }
  });
}

function applyRgbToObject(root: THREE.Object3D, preset: FormaRgbPreset): void {
  root.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      if (!mat) continue;
      if (mat.name === "rgb_led" && "emissive" in mat) {
        const std = mat as THREE.MeshStandardMaterial;
        std.color.set(preset.ledColor);
        std.emissive.set(preset.emissiveColor);
        std.emissiveIntensity = preset.emissiveIntensity;
        std.needsUpdate = true;
      }
    }
  });
}

function applyCasePanelPresentation(
  caseRoot: THREE.Group,
  presentationMode: StudioPresentationMode,
  panelMode: PanelMode,
): void {
  const isAssembled = presentationMode === "assembled";

  const glassNode = caseRoot.getObjectByName("panel_glass");
  if (glassNode) {
    glassNode.visible = isAssembled || panelMode === "tempered_glass";
    glassNode.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (!m) continue;
        if (m.name === "smoked_glass" || m.name === "mesh_translucent") {
          const std = m as THREE.MeshStandardMaterial;
          std.transparent = true;
          std.opacity = isAssembled ? 0.28 : 0.14;
          std.depthWrite = false;
          std.needsUpdate = true;
        }
      }
    });
  }

  const backNode = caseRoot.getObjectByName("panel_back");
  if (backNode) {
    backNode.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (!m) continue;
        const std = m as THREE.MeshStandardMaterial;
        if (isAssembled) {
          std.transparent = m.name === "smoked_glass" || m.name === "mesh_translucent";
          std.opacity = m.name === "smoked_glass" || m.name === "mesh_translucent" ? 0.28 : 1;
          std.depthWrite = !std.transparent;
        } else {
          std.transparent = true;
          std.opacity = 0.18;
          std.depthWrite = false;
        }
        std.needsUpdate = true;
      }
    });
  }
}

function useFormaGlb(url: string | null): { group: THREE.Group | null; failed: boolean } {
  const [state, setState] = useState<{ url: string | null; group: THREE.Group | null; failed: boolean }>({
    url: null,
    group: null,
    failed: false,
  });
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    if (!url) {
      setState({ url: null, group: null, failed: false });
      return undefined;
    }

    let cancelled = false;
    let mountedClone: THREE.Group | null = null;

    loadGlbPrototype(url)
      .then((proto) => {
        if (cancelled) return;
        mountedClone = clonePreparedGlb(proto);
        setState({ url, group: mountedClone, failed: false });
        invalidate();
      })
      .catch(() => {
        if (cancelled) return;
        setState({ url, group: null, failed: true });
      });

    return () => {
      cancelled = true;
      if (mountedClone) {
        disposeClonedGlb(mountedClone);
      }
    };
  }, [url, invalidate]);

  if (state.url !== url) {
    return { group: null, failed: false };
  }
  return { group: state.group, failed: state.failed };
}

interface MountedPartProps {
  slot: Exclude<Category, "case">;
  partId: string;
  mount: MountTransform;
  explodeRef: React.RefObject<number>;
  isPulledOut: boolean;
  reducedMotion: boolean;
  rgbPreset: FormaRgbPreset;
}

function MountedHardwarePart({
  slot,
  partId,
  mount,
  explodeRef,
  isPulledOut,
  reducedMotion,
  rgbPreset,
}: MountedPartProps) {
  const url = FORMA_PART_MODELS[partId] ?? null;
  const { group } = useFormaGlb(url);
  const containerRef = useRef<THREE.Group | null>(null);
  const pullRef = useRef(isPulledOut ? 1 : 0);
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    if (!group) return;
    applyRgbToObject(group, rgbPreset);
    invalidate();
  }, [group, rgbPreset, invalidate]);

  useEffect(() => {
    if (reducedMotion) {
      pullRef.current = isPulledOut ? 1 : 0;
    }
    invalidate();
  }, [isPulledOut, reducedMotion, invalidate]);

  const lastAppliedTRef = useRef<number>(-1);
  const lastSoloBoostRef = useRef<number>(-1);

  useFrame((_, delta) => {
    const container = containerRef.current;
    if (!container) return;

    const pullTarget = isPulledOut ? 1 : 0;
    const pullDiff = pullTarget - pullRef.current;
    if (Math.abs(pullDiff) > 0.001) {
      pullRef.current = reducedMotion
        ? pullTarget
        : pullRef.current + pullDiff * Math.min(1, delta * 8.5);
      invalidate();
    } else if (pullRef.current !== pullTarget) {
      pullRef.current = pullTarget;
    }

    const explodeT = explodeRef.current;
    const t = Math.max(explodeT, pullRef.current);
    // When pulling a single part out while explode is 0, slide it clearly out toward the +Z glass viewing side.
    const soloBoostZ = explodeT < 0.05 ? pullRef.current * 0.14 : 0;
    if (t !== lastAppliedTRef.current || soloBoostZ !== lastSoloBoostRef.current) {
      lastAppliedTRef.current = t;
      lastSoloBoostRef.current = soloBoostZ;
      container.position.set(
        mount.position[0] + mount.explodeOffset[0] * t,
        mount.position[1] + mount.explodeOffset[1] * t,
        mount.position[2] + mount.explodeOffset[2] * t + soloBoostZ,
      );
    }
  });

  if (!group) return null;

  return (
    <group
      ref={containerRef}
      name={`forma-mounted-${slot}-${partId}`}
      position={mount.position}
      rotation={mount.rotation}
    >
      <primitive object={group} />
    </group>
  );
}

export interface FormaAssembly3DProps {
  caseId: string;
  build: BuildState;
  panelMode: PanelMode;
  presentationMode: StudioPresentationMode;
  explodeFactor: number;
  highlightedSlot?: Category | null;
  rgbPresetId: FormaRgbPresetId;
  onLoadedChange?: (loaded: boolean) => void;
}

const HARDWARE_SLOTS: readonly Exclude<Category, "case">[] = [
  "motherboard",
  "cpu",
  "cooler",
  "memory",
  "psu",
  "gpu",
];

/**
 * Interactive 1:1 mm Forma modular GLB assembly for all 4 catalog cases and
 * all 11 swappable hardware parts. Supports live part installation/swapping,
 * Explode View along physical removal axes, single-part pull-out inspection,
 * and dynamic Hybrid Realism RGB lighting—strictly visual and decoupled from
 * Rust's `CaseProofModel`.
 */
export function FormaAssembly3D({
  caseId,
  build,
  panelMode,
  presentationMode,
  explodeFactor,
  highlightedSlot = null,
  rgbPresetId,
  onLoadedChange,
}: FormaAssembly3DProps) {
  const caseUrl = FORMA_CASE_MODELS[caseId] ?? null;
  const anchors = FORMA_CASE_ANCHORS[caseId] ?? null;
  const { group: caseGroup, failed } = useFormaGlb(caseUrl);
  const reducedMotion = useReducedMotion();
  const invalidate = useThree((s) => s.invalidate);

  const rgbPreset = useMemo(() => getFormaRgbPreset(rgbPresetId), [rgbPresetId]);
  const currentExplodeRef = useRef(explodeFactor);
  const targetExplodeRef = useRef(explodeFactor);
  targetExplodeRef.current = explodeFactor;

  useEffect(() => {
    onLoadedChange?.(Boolean(caseGroup) && !failed);
  }, [caseGroup, failed, onLoadedChange]);

  useEffect(() => {
    if (!caseGroup) return;
    applyCasePanelPresentation(caseGroup, presentationMode, panelMode);
    applyRgbToObject(caseGroup, rgbPreset);
    invalidate();
  }, [caseGroup, presentationMode, panelMode, rgbPreset, invalidate]);

  useEffect(() => {
    if (reducedMotion) {
      currentExplodeRef.current = explodeFactor;
    }
    invalidate();
  }, [explodeFactor, reducedMotion, invalidate]);

  useFrame((_, delta) => {
    const target = targetExplodeRef.current;
    const current = currentExplodeRef.current;
    const diff = target - current;

    if (Math.abs(diff) > 0.001) {
      if (reducedMotion) {
        currentExplodeRef.current = target;
      } else {
        const step = Math.min(1, delta * 7.5);
        currentExplodeRef.current = current + diff * step;
      }
      invalidate();
    } else if (current !== target) {
      currentExplodeRef.current = target;
    }

    if (caseGroup && anchors) {
      const t = currentExplodeRef.current;
      for (const [panelName, offset] of Object.entries(anchors.panelExplodeOffsets)) {
        const panelNode = caseGroup.getObjectByName(panelName);
        if (panelNode) {
          panelNode.position.set(offset[0] * t, offset[1] * t, offset[2] * t);
        }
      }
    }
  });

  if (!caseGroup || !anchors || presentationMode === "proof_only") {
    return null;
  }

  return (
    <group name={`forma-assembly-${caseId}`} position={anchors.stagePosition}>
      {/* Dynamic interior bounce light driven by selected Hybrid Realism RGB preset */}
      {rgbPreset.lightIntensity > 0 ? (
        <pointLight
          position={anchors.interiorLightPosition}
          color={rgbPreset.lightColor}
          intensity={rgbPreset.lightIntensity}
          distance={0.65}
          decay={2}
        />
      ) : null}

      {/* Empty modular case shell with independently explodable panels */}
      <primitive object={caseGroup} />

      {/* Live-installed hardware parts snapped cleanly to case mount anchors */}
      {HARDWARE_SLOTS.map((slot) => {
        const partId = build[slot];
        if (!partId || !(partId in FORMA_PART_MODELS)) {
          return null;
        }
        const mount =
          slot === "gpu" && build.gpu_orientation === "vertical" && anchors.gpuVertical
            ? anchors.gpuVertical
            : anchors.slots[slot];
        return (
          <MountedHardwarePart
            key={`${slot}:${partId}`}
            slot={slot}
            partId={partId}
            mount={mount}
            explodeRef={currentExplodeRef}
            isPulledOut={explodeFactor <= 0.05 && highlightedSlot === slot}
            reducedMotion={reducedMotion}
            rgbPreset={rgbPreset}
          />
        );
      })}
    </group>
  );
}
