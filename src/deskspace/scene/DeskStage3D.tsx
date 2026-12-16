import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  BlendFunction,
  BloomEffect,
  EffectComposer,
  EffectPass,
  NoiseEffect,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from "postprocessing";

import type { ClearanceEvaluation } from "../core/clearanceMath";
import { snapToGrid, effectiveBaseDimensions } from "../core/fitMath";
import { computeTightestMargin } from "../core/fitSolver";
import { computeScreenSpanPlan } from "../core/screenSpan";
import type { LengthUnit } from "../core/units";
import type {
  AdjustmentSuggestion,
  CameraMode,
  DeskFitReport,
  DeskItem,
  DeskSpec,
  LightingMood,
  RenderStyle,
  RoomThemeSpec,
} from "../core/types";
import { CableRoutingLayer } from "./CableRoutingLayer";
import { ClearanceLayer } from "./ClearanceLayer";
import { DeskItemMesh } from "./DeskItemMesh";
import {
  buildDimensionLabels,
  DeskRulers3D,
  DimensionsHtmlLayer,
  DimensionsProjectionBridge,
  FitPreviewGhostMesh,
} from "./DimensionsOverlay";
import {
  getArchitecturalWallTexture,
  getCloudPuffTexture,
  getContactShadowTexture,
  getPatternedRugTexture,
  getPegboardTexture,
  getRgbGlowTexture,
  getSunbeamTexture,
  getSunsetSkyTexture,
  getToonHalftoneTexture,
  getWoodGrainTexture,
  getWoodRoughnessTexture,
} from "./proceduralTextures";
import { getRoundedBoxGeometry } from "./roundedBoxCache";
import { applyRenderStyleToGroup } from "./toonStyle";

const CM_TO_M = 0.01;
const NOOP_RAYCAST = () => {};
const _dragHit = new THREE.Vector3();
const _trayPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _targetUp = new THREE.Vector3(0, 1, 0);
const _camForward = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _camMove = new THREE.Vector3();
const _camOffset = new THREE.Vector3();
const _camSpherical = new THREE.Spherical();
const _targetColorA = new THREE.Color();
const _targetColorB = new THREE.Color();
const _targetColorC = new THREE.Color();
const _targetColorD = new THREE.Color();
const _targetColorE = new THREE.Color();
const _targetColorF = new THREE.Color();

export interface SnapBurstSpec {
  xCm: number;
  zCm: number;
  yCm: number;
  color: string;
  seq: number;
}

export interface StageProjectionHandle {
  projectClientToDeskCm: (
    clientX: number,
    clientY: number,
    placement?: "on_desk" | "under_desk",
  ) => { xCm: number; zCm: number } | null;
  getLastHoverDeskCm: () => { xCm: number; zCm: number } | null;
}

interface DeskStage3DProps {
  desk: DeskSpec;
  items: readonly DeskItem[];
  fitReport: DeskFitReport;
  selectedId: string | null;
  cameraMode: CameraMode;
  roomTheme: RoomThemeSpec;
  timeOfDay?: number | null;
  resetRevision: number;
  renderStyle?: RenderStyle;
  assembleRevision?: number;
  reducedMotion?: boolean;
  snapBurst?: SnapBurstSpec | null;
  hideItems?: boolean;
  hasSelection?: boolean;
  cameraKeyboardEnabled?: boolean;
  clearanceReport?: ClearanceEvaluation;
  showClearances?: boolean;
  showDimensions?: boolean;
  showCables?: boolean;
  showFitOverlay?: boolean;
  /** Hide UI-only 3D helpers for clean poster / plan-sheet captures. */
  snapshotMode?: boolean;
  /** User/low-end Lite mode: caps DPR and skips heavy post-processing. */
  liteMode?: boolean;
  unit?: LengthUnit;
  previewGhost?: { item: DeskItem; fits: boolean } | null;
  externalDragActive?: boolean;
  adjustments?: readonly AdjustmentSuggestion[];
  pulseItemId?: string | null;
  focusItemSignal?: { itemId: string; seq: number } | null;
  onCanvasReady?: (canvas: HTMLCanvasElement) => void;
  onProjectionReady?: (handle: StageProjectionHandle) => void;
  onSelectItem: (id: string | null) => void;
  onMoveItem: (id: string, xCm: number, zCm: number) => void;
  onMoveItems?: (moves: ReadonlyArray<{ id: string; xCm: number; zCm: number }>) => void;
  onMoveDesk: (xCm: number, zCm: number) => void;
  onResizeItem?: (id: string, widthCm: number, depthCm: number) => void;
  onResizeDesk?: (widthCm: number, depthCm: number) => void;
  onDragMotion?: () => void;
  onPerfDegrade?: () => void;
  onEdgeBump?: () => void;
  onAlignSnap?: () => void;
  onRenderNowReady?: (renderNow: () => void) => void;
  touchInteractionMode?: "orbit" | "move";
  onResetCamera?: () => void;
}

const DESK_SURFACE_COLORS: Record<DeskSpec["material"], { color: string; roughness: number }> = {
  walnut: { color: "#2b1b12", roughness: 0.64 },
  matte_black: { color: "#14171c", roughness: 0.58 },
  birch: { color: "#8f7456", roughness: 0.62 },
};

const MOOD_BG: Record<LightingMood, string> = {
  golden_hour: "#121012",
  studio_overcast: "#14181e",
  late_night: "#06080c",
};

function rotatedFootprintCm(it: DeskItem): { w: number; d: number } {
  const r = ((it.rotationDeg % 180) + 180) % 180;
  return r > 45 && r < 135
    ? { w: it.depthCm, d: it.widthCm }
    : { w: it.widthCm, d: it.depthCm };
}

function footprintWithinWing(passenger: DeskItem, wing: DeskItem): boolean {
  const p = rotatedFootprintCm(passenger);
  const wdim = rotatedFootprintCm(wing);
  const eps = 0.01;
  return (
    passenger.xCm - p.w / 2 >= wing.xCm - wdim.w / 2 - eps &&
    passenger.xCm + p.w / 2 <= wing.xCm + wdim.w / 2 + eps &&
    passenger.zCm - p.d / 2 >= wing.zCm - wdim.d / 2 - eps &&
    passenger.zCm + p.d / 2 <= wing.zCm + wdim.d / 2 + eps
  );
}

const freeCm = (v: number) => Math.round(v * 10) / 10;

export function DeskStage3D({
  desk,
  items,
  fitReport,
  selectedId,
  cameraMode,
  roomTheme,
  timeOfDay = null,
  resetRevision,
  renderStyle = "toon",
  assembleRevision = 0,
  reducedMotion = false,
  snapBurst = null,
  hideItems = false,
  hasSelection = false,
  cameraKeyboardEnabled = false,
  clearanceReport,
  showClearances = false,
  showDimensions = false,
  showCables = true,
  showFitOverlay = true,
  snapshotMode = false,
  liteMode = false,
  unit = "cm",
  previewGhost = null,
  externalDragActive = false,
  adjustments = [],
  pulseItemId = null,
  focusItemSignal = null,
  onCanvasReady,
  onProjectionReady,
  onSelectItem,
  onMoveItem,
  onMoveItems,
  onMoveDesk,
  onResizeItem,
  onResizeDesk,
  onDragMotion,
  onPerfDegrade,
  onEdgeBump,
  onAlignSnap,
  onRenderNowReady,
  touchInteractionMode = "orbit",
  onResetCamera,
}: DeskStage3DProps) {
  const lightingMood = roomTheme.mood;
  const [draggingTarget, setDraggingTarget] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const draggingTargetRef = useRef<string | null>(null);
  draggingTargetRef.current = draggingTarget;
  const renderNowRef = useRef<() => void>(() => {});
  const resizeLiveRef = useRef<{
    targetId: string;
    widthCm: number;
    depthCm: number;
    origW: number;
    origD: number;
  } | null>(null);
  const [puffBurst, setPuffBurst] = useState<SnapBurstSpec | null>(null);
  const [liveItems, setLiveItems] = useState<readonly DeskItem[]>(items);
  const dragOffsetRef = useRef<{ dx: number; dz: number }>({ dx: 0, dz: 0 });
  const resizeStateRef = useRef<{
    targetId: string;
    axis: "x+" | "x-" | "z+" | "z-";
    startLocalX: number;
    startLocalZ: number;
    origW: number;
    origD: number;
    rotDeg: number;
  } | null>(null);
  const dragStartClientRef = useRef<{ x: number; y: number; active: boolean }>({ x: 0, y: 0, active: false });
  const pendingMoveRef = useRef<{ x: number; z: number } | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const lastEmittedRef = useRef<{ target: string; x: number; z: number } | null>(null);
  const liveItemsRef = useRef(liveItems);
  liveItemsRef.current = liveItems;
  const fitReportRef = useRef(fitReport);
  fitReportRef.current = fitReport;
  const wingPassengersRef = useRef<{
    wingId: string;
    startX: number;
    startZ: number;
    passengers: Array<{ id: string; xCm: number; zCm: number }>;
  } | null>(null);
  const itemGroupsRef = useRef(new Map<string, THREE.Group>());
  const deskGroupRef = useRef<THREE.Group>(null);
  const dragLiveRef = useRef<Map<string, { xCm: number; zCm: number }> | null>(null);
  const deskDragFinalRef = useRef<{ xCm: number; zCm: number } | null>(null);
  const snapGuidesRef = useRef<{ xCm: number | null; zCm: number | null }>({ xCm: null, zCm: null });
  const lastSnapKeyRef = useRef<string>("");
  const edgeCrossedRef = useRef<boolean>(false);
  const lastFeedbackAtRef = useRef<number>(0);
  const [canvasEl, setCanvasEl] = useState<HTMLCanvasElement | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const registerItemGroup = useCallback((id: string, group: THREE.Group | null) => {
    if (group) itemGroupsRef.current.set(id, group);
    else itemGroupsRef.current.delete(id);
  }, []);

  useEffect(() => {
    if (!canvasEl) return;
    const onLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onRestored = () => {
      setContextLost(false);
      renderNowRef.current?.();
    };
    canvasEl.addEventListener("webglcontextlost", onLost);
    canvasEl.addEventListener("webglcontextrestored", onRestored);
    return () => {
      canvasEl.removeEventListener("webglcontextlost", onLost);
      canvasEl.removeEventListener("webglcontextrestored", onRestored);
    };
  }, [canvasEl]);

  useEffect(() => {
    if (!draggingTarget) setLiveItems(items);
  }, [items, draggingTarget]);

  const [postDragSuspended, setPostDragSuspended] = useState(false);
  const prevDraggingForPostRef = useRef<string | null>(null);
  useEffect(() => {
    const prev = prevDraggingForPostRef.current;
    prevDraggingForPostRef.current = draggingTarget;
    if (draggingTarget) {
      setPostDragSuspended(false);
      return;
    }
    if (prev && !draggingTarget) {
      setPostDragSuspended(true);
      const timer = window.setTimeout(() => setPostDragSuspended(false), 75);
      return () => window.clearTimeout(timer);
    }
  }, [draggingTarget]);

  const isCompact = typeof window !== "undefined" && window.innerWidth < 900;
  const isCoarsePointer =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches;
  const isMobileUserAgent =
    typeof navigator !== "undefined" && /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const isMobileOptimized = isCompact || isCoarsePointer || isMobileUserAgent;
  const [perfDegraded, setPerfDegraded] = useState(false);
  const isLowEnd = liteMode || perfDegraded;

  const endDrag = (commit: boolean) => {
    const currentDrag = draggingTargetRef.current;
    if (!currentDrag) return;
    draggingTargetRef.current = null;
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (commit) {
      const rs = resizeStateRef.current;
      if (currentDrag === "__resize__" && rs) {
        const rl = resizeLiveRef.current;
        if (rs.targetId === "__desk__") {
          deskGroupRef.current?.scale.set(1, 1, 1);
          if (rl) onResizeDesk?.(rl.widthCm, rl.depthCm);
        } else {
          itemGroupsRef.current.get(rs.targetId)?.scale.set(1, 1, 1);
          if (rl) onResizeItem?.(rs.targetId, rl.widthCm, rl.depthCm);
        }
      } else if (currentDrag === "__desk__") {
        const f = deskDragFinalRef.current;
        if (f) onMoveDesk(f.xCm, f.zCm);
      } else {
        const finals = dragLiveRef.current;
        const dragged = itemsByIdRef.current.get(currentDrag);
        const moves = finals
          ? [...finals.entries()]
              .map(([id, pos]) => ({ id, xCm: pos.xCm, zCm: pos.zCm }))
              .filter((m) => {
                const committedItem = items.find((c) => c.id === m.id);
                return (
                  committedItem &&
                  (Math.abs(committedItem.xCm - m.xCm) > 0.001 ||
                    Math.abs(committedItem.zCm - m.zCm) > 0.001)
                );
              })
          : [];
        const fin = finals?.get(currentDrag);
        if (moves.length > 1 && onMoveItems) {
          onMoveItems(moves);
        } else if (dragged) {
          onMoveItem(dragged.id, fin?.xCm ?? dragged.xCm, fin?.zCm ?? dragged.zCm);
        }
        if (dragged && renderStyle === "toon") {
          setPuffBurst((prev) => ({
            xCm: fin?.xCm ?? dragged.xCm,
            zCm: fin?.zCm ?? dragged.zCm,
            yCm: dragged.placement === "under_desk" ? 6 : desk.heightCm + 4,
            color: "#eef6ff",
            seq: (prev?.seq ?? 0) + 1,
          }));
          onDragMotion?.();
        }
      }
    }
    pendingMoveRef.current = null;
    lastEmittedRef.current = null;
    resizeStateRef.current = null;
    resizeLiveRef.current = null;
    wingPassengersRef.current = null;
    dragLiveRef.current = null;
    deskDragFinalRef.current = null;
    snapGuidesRef.current = { xCm: null, zCm: null };
    lastSnapKeyRef.current = "";
    edgeCrossedRef.current = false;
    draggingTargetRef.current = null;
    setDraggingTarget(null);
  };
  const endDragRef = useRef(endDrag);
  endDragRef.current = endDrag;

  useEffect(() => {
    if (!draggingTarget) return;
    const onWindowUp = () => endDragRef.current(true);
    const onWindowCancel = () => endDragRef.current(false);
    window.addEventListener("pointerup", onWindowUp);
    window.addEventListener("pointercancel", onWindowCancel);
    return () => {
      window.removeEventListener("pointerup", onWindowUp);
      window.removeEventListener("pointercancel", onWindowCancel);
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [draggingTarget]);
  const itemPlane = useMemo(
    () => new THREE.Plane(new THREE.Vector3(0, 1, 0), -(desk.heightCm * CM_TO_M)),
    [desk.heightCm],
  );
  const floorPlane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), []);

  const [liveDesk, setLiveDesk] = useState<DeskSpec>(desk);
  const liveDeskRef = useRef(liveDesk);
  liveDeskRef.current = liveDesk;
  useEffect(() => {
    if (!draggingTarget) setLiveDesk(desk);
  }, [desk, draggingTarget]);

  const renderItems = draggingTarget ? liveItems : items;
  const renderDesk = draggingTarget ? liveDesk : desk;
  const frozenItemsRef = useRef(renderItems);
  if (!draggingTarget) frozenItemsRef.current = renderItems;
  const rulerItems = draggingTarget ? frozenItemsRef.current : renderItems;
  const committedDeskRef = useRef(desk);
  committedDeskRef.current = desk;
  const itemsById = useMemo(() => new Map(renderItems.map((it) => [it.id, it])), [renderItems]);
  const itemsByIdRef = useRef(itemsById);
  itemsByIdRef.current = itemsById;
  const selectedItemObj = useMemo(
    () => (selectedId ? itemsById.get(selectedId) ?? null : null),
    [itemsById, selectedId],
  );
  const hoveredItemObj = useMemo(
    () => (hoveredId ? itemsById.get(hoveredId) ?? null : null),
    [itemsById, hoveredId],
  );
  const activeSuggestion = useMemo(
    () => (pulseItemId ? adjustments.find((a) => a.itemId === pulseItemId) ?? null : null),
    [pulseItemId, adjustments],
  );
  const tightestCacheRef = useRef<ReturnType<typeof computeTightestMargin>>(null);
  const tightestMargin = useMemo(() => {
    if (draggingTarget) return tightestCacheRef.current;
    const next = selectedItemObj
      ? computeTightestMargin(renderDesk, renderItems, selectedItemObj)
      : null;
    tightestCacheRef.current = next;
    return next;
  }, [renderDesk, renderItems, selectedItemObj, draggingTarget]);
  const rulersVisible = Boolean((showDimensions || cameraMode === "top") && !snapshotMode);
  const dimLabelsCacheRef = useRef<ReturnType<typeof buildDimensionLabels> | null>(null);
  const dimLabels = useMemo(
    () => {
      if (draggingTarget && dimLabelsCacheRef.current) return dimLabelsCacheRef.current;
      const labels = buildDimensionLabels({
        desk: renderDesk,
        items: renderItems,
        fitReport,
        clearanceReport,
        selectedItem: hideItems || snapshotMode ? null : selectedItemObj,
        hoveredItem: hideItems || draggingTarget || snapshotMode ? null : hoveredItemObj,
        activeSuggestion: hideItems || snapshotMode ? null : activeSuggestion,
        tightestMargin: hideItems || snapshotMode ? null : tightestMargin,
        unit,
        showDimensions: rulersVisible,
        compact: isCompact,
      });
      dimLabelsCacheRef.current = labels;
      return labels;
    },
    [
      renderDesk,
      renderItems,
      fitReport,
      clearanceReport,
      hideItems,
      draggingTarget,
      snapshotMode,
      selectedItemObj,
      hoveredItemObj,
      activeSuggestion,
      tightestMargin,
      unit,
      rulersVisible,
      isCompact,
    ],
  );
  const dimLabelRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const toDeskLocalCm = useCallback((worldX: number, worldZ: number) => {
    const d = committedDeskRef.current;
    const dx = worldX / CM_TO_M - d.xCm;
    const dz = worldZ / CM_TO_M - d.zCm;
    const rad = (d.rotationDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    return {
      x: dx * cos + dz * sin,
      z: -dx * sin + dz * cos,
    };
  }, []);

  const getDragPlaneForItem = useCallback(
    (item: DeskItem | null | undefined) => {
      if (!item || item.placement !== "under_desk") return itemPlane;
      if (item.kind === "drawer_unit" && item.drawerStyle === "under_tray") {
        const trayY = Math.max(
          0.05,
          (committedDeskRef.current.heightCm - 3.2 - item.heightCm) * CM_TO_M,
        );
        _trayPlane.constant = -trayY;
        return _trayPlane;
      }
      return floorPlane;
    },
    [itemPlane, floorPlane],
  );

  const handleItemDragStart = useCallback(
    (id: string, e: ThreeEvent<PointerEvent>) => {
      if (e.nativeEvent?.pointerType === "touch" && touchInteractionMode === "orbit") {
        return;
      }
      const item = itemsByIdRef.current.get(id);
    if (!item || item.locked) return;
    const isTray = item.kind === "drawer_unit" && item.drawerStyle === "under_tray";
    const plane = getDragPlaneForItem(item);
    if (e.ray.intersectPlane(plane, _dragHit)) {
      const local = toDeskLocalCm(_dragHit.x, _dragHit.z);
      dragOffsetRef.current = {
        dx: item.xCm - local.x,
        dz: item.zCm - local.z,
      };
    } else {
      dragOffsetRef.current = { dx: 0, dz: 0 };
    }
    dragStartClientRef.current = {
      x: e.nativeEvent?.clientX ?? e.clientX ?? 0,
      y: e.nativeEvent?.clientY ?? e.clientY ?? 0,
      active: false,
    };
    lastEmittedRef.current = null;
    snapGuidesRef.current = { xCm: null, zCm: null };
    lastSnapKeyRef.current = "";
    edgeCrossedRef.current = false;
    dragLiveRef.current = new Map([[id, { xCm: item.xCm, zCm: item.zCm }]]);
    deskDragFinalRef.current = null;
    draggingTargetRef.current = id;
    setDraggingTarget(id);
    if (item.kind === "side_extension") {
      const passengers: Array<{ id: string; xCm: number; zCm: number }> = [];
      for (const other of itemsByIdRef.current.values()) {
        if (other.id === item.id || other.placement !== "on_desk") continue;
        const supported = fitReportRef.current.items[other.id]?.onStandId === item.id;
        if (supported || footprintWithinWing(other, item)) {
          passengers.push({ id: other.id, xCm: other.xCm, zCm: other.zCm });
        }
      }
      wingPassengersRef.current = {
        wingId: item.id,
        startX: item.xCm,
        startZ: item.zCm,
        passengers,
      };
      for (const p of passengers) {
        dragLiveRef.current?.set(p.id, { xCm: p.xCm, zCm: p.zCm });
      }
    } else {
      wingPassengersRef.current = null;
    }
    if (renderStyle === "toon") {
      setPuffBurst((prev) => ({
        xCm: item.xCm,
        zCm: item.zCm,
        yCm: isTray
          ? Math.max(6, committedDeskRef.current.heightCm - 3.2 - item.heightCm)
          : item.placement === "under_desk"
            ? 6
            : committedDeskRef.current.heightCm + 4,
        color: "#eef6ff",
        seq: (prev?.seq ?? 0) + 1,
      }));
    }
    onDragMotion?.();
    },
    [getDragPlaneForItem, renderStyle, onDragMotion, toDeskLocalCm, touchInteractionMode],
  );

  const handleResizeDragStart = useCallback(
    (
      targetId: string,
      axis: "x+" | "x-" | "z+" | "z-",
      e: ThreeEvent<PointerEvent>,
    ) => {
    e.stopPropagation();
    const isDesk = targetId === "__desk__";
    const item = isDesk ? null : itemsByIdRef.current.get(targetId);
    if (isDesk && committedDeskRef.current.locked) return;
    if (!isDesk && (!item || item.locked)) return;

    const plane = isDesk ? floorPlane : getDragPlaneForItem(item);
    let startX = 0;
    let startZ = 0;
    if (e.ray.intersectPlane(plane, _dragHit)) {
      const local = toDeskLocalCm(_dragHit.x, _dragHit.z);
      startX = local.x;
      startZ = local.z;
    }
    resizeStateRef.current = {
      targetId,
      axis,
      startLocalX: startX,
      startLocalZ: startZ,
      origW: isDesk ? committedDeskRef.current.widthCm : item!.widthCm,
      origD: isDesk ? committedDeskRef.current.depthCm : item!.depthCm,
      rotDeg: isDesk ? 0 : item!.rotationDeg,
    };
    dragStartClientRef.current = {
      x: e.nativeEvent?.clientX ?? e.clientX ?? 0,
      y: e.nativeEvent?.clientY ?? e.clientY ?? 0,
      active: true,
    };
    lastEmittedRef.current = null;
    dragLiveRef.current = null;
    deskDragFinalRef.current = null;
    draggingTargetRef.current = "__resize__";
    setDraggingTarget("__resize__");
    onDragMotion?.();
    },
    [getDragPlaneForItem, onDragMotion, toDeskLocalCm],
  );

  const handleDeskDragStart = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      onSelectItem(null);
      if (e.nativeEvent?.pointerType === "touch" && touchInteractionMode === "orbit") return;
      if (committedDeskRef.current.locked) return;
      if (e.ray.intersectPlane(floorPlane, _dragHit)) {
        dragOffsetRef.current = {
          dx: committedDeskRef.current.xCm - _dragHit.x / CM_TO_M,
          dz: committedDeskRef.current.zCm - _dragHit.z / CM_TO_M,
        };
    } else {
      dragOffsetRef.current = { dx: 0, dz: 0 };
    }
    dragStartClientRef.current = {
      x: e.nativeEvent?.clientX ?? e.clientX ?? 0,
      y: e.nativeEvent?.clientY ?? e.clientY ?? 0,
      active: false,
    };
    lastEmittedRef.current = null;
    deskDragFinalRef.current = {
      xCm: committedDeskRef.current.xCm,
      zCm: committedDeskRef.current.zCm,
    };
    dragLiveRef.current = null;
    draggingTargetRef.current = "__desk__";
    setDraggingTarget("__desk__");
    onDragMotion?.();
    },
    [floorPlane, onDragMotion, onSelectItem, touchInteractionMode],
  );

  const hoverRafRef = useRef<number | null>(null);
  const pendingHoverRef = useRef<string | null>(null);
  useEffect(() => {
    return () => {
      if (hoverRafRef.current !== null) cancelAnimationFrame(hoverRafRef.current);
    };
  }, []);

  const handleHover = useCallback((id: string, hovering: boolean) => {
    if (draggingTargetRef.current) return;
    pendingHoverRef.current = hovering ? id : pendingHoverRef.current === id ? null : pendingHoverRef.current;
    if (hoverRafRef.current !== null) return;
    hoverRafRef.current = requestAnimationFrame(() => {
      hoverRafRef.current = null;
      const next = draggingTargetRef.current ? null : pendingHoverRef.current;
      setHoveredId((prev) => (prev === next ? prev : next));
    });
  }, []);

  const hasPcCase = useMemo(
    () => renderItems.some((it) => it.kind === "pc_case"),
    [renderItems],
  );
  const hasDisplaySource = useMemo(
    () => renderItems.some((it) => it.kind === "pc_case" || it.kind === "laptop" || it.kind === "console"),
    [renderItems],
  );
  const screenSpanPlan = useMemo(
    () => computeScreenSpanPlan(renderItems, fitReport.items, renderDesk.heightCm, hasDisplaySource),
    [renderItems, fitReport.items, renderDesk.heightCm, hasDisplaySource],
  );

  const screenBiasColor = useMemo(() => {
    const activeScreen = renderItems.find(
      (it) =>
        ((it.kind === "monitor" && hasDisplaySource) || (it.kind === "laptop" && (it.lidOpen ?? true))) &&
        it.screenMode !== "off" &&
        (it.screenMode !== "pattern" || it.screenPattern !== "off"),
    );
    return activeScreen?.screenColor || activeScreen?.accentColor || roomTheme.accentColor;
  }, [renderItems, hasDisplaySource, roomTheme.accentColor]);

  const isBlueprint = renderStyle === "blueprint";
  const sunSpec = useMemo(
    () => resolveSunLighting(lightingMood, timeOfDay, isBlueprint),
    [lightingMood, timeOfDay, isBlueprint],
  );
  const bgColor = isBlueprint
    ? "#061836"
    : timeOfDay !== null
      ? sunSpec.bgColor
      : roomTheme.floorColor || MOOD_BG[lightingMood];
  const deskRotY = (-renderDesk.rotationDeg * Math.PI) / 180;

  const initialBgRef = useRef(bgColor);
  const lastMissedTapAtRef = useRef(0);
  const demandFrameloop = isMobileOptimized && !draggingTarget && cameraMode !== "sweep";

  return (
    <div style={{ touchAction: "none" }} className="relative h-full w-full select-none bg-[#07090d]">
      <Canvas
        frameloop={demandFrameloop ? "demand" : "always"}
        shadows={!liteMode}
        dpr={liteMode ? 1.25 : isMobileOptimized ? [1, 1.5] : isLowEnd ? [1, 1.5] : [1, 1.75]}
        camera={{
          fov: typeof window !== "undefined" && window.innerWidth < 640 ? 42 : 36,
          near: 0.05,
          far: 30,
          position: [1.32, 1.02, 1.62],
        }}
        gl={{
          antialias: !liteMode && (isMobileOptimized || !isLowEnd),
          powerPreference: "high-performance",
          preserveDrawingBuffer: false,
          toneMapping:
            isLowEnd && renderStyle === "studio"
              ? THREE.ACESFilmicToneMapping
              : THREE.NoToneMapping,
          toneMappingExposure: isLowEnd
            ? renderStyle === "studio"
              ? 1.18
              : renderStyle === "blueprint"
                ? 1.06
                : 1.05
            : renderStyle === "toon"
              ? 1
              : 1.12,
        }}
        onCreated={({ gl }) => {
          setCanvasEl(gl.domElement);
          onCanvasReady?.(gl.domElement);
          onRenderNowReady?.(() => renderNowRef.current());
        }}
        onPointerMissed={() => {
          onSelectItem(null);
          const now = performance.now();
          if (now - lastMissedTapAtRef.current < 320) {
            lastMissedTapAtRef.current = 0;
            onResetCamera?.();
          } else {
            lastMissedTapAtRef.current = now;
          }
        }}
      >
        <DemandInvalidator
          deps={[
            desk,
            items,
            renderStyle,
            roomTheme,
            timeOfDay,
            cameraMode,
            selectedId,
            showClearances,
            showDimensions,
            showCables,
            showFitOverlay,
            hideItems,
            snapshotMode,
            liteMode,
            previewGhost,
            snapBurst,
            puffBurst,
          ]}
        />
        <color attach="background" args={[initialBgRef.current]} />
        <fog attach="fog" args={[initialBgRef.current, 3.4, 7.6]} />
        <LiteModeSync liteMode={liteMode} isLowEnd={isLowEnd} isMobileOptimized={isMobileOptimized} renderStyle={renderStyle} />

        <StudioLighting
          lightingMood={lightingMood}
          timeOfDay={timeOfDay}
          isBlueprint={isBlueprint}
          bgColor={bgColor}
          desk={renderDesk}
          shadowSize={isLowEnd || isMobileOptimized ? 512 : 1024}
          isLowEnd={isLowEnd}
          reducedMotion={reducedMotion}
        />
        <CameraRig
          desk={renderDesk}
          items={renderItems}
          cameraMode={cameraMode}
          resetRevision={resetRevision}
          controlsEnabled={!draggingTarget && !externalDragActive}
          cameraKeyboardEnabled={cameraKeyboardEnabled}
          reducedMotion={reducedMotion}
          hasSelection={hasSelection && !hideItems && !snapshotMode}
          focusItemSignal={focusItemSignal}
        />
        <StagePointerBridge
          itemPlane={itemPlane}
          floorPlane={floorPlane}
          toDeskLocalCm={toDeskLocalCm}
          onProjectionReady={onProjectionReady}
        />

        {!isLowEnd ? (
          <PostEffects
            renderStyle={renderStyle}
            suspended={false}
            isMobileOptimized={isMobileOptimized}
            renderNowRef={renderNowRef}
          />
        ) : (
          <RenderNowBridge renderNowRef={renderNowRef} />
        )}
        <ShadowFreezeDuringDrag active={!!draggingTarget || postDragSuspended} />
        {!isLowEnd && (
          <FpsGuardrail
            onDegrade={() => {
              setPerfDegraded(true);
              onPerfDegrade?.();
            }}
          />
        )}
        {!isLowEnd && !reducedMotion && renderStyle !== "blueprint" && (renderStyle === "studio" || lightingMood === "golden_hour" || lightingMood === "late_night") && (
          <DustMotes desk={renderDesk} />
        )}
        <DimensionsProjectionBridge
          desk={renderDesk}
          labels={dimLabels}
          labelRefs={dimLabelRefs}
        />

        {/* Room Floor + Two Smoothly Polished Corner Walls */}
        <RoomArchitecture
          desk={renderDesk}
          roomTheme={roomTheme}
          timeOfDay={timeOfDay}
          biasGlowColor={screenBiasColor}
          renderStyle={renderStyle}
          isLowEnd={isLowEnd}
          reducedMotion={reducedMotion}
        />

        {/* Movable Desk Group — dragging or rotating moves all desk items together */}
        <group ref={deskGroupRef} position={[renderDesk.xCm * CM_TO_M, 0, renderDesk.zCm * CM_TO_M]} rotation={[0, deskRotY, 0]}>
          <DeskMesh
            desk={renderDesk}
            renderStyle={renderStyle}
            deskSelected={!snapshotMode && !selectedId}
            hideItems={hideItems}
            isLowEnd={isLowEnd}
            isDraggingRef={draggingTargetRef}
            onDeskPointerDown={handleDeskDragStart}
          />

          <DragTrailAndSparks
            draggedItem={
              draggingTarget && draggingTarget !== "__desk__" && draggingTarget !== "__resize__"
                ? itemsById.get(draggingTarget) ?? null
                : null
            }
            draggedItemId={
              draggingTarget && draggingTarget !== "__desk__" && draggingTarget !== "__resize__"
                ? draggingTarget
                : null
            }
            itemGroupsRef={itemGroupsRef}
            deskHeightCm={renderDesk.heightCm}
            snapBurst={snapBurst}
            puffBurst={puffBurst}
            renderStyle={renderStyle}
            reducedMotion={reducedMotion}
          />

          {/* In-scene Clash-of-Clans-style Green Resize Handles (unlocked item or desk) */}
          {!hideItems && !snapshotMode && (
            <GreenResizeHandles
              desk={renderDesk}
              selectedItem={selectedId ? itemsById.get(selectedId) ?? null : null}
              renderStyle={renderStyle}
              visible={!draggingTarget}
              onResizeStart={handleResizeDragStart}
            />
          )}

          {!hideItems && (
            <CableRoutingLayer
              desk={renderDesk}
              items={renderItems}
              fitReport={fitReport}
              visible={showCables && !draggingTarget}
              renderStyle={renderStyle}
              isLowEnd={isLowEnd}
            />
          )}

          {!hideItems && !snapshotMode && clearanceReport && (
            <group visible={!draggingTarget}>
              <ClearanceLayer
                clearance={clearanceReport}
                selectedId={selectedId}
                showAll={showClearances}
                pulseItemId={pulseItemId}
                isBlueprint={renderStyle === "blueprint"}
              />
            </group>
          )}

          <DeskRulers3D
            desk={renderDesk}
            items={rulerItems}
            fitReport={fitReport}
            clearanceReport={clearanceReport}
            showRulers={rulersVisible && !draggingTarget}
            selectedItem={
              hideItems || snapshotMode
                ? null
                : (rulerItems.find((it) => it.id === selectedId) ?? null)
            }
            activeSuggestion={hideItems || snapshotMode ? null : activeSuggestion}
            isBlueprint={renderStyle === "blueprint"}
          />

          {previewGhost && !snapshotMode && (
            <FitPreviewGhostMesh
              item={previewGhost.item}
              fits={previewGhost.fits}
              deskHeightCm={renderDesk.heightCm}
            />
          )}

          <DragPositionSync
            itemGroupsRef={itemGroupsRef}
            deskGroupRef={deskGroupRef}
            dragLiveRef={dragLiveRef}
            deskDragFinalRef={deskDragFinalRef}
            draggingTargetRef={draggingTargetRef}
            resizeLiveRef={resizeLiveRef}
            reducedMotion={reducedMotion}
          />
          {!snapshotMode && (
            <SnapGuideLines desk={renderDesk} snapGuidesRef={snapGuidesRef} />
          )}

          {!hideItems && renderItems.map((item, idx) => {
            const fit = fitReport.items[item.id];
            const stand = fit?.onStandId ? itemsById.get(fit.onStandId) : undefined;
            const standElev = stand ? stand.heightCm : 0;
            const standTiltDeg = stand?.kind === "laptop_stand" ? (stand.standAngleDeg ?? 18) : 0;
            const spanSlice = screenSpanPlan.slices[item.id];
            return (
              <DeskItemMesh
                key={item.id}
                item={item}
                deskHeightCm={renderDesk.heightCm}
                deskWidthCm={renderDesk.widthCm}
                deskDepthCm={renderDesk.depthCm}
                standElevationCm={standElev}
                standKind={stand?.kind}
                standDepthCm={stand?.depthCm ?? 0}
                standTiltDeg={standTiltDeg}
                fitStatus={fit}
                clearanceStatus={clearanceReport?.items[item.id]}
                pulseWarning={!snapshotMode && pulseItemId === item.id}
                showFitOverlay={!snapshotMode && showFitOverlay}
                selected={!snapshotMode && item.id === selectedId}
                lightingMood={lightingMood}
                renderStyle={renderStyle}
                assembleRevision={assembleRevision}
                itemIndex={idx}
                reducedMotion={reducedMotion}
                isLowEnd={isLowEnd}
                hasPcCase={hasPcCase}
                hasDisplaySource={hasDisplaySource}
                spanSlice={spanSlice}
                sharedScreen={spanSlice ? screenSpanPlan.sharedSource : null}
                onSelect={onSelectItem}
                onDragStart={handleItemDragStart}
                onHover={handleHover}
                registerGroup={registerItemGroup}
                isDraggingRef={draggingTargetRef}
              />
            );
          })}
        </group>

        {/* Invisible Drag Plane for items, desk, or green resize handles */}
        {draggingTarget && (
          <mesh
            position={[
              0,
              (() => {
                const activeId =
                  draggingTarget === "__resize__" ? resizeStateRef.current?.targetId : draggingTarget;
                if (activeId === "__desk__") return 0.002;
                const activeItem = activeId ? itemsById.get(activeId) : undefined;
                if (activeItem?.placement === "under_desk") {
                  if (activeItem.kind === "drawer_unit" && activeItem.drawerStyle === "under_tray") {
                    return Math.max(0.05, (desk.heightCm - 3.2 - activeItem.heightCm) * CM_TO_M);
                  }
                  return 0.002;
                }
                return desk.heightCm * CM_TO_M + 0.001;
              })(),
              0,
            ]}
            rotation={[-Math.PI / 2, 0, 0]}
            onPointerMove={(e) => {
              e.stopPropagation();
              if (!dragStartClientRef.current.active) {
                const cx = e.nativeEvent?.clientX ?? e.clientX ?? 0;
                const cy = e.nativeEvent?.clientY ?? e.clientY ?? 0;
                if (
                  Math.hypot(cx - dragStartClientRef.current.x, cy - dragStartClientRef.current.y) < 2
                ) {
                  return;
                }
                dragStartClientRef.current.active = true;
              }
              pendingMoveRef.current = { x: e.point.x, z: e.point.z };
              if (rafIdRef.current !== null) return;
              rafIdRef.current = requestAnimationFrame(() => {
                rafIdRef.current = null;
                const pt = pendingMoveRef.current;
                if (!pt || !draggingTarget) return;
                if (draggingTarget === "__resize__" && resizeStateRef.current) {
                  const rs = resizeStateRef.current;
                  const local = toDeskLocalCm(pt.x, pt.z);
                  const dx = local.x - rs.startLocalX;
                  const dz = local.z - rs.startLocalZ;
                  const rad = (-rs.rotDeg * Math.PI) / 180;
                  const rdx = dx * Math.cos(rad) - dz * Math.sin(rad);
                  const rdz = dx * Math.sin(rad) + dz * Math.cos(rad);
                  const isDesk = rs.targetId === "__desk__";
                  const step = isDesk ? 1 : 0.5;
                  let nextW = rs.origW;
                  let nextD = rs.origD;
                  if (rs.axis === "x+") nextW = snapToGrid(rs.origW + rdx * 2, step);
                  else if (rs.axis === "x-") nextW = snapToGrid(rs.origW - rdx * 2, step);
                  else if (rs.axis === "z+") nextD = snapToGrid(rs.origD + rdz * 2, step);
                  else if (rs.axis === "z-") nextD = snapToGrid(rs.origD - rdz * 2, step);

                  nextW = isDesk
                    ? Math.max(60, Math.min(300, nextW))
                    : Math.max(4, Math.min(200, nextW));
                  nextD = isDesk
                    ? Math.max(40, Math.min(150, nextD))
                    : Math.max(4, Math.min(180, nextD));

                  const last = lastEmittedRef.current;
                  if (last && last.target === rs.targetId && last.x === nextW && last.z === nextD) return;
                  lastEmittedRef.current = { target: rs.targetId, x: nextW, z: nextD };
                  resizeLiveRef.current = {
                    targetId: rs.targetId,
                    widthCm: nextW,
                    depthCm: nextD,
                    origW: rs.origW,
                    origD: rs.origD,
                  };
                } else if (draggingTarget === "__desk__") {
                  const nextX = freeCm(pt.x / CM_TO_M + dragOffsetRef.current.dx);
                  const nextZ = freeCm(pt.z / CM_TO_M + dragOffsetRef.current.dz);
                  const last = lastEmittedRef.current;
                  if (last && last.target === "__desk__" && last.x === nextX && last.z === nextZ) return;
                  lastEmittedRef.current = { target: "__desk__", x: nextX, z: nextZ };
                  deskDragFinalRef.current = { xCm: nextX, zCm: nextZ };
                } else {
                  const local = toDeskLocalCm(pt.x, pt.z);
                  let nextX = freeCm(local.x + dragOffsetRef.current.dx);
                  let nextZ = freeCm(local.z + dragOffsetRef.current.dz);
                  const activeItem = itemsByIdRef.current.get(draggingTarget);
                  let snappedX: number | null = null;
                  let snappedZ: number | null = null;
                  if (activeItem) {
                    let bestDx = 1.5;
                    let bestDz = 1.5;
                    if (Math.abs(nextX) <= bestDx) {
                      bestDx = Math.abs(nextX);
                      snappedX = 0;
                    }
                    if (Math.abs(nextZ) <= bestDz) {
                      bestDz = Math.abs(nextZ);
                      snappedZ = 0;
                    }
                    for (const other of itemsByIdRef.current.values()) {
                      if (other.id === activeItem.id || other.placement !== activeItem.placement) continue;
                      const dx = Math.abs(nextX - other.xCm);
                      if (dx <= bestDx) {
                        bestDx = dx;
                        snappedX = other.xCm;
                      }
                      const dz = Math.abs(nextZ - other.zCm);
                      if (dz <= bestDz) {
                        bestDz = dz;
                        snappedZ = other.zCm;
                      }
                    }
                    if (snappedX !== null) nextX = snappedX;
                    if (snappedZ !== null) nextZ = snappedZ;
                  }
                  snapGuidesRef.current = { xCm: snappedX, zCm: snappedZ };
                  const snapKey = `${snappedX ?? ""}:${snappedZ ?? ""}`;
                  if (snapKey !== lastSnapKeyRef.current) {
                    lastSnapKeyRef.current = snapKey;
                    if (snappedX !== null || snappedZ !== null) {
                      const now = performance.now();
                      if (now - lastFeedbackAtRef.current > 140) {
                        lastFeedbackAtRef.current = now;
                        onAlignSnap?.();
                      }
                    }
                  }
                  const crossed =
                    activeItem?.placement === "on_desk" &&
                    (Math.abs(nextX) > desk.widthCm / 2 || Math.abs(nextZ) > desk.depthCm / 2);
                  if (crossed && !edgeCrossedRef.current) {
                    edgeCrossedRef.current = true;
                    const now = performance.now();
                    if (now - lastFeedbackAtRef.current > 140) {
                      lastFeedbackAtRef.current = now;
                      onEdgeBump?.();
                    }
                  } else if (!crossed) {
                    edgeCrossedRef.current = false;
                  }
                  const last = lastEmittedRef.current;
                  if (last && last.target === draggingTarget && last.x === nextX && last.z === nextZ) return;
                  lastEmittedRef.current = { target: draggingTarget, x: nextX, z: nextZ };
                  let finals = dragLiveRef.current;
                  if (!finals) {
                    finals = new Map();
                    dragLiveRef.current = finals;
                  }
                  finals.set(draggingTarget, { xCm: nextX, zCm: nextZ });
                  const wp = wingPassengersRef.current;
                  if (wp) {
                    for (const pass of wp.passengers) {
                      finals.set(pass.id, {
                        xCm: freeCm(pass.xCm + (nextX - wp.startX)),
                        zCm: freeCm(pass.zCm + (nextZ - wp.startZ)),
                      });
                    }
                  }
                }
              });
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              endDrag(true);
            }}
          >
            <planeGeometry args={[16, 16]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        )}
      </Canvas>
      <DimensionsHtmlLayer labels={dimLabels} labelRefs={dimLabelRefs} />
      {contextLost && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-[#07090d]/85 backdrop-blur-sm">
          <div className="rounded-2xl border border-amber-400/30 bg-[#10141c]/95 px-5 py-4 text-center shadow-2xl">
            <p className="text-sm font-medium text-amber-200">3D graphics context paused</p>
            <p className="mt-1 text-xs text-slate-400">Waiting for GPU restore — your layout is safe.</p>
          </div>
        </div>
      )}
    </div>
  );
}

const MOOD_LIGHT_SPEC: Record<
  LightingMood,
  {
    ambientIntensity: number;
    ambientColor: string;
    hemiIntensity: number;
    hemiSky: string;
    hemiGround: string;
    keyPos: [number, number, number];
    keyIntensity: number;
    keyColor: string;
    fillPos: [number, number, number];
    fillIntensity: number;
    rimColor: string;
    spotIntensity: number;
  }
> = {
  golden_hour: {
    ambientIntensity: 0.44,
    ambientColor: "#dce4f2",
    hemiIntensity: 0.54,
    hemiSky: "#f4f8ff",
    hemiGround: "#3c2b21",
    keyPos: [-1.2, 2.05, -2.1],
    keyIntensity: 3.35,
    keyColor: "#ffc587",
    fillPos: [2.15, 1.75, -1.85],
    fillIntensity: 1.85,
    rimColor: "#7dd3fc",
    spotIntensity: 0,
  },
  studio_overcast: {
    ambientIntensity: 0.72,
    ambientColor: "#f7f9fd",
    hemiIntensity: 0.88,
    hemiSky: "#ffffff",
    hemiGround: "#3c4556",
    keyPos: [-1.8, 2.7, 1.85],
    keyIntensity: 2.55,
    keyColor: "#fff4e6",
    fillPos: [2.0, 1.9, -1.6],
    fillIntensity: 1.75,
    rimColor: "#bae6fd",
    spotIntensity: 0,
  },
  late_night: {
    ambientIntensity: 0.72,
    ambientColor: "#c4d6f2",
    hemiIntensity: 0.82,
    hemiSky: "#f2f7ff",
    hemiGround: "#2e394d",
    keyPos: [-1.85, 2.05, 1.55],
    keyIntensity: 3.1,
    keyColor: "#ffe0bd",
    fillPos: [2.1, 1.85, -1.7],
    fillIntensity: 2.4,
    rimColor: "#7dd3fc",
    spotIntensity: 2.8,
  },
};

function lerpHex(hexA: string, hexB: string, t: number): string {
  _targetColorA.set(hexA);
  _targetColorB.set(hexB);
  _targetColorA.lerp(_targetColorB, t);
  return `#${_targetColorA.getHexString()}`;
}

interface ResolvedLightSpec {
  ambientIntensity: number;
  ambientColor: string;
  hemiIntensity: number;
  hemiSky: string;
  hemiGround: string;
  keyPos: [number, number, number];
  keyIntensity: number;
  keyColor: string;
  fillPos: [number, number, number];
  fillIntensity: number;
  rimColor: string;
  spotIntensity: number;
  bgColor: string;
  causticStrength: number;
}

const SUN_KEYSTOPS: Array<{ at: number; bg: string; caustic: number; spec: (typeof MOOD_LIGHT_SPEC)[LightingMood] }> = [
  {
    at: 0,
    bg: "#17131a",
    caustic: 0.7,
    spec: {
      ambientIntensity: 0.48,
      ambientColor: "#ffd6ba",
      hemiIntensity: 0.58,
      hemiSky: "#ffe4d4",
      hemiGround: "#3b2a28",
      keyPos: [-2.8, 1.35, 1.45],
      keyIntensity: 2.8,
      keyColor: "#ffbe96",
      fillPos: [2.1, 1.75, -1.7],
      fillIntensity: 1.65,
      rimColor: "#93c5fd",
      spotIntensity: 0.6,
    },
  },
  {
    at: 40,
    bg: "#14181e",
    caustic: 0.45,
    spec: MOOD_LIGHT_SPEC.studio_overcast,
  },
  {
    at: 72,
    bg: "#121012",
    caustic: 1,
    spec: MOOD_LIGHT_SPEC.golden_hour,
  },
  {
    at: 100,
    bg: "#06080c",
    caustic: 0,
    spec: MOOD_LIGHT_SPEC.late_night,
  },
];

function resolveSunLighting(
  lightingMood: LightingMood,
  timeOfDay: number | null,
  isBlueprint: boolean,
): ResolvedLightSpec {
  if (isBlueprint) {
    return {
      ambientIntensity: 0.85,
      ambientColor: "#e0f2fe",
      hemiIntensity: 0.72,
      hemiSky: "#f0f9ff",
      hemiGround: "#082047",
      keyPos: [-1.4, 2.8, 1.9],
      keyIntensity: 1.75,
      keyColor: "#ffffff",
      fillPos: [2.0, 2.1, -1.5],
      fillIntensity: 1.25,
      rimColor: "#38bdf8",
      spotIntensity: 0,
      bgColor: "#061836",
      causticStrength: 0,
    };
  }

  if (timeOfDay === null) {
    const base = MOOD_LIGHT_SPEC[lightingMood];
    return {
      ...base,
      bgColor: MOOD_BG[lightingMood],
      causticStrength: lightingMood === "golden_hour" ? 1 : lightingMood === "studio_overcast" ? 0.35 : 0,
    };
  }

  const clamped = THREE.MathUtils.clamp(timeOfDay, 0, 100);
  let k0 = SUN_KEYSTOPS[0]!;
  let k1 = SUN_KEYSTOPS[SUN_KEYSTOPS.length - 1]!;
  for (let i = 0; i < SUN_KEYSTOPS.length - 1; i++) {
    if (clamped >= SUN_KEYSTOPS[i]!.at && clamped <= SUN_KEYSTOPS[i + 1]!.at) {
      k0 = SUN_KEYSTOPS[i]!;
      k1 = SUN_KEYSTOPS[i + 1]!;
      break;
    }
  }
  const span = Math.max(1, k1.at - k0.at);
  const t = (clamped - k0.at) / span;
  const arc = (clamped / 100) * Math.PI * 0.92;
  const sunX = -2.6 * Math.cos(arc);
  const sunY = 1.25 + Math.sin(arc) * 1.65;
  const sunZ = -2.1 + Math.sin(arc) * 0.35;

  return {
    ambientIntensity: THREE.MathUtils.lerp(k0.spec.ambientIntensity, k1.spec.ambientIntensity, t),
    ambientColor: lerpHex(k0.spec.ambientColor, k1.spec.ambientColor, t),
    hemiIntensity: THREE.MathUtils.lerp(k0.spec.hemiIntensity, k1.spec.hemiIntensity, t),
    hemiSky: lerpHex(k0.spec.hemiSky, k1.spec.hemiSky, t),
    hemiGround: lerpHex(k0.spec.hemiGround, k1.spec.hemiGround, t),
    keyPos: [sunX, sunY, sunZ],
    keyIntensity: THREE.MathUtils.lerp(k0.spec.keyIntensity, k1.spec.keyIntensity, t),
    keyColor: lerpHex(k0.spec.keyColor, k1.spec.keyColor, t),
    fillPos: [
      THREE.MathUtils.lerp(k0.spec.fillPos[0], k1.spec.fillPos[0], t),
      THREE.MathUtils.lerp(k0.spec.fillPos[1], k1.spec.fillPos[1], t),
      THREE.MathUtils.lerp(k0.spec.fillPos[2], k1.spec.fillPos[2], t),
    ],
    fillIntensity: THREE.MathUtils.lerp(k0.spec.fillIntensity, k1.spec.fillIntensity, t),
    rimColor: lerpHex(k0.spec.rimColor, k1.spec.rimColor, t),
    spotIntensity: THREE.MathUtils.lerp(k0.spec.spotIntensity, k1.spec.spotIntensity, t),
    bgColor: lerpHex(k0.bg, k1.bg, t),
    causticStrength: THREE.MathUtils.lerp(k0.caustic, k1.caustic, t),
  };
}

function StudioLighting({
  lightingMood,
  timeOfDay = null,
  isBlueprint = false,
  bgColor,
  desk,
  shadowSize,
  isLowEnd = false,
  reducedMotion,
}: {
  lightingMood: LightingMood;
  timeOfDay?: number | null;
  isBlueprint?: boolean;
  bgColor: string;
  desk: DeskSpec;
  shadowSize: number;
  isLowEnd?: boolean;
  reducedMotion: boolean;
}) {
  const { gl, scene, invalidate } = useThree();
  const deskTopY = desk.heightCm * CM_TO_M;

  const ambientRef = useRef<THREE.AmbientLight>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const keyRef = useRef<THREE.DirectionalLight>(null);
  const fillRef = useRef<THREE.DirectionalLight>(null);
  const spotRef = useRef<THREE.SpotLight>(null);
  const lightingSettledRef = useRef(false);

  useEffect(() => {
    if (!gl || !scene || typeof gl.getActiveCubeFace !== "function") return;
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = new RoomEnvironment();
    const rt = pmrem.fromScene(env, 0.04);
    scene.environment = rt.texture;
    return () => {
      rt.dispose();
      env.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);

  useEffect(() => {
    lightingSettledRef.current = false;
  }, [lightingMood, timeOfDay, isBlueprint, bgColor, isLowEnd, reducedMotion]);

  const lowEndAmbientBoost = isLowEnd ? 1.18 : 1;
  const lowEndKeyBoost = isLowEnd ? 1.1 : 1;

  useFrame((_, delta) => {
    if (lightingSettledRef.current) return;
    const spec = resolveSunLighting(lightingMood, timeOfDay, isBlueprint);
    const targetAmbient = spec.ambientIntensity * lowEndAmbientBoost;
    const targetHemi = spec.hemiIntensity * lowEndAmbientBoost;
    const targetKey = spec.keyIntensity * lowEndKeyBoost;
    const dt = Math.min(delta, 0.05);
    const alpha = reducedMotion ? 1 : 1 - Math.exp(-5.5 * dt);

    _targetColorA.set(spec.ambientColor);
    _targetColorB.set(spec.hemiSky);
    _targetColorC.set(spec.hemiGround);
    _targetColorD.set(spec.keyColor);
    _targetColorE.set(spec.rimColor);
    _targetColorF.set(bgColor);

    if (ambientRef.current) {
      ambientRef.current.intensity = THREE.MathUtils.lerp(
        ambientRef.current.intensity,
        targetAmbient,
        alpha,
      );
      ambientRef.current.color.lerp(_targetColorA, alpha);
    }
    if (hemiRef.current) {
      hemiRef.current.intensity = THREE.MathUtils.lerp(
        hemiRef.current.intensity,
        targetHemi,
        alpha,
      );
      hemiRef.current.color.lerp(_targetColorB, alpha);
      hemiRef.current.groundColor.lerp(_targetColorC, alpha);
    }
    if (keyRef.current) {
      keyRef.current.position.x = THREE.MathUtils.lerp(keyRef.current.position.x, spec.keyPos[0], alpha);
      keyRef.current.position.y = THREE.MathUtils.lerp(keyRef.current.position.y, spec.keyPos[1], alpha);
      keyRef.current.position.z = THREE.MathUtils.lerp(keyRef.current.position.z, spec.keyPos[2], alpha);
      keyRef.current.intensity = THREE.MathUtils.lerp(keyRef.current.intensity, targetKey, alpha);
      keyRef.current.color.lerp(_targetColorD, alpha);
    }
    if (fillRef.current) {
      fillRef.current.position.x = THREE.MathUtils.lerp(fillRef.current.position.x, spec.fillPos[0], alpha);
      fillRef.current.position.y = THREE.MathUtils.lerp(fillRef.current.position.y, spec.fillPos[1], alpha);
      fillRef.current.position.z = THREE.MathUtils.lerp(fillRef.current.position.z, spec.fillPos[2], alpha);
      fillRef.current.intensity = THREE.MathUtils.lerp(fillRef.current.intensity, spec.fillIntensity, alpha);
      fillRef.current.color.lerp(_targetColorE, alpha);
    }
    if (spotRef.current) {
      spotRef.current.intensity = THREE.MathUtils.lerp(spotRef.current.intensity, spec.spotIntensity, alpha);
    }
    if (scene.background instanceof THREE.Color) {
      scene.background.lerp(_targetColorF, alpha);
    }
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.lerp(_targetColorF, alpha);
    }

    if (
      reducedMotion ||
      (keyRef.current &&
        Math.abs(keyRef.current.intensity - targetKey) < 0.005 &&
        Math.abs(keyRef.current.position.x - spec.keyPos[0]) < 0.005 &&
        (!spotRef.current || Math.abs(spotRef.current.intensity - spec.spotIntensity) < 0.005))
    ) {
      lightingSettledRef.current = true;
    } else {
      invalidate();
    }
  });

  const initialSpec = resolveSunLighting(lightingMood, timeOfDay, isBlueprint);

  return (
    <>
      <ambientLight ref={ambientRef} intensity={initialSpec.ambientIntensity * lowEndAmbientBoost} color={initialSpec.ambientColor} />
      <hemisphereLight
        ref={hemiRef}
        args={[initialSpec.hemiSky, initialSpec.hemiGround, initialSpec.hemiIntensity * lowEndAmbientBoost]}
      />
      <directionalLight
        ref={keyRef}
        position={initialSpec.keyPos}
        intensity={initialSpec.keyIntensity * lowEndKeyBoost}
        color={initialSpec.keyColor}
        castShadow
        shadow-mapSize-width={shadowSize}
        shadow-mapSize-height={shadowSize}
        shadow-camera-near={0.2}
        shadow-camera-far={8}
        shadow-camera-left={-2.2}
        shadow-camera-right={2.2}
        shadow-camera-top={2.2}
        shadow-camera-bottom={-2.2}
        shadow-bias={-0.0003}
      />
      <directionalLight
        ref={fillRef}
        position={initialSpec.fillPos}
        intensity={initialSpec.fillIntensity}
        color={initialSpec.rimColor}
      />
      <spotLight
        ref={spotRef}
        position={[desk.xCm * CM_TO_M, deskTopY + 0.85, desk.zCm * CM_TO_M + 0.12]}
        angle={0.58}
        penumbra={0.75}
        intensity={initialSpec.spotIntensity}
        distance={3.5}
        decay={1.8}
        color="#ffc994"
      />
    </>
  );
}

const SKYLINE_BUILDINGS: ReadonlyArray<{ x: number; w: number; h: number }> = [
  { x: -0.35, w: 0.085, h: 0.24 },
  { x: -0.26, w: 0.075, h: 0.31 },
  { x: -0.18, w: 0.08, h: 0.22 },
  { x: -0.09, w: 0.07, h: 0.28 },
  { x: -0.01, w: 0.085, h: 0.34 },
  { x: 0.08, w: 0.075, h: 0.25 },
  { x: 0.17, w: 0.09, h: 0.37 },
  { x: 0.27, w: 0.08, h: 0.29 },
  { x: 0.35, w: 0.085, h: 0.23 },
];

const SKYLINE_WINDOWS: ReadonlyArray<{ x: number; y: number; twinkle: number; color: string }> = [
  { x: -0.365, y: -0.18, twinkle: 0, color: "#ffd584" },
  { x: -0.335, y: -0.23, twinkle: 1.2, color: "#ffbe63" },
  { x: -0.275, y: -0.11, twinkle: 0, color: "#ffd584" },
  { x: -0.245, y: -0.16, twinkle: 2.4, color: "#ffe0a3" },
  { x: -0.26, y: -0.24, twinkle: 0, color: "#ffbe63" },
  { x: -0.17, y: -0.19, twinkle: 0.7, color: "#ffd584" },
  { x: -0.095, y: -0.14, twinkle: 0, color: "#ffe0a3" },
  { x: -0.08, y: -0.22, twinkle: 3.1, color: "#ffbe63" },
  { x: -0.025, y: -0.08, twinkle: 0, color: "#ffd584" },
  { x: 0.005, y: -0.14, twinkle: 1.9, color: "#ffe0a3" },
  { x: -0.01, y: -0.21, twinkle: 0, color: "#ffbe63" },
  { x: 0.075, y: -0.17, twinkle: 0, color: "#ffd584" },
  { x: 0.155, y: -0.05, twinkle: 2.7, color: "#ffe0a3" },
  { x: 0.185, y: -0.11, twinkle: 0, color: "#ffd584" },
  { x: 0.17, y: -0.19, twinkle: 0, color: "#ffbe63" },
  { x: 0.265, y: -0.13, twinkle: 0.4, color: "#ffd584" },
  { x: 0.345, y: -0.19, twinkle: 0, color: "#ffe0a3" },
];

const WINDOW_CLOUDS: ReadonlyArray<{ startX: number; y: number; w: number; h: number; speed: number; baseOpacity: number }> = [
  { startX: -0.22, y: 0.25, w: 0.24, h: 0.075, speed: 0.014, baseOpacity: 0.42 },
  { startX: 0.14, y: 0.18, w: 0.28, h: 0.082, speed: 0.01, baseOpacity: 0.36 },
  { startX: -0.04, y: 0.09, w: 0.21, h: 0.065, speed: 0.017, baseOpacity: 0.32 },
  { startX: 0.29, y: 0.29, w: 0.19, h: 0.058, speed: 0.012, baseOpacity: 0.34 },
];

const GoldenHourWindowScenery = memo(function GoldenHourWindowScenery({
  wallBackZ,
  wallLeftX,
  isBlueprint,
  isToon,
  isLowEnd,
  reducedMotion,
}: {
  wallBackZ: number;
  wallLeftX: number;
  isBlueprint: boolean;
  isToon: boolean;
  isLowEnd: boolean;
  reducedMotion: boolean;
}) {
  const sunsetSkyTex = useMemo(() => getSunsetSkyTexture(), []);
  const sunbeamTex = useMemo(() => getSunbeamTexture(), []);
  const cloudTex = useMemo(() => getCloudPuffTexture(), []);
  const glowTex = useMemo(() => getRgbGlowTexture(), []);

  const hillsGeo = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-0.41, -0.37);
    shape.lineTo(-0.41, -0.14);
    shape.bezierCurveTo(-0.27, -0.06, -0.13, -0.16, 0.01, -0.11);
    shape.bezierCurveTo(0.16, -0.05, 0.29, -0.15, 0.41, -0.09);
    shape.lineTo(0.41, -0.37);
    shape.closePath();
    return new THREE.ShapeGeometry(shape, 18);
  }, []);

  const rooftopGeo = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-0.41, -0.37);
    shape.lineTo(-0.41, -0.28);
    shape.lineTo(-0.35, -0.28);
    shape.lineTo(-0.35, -0.21);
    shape.lineTo(-0.31, -0.21);
    shape.lineTo(-0.31, -0.255);
    shape.lineTo(-0.22, -0.2);
    shape.lineTo(-0.07, -0.3);
    shape.lineTo(0.11, -0.3);
    shape.lineTo(0.24, -0.245);
    shape.lineTo(0.41, -0.315);
    shape.lineTo(0.41, -0.37);
    shape.closePath();
    return new THREE.ShapeGeometry(shape);
  }, []);

  const { fairyWireGeo, fairyBulbPositions } = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.56, 0.462, 0.088),
      new THREE.Vector3(-0.28, 0.365, 0.095),
      new THREE.Vector3(0, 0.452, 0.088),
      new THREE.Vector3(0.28, 0.365, 0.095),
      new THREE.Vector3(0.56, 0.462, 0.088),
    ]);
    const geo = new THREE.TubeGeometry(curve, 36, 0.0022, 6, false);
    const pts: Array<[number, number, number]> = [];
    const bulbCount = 9;
    for (let i = 0; i < bulbCount; i++) {
      const u = 0.07 + (i / (bulbCount - 1)) * 0.86;
      const p = curve.getPoint(u);
      pts.push([p.x, p.y - 0.01, p.z + 0.004]);
    }
    return { fairyWireGeo: geo, fairyBulbPositions: pts };
  }, []);

  const beamDustGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const count = 22;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const u = ((i * 0.6180339) % 1);
      const v = (((i * 0.381966) + 0.17) % 1);
      const w = (((i * 0.754877) + 0.41) % 1);
      positions[i * 3] = -0.96 + u * 0.68 + (v - 0.5) * 0.22;
      positions[i * 3 + 1] = 1.48 - u * 0.96 + (w - 0.5) * 0.18;
      positions[i * 3 + 2] = wallBackZ + 0.14 + u * 0.72 + (v - 0.5) * 0.2;
    }
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return geo;
  }, [wallBackZ]);

  useEffect(() => {
    return () => {
      hillsGeo.dispose();
      rooftopGeo.dispose();
      fairyWireGeo.dispose();
      beamDustGeo.dispose();
    };
  }, [hillsGeo, rooftopGeo, fairyWireGeo, beamDustGeo]);

  const cloudMeshRefs = useRef<Array<THREE.Mesh | null>>([]);
  const twinkleWinRefs = useRef<Array<THREE.MeshBasicMaterial | null>>([]);
  const beaconMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const beaconHaloMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const leftCurtainRef = useRef<THREE.Group>(null);
  const rightCurtainRef = useRef<THREE.Group>(null);
  const fairyHaloMatRefs = useRef<Array<THREE.MeshBasicMaterial | null>>([]);
  const sunbeamMatRefs = useRef<Array<THREE.MeshBasicMaterial | null>>([]);
  const beamDustRef = useRef<THREE.Points>(null);

  useFrame(({ clock }) => {
    if (reducedMotion) return;
    const t = clock.elapsedTime;

    if (!isBlueprint) {
      for (let i = 0; i < WINDOW_CLOUDS.length; i++) {
        const mesh = cloudMeshRefs.current[i];
        const spec = WINDOW_CLOUDS[i]!;
        if (!mesh) continue;
        const span = 0.68;
        const raw = ((spec.startX + 0.34 + t * spec.speed) % span + span) % span;
        const x = raw - 0.34;
        mesh.position.x = x;
        const edgeDist = Math.max(0, 0.34 - Math.abs(x));
        const fade = THREE.MathUtils.smoothstep(edgeDist, 0, 0.12);
        const mat = mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = spec.baseOpacity * fade;
      }

      for (let i = 0; i < SKYLINE_WINDOWS.length; i++) {
        const spec = SKYLINE_WINDOWS[i]!;
        if (spec.twinkle <= 0) continue;
        const mat = twinkleWinRefs.current[i];
        if (mat) {
          mat.opacity = 0.62 + 0.34 * Math.sin(t * 1.4 + spec.twinkle * 2.1);
        }
      }

      const pulse = 0.5 + 0.5 * Math.sin(t * 2.4);
      const beaconStrength = Math.pow(pulse, 2.2);
      if (beaconMatRef.current) {
        beaconMatRef.current.opacity = 0.3 + beaconStrength * 0.7;
      }
      if (beaconHaloMatRef.current) {
        beaconHaloMatRef.current.opacity = 0.12 + beaconStrength * 0.65;
      }

      for (let i = 0; i < fairyBulbPositions.length; i++) {
        const mat = fairyHaloMatRefs.current[i];
        if (mat) {
          mat.opacity = 0.38 + 0.24 * Math.sin(t * 2.1 + i * 1.35);
        }
      }

      for (let i = 0; i < 3; i++) {
        const mat = sunbeamMatRefs.current[i];
        if (mat) {
          const base = isToon ? 0.085 : 0.135;
          mat.opacity = base * (0.86 + 0.14 * Math.sin(t * 0.55 + i * 1.1));
        }
      }

      if (beamDustRef.current) {
        beamDustRef.current.position.y = Math.sin(t * 0.48) * 0.028;
        beamDustRef.current.position.x = Math.cos(t * 0.32) * 0.018;
      }
    }

    if (leftCurtainRef.current) {
      leftCurtainRef.current.rotation.z = Math.sin(t * 0.85) * 0.022;
      leftCurtainRef.current.rotation.x = Math.sin(t * 0.62 + 0.6) * 0.018;
    }
    if (rightCurtainRef.current) {
      rightCurtainRef.current.rotation.z = Math.cos(t * 0.78 + 0.9) * 0.022;
      rightCurtainRef.current.rotation.x = Math.sin(t * 0.58 + 1.4) * 0.016;
    }
  });

  const beamBaseOpacity = isToon ? 0.085 : 0.135;

  return (
    <group>
      {/* Recessed Shadow-Box Window on Back Wall */}
      <group position={[-0.98, 1.44, wallBackZ + 0.008]}>
        {/* 4-sided hollow dark timber outer frame (creates real ~5.5cm parallax depth) */}
        <mesh position={[0, 0.4, 0.032]} castShadow>
          <boxGeometry args={[0.94, 0.06, 0.064]} />
          <meshStandardMaterial color="#3c2a1f" roughness={0.68} />
        </mesh>
        <mesh position={[0, -0.4, 0.032]} castShadow>
          <boxGeometry args={[0.94, 0.06, 0.064]} />
          <meshStandardMaterial color="#3c2a1f" roughness={0.68} />
        </mesh>
        <mesh position={[-0.44, 0, 0.032]} castShadow>
          <boxGeometry args={[0.06, 0.74, 0.064]} />
          <meshStandardMaterial color="#3c2a1f" roughness={0.68} />
        </mesh>
        <mesh position={[0.44, 0, 0.032]} castShadow>
          <boxGeometry args={[0.06, 0.74, 0.064]} />
          <meshStandardMaterial color="#3c2a1f" roughness={0.68} />
        </mesh>

        {isBlueprint ? (
          <group>
            <mesh position={[0, 0, 0.032]} userData={{ skipToon: true, skipOutline: true }}>
              <planeGeometry args={[0.82, 0.74]} />
              <meshBasicMaterial color="#38bdf8" transparent opacity={0.14} depthWrite={false} />
            </mesh>
            {[-0.18, 0.14].map((hx, idx) => (
              <mesh
                key={idx}
                position={[hx, 0.04, 0.036]}
                rotation={[0, 0, Math.PI / 4]}
                userData={{ skipToon: true, skipOutline: true }}
              >
                <planeGeometry args={[0.006, 0.24]} />
                <meshBasicMaterial color="#7dd3fc" transparent opacity={0.38} depthWrite={false} />
              </mesh>
            ))}
          </group>
        ) : (
          <group>
            {/* Layer 1: Sunset twilight sky gradient backdrop */}
            <mesh position={[0, 0, 0.002]} userData={{ skipToon: true, skipOutline: true }}>
              <planeGeometry args={[0.82, 0.74]} />
              <meshBasicMaterial map={sunsetSkyTex} />
            </mesh>

            {/* Layer 2: Low setting sun disc + warm additive glow halo */}
            <mesh position={[-0.1, -0.05, 0.006]} userData={{ skipToon: true, skipOutline: true }}>
              <circleGeometry args={[0.065, 28]} />
              <meshBasicMaterial color="#fff3cf" />
            </mesh>
            <mesh position={[-0.1, -0.05, 0.007]} userData={{ skipToon: true, skipOutline: true }}>
              <planeGeometry args={[0.38, 0.38]} />
              <meshBasicMaterial
                map={glowTex}
                color="#ffaa4c"
                transparent
                opacity={0.56}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </mesh>

            {/* Layer 3: Distant rolling hills / treeline silhouette */}
            <mesh position={[0, 0, 0.011]} geometry={hillsGeo} userData={{ skipToon: true, skipOutline: true }}>
              <meshBasicMaterial color="#4a304e" />
            </mesh>

            {/* Layer 4: Twilight city skyline + warm apartment windows + aviation beacon */}
            <group position={[0, 0, 0.019]}>
              {SKYLINE_BUILDINGS.map((b, idx) => (
                <mesh
                  key={idx}
                  position={[b.x, -0.37 + b.h / 2, 0]}
                  userData={{ skipToon: true, skipOutline: true }}
                >
                  <planeGeometry args={[b.w, b.h]} />
                  <meshBasicMaterial color="#241b35" />
                </mesh>
              ))}
              {/* Tiny rooftop water tank & HVAC silhouette */}
              <mesh position={[-0.01, -0.02, 0]} userData={{ skipToon: true, skipOutline: true }}>
                <planeGeometry args={[0.032, 0.026]} />
                <meshBasicMaterial color="#241b35" />
              </mesh>
              {/* Radio-tower mast + pulsing red aviation beacon */}
              <mesh position={[0.17, 0.065, 0]} userData={{ skipToon: true, skipOutline: true }}>
                <planeGeometry args={[0.005, 0.14]} />
                <meshBasicMaterial color="#241b35" />
              </mesh>
              <mesh position={[0.17, 0.138, 0.002]} userData={{ skipToon: true, skipOutline: true }}>
                <circleGeometry args={[0.0065, 10]} />
                <meshBasicMaterial ref={beaconMatRef} color="#ff3b3b" transparent opacity={0.9} />
              </mesh>
              <mesh position={[0.17, 0.138, 0.003]} userData={{ skipToon: true, skipOutline: true }}>
                <planeGeometry args={[0.055, 0.055]} />
                <meshBasicMaterial
                  ref={beaconHaloMatRef}
                  map={glowTex}
                  color="#ff3b3b"
                  transparent
                  opacity={0.55}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                />
              </mesh>
              {/* Tiny warm-lit apartment windows */}
              {SKYLINE_WINDOWS.map((win, idx) => (
                <mesh
                  key={idx}
                  position={[win.x, win.y, 0.0015]}
                  userData={{ skipToon: true, skipOutline: true }}
                >
                  <planeGeometry args={[0.013, 0.017]} />
                  <meshBasicMaterial
                    ref={(mat) => {
                      twinkleWinRefs.current[idx] = mat;
                    }}
                    color={win.color}
                    transparent
                    opacity={0.88}
                  />
                </mesh>
              ))}
            </group>

            {/* Layer 5: Drifting translucent sunset clouds */}
            {WINDOW_CLOUDS.map((cloud, idx) => (
              <mesh
                key={idx}
                ref={(m) => {
                  cloudMeshRefs.current[idx] = m;
                }}
                position={[cloud.startX, cloud.y, 0.027]}
                userData={{ skipToon: true, skipOutline: true }}
              >
                <planeGeometry args={[cloud.w, cloud.h]} />
                <meshBasicMaterial
                  map={cloudTex}
                  color="#ffd6b0"
                  transparent
                  opacity={cloud.baseOpacity}
                  depthWrite={false}
                />
              </mesh>
            ))}

            {/* Layer 6: Foreground pitched rooftop + chimney silhouette */}
            <mesh position={[0, 0, 0.034]} geometry={rooftopGeo} userData={{ skipToon: true, skipOutline: true }}>
              <meshBasicMaterial color="#15101e" />
            </mesh>

            {/* Layer 7: Subtle warm translucent glass reflection sheen */}
            <mesh position={[0, 0, 0.041]} userData={{ skipToon: true, skipOutline: true }}>
              <planeGeometry args={[0.82, 0.74]} />
              <meshBasicMaterial
                color="#ffe4bd"
                transparent
                opacity={isToon ? 0.04 : 0.065}
                depthWrite={false}
              />
            </mesh>
          </group>
        )}

        {/* Window muntin mullions */}
        <mesh position={[0, 0, 0.048]} castShadow>
          <boxGeometry args={[0.026, 0.74, 0.018]} />
          <meshStandardMaterial color="#3c2a1f" roughness={0.65} />
        </mesh>
        <mesh position={[0, 0, 0.048]} castShadow>
          <boxGeometry args={[0.82, 0.026, 0.018]} />
          <meshStandardMaterial color="#3c2a1f" roughness={0.65} />
        </mesh>

        {/* Gently billowing pleated linen curtains pivoted from the top rod */}
        <group ref={leftCurtainRef} position={[-0.47, 0.45, 0.068]}>
          <mesh position={[-0.055, -0.58, 0.004]} castShadow>
            <boxGeometry args={[0.075, 1.16, 0.038]} />
            <meshStandardMaterial color="#b8896e" roughness={0.92} />
          </mesh>
          <mesh position={[0.005, -0.58, -0.004]} castShadow>
            <boxGeometry args={[0.072, 1.15, 0.034]} />
            <meshStandardMaterial color="#a97b60" roughness={0.94} />
          </mesh>
          <mesh position={[0.06, -0.58, 0.008]} castShadow>
            <boxGeometry args={[0.068, 1.16, 0.036]} />
            <meshStandardMaterial color="#c39579" roughness={0.92} />
          </mesh>
        </group>
        <group ref={rightCurtainRef} position={[0.47, 0.45, 0.068]}>
          <mesh position={[-0.06, -0.58, 0.008]} castShadow>
            <boxGeometry args={[0.068, 1.16, 0.036]} />
            <meshStandardMaterial color="#c39579" roughness={0.92} />
          </mesh>
          <mesh position={[-0.005, -0.58, -0.004]} castShadow>
            <boxGeometry args={[0.072, 1.15, 0.034]} />
            <meshStandardMaterial color="#a97b60" roughness={0.94} />
          </mesh>
          <mesh position={[0.055, -0.58, 0.004]} castShadow>
            <boxGeometry args={[0.075, 1.16, 0.038]} />
            <meshStandardMaterial color="#b8896e" roughness={0.92} />
          </mesh>
        </group>

        {/* Wooden curtain rod with spherical finials */}
        <mesh position={[0, 0.47, 0.072]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.013, 0.013, 1.28, 10]} />
          <meshStandardMaterial color="#4a3325" roughness={0.55} />
        </mesh>
        {[-0.65, 0.65].map((fx, idx) => (
          <mesh key={idx} position={[fx, 0.47, 0.072]}>
            <sphereGeometry args={[0.022, 10, 10]} />
            <meshStandardMaterial color="#5a3f2f" roughness={0.5} />
          </mesh>
        ))}

        {/* Warm fairy-light double swag along the curtain rod */}
        {!isBlueprint && (
          <group>
            <mesh geometry={fairyWireGeo} userData={{ skipToon: true, skipOutline: true }}>
              <meshBasicMaterial color="#2d221c" />
            </mesh>
            {fairyBulbPositions.map((pos, idx) => (
              <group key={idx} position={pos}>
                <mesh userData={{ skipToon: true, skipOutline: true }}>
                  <sphereGeometry args={[0.0085, 8, 8]} />
                  <meshBasicMaterial color="#ffe4a8" />
                </mesh>
                <mesh position={[0, 0, 0.003]} userData={{ skipToon: true, skipOutline: true }}>
                  <planeGeometry args={[0.055, 0.055]} />
                  <meshBasicMaterial
                    ref={(mat) => {
                      fairyHaloMatRefs.current[idx] = mat;
                    }}
                    map={glowTex}
                    color="#ffae42"
                    transparent
                    opacity={0.52}
                    blending={THREE.AdditiveBlending}
                    depthWrite={false}
                  />
                </mesh>
              </group>
            ))}
          </group>
        )}

        {/* Timber sill & tiny potted succulent */}
        <mesh position={[0, -0.43, 0.068]} castShadow>
          <boxGeometry args={[0.98, 0.032, 0.11]} />
          <meshStandardMaterial color="#4e3729" roughness={0.65} />
        </mesh>
        <mesh position={[0.22, -0.38, 0.076]} castShadow>
          <cylinderGeometry args={[0.035, 0.026, 0.07, 10]} />
          <meshStandardMaterial color="#d4845a" roughness={0.7} />
        </mesh>
        <mesh position={[0.22, -0.32, 0.076]}>
          <coneGeometry args={[0.038, 0.07, 6]} />
          <meshStandardMaterial color="#42b883" roughness={0.68} />
        </mesh>
      </group>

      {/* Volumetric Golden Sunbeams + Warm Beam Dust Motes + Floor Sunlight Spill */}
      {!isBlueprint && (
        <group>
          {[
            { pos: [-0.82, 0.94, wallBackZ + 0.44] as [number, number, number], rot: [-0.46, 0.22, 0.28] as [number, number, number], size: [0.56, 1.48] as [number, number] },
            { pos: [-0.58, 0.88, wallBackZ + 0.56] as [number, number, number], rot: [-0.48, 0.12, 0.34] as [number, number, number], size: [0.46, 1.56] as [number, number] },
            { pos: [-0.94, 0.84, wallBackZ + 0.42] as [number, number, number], rot: [-0.42, 0.48, 0.2] as [number, number, number], size: [0.42, 1.38] as [number, number] },
          ].map((beam, idx) => (
            <mesh
              key={idx}
              position={beam.pos}
              rotation={beam.rot}
              userData={{ skipToon: true, skipOutline: true }}
            >
              <planeGeometry args={beam.size} />
              <meshBasicMaterial
                ref={(mat) => {
                  sunbeamMatRefs.current[idx] = mat;
                }}
                map={sunbeamTex}
                color="#ffd494"
                transparent
                opacity={beamBaseOpacity}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                side={THREE.DoubleSide}
              />
            </mesh>
          ))}
          {!isLowEnd && (
            <points ref={beamDustRef} geometry={beamDustGeo}>
              <pointsMaterial
                color="#ffe0a8"
                size={0.013}
                transparent
                opacity={0.42}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </points>
          )}
          <mesh
            position={[-0.86, 0.008, wallBackZ + 0.62]}
            rotation={[-Math.PI / 2, 0, -0.18]}
            userData={{ skipToon: true, skipOutline: true }}
          >
            <planeGeometry args={[0.96, 0.72]} />
            <meshBasicMaterial
              map={glowTex}
              color="#ffd08f"
              transparent
              opacity={0.18}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        </group>
      )}

      {/* Bedside table + upgraded warm glowing fabric lampshade in low-left corner */}
      <group position={[wallLeftX + 0.24, 0, wallBackZ + 0.44]}>
        <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.4, 0.44, 0.34]} />
          <meshStandardMaterial color="#4a3428" roughness={0.72} metalness={0.08} />
        </mesh>
        <mesh position={[0, 0.445, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.42, 0.03, 0.36]} />
          <meshStandardMaterial color="#5a3f31" roughness={0.65} metalness={0.08} />
        </mesh>
        {/* Ceramic lamp base */}
        <mesh position={[0, 0.5, 0]} castShadow>
          <cylinderGeometry args={[0.032, 0.044, 0.085, 14]} />
          <meshStandardMaterial color="#d8c7ad" roughness={0.55} />
        </mesh>
        {/* Brass stem */}
        <mesh position={[0, 0.565, 0]}>
          <cylinderGeometry args={[0.006, 0.006, 0.05, 8]} />
          <meshStandardMaterial color="#c9a467" roughness={0.35} metalness={0.75} />
        </mesh>
        {/* Tapered warm glowing fabric lampshade */}
        <mesh position={[0, 0.63, 0]} castShadow userData={{ skipToon: true }}>
          <cylinderGeometry args={[0.054, 0.092, 0.125, 18, 1, true]} />
          <meshStandardMaterial
            color={isBlueprint ? "#38bdf8" : "#ffe9c7"}
            emissive={isBlueprint ? "#0284c7" : "#ffa84c"}
            emissiveIntensity={isBlueprint ? 0.15 : 0.92}
            roughness={0.85}
            side={THREE.DoubleSide}
          />
        </mesh>
        {!isBlueprint && (
          <mesh position={[0, 0.62, 0]} userData={{ skipToon: true, skipOutline: true }}>
            <sphereGeometry args={[0.022, 10, 10]} />
            <meshBasicMaterial color="#fff4d2" />
          </mesh>
        )}
        {!isLowEnd && !isBlueprint && (
          <pointLight position={[0, 0.64, 0]} intensity={0.95} distance={2.9} color="#ffcb85" />
        )}
      </group>
    </group>
  );
});

const FloatingShelfTrailingVine = memo(function FloatingShelfTrailingVine({
  reducedMotion,
}: {
  reducedMotion: boolean;
}) {
  const strandARef = useRef<THREE.Group>(null);
  const strandBRef = useRef<THREE.Group>(null);
  const strandCRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (reducedMotion) return;
    const t = clock.elapsedTime;
    if (strandARef.current) strandARef.current.rotation.z = Math.sin(t * 1.1) * 0.045;
    if (strandBRef.current) strandBRef.current.rotation.z = Math.sin(t * 0.95 + 1.1) * 0.055;
    if (strandCRef.current) strandCRef.current.rotation.z = Math.cos(t * 1.25 + 0.5) * 0.04;
  });

  return (
    <group position={[-0.41, 0.014, 0.055]}>
      {/* Small terracotta pot */}
      <mesh position={[0, 0.036, 0]} castShadow>
        <cylinderGeometry args={[0.038, 0.028, 0.072, 10]} />
        <meshStandardMaterial color="#c97b52" roughness={0.72} />
      </mesh>
      {/* Lush foliage crown */}
      <mesh position={[0, 0.072, 0.008]}>
        <dodecahedronGeometry args={[0.036, 0]} />
        <meshStandardMaterial color="#3d9970" roughness={0.75} />
      </mesh>
      {/* Strand A (mid-length left-front) */}
      <group ref={strandARef} position={[-0.018, 0.06, 0.032]}>
        {[0, 1, 2, 3, 4].map((idx) => (
          <group key={idx} position={[-0.008 * idx, -0.048 * (idx + 1), 0.012 + idx * 0.004]}>
            <mesh rotation={[0.25, idx * 0.9, (idx % 2 === 0 ? 1 : -1) * 0.55]}>
              <coneGeometry args={[0.016, 0.036, 4]} />
              <meshStandardMaterial color={idx % 2 === 0 ? "#3d9970" : "#52b788"} roughness={0.72} />
            </mesh>
          </group>
        ))}
      </group>
      {/* Strand B (longest center-front) */}
      <group ref={strandBRef} position={[0.008, 0.058, 0.038]}>
        {[0, 1, 2, 3, 4, 5, 6].map((idx) => (
          <group key={idx} position={[0.005 * Math.sin(idx * 0.9), -0.046 * (idx + 1), 0.014 + idx * 0.003]}>
            <mesh rotation={[0.2, idx * 1.1, (idx % 2 === 0 ? -1 : 1) * 0.5]}>
              <coneGeometry args={[0.017, 0.038, 4]} />
              <meshStandardMaterial color={idx % 2 === 0 ? "#52b788" : "#3d9970"} roughness={0.72} />
            </mesh>
          </group>
        ))}
      </group>
      {/* Strand C (short inner-right) */}
      <group ref={strandCRef} position={[0.026, 0.058, 0.028]}>
        {[0, 1, 2, 3].map((idx) => (
          <group key={idx} position={[0.008 * idx, -0.045 * (idx + 1), 0.01]}>
            <mesh rotation={[0.3, idx * 0.8, 0.45]}>
              <coneGeometry args={[0.014, 0.032, 4]} />
              <meshStandardMaterial color="#48a97c" roughness={0.72} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
});

const RoomArchitecture = memo(function RoomArchitecture({
  desk,
  roomTheme,
  timeOfDay = null,
  biasGlowColor,
  renderStyle,
  isLowEnd,
  reducedMotion,
}: {
  desk: DeskSpec;
  roomTheme: RoomThemeSpec;
  timeOfDay?: number | null;
  biasGlowColor: string;
  renderStyle: RenderStyle;
  isLowEnd: boolean;
  reducedMotion: boolean;
}) {
  const wallBackZ = -(desk.depthCm * CM_TO_M) / 2 - 0.55;
  const wallLeftX = -(desk.widthCm * CM_TO_M) / 2 - 0.72;
  const wallH = 2.8;
  const wallLen = 8;
  const roomRootRef = useRef<THREE.Group>(null);
  const propsGroupRef = useRef<THREE.Group>(null);
  useLayoutEffect(() => {
    roomRootRef.current?.traverse((obj) => {
      if (
        obj instanceof THREE.Mesh ||
        obj instanceof THREE.Line ||
        obj instanceof THREE.Sprite ||
        obj instanceof THREE.GridHelper
      ) {
        obj.raycast = NOOP_RAYCAST;
      }
    });
  }, [roomTheme.mood, renderStyle]);
  const leafARef = useRef<THREE.Mesh>(null);
  const leafBRef = useRef<THREE.Mesh>(null);
  const causticsGroupRef = useRef<THREE.Group>(null);
  const washLightRef = useRef<THREE.PointLight>(null);
  const biasLightRef = useRef<THREE.PointLight>(null);
  const glowSettledRef = useRef(false);
  const isToon = renderStyle === "toon";
  const isBlueprint = renderStyle === "blueprint";
  const effectiveWallColor = isBlueprint ? "#082047" : roomTheme.wallColor;
  const effectiveFloorColor = isBlueprint ? "#061836" : roomTheme.floorColor;
  const causticStrength = useMemo(
    () => (isBlueprint ? 0 : resolveSunLighting(roomTheme.mood, timeOfDay, false).causticStrength),
    [isBlueprint, roomTheme.mood, timeOfDay],
  );

  const toonFloorMap = useMemo(() => {
    if (isBlueprint) return getToonHalftoneTexture("#061836", "rgba(56, 189, 248, 0.16)");
    if (isToon) return getToonHalftoneTexture(effectiveFloorColor, "rgba(8, 12, 20, 0.36)");
    return null;
  }, [isBlueprint, isToon, effectiveFloorColor]);
  const toonWallMap = useMemo(() => {
    if (isBlueprint) return getToonHalftoneTexture("#082047", "rgba(56, 189, 248, 0.12)");
    if (isToon) return getToonHalftoneTexture(effectiveWallColor, "rgba(8, 12, 20, 0.32)");
    return null;
  }, [isBlueprint, isToon, effectiveWallColor]);
  const rugMap = useMemo(() => {
    if (roomTheme.mood === "golden_hour") {
      return getPatternedRugTexture("#543123", "#6a4030", "#7d513e");
    }
    if (roomTheme.mood === "studio_overcast") {
      return getPatternedRugTexture("#363e4d", "#444d5f", "#535d70");
    }
    return getPatternedRugTexture("#1b202b", "#242a38", "#303849");
  }, [roomTheme.mood]);
  const wallTex = useMemo(
    () => (!isToon ? getArchitecturalWallTexture(roomTheme.wallColor) : null),
    [isToon, roomTheme.wallColor],
  );
  const pegTex = useMemo(() => getPegboardTexture("#1f2530"), []);

  useLayoutEffect(() => {
    applyRenderStyleToGroup(propsGroupRef.current, renderStyle);
  }, [renderStyle, roomTheme.mood]);

  useEffect(() => {
    glowSettledRef.current = false;
  }, [biasGlowColor, roomTheme.accentColor, reducedMotion]);

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime;
    if (!reducedMotion) {
      if (leafARef.current) {
        leafARef.current.rotation.z = 0.25 + Math.sin(t * 1.15) * 0.045;
      }
      if (leafBRef.current) {
        leafBRef.current.rotation.z = 0.48 + Math.cos(t * 0.95 + 0.8) * 0.04;
      }
      if (causticsGroupRef.current && roomTheme.mood === "golden_hour") {
        causticsGroupRef.current.position.x = 0.45 + Math.sin(t * 0.35) * 0.04;
      }
    }

    if (glowSettledRef.current) return;
    const dt = Math.min(delta, 0.05);
    const alpha = reducedMotion ? 1 : 1 - Math.exp(-5 * dt);
    _targetColorA.set(roomTheme.accentColor);
    _targetColorB.set(biasGlowColor);

    if (washLightRef.current) {
      washLightRef.current.color.lerp(_targetColorA, alpha);
    }
    if (biasLightRef.current) {
      biasLightRef.current.color.lerp(_targetColorB, alpha);
    }

    if (
      reducedMotion ||
      (biasLightRef.current &&
        Math.abs(biasLightRef.current.color.r - _targetColorB.r) < 0.004 &&
        Math.abs(biasLightRef.current.color.g - _targetColorB.g) < 0.004 &&
        Math.abs(biasLightRef.current.color.b - _targetColorB.b) < 0.004)
    ) {
      glowSettledRef.current = true;
    }
  });

  return (
    <group ref={roomRootRef}>
      <mesh position={[0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[18, 18]} />
        {isLowEnd || isToon || isBlueprint ? (
          <meshStandardMaterial
            color={isToon || isBlueprint ? "#ffffff" : effectiveFloorColor}
            map={toonFloorMap}
            roughness={isToon || isBlueprint ? 0.92 : 0.6}
            metalness={isToon || isBlueprint ? 0.04 : 0.1}
          />
        ) : (
          <meshPhysicalMaterial
            color={isToon || isBlueprint ? "#ffffff" : effectiveFloorColor}
            map={toonFloorMap}
            roughness={isToon || isBlueprint ? 0.92 : 0.55}
            metalness={isToon || isBlueprint ? 0.04 : 0.12}
            clearcoat={isToon || isBlueprint ? 0 : 0.25}
            clearcoatRoughness={0.45}
          />
        )}
      </mesh>
      <gridHelper
        visible={isToon || isBlueprint}
        args={[
          4.8,
          24,
          isBlueprint ? "#38bdf8" : roomTheme.mood === "studio_overcast" ? "#b6c0ce" : "#283244",
          isBlueprint ? "#133b76" : roomTheme.mood === "studio_overcast" ? "#cfd7e2" : "#181e29",
        ]}
        position={[0, 0.001, 0]}
      />
      <mesh position={[0, wallH / 2, wallBackZ]} receiveShadow>
        <planeGeometry args={[wallLen, wallH]} />
        {isLowEnd || isToon || isBlueprint ? (
          <meshStandardMaterial
            color={isToon || isBlueprint ? "#ffffff" : effectiveWallColor}
            map={toonWallMap ?? wallTex}
            roughness={isToon || isBlueprint ? 0.92 : 0.56}
            metalness={isToon || isBlueprint ? 0.02 : 0.04}
          />
        ) : (
          <meshPhysicalMaterial
            color={isToon || isBlueprint ? "#ffffff" : effectiveWallColor}
            map={toonWallMap ?? wallTex}
            roughness={isToon || isBlueprint ? 0.92 : 0.56}
            metalness={isToon || isBlueprint ? 0.02 : 0.04}
            clearcoat={isToon || isBlueprint ? 0 : 0.05}
            clearcoatRoughness={0.78}
            reflectivity={0.28}
          />
        )}
      </mesh>
      {causticStrength > 0.05 && (
        <group
          ref={causticsGroupRef}
          position={[0.45, 1.32, wallBackZ + 0.008]}
          rotation={[0, 0, -0.34 + (timeOfDay !== null ? (timeOfDay - 72) * 0.005 : 0)]}
        >
          {[-0.36, 0, 0.36].map((offsetX, i) => (
            <mesh key={i} position={[offsetX, 0, 0]}>
              <planeGeometry args={[0.12, 1.35]} />
              <meshBasicMaterial
                color="#ffd59e"
                transparent
                opacity={(isToon ? 0.02 : 0.038) * causticStrength}
                depthWrite={false}
              />
            </mesh>
          ))}
        </group>
      )}
      <mesh position={[0, 0.035, wallBackZ + 0.006]} receiveShadow>
        <boxGeometry args={[wallLen, 0.07, 0.012]} />
        <meshStandardMaterial color="#141820" roughness={0.35} metalness={0.5} />
      </mesh>
      <mesh position={[wallLeftX, wallH / 2, 0]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[wallLen, wallH]} />
        {isLowEnd || isToon || isBlueprint ? (
          <meshStandardMaterial
            color={isToon || isBlueprint ? "#ffffff" : effectiveWallColor}
            map={toonWallMap ?? wallTex}
            roughness={isToon || isBlueprint ? 0.92 : 0.56}
            metalness={isToon || isBlueprint ? 0.02 : 0.04}
          />
        ) : (
          <meshPhysicalMaterial
            color={isToon || isBlueprint ? "#ffffff" : effectiveWallColor}
            map={toonWallMap ?? wallTex}
            roughness={isToon || isBlueprint ? 0.92 : 0.56}
            metalness={isToon || isBlueprint ? 0.02 : 0.04}
            clearcoat={isToon || isBlueprint ? 0 : 0.05}
            clearcoatRoughness={0.78}
            reflectivity={0.28}
          />
        )}
      </mesh>
      <mesh position={[wallLeftX + 0.006, 0.035, 0]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
        <boxGeometry args={[wallLen, 0.07, 0.012]} />
        <meshStandardMaterial color="#141820" roughness={0.35} metalness={0.5} />
      </mesh>
      <mesh visible={isToon} position={[wallLeftX + 0.008, wallH / 2, wallBackZ + 0.008]}>
        <boxGeometry args={[0.014, wallH, 0.014]} />
        <meshBasicMaterial color="#090b10" />
      </mesh>
      {/* Procedural Room Props (Area Rug, Back-Wall Shelf + Planter/Books, Pegboard, Framed Prints) */}
      <group ref={propsGroupRef}>
        {/* Under-Desk Woven Patterned Area Rug */}
        <mesh position={[0.08, 0.0025, 0.24]} receiveShadow>
          <boxGeometry args={[2.35, 0.005, 1.72]} />
          <meshStandardMaterial
            color={roomTheme.mood === "golden_hour" ? "#543225" : roomTheme.mood === "studio_overcast" ? "#323947" : "#151a24"}
            roughness={0.94}
            metalness={0.02}
          />
        </mesh>
        <mesh position={[0.08, 0.0055, 0.24]} receiveShadow>
          <boxGeometry args={[2.22, 0.002, 1.58]} />
          <meshStandardMaterial
            map={rugMap}
            color="#ffffff"
            roughness={0.95}
            metalness={0.02}
          />
        </mesh>

        {/* Cozy Bedroom In-Frame Back-Wall Window Diorama, Sunbeams, Curtains, Fairy Lights & Bedside Lamp */}
        {roomTheme.mood === "golden_hour" && (
          <GoldenHourWindowScenery
            wallBackZ={wallBackZ}
            wallLeftX={wallLeftX}
            isBlueprint={isBlueprint}
            isToon={isToon}
            isLowEnd={isLowEnd}
            reducedMotion={reducedMotion}
          />
        )}

        {/* Right Back-Wall Warm Framed Art (matte paper so it never blooms) */}
        <group position={[1.04, 1.42, wallBackZ + 0.018]}>
          <mesh castShadow userData={{ skipOutline: true }}>
            <boxGeometry args={[0.44, 0.54, 0.022]} />
            <meshStandardMaterial color="#181c24" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0, 0.013]} userData={{ skipOutline: true }}>
            <planeGeometry args={[0.37, 0.47]} />
            <meshStandardMaterial color="#c7c1b4" roughness={0.97} />
          </mesh>
          <mesh position={[0, 0.05, 0.016]} userData={{ skipOutline: true }}>
            <circleGeometry args={[0.09, 24]} />
            <meshStandardMaterial color="#d98236" roughness={0.7} />
          </mesh>
          <mesh position={[0, -0.1, 0.016]} userData={{ skipOutline: true }}>
            <planeGeometry args={[0.24, 0.09]} />
            <meshStandardMaterial color="#2a3548" roughness={0.75} />
          </mesh>
        </group>

        {/* Back-Wall Floating Shelf + Books + Geometric Planter */}
        <group position={[0.24, 1.46, wallBackZ + 0.11]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.92, 0.028, 0.2]} />
            <meshStandardMaterial color="#3c2a1e" roughness={0.68} />
          </mesh>
          {/* 3 Leaning Books */}
          <mesh position={[-0.3, 0.11, 0]} castShadow>
            <boxGeometry args={[0.04, 0.19, 0.14]} />
            <meshStandardMaterial color="#d98236" roughness={0.7} />
          </mesh>
          <mesh position={[-0.25, 0.1, 0]} castShadow>
            <boxGeometry args={[0.036, 0.17, 0.14]} />
            <meshStandardMaterial color="#3f6e8c" roughness={0.7} />
          </mesh>
          <mesh position={[-0.19, 0.095, 0]} rotation={[0, 0, -0.18]} castShadow>
            <boxGeometry args={[0.034, 0.16, 0.13]} />
            <meshStandardMaterial color="#4e9b78" roughness={0.7} />
          </mesh>
          {/* Geometric Planter */}
          <group position={[0.28, 0.065, 0]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.055, 0.042, 0.1, 8]} />
              <meshStandardMaterial color="#c4ccd6" roughness={0.65} />
            </mesh>
            <mesh ref={leafARef} position={[0, 0.085, 0]} rotation={[0.2, 0.4, 0.25]} castShadow>
              <coneGeometry args={[0.045, 0.11, 5]} />
              <meshStandardMaterial color="#42b883" roughness={0.65} />
            </mesh>
            <mesh ref={leafBRef} position={[-0.03, 0.075, 0.015]} rotation={[-0.25, 0, 0.48]} castShadow>
              <coneGeometry args={[0.035, 0.09, 5]} />
              <meshStandardMaterial color="#5ec79a" roughness={0.65} />
            </mesh>
          </group>
          {/* Trailing hanging vine cascading off the left edge toward the cozy window */}
          {roomTheme.mood === "golden_hour" && (
            <FloatingShelfTrailingVine reducedMotion={reducedMotion} />
          )}
        </group>

        {/* Back-Wall Perforated Steel Pegboard (hidden in golden_hour where cozy window sits) */}
        {roomTheme.mood !== "golden_hour" && (
          <group position={[-0.78, 1.24, wallBackZ + 0.02]}>
            <mesh castShadow receiveShadow>
              <boxGeometry args={[0.52, 0.4, 0.018]} />
              <meshStandardMaterial map={pegTex} color="#ffffff" roughness={0.55} metalness={0.35} />
            </mesh>
            <mesh position={[-0.1, 0.07, 0.042]} castShadow>
              <boxGeometry args={[0.18, 0.018, 0.07]} />
              <meshStandardMaterial color="#2c3442" roughness={0.45} metalness={0.5} />
            </mesh>
            <mesh position={[0.12, -0.06, 0.042]} castShadow>
              <boxGeometry args={[0.14, 0.018, 0.07]} />
              <meshStandardMaterial color="#475569" roughness={0.45} metalness={0.5} />
            </mesh>
            {/* Hanging accessory peg hooks */}
            {[-0.16, 0.04, 0.14].map((hx, idx) => (
              <mesh key={idx} position={[hx, -0.02, 0.02]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.004, 0.004, 0.03, 8]} />
                <meshStandardMaterial color="#8b95a5" metalness={0.8} roughness={0.3} />
              </mesh>
            ))}
          </group>
        )}

        {/* Left-Wall Framed Minimal Geometric Prints (matte soft stone so they don't bloom) */}
        {[
          { z: -0.32, accent: "#d98236" },
          { z: 0.24, accent: "#475569" },
        ].map((frame, i) => (
          <group key={i} position={[wallLeftX + 0.016, 1.4, frame.z]} rotation={[0, Math.PI / 2, 0]}>
            <mesh castShadow userData={{ skipOutline: true }}>
              <boxGeometry args={[0.38, 0.48, 0.02]} />
              <meshStandardMaterial color="#12161e" roughness={0.5} />
            </mesh>
            <mesh position={[0, 0, 0.012]} userData={{ skipOutline: true }}>
              <planeGeometry args={[0.32, 0.42]} />
              <meshStandardMaterial color="#c7c1b4" roughness={0.97} />
            </mesh>
            <mesh position={[0, 0.04, 0.015]} userData={{ skipOutline: true }}>
              <circleGeometry args={[0.075, 24]} />
              <meshStandardMaterial color={frame.accent} roughness={0.65} />
            </mesh>
            <mesh position={[0, -0.1, 0.015]} userData={{ skipOutline: true }}>
              <planeGeometry args={[0.18, 0.022]} />
              <meshStandardMaterial color="#1d2330" roughness={0.7} />
            </mesh>
          </group>
        ))}
      </group>
      {!isLowEnd && (
        <>
          {/* Subtle Architectural Wall Accent Wash */}
          <pointLight
            ref={washLightRef}
            position={[wallLeftX + 0.35, 1.3, wallBackZ + 0.35]}
            color={roomTheme.accentColor}
            intensity={0.85}
            distance={4.2}
            decay={2}
          />
          {/* Screen-to-Wall Bias Glow */}
          <pointLight
            ref={biasLightRef}
            position={[desk.xCm * CM_TO_M, desk.heightCm * CM_TO_M + 0.36, wallBackZ + 0.26]}
            color={biasGlowColor}
            intensity={2.15}
            distance={3.6}
            decay={1.8}
          />
        </>
      )}
    </group>
  );
});

const TRAIL_COUNT = 18;
const SPARK_ANGLES = Array.from({ length: 10 }, (_, i) => (i / 10) * Math.PI * 2);
const PUFF_OFFSETS: ReadonlyArray<readonly [number, number, number, number]> = [
  [0, 0.04, 0, 1.0],
  [0.08, 0.03, 0.04, 0.78],
  [-0.08, 0.03, -0.03, 0.82],
  [0.04, 0.06, -0.07, 0.72],
  [-0.05, 0.05, 0.07, 0.74],
];

function DragPositionSync({
  itemGroupsRef,
  deskGroupRef,
  dragLiveRef,
  deskDragFinalRef,
  draggingTargetRef,
  resizeLiveRef,
  reducedMotion,
}: {
  itemGroupsRef: { current: Map<string, THREE.Group> };
  deskGroupRef: { current: THREE.Group | null };
  dragLiveRef: { current: Map<string, { xCm: number; zCm: number }> | null };
  deskDragFinalRef: { current: { xCm: number; zCm: number } | null };
  draggingTargetRef: { current: string | null };
  resizeLiveRef: {
    current: { targetId: string; widthCm: number; depthCm: number; origW: number; origD: number } | null;
  };
  reducedMotion: boolean;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const skipTilt = reducedMotion;
  const physicsRef = useRef<{
    activeId: string | null;
    prevX: number;
    prevZ: number;
    velX: number;
    velZ: number;
    lift: number;
    tiltX: number;
    tiltZ: number;
  }>({ activeId: null, prevX: 0, prevZ: 0, velX: 0, velZ: 0, lift: 0, tiltX: 0, tiltZ: 0 });

  useFrame((_, delta) => {
    const target = draggingTargetRef.current;
    const phys = physicsRef.current;
    const dt = Math.min(delta, 0.05);

    if (!target) {
      if (phys.activeId) {
        const g = itemGroupsRef.current.get(phys.activeId);
        if (g) {
          const k = Math.min(1, dt * 16);
          const nextLift = THREE.MathUtils.lerp(phys.lift, 0, k);
          g.position.y += nextLift - phys.lift;
          phys.lift = nextLift;
          phys.tiltX = THREE.MathUtils.lerp(phys.tiltX, 0, k);
          phys.tiltZ = THREE.MathUtils.lerp(phys.tiltZ, 0, k);
          g.rotation.x = phys.tiltX;
          g.rotation.z = phys.tiltZ;
          if (Math.abs(phys.lift) < 0.0005 && Math.abs(phys.tiltX) < 0.001 && Math.abs(phys.tiltZ) < 0.001) {
            g.position.y -= phys.lift;
            g.rotation.x = 0;
            g.rotation.z = 0;
            phys.activeId = null;
            phys.lift = 0;
            phys.tiltX = 0;
            phys.tiltZ = 0;
            phys.velX = 0;
            phys.velZ = 0;
          }
        } else {
          phys.activeId = null;
          phys.lift = 0;
        }
        if (phys.activeId) invalidate();
      }
      return;
    }
    if (target === "__resize__") {
      const rl = resizeLiveRef.current;
      if (!rl) return;
      const sx = rl.widthCm / rl.origW;
      const sz = rl.depthCm / rl.origD;
      if (rl.targetId === "__desk__") {
        deskGroupRef.current?.scale.set(sx, 1, sz);
      } else {
        itemGroupsRef.current.get(rl.targetId)?.scale.set(sx, 1, sz);
      }
      return;
    }
    if (target === "__desk__") {
      const f = deskDragFinalRef.current;
      const g = deskGroupRef.current;
      if (f && g) g.position.set(f.xCm * CM_TO_M, 0, f.zCm * CM_TO_M);
      return;
    }
    const finals = dragLiveRef.current;
    if (!finals) return;
    for (const [id, pos] of finals) {
      const g = itemGroupsRef.current.get(id);
      if (g) {
        g.position.x = pos.xCm * CM_TO_M;
        g.position.z = pos.zCm * CM_TO_M;
        if (id === target && !skipTilt) {
          if (phys.activeId !== id) {
            phys.activeId = id;
            phys.prevX = pos.xCm;
            phys.prevZ = pos.zCm;
            phys.velX = 0;
            phys.velZ = 0;
            phys.lift = 0;
            phys.tiltX = 0;
            phys.tiltZ = 0;
          }
          const dx = pos.xCm - phys.prevX;
          const dz = pos.zCm - phys.prevZ;
          phys.prevX = pos.xCm;
          phys.prevZ = pos.zCm;
          const invDt = 1 / Math.max(dt, 0.008);
          const velDecay = Math.exp(-10 * dt);
          phys.velX = phys.velX * velDecay + dx * invDt * (1 - velDecay);
          phys.velZ = phys.velZ * velDecay + dz * invDt * (1 - velDecay);
          const k = Math.min(1, dt * 14);
          const nextLift = THREE.MathUtils.lerp(phys.lift, 0.022, k);
          g.position.y += nextLift - phys.lift;
          phys.lift = nextLift;
          const targetTiltX = THREE.MathUtils.clamp(phys.velZ * 0.0032, -0.16, 0.16);
          const targetTiltZ = THREE.MathUtils.clamp(-phys.velX * 0.0032, -0.16, 0.16);
          phys.tiltX = THREE.MathUtils.lerp(phys.tiltX, targetTiltX, k);
          phys.tiltZ = THREE.MathUtils.lerp(phys.tiltZ, targetTiltZ, k);
          g.rotation.x = phys.tiltX;
          g.rotation.z = phys.tiltZ;
        }
      }
    }
  });
  return null;
}

function SnapGuideLines({
  desk,
  snapGuidesRef,
}: {
  desk: DeskSpec;
  snapGuidesRef: { current: { xCm: number | null; zCm: number | null } };
}) {
  const xLineRef = useRef<THREE.Mesh>(null);
  const zLineRef = useRef<THREE.Mesh>(null);
  const y = desk.heightCm * CM_TO_M + 0.004;
  const w = desk.widthCm * CM_TO_M + 0.16;
  const d = desk.depthCm * CM_TO_M + 0.16;

  useFrame(() => {
    const guides = snapGuidesRef.current;
    if (xLineRef.current) {
      if (guides.xCm !== null) {
        xLineRef.current.visible = true;
        xLineRef.current.position.set(guides.xCm * CM_TO_M, y, 0);
      } else {
        xLineRef.current.visible = false;
      }
    }
    if (zLineRef.current) {
      if (guides.zCm !== null) {
        zLineRef.current.visible = true;
        zLineRef.current.position.set(0, y, guides.zCm * CM_TO_M);
      } else {
        zLineRef.current.visible = false;
      }
    }
  });

  return (
    <group>
      <mesh ref={xLineRef} visible={false} raycast={NOOP_RAYCAST} userData={{ skipToon: true }}>
        <boxGeometry args={[0.0035, 0.001, d]} />
        <meshBasicMaterial color="#5ec79a" transparent opacity={0.85} depthWrite={false} />
      </mesh>
      <mesh ref={zLineRef} visible={false} raycast={NOOP_RAYCAST} userData={{ skipToon: true }}>
        <boxGeometry args={[w, 0.001, 0.0035]} />
        <meshBasicMaterial color="#5ec79a" transparent opacity={0.85} depthWrite={false} />
      </mesh>
    </group>
  );
}

function LiteModeSync({
  liteMode,
  isLowEnd,
  isMobileOptimized,
  renderStyle,
}: {
  liteMode: boolean;
  isLowEnd: boolean;
  isMobileOptimized: boolean;
  renderStyle: RenderStyle;
}) {
  const { gl, scene, setDpr } = useThree();
  useEffect(() => {
    const deviceDpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    const nextDpr = liteMode
      ? Math.min(deviceDpr, 1.25)
      : isLowEnd
        ? Math.min(deviceDpr, 1.5)
        : Math.min(deviceDpr, isMobileOptimized ? 1.35 : 1.75);
    setDpr(nextDpr);
    gl.setPixelRatio(nextDpr);
    gl.shadowMap.enabled = !liteMode;
    if (!liteMode) gl.shadowMap.needsUpdate = true;
    gl.toneMapping =
      isLowEnd && renderStyle === "studio"
        ? THREE.ACESFilmicToneMapping
        : THREE.NoToneMapping;
    gl.toneMappingExposure = isLowEnd
      ? renderStyle === "studio"
        ? 1.18
        : renderStyle === "blueprint"
          ? 1.06
          : 1.05
      : renderStyle === "toon"
        ? 1
        : 1.12;
    scene.environmentIntensity =
      renderStyle === "studio"
        ? isLowEnd
          ? 1.28
          : 1.18
        : isLowEnd
          ? 0.82
          : 0.72;
  }, [gl, scene, setDpr, liteMode, isLowEnd, isMobileOptimized, renderStyle]);
  return null;
}

function DragTrailAndSparks({
  draggedItem,
  draggedItemId,
  itemGroupsRef,
  deskHeightCm,
  snapBurst,
  puffBurst,
  renderStyle,
  reducedMotion,
}: {
  draggedItem: DeskItem | null;
  draggedItemId: string | null;
  itemGroupsRef: { current: Map<string, THREE.Group> };
  deskHeightCm: number;
  snapBurst: SnapBurstSpec | null;
  puffBurst: SnapBurstSpec | null;
  renderStyle: RenderStyle;
  reducedMotion: boolean;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const lineRef = useRef<THREE.Line>(null);
  const trailPtsRef = useRef<Float32Array>(new Float32Array(TRAIL_COUNT * 3));
  const trailPtsBRef = useRef<Float32Array>(new Float32Array(TRAIL_COUNT * 3));
  const trailActiveRef = useRef(false);
  const trailOpacityRef = useRef(0);

  const lineObj = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(trailPtsRef.current, 3));
    const mat = new THREE.LineBasicMaterial({
      color: "#7dd3fc",
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    return new THREE.Line(geo, mat);
  }, []);

  const lineObjB = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(trailPtsBRef.current, 3));
    const mat = new THREE.LineBasicMaterial({
      color: "#090b10",
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    return new THREE.Line(geo, mat);
  }, []);

  useEffect(() => {
    return () => {
      lineObj.geometry.dispose();
      (lineObj.material as THREE.Material).dispose();
      lineObjB.geometry.dispose();
      (lineObjB.material as THREE.Material).dispose();
    };
  }, [lineObj, lineObjB]);

  const sparkGroupRef = useRef<THREE.Group>(null);
  const sparkProgressRef = useRef(1);
  const puffGroupRef = useRef<THREE.Group>(null);
  const puffProgressRef = useRef(1);

  useEffect(() => {
    if (!snapBurst || reducedMotion) return;
    sparkProgressRef.current = 0;
    invalidate();
  }, [snapBurst, reducedMotion, invalidate]);

  useEffect(() => {
    if (!puffBurst || reducedMotion) return;
    puffProgressRef.current = 0;
    invalidate();
  }, [puffBurst, reducedMotion, invalidate]);

  useLayoutEffect(() => {
    if (puffGroupRef.current) {
      applyRenderStyleToGroup(puffGroupRef.current, renderStyle);
    }
  }, [renderStyle]);

  useFrame((_, delta) => {
    if (draggedItem && draggedItemId) {
      const grp = itemGroupsRef.current.get(draggedItemId);
      const x = grp ? grp.position.x : draggedItem.xCm * CM_TO_M;
      const z = grp ? grp.position.z : draggedItem.zCm * CM_TO_M;
      const y =
        draggedItem.kind === "drawer_unit" && draggedItem.drawerStyle === "under_tray"
          ? Math.max(0.05, (deskHeightCm - 3.2 - draggedItem.heightCm * 0.5) * CM_TO_M)
          : (draggedItem.placement === "under_desk" ? 2 : deskHeightCm + 2.2) * CM_TO_M;
      const arr = trailPtsRef.current;
      const arrB = trailPtsBRef.current;
      let pushed = false;
      if (!trailActiveRef.current) {
        for (let i = 0; i < TRAIL_COUNT; i++) {
          arr[i * 3] = x;
          arr[i * 3 + 1] = y;
          arr[i * 3 + 2] = z;
          arrB[i * 3] = x + 0.025;
          arrB[i * 3 + 1] = y + 0.015;
          arrB[i * 3 + 2] = z + 0.025;
        }
        trailActiveRef.current = true;
        pushed = true;
      } else if (
        Math.abs(arr[0]! - x) > 0.0015 ||
        Math.abs(arr[1]! - y) > 0.0015 ||
        Math.abs(arr[2]! - z) > 0.0015
      ) {
        for (let i = TRAIL_COUNT - 1; i > 0; i--) {
          arr[i * 3] = arr[(i - 1) * 3]!;
          arr[i * 3 + 1] = arr[(i - 1) * 3 + 1]!;
          arr[i * 3 + 2] = arr[(i - 1) * 3 + 2]!;
          arrB[i * 3] = arrB[(i - 1) * 3]!;
          arrB[i * 3 + 1] = arrB[(i - 1) * 3 + 1]!;
          arrB[i * 3 + 2] = arrB[(i - 1) * 3 + 2]!;
        }
        arr[0] = x;
        arr[1] = y;
        arr[2] = z;
        arrB[0] = x + 0.025;
        arrB[1] = y + 0.015;
        arrB[2] = z + 0.025;
        pushed = true;
      }
      if (pushed) {
        lineObj.geometry.attributes.position!.needsUpdate = true;
        lineObjB.geometry.attributes.position!.needsUpdate = true;
      }
      trailOpacityRef.current = 0.94;
    }

    let needsNextFrame = false;

    if (!reducedMotion && trailOpacityRef.current > 0.01) {
      if (!draggedItem) {
        trailOpacityRef.current = THREE.MathUtils.damp(trailOpacityRef.current, 0, 9, delta);
        if (trailOpacityRef.current < 0.02) {
          trailOpacityRef.current = 0;
          trailActiveRef.current = false;
        } else {
          needsNextFrame = true;
        }
      }
      const mat = lineObj.material as THREE.LineBasicMaterial;
      mat.opacity = trailOpacityRef.current;
      const matB = lineObjB.material as THREE.LineBasicMaterial;
      matB.opacity = renderStyle === "toon" ? trailOpacityRef.current * 0.85 : 0;
    }

    const sg = sparkGroupRef.current;
    if (sg && sparkProgressRef.current < 1) {
      sparkProgressRef.current = Math.min(1, sparkProgressRef.current + Math.min(delta, 0.05) * 2.4);
      const t = sparkProgressRef.current;
      const ease = 1 - Math.pow(1 - t, 3);
      const scale = Math.max(0.001, (1 - t) * 1.15);
      for (let i = 0; i < sg.children.length; i++) {
        const child = sg.children[i]!;
        const ang = SPARK_ANGLES[i] ?? 0;
        const r = 0.04 + ease * 0.28;
        child.position.set(Math.cos(ang) * r, 0.02 + Math.sin(t * Math.PI) * 0.09, Math.sin(ang) * r);
        child.scale.setScalar(scale);
        child.visible = t < 0.98;
      }
      needsNextFrame = true;
    } else if (sg) {
      for (let i = 0; i < sg.children.length; i++) {
        sg.children[i]!.visible = false;
      }
    }

    const pg = puffGroupRef.current;
    if (pg && puffProgressRef.current < 1) {
      puffProgressRef.current = Math.min(1, puffProgressRef.current + Math.min(delta, 0.05) * 2.6);
      const t = puffProgressRef.current;
      const ease = 1 - Math.pow(1 - t, 3);
      const puffScale = t < 0.3 ? (t / 0.3) * 1.15 : Math.max(0.001, (1 - (t - 0.3) / 0.7) * 1.15);
      for (let i = 0; i < pg.children.length; i++) {
        const child = pg.children[i]!;
        const off = PUFF_OFFSETS[i];
        if (!off) continue;
        child.position.set(off[0] * (0.5 + ease * 1.6), off[1] + ease * 0.08, off[2] * (0.5 + ease * 1.6));
        child.scale.setScalar(puffScale * off[3]);
        child.visible = t < 0.98;
      }
      needsNextFrame = true;
    } else if (pg) {
      for (let i = 0; i < pg.children.length; i++) {
        pg.children[i]!.visible = false;
      }
    }

    if (needsNextFrame) invalidate();
  });

  return (
    <>
      {!reducedMotion && <primitive ref={lineRef} object={lineObj} />}
      {!reducedMotion && renderStyle === "toon" && <primitive object={lineObjB} />}
      {snapBurst && !reducedMotion && (
        <group
          ref={sparkGroupRef}
          position={[snapBurst.xCm * CM_TO_M, snapBurst.yCm * CM_TO_M, snapBurst.zCm * CM_TO_M]}
        >
          {SPARK_ANGLES.map((_, idx) => (
            <mesh key={idx} visible={false}>
              <octahedronGeometry args={[0.014, 0]} />
              <meshBasicMaterial color={snapBurst.color} />
            </mesh>
          ))}
        </group>
      )}
      {!reducedMotion && renderStyle === "toon" && (
        <group
          ref={puffGroupRef}
          position={puffBurst ? [puffBurst.xCm * CM_TO_M, puffBurst.yCm * CM_TO_M, puffBurst.zCm * CM_TO_M] : [0, -10, 0]}
        >
          {PUFF_OFFSETS.map((_, idx) => (
            <mesh key={idx} visible={false}>
              <sphereGeometry args={[0.052, 10, 8]} />
              <meshToonMaterial color={puffBurst?.color ?? "#eef6ff"} />
            </mesh>
          ))}
        </group>
      )}
    </>
  );
}

/**
 * Clash-of-Clans-inspired bright green 3D resize handles around the selected unlocked
 * item or desk, letting the user drag dimensions directly inside the scene.
 */
function GreenResizeHandles({
  desk,
  selectedItem,
  renderStyle,
  visible = true,
  onResizeStart,
}: {
  desk: DeskSpec;
  selectedItem: DeskItem | null;
  renderStyle: RenderStyle;
  visible?: boolean;
  onResizeStart: (targetId: string, axis: "x+" | "x-" | "z+" | "z-", e: ThreeEvent<PointerEvent>) => void;
}) {
  const handlesRef = useRef<THREE.Group>(null);
  const isDesk = !selectedItem;
  const hidden = (isDesk && desk.locked) || (!isDesk && !!selectedItem?.locked);

  useLayoutEffect(() => {
    applyRenderStyleToGroup(handlesRef.current, renderStyle);
  }, [renderStyle]);

  if (hidden) return null;

  const targetId = isDesk ? "__desk__" : selectedItem!.id;
  const cx = isDesk ? 0 : selectedItem!.xCm * CM_TO_M;
  const cz = isDesk ? 0 : selectedItem!.zCm * CM_TO_M;
  const cy = isDesk
    ? desk.heightCm * CM_TO_M + 0.025
    : selectedItem!.placement === "under_desk"
      ? selectedItem!.kind === "drawer_unit" && selectedItem!.drawerStyle === "under_tray"
        ? Math.max(0.05, desk.heightCm * CM_TO_M - 0.028 - selectedItem!.heightCm * CM_TO_M * 0.5)
        : Math.min(0.28, selectedItem!.heightCm * CM_TO_M * 0.45)
      : desk.heightCm * CM_TO_M + 0.025;
  const rotY = isDesk ? 0 : (-selectedItem!.rotationDeg * Math.PI) / 180;
  const hw = (isDesk ? desk.widthCm : selectedItem!.widthCm) * CM_TO_M * 0.5;
  const hd = (isDesk ? desk.depthCm : selectedItem!.depthCm) * CM_TO_M * 0.5;
  const pad = isDesk ? 0.11 : 0.065;

  const handles: Array<{
    axis: "x+" | "x-" | "z+" | "z-";
    pos: [number, number, number];
    rotY: number;
  }> = [
    { axis: "x+", pos: [hw + pad, 0, 0], rotY: -Math.PI / 2 },
    { axis: "x-", pos: [-hw - pad, 0, 0], rotY: Math.PI / 2 },
    { axis: "z+", pos: [0, 0, hd + pad], rotY: Math.PI },
    { axis: "z-", pos: [0, 0, -hd - pad], rotY: 0 },
  ];

  return (
    <group ref={handlesRef} visible={visible} position={[cx, cy, cz]} rotation={[0, rotY, 0]}>
      {handles.map((h) => (
        <group
          key={h.axis}
          position={h.pos}
          rotation={[0, h.rotY, 0]}
          onPointerDown={(e) => onResizeStart(targetId, h.axis, e)}
        >
          {/* Arrow shaft */}
          <mesh position={[0, 0, 0.018]}>
            <boxGeometry args={[0.02, 0.014, 0.036]} />
            <meshStandardMaterial color="#4ade80" emissive="#22c55e" emissiveIntensity={0.35} roughness={0.35} />
          </mesh>
          {/* Arrow cone tip pointing outward (-Z in local handle space) */}
          <mesh position={[0, 0, -0.018]} rotation={[-Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.028, 0.042, 4]} />
            <meshStandardMaterial color="#4ade80" emissive="#22c55e" emissiveIntensity={0.45} roughness={0.3} />
          </mesh>
          {/* Invisible generous touch hit-target for thumbs */}
          <mesh position={[0, 0, 0]}>
            <sphereGeometry args={[0.075, 8, 8]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

const DeskMesh = memo(function DeskMesh({
  desk,
  renderStyle,
  deskSelected,
  hideItems,
  isLowEnd = false,
  isDraggingRef,
  onDeskPointerDown,
}: {
  desk: DeskSpec;
  renderStyle: RenderStyle;
  deskSelected: boolean;
  hideItems: boolean;
  isLowEnd?: boolean;
  isDraggingRef?: { current: unknown };
  onDeskPointerDown: (e: ThreeEvent<PointerEvent>) => void;
}) {
  const deskGroupRef = useRef<THREE.Group>(null);
  const deskTopMeshRef = useRef<THREE.Mesh>(null);
  const deskTopRaycast = useCallback(
    function (
      this: THREE.Mesh,
      raycaster: THREE.Raycaster,
      intersects: THREE.Intersection[],
    ) {
      if (isDraggingRef?.current) return;
      THREE.Mesh.prototype.raycast.call(this, raycaster, intersects);
    },
    [isDraggingRef],
  );
  const w = desk.widthCm * CM_TO_M;
  const d = desk.depthCm * CM_TO_M;
  const h = desk.heightCm * CM_TO_M;
  const topThickness = 0.028;
  const mat = DESK_SURFACE_COLORS[desk.material];
  const woodMap = useMemo(() => {
    if (desk.material === "walnut") return getWoodGrainTexture("#2b1b12", "#130b06");
    if (desk.material === "birch") return getWoodGrainTexture("#947858", "#6d543a");
    return null;
  }, [desk.material]);
  const contactTex = useMemo(() => getContactShadowTexture(), []);
  const deskTopGeo = useMemo(() => getRoundedBoxGeometry(w, topThickness, d, 0.003, 1), [w, d]);
  const deskChamferGeo = useMemo(
    () => getRoundedBoxGeometry(Math.max(0.2, w - 0.016), 0.008, Math.max(0.2, d - 0.016), 0.002, 1),
    [w, d],
  );

  const grommetX = THREE.MathUtils.clamp(-0.1, -w / 2 + 0.12, w / 2 - 0.12);
  const grommetZ = -d / 2 + 0.085;

  useLayoutEffect(() => {
    const root = deskGroupRef.current;
    applyRenderStyleToGroup(root, renderStyle);
    root?.traverse((obj) => {
      if (
        (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Sprite) &&
        obj !== deskTopMeshRef.current
      ) {
        obj.raycast = NOOP_RAYCAST;
      }
    });
  }, [renderStyle, hideItems, deskTopGeo, deskChamferGeo, h, desk.material, desk.underDeskLed, desk.cableTray, isLowEnd]);

  return (
    <group ref={deskGroupRef}>
      <mesh
        ref={deskTopMeshRef}
        position={[0, h - topThickness / 2, 0]}
        geometry={deskTopGeo}
        castShadow
        receiveShadow
        raycast={deskTopRaycast}
        onPointerDown={onDeskPointerDown}
      >
        {isLowEnd || renderStyle === "toon" || renderStyle === "blueprint" ? (
          <meshStandardMaterial
            key={`${desk.material}-low`}
            color={woodMap ? (desk.material === "walnut" ? "#d9c9bd" : "#e8dfd2") : mat.color}
            map={woodMap}
            roughness={mat.roughness}
            metalness={desk.material === "matte_black" ? 0.24 : 0.03}
          />
        ) : (
          <meshPhysicalMaterial
            key={`${desk.material}-hi`}
            color={woodMap ? (desk.material === "walnut" ? "#d9c9bd" : "#e8dfd2") : mat.color}
            map={woodMap}
            roughnessMap={woodMap ? getWoodRoughnessTexture() : null}
            roughness={mat.roughness}
            metalness={desk.material === "matte_black" ? 0.24 : 0.03}
            clearcoat={0.28}
            clearcoatRoughness={0.38}
            envMapIntensity={1.15}
          />
        )}
      </mesh>
      {/* Chamfer / darker underside bevel lip */}
      <mesh position={[0, h - topThickness - 0.004, 0]} geometry={deskChamferGeo} castShadow>
        <meshStandardMaterial
          color={desk.material === "birch" ? "#5a442d" : "#0b0d12"}
          roughness={0.62}
          metalness={0.2}
        />
      </mesh>

      {!hideItems && (
        <group>
          {/* Recessed desk cable grommet */}
          <group position={[grommetX, h + 0.001, grommetZ]}>
            <mesh>
              <cylinderGeometry args={[0.03, 0.03, 0.0035, 22]} />
              <meshPhysicalMaterial color="#252b36" roughness={0.32} metalness={0.78} clearcoat={0.2} />
            </mesh>
            <mesh position={[0, 0.0012, 0]}>
              <cylinderGeometry args={[0.022, 0.022, 0.002, 20]} />
              <meshStandardMaterial color="#0b0d12" roughness={0.92} metalness={0.05} />
            </mesh>
            <mesh position={[0, 0.0023, 0.006]}>
              <boxGeometry args={[0.026, 0.001, 0.004]} />
              <meshStandardMaterial color="#040507" roughness={0.95} />
            </mesh>
          </group>

          {/* Under-desk power strip */}
          <group position={[THREE.MathUtils.clamp(0.18, -w / 2 + 0.24, w / 2 - 0.24), h - topThickness - 0.022, -d / 2 + 0.11]}>
            <mesh geometry={getRoundedBoxGeometry(0.26, 0.028, 0.056, 0.004, 2)} castShadow>
              <meshStandardMaterial color="#161920" roughness={0.45} metalness={0.3} />
            </mesh>
            <mesh position={[0.1, -0.015, 0]} userData={{ skipToon: true }}>
              <boxGeometry args={[0.014, 0.004, 0.014]} />
              <meshBasicMaterial color="#e58f3c" />
            </mesh>
          </group>

          {/* Desk Mod: Under-Desk Cable Management Tray */}
          {desk.cableTray && (
            <group position={[0, h - topThickness - 0.052, -d / 2 + 0.11]}>
              <mesh geometry={getRoundedBoxGeometry(Math.max(0.45, w * 0.56), 0.01, 0.11, 0.003, 2)} castShadow>
                <meshPhysicalMaterial color="#171b24" roughness={0.44} metalness={0.68} />
              </mesh>
              <mesh position={[0, 0.022, 0.05]} geometry={getRoundedBoxGeometry(Math.max(0.45, w * 0.56), 0.044, 0.008, 0.002, 2)} castShadow>
                <meshPhysicalMaterial color="#1d222d" roughness={0.44} metalness={0.68} />
              </mesh>
              {[-Math.max(0.18, w * 0.24), Math.max(0.18, w * 0.24)].map((bx, idx) => (
                <mesh key={idx} position={[bx, 0.028, -0.02]}>
                  <boxGeometry args={[0.016, 0.046, 0.022]} />
                  <meshStandardMaterial color="#2a313f" roughness={0.35} metalness={0.78} />
                </mesh>
              ))}
            </group>
          )}

          {/* Desk Mod: Under-Desk Ambient LED Strip */}
          {desk.underDeskLed && (
            <group>
              <mesh position={[0, h - topThickness - 0.006, -d / 2 + 0.018]} userData={{ skipToon: true }}>
                <boxGeometry args={[Math.max(0.4, w - 0.08), 0.005, 0.007]} />
                <meshStandardMaterial
                  color={desk.ledColor ?? "#38bdf8"}
                  emissive={desk.ledColor ?? "#38bdf8"}
                  emissiveIntensity={2.2}
                />
              </mesh>
              {[-w / 2 + 0.018, w / 2 - 0.018].map((lx, idx) => (
                <mesh key={idx} position={[lx, h - topThickness - 0.006, 0]} userData={{ skipToon: true }}>
                  <boxGeometry args={[0.007, 0.005, Math.max(0.24, d - 0.08)]} />
                  <meshStandardMaterial
                    color={desk.ledColor ?? "#38bdf8"}
                    emissive={desk.ledColor ?? "#38bdf8"}
                    emissiveIntensity={1.9}
                  />
                </mesh>
              ))}
              {!isLowEnd && (
                <pointLight
                  position={[0, h - topThickness - 0.05, -d / 2 - 0.04]}
                  color={desk.ledColor ?? "#38bdf8"}
                  intensity={0.75}
                  distance={2.1}
                  decay={2}
                />
              )}
            </group>
          )}
        </group>
      )}
      {(
        [
          [-w / 2 + 0.04, -d / 2 + 0.04],
          [w / 2 - 0.04, -d / 2 + 0.04],
          [-w / 2 + 0.04, d / 2 - 0.04],
          [w / 2 - 0.04, d / 2 - 0.04],
        ] as const
      ).map(([lx, lz], idx) => (
        <group key={idx} position={[lx, 0, lz]}>
          <mesh position={[0, (h - topThickness) / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.036, h - topThickness, 0.036]} />
            <meshPhysicalMaterial color="#15181e" metalness={0.85} roughness={0.26} clearcoat={0.2} />
          </mesh>
          <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.16, 0.16]} />
            <meshBasicMaterial map={contactTex} transparent opacity={0.88} depthWrite={false} />
          </mesh>
          {renderStyle === "blueprint" && (
            <mesh position={[0, (h - topThickness) / 2, 0]} userData={{ skipToon: true }}>
              <boxGeometry args={[0.003, h - topThickness, 0.003]} />
              <meshBasicMaterial color="#38bdf8" transparent opacity={0.45} depthWrite={false} />
            </mesh>
          )}
        </group>
      ))}
      {deskSelected && desk.locked && (
        <group position={[0, h + 0.002, 0]}>
          <mesh position={[0, 0, -d / 2]} userData={{ skipToon: true }}>
            <boxGeometry args={[w + 0.012, 0.004, 0.008]} />
            <meshBasicMaterial color="#4ade80" />
          </mesh>
          <mesh position={[0, 0, d / 2]} userData={{ skipToon: true }}>
            <boxGeometry args={[w + 0.012, 0.004, 0.008]} />
            <meshBasicMaterial color="#4ade80" />
          </mesh>
          <mesh position={[-w / 2, 0, 0]} userData={{ skipToon: true }}>
            <boxGeometry args={[0.008, 0.004, d + 0.012]} />
            <meshBasicMaterial color="#4ade80" />
          </mesh>
          <mesh position={[w / 2, 0, 0]} userData={{ skipToon: true }}>
            <boxGeometry args={[0.008, 0.004, d + 0.012]} />
            <meshBasicMaterial color="#4ade80" />
          </mesh>
        </group>
      )}
    </group>
  );
});

function RenderNowBridge({ renderNowRef }: { renderNowRef?: { current: () => void } }) {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    if (!renderNowRef) return;
    renderNowRef.current = () => gl.render(scene, camera);
    return () => {
      renderNowRef.current = () => {};
    };
  }, [gl, scene, camera, renderNowRef]);
  return null;
}

function PostEffects({
  renderStyle,
  suspended = false,
  isMobileOptimized = false,
  renderNowRef,
}: {
  renderStyle: RenderStyle;
  suspended?: boolean;
  isMobileOptimized?: boolean;
  renderNowRef?: { current: () => void };
}) {
  const isToon = renderStyle === "toon";
  const isBlueprint = renderStyle === "blueprint";
  const { gl, scene, camera, size } = useThree();
  const composerRef = useRef<EffectComposer | null>(null);
  const effectsRef = useRef<{
    bloom: BloomEffect;
    toneMapping: ToneMappingEffect;
    vignette: VignetteEffect;
    noise: NoiseEffect;
  } | null>(null);

  useEffect(() => {
    if (!gl || !scene || !camera || typeof gl.getContextAttributes !== "function") {
      return;
    }
    let composer: EffectComposer | null = null;
    let renderPass: RenderPass | null = null;
    let bloom: BloomEffect | null = null;
    let toneMapping: ToneMappingEffect | null = null;
    let vignette: VignetteEffect | null = null;
    let noise: NoiseEffect | null = null;
    let effectPass: EffectPass | null = null;
    try {
      const rawCtx = typeof gl.getContext === "function" ? gl.getContext() : null;
      const isWebGL2 = typeof WebGL2RenderingContext !== "undefined" && rawCtx instanceof WebGL2RenderingContext;
      const supportsHalfFloat =
        isWebGL2 || Boolean(rawCtx?.getExtension?.("EXT_color_buffer_half_float"));
      composer = new EffectComposer(gl, {
        frameBufferType: supportsHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
        multisampling: isMobileOptimized ? 0 : 2,
      });
      renderPass = new RenderPass(scene, camera);

      bloom = new BloomEffect({
        mipmapBlur: true,
        luminanceThreshold: 1.04,
        luminanceSmoothing: 0.14,
        intensity: isBlueprint ? 0.08 : isToon ? 0.3 : 0.44,
        radius: 0.58,
      });
      toneMapping = new ToneMappingEffect({
        mode: isToon || isBlueprint ? ToneMappingMode.LINEAR : ToneMappingMode.ACES_FILMIC,
      });
      vignette = new VignetteEffect({
        offset: 0.38,
        darkness: isBlueprint ? 0.14 : isToon ? 0.18 : 0.3,
      });
      noise = new NoiseEffect({
        blendFunction: BlendFunction.SOFT_LIGHT,
      });
      noise.blendMode.opacity.value = isToon || isBlueprint ? 0 : 0.018;

      effectPass = new EffectPass(camera, bloom, toneMapping, vignette, noise);
      composer.addPass(renderPass);
      composer.addPass(effectPass);
      composerRef.current = composer;
      effectsRef.current = { bloom, toneMapping, vignette, noise };
    } catch {
      composerRef.current = null;
      effectsRef.current = null;
    }

    return () => {
      composerRef.current = null;
      effectsRef.current = null;
      effectPass?.dispose();
      renderPass?.dispose();
      bloom?.dispose();
      toneMapping?.dispose();
      vignette?.dispose();
      noise?.dispose();
      composer?.dispose();
    };
    // Keep EffectComposer alive across renderStyle switches — update effect uniforms below instead.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, scene, camera]);

  useEffect(() => {
    const fx = effectsRef.current;
    if (!fx) return;
    fx.bloom.intensity = isBlueprint ? 0.08 : isToon ? 0.3 : 0.44;
    fx.toneMapping.mode = isToon || isBlueprint ? ToneMappingMode.LINEAR : ToneMappingMode.ACES_FILMIC;
    fx.vignette.darkness = isBlueprint ? 0.14 : isToon ? 0.18 : 0.3;
    fx.noise.blendMode.opacity.value = isToon || isBlueprint ? 0 : 0.018;
  }, [isToon, isBlueprint]);

  useEffect(() => {
    if (!renderNowRef) return;
    renderNowRef.current = () => {
      const composer = composerRef.current;
      if (suspended || !composer) gl.render(scene, camera);
      else composer.render(0);
    };
    return () => {
      renderNowRef.current = () => {};
    };
  }, [gl, scene, camera, suspended, renderNowRef]);

  useEffect(() => {
    composerRef.current?.setSize(size.width, size.height);
  }, [size.width, size.height]);

  useFrame((_, delta) => {
    const composer = composerRef.current;
    if (!composer) return;
    // During drags, skip the fullscreen post chain (Bloom etc.) — plain render
    // keeps pointer tracking at display rate on weaker GPUs.
    if (suspended) {
      gl.render(scene, camera);
      return;
    }
    composer.render(delta);
  }, 1);

  return null;
}

function ShadowFreezeDuringDrag({ active }: { active: boolean }) {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    gl.shadowMap.autoUpdate = !active;
    if (!active) gl.shadowMap.needsUpdate = true;
    return () => {
      gl.shadowMap.autoUpdate = true;
    };
  }, [gl, active]);
  return null;
}

function FpsGuardrail({ onDegrade }: { onDegrade: () => void }) {
  const sampleRef = useRef({ elapsed: 0, frames: 0, warmup: 0, lowWindows: 0, triggered: false });

  useFrame((_, delta) => {
    const st = sampleRef.current;
    if (st.triggered) return;
    if (typeof document !== "undefined" && document.hidden) {
      st.elapsed = 0;
      st.frames = 0;
      st.lowWindows = 0;
      return;
    }
    if (delta > 0.25) return;
    if (st.warmup < 3.0) {
      st.warmup += delta;
      return;
    }
    st.elapsed += delta;
    st.frames += 1;
    if (st.elapsed >= 1.5) {
      const fps = st.frames / st.elapsed;
      st.elapsed = 0;
      st.frames = 0;
      if (fps < 24) {
        st.lowWindows += 1;
        if (st.lowWindows >= 3) {
          st.triggered = true;
          onDegrade();
        }
      } else {
        st.lowWindows = 0;
      }
    }
  });

  return null;
}

function DustMotes({ desk }: { desk: DeskSpec }) {
  const pointsRef = useRef<THREE.Points>(null);
  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const count = 36;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = (i * 1.6180339) % 1;
      const b = ((i * 2.7182818) + 0.37) % 1;
      const c = ((i * 3.1415926) + 0.19) % 1;
      positions[i * 3] = (a - 0.5) * Math.max(1.8, desk.widthCm * CM_TO_M * 1.15);
      positions[i * 3 + 1] = desk.heightCm * CM_TO_M + 0.08 + b * 0.78;
      positions[i * 3 + 2] = (c - 0.5) * Math.max(1.2, desk.depthCm * CM_TO_M * 1.35);
    }
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return geo;
  }, [desk.widthCm, desk.depthCm, desk.heightCm]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame(({ clock }) => {
    if (!pointsRef.current) return;
    const t = clock.elapsedTime;
    pointsRef.current.position.y = Math.sin(t * 0.45) * 0.035;
    pointsRef.current.rotation.y = Math.sin(t * 0.18) * 0.08;
  });

  return (
    <points ref={pointsRef} geometry={geometry}>
      <pointsMaterial color="#9e8f7a" size={0.011} transparent opacity={0.16} depthWrite={false} />
    </points>
  );
}

function DemandInvalidator({ deps }: { deps: readonly unknown[] }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return null;
}

function CameraRig({
  desk,
  items,
  cameraMode,
  resetRevision,
  controlsEnabled,
  cameraKeyboardEnabled = false,
  reducedMotion,
  hasSelection,
  focusItemSignal,
}: {
  desk: DeskSpec;
  items: readonly DeskItem[];
  cameraMode: CameraMode;
  resetRevision: number;
  controlsEnabled: boolean;
  cameraKeyboardEnabled?: boolean;
  reducedMotion: boolean;
  hasSelection: boolean;
  focusItemSignal?: { itemId: string; seq: number } | null;
}) {
  const { camera, gl, size, invalidate } = useThree();
  const controlsRef = useRef<OrbitControls | null>(null);
  const presetTransitionRef = useRef(true);
  const focusItemIdRef = useRef<string | null>(null);
  const sweepPhaseRef = useRef(0);
  const pressedArrowsRef = useRef(new Set<string>());
  const shiftHeldRef = useRef(false);
  const deskTopY = desk.heightCm * CM_TO_M;

  useEffect(() => {
    if (!cameraKeyboardEnabled) {
      pressedArrowsRef.current.clear();
      shiftHeldRef.current = false;
      return;
    }
    const isArrow = (key: string) =>
      key === "ArrowLeft" || key === "ArrowRight" || key === "ArrowUp" || key === "ArrowDown";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Shift") {
        shiftHeldRef.current = true;
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || !isArrow(e.key)) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      shiftHeldRef.current = e.shiftKey;
      pressedArrowsRef.current.add(e.key);
      presetTransitionRef.current = false;
      focusItemIdRef.current = null;
      invalidate();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Shift") {
        shiftHeldRef.current = false;
        return;
      }
      if (isArrow(e.key)) {
        pressedArrowsRef.current.delete(e.key);
      }
    };
    const onBlur = () => {
      pressedArrowsRef.current.clear();
      shiftHeldRef.current = false;
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      pressedArrowsRef.current.clear();
      shiftHeldRef.current = false;
    };
  }, [cameraKeyboardEnabled, invalidate]);

  useEffect(() => {
    if (!focusItemSignal) return;
    focusItemIdRef.current = focusItemSignal.itemId;
    presetTransitionRef.current = true;
  }, [focusItemSignal]);

  useEffect(() => {
    if (!camera || !gl?.domElement) return;
    const controls = new OrbitControls(camera, gl.domElement);
    controls.enableRotate = true;
    controls.enableDamping = true;
    controls.dampingFactor = 0.055;
    controls.rotateSpeed = 0.72;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.enablePan = true;
    controls.screenSpacePanning = true;
    controls.panSpeed = 0.62;
    controls.enableZoom = true;
    controls.zoomSpeed = 0.68;
    controls.minDistance = 0.6;
    controls.maxDistance = 7.5;

    const onStart = () => {
      presetTransitionRef.current = false;
      focusItemIdRef.current = null;
    };
    const onChange = () => invalidate();
    controls.addEventListener("start", onStart);
    controls.addEventListener("change", onChange);
    controlsRef.current = controls;
    return () => {
      controls.removeEventListener("start", onStart);
      controls.removeEventListener("change", onChange);
      controls.dispose();
    };
  }, [camera, gl, invalidate]);

  useEffect(() => {
    presetTransitionRef.current = true;
    focusItemIdRef.current = null;
    sweepPhaseRef.current = 0;
  }, [cameraMode, resetRevision]);

  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.enabled = controlsEnabled;
    }
  }, [controlsEnabled]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;

    const deskSpan = Math.max(desk.widthCm, desk.depthCm) * CM_TO_M;
    const cx = desk.xCm * CM_TO_M;
    const cz = desk.zCm * CM_TO_M;

    if (presetTransitionRef.current) {
      const focusedItem = focusItemIdRef.current
        ? items.find((it) => it.id === focusItemIdRef.current)
        : undefined;
      _targetLook.set(cx, deskTopY + 0.12, cz);

      if (focusedItem) {
        const ix = (desk.xCm + focusedItem.xCm) * CM_TO_M;
        const iz = (desk.zCm + focusedItem.zCm) * CM_TO_M;
        const iy = focusedItem.placement === "under_desk" ? 0.36 : deskTopY + 0.12;
        _targetPos.set(ix + 0.72, iy + 0.56, iz + 0.92);
        _targetLook.set(ix, iy, iz);
      } else if (cameraMode === "top") {
        _targetPos.set(cx, deskTopY + Math.max(2.8, deskSpan * 2.75), cz + 0.005);
        _targetLook.set(cx, deskTopY, cz);
      } else if (cameraMode === "seated") {
        const chair = items.find((it) => it.kind === "chair");
        const primaryScreen =
          items.find((it) => it.kind === "monitor") ??
          items.find((it) => it.kind === "laptop");
        const lookX = primaryScreen ? (desk.xCm + primaryScreen.xCm) * CM_TO_M : cx;
        const lookY = deskTopY + 0.26;
        const lookZ = primaryScreen ? (desk.zCm + primaryScreen.zCm) * CM_TO_M : cz;
        if (chair) {
          const chairX = (desk.xCm + chair.xCm) * CM_TO_M;
          const chairZ = (desk.zCm + chair.zCm) * CM_TO_M;
          const rad = (-chair.rotationDeg * Math.PI) / 180;
          const headrestX = chairX - Math.sin(rad) * 0.12;
          const headrestZ = chairZ - Math.cos(rad) * 0.12;
          const rawEyeY =
            chair.chairStyle === "stool"
              ? chair.heightCm * CM_TO_M + 0.54
              : chair.heightCm * CM_TO_M + 0.06;
          const headrestY = THREE.MathUtils.clamp(rawEyeY, 0.85, 1.75);
          _targetPos.set(headrestX, headrestY, headrestZ);
          _targetLook.set(lookX, lookY, lookZ);
        } else {
          _targetPos.set(cx, 1.28, cz + deskSpan * 0.76);
          _targetLook.set(lookX, lookY, lookZ);
        }
      } else if (cameraMode === "sweep") {
        if (reducedMotion) {
          _targetPos.set(cx - deskSpan * 0.85, deskTopY + 0.48, cz + deskSpan * 1.15);
          _targetLook.set(cx, deskTopY + 0.08, cz);
        } else {
          sweepPhaseRef.current += Math.min(delta, 0.05) * 0.32;
          const angle = 0.62 + Math.sin(sweepPhaseRef.current) * 0.56;
          const radius = deskSpan * 1.42;
          const elev = deskTopY + 0.56 + Math.cos(sweepPhaseRef.current * 0.8) * 0.16;
          _targetPos.set(cx + Math.sin(angle) * radius, elev, cz + Math.cos(angle) * radius);
          _targetLook.set(cx, deskTopY + 0.06, cz);
        }
      } else {
        const aspect = Math.max(0.4, size.width / Math.max(1, size.height));
        const isPortrait = aspect < 0.95;

        if (isPortrait) {
          // Fit the desk AND everything on/around it (chair, side wing, pedestal)
          // to the narrow portrait frustum, so no wing or monitor gets sliced.
          let minX = -desk.widthCm / 2;
          let maxX = desk.widthCm / 2;
          let minZ = -desk.depthCm / 2;
          let maxZ = desk.depthCm / 2;
          for (const it of items) {
            const { w, d } = effectiveBaseDimensions(it);
            const rad = (it.rotationDeg * Math.PI) / 180;
            const hx = Math.abs((w / 2) * Math.cos(rad)) + Math.abs((d / 2) * Math.sin(rad));
            const hz = Math.abs((w / 2) * Math.sin(rad)) + Math.abs((d / 2) * Math.cos(rad));
            minX = Math.min(minX, it.xCm - hx);
            maxX = Math.max(maxX, it.xCm + hx);
            minZ = Math.min(minZ, it.zCm - hz);
            maxZ = Math.max(maxZ, it.zCm + hz);
          }
          const centerX = ((minX + maxX) / 2) * CM_TO_M;
          const centerZ = ((minZ + maxZ) / 2) * CM_TO_M;
          const dirX = 0.56;
          const dirZ = 0.83;
          // Project full layout span perpendicular to view ray so wings stay framed without over-zooming out.
          const projectedHalfW =
            dirZ * (((maxX - minX) * 0.5) * CM_TO_M) +
            dirX * (((maxZ - minZ) * 0.5) * CM_TO_M);
          const vFov = 46;
          const tanHalfH = Math.tan(THREE.MathUtils.degToRad(vFov) / 2) * aspect;
          const horizDist = THREE.MathUtils.clamp((projectedHalfW * 1.08) / Math.max(0.16, tanHalfH), 2.35, 11.5);
          const elev = Math.max(0.88, horizDist * 0.36);
          _targetPos.set(
            cx + centerX + dirX * horizDist,
            deskTopY + elev,
            cz + centerZ + dirZ * horizDist,
          );
          _targetLook.set(cx + centerX, deskTopY + 0.08, cz + centerZ);
        } else {
          _targetPos.set(
            cx + deskSpan * 0.9,
            deskTopY + 0.68,
            cz + deskSpan * 1.14,
          );
          _targetLook.set(cx + 0.03, deskTopY + 0.11, cz + 0.04);
        }
      }

      const dampSpeed =
        cameraMode === "top" ? 4.5 : cameraMode === "sweep" && !reducedMotion ? 3.0 : 2.8;
      if (cameraMode === "top") _targetUp.set(0, 0, -1);
      else _targetUp.set(0, 1, 0);
      camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetPos.x, dampSpeed, delta);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetPos.y, dampSpeed, delta);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetPos.z, dampSpeed, delta);
      controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLook.x, dampSpeed, delta);
      controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLook.y, dampSpeed, delta);
      controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLook.z, dampSpeed, delta);
      camera.up.lerp(_targetUp, reducedMotion ? 1 : 1 - Math.exp(-dampSpeed * Math.min(delta, 0.05))).normalize();

      if ((cameraMode !== "sweep" || reducedMotion) && camera.position.distanceTo(_targetPos) < 0.01) {
        presetTransitionRef.current = false;
      } else {
        invalidate();
      }
    }

    if (camera instanceof THREE.PerspectiveCamera) {
      const aspect = Math.max(0.4, size.width / Math.max(1, size.height));
      const baseFov = cameraMode === "top" ? 20 : aspect < 0.85 ? 46 : 36;
      const targetFov = cameraMode === "top" ? 20 : hasSelection ? baseFov - 1.5 : baseFov;
      const nextFov = reducedMotion ? targetFov : THREE.MathUtils.damp(camera.fov, targetFov, 6, delta);
      if (Math.abs(camera.fov - nextFov) > 0.01) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }
    }

    const keys = pressedArrowsRef.current;
    let arrowMoved = false;
    if (cameraKeyboardEnabled && controlsEnabled && keys.size > 0) {
      const dt = Math.min(delta, 0.05);
      const rightInput = (keys.has("ArrowRight") ? 1 : 0) - (keys.has("ArrowLeft") ? 1 : 0);
      const forwardInput = (keys.has("ArrowUp") ? 1 : 0) - (keys.has("ArrowDown") ? 1 : 0);
      if (rightInput !== 0 || forwardInput !== 0) {
        if (shiftHeldRef.current) {
          const rotSpeed = 1.55 * dt;
          _camOffset.copy(camera.position).sub(controls.target);
          _camSpherical.setFromVector3(_camOffset);
          _camSpherical.theta -= rightInput * rotSpeed;
          _camSpherical.phi = THREE.MathUtils.clamp(
            _camSpherical.phi - forwardInput * rotSpeed,
            0.08,
            controls.maxPolarAngle,
          );
          _camOffset.setFromSpherical(_camSpherical);
          camera.position.copy(controls.target).add(_camOffset);
          camera.lookAt(controls.target);
        } else {
          camera.getWorldDirection(_camForward);
          _camForward.y = 0;
          if (_camForward.lengthSq() < 1e-4) {
            _camForward.copy(camera.up);
            _camForward.y = 0;
            if (_camForward.lengthSq() < 1e-4) _camForward.set(0, 0, -1);
          }
          _camForward.normalize();
          _camRight.crossVectors(_camForward, THREE.Object3D.DEFAULT_UP).normalize();
          const dist = camera.position.distanceTo(controls.target);
          const panSpeed = Math.max(0.85, dist * 0.65) * dt;
          _camMove
            .set(0, 0, 0)
            .addScaledVector(_camRight, rightInput * panSpeed)
            .addScaledVector(_camForward, forwardInput * panSpeed);
          const prevX = controls.target.x;
          const prevZ = controls.target.z;
          const nextX = THREE.MathUtils.clamp(prevX + _camMove.x, cx - 1.8, cx + 1.8);
          const nextZ = THREE.MathUtils.clamp(prevZ + _camMove.z, cz - 1.5, cz + 1.5);
          controls.target.x = nextX;
          controls.target.z = nextZ;
          camera.position.x += nextX - prevX;
          camera.position.z += nextZ - prevZ;
        }
        arrowMoved = true;
      }
    }

    controls.target.x = THREE.MathUtils.clamp(controls.target.x, cx - 1.8, cx + 1.8);
    controls.target.y = THREE.MathUtils.clamp(controls.target.y, 0.1, 1.5);
    controls.target.z = THREE.MathUtils.clamp(controls.target.z, cz - 1.5, cz + 1.5);

    const moved = controls.update();
    if (presetTransitionRef.current || moved || arrowMoved) {
      invalidate();
    }
  });

  return null;
}

const _bridgeRaycaster = new THREE.Raycaster();
const _bridgeNdc = new THREE.Vector2();
const _bridgeHit = new THREE.Vector3();

function StagePointerBridge({
  itemPlane,
  floorPlane,
  toDeskLocalCm,
  onProjectionReady,
}: {
  itemPlane: THREE.Plane;
  floorPlane: THREE.Plane;
  toDeskLocalCm: (worldX: number, worldZ: number) => { x: number; z: number };
  onProjectionReady?: (handle: StageProjectionHandle) => void;
}) {
  const { camera, gl } = useThree();
  const lastHoverCmRef = useRef<{ xCm: number; zCm: number } | null>(null);
  const itemPlaneRef = useRef(itemPlane);
  itemPlaneRef.current = itemPlane;
  const floorPlaneRef = useRef(floorPlane);
  floorPlaneRef.current = floorPlane;
  const toDeskLocalRef = useRef(toDeskLocalCm);
  toDeskLocalRef.current = toDeskLocalCm;

  const projectClient = useCallback(
    (
      clientX: number,
      clientY: number,
      placement: "on_desk" | "under_desk" = "on_desk",
    ): { xCm: number; zCm: number } | null => {
      const el = gl?.domElement;
      if (!el || !camera) return null;
      const rect = el.getBoundingClientRect();
      if (
        rect.width <= 0 ||
        rect.height <= 0 ||
        clientX < rect.left ||
        clientX > rect.right ||
        clientY < rect.top ||
        clientY > rect.bottom
      ) {
        return null;
      }
      _bridgeNdc.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1,
      );
      _bridgeRaycaster.setFromCamera(_bridgeNdc, camera);
      const plane = placement === "under_desk" ? floorPlaneRef.current : itemPlaneRef.current;
      if (!_bridgeRaycaster.ray.intersectPlane(plane, _bridgeHit)) {
        return null;
      }
      const local = toDeskLocalRef.current(_bridgeHit.x, _bridgeHit.z);
      if (!Number.isFinite(local.x) || !Number.isFinite(local.z)) return null;
      return {
        xCm: Math.round(local.x * 10) / 10,
        zCm: Math.round(local.z * 10) / 10,
      };
    },
    [camera, gl],
  );

  useEffect(() => {
    const el = gl?.domElement;
    if (!el) return;
    const onMove = (e: PointerEvent) => {
      lastHoverCmRef.current = projectClient(e.clientX, e.clientY, "on_desk");
    };
    const onLeave = () => {
      lastHoverCmRef.current = null;
    };
    el.addEventListener("pointermove", onMove, { passive: true });
    el.addEventListener("pointerleave", onLeave, { passive: true });
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
    };
  }, [gl, projectClient]);

  useEffect(() => {
    onProjectionReady?.({
      projectClientToDeskCm: projectClient,
      getLastHoverDeskCm: () => lastHoverCmRef.current,
    });
  }, [onProjectionReady, projectClient]);

  return null;
}
