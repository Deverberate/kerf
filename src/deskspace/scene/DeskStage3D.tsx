import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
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
  getContactShadowTexture,
  getPatternedRugTexture,
  getPegboardTexture,
  getToonHalftoneTexture,
  getWoodGrainTexture,
} from "./proceduralTextures";
import { getRoundedBoxGeometry } from "./roundedBoxCache";
import { applyRenderStyleToGroup } from "./toonStyle";

const CM_TO_M = 0.01;
const _dragHit = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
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
  explodeMode?: boolean;
  assembleRevision?: number;
  reducedMotion?: boolean;
  snapBurst?: SnapBurstSpec | null;
  hideItems?: boolean;
  hasSelection?: boolean;
  clearanceReport?: ClearanceEvaluation;
  showClearances?: boolean;
  showDimensions?: boolean;
  /** Hide UI-only 3D helpers for clean poster / plan-sheet captures. */
  snapshotMode?: boolean;
  unit?: LengthUnit;
  previewGhost?: { item: DeskItem; fits: boolean } | null;
  adjustments?: readonly AdjustmentSuggestion[];
  pulseItemId?: string | null;
  focusItemSignal?: { itemId: string; seq: number } | null;
  onCanvasReady?: (canvas: HTMLCanvasElement) => void;
  onSelectItem: (id: string | null) => void;
  onMoveItem: (id: string, xCm: number, zCm: number) => void;
  onMoveDesk: (xCm: number, zCm: number) => void;
  onResizeItem?: (id: string, widthCm: number, depthCm: number) => void;
  onResizeDesk?: (widthCm: number, depthCm: number) => void;
  onDragMotion?: () => void;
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
  explodeMode = false,
  assembleRevision = 0,
  reducedMotion = false,
  snapBurst = null,
  hideItems = false,
  hasSelection = false,
  clearanceReport,
  showClearances = false,
  showDimensions = false,
  snapshotMode = false,
  unit = "cm",
  previewGhost = null,
  adjustments = [],
  pulseItemId = null,
  focusItemSignal = null,
  onCanvasReady,
  onSelectItem,
  onMoveItem,
  onMoveDesk,
  onResizeItem,
  onResizeDesk,
  onDragMotion,
}: DeskStage3DProps) {
  const lightingMood = roomTheme.mood;
  const [draggingTarget, setDraggingTarget] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const draggingTargetRef = useRef<string | null>(null);
  draggingTargetRef.current = draggingTarget;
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

  useEffect(() => {
    if (!draggingTarget) setLiveItems(items);
  }, [items, draggingTarget]);

  const isCompact = typeof window !== "undefined" && window.innerWidth < 900;
  const lowPower =
    typeof navigator !== "undefined" &&
    ((navigator.hardwareConcurrency ?? 8) <= 4 ||
      ((navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 8) <= 4);
  // Real perf win comes from local-drag state; keep quality unless hardware or measured FPS is constrained.
  const [perfDegraded, setPerfDegraded] = useState(false);
  const isLowEnd = (isCompact && lowPower) || perfDegraded;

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
        if (rs.targetId === "__desk__") {
          const d = liveDeskRef.current;
          onResizeDesk?.(d.widthCm, d.depthCm);
        } else {
          const it = liveItemsRef.current.find((i) => i.id === rs.targetId);
          if (it) onResizeItem?.(it.id, it.widthCm, it.depthCm);
        }
      } else if (currentDrag === "__desk__") {
        const d = liveDeskRef.current;
        onMoveDesk(d.xCm, d.zCm);
      } else {
        const it = liveItemsRef.current.find((i) => i.id === currentDrag);
        if (it) onMoveItem(it.id, it.xCm, it.zCm);
        if (it && renderStyle === "toon") {
          setPuffBurst((prev) => ({
            xCm: it.xCm,
            zCm: it.zCm,
            yCm: it.placement === "under_desk" ? 6 : desk.heightCm + 4,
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
  const itemsById = useMemo(() => new Map(renderItems.map((it) => [it.id, it])), [renderItems]);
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
  const tightestMargin = useMemo(
    () => (selectedItemObj ? computeTightestMargin(renderDesk, renderItems, selectedItemObj) : null),
    [renderDesk, renderItems, selectedItemObj],
  );
  const rulersVisible = Boolean((showDimensions || cameraMode === "top") && !snapshotMode);
  const dimLabels = useMemo(
    () =>
      buildDimensionLabels({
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
      }),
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

  const toDeskLocalCm = (worldX: number, worldZ: number) => {
    const dx = worldX / CM_TO_M - desk.xCm;
    const dz = worldZ / CM_TO_M - desk.zCm;
    const rad = (desk.rotationDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    return {
      x: dx * cos + dz * sin,
      z: -dx * sin + dz * cos,
    };
  };

  const getDragPlaneForItem = (item: DeskItem | null | undefined) => {
    if (!item || item.placement !== "under_desk") return itemPlane;
    if (item.kind === "drawer_unit" && item.drawerStyle === "under_tray") {
      const trayY = Math.max(0.05, (desk.heightCm - 3.2 - item.heightCm) * CM_TO_M);
      return new THREE.Plane(new THREE.Vector3(0, 1, 0), -trayY);
    }
    return floorPlane;
  };

  const handleItemDragStart = (id: string, e: ThreeEvent<PointerEvent>) => {
    const item = itemsById.get(id);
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
    setDraggingTarget(id);
    if (renderStyle === "toon") {
      setPuffBurst((prev) => ({
        xCm: item.xCm,
        zCm: item.zCm,
        yCm: isTray
          ? Math.max(6, desk.heightCm - 3.2 - item.heightCm)
          : item.placement === "under_desk"
            ? 6
            : desk.heightCm + 4,
        color: "#eef6ff",
        seq: (prev?.seq ?? 0) + 1,
      }));
    }
    onDragMotion?.();
  };

  const handleResizeDragStart = (
    targetId: string,
    axis: "x+" | "x-" | "z+" | "z-",
    e: ThreeEvent<PointerEvent>,
  ) => {
    e.stopPropagation();
    const isDesk = targetId === "__desk__";
    const item = isDesk ? null : itemsById.get(targetId);
    if (isDesk && desk.locked) return;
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
      origW: isDesk ? desk.widthCm : item!.widthCm,
      origD: isDesk ? desk.depthCm : item!.depthCm,
      rotDeg: isDesk ? 0 : item!.rotationDeg,
    };
    dragStartClientRef.current = {
      x: e.nativeEvent?.clientX ?? e.clientX ?? 0,
      y: e.nativeEvent?.clientY ?? e.clientY ?? 0,
      active: true,
    };
    lastEmittedRef.current = null;
    setDraggingTarget("__resize__");
    onDragMotion?.();
  };

  const handleDeskDragStart = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    onSelectItem(null);
    if (desk.locked) return;
    if (e.ray.intersectPlane(floorPlane, _dragHit)) {
      dragOffsetRef.current = {
        dx: desk.xCm - _dragHit.x / CM_TO_M,
        dz: desk.zCm - _dragHit.z / CM_TO_M,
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
    setDraggingTarget("__desk__");
    onDragMotion?.();
  };

  const screenBiasColor = useMemo(() => {
    const activeScreen = renderItems.find(
      (it) =>
        (it.kind === "monitor" || it.kind === "laptop") &&
        it.screenMode !== "off" &&
        (it.screenMode !== "pattern" || it.screenPattern !== "off"),
    );
    return activeScreen?.screenColor || activeScreen?.accentColor || roomTheme.accentColor;
  }, [renderItems, roomTheme.accentColor]);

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

  return (
    <div style={{ touchAction: "none" }} className="relative h-full w-full select-none bg-[#07090d]">
      <Canvas
        shadows
        dpr={isLowEnd ? [1, 1.25] : [1, 1.75]}
        camera={{
          fov: typeof window !== "undefined" && window.innerWidth < 640 ? 42 : 36,
          near: 0.05,
          far: 30,
          position: [1.32, 1.02, 1.62],
        }}
        gl={{
          antialias: !isLowEnd,
          powerPreference: "high-performance",
          preserveDrawingBuffer: true,
          toneMapping: isLowEnd
            ? renderStyle === "toon"
              ? THREE.NoToneMapping
              : THREE.ACESFilmicToneMapping
            : THREE.NoToneMapping,
          toneMappingExposure: renderStyle === "toon" ? 1 : 1.15,
        }}
        onCreated={({ gl }) => {
          onCanvasReady?.(gl.domElement);
        }}
        onPointerMissed={() => onSelectItem(null)}
      >
        <color attach="background" args={[initialBgRef.current]} />
        <fog attach="fog" args={[initialBgRef.current, 4.6, 11.5]} />

        <StudioLighting
          lightingMood={lightingMood}
          timeOfDay={timeOfDay}
          isBlueprint={isBlueprint}
          bgColor={bgColor}
          desk={renderDesk}
          shadowSize={isLowEnd ? 512 : 1024}
          reducedMotion={reducedMotion}
        />
        <CameraRig
          desk={renderDesk}
          items={renderItems}
          cameraMode={cameraMode}
          resetRevision={resetRevision}
          controlsEnabled={!draggingTarget}
          reducedMotion={reducedMotion}
          hasSelection={hasSelection && !hideItems && !snapshotMode}
          focusItemSignal={focusItemSignal}
        />

        {!isLowEnd && <PostEffects renderStyle={renderStyle} />}
        {!isLowEnd && <FpsGuardrail onDegrade={() => setPerfDegraded(true)} />}
        {!isLowEnd && !reducedMotion && renderStyle === "studio" && (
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
        <group position={[renderDesk.xCm * CM_TO_M, 0, renderDesk.zCm * CM_TO_M]} rotation={[0, deskRotY, 0]}>
          <DeskMesh
            desk={renderDesk}
            renderStyle={renderStyle}
            deskSelected={!snapshotMode && !selectedId}
            hideItems={hideItems}
            onDeskPointerDown={handleDeskDragStart}
          />

          <DragTrailAndSparks
            draggedItem={
              draggingTarget && draggingTarget !== "__desk__" && draggingTarget !== "__resize__"
                ? itemsById.get(draggingTarget) ?? null
                : null
            }
            deskHeightCm={renderDesk.heightCm}
            snapBurst={snapBurst}
            puffBurst={puffBurst}
            renderStyle={renderStyle}
            reducedMotion={reducedMotion}
          />

          {/* In-scene Clash-of-Clans-style Green Resize Handles (unlocked item or desk) */}
          {!explodeMode && !hideItems && !snapshotMode && (
            <GreenResizeHandles
              desk={renderDesk}
              selectedItem={selectedId ? itemsById.get(selectedId) ?? null : null}
              renderStyle={renderStyle}
              onResizeStart={handleResizeDragStart}
            />
          )}

          {!hideItems && !snapshotMode && clearanceReport && (
            <ClearanceLayer
              clearance={clearanceReport}
              selectedId={selectedId}
              showAll={showClearances}
              pulseItemId={pulseItemId}
              isBlueprint={renderStyle === "blueprint"}
            />
          )}

          <DeskRulers3D
            desk={renderDesk}
            items={renderItems}
            fitReport={fitReport}
            clearanceReport={clearanceReport}
            showRulers={rulersVisible}
            selectedItem={hideItems || snapshotMode ? null : selectedItemObj}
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

          {!hideItems && renderItems.map((item, idx) => {
            const fit = fitReport.items[item.id];
            const stand = fit?.onStandId ? itemsById.get(fit.onStandId) : undefined;
            const standElev = stand ? stand.heightCm : 0;
            const standTiltDeg = stand?.kind === "laptop_stand" ? (stand.standAngleDeg ?? 18) : 0;
            return (
              <DeskItemMesh
                key={item.id}
                item={item}
                deskHeightCm={renderDesk.heightCm}
                standElevationCm={standElev}
                standKind={stand?.kind}
                standDepthCm={stand?.depthCm ?? 0}
                standTiltDeg={standTiltDeg}
                fitStatus={fit}
                clearanceStatus={clearanceReport?.items[item.id]}
                pulseWarning={!snapshotMode && pulseItemId === item.id}
                selected={!snapshotMode && item.id === selectedId}
                lightingMood={lightingMood}
                renderStyle={renderStyle}
                explodeMode={explodeMode}
                assembleRevision={assembleRevision}
                itemIndex={idx}
                reducedMotion={reducedMotion}
                onSelect={onSelectItem}
                onDragStart={handleItemDragStart}
                onHover={(id, hovering) => setHoveredId((prev) => (hovering ? id : prev === id ? null : prev))}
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
                  Math.hypot(cx - dragStartClientRef.current.x, cy - dragStartClientRef.current.y) < 5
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
                  const step = isDesk ? 5 : 1;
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
                  if (isDesk) {
                    setLiveDesk((d) => ({ ...d, id: "custom", label: `Custom · ${nextW}×${nextD}`, widthCm: nextW, depthCm: nextD }));
                  } else {
                    setLiveItems((prev) => prev.map((it) => (it.id === rs.targetId ? { ...it, widthCm: nextW, depthCm: nextD } : it)));
                  }
                } else if (draggingTarget === "__desk__") {
                  const nextX = snapToGrid(pt.x / CM_TO_M + dragOffsetRef.current.dx, 2);
                  const nextZ = snapToGrid(pt.z / CM_TO_M + dragOffsetRef.current.dz, 2);
                  const last = lastEmittedRef.current;
                  if (last && last.target === "__desk__" && last.x === nextX && last.z === nextZ) return;
                  lastEmittedRef.current = { target: "__desk__", x: nextX, z: nextZ };
                  setLiveDesk((d) => ({ ...d, xCm: nextX, zCm: nextZ }));
                } else {
                  const local = toDeskLocalCm(pt.x, pt.z);
                  const nextX = snapToGrid(local.x + dragOffsetRef.current.dx, 1);
                  const nextZ = snapToGrid(local.z + dragOffsetRef.current.dz, 1);
                  const last = lastEmittedRef.current;
                  if (last && last.target === draggingTarget && last.x === nextX && last.z === nextZ) return;
                  lastEmittedRef.current = { target: draggingTarget, x: nextX, z: nextZ };
                  setLiveItems((prev) => prev.map((it) => (it.id === draggingTarget ? { ...it, xCm: nextX, zCm: nextZ } : it)));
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
    keyPos: [-2.4, 1.85, 1.75],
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
    ambientIntensity: 0.42,
    ambientColor: "#a6bce0",
    hemiIntensity: 0.52,
    hemiSky: "#e6f0ff",
    hemiGround: "#1e2636",
    keyPos: [-1.9, 2.1, 1.5],
    keyIntensity: 2.15,
    keyColor: "#ffd4a8",
    fillPos: [2.2, 1.85, -1.75],
    fillIntensity: 1.95,
    rimColor: "#7dd3fc",
    spotIntensity: 2.2,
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
  const sunZ = 1.75 - Math.cos(arc) * 0.25;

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
  reducedMotion,
}: {
  lightingMood: LightingMood;
  timeOfDay?: number | null;
  isBlueprint?: boolean;
  bgColor: string;
  desk: DeskSpec;
  shadowSize: number;
  reducedMotion: boolean;
}) {
  const { gl, scene } = useThree();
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
  }, [lightingMood, timeOfDay, isBlueprint, bgColor, reducedMotion]);

  useFrame((_, delta) => {
    if (lightingSettledRef.current) return;
    const spec = resolveSunLighting(lightingMood, timeOfDay, isBlueprint);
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
        spec.ambientIntensity,
        alpha,
      );
      ambientRef.current.color.lerp(_targetColorA, alpha);
    }
    if (hemiRef.current) {
      hemiRef.current.intensity = THREE.MathUtils.lerp(
        hemiRef.current.intensity,
        spec.hemiIntensity,
        alpha,
      );
      hemiRef.current.color.lerp(_targetColorB, alpha);
      hemiRef.current.groundColor.lerp(_targetColorC, alpha);
    }
    if (keyRef.current) {
      keyRef.current.position.x = THREE.MathUtils.lerp(keyRef.current.position.x, spec.keyPos[0], alpha);
      keyRef.current.position.y = THREE.MathUtils.lerp(keyRef.current.position.y, spec.keyPos[1], alpha);
      keyRef.current.position.z = THREE.MathUtils.lerp(keyRef.current.position.z, spec.keyPos[2], alpha);
      keyRef.current.intensity = THREE.MathUtils.lerp(keyRef.current.intensity, spec.keyIntensity, alpha);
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
        Math.abs(keyRef.current.intensity - spec.keyIntensity) < 0.005 &&
        Math.abs(keyRef.current.position.x - spec.keyPos[0]) < 0.005 &&
        (!spotRef.current || Math.abs(spotRef.current.intensity - spec.spotIntensity) < 0.005))
    ) {
      lightingSettledRef.current = true;
    }
  });

  const initialSpec = resolveSunLighting(lightingMood, timeOfDay, isBlueprint);

  return (
    <>
      <ambientLight ref={ambientRef} intensity={initialSpec.ambientIntensity} color={initialSpec.ambientColor} />
      <hemisphereLight
        ref={hemiRef}
        args={[initialSpec.hemiSky, initialSpec.hemiGround, initialSpec.hemiIntensity]}
      />
      <directionalLight
        ref={keyRef}
        position={initialSpec.keyPos}
        intensity={initialSpec.keyIntensity}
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

function RoomArchitecture({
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
  const propsGroupRef = useRef<THREE.Group>(null);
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
  }, [renderStyle]);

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
    <group>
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
            color={effectiveFloorColor}
            roughness={0.55}
            metalness={0.12}
            clearcoat={0.25}
            clearcoatRoughness={0.45}
          />
        )}
      </mesh>
      {(isToon || isBlueprint) && (
        <gridHelper
          args={[
            8,
            32,
            isBlueprint ? "#38bdf8" : roomTheme.mood === "studio_overcast" ? "#b6c0ce" : "#283244",
            isBlueprint ? "#133b76" : roomTheme.mood === "studio_overcast" ? "#cfd7e2" : "#181e29",
          ]}
          position={[0, 0.001, 0]}
        />
      )}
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
            color={effectiveWallColor}
            map={wallTex}
            roughness={0.56}
            metalness={0.04}
            clearcoat={0.05}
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
            color={effectiveWallColor}
            map={wallTex}
            roughness={0.56}
            metalness={0.04}
            clearcoat={0.05}
            clearcoatRoughness={0.78}
            reflectivity={0.28}
          />
        )}
      </mesh>
      <mesh position={[wallLeftX + 0.006, 0.035, 0]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
        <boxGeometry args={[wallLen, 0.07, 0.012]} />
        <meshStandardMaterial color="#141820" roughness={0.35} metalness={0.5} />
      </mesh>
      {isToon && (
        <mesh position={[wallLeftX + 0.008, wallH / 2, wallBackZ + 0.008]}>
          <boxGeometry args={[0.014, wallH, 0.014]} />
          <meshBasicMaterial color="#090b10" />
        </mesh>
      )}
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

        {/* Cozy Bedroom In-Frame Back-Wall Window, Curtains, Bedside Table & Floor Spill (warm mood only) */}
        {roomTheme.mood === "golden_hour" && (
          <group>
            {/* Back-wall Window right beside monitor & floating shelf — always visible at desktop & 320px */}
            <group position={[-0.98, 1.44, wallBackZ + 0.024]}>
              {/* Dark timber frame */}
              <mesh castShadow>
                <boxGeometry args={[0.92, 0.84, 0.036]} />
                <meshStandardMaterial color="#3c2a1f" roughness={0.68} />
              </mesh>
              {/* Warm sunlit glass panes (in front of the frame slab so they actually show) */}
              <mesh position={[0, 0, 0.0195]}>
                <planeGeometry args={[0.8, 0.72]} />
                <meshStandardMaterial
                  color="#ffd294"
                  emissive="#ffaa52"
                  emissiveIntensity={0.72}
                  roughness={0.35}
                />
              </mesh>
              {/* Window muntin mullions */}
              <mesh position={[0, 0, 0.022]}>
                <boxGeometry args={[0.03, 0.74, 0.02]} />
                <meshStandardMaterial color="#3c2a1f" roughness={0.65} />
              </mesh>
              <mesh position={[0, 0, 0.022]}>
                <boxGeometry args={[0.82, 0.03, 0.02]} />
                <meshStandardMaterial color="#3c2a1f" roughness={0.65} />
              </mesh>
              {/* Draped linen curtains flanking the window */}
              <mesh position={[-0.45, -0.14, 0.045]} castShadow>
                <boxGeometry args={[0.2, 1.18, 0.045]} />
                <meshStandardMaterial color="#b4856a" roughness={0.92} />
              </mesh>
              <mesh position={[0.45, -0.14, 0.045]} castShadow>
                <boxGeometry args={[0.2, 1.18, 0.045]} />
                <meshStandardMaterial color="#b4856a" roughness={0.92} />
              </mesh>
              {/* Wooden curtain rod */}
              <mesh position={[0, 0.48, 0.045]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.014, 0.014, 1.22, 10]} />
                <meshStandardMaterial color="#4a3325" roughness={0.55} />
              </mesh>
              {/* Sill & tiny potted succulent */}
              <mesh position={[0, -0.43, 0.05]} castShadow>
                <boxGeometry args={[0.94, 0.03, 0.11]} />
                <meshStandardMaterial color="#4e3729" roughness={0.65} />
              </mesh>
              <mesh position={[0.2, -0.38, 0.06]} castShadow>
                <cylinderGeometry args={[0.035, 0.026, 0.07, 10]} />
                <meshStandardMaterial color="#d4845a" roughness={0.7} />
              </mesh>
              <mesh position={[0.2, -0.32, 0.06]}>
                <coneGeometry args={[0.038, 0.07, 6]} />
                <meshStandardMaterial color="#42b883" roughness={0.68} />
              </mesh>
            </group>
            {/* Soft warm sunlight spill patch onto left floor & corner */}
            <mesh position={[-0.92, 0.008, wallBackZ + 0.56]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[0.88, 0.68]} />
              <meshBasicMaterial color="#ffd08f" transparent opacity={0.1} depthWrite={false} />
            </mesh>
            {/* Bedside table + lamp in low-left corner */}
            <mesh position={[wallLeftX + 0.24, 0.22, wallBackZ + 0.44]} castShadow receiveShadow>
              <boxGeometry args={[0.4, 0.44, 0.34]} />
              <meshStandardMaterial color="#4a3428" roughness={0.72} metalness={0.08} />
            </mesh>
            <mesh position={[wallLeftX + 0.24, 0.445, wallBackZ + 0.44]} castShadow receiveShadow>
              <boxGeometry args={[0.42, 0.03, 0.36]} />
              <meshStandardMaterial color="#5a3f31" roughness={0.65} metalness={0.08} />
            </mesh>
            <mesh position={[wallLeftX + 0.24, 0.5, wallBackZ + 0.44]} castShadow>
              <cylinderGeometry args={[0.035, 0.045, 0.08, 14]} />
              <meshStandardMaterial color="#d8c7ad" roughness={0.6} />
            </mesh>
            <pointLight position={[wallLeftX + 0.24, 0.62, wallBackZ + 0.44]} intensity={0.85} distance={2.8} color="#ffcb85" />
          </group>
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
    </group>
  );
}

const TRAIL_COUNT = 18;
const SPARK_ANGLES = Array.from({ length: 10 }, (_, i) => (i / 10) * Math.PI * 2);
const PUFF_OFFSETS: ReadonlyArray<readonly [number, number, number, number]> = [
  [0, 0.04, 0, 1.0],
  [0.08, 0.03, 0.04, 0.78],
  [-0.08, 0.03, -0.03, 0.82],
  [0.04, 0.06, -0.07, 0.72],
  [-0.05, 0.05, 0.07, 0.74],
];

function DragTrailAndSparks({
  draggedItem,
  deskHeightCm,
  snapBurst,
  puffBurst,
  renderStyle,
  reducedMotion,
}: {
  draggedItem: DeskItem | null;
  deskHeightCm: number;
  snapBurst: SnapBurstSpec | null;
  puffBurst: SnapBurstSpec | null;
  renderStyle: RenderStyle;
  reducedMotion: boolean;
}) {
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

  useEffect(() => {
    if (!draggedItem) return;
    const x = draggedItem.xCm * CM_TO_M;
    const z = draggedItem.zCm * CM_TO_M;
    const y =
      draggedItem.kind === "drawer_unit" && draggedItem.drawerStyle === "under_tray"
        ? Math.max(0.05, (deskHeightCm - 3.2 - draggedItem.heightCm * 0.5) * CM_TO_M)
        : (draggedItem.placement === "under_desk" ? 2 : deskHeightCm + 2.2) * CM_TO_M;
    const arr = trailPtsRef.current;
    const arrB = trailPtsBRef.current;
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
    } else {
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
    }
    lineObj.geometry.attributes.position!.needsUpdate = true;
    lineObjB.geometry.attributes.position!.needsUpdate = true;
    trailOpacityRef.current = 0.94;
  }, [draggedItem, deskHeightCm, lineObj, lineObjB]);

  const sparkGroupRef = useRef<THREE.Group>(null);
  const sparkProgressRef = useRef(1);
  const puffGroupRef = useRef<THREE.Group>(null);
  const puffProgressRef = useRef(1);

  useEffect(() => {
    if (!snapBurst || reducedMotion) return;
    sparkProgressRef.current = 0;
  }, [snapBurst, reducedMotion]);

  useEffect(() => {
    if (!puffBurst || reducedMotion) return;
    puffProgressRef.current = 0;
  }, [puffBurst, reducedMotion]);

  useLayoutEffect(() => {
    if (puffGroupRef.current) {
      applyRenderStyleToGroup(puffGroupRef.current, renderStyle);
    }
  }, [renderStyle, puffBurst?.seq]);

  useFrame((_, delta) => {
    if (!reducedMotion && trailOpacityRef.current > 0.01) {
      if (!draggedItem) {
        trailOpacityRef.current = THREE.MathUtils.damp(trailOpacityRef.current, 0, 9, delta);
        if (trailOpacityRef.current < 0.02) {
          trailOpacityRef.current = 0;
          trailActiveRef.current = false;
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
    } else if (pg) {
      for (let i = 0; i < pg.children.length; i++) {
        pg.children[i]!.visible = false;
      }
    }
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
      {puffBurst && !reducedMotion && renderStyle === "toon" && (
        <group
          ref={puffGroupRef}
          position={[puffBurst.xCm * CM_TO_M, puffBurst.yCm * CM_TO_M, puffBurst.zCm * CM_TO_M]}
        >
          {PUFF_OFFSETS.map((_, idx) => (
            <mesh key={idx} visible={false}>
              <sphereGeometry args={[0.052, 10, 8]} />
              <meshToonMaterial color={puffBurst.color} />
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
  onResizeStart,
}: {
  desk: DeskSpec;
  selectedItem: DeskItem | null;
  renderStyle: RenderStyle;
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
    <group ref={handlesRef} position={[cx, cy, cz]} rotation={[0, rotY, 0]}>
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
        </group>
      ))}
    </group>
  );
}

function DeskMesh({
  desk,
  renderStyle,
  deskSelected,
  hideItems,
  onDeskPointerDown,
}: {
  desk: DeskSpec;
  renderStyle: RenderStyle;
  deskSelected: boolean;
  hideItems: boolean;
  onDeskPointerDown: (e: ThreeEvent<PointerEvent>) => void;
}) {
  const deskGroupRef = useRef<THREE.Group>(null);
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
  const deskTopGeo = useMemo(() => getRoundedBoxGeometry(w, topThickness, d, 0.003, 2), [w, d]);
  const deskChamferGeo = useMemo(
    () => getRoundedBoxGeometry(Math.max(0.2, w - 0.016), 0.008, Math.max(0.2, d - 0.016), 0.002, 2),
    [w, d],
  );

  const grommetX = THREE.MathUtils.clamp(-0.1, -w / 2 + 0.12, w / 2 - 0.12);
  const grommetZ = -d / 2 + 0.085;
  const cableGeo = useMemo(() => {
    const start = new THREE.Vector3(
      THREE.MathUtils.clamp(-0.04, -w / 2 + 0.1, w / 2 - 0.1),
      h + 0.008,
      THREE.MathUtils.clamp(0.1, -d / 2 + 0.22, d / 2 - 0.12),
    );
    const mid = new THREE.Vector3(grommetX - 0.04, h + 0.007, (start.z + grommetZ) * 0.5);
    const end = new THREE.Vector3(grommetX, h + 0.003, grommetZ);
    const curve = new THREE.CatmullRomCurve3([start, mid, end]);
    return new THREE.TubeGeometry(curve, 16, 0.0045, 6, false);
  }, [w, d, h, grommetX, grommetZ]);

  useEffect(() => () => cableGeo.dispose(), [cableGeo]);

  useLayoutEffect(() => {
    applyRenderStyleToGroup(deskGroupRef.current, renderStyle);
  }, [renderStyle, hideItems]);

  return (
    <group ref={deskGroupRef}>
      <mesh
        position={[0, h - topThickness / 2, 0]}
        geometry={deskTopGeo}
        castShadow
        receiveShadow
        onPointerDown={onDeskPointerDown}
      >
        <meshPhysicalMaterial
          color={woodMap ? (desk.material === "walnut" ? "#d9c9bd" : "#e8dfd2") : mat.color}
          map={woodMap}
          roughness={mat.roughness}
          metalness={desk.material === "matte_black" ? 0.24 : 0.03}
          clearcoat={0.16}
          clearcoatRoughness={0.55}
        />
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
          {/* Desk cable grommet + single braided cable */}
          <mesh position={[grommetX, h + 0.001, grommetZ]}>
            <cylinderGeometry args={[0.028, 0.028, 0.004, 18]} />
            <meshStandardMaterial color="#181c24" roughness={0.4} metalness={0.6} />
          </mesh>
          <mesh geometry={cableGeo} castShadow>
            <meshStandardMaterial color="#2c3442" roughness={0.75} metalness={0.15} />
          </mesh>

          {/* Under-desk power strip */}
          <group position={[THREE.MathUtils.clamp(0.18, -w / 2 + 0.24, w / 2 - 0.24), h - topThickness - 0.022, -d / 2 + 0.11]}>
            <mesh castShadow>
              <boxGeometry args={[0.26, 0.028, 0.056]} />
              <meshStandardMaterial color="#161920" roughness={0.45} metalness={0.3} />
            </mesh>
            <mesh position={[0.1, -0.015, 0]} userData={{ skipToon: true }}>
              <boxGeometry args={[0.014, 0.004, 0.014]} />
              <meshBasicMaterial color="#e58f3c" />
            </mesh>
          </group>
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
}

function PostEffects({ renderStyle }: { renderStyle: RenderStyle }) {
  const isToon = renderStyle === "toon";
  const isBlueprint = renderStyle === "blueprint";
  const { gl, scene, camera, size } = useThree();
  const composerRef = useRef<EffectComposer | null>(null);

  useEffect(() => {
    if (!gl || !scene || !camera || typeof gl.getContextAttributes !== "function") {
      return;
    }
    const composer = new EffectComposer(gl, { frameBufferType: THREE.HalfFloatType });
    const renderPass = new RenderPass(scene, camera);

    const bloom = new BloomEffect({
      mipmapBlur: true,
      luminanceThreshold: 1.08,
      luminanceSmoothing: 0.12,
      intensity: isBlueprint ? 0.08 : isToon ? 0.3 : 0.56,
      radius: 0.52,
    });
    const toneMapping = new ToneMappingEffect({
      mode: isToon || isBlueprint ? ToneMappingMode.LINEAR : ToneMappingMode.ACES_FILMIC,
    });
    const vignette = new VignetteEffect({
      offset: 0.36,
      darkness: isBlueprint ? 0.14 : isToon ? 0.18 : 0.42,
    });
    const noise = new NoiseEffect({
      blendFunction: BlendFunction.SOFT_LIGHT,
    });
    noise.blendMode.opacity.value = isToon || isBlueprint ? 0 : 0.025;

    const effectPass = new EffectPass(camera, bloom, toneMapping, vignette, noise);
    composer.addPass(renderPass);
    composer.addPass(effectPass);
    composerRef.current = composer;

    return () => {
      composerRef.current = null;
      effectPass.dispose();
      renderPass.dispose();
      bloom.dispose();
      toneMapping.dispose();
      vignette.dispose();
      noise.dispose();
      composer.dispose();
    };
  }, [gl, scene, camera, isToon, isBlueprint]);

  useEffect(() => {
    composerRef.current?.setSize(size.width, size.height);
  }, [size.width, size.height]);

  useFrame((_, delta) => {
    composerRef.current?.render(delta);
  }, 1);

  return null;
}

function FpsGuardrail({ onDegrade }: { onDegrade: () => void }) {
  const sampleRef = useRef({ elapsed: 0, frames: 0, warmup: 0, triggered: false });

  useFrame((_, delta) => {
    const st = sampleRef.current;
    if (st.triggered) return;
    if (delta > 0.25) return;
    if (st.warmup < 2.2) {
      st.warmup += delta;
      return;
    }
    st.elapsed += delta;
    st.frames += 1;
    if (st.elapsed >= 1.2) {
      const fps = st.frames / st.elapsed;
      st.elapsed = 0;
      st.frames = 0;
      if (fps < 42) {
        st.triggered = true;
        onDegrade();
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

function CameraRig({
  desk,
  items,
  cameraMode,
  resetRevision,
  controlsEnabled,
  reducedMotion,
  hasSelection,
  focusItemSignal,
}: {
  desk: DeskSpec;
  items: readonly DeskItem[];
  cameraMode: CameraMode;
  resetRevision: number;
  controlsEnabled: boolean;
  reducedMotion: boolean;
  hasSelection: boolean;
  focusItemSignal?: { itemId: string; seq: number } | null;
}) {
  const { camera, gl, size } = useThree();
  const controlsRef = useRef<OrbitControls | null>(null);
  const presetTransitionRef = useRef(true);
  const focusItemIdRef = useRef<string | null>(null);
  const sweepPhaseRef = useRef(0);
  const deskTopY = desk.heightCm * CM_TO_M;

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
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.enablePan = true;
    controls.screenSpacePanning = true;
    controls.panSpeed = 0.8;
    controls.enableZoom = true;
    controls.zoomSpeed = 0.85;
    controls.minDistance = 0.6;
    controls.maxDistance = 20;

    const onStart = () => {
      presetTransitionRef.current = false;
      focusItemIdRef.current = null;
    };
    controls.addEventListener("start", onStart);
    controlsRef.current = controls;
    return () => {
      controls.removeEventListener("start", onStart);
      controls.dispose();
    };
  }, [camera, gl]);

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

  useEffect(() => {
    if (!camera) return;
    // A straight-down plan needs a defined roll, otherwise Three's default up
    // axis leaves the desk diagonally rotated across the frame.
    if (cameraMode === "top") {
      camera.up.set(0, 0, -1);
    } else {
      camera.up.set(0, 1, 0);
    }
  }, [camera, cameraMode]);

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
        // Long focal length (20 deg FOV) yields an almost-orthographic plan view;
        // nudge center right on wide screens so the desk clears the right inspector.
        const desktopBiasX = size.width >= 900 ? 0.28 : 0;
        _targetPos.set(cx + desktopBiasX, deskTopY + Math.max(2.8, deskSpan * 2.75), cz + 0.005);
        _targetLook.set(cx + desktopBiasX, deskTopY, cz);
      } else if (cameraMode === "seated") {
        const chair = items.find((it) => it.kind === "chair");
        if (chair) {
          const chairX = (desk.xCm + chair.xCm) * CM_TO_M;
          const chairZ = (desk.zCm + chair.zCm) * CM_TO_M;
          const toDeskX = cx - chairX;
          const toDeskZ = cz - chairZ;
          const len = Math.hypot(toDeskX, toDeskZ) || 1;
          const nx = toDeskX / len; // chair -> desk
          const nz = toDeskZ / len;
          // Camera at chair headrest: slightly behind seat, at head height, looking to desk.
          _targetPos.set(chairX - nx * 0.12, 1.08, chairZ - nz * 0.12);
          _targetLook.set(cx, deskTopY + 0.18, cz);
        } else {
          _targetPos.set(cx, 1.2, cz + deskSpan * 0.72);
          _targetLook.set(cx, deskTopY + 0.24, cz - 0.15);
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
          const horizDist = THREE.MathUtils.clamp((projectedHalfW * 1.06) / Math.max(0.16, tanHalfH), 2.35, 5.2);
          const elev = Math.max(0.88, horizDist * 0.36);
          _targetPos.set(
            cx + centerX + dirX * horizDist,
            deskTopY + elev,
            cz + centerZ + dirZ * horizDist,
          );
          _targetLook.set(cx + centerX, deskTopY + 0.08, cz + centerZ);
        } else {
          _targetPos.set(
            cx + deskSpan * 1.18,
            deskTopY + 0.92,
            cz + deskSpan * 1.48,
          );
          _targetLook.set(cx + 0.04, deskTopY + 0.14, cz + 0.06);
        }
      }

      const dampSpeed = cameraMode === "sweep" && !reducedMotion ? 3.2 : 7;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetPos.x, dampSpeed, delta);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetPos.y, dampSpeed, delta);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetPos.z, dampSpeed, delta);
      controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLook.x, dampSpeed, delta);
      controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLook.y, dampSpeed, delta);
      controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLook.z, dampSpeed, delta);

      if ((cameraMode !== "sweep" || reducedMotion) && camera.position.distanceTo(_targetPos) < 0.015) {
        presetTransitionRef.current = false;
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

    controls.target.x = THREE.MathUtils.clamp(controls.target.x, cx - 1.8, cx + 1.8);
    controls.target.y = THREE.MathUtils.clamp(controls.target.y, 0.1, 1.5);
    controls.target.z = THREE.MathUtils.clamp(controls.target.z, cz - 1.5, cz + 1.5);

    controls.update();
  });

  return null;
}
