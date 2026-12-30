import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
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
import { directorCameraOverride, isDirectorMode } from "../director";
import { CableRoutingLayer } from "./CableRoutingLayer";
import { ClearanceLayer } from "./ClearanceLayer";
import { DeskItemMesh } from "./DeskItemMesh";
import { FloatingItemActionPill } from "../components/FloatingItemActionPill";
import {
  buildDimensionLabels,
  DeskRulers3D,
  DimensionsHtmlLayer,
  DimensionsProjectionBridge,
  FitPreviewGhostMesh,
  ForearmReachArc3D,
  type SelectedPillBoxSpec,
} from "./DimensionsOverlay";
import { FloatingShelfTrailingVine, GoldenHourWindowScenery } from "./GoldenHourWindowScenery";
import { resolveRoomDimensions, resolveRoomItems } from "../core/roomConfig";
import { RoomItemsRenderer } from "./RoomEnvironments";
import {
  getArchitecturalWallTexture,
  getContactShadowTexture,
  getRgbGlowTexture,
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
  selectedRoomItemId?: string | null;
  onSelectRoomItem?: (id: string | null) => void;
  onMoveRoomItem?: (id: string, patch: { xCm?: number; zCm?: number; yCm?: number }) => void;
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
  cameraShortcutsEnabled?: boolean;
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
  nudging?: boolean;
  eyeHorizonCm?: number | null;
  eyeHorizonRef?: RefObject<HTMLDivElement | null>;
  /** Shifts camera target downward on mobile when the bottom inspector sheet is expanded. */
  sheetOpenOffset?: boolean;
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
  touchInteractionMode?: "orbit" | "pan" | "move";
  onResetCamera?: () => void;
  onRotateSelected?: () => void;
  onDuplicateSelected?: () => void;
  onFocusSelected?: () => void;
  onToggleLockSelected?: () => void;
  onDeleteSelected?: () => void;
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

export const DeskStage3D = memo(function DeskStage3D({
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
  cameraShortcutsEnabled = true,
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
  nudging = false,
  eyeHorizonCm = null,
  eyeHorizonRef,
  sheetOpenOffset = false,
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
  onRotateSelected,
  onDuplicateSelected,
  onFocusSelected,
  onToggleLockSelected,
  onDeleteSelected,
  selectedRoomItemId = null,
  onSelectRoomItem,
  onMoveRoomItem,
}: DeskStage3DProps) {
  const lightingMood = roomTheme.mood;
  const [draggingTarget, setDraggingTarget] = useState<string | null>(null);
  const [draggingRoomItemId, setDraggingRoomItemId] = useState<string | null>(null);
  const roomItemGroupsRef = useRef<Map<string, THREE.Group>>(new Map());
  const roomDragRef = useRef<{
    id: string;
    isWallItem: boolean;
    isDoor: boolean;
    wall: "back" | "front" | "left" | "right";
    inset: number;
    dragPlaneY: number;
    startPos: [number, number, number];
    offsetXCm: number;
    offsetZCm: number;
    offsetYCm: number;
    halfWCm: number;
    halfDCm: number;
    heightCm: number;
    roomBounds: {
      wallBackZ: number;
      wallLeftX: number;
      wallRightX: number;
      wallFrontZ: number;
      roomCenterX: number;
      roomCenterZ: number;
      wallH: number;
    };
    finalPatch: { xCm?: number; zCm?: number; yCm?: number } | null;
    pointerMoved: boolean;
    startClientX: number;
    startClientY: number;
  } | null>(null);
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
  const deskMeshOnlyRef = useRef<THREE.Group>(null);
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

  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== "undefined" ? window.innerWidth : 1280,
  );
  useEffect(() => {
    if (typeof window === "undefined") return;
    let rafId = 0;
    const onResize = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        setViewportWidth(window.innerWidth);
      });
    };
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("orientationchange", onResize, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
    };
  }, []);
  const isCompact = viewportWidth < 900;
  const isCoarsePointer =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches;
  const isMobileUserAgent =
    typeof navigator !== "undefined" && /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const isMobileOptimized = isCompact || isCoarsePointer || isMobileUserAgent;
  const [dprCapped, setDprCapped] = useState(false);
  const [perfDegraded, setPerfDegraded] = useState(false);
  const isLowEnd = liteMode || perfDegraded;
  const usePostEffects = !isLowEnd && !isMobileOptimized;

  const endDrag = (commit: boolean) => {
    const currentDrag = draggingTargetRef.current;
    if (!currentDrag) return;
    draggingTargetRef.current = null;
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    const rsForReset = resizeStateRef.current;
    if (currentDrag === "__resize__" && rsForReset) {
      if (rsForReset.targetId === "__desk__") {
        deskMeshOnlyRef.current?.scale.set(1, 1, 1);
      } else {
        itemGroupsRef.current.get(rsForReset.targetId)?.scale.set(1, 1, 1);
      }
    }
    if (commit) {
      const rs = resizeStateRef.current;
      if (currentDrag === "__resize__" && rs) {
        const rl = resizeLiveRef.current;
        if (rs.targetId === "__desk__") {
          if (rl) onResizeDesk?.(rl.widthCm, rl.depthCm);
        } else {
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

  const endRoomDrag = useCallback((commit: boolean) => {
    const drag = roomDragRef.current;
    if (!drag) return;
    roomDragRef.current = null;
    document.body.style.cursor = "";
    const group = roomItemGroupsRef.current.get(drag.id);
    if (!commit && group) {
      group.position.set(drag.startPos[0], drag.startPos[1], drag.startPos[2]);
    }
    setDraggingRoomItemId(null);
    if (commit && drag.pointerMoved && drag.finalPatch && onMoveRoomItem) {
      onMoveRoomItem(drag.id, drag.finalPatch);
      if (renderStyle === "toon") {
        const px = drag.finalPatch.xCm ?? drag.startPos[0] / CM_TO_M;
        const pz = drag.finalPatch.zCm ?? drag.startPos[2] / CM_TO_M;
        setPuffBurst((prev) => ({
          xCm: px,
          zCm: pz,
          yCm: drag.isWallItem ? (drag.finalPatch?.yCm ?? 120) : 3,
          color: "#f5f4f0",
          seq: (prev?.seq ?? 0) + 1,
        }));
      }
    }
    if (commit) {
      onSelectRoomItem?.(drag.id);
    }
  }, [onMoveRoomItem, onSelectRoomItem, renderStyle]);

  const endRoomDragRef = useRef(endRoomDrag);
  endRoomDragRef.current = endRoomDrag;

  useEffect(() => {
    if (!draggingRoomItemId) return;
    const onPointerUp = () => endRoomDragRef.current(true);
    const onPointerCancel = () => endRoomDragRef.current(false);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerCancel);
    return () => {
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
    };
  }, [draggingRoomItemId]);

  const handleRoomItemDragStart = useCallback(
    (id: string, e: ThreeEvent<PointerEvent>) => {
      if (e.nativeEvent?.pointerType === "touch" && touchInteractionMode === "pan") {
        return;
      }
      const roomList = resolveRoomItems(roomTheme, desk, items);
      const item = roomList.find((it) => it.id === id);
      if (!item || item.kind === "door" || item.kind === "window") return;
      if (!onMoveRoomItem || item.locked) {
        onSelectRoomItem?.(id);
        return;
      }

      const dims = resolveRoomDimensions(roomTheme, desk);
      const roomW = dims.widthCm * CM_TO_M;
      const roomD = dims.depthCm * CM_TO_M;
      const wallH = dims.heightCm * CM_TO_M;
      const deskHalfD = (desk.depthCm * CM_TO_M) / 2;
      const wallBackZ = -Math.max(deskHalfD + 0.55, roomD * 0.42);
      const wallFrontZ = wallBackZ + roomD;
      const wallLeftX = -roomW / 2;
      const wallRightX = roomW / 2;
      const roomCenterX = (wallLeftX + wallRightX) / 2;
      const roomCenterZ = (wallBackZ + wallFrontZ) / 2;
      const roomBounds = {
        wallBackZ,
        wallLeftX,
        wallRightX,
        wallFrontZ,
        roomCenterX,
        roomCenterZ,
        wallH,
      };

      const isWallItem =
        item.kind === "mirror" ||
        item.kind === "slat_panel" ||
        item.kind === "wall_art";
      const isDoor = false;
      const wall: "back" | "front" | "left" | "right" = item.wall ?? "back";
      const inset = item.kind === "slat_panel" ? 0.018 : 0.025;

      const rotRad = (-item.rotationDeg * Math.PI) / 180;
      const cosR = Math.abs(Math.cos(rotRad));
      const sinR = Math.abs(Math.sin(rotRad));
      const effW = isWallItem ? item.widthCm : item.widthCm * cosR + item.depthCm * sinR;
      const effD = isWallItem ? item.depthCm : item.widthCm * sinR + item.depthCm * cosR;

      const group = roomItemGroupsRef.current.get(id);
      const startPos: [number, number, number] = group
        ? [group.position.x, group.position.y, group.position.z]
        : [item.xCm * CM_TO_M, 0, item.zCm * CM_TO_M];

      const pt = e.point;
      const dragPlaneY = isWallItem ? 0 : Math.max(0.002, pt.y);
      let offsetXCm = 0;
      let offsetZCm = 0;
      let offsetYCm = 0;
      if (isWallItem) {
        if (wall === "left") {
          _roomDragNormal.set(1, 0, 0);
          _roomDragPoint.set(wallLeftX + inset, 0, 0);
        } else if (wall === "right") {
          _roomDragNormal.set(-1, 0, 0);
          _roomDragPoint.set(wallRightX - inset, 0, 0);
        } else if (wall === "front") {
          _roomDragNormal.set(0, 0, -1);
          _roomDragPoint.set(0, 0, wallFrontZ - inset);
        } else {
          _roomDragNormal.set(0, 0, 1);
          _roomDragPoint.set(0, 0, wallBackZ + inset);
        }
        _roomDragPlane.setFromNormalAndCoplanarPoint(_roomDragNormal, _roomDragPoint);
        const wallHit = e.ray.intersectPlane(_roomDragPlane, _roomDragHit) ? _roomDragHit : pt;
        const alongCm =
          wall === "left" || wall === "right"
            ? (wallHit.z - roomCenterZ) / CM_TO_M
            : (wallHit.x - roomCenterX) / CM_TO_M;
        offsetXCm = item.xCm - alongCm;
        const currentYCm = isDoor ? 0 : (item.yCm ?? (item.kind === "mirror" ? 84 : 142));
        offsetYCm = currentYCm - wallHit.y / CM_TO_M;
      } else {
        offsetXCm = item.xCm - pt.x / CM_TO_M;
        offsetZCm = item.zCm - pt.z / CM_TO_M;
      }

      document.body.style.cursor = "grabbing";
      roomDragRef.current = {
        id,
        isWallItem,
        isDoor,
        wall,
        inset,
        dragPlaneY,
        startPos,
        offsetXCm,
        offsetZCm,
        offsetYCm,
        halfWCm: effW / 2,
        halfDCm: effD / 2,
        heightCm: item.heightCm,
        roomBounds,
        finalPatch: null,
        pointerMoved: false,
        startClientX: e.nativeEvent.clientX,
        startClientY: e.nativeEvent.clientY,
      };
      setDraggingRoomItemId(id);
      onDragMotion?.();
    },
    [roomTheme, desk, items, onSelectRoomItem, onMoveRoomItem, onDragMotion, touchInteractionMode],
  );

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
    if (draggingTarget || nudging) return tightestCacheRef.current;
    const next = selectedItemObj
      ? computeTightestMargin(renderDesk, renderItems, selectedItemObj)
      : null;
    tightestCacheRef.current = next;
    return next;
  }, [renderDesk, renderItems, selectedItemObj, draggingTarget, nudging]);
  const selectedRoomItemObj = useMemo(() => {
    if (!selectedRoomItemId) return null;
    const found = resolveRoomItems(roomTheme, renderDesk, items).find((it) => it.id === selectedRoomItemId) ?? null;
    if (!found || found.kind === "door" || found.kind === "window") return null;
    return found;
  }, [selectedRoomItemId, roomTheme, renderDesk, items]);
  const floatingPillTarget = selectedItemObj ?? selectedRoomItemObj;
  const floatingPillCanRotate = selectedItemObj
    ? true
    : Boolean(
        selectedRoomItemObj &&
          selectedRoomItemObj.kind !== "mirror" &&
          selectedRoomItemObj.kind !== "slat_panel" &&
          selectedRoomItemObj.kind !== "wall_art",
      );
  const showFloatingPill = Boolean(
    floatingPillTarget &&
      !draggingTarget &&
      !draggingRoomItemId &&
      !snapshotMode &&
      !hideItems &&
      onRotateSelected,
  );
  const selectedBox = useMemo<SelectedPillBoxSpec | null>(() => {
    if (!showFloatingPill || !floatingPillTarget) return null;
    if (selectedItemObj) {
      const isPortraitMonitor =
        selectedItemObj.kind === "monitor" && selectedItemObj.monitorOrientation === "portrait";
      const visualHeightCm = isPortraitMonitor
        ? Math.max(selectedItemObj.heightCm, selectedItemObj.widthCm * 0.72 + selectedItemObj.heightCm * 0.28)
        : selectedItemObj.heightCm;
      const visualWidthCm = isPortraitMonitor
        ? Math.max(24, selectedItemObj.heightCm * 0.72)
        : selectedItemObj.widthCm;

      let yBottomCm = renderDesk.heightCm;
      if (
        selectedItemObj.placement === "under_desk" ||
        selectedItemObj.kind === "chair" ||
        selectedItemObj.kind === "drawer_unit"
      ) {
        yBottomCm = 0;
      } else {
        const standId = fitReport.items[selectedItemObj.id]?.onStandId;
        const standH = standId ? (itemsById.get(standId)?.heightCm ?? 0) : 0;
        yBottomCm = renderDesk.heightCm + standH;
      }
      return {
        xCm: selectedItemObj.xCm,
        yBottomCm,
        yTopCm: yBottomCm + visualHeightCm,
        zCm: selectedItemObj.zCm,
        halfWCm: visualWidthCm * 0.5,
        halfDCm: selectedItemObj.depthCm * 0.5,
        rotDeg: selectedItemObj.rotationDeg,
      };
    }
    if (selectedRoomItemObj) {
      const r = selectedRoomItemObj;
      const isWall =
        r.kind === "mirror" || r.kind === "slat_panel" || r.kind === "wall_art";
      if (isWall && r.wall) {
        const dims = resolveRoomDimensions(roomTheme, renderDesk);
        const wallBackZCm = -Math.max(renderDesk.depthCm / 2 + 55, dims.depthCm * 0.42);
        const wallFrontZCm = wallBackZCm + dims.depthCm;
        const wallLeftXCm = -dims.widthCm / 2;
        const wallRightXCm = dims.widthCm / 2;
        const roomCenterXCm = 0;
        const roomCenterZCm = (wallBackZCm + wallFrontZCm) / 2;
        const yCenterCm = r.yCm ?? (r.kind === "mirror" ? 84 : 142);
        let xCm = roomCenterXCm + r.xCm;
        let zCm = wallBackZCm + 3;
        let rotDeg = 0;
        if (r.wall === "left") {
          xCm = wallLeftXCm + 3;
          zCm = roomCenterZCm + r.xCm;
          rotDeg = -90;
        } else if (r.wall === "right") {
          xCm = wallRightXCm - 3;
          zCm = roomCenterZCm + r.xCm;
          rotDeg = 90;
        } else if (r.wall === "front") {
          xCm = roomCenterXCm + r.xCm;
          zCm = wallFrontZCm - 3;
          rotDeg = 180;
        }
        return {
          xCm,
          yBottomCm: Math.max(0, yCenterCm - r.heightCm * 0.5),
          yTopCm: yCenterCm + r.heightCm * 0.5,
          zCm,
          halfWCm: r.widthCm * 0.5,
          halfDCm: Math.max(6, r.depthCm * 0.5),
          rotDeg,
          worldSpace: true,
        };
      }
      return {
        xCm: r.xCm,
        yBottomCm: 0,
        yTopCm: Math.max(12, r.heightCm),
        zCm: r.zCm,
        halfWCm: r.widthCm * 0.5,
        halfDCm: r.depthCm * 0.5,
        rotDeg: r.rotationDeg,
        worldSpace: true,
      };
    }
    return null;
  }, [showFloatingPill, floatingPillTarget, selectedItemObj, selectedRoomItemObj, roomTheme, renderDesk, fitReport.items, itemsById]);
  const selectedPillRef = useRef<HTMLDivElement | null>(null);
  const selectedItemFits = selectedItemObj
    ? (fitReport.items[selectedItemObj.id]?.fits ?? true)
    : true;

  const rulersVisible = Boolean((showDimensions || cameraMode === "top") && !snapshotMode);
  const dimLabelsCacheRef = useRef<ReturnType<typeof buildDimensionLabels> | null>(null);
  const dimLabels = useMemo(
    () => {
      if ((draggingTarget || nudging) && dimLabelsCacheRef.current) return dimLabelsCacheRef.current;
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
        suppressSelectedDims: showFloatingPill,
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
      nudging,
      snapshotMode,
      selectedItemObj,
      hoveredItemObj,
      activeSuggestion,
      tightestMargin,
      unit,
      rulersVisible,
      isCompact,
      showFloatingPill,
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
      if (e.nativeEvent?.pointerType === "touch" && touchInteractionMode === "pan") {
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
      onSelectRoomItem?.(null);
      if (e.nativeEvent?.pointerType === "touch" && touchInteractionMode !== "move") return;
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
    [floorPlane, onDragMotion, onSelectItem, onSelectRoomItem, touchInteractionMode],
  );

  const hoverRafRef = useRef<number | null>(null);
  const pendingHoverRef = useRef<string | null>(null);
  const cameraInteractingRef = useRef(false);
  useEffect(() => {
    return () => {
      if (hoverRafRef.current !== null) cancelAnimationFrame(hoverRafRef.current);
    };
  }, []);

  const handleCameraInteractStart = useCallback(() => {
    pendingHoverRef.current = null;
    setHoveredId((prev) => (prev === null ? prev : null));
  }, []);

  const handleHover = useCallback((id: string, hovering: boolean) => {
    if (draggingTargetRef.current || cameraInteractingRef.current) return;
    pendingHoverRef.current = hovering ? id : pendingHoverRef.current === id ? null : pendingHoverRef.current;
    if (hoverRafRef.current !== null) return;
    hoverRafRef.current = requestAnimationFrame(() => {
      hoverRafRef.current = null;
      const next = draggingTargetRef.current || cameraInteractingRef.current ? null : pendingHoverRef.current;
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
  const primaryMonitorId = useMemo(
    () => renderItems.find((it) => it.kind === "monitor")?.id ?? null,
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
  const hasAmbientAnimation = useMemo(() => {
    if (reducedMotion || snapshotMode) return false;
    if (lightingMood === "golden_hour" || timeOfDay !== null) return true;
    return renderItems.some(
      (it) =>
        it.rgbEnabled === true ||
        it.kind === "pc_case" ||
        it.kind === "mug",
    );
  }, [reducedMotion, snapshotMode, lightingMood, timeOfDay, renderItems]);
  const demandFrameloop =
    !draggingTarget && !draggingRoomItemId && cameraMode !== "sweep";

  return (
    <div style={{ touchAction: "none" }} className="relative h-full w-full select-none bg-[#07090d]">
      <Canvas
        style={draggingTarget || draggingRoomItemId ? { pointerEvents: "none" } : undefined}
        frameloop={demandFrameloop ? "demand" : "always"}
        shadows={!liteMode}
        dpr={
          liteMode || perfDegraded || dprCapped
            ? 1
            : isMobileOptimized
              ? [1, 1.25]
              : [1, 1.75]
        }
        camera={{
          fov: viewportWidth < 640 ? 42 : 36,
          near: 0.05,
          far: 30,
          position: [1.32, 1.02, 1.62],
        }}
        gl={{
          antialias: !liteMode,
          powerPreference: "high-performance",
          preserveDrawingBuffer: false,
          toneMapping:
            !usePostEffects && renderStyle === "studio"
              ? THREE.ACESFilmicToneMapping
              : THREE.NoToneMapping,
          toneMappingExposure: !usePostEffects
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
          onSelectRoomItem?.(null);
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
        <fog attach="fog" args={[initialBgRef.current, 9.5, 20]} />
        <LiteModeSync
          liteMode={liteMode}
          isLowEnd={isLowEnd}
          isMobileOptimized={isMobileOptimized}
          dprCapped={dprCapped}
          usePostEffects={usePostEffects}
          renderStyle={renderStyle}
        />

        <StudioLighting
          lightingMood={lightingMood}
          timeOfDay={timeOfDay}
          isBlueprint={isBlueprint}
          bgColor={bgColor}
          desk={renderDesk}
          shadowSize={isLowEnd || isMobileOptimized || dprCapped ? 512 : 1024}
          isLowEnd={isLowEnd}
          reducedMotion={reducedMotion}
        />
        <CameraRig
          desk={renderDesk}
          items={renderItems}
          roomTheme={roomTheme}
          cameraMode={cameraMode}
          resetRevision={resetRevision}
          controlsEnabled={!draggingTarget && !draggingRoomItemId && !externalDragActive}
          cameraKeyboardEnabled={cameraKeyboardEnabled}
          cameraShortcutsEnabled={cameraShortcutsEnabled}
          touchInteractionMode={touchInteractionMode}
          isMobileOptimized={isMobileOptimized}
          reducedMotion={reducedMotion}
          hasSelection={hasSelection && !hideItems && !snapshotMode}
          selectedId={selectedId}
          selectedRoomItemId={selectedRoomItemId}
          focusItemSignal={focusItemSignal}
          sheetOpenOffset={sheetOpenOffset && !snapshotMode}
          cameraInteractingRef={cameraInteractingRef}
          onCameraInteractStart={handleCameraInteractStart}
        />
        <StagePointerBridge
          itemPlane={itemPlane}
          floorPlane={floorPlane}
          toDeskLocalCm={toDeskLocalCm}
          onProjectionReady={onProjectionReady}
        />

        {usePostEffects ? (
          <PostEffects
            renderStyle={renderStyle}
            suspended={Boolean(draggingTarget || draggingRoomItemId)}
            isMobileOptimized={isMobileOptimized}
            renderNowRef={renderNowRef}
          />
        ) : (
          <RenderNowBridge renderNowRef={renderNowRef} />
        )}
        <SmartShadowBaker
          frozen={Boolean(draggingTarget || draggingRoomItemId || postDragSuspended || nudging)}
          bakeDeps={[desk, items, roomTheme, timeOfDay, renderStyle, liteMode, hideItems]}
        />
        <AmbientAnimationTicker
          active={demandFrameloop && hasAmbientAnimation}
          intervalMs={isMobileOptimized ? 120 : 50}
        />
        {!isLowEnd && (
          <FpsGuardrail
            active={!demandFrameloop}
            onCapDpr={() => setDprCapped(true)}
            onDegrade={() => {
              setPerfDegraded(true);
              onPerfDegrade?.();
            }}
          />
        )}
        {!isLowEnd && !isMobileOptimized && !reducedMotion && renderStyle !== "blueprint" && (renderStyle === "studio" || lightingMood === "golden_hour" || lightingMood === "late_night") && (
          <DustMotes desk={renderDesk} />
        )}
        <DimensionsProjectionBridge
          desk={renderDesk}
          labels={dimLabels}
          labelRefs={dimLabelRefs}
          selectedBox={selectedBox}
          selectedPillRef={selectedPillRef}
          eyeHorizonCm={eyeHorizonCm}
          eyeHorizonRef={eyeHorizonRef}
        />

        {/* Room Floor + Two Smoothly Polished Corner Walls */}
        <RoomArchitecture
          desk={renderDesk}
          deskItems={items}
          roomTheme={roomTheme}
          timeOfDay={timeOfDay}
          biasGlowColor={screenBiasColor}
          renderStyle={renderStyle}
          isLowEnd={isLowEnd}
          reducedMotion={reducedMotion}
          selectedRoomItemId={selectedRoomItemId}
          onSelectRoomItem={onSelectRoomItem}
          draggingRoomItemId={draggingRoomItemId}
          onDragRoomItemStart={handleRoomItemDragStart}
          roomItemGroupsRef={roomItemGroupsRef}
        />

        {/* Movable Desk Group — dragging or rotating moves all desk items together */}
        <group ref={deskGroupRef} position={[renderDesk.xCm * CM_TO_M, 0, renderDesk.zCm * CM_TO_M]} rotation={[0, deskRotY, 0]}>
          <group ref={deskMeshOnlyRef}>
            <DeskMesh
              desk={renderDesk}
              renderStyle={renderStyle}
              deskSelected={!snapshotMode && !selectedId}
              hideItems={hideItems}
              isLowEnd={isLowEnd}
              isDraggingRef={draggingTargetRef}
              onDeskPointerDown={handleDeskDragStart}
            />
          </group>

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
              visible={showCables && !draggingTarget && !nudging}
              renderStyle={renderStyle}
              isLowEnd={isLowEnd}
            />
          )}

          {!hideItems && !snapshotMode && clearanceReport && (
            <group visible={!draggingTarget && !nudging}>
              <ClearanceLayer
                clearance={clearanceReport}
                selectedId={selectedId}
                showAll={showClearances}
                pulseItemId={pulseItemId}
                isBlueprint={renderStyle === "blueprint"}
              />
            </group>
          )}

          {eyeHorizonCm !== null && !snapshotMode && !draggingTarget && !nudging && (
            <ForearmReachArc3D desk={renderDesk} />
          )}

          <DeskRulers3D
            desk={renderDesk}
            items={rulerItems}
            fitReport={fitReport}
            clearanceReport={clearanceReport}
            showRulers={rulersVisible && !draggingTarget && !nudging}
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
            deskMeshOnlyRef={deskMeshOnlyRef}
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
                allowPointLight={item.kind === "monitor" && item.id === primaryMonitorId}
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

        {/* Zero-raycast-overhead native pointer drag controller for desk items, desk, and resize handles */}
        {draggingTarget && (
          <DeskDragController
            draggingTarget={draggingTarget}
            desk={desk}
            floorPlane={floorPlane}
            getDragPlaneForItem={getDragPlaneForItem}
            toDeskLocalCm={toDeskLocalCm}
            itemsByIdRef={itemsByIdRef}
            dragStartClientRef={dragStartClientRef}
            dragOffsetRef={dragOffsetRef}
            resizeStateRef={resizeStateRef}
            resizeLiveRef={resizeLiveRef}
            lastEmittedRef={lastEmittedRef}
            deskDragFinalRef={deskDragFinalRef}
            dragLiveRef={dragLiveRef}
            wingPassengersRef={wingPassengersRef}
            snapGuidesRef={snapGuidesRef}
            lastSnapKeyRef={lastSnapKeyRef}
            edgeCrossedRef={edgeCrossedRef}
            lastFeedbackAtRef={lastFeedbackAtRef}
            onAlignSnap={onAlignSnap}
            onEdgeBump={onEdgeBump}
          />
        )}
        {draggingRoomItemId && (
          <RoomDragController
            roomDragRef={roomDragRef}
            roomItemGroupsRef={roomItemGroupsRef}
            reducedMotion={reducedMotion}
          />
        )}
      </Canvas>
      <DimensionsHtmlLayer labels={dimLabels} labelRefs={dimLabelRefs} />
      {showFloatingPill && floatingPillTarget && (
        <FloatingItemActionPill
          item={floatingPillTarget}
          unit={unit}
          fits={selectedItemFits}
          canRotate={floatingPillCanRotate}
          pillRef={selectedPillRef}
          onRotate={() => onRotateSelected?.()}
          onDuplicate={() => onDuplicateSelected?.()}
          onFocus={() => onFocusSelected?.()}
          onToggleLock={() => onToggleLockSelected?.()}
          onDelete={() => onDeleteSelected?.()}
        />
      )}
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
});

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
    env.dispose();
    pmrem.dispose();
    return () => {
      rt.dispose();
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

    gl.shadowMap.needsUpdate = true;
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
        shadow-bias={-0.00025}
        shadow-normalBias={0.02}
        shadow-radius={3}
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

const RoomArchitecture = memo(function RoomArchitecture({
  desk,
  deskItems = [],
  roomTheme,
  timeOfDay = null,
  biasGlowColor,
  renderStyle,
  isLowEnd,
  reducedMotion,
  selectedRoomItemId = null,
  onSelectRoomItem,
  draggingRoomItemId = null,
  onDragRoomItemStart,
  roomItemGroupsRef,
}: {
  desk: DeskSpec;
  deskItems?: readonly DeskItem[];
  roomTheme: RoomThemeSpec;
  timeOfDay?: number | null;
  biasGlowColor: string;
  renderStyle: RenderStyle;
  isLowEnd: boolean;
  reducedMotion: boolean;
  selectedRoomItemId?: string | null;
  onSelectRoomItem?: (id: string) => void;
  draggingRoomItemId?: string | null;
  onDragRoomItemStart?: (id: string, e: ThreeEvent<PointerEvent>) => void;
  roomItemGroupsRef?: React.MutableRefObject<Map<string, THREE.Group>>;
}) {
  const roomDims = resolveRoomDimensions(roomTheme, desk);
  const roomItems = useMemo(
    () => resolveRoomItems(roomTheme, desk, deskItems),
    [roomTheme, desk, deskItems],
  );
  const roomW = roomDims.widthCm * CM_TO_M;
  const roomD = roomDims.depthCm * CM_TO_M;
  const wallH = roomDims.heightCm * CM_TO_M;
  const deskHalfD = (desk.depthCm * CM_TO_M) / 2;
  const wallBackZ = -Math.max(deskHalfD + 0.55, roomD * 0.42);
  const wallFrontZ = wallBackZ + roomD;
  const wallLeftX = -roomW / 2;
  const wallRightX = roomW / 2;
  const roomCenterX = (wallLeftX + wallRightX) / 2;
  const roomCenterZ = (wallBackZ + wallFrontZ) / 2;
  const roomBoundsMemo = useMemo(
    () => ({
      wallBackZ,
      wallLeftX,
      wallRightX,
      wallFrontZ,
      roomCenterX,
      roomCenterZ,
      wallH,
    }),
    [wallBackZ, wallLeftX, wallRightX, wallFrontZ, roomCenterX, roomCenterZ, wallH],
  );
  const roomItemsStyleKey = useMemo(
    () => roomItems.map((it) => `${it.id}:${it.kind}:${it.mod ?? ""}:${it.color}:${it.accentColor}`).join("|"),
    [roomItems],
  );
  const isCozyBedroomScene =
    roomTheme.sceneMode === "cozy_bedroom" ||
    (!roomTheme.sceneMode && roomTheme.mood === "golden_hour");
  const roomRootRef = useRef<THREE.Group>(null);
  const propsGroupRef = useRef<THREE.Group>(null);
  const backWallGroupRef = useRef<THREE.Group>(null);
  const frontWallGroupRef = useRef<THREE.Group>(null);
  const leftWallGroupRef = useRef<THREE.Group>(null);
  const rightWallGroupRef = useRef<THREE.Group>(null);
  const ceilingRef = useRef<THREE.Mesh>(null);
  const backWallDecorRef = useRef<THREE.Group>(null);
  const leftWallDecorRef = useRef<THREE.Group>(null);
  const cornerSeamRefs = useRef<Array<THREE.Mesh | null>>([null, null, null, null]);
  useLayoutEffect(() => {
    const isInsideSelectableRoomItem = (node: THREE.Object3D): boolean => {
      let cur: THREE.Object3D | null = node;
      while (cur && cur !== roomRootRef.current) {
        if (cur.userData?.isSelectableRoomItem) return true;
        cur = cur.parent;
      }
      return false;
    };
    roomRootRef.current?.traverse((obj) => {
      if (isInsideSelectableRoomItem(obj)) return;
      if (
        obj instanceof THREE.Mesh ||
        obj instanceof THREE.Line ||
        obj instanceof THREE.Sprite ||
        obj instanceof THREE.GridHelper
      ) {
        obj.raycast = NOOP_RAYCAST;
      }
    });
  }, [roomTheme.mood, roomTheme.sceneMode, roomTheme.items, renderStyle]);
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
  const wallTex = useMemo(
    () => (!isToon ? getArchitecturalWallTexture(roomTheme.wallColor) : null),
    [isToon, roomTheme.wallColor],
  );

  useLayoutEffect(() => {
    applyRenderStyleToGroup(propsGroupRef.current, renderStyle);
  }, [renderStyle, roomTheme.mood, roomTheme.sceneMode, roomItemsStyleKey]);

  useEffect(() => {
    glowSettledRef.current = false;
  }, [biasGlowColor, roomTheme.accentColor, reducedMotion]);

  useFrame(({ camera, clock }, delta) => {
    // Architectural dollhouse cutaway: hide any wall (plus its trim, corner seams & wall-mounted items)
    // when the camera is outside/behind it so portrait & orbit views never get blocked by floating walls.
    const showBack = camera.position.z >= wallBackZ + 0.08;
    const showFront = camera.position.z <= wallFrontZ - 0.08;
    const showLeft = camera.position.x >= wallLeftX + 0.08;
    const showRight = camera.position.x <= wallRightX - 0.08;
    const showCeiling = camera.position.y <= wallH - 0.08;
    if (backWallGroupRef.current) backWallGroupRef.current.visible = showBack;
    if (frontWallGroupRef.current) frontWallGroupRef.current.visible = showFront;
    if (leftWallGroupRef.current) leftWallGroupRef.current.visible = showLeft;
    if (rightWallGroupRef.current) rightWallGroupRef.current.visible = showRight;
    if (ceilingRef.current) ceilingRef.current.visible = showCeiling;
    if (backWallDecorRef.current) backWallDecorRef.current.visible = showBack;
    if (leftWallDecorRef.current) leftWallDecorRef.current.visible = showLeft;
    const seams = cornerSeamRefs.current;
    if (seams[0]) seams[0].visible = showBack && showLeft;
    if (seams[1]) seams[1].visible = showBack && showRight;
    if (seams[2]) seams[2].visible = showFront && showLeft;
    if (seams[3]) seams[3].visible = showFront && showRight;
    if (roomItemGroupsRef) {
      for (let i = 0; i < roomItems.length; i++) {
        const it = roomItems[i]!;
        if (
          it.kind !== "door" &&
          it.kind !== "window" &&
          it.kind !== "mirror" &&
          it.kind !== "slat_panel" &&
          it.kind !== "wall_art"
        ) {
          continue;
        }
        const g = roomItemGroupsRef.current.get(it.id);
        if (!g) continue;
        if (it.id === draggingRoomItemId) {
          g.visible = true;
          continue;
        }
        const w = it.wall ?? "back";
        g.visible =
          w === "front" ? showFront : w === "left" ? showLeft : w === "right" ? showRight : showBack;
      }
    }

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

  const trimColor = isBlueprint ? "#164e8f" : isToon ? "#1a2230" : roomTheme.mood === "golden_hour" ? "#2a1d17" : roomTheme.mood === "studio_overcast" ? "#27303f" : "#141820";
  const ceilingColor = isBlueprint ? "#071c3f" : roomTheme.mood === "golden_hour" ? "#2f231e" : roomTheme.mood === "studio_overcast" ? "#394254" : "#141a26";

  return (
    <group ref={roomRootRef}>
      {/* Finite boxed floor */}
      <mesh position={[roomCenterX, 0, roomCenterZ]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[roomW, roomD]} />
        <meshStandardMaterial
          color={isToon || isBlueprint ? "#ffffff" : effectiveFloorColor}
          map={toonFloorMap}
          roughness={isToon || isBlueprint ? 0.92 : 0.56}
          metalness={isToon || isBlueprint ? 0.04 : 0.12}
        />
      </mesh>
      <gridHelper
        visible={isBlueprint}
        args={[Math.max(roomW, roomD), Math.round(Math.max(roomW, roomD) * 5), "#38bdf8", "#133b76"]}
        position={[roomCenterX, 0.001, roomCenterZ]}
      />
      {/* Back wall group (wall + caustics + baseboard + crown; cleanly cuts away when camera is behind) */}
      <group ref={backWallGroupRef}>
        <mesh position={[roomCenterX, wallH / 2, wallBackZ]} receiveShadow>
          <planeGeometry args={[roomW, wallH]} />
          <meshStandardMaterial
            color={isToon || isBlueprint ? "#ffffff" : effectiveWallColor}
            map={toonWallMap ?? wallTex}
            roughness={isToon || isBlueprint ? 0.92 : 0.56}
            metalness={isToon || isBlueprint ? 0.02 : 0.04}
          />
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
        <mesh position={[roomCenterX, 0.035, wallBackZ + 0.006]} receiveShadow>
          <boxGeometry args={[roomW, 0.07, 0.012]} />
          <meshStandardMaterial color={trimColor} roughness={0.4} metalness={0.35} />
        </mesh>
        <mesh position={[roomCenterX, wallH - 0.03, wallBackZ + 0.008]}>
          <boxGeometry args={[roomW, 0.06, 0.016]} />
          <meshStandardMaterial color={trimColor} roughness={0.45} metalness={0.25} />
        </mesh>
      </group>
      {/* Left wall group (cleanly cuts away when camera is left of room) */}
      <group ref={leftWallGroupRef}>
        <mesh position={[wallLeftX, wallH / 2, roomCenterZ]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
          <planeGeometry args={[roomD, wallH]} />
          <meshStandardMaterial
            color={isToon || isBlueprint ? "#ffffff" : effectiveWallColor}
            map={toonWallMap ?? wallTex}
            roughness={isToon || isBlueprint ? 0.92 : 0.56}
            metalness={isToon || isBlueprint ? 0.02 : 0.04}
          />
        </mesh>
        <mesh position={[wallLeftX + 0.006, 0.035, roomCenterZ]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
          <boxGeometry args={[roomD, 0.07, 0.012]} />
          <meshStandardMaterial color={trimColor} roughness={0.4} metalness={0.35} />
        </mesh>
        <mesh position={[wallLeftX + 0.008, wallH - 0.03, roomCenterZ]} rotation={[0, Math.PI / 2, 0]}>
          <boxGeometry args={[roomD, 0.06, 0.016]} />
          <meshStandardMaterial color={trimColor} roughness={0.45} metalness={0.25} />
        </mesh>
      </group>
      {/* Right wall group (cleanly cuts away when camera is right of room) */}
      <group ref={rightWallGroupRef}>
        <mesh position={[wallRightX, wallH / 2, roomCenterZ]} rotation={[0, -Math.PI / 2, 0]} receiveShadow>
          <planeGeometry args={[roomD, wallH]} />
          <meshStandardMaterial
            color={isToon || isBlueprint ? "#ffffff" : effectiveWallColor}
            map={toonWallMap ?? wallTex}
            roughness={isToon || isBlueprint ? 0.92 : 0.56}
            metalness={isToon || isBlueprint ? 0.02 : 0.04}
          />
        </mesh>
        <mesh position={[wallRightX - 0.006, 0.035, roomCenterZ]} rotation={[0, -Math.PI / 2, 0]} receiveShadow>
          <boxGeometry args={[roomD, 0.07, 0.012]} />
          <meshStandardMaterial color={trimColor} roughness={0.4} metalness={0.35} />
        </mesh>
        <mesh position={[wallRightX - 0.008, wallH - 0.03, roomCenterZ]} rotation={[0, -Math.PI / 2, 0]}>
          <boxGeometry args={[roomD, 0.06, 0.016]} />
          <meshStandardMaterial color={trimColor} roughness={0.45} metalness={0.25} />
        </mesh>
      </group>
      {/* Front wall group (cleanly cuts away when camera is in front of room) */}
      <group ref={frontWallGroupRef}>
        <mesh position={[roomCenterX, wallH / 2, wallFrontZ]} rotation={[0, Math.PI, 0]} receiveShadow>
          <planeGeometry args={[roomW, wallH]} />
          <meshStandardMaterial
            color={isToon || isBlueprint ? "#ffffff" : effectiveWallColor}
            map={toonWallMap ?? wallTex}
            roughness={isToon || isBlueprint ? 0.92 : 0.56}
            metalness={isToon || isBlueprint ? 0.02 : 0.04}
          />
        </mesh>
        <mesh position={[roomCenterX, 0.035, wallFrontZ - 0.006]} rotation={[0, Math.PI, 0]} receiveShadow>
          <boxGeometry args={[roomW, 0.07, 0.012]} />
          <meshStandardMaterial color={trimColor} roughness={0.4} metalness={0.35} />
        </mesh>
        <mesh position={[roomCenterX, wallH - 0.03, wallFrontZ - 0.008]} rotation={[0, Math.PI, 0]}>
          <boxGeometry args={[roomW, 0.06, 0.016]} />
          <meshStandardMaterial color={trimColor} roughness={0.45} metalness={0.25} />
        </mesh>
      </group>
      {/* Ceiling (cleanly cuts away when viewing from above) */}
      <mesh ref={ceilingRef} position={[roomCenterX, wallH, roomCenterZ]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[roomW, roomD]} />
        <meshStandardMaterial
          color={ceilingColor}
          roughness={0.94}
          metalness={0.02}
        />
      </mesh>
      {/* Crisp vertical corner seams (Toon ink / Blueprint CAD) — only visible when both adjacent walls show */}
      {(isToon || isBlueprint) && ([
        [wallLeftX + 0.008, wallBackZ + 0.008],
        [wallRightX - 0.008, wallBackZ + 0.008],
        [wallLeftX + 0.008, wallFrontZ - 0.008],
        [wallRightX - 0.008, wallFrontZ - 0.008],
      ] as [number, number][]).map(([cx, cz], idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            cornerSeamRefs.current[idx] = el;
          }}
          position={[cx, wallH / 2, cz]}
        >
          <boxGeometry args={[0.014, wallH, 0.014]} />
          <meshBasicMaterial color={isBlueprint ? "#38bdf8" : "#090b10"} />
        </mesh>
      ))}
      {/* Procedural Room Props (Area Rug, Back-Wall Shelf + Planter/Books, Pegboard, Framed Prints) */}
      <group ref={propsGroupRef}>
        {/* User-editable dynamic room furniture, doors, windows, curtains & decor */}
        <RoomItemsRenderer
          items={roomItems}
          bounds={roomBoundsMemo}
          renderStyle={renderStyle}
          isLowEnd={isLowEnd}
          selectedRoomItemId={selectedRoomItemId}
          onSelectRoomItem={onSelectRoomItem}
          draggingRoomItemId={draggingRoomItemId}
          onDragRoomItemStart={onDragRoomItemStart}
          itemGroupsRef={roomItemGroupsRef}
        />

        {/* Back-wall fixed decor (hides cleanly with back wall cutaway) */}
        <group ref={backWallDecorRef}>
          {/* Cozy Bedroom In-Frame Back-Wall Window Diorama */}
          {isCozyBedroomScene && (
            <GoldenHourWindowScenery
              wallBackZ={wallBackZ}
              wallLeftX={wallLeftX}
              isBlueprint={isBlueprint}
              isToon={isToon}
              isLowEnd={isLowEnd}
              reducedMotion={reducedMotion}
            />
          )}

        {/* Right Back-Wall Warm Framed Art (Bedroom only — avoids colliding with slat/window walls) */}
        {roomTheme.mood === "golden_hour" && (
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
        )}

        {/* Back-Wall Floating Shelf + Books + Geometric Planter (Bedroom only) */}
        {roomTheme.mood === "golden_hour" && (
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
            <FloatingShelfTrailingVine reducedMotion={reducedMotion} />
          </group>
        )}
        </group>

        {/* Left-Wall Framed Minimal Geometric Prints (hides cleanly with left wall cutaway) */}
        <group ref={leftWallDecorRef}>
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
const TOON_STREAK_ANGLES = Array.from({ length: 8 }, (_, i) => (i / 8) * Math.PI * 2 + 0.2);
const TOON_GLINT_SPECS: ReadonlyArray<readonly [number, number, number, number]> = [
  [0.15, 0.14, 0.16, 1.0],
  [1.22, 0.17, 0.13, 0.85],
  [2.28, 0.12, 0.18, 0.92],
  [3.35, 0.16, 0.14, 0.8],
  [4.42, 0.15, 0.17, 0.95],
  [5.48, 0.13, 0.15, 0.88],
];

function DragPositionSync({
  itemGroupsRef,
  deskGroupRef,
  deskMeshOnlyRef,
  dragLiveRef,
  deskDragFinalRef,
  draggingTargetRef,
  resizeLiveRef,
  reducedMotion,
}: {
  itemGroupsRef: { current: Map<string, THREE.Group> };
  deskGroupRef: { current: THREE.Group | null };
  deskMeshOnlyRef: { current: THREE.Group | null };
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
        deskMeshOnlyRef.current?.scale.set(sx, 1, sz);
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
  dprCapped,
  usePostEffects,
  renderStyle,
}: {
  liteMode: boolean;
  isLowEnd: boolean;
  isMobileOptimized: boolean;
  dprCapped: boolean;
  usePostEffects: boolean;
  renderStyle: RenderStyle;
}) {
  const { gl, scene, setDpr } = useThree();
  useEffect(() => {
    const deviceDpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    const nextDpr =
      liteMode || isLowEnd || dprCapped
        ? Math.min(deviceDpr, 1)
        : Math.min(deviceDpr, isMobileOptimized ? 1.25 : 1.75);
    setDpr(nextDpr);
    gl.setPixelRatio(nextDpr);
    gl.shadowMap.enabled = !liteMode;
    if (!liteMode) gl.shadowMap.needsUpdate = true;
    gl.toneMapping =
      !usePostEffects && renderStyle === "studio"
        ? THREE.ACESFilmicToneMapping
        : THREE.NoToneMapping;
    gl.toneMappingExposure = !usePostEffects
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
        ? !usePostEffects
          ? 1.28
          : 1.18
        : !usePostEffects
          ? 0.82
          : 0.72;
  }, [gl, scene, setDpr, liteMode, isLowEnd, isMobileOptimized, dprCapped, usePostEffects, renderStyle]);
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
      puffProgressRef.current = Math.min(1, puffProgressRef.current + Math.min(delta, 0.05) * 3.1);
      const t = puffProgressRef.current;
      const easeOut = 1 - Math.pow(1 - t, 3);
      const easeFast = 1 - Math.pow(1 - t, 4);
      const fade = Math.max(0, 1 - Math.pow(t, 1.7));

      // Child 0: flat crisp impact ring on the surface
      const ringMesh = pg.children[0] as THREE.Mesh | undefined;
      if (ringMesh) {
        const ringScale = 0.45 + easeOut * 2.35;
        ringMesh.scale.set(ringScale, ringScale, 1);
        const mat = ringMesh.material as THREE.MeshBasicMaterial;
        mat.opacity = fade * 0.62;
        ringMesh.visible = t < 0.96;
      }

      // Children 1..8: comic radial speed-line streaks
      const streakStart = 1;
      for (let i = 0; i < TOON_STREAK_ANGLES.length; i++) {
        const mesh = pg.children[streakStart + i] as THREE.Mesh | undefined;
        if (!mesh) continue;
        const ang = TOON_STREAK_ANGLES[i]!;
        const r = 0.045 + easeFast * 0.21;
        const stretch = t < 0.28 ? 0.5 + (t / 0.28) * 1.1 : Math.max(0.05, (1 - (t - 0.28) / 0.72) * 1.6);
        const thin = Math.max(0.05, 1 - t * 0.85);
        mesh.position.set(Math.cos(ang) * r, 0.008, Math.sin(ang) * r);
        mesh.rotation.set(-Math.PI / 2, 0, -ang);
        mesh.scale.set(stretch, thin, 1);
        const mat = mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = fade * 0.85;
        mesh.visible = t < 0.95;
      }

      // Children 9..14: tiny crisp cel-shaded diamond glints popping in parabolic arcs
      const glintStart = streakStart + TOON_STREAK_ANGLES.length;
      for (let i = 0; i < TOON_GLINT_SPECS.length; i++) {
        const mesh = pg.children[glintStart + i] as THREE.Mesh | undefined;
        if (!mesh) continue;
        const [ang, peakH, radius, sizeMul] = TOON_GLINT_SPECS[i]!;
        const r = 0.03 + easeOut * radius;
        const y = 0.015 + Math.sin(t * Math.PI) * peakH;
        const s = (t < 0.2 ? t / 0.2 : Math.max(0.001, 1 - (t - 0.2) / 0.8)) * sizeMul;
        mesh.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
        mesh.rotation.set(t * 5.2 + i, t * 6.8 + i, 0);
        mesh.scale.setScalar(s);
        const mat = mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = fade * 0.92;
        mesh.visible = t < 0.96;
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
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0]} visible={false}>
            <ringGeometry args={[0.044, 0.056, 32]} />
            <meshBasicMaterial color="#f6b16a" transparent opacity={0.62} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
          {TOON_STREAK_ANGLES.map((_, idx) => (
            <mesh key={`streak-${idx}`} visible={false}>
              <planeGeometry args={[0.052, 0.009]} />
              <meshBasicMaterial
                color={idx % 2 === 0 ? "#f5f4f0" : "#f6b16a"}
                transparent
                opacity={0.85}
                depthWrite={false}
                side={THREE.DoubleSide}
              />
            </mesh>
          ))}
          {TOON_GLINT_SPECS.map((_, idx) => (
            <mesh key={`glint-${idx}`} visible={false}>
              <octahedronGeometry args={[0.011, 0]} />
              <meshBasicMaterial
                color={idx % 2 === 0 ? "#f6b16a" : "#f5f4f0"}
                transparent
                opacity={0.92}
                depthWrite={false}
              />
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
  const rgbGlowTex = useMemo(() => getRgbGlowTexture(), []);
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
              {/* Sleek anodized aluminum channel + glowing LED diffuser tucked under rear edge */}
              <mesh position={[0, h - topThickness - 0.004, -d / 2 + 0.012]}>
                <boxGeometry args={[Math.max(0.4, w - 0.06), 0.006, 0.014]} />
                <meshStandardMaterial color="#151922" roughness={0.45} metalness={0.65} />
              </mesh>
              <mesh position={[0, h - topThickness - 0.008, -d / 2 + 0.008]} userData={{ skipToon: true, skipOutline: true }}>
                <boxGeometry args={[Math.max(0.4, w - 0.07), 0.005, 0.008]} />
                <meshStandardMaterial
                  color={desk.ledColor ?? "#38bdf8"}
                  emissive={desk.ledColor ?? "#38bdf8"}
                  emissiveIntensity={2.6}
                  roughness={0.2}
                  toneMapped={false}
                />
              </mesh>
              {/* Left & right side under-edge diffuser strips (cleanly inset under desk lip) */}
              {[-w / 2 + 0.012, w / 2 - 0.012].map((lx, idx) => (
                <mesh key={idx} position={[lx, h - topThickness - 0.008, 0]} userData={{ skipToon: true, skipOutline: true }}>
                  <boxGeometry args={[0.006, 0.005, Math.max(0.24, d - 0.06)]} />
                  <meshStandardMaterial
                    color={desk.ledColor ?? "#38bdf8"}
                    emissive={desk.ledColor ?? "#38bdf8"}
                    emissiveIntensity={2.4}
                    roughness={0.2}
                    toneMapped={false}
                  />
                </mesh>
              ))}
              {/* Subtle under-desk floor glow spill tucked cleanly within desk footprint */}
              <mesh position={[0, 0.008, 0]} rotation={[-Math.PI / 2, 0, 0]} userData={{ skipToon: true, skipOutline: true }}>
                <planeGeometry args={[w * 1.04, d * 1.08]} />
                <meshBasicMaterial
                  map={rgbGlowTex}
                  color={desk.ledColor ?? "#38bdf8"}
                  transparent
                  opacity={0.18}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                  toneMapped={false}
                />
              </mesh>
              {/* Dual rear bias point lights for even real-light wash on the back wall & underside */}
              {!isLowEnd && (
                <>
                  <pointLight
                    position={[-w * 0.28, h - topThickness - 0.06, -d / 2 - 0.08]}
                    color={desk.ledColor ?? "#38bdf8"}
                    intensity={1.35}
                    distance={2.6}
                    decay={1.8}
                  />
                  <pointLight
                    position={[w * 0.28, h - topThickness - 0.06, -d / 2 - 0.08]}
                    color={desk.ledColor ?? "#38bdf8"}
                    intensity={1.35}
                    distance={2.6}
                    decay={1.8}
                  />
                </>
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
        resolutionScale: 0.5,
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
      noise.blendMode.opacity.value = 0;

      effectPass = new EffectPass(camera, bloom, toneMapping, vignette);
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
    fx.noise.blendMode.opacity.value = 0;
  }, [isMobileOptimized, isToon, isBlueprint]);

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
    // During drags, skip the fullscreen post chain (Bloom/Vignette/Noise) — plain render
    // with matched tone-mapping keeps pointer tracking at full display refresh rate.
    if (suspended) {
      gl.render(scene, camera);
      return;
    }
    composer.render(delta);
  }, 1);

  return null;
}

function AmbientAnimationTicker({ active, intervalMs = 50 }: { active: boolean; intervalMs?: number }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setInterval> | null = null;
    const start = () => {
      if (timer || document.hidden) return;
      timer = setInterval(() => {
        if (!document.hidden) invalidate();
      }, intervalMs);
    };
    const stop = () => {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    };
    const onVis = () => {
      if (document.hidden) stop();
      else {
        invalidate();
        start();
      }
    };
    start();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [active, intervalMs, invalidate]);
  return null;
}

function SmartShadowBaker({
  frozen,
  bakeDeps,
}: {
  frozen: boolean;
  bakeDeps: readonly unknown[];
}) {
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    // Directional/spot shadows are view-independent: never re-render shadow maps
    // on camera orbit or idle frames — only bake when geometry or lighting changes.
    gl.shadowMap.autoUpdate = false;
    return () => {
      gl.shadowMap.autoUpdate = true;
    };
  }, [gl]);

  useEffect(() => {
    if (frozen) return;
    gl.shadowMap.needsUpdate = true;
    invalidate();
    // Follow-up bake next frame to catch newly mounted async/memoized meshes
    const raf = requestAnimationFrame(() => {
      gl.shadowMap.needsUpdate = true;
      invalidate();
    });
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, invalidate, frozen, ...bakeDeps]);

  return null;
}

function FpsGuardrail({
  active = true,
  onCapDpr,
  onDegrade,
}: {
  active?: boolean;
  onCapDpr?: () => void;
  onDegrade: () => void;
}) {
  const sampleRef = useRef({
    elapsed: 0,
    frames: 0,
    warmup: 0,
    lowWindows: 0,
    dprCapped: false,
    triggered: false,
  });

  useFrame((_, delta) => {
    const st = sampleRef.current;
    if (!active || st.triggered) return;
    if (typeof document !== "undefined" && document.hidden) {
      st.elapsed = 0;
      st.frames = 0;
      st.lowWindows = 0;
      return;
    }
    if (delta > 0.18) return;
    if (st.warmup < 2.5) {
      st.warmup += delta;
      return;
    }
    st.elapsed += delta;
    st.frames += 1;
    if (st.elapsed >= 1.2) {
      const fps = st.frames / st.elapsed;
      st.elapsed = 0;
      st.frames = 0;
      if (!st.dprCapped && fps < 34) {
        st.lowWindows += 1;
        if (st.lowWindows >= 2) {
          st.dprCapped = true;
          st.lowWindows = 0;
          onCapDpr?.();
        }
      } else if (st.dprCapped && fps < 22) {
        st.lowWindows += 1;
        if (st.lowWindows >= 2) {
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
  roomTheme,
  cameraMode,
  resetRevision,
  controlsEnabled,
  cameraKeyboardEnabled = false,
  cameraShortcutsEnabled = true,
  touchInteractionMode = "orbit",
  isMobileOptimized = false,
  reducedMotion,
  hasSelection,
  selectedId = null,
  selectedRoomItemId = null,
  focusItemSignal,
  sheetOpenOffset = false,
  cameraInteractingRef,
  onCameraInteractStart,
}: {
  desk: DeskSpec;
  items: readonly DeskItem[];
  roomTheme: RoomThemeSpec;
  cameraMode: CameraMode;
  resetRevision: number;
  controlsEnabled: boolean;
  cameraKeyboardEnabled?: boolean;
  cameraShortcutsEnabled?: boolean;
  touchInteractionMode?: "orbit" | "pan" | "move";
  isMobileOptimized?: boolean;
  reducedMotion: boolean;
  hasSelection: boolean;
  selectedId?: string | null;
  selectedRoomItemId?: string | null;
  focusItemSignal?: { itemId: string; seq: number } | null;
  sheetOpenOffset?: boolean;
  cameraInteractingRef?: React.MutableRefObject<boolean>;
  onCameraInteractStart?: () => void;
}) {
  const { camera, gl, size, invalidate } = useThree();
  const controlsRef = useRef<OrbitControls | null>(null);
  const presetTransitionRef = useRef(true);
  const focusItemIdRef = useRef<string | null>(null);
  const focusRoomItemIdRef = useRef<string | null>(null);
  const sweepPhaseRef = useRef(0);
  const pressedKeysRef = useRef(new Set<string>());
  const shiftHeldRef = useRef(false);
  const altPanRef = useRef(false);
  const clampBoundsRef = useRef({ minX: -2.4, maxX: 2.4, maxY: 2.35, minZ: -1.6, maxZ: 2.0 });
  const touchInteractionModeRef = useRef(touchInteractionMode);
  touchInteractionModeRef.current = touchInteractionMode;
  const deskTopY = desk.heightCm * CM_TO_M;
  const prevSheetOffsetRef = useRef(sheetOpenOffset);

  const roomDims = useMemo(() => resolveRoomDimensions(roomTheme, desk), [roomTheme, desk]);
  const roomW = roomDims.widthCm * CM_TO_M;
  const roomD = roomDims.depthCm * CM_TO_M;
  const wallH = roomDims.heightCm * CM_TO_M;
  const deskHalfD = (desk.depthCm * CM_TO_M) / 2;
  const wallBackZ = -Math.max(deskHalfD + 0.55, roomD * 0.42);
  const wallFrontZ = wallBackZ + roomD;
  const wallLeftX = -roomW / 2;
  const wallRightX = roomW / 2;
  const roomCenterX = (wallLeftX + wallRightX) / 2;
  const roomCenterZ = (wallBackZ + wallFrontZ) / 2;

  useEffect(() => {
    if (prevSheetOffsetRef.current !== sheetOpenOffset) {
      const opened = sheetOpenOffset;
      prevSheetOffsetRef.current = sheetOpenOffset;
      if (size.width < 900 && cameraMode !== "top") {
        const controls = controlsRef.current;
        if (controls && !presetTransitionRef.current) {
          controls.target.y = THREE.MathUtils.clamp(
            controls.target.y + (opened ? -0.28 : 0.28),
            0.05,
            clampBoundsRef.current.maxY,
          );
          controls.update();
        }
        invalidate();
      }
    }
  }, [sheetOpenOffset, size.width, cameraMode, invalidate]);

  // Sync dynamic maxDistance, floor-plane vs top-down panning, room clamp bounds, and mobile touch gestures
  useEffect(() => {
    clampBoundsRef.current = {
      minX: wallLeftX + 0.12,
      maxX: wallRightX - 0.12,
      maxY: Math.max(1.85, wallH - 0.45),
      minZ: wallBackZ + 0.12,
      maxZ: wallFrontZ - 0.12,
    };
    const controls = controlsRef.current;
    if (!controls) return;
    controls.maxDistance = Math.max(8.5, Math.hypot(roomW, roomD) * 1.55);
    controls.screenSpacePanning = cameraMode === "top";
    controls.rotateSpeed = isMobileOptimized ? 0.68 : 0.88;
    controls.panSpeed = isMobileOptimized ? 1.15 : 1.45;
    controls.touches.ONE = touchInteractionMode === "pan" ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
    controls.touches.TWO = THREE.TOUCH.DOLLY_PAN;
  }, [roomW, roomD, wallH, wallLeftX, wallRightX, wallBackZ, wallFrontZ, cameraMode, touchInteractionMode, isMobileOptimized]);

  useEffect(() => {
    const isInputFocused = (target: EventTarget | null) => {
      const el = target as HTMLElement | null;
      return Boolean(
        el &&
          (el.tagName === "INPUT" ||
            el.tagName === "TEXTAREA" ||
            el.tagName === "SELECT" ||
            el.isContentEditable),
      );
    };
    const isArrow = (key: string) =>
      key === "ArrowLeft" || key === "ArrowRight" || key === "ArrowUp" || key === "ArrowDown";
    const isDedicatedCamKey = (code: string) =>
      code === "BracketLeft" ||
      code === "BracketRight" ||
      code === "Minus" ||
      code === "Equal";

    const onKeyDown = (e: KeyboardEvent) => {
      if (isInputFocused(e.target)) return;
      if (e.key === "Shift") {
        shiftHeldRef.current = true;
        return;
      }

      // Alt/Option + Left-Drag pans without overlapping Space (laptop lid)
      if (e.key === "Alt" && !e.repeat && cameraShortcutsEnabled) {
        altPanRef.current = true;
        const controls = controlsRef.current;
        if (controls) {
          controls.mouseButtons.LEFT = THREE.MOUSE.PAN;
        }
        document.body.style.cursor = "grab";
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (!cameraShortcutsEnabled) return;

      // V focuses currently selected desk item or room item (or frames desk)
      if (e.code === "KeyV" && !e.repeat) {
        e.preventDefault();
        if (selectedId) {
          focusItemIdRef.current = selectedId;
          focusRoomItemIdRef.current = null;
        } else if (selectedRoomItemId) {
          focusRoomItemIdRef.current = selectedRoomItemId;
          focusItemIdRef.current = null;
        } else {
          focusItemIdRef.current = null;
          focusRoomItemIdRef.current = null;
        }
        presetTransitionRef.current = true;
        invalidate();
        return;
      }

      // Dedicated non-overlapping camera elevation ([ / ]) and zoom (- / =)
      if (isDedicatedCamKey(e.code)) {
        e.preventDefault();
        shiftHeldRef.current = e.shiftKey;
        pressedKeysRef.current.add(e.code);
        presetTransitionRef.current = false;
        focusItemIdRef.current = null;
        focusRoomItemIdRef.current = null;
        invalidate();
        return;
      }

      if (cameraKeyboardEnabled && isArrow(e.key)) {
        e.preventDefault();
        shiftHeldRef.current = e.shiftKey;
        pressedKeysRef.current.add(e.key);
        presetTransitionRef.current = false;
        focusItemIdRef.current = null;
        focusRoomItemIdRef.current = null;
        invalidate();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Shift") {
        shiftHeldRef.current = false;
        return;
      }
      if (e.key === "Alt") {
        if (altPanRef.current) {
          altPanRef.current = false;
          const controls = controlsRef.current;
          if (controls) {
            controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
          }
          document.body.style.cursor = "";
        }
        return;
      }
      if (isDedicatedCamKey(e.code)) {
        pressedKeysRef.current.delete(e.code);
      }
      if (isArrow(e.key)) {
        pressedKeysRef.current.delete(e.key);
      }
    };

    const onBlur = () => {
      pressedKeysRef.current.clear();
      shiftHeldRef.current = false;
      if (altPanRef.current) {
        altPanRef.current = false;
        const controls = controlsRef.current;
        if (controls) controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
        document.body.style.cursor = "";
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      pressedKeysRef.current.clear();
      shiftHeldRef.current = false;
      if (altPanRef.current) {
        altPanRef.current = false;
        const controls = controlsRef.current;
        if (controls) controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
        document.body.style.cursor = "";
      }
    };
  }, [cameraKeyboardEnabled, cameraShortcutsEnabled, selectedId, selectedRoomItemId, invalidate]);

  useEffect(() => {
    if (!focusItemSignal) return;
    const isDeskItem = items.some((it) => it.id === focusItemSignal.itemId);
    if (isDeskItem) {
      focusItemIdRef.current = focusItemSignal.itemId;
      focusRoomItemIdRef.current = null;
    } else {
      focusItemIdRef.current = null;
      focusRoomItemIdRef.current = focusItemSignal.itemId;
    }
    presetTransitionRef.current = true;
    invalidate();
  }, [focusItemSignal, items, invalidate]);

  useEffect(() => {
    if (!camera || !gl?.domElement) return;
    const domEl = gl.domElement;
    const controls = new OrbitControls(camera, domEl);
    controls.enableRotate = true;
    controls.enableDamping = true;
    controls.dampingFactor = 0.24;
    controls.rotateSpeed = 0.88;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.minPolarAngle = 0.05;
    controls.enablePan = true;
    controls.screenSpacePanning = cameraMode === "top";
    controls.panSpeed = 1.45;
    controls.enableZoom = true;
    controls.zoomSpeed = 1.05;
    controls.zoomToCursor = true;
    controls.minDistance = 0.38;
    controls.maxDistance = Math.max(8.5, Math.hypot(roomW, roomD) * 1.55);

    const applyCoupledClamp = () => {
      const b = clampBoundsRef.current;
      const clampedX = THREE.MathUtils.clamp(controls.target.x, b.minX, b.maxX);
      const clampedY = THREE.MathUtils.clamp(controls.target.y, 0.05, b.maxY);
      const clampedZ = THREE.MathUtils.clamp(controls.target.z, b.minZ, b.maxZ);
      const dx = clampedX - controls.target.x;
      const dy = clampedY - controls.target.y;
      const dz = clampedZ - controls.target.z;
      if (dx !== 0 || dy !== 0 || dz !== 0) {
        controls.target.set(clampedX, clampedY, clampedZ);
        camera.position.x += dx;
        camera.position.y += dy;
        camera.position.z += dz;
      }
      if (camera.position.y < 0.14) {
        camera.position.y = 0.14;
      }
    };

    const onStart = () => {
      presetTransitionRef.current = false;
      focusItemIdRef.current = null;
      focusRoomItemIdRef.current = null;
      if (cameraInteractingRef) cameraInteractingRef.current = true;
      onCameraInteractStart?.();
    };
    const onEnd = () => {
      if (cameraInteractingRef) cameraInteractingRef.current = false;
    };
    const onChange = () => {
      applyCoupledClamp();
      invalidate();
    };
    controls.addEventListener("start", onStart);
    controls.addEventListener("end", onEnd);
    controls.addEventListener("change", onChange);
    controlsRef.current = controls;

    // Capture-phase wheel handler for 1:1 trackpad pinch-zoom + 2-finger / Shift+scroll floor panning
    const onWheelCapture = (e: WheelEvent) => {
      if (!controls.enabled) return;

      // Trackpad pinch-to-zoom (ctrlKey): smooth exponential zoom anchored to cursor
      if (e.ctrlKey) {
        e.preventDefault();
        e.stopImmediatePropagation();
        presetTransitionRef.current = false;
        focusItemIdRef.current = null;
        focusRoomItemIdRef.current = null;
        _camOffset.copy(camera.position).sub(controls.target);
        const currentDist = _camOffset.length();
        if (currentDist > 1e-4) {
          const factor = Math.exp(THREE.MathUtils.clamp(e.deltaY, -60, 60) * 0.0085);
          const nextDist = THREE.MathUtils.clamp(currentDist * factor, controls.minDistance, controls.maxDistance);
          const ratio = nextDist / currentDist;
          const rect = domEl.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            _bridgeNdc.set(
              ((e.clientX - rect.left) / rect.width) * 2 - 1,
              -((e.clientY - rect.top) / rect.height) * 2 + 1,
            );
            _bridgeRaycaster.setFromCamera(_bridgeNdc, camera);
            camera.getWorldDirection(_roomDragNormal);
            _roomDragPlane.setFromNormalAndCoplanarPoint(_roomDragNormal, controls.target);
            if (_bridgeRaycaster.ray.intersectPlane(_roomDragPlane, _bridgeHit)) {
              controls.target.lerpVectors(_bridgeHit, controls.target, ratio);
              camera.position.lerpVectors(_bridgeHit, camera.position, ratio);
              applyCoupledClamp();
              invalidate();
              return;
            }
          }
          _camOffset.multiplyScalar(ratio);
          camera.position.copy(controls.target).add(_camOffset);
          applyCoupledClamp();
          invalidate();
        }
        return;
      }

      // Two-finger swipe with horizontal component or Shift+scroll: direct 1:1 floor-plane pan (no double-damping)
      if (e.shiftKey || Math.abs(e.deltaX) > 0) {
        e.preventDefault();
        e.stopImmediatePropagation();
        presetTransitionRef.current = false;
        focusItemIdRef.current = null;
        focusRoomItemIdRef.current = null;
        const modeMul = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 120 : 1;
        const dx = e.deltaX * modeMul;
        const dy = e.deltaY * modeMul;
        const dist = camera.position.distanceTo(controls.target);
        const scale = Math.max(0.0014, dist * 0.00155);
        _camRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
        if (controls.screenSpacePanning) {
          _camForward.setFromMatrixColumn(camera.matrixWorld, 1).normalize();
        } else {
          camera.getWorldDirection(_camForward);
          _camForward.y = 0;
          if (_camForward.lengthSq() < 1e-4) _camForward.set(0, 0, -1);
          else _camForward.normalize();
        }
        const moveX = _camRight.x * dx * scale + _camForward.x * -dy * scale;
        const moveY = _camRight.y * dx * scale + _camForward.y * -dy * scale;
        const moveZ = _camRight.z * dx * scale + _camForward.z * -dy * scale;
        controls.target.x += moveX;
        controls.target.y += moveY;
        controls.target.z += moveZ;
        camera.position.x += moveX;
        camera.position.y += moveY;
        camera.position.z += moveZ;
        applyCoupledClamp();
        invalidate();
      }
    };
    domEl.addEventListener("wheel", onWheelCapture, { passive: false, capture: true });

    // BGMI/PUBG-style split-screen touch controls: right half rotates, left half drags/pans
    const onTouchZonePointerDown = (e: PointerEvent) => {
      if (e.pointerType !== "touch") return;
      if (touchInteractionModeRef.current === "pan") {
        controls.touches.ONE = THREE.TOUCH.PAN;
        return;
      }
      const rect = domEl.getBoundingClientRect();
      const isRightHalf = e.clientX >= rect.left + rect.width * 0.5;
      controls.touches.ONE = isRightHalf ? THREE.TOUCH.ROTATE : THREE.TOUCH.PAN;
    };
    domEl.addEventListener("pointerdown", onTouchZonePointerDown, { capture: true });

    if (isDirectorMode()) {
      window.__kerfDirectorCamera = {
        set(pos, target, fov) {
          directorCameraOverride.active = true;
          directorCameraOverride.pos = [pos[0], pos[1], pos[2]];
          directorCameraOverride.target = [target[0], target[1], target[2]];
          directorCameraOverride.fov = fov;
          presetTransitionRef.current = false;
          focusItemIdRef.current = null;
          focusRoomItemIdRef.current = null;
          camera.position.set(pos[0], pos[1], pos[2]);
          controls.target.set(target[0], target[1], target[2]);
          if (fov && camera instanceof THREE.PerspectiveCamera && Math.abs(camera.fov - fov) > 0.01) {
            camera.fov = fov;
            camera.updateProjectionMatrix();
          }
          controls.update();
          invalidate();
        },
        clear() {
          directorCameraOverride.active = false;
          directorCameraOverride.fov = undefined;
          invalidate();
        },
        get() {
          return {
            pos: [camera.position.x, camera.position.y, camera.position.z],
            target: [controls.target.x, controls.target.y, controls.target.z],
            fov: camera instanceof THREE.PerspectiveCamera ? camera.fov : 36,
          };
        },
        invalidate() {
          invalidate();
        },
      };
    }

    return () => {
      domEl.removeEventListener("wheel", onWheelCapture, true);
      domEl.removeEventListener("pointerdown", onTouchZonePointerDown, true);
      if (isDirectorMode()) {
        delete window.__kerfDirectorCamera;
        directorCameraOverride.active = false;
      }
      controls.removeEventListener("start", onStart);
      controls.removeEventListener("end", onEnd);
      controls.removeEventListener("change", onChange);
      if (cameraInteractingRef) cameraInteractingRef.current = false;
      controls.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, gl, invalidate]);

  useEffect(() => {
    presetTransitionRef.current = true;
    focusItemIdRef.current = null;
    focusRoomItemIdRef.current = null;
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

    if (directorCameraOverride.active) {
      const [px, py, pz] = directorCameraOverride.pos;
      const [tx, ty, tz] = directorCameraOverride.target;
      camera.position.set(px, py, pz);
      controls.target.set(tx, ty, tz);
      if (
        directorCameraOverride.fov &&
        camera instanceof THREE.PerspectiveCamera &&
        Math.abs(camera.fov - directorCameraOverride.fov) > 0.01
      ) {
        camera.fov = directorCameraOverride.fov;
        camera.updateProjectionMatrix();
      }
      controls.update();
      return;
    }

    const deskSpan = Math.max(desk.widthCm, desk.depthCm) * CM_TO_M;
    const cx = desk.xCm * CM_TO_M;
    const cz = desk.zCm * CM_TO_M;

    if (presetTransitionRef.current) {
      const focusedItem = focusItemIdRef.current
        ? items.find((it) => it.id === focusItemIdRef.current)
        : undefined;
      const focusedRoomItem = focusRoomItemIdRef.current
        ? resolveRoomItems(roomTheme, desk, items).find((it) => it.id === focusRoomItemIdRef.current)
        : undefined;
      _targetLook.set(cx, deskTopY + 0.12, cz);

      if (focusedItem) {
        const ix = (desk.xCm + focusedItem.xCm) * CM_TO_M;
        const iz = (desk.zCm + focusedItem.zCm) * CM_TO_M;
        const iy = focusedItem.placement === "under_desk" ? 0.36 : deskTopY + 0.12;
        _targetPos.set(ix + 0.72, iy + 0.54, iz + 0.88);
        _targetLook.set(ix, iy, iz);
      } else if (focusedRoomItem) {
        const isWall =
          focusedRoomItem.kind === "door" ||
          focusedRoomItem.kind === "window" ||
          focusedRoomItem.kind === "mirror" ||
          focusedRoomItem.kind === "slat_panel" ||
          focusedRoomItem.kind === "wall_art";
        const span = Math.max(focusedRoomItem.widthCm, focusedRoomItem.heightCm, focusedRoomItem.depthCm) * CM_TO_M;
        const dist = THREE.MathUtils.clamp(span * 1.45, 1.1, 3.2);
        let lx = focusedRoomItem.xCm * CM_TO_M;
        let ly = (focusedRoomItem.heightCm * CM_TO_M) * 0.5;
        let lz = focusedRoomItem.zCm * CM_TO_M;
        let px = lx + dist * 0.6;
        let py = ly + dist * 0.48;
        let pz = lz + dist * 0.78;
        if (isWall && focusedRoomItem.wall) {
          const along = focusedRoomItem.xCm * CM_TO_M;
          ly = focusedRoomItem.kind === "door"
            ? (focusedRoomItem.heightCm * CM_TO_M) * 0.5
            : (focusedRoomItem.yCm ?? 140) * CM_TO_M;
          if (focusedRoomItem.wall === "left") {
            lx = wallLeftX + 0.05;
            lz = roomCenterZ + along;
            px = lx + dist;
            py = ly + 0.25;
            pz = lz + dist * 0.22;
          } else if (focusedRoomItem.wall === "right") {
            lx = wallRightX - 0.05;
            lz = roomCenterZ + along;
            px = lx - dist;
            py = ly + 0.25;
            pz = lz + dist * 0.22;
          } else if (focusedRoomItem.wall === "front") {
            lx = roomCenterX + along;
            lz = wallFrontZ - 0.05;
            px = lx + dist * 0.22;
            py = ly + 0.25;
            pz = lz - dist;
          } else {
            lx = roomCenterX + along;
            lz = wallBackZ + 0.05;
            px = lx + dist * 0.22;
            py = ly + 0.25;
            pz = lz + dist;
          }
        }
        _targetPos.set(px, THREE.MathUtils.clamp(py, 0.5, wallH - 0.2), pz);
        _targetLook.set(lx, THREE.MathUtils.clamp(ly, 0.12, wallH - 0.25), lz);
      } else if (cameraMode === "top") {
        const deskW = desk.widthCm * CM_TO_M;
        const deskD = desk.depthCm * CM_TO_M;
        const rotRad = ((desk.rotationDeg ?? 0) * Math.PI) / 180;
        const absCos = Math.abs(Math.cos(rotRad));
        const absSin = Math.abs(Math.sin(rotRad));
        const worldDeskW = deskW * absCos + deskD * absSin;
        const worldDeskD = deskW * absSin + deskD * absCos;
        const vFovRad =
          ((camera instanceof THREE.PerspectiveCamera ? camera.fov : 36) * Math.PI) / 180;
        const aspect = Math.max(0.45, size.width / Math.max(1, size.height));
        const tanHalfV = Math.tan(vFovRad / 2);
        const tanHalfH = tanHalfV * aspect;
        const heightForDepth = (worldDeskD * 1.55) / (2 * tanHalfV);
        const heightForWidth = (worldDeskW * 1.45) / (2 * tanHalfH);
        const topHeight = THREE.MathUtils.clamp(
          Math.max(1.85, heightForDepth, heightForWidth),
          1.85,
          Math.max(6.5, controls.maxDistance - 0.5),
        );
        _targetPos.set(cx, deskTopY + topHeight, cz + 0.005);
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
          const projectedHalfW =
            dirZ * (((maxX - minX) * 0.5) * CM_TO_M) +
            dirX * (((maxZ - minZ) * 0.5) * CM_TO_M);
          const vFov = 46;
          const tanHalfH = Math.tan(THREE.MathUtils.degToRad(vFov) / 2) * aspect;
          const horizDist = THREE.MathUtils.clamp((projectedHalfW * 1.08) / Math.max(0.16, tanHalfH), 2.05, 5.2);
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

      if (sheetOpenOffset && size.width < 900 && cameraMode !== "top") {
        _targetLook.y -= 0.28;
      }

      const dampSpeed =
        focusedItem || focusedRoomItem || cameraMode === "top"
          ? 6.8
          : cameraMode === "sweep" && !reducedMotion
            ? 3.2
            : 5.8;
      if (cameraMode === "top") _targetUp.set(0, 0, -1);
      else _targetUp.set(0, 1, 0);
      camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetPos.x, dampSpeed, delta);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetPos.y, dampSpeed, delta);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetPos.z, dampSpeed, delta);
      controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLook.x, dampSpeed, delta);
      controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLook.y, dampSpeed, delta);
      controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLook.z, dampSpeed, delta);
      camera.up.lerp(_targetUp, reducedMotion ? 1 : 1 - Math.exp(-dampSpeed * Math.min(delta, 0.05))).normalize();

      if (
        (cameraMode !== "sweep" || reducedMotion) &&
        camera.position.distanceTo(_targetPos) < 0.01 &&
        controls.target.distanceTo(_targetLook) < 0.01
      ) {
        presetTransitionRef.current = false;
      } else {
        invalidate();
      }
    }

    if (camera instanceof THREE.PerspectiveCamera) {
      const aspect = Math.max(0.4, size.width / Math.max(1, size.height));
      const baseFov = cameraMode === "top" ? 20 : aspect < 0.85 ? 46 : 36;
      const targetFov = cameraMode === "top" ? 20 : hasSelection ? baseFov - 1.5 : baseFov;
      const nextFov = reducedMotion ? targetFov : THREE.MathUtils.damp(camera.fov, targetFov, 7, delta);
      if (Math.abs(camera.fov - nextFov) > 0.01) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }
    }

    // Dynamic room-interior clamping so expanded rooms & corner furniture are always reachable
    const minTargetX = Math.min(cx - 1.8, wallLeftX + 0.15);
    const maxTargetX = Math.max(cx + 1.8, wallRightX - 0.15);
    const minTargetZ = Math.min(cz - 1.5, wallBackZ + 0.15);
    const maxTargetZ = Math.max(cz + 1.5, wallFrontZ - 0.15);
    const maxTargetY = Math.max(1.5, wallH - 0.2);

    const keys = pressedKeysRef.current;
    let keyMoved = false;
    if (controlsEnabled && keys.size > 0) {
      const dt = Math.min(delta, 0.05);
      const arrowRight = (keys.has("ArrowRight") ? 1 : 0) - (keys.has("ArrowLeft") ? 1 : 0);
      const arrowForward = (keys.has("ArrowUp") ? 1 : 0) - (keys.has("ArrowDown") ? 1 : 0);
      const vertInput = (keys.has("BracketRight") ? 1 : 0) - (keys.has("BracketLeft") ? 1 : 0);
      const zoomInput = (keys.has("Minus") ? 1 : 0) - (keys.has("Equal") ? 1 : 0);

      if (shiftHeldRef.current && (arrowRight !== 0 || arrowForward !== 0)) {
        const rotSpeed = 1.8 * dt;
        _camOffset.copy(camera.position).sub(controls.target);
        _camSpherical.setFromVector3(_camOffset);
        _camSpherical.theta -= arrowRight * rotSpeed;
        _camSpherical.phi = THREE.MathUtils.clamp(
          _camSpherical.phi - arrowForward * rotSpeed,
          0.08,
          controls.maxPolarAngle,
        );
        _camOffset.setFromSpherical(_camSpherical);
        camera.position.copy(controls.target).add(_camOffset);
        camera.lookAt(controls.target);
        keyMoved = true;
      } else if (arrowRight !== 0 || arrowForward !== 0 || vertInput !== 0) {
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
        const boost = shiftHeldRef.current ? 2.0 : 1.0;
        const panSpeed = Math.max(1.2, dist * 0.85) * boost * dt;
        _camMove
          .set(0, vertInput * panSpeed * 0.75, 0)
          .addScaledVector(_camRight, arrowRight * panSpeed)
          .addScaledVector(_camForward, arrowForward * panSpeed);
        const prevX = controls.target.x;
        const prevY = controls.target.y;
        const prevZ = controls.target.z;
        const nextX = THREE.MathUtils.clamp(prevX + _camMove.x, minTargetX, maxTargetX);
        const nextY = THREE.MathUtils.clamp(prevY + _camMove.y, 0.08, maxTargetY);
        const nextZ = THREE.MathUtils.clamp(prevZ + _camMove.z, minTargetZ, maxTargetZ);
        controls.target.set(nextX, nextY, nextZ);
        camera.position.x += nextX - prevX;
        camera.position.y += nextY - prevY;
        camera.position.z += nextZ - prevZ;
        keyMoved = true;
      }

      if (zoomInput !== 0) {
        _camOffset.copy(camera.position).sub(controls.target);
        const currentDist = _camOffset.length();
        const zoomFactor = Math.exp(zoomInput * 1.45 * dt);
        const nextDist = THREE.MathUtils.clamp(currentDist * zoomFactor, controls.minDistance, controls.maxDistance);
        if (currentDist > 1e-4) {
          _camOffset.multiplyScalar(nextDist / currentDist);
          camera.position.copy(controls.target).add(_camOffset);
          keyMoved = true;
        }
      }
    }

    const moved = controls.update();

    // Coupled clamp: shift BOTH target and camera by the exact same delta so hitting room bounds never tilts/drifts
    const clampedX = THREE.MathUtils.clamp(controls.target.x, minTargetX, maxTargetX);
    const clampedY = THREE.MathUtils.clamp(controls.target.y, 0.05, maxTargetY);
    const clampedZ = THREE.MathUtils.clamp(controls.target.z, minTargetZ, maxTargetZ);
    const clampDx = clampedX - controls.target.x;
    const clampDy = clampedY - controls.target.y;
    const clampDz = clampedZ - controls.target.z;
    if (clampDx !== 0 || clampDy !== 0 || clampDz !== 0) {
      controls.target.set(clampedX, clampedY, clampedZ);
      camera.position.x += clampDx;
      camera.position.y += clampDy;
      camera.position.z += clampDz;
    }
    if (camera.position.y < 0.14) {
      camera.position.y = 0.14;
    }

    if (presetTransitionRef.current || moved || keyMoved) {
      invalidate();
    }
  });

  return null;
}

const _bridgeRaycaster = new THREE.Raycaster();
const _bridgeNdc = new THREE.Vector2();
const _bridgeHit = new THREE.Vector3();

const _roomDragPlane = new THREE.Plane();
const _roomDragNormal = new THREE.Vector3();
const _roomDragPoint = new THREE.Vector3();
const _roomDragHit = new THREE.Vector3();

function RoomDragController({
  roomDragRef,
  roomItemGroupsRef,
  reducedMotion = false,
}: {
  roomDragRef: React.MutableRefObject<{
    id: string;
    isWallItem: boolean;
    isDoor: boolean;
    wall: "back" | "front" | "left" | "right";
    inset: number;
    dragPlaneY: number;
    startPos: [number, number, number];
    offsetXCm: number;
    offsetZCm: number;
    offsetYCm: number;
    halfWCm: number;
    halfDCm: number;
    heightCm: number;
    roomBounds: {
      wallBackZ: number;
      wallLeftX: number;
      wallRightX: number;
      wallFrontZ: number;
      roomCenterX: number;
      roomCenterZ: number;
      wallH: number;
    };
    finalPatch: { xCm?: number; zCm?: number; yCm?: number } | null;
    pointerMoved: boolean;
    startClientX: number;
    startClientY: number;
  } | null>;
  roomItemGroupsRef: React.MutableRefObject<Map<string, THREE.Group>>;
  reducedMotion?: boolean;
}) {
  const { camera, gl, invalidate } = useThree();
  const physRef = useRef<{
    activeId: string | null;
    isWallItem: boolean;
    baseY: number;
    prevX: number;
    prevZ: number;
    velX: number;
    velZ: number;
    lift: number;
    tiltX: number;
    tiltZ: number;
  }>({
    activeId: null,
    isWallItem: false,
    baseY: 0,
    prevX: 0,
    prevZ: 0,
    velX: 0,
    velZ: 0,
    lift: 0,
    tiltX: 0,
    tiltZ: 0,
  });

  useFrame((_, delta) => {
    if (reducedMotion) return;
    const d = roomDragRef.current;
    const phys = physRef.current;
    const dt = Math.min(delta, 0.05);

    if (!d || !d.pointerMoved) {
      if (phys.activeId) {
        const g = roomItemGroupsRef.current.get(phys.activeId);
        if (g) {
          const k = Math.min(1, dt * 16);
          const nextLift = THREE.MathUtils.lerp(phys.lift, 0, k);
          if (!phys.isWallItem) {
            g.position.y = phys.baseY + nextLift;
          }
          phys.lift = nextLift;
          phys.tiltX = THREE.MathUtils.lerp(phys.tiltX, 0, k);
          phys.tiltZ = THREE.MathUtils.lerp(phys.tiltZ, 0, k);
          g.rotation.x = phys.tiltX;
          g.rotation.z = phys.tiltZ;
          if (Math.abs(phys.lift) < 0.0005 && Math.abs(phys.tiltX) < 0.001 && Math.abs(phys.tiltZ) < 0.001) {
            if (!phys.isWallItem) g.position.y = phys.baseY;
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

    // Skip tilt/lift on flat floor rugs
    if (!d.isWallItem && d.heightCm <= 2) return;

    const g = roomItemGroupsRef.current.get(d.id);
    if (!g) return;
    const curX = g.position.x / CM_TO_M;
    const curZ = g.position.z / CM_TO_M;
    if (phys.activeId !== d.id) {
      phys.activeId = d.id;
      phys.isWallItem = d.isWallItem;
      phys.baseY = d.isWallItem ? g.position.y : 0;
      phys.prevX = curX;
      phys.prevZ = curZ;
      phys.velX = 0;
      phys.velZ = 0;
      phys.lift = 0;
      phys.tiltX = 0;
      phys.tiltZ = 0;
    }
    const dx = curX - phys.prevX;
    const dz = curZ - phys.prevZ;
    phys.prevX = curX;
    phys.prevZ = curZ;
    const invDt = 1 / Math.max(dt, 0.008);
    const velDecay = Math.exp(-10 * dt);
    phys.velX = phys.velX * velDecay + dx * invDt * (1 - velDecay);
    phys.velZ = phys.velZ * velDecay + dz * invDt * (1 - velDecay);
    const k = Math.min(1, dt * 14);
    if (!d.isWallItem) {
      phys.lift = THREE.MathUtils.lerp(phys.lift, 0.026, k);
      g.position.y = phys.baseY + phys.lift;
      const targetTiltX = THREE.MathUtils.clamp(phys.velZ * 0.0028, -0.14, 0.14);
      const targetTiltZ = THREE.MathUtils.clamp(-phys.velX * 0.0028, -0.14, 0.14);
      phys.tiltX = THREE.MathUtils.lerp(phys.tiltX, targetTiltX, k);
      phys.tiltZ = THREE.MathUtils.lerp(phys.tiltZ, targetTiltZ, k);
      g.rotation.x = phys.tiltX;
      g.rotation.z = phys.tiltZ;
      if (
        Math.abs(dx) > 0.01 ||
        Math.abs(dz) > 0.01 ||
        Math.abs(phys.lift - 0.026) > 0.0005 ||
        Math.abs(phys.tiltX) > 0.001 ||
        Math.abs(phys.tiltZ) > 0.001
      ) {
        invalidate();
      }
    } else {
      const slideVel = d.wall === "left" || d.wall === "right" ? phys.velZ : phys.velX;
      const targetTiltZ = THREE.MathUtils.clamp(-slideVel * 0.0022, -0.1, 0.1);
      phys.tiltZ = THREE.MathUtils.lerp(phys.tiltZ, targetTiltZ, k);
      g.rotation.z = phys.tiltZ;
      if (Math.abs(dx) > 0.01 || Math.abs(dz) > 0.01 || Math.abs(phys.tiltZ) > 0.001) {
        invalidate();
      }
    }
  });

  useEffect(() => {
    const domEl = gl?.domElement;
    if (!domEl || !camera) return;
    let cachedRect = domEl.getBoundingClientRect();
    const onWindowResize = () => {
      cachedRect = domEl.getBoundingClientRect();
    };
    window.addEventListener("resize", onWindowResize, { passive: true });

    const onPointerMove = (ev: PointerEvent) => {
      const d = roomDragRef.current;
      if (!d) return;
      if (!d.pointerMoved) {
        if (Math.hypot(ev.clientX - d.startClientX, ev.clientY - d.startClientY) <= 2) return;
        d.pointerMoved = true;
      }

      const rect = cachedRect;
      if (rect.width <= 0 || rect.height <= 0) return;

      _bridgeNdc.set(
        ((ev.clientX - rect.left) / rect.width) * 2 - 1,
        -((ev.clientY - rect.top) / rect.height) * 2 + 1,
      );
      _bridgeRaycaster.setFromCamera(_bridgeNdc, camera);

      const rb = d.roomBounds;
      if (d.isWallItem) {
        if (d.wall === "left") {
          _roomDragNormal.set(1, 0, 0);
          _roomDragPoint.set(rb.wallLeftX + d.inset, 0, 0);
        } else if (d.wall === "right") {
          _roomDragNormal.set(-1, 0, 0);
          _roomDragPoint.set(rb.wallRightX - d.inset, 0, 0);
        } else if (d.wall === "front") {
          _roomDragNormal.set(0, 0, -1);
          _roomDragPoint.set(0, 0, rb.wallFrontZ - d.inset);
        } else {
          _roomDragNormal.set(0, 0, 1);
          _roomDragPoint.set(0, 0, rb.wallBackZ + d.inset);
        }
      } else {
        _roomDragNormal.set(0, 1, 0);
        _roomDragPoint.set(0, d.dragPlaneY, 0);
      }
      _roomDragPlane.setFromNormalAndCoplanarPoint(_roomDragNormal, _roomDragPoint);

      if (!_bridgeRaycaster.ray.intersectPlane(_roomDragPlane, _roomDragHit)) return;

      const group = roomItemGroupsRef.current.get(d.id);
      if (d.isWallItem) {
        const wallSpanCm =
          d.wall === "left" || d.wall === "right"
            ? (rb.wallFrontZ - rb.wallBackZ) / CM_TO_M
            : (rb.wallRightX - rb.wallLeftX) / CM_TO_M;
        const alongCm =
          d.wall === "left" || d.wall === "right"
            ? (_roomDragHit.z - rb.roomCenterZ) / CM_TO_M
            : (_roomDragHit.x - rb.roomCenterX) / CM_TO_M;
        const minAlong = -wallSpanCm / 2 + d.halfWCm + 2;
        const maxAlong = wallSpanCm / 2 - d.halfWCm - 2;
        const clampedAlong =
          minAlong <= maxAlong
            ? Math.max(minAlong, Math.min(maxAlong, alongCm + d.offsetXCm))
            : 0;
        let clampedY = 0;
        if (!d.isDoor) {
          const wallHCm = rb.wallH / CM_TO_M;
          const minY = d.heightCm / 2 + 4;
          const maxY = wallHCm - d.heightCm / 2 - 4;
          const rawY = _roomDragHit.y / CM_TO_M + d.offsetYCm;
          clampedY = minY <= maxY ? Math.max(minY, Math.min(maxY, rawY)) : rawY;
        }
        if (group) {
          const alongM = clampedAlong * CM_TO_M;
          const yM = clampedY * CM_TO_M;
          if (d.wall === "left") {
            group.position.set(rb.wallLeftX + d.inset, yM, rb.roomCenterZ + alongM);
          } else if (d.wall === "right") {
            group.position.set(rb.wallRightX - d.inset, yM, rb.roomCenterZ + alongM);
          } else if (d.wall === "front") {
            group.position.set(rb.roomCenterX + alongM, yM, rb.wallFrontZ - d.inset);
          } else {
            group.position.set(rb.roomCenterX + alongM, yM, rb.wallBackZ + d.inset);
          }
        }
        d.finalPatch = d.isDoor
          ? { xCm: Math.round(clampedAlong), yCm: 0 }
          : { xCm: Math.round(clampedAlong), yCm: Math.round(clampedY) };
      } else {
        const minX = rb.wallLeftX / CM_TO_M + d.halfWCm + 1;
        const maxX = rb.wallRightX / CM_TO_M - d.halfWCm - 1;
        const minZ = rb.wallBackZ / CM_TO_M + d.halfDCm + 1;
        const maxZ = rb.wallFrontZ / CM_TO_M - d.halfDCm - 1;
        const rawX = _roomDragHit.x / CM_TO_M + d.offsetXCm;
        const rawZ = _roomDragHit.z / CM_TO_M + d.offsetZCm;
        const clampedX = minX <= maxX ? Math.max(minX, Math.min(maxX, rawX)) : rawX;
        const clampedZ = minZ <= maxZ ? Math.max(minZ, Math.min(maxZ, rawZ)) : rawZ;
        if (group) {
          const liftY = physRef.current.activeId === d.id ? physRef.current.lift : 0;
          group.position.set(clampedX * CM_TO_M, liftY, clampedZ * CM_TO_M);
        }
        d.finalPatch = { xCm: Math.round(clampedX), zCm: Math.round(clampedZ) };
      }
      invalidate();
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("resize", onWindowResize);
    };
  }, [camera, gl, invalidate, roomDragRef, roomItemGroupsRef]);

  return null;
}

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

function DeskDragController({
  draggingTarget,
  desk,
  floorPlane,
  getDragPlaneForItem,
  toDeskLocalCm,
  itemsByIdRef,
  dragStartClientRef,
  dragOffsetRef,
  resizeStateRef,
  resizeLiveRef,
  lastEmittedRef,
  deskDragFinalRef,
  dragLiveRef,
  wingPassengersRef,
  snapGuidesRef,
  lastSnapKeyRef,
  edgeCrossedRef,
  lastFeedbackAtRef,
  onAlignSnap,
  onEdgeBump,
}: {
  draggingTarget: string;
  desk: DeskSpec;
  floorPlane: THREE.Plane;
  getDragPlaneForItem: (item: DeskItem | null | undefined) => THREE.Plane;
  toDeskLocalCm: (wx: number, wz: number) => { x: number; z: number };
  itemsByIdRef: React.MutableRefObject<Map<string, DeskItem>>;
  dragStartClientRef: React.MutableRefObject<{ x: number; y: number; active: boolean }>;
  dragOffsetRef: React.MutableRefObject<{ dx: number; dz: number }>;
  resizeStateRef: React.MutableRefObject<{
    targetId: string;
    axis: "x+" | "x-" | "z+" | "z-";
    startLocalX: number;
    startLocalZ: number;
    origW: number;
    origD: number;
    rotDeg: number;
  } | null>;
  resizeLiveRef: React.MutableRefObject<{
    targetId: string;
    widthCm: number;
    depthCm: number;
    origW: number;
    origD: number;
  } | null>;
  lastEmittedRef: React.MutableRefObject<{ target: string; x: number; z: number } | null>;
  deskDragFinalRef: React.MutableRefObject<{ xCm: number; zCm: number } | null>;
  dragLiveRef: React.MutableRefObject<Map<string, { xCm: number; zCm: number }> | null>;
  wingPassengersRef: React.MutableRefObject<{
    wingId: string;
    startX: number;
    startZ: number;
    passengers: Array<{ id: string; xCm: number; zCm: number }>;
  } | null>;
  snapGuidesRef: React.MutableRefObject<{ xCm: number | null; zCm: number | null }>;
  lastSnapKeyRef: React.MutableRefObject<string>;
  edgeCrossedRef: React.MutableRefObject<boolean>;
  lastFeedbackAtRef: React.MutableRefObject<number>;
  onAlignSnap?: () => void;
  onEdgeBump?: () => void;
}) {
  const { camera, gl } = useThree();

  useEffect(() => {
    const domEl = gl?.domElement;
    if (!domEl || !camera) return;
    let cachedRect = domEl.getBoundingClientRect();
    const onWindowResize = () => {
      cachedRect = domEl.getBoundingClientRect();
    };
    window.addEventListener("resize", onWindowResize, { passive: true });

    const onPointerMove = (ev: PointerEvent) => {
      if (!dragStartClientRef.current.active) {
        if (
          Math.hypot(ev.clientX - dragStartClientRef.current.x, ev.clientY - dragStartClientRef.current.y) < 2
        ) {
          return;
        }
        dragStartClientRef.current.active = true;
      }
      const rect = cachedRect;
      if (rect.width <= 0 || rect.height <= 0) return;

      _bridgeNdc.set(
        ((ev.clientX - rect.left) / rect.width) * 2 - 1,
        -((ev.clientY - rect.top) / rect.height) * 2 + 1,
      );
      _bridgeRaycaster.setFromCamera(_bridgeNdc, camera);

      const activeId =
        draggingTarget === "__resize__" ? resizeStateRef.current?.targetId : draggingTarget;
      const plane =
        activeId === "__desk__"
          ? floorPlane
          : getDragPlaneForItem(activeId ? itemsByIdRef.current.get(activeId) : undefined);

      if (!_bridgeRaycaster.ray.intersectPlane(plane, _dragHit)) return;
      const ptX = _dragHit.x;
      const ptZ = _dragHit.z;

      if (draggingTarget === "__resize__" && resizeStateRef.current) {
        const rs = resizeStateRef.current;
        const local = toDeskLocalCm(ptX, ptZ);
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
        const nextX = freeCm(ptX / CM_TO_M + dragOffsetRef.current.dx);
        const nextZ = freeCm(ptZ / CM_TO_M + dragOffsetRef.current.dz);
        const last = lastEmittedRef.current;
        if (last && last.target === "__desk__" && last.x === nextX && last.z === nextZ) return;
        lastEmittedRef.current = { target: "__desk__", x: nextX, z: nextZ };
        deskDragFinalRef.current = { xCm: nextX, zCm: nextZ };
      } else {
        const local = toDeskLocalCm(ptX, ptZ);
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
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("resize", onWindowResize);
    };
  }, [
    camera,
    gl,
    draggingTarget,
    desk,
    floorPlane,
    getDragPlaneForItem,
    toDeskLocalCm,
    itemsByIdRef,
    dragStartClientRef,
    dragOffsetRef,
    resizeStateRef,
    resizeLiveRef,
    lastEmittedRef,
    deskDragFinalRef,
    dragLiveRef,
    wingPassengersRef,
    snapGuidesRef,
    lastSnapKeyRef,
    edgeCrossedRef,
    lastFeedbackAtRef,
    onAlignSnap,
    onEdgeBump,
  ]);

  return null;
}
