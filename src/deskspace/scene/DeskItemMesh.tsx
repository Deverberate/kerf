import { memo, useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";

import type { ItemClearanceStatus } from "../core/clearanceMath";
import { effectiveBaseDimensions } from "../core/fitMath";
import type { SharedScreenSource, SpanSlice } from "../core/screenSpan";
import type { DeskItem, ItemFitStatus, LightingMood, RenderStyle } from "../core/types";
import { applyRenderStyleToGroup, optimizeGroupForPerformance } from "./toonStyle";
import { CM_TO_M, ContactShadowPlane } from "./items/itemHelpers";
import { LaptopModel, LaptopStandModel, MonitorModel, PhoneModel } from "./items/DisplayModels";
import {
  KeyboardModel,
  MouseModel,
  MousepadModel,
  NotebookModel,
  PenModel,
  PianoKeyboardModel,
} from "./items/InputModels";
import {
  AudioInterfaceModel,
  HeadphoneStandModel,
  MicArmModel,
  MicrophoneModel,
  SpeakerModel,
} from "./items/AudioModels";
import {
  ConsoleModel,
  PcCaseModel,
  Printer3dModel,
  PrinterModel,
  ScannerModel,
} from "./items/HardwareModels";
import {
  ChairModel,
  DeskShelfModel,
  DrawerUnitModel,
  SideExtensionModel,
} from "./items/FurnitureModels";
import { LampModel, MugModel } from "./items/DeskDecorModels";

const NOOP_RAYCAST = () => {};

interface DeskItemMeshProps {
  item: DeskItem;
  deskHeightCm: number;
  deskWidthCm?: number;
  deskDepthCm?: number;
  isLowEnd?: boolean;
  standElevationCm?: number;
  standKind?: DeskItem["kind"];
  standDepthCm?: number;
  standTiltDeg?: number;
  fitStatus: ItemFitStatus | undefined;
  clearanceStatus?: ItemClearanceStatus;
  pulseWarning?: boolean;
  showFitOverlay?: boolean;
  selected: boolean;
  lightingMood: LightingMood;
  renderStyle?: RenderStyle;
  assembleRevision?: number;
  itemIndex?: number;
  reducedMotion?: boolean;
  hasPcCase?: boolean;
  hasDisplaySource?: boolean;
  allowPointLight?: boolean;
  spanSlice?: SpanSlice;
  sharedScreen?: SharedScreenSource | null;
  onSelect: (id: string) => void;
  onDragStart: (id: string, e: ThreeEvent<PointerEvent>) => void;
  onHover?: (id: string, hovered: boolean) => void;
  registerGroup?: (id: string, group: THREE.Group | null) => void;
  isDraggingRef?: { current: unknown };
}

function shallowRecordEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const ra = a as Record<string, unknown>;
  const rb = b as Record<string, unknown>;
  const keys = Object.keys(ra);
  if (keys.length !== Object.keys(rb).length) return false;
  return keys.every((k) => Object.is(ra[k], rb[k]));
}

function deskItemValueEqual(a: DeskItem, b: DeskItem): boolean {
  if (a === b) return true;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    const va = (a as unknown as Record<string, unknown>)[k];
    const vb = (b as unknown as Record<string, unknown>)[k];
    if (Object.is(va, vb)) continue;
    if (va && vb && typeof va === "object" && typeof vb === "object") {
      if (shallowRecordEqual(va, vb)) continue;
    }
    return false;
  }
  return true;
}

function fitStatusValueEqual(a: ItemFitStatus | undefined, b: ItemFitStatus | undefined): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.fits === b.fits &&
    a.overhangCm === b.overhangCm &&
    a.maxOverlapCm === b.maxOverlapCm &&
    a.onStandId === b.onStandId &&
    a.overhangEdges.join(",") === b.overhangEdges.join(",") &&
    a.overlapsWithIds.join(",") === b.overlapsWithIds.join(",")
  );
}

function clearanceStatusValueEqual(
  a: ItemClearanceStatus | undefined,
  b: ItemClearanceStatus | undefined,
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  if (a.hasConflict !== b.hasConflict) return false;
  if (Math.abs(a.mechanismMaxRatio - b.mechanismMaxRatio) > 0.001) return false;
  if (a.zones.length !== b.zones.length) return false;
  return a.zones.every((z, i) => {
    const o = b.zones[i];
    return (
      !!o &&
      z.kind === o.kind &&
      z.blocked === o.blocked &&
      z.blockedById === o.blockedById &&
      Math.round(z.availableCm * 10) === Math.round(o.availableCm * 10) &&
      Math.round(z.requiredCm * 10) === Math.round(o.requiredCm * 10)
    );
  });
}

function deskItemMeshPropsEqual(prev: DeskItemMeshProps, next: DeskItemMeshProps): boolean {
  return (
    deskItemValueEqual(prev.item, next.item) &&
    Object.is(prev.deskHeightCm, next.deskHeightCm) &&
    Object.is(prev.deskWidthCm, next.deskWidthCm) &&
    Object.is(prev.deskDepthCm, next.deskDepthCm) &&
    prev.isLowEnd === next.isLowEnd &&
    Object.is(prev.standElevationCm, next.standElevationCm) &&
    prev.standKind === next.standKind &&
    Object.is(prev.standDepthCm, next.standDepthCm) &&
    Object.is(prev.standTiltDeg, next.standTiltDeg) &&
    fitStatusValueEqual(prev.fitStatus, next.fitStatus) &&
    clearanceStatusValueEqual(prev.clearanceStatus, next.clearanceStatus) &&
    prev.pulseWarning === next.pulseWarning &&
    prev.showFitOverlay === next.showFitOverlay &&
    prev.selected === next.selected &&
    prev.lightingMood === next.lightingMood &&
    prev.renderStyle === next.renderStyle &&
    prev.assembleRevision === next.assembleRevision &&
    prev.itemIndex === next.itemIndex &&
    prev.reducedMotion === next.reducedMotion &&
    prev.hasPcCase === next.hasPcCase &&
    prev.hasDisplaySource === next.hasDisplaySource &&
    prev.allowPointLight === next.allowPointLight &&
    shallowRecordEqual(prev.spanSlice, next.spanSlice) &&
    shallowRecordEqual(prev.sharedScreen, next.sharedScreen) &&
    prev.onSelect === next.onSelect &&
    prev.onDragStart === next.onDragStart &&
    prev.onHover === next.onHover &&
    prev.registerGroup === next.registerGroup &&
    prev.isDraggingRef === next.isDraggingRef
  );
}

export const DeskItemMesh = memo(function DeskItemMesh({
  item,
  deskHeightCm,
  deskWidthCm = 160,
  deskDepthCm = 80,
  isLowEnd = false,
  standElevationCm = 0,
  standKind,
  standDepthCm = 0,
  standTiltDeg = 0,
  fitStatus,
  clearanceStatus,
  pulseWarning = false,
  showFitOverlay = true,
  selected,
  lightingMood,
  renderStyle = "toon",
  assembleRevision = 0,
  itemIndex = 0,
  reducedMotion = false,
  hasPcCase = true,
  hasDisplaySource = true,
  allowPointLight = true,
  spanSlice,
  sharedScreen = null,
  onSelect,
  onDragStart,
  onHover,
  registerGroup,
  isDraggingRef,
}: DeskItemMeshProps) {
  const invalidate = useThree((s) => s.invalidate);
  const groupRef = useRef<THREE.Group>(null);
  const groupCbRef = useCallback(
    (g: THREE.Group | null) => {
      groupRef.current = g;
      registerGroup?.(item.id, g);
    },
    [item.id, registerGroup],
  );
  const hitProxyRaycast = useCallback(
    function (this: THREE.Mesh, raycaster: THREE.Raycaster, intersects: THREE.Intersection[]) {
      if (isDraggingRef?.current) return;
      THREE.Mesh.prototype.raycast.call(this, raycaster, intersects);
    },
    [isDraggingRef],
  );

  const prevModColorsRef = useRef<{ finish?: string; accent?: string } | null>(null);
  const colorTweensRef = useRef<
    Array<{
      mat: THREE.MeshStandardMaterial;
      from: THREE.Color;
      to: THREE.Color;
      fromE: THREE.Color;
      toE: THREE.Color;
      tweenEmissive: boolean;
      start: number;
    }>
  >([]);
  useEffect(() => {
    const prev = prevModColorsRef.current;
    prevModColorsRef.current = { finish: item.finishColor, accent: item.accentColor };
    if (!prev || reducedMotion) return;
    const root = groupRef.current;
    if (!root) return;
    const pairs: Array<readonly [string | undefined, string | undefined]> = [
      [prev.finish, item.finishColor],
      [prev.accent, item.accentColor],
    ];
    for (const [oldHex, newHex] of pairs) {
      if (!oldHex || !newHex || oldHex === newHex) continue;
      const to = new THREE.Color(newHex);
      const from = new THREE.Color(oldHex);
      root.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const mat = obj.material;
        if (Array.isArray(mat) || !(mat instanceof THREE.MeshStandardMaterial)) return;
        if (mat.userData.isToonOutline || mat.userData.isToonHull) return;
        if (!mat.color.equals(to)) return;
        const tweenEmissive = mat.emissive.equals(to);
        colorTweensRef.current.push({
          mat,
          from: from.clone(),
          to: to.clone(),
          fromE: from.clone(),
          toE: to.clone(),
          tweenEmissive,
          start: performance.now(),
        });
        mat.color.copy(from);
        if (tweenEmissive) mat.emissive.copy(from);
      });
    }
  }, [item.finishColor, item.accentColor, reducedMotion]);

  const eff = effectiveBaseDimensions(item);
  const w = eff.w * CM_TO_M;
  const d = eff.d * CM_TO_M;
  const h = eff.h * CM_TO_M;

  const x = item.xCm * CM_TO_M;
  const z = item.zCm * CM_TO_M;
  const deskTopY = deskHeightCm * CM_TO_M;
  const onLaptopStand = item.kind === "laptop" && standKind === "laptop_stand" && standElevationCm > 0;
  const isUnderTray = item.kind === "drawer_unit" && item.drawerStyle === "under_tray";
  const isSuspendedPc = item.kind === "pc_case" && item.placement === "under_desk" && Boolean(item.caseShelfEnabled);
  const onSideExtension = standKind === "side_extension" && standElevationCm > 0;
  const baseY =
    item.placement === "under_desk"
      ? isUnderTray
        ? Math.max(0.05, deskTopY - 0.032 - h)
        : isSuspendedPc
          ? Math.max(0.08, deskTopY - 0.032 - h - 0.022)
          : 0.002
      : onSideExtension
        ? standElevationCm * CM_TO_M
        : onLaptopStand
          ? deskTopY + standElevationCm * CM_TO_M * 0.55
          : deskTopY + standElevationCm * CM_TO_M;
  const targetY = baseY;
  const rotY = (-item.rotationDeg * Math.PI) / 180;

  const animStateRef = useRef({
    elapsed: 0,
    settled: reducedMotion,
    currentY: reducedMotion
      ? targetY
      : isUnderTray
        ? Math.max(0.05, baseY - 0.14)
        : baseY + (item.placement === "under_desk" ? 0.18 : 0.48),
    currentScale: reducedMotion ? 1 : 0.86,
    currentRotY: rotY,
    targetRotY: rotY,
  });

  useLayoutEffect(() => {
    if (groupRef.current) {
      groupRef.current.rotation.y = animStateRef.current.currentRotY;
    }
  }, []);

  useEffect(() => {
    const st = animStateRef.current;
    if (reducedMotion) {
      st.currentRotY = rotY;
      st.targetRotY = rotY;
      if (groupRef.current) groupRef.current.rotation.y = rotY;
      return;
    }
    let diff = ((rotY - st.currentRotY + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) > 0.0005) {
      st.targetRotY = st.currentRotY + diff;
      st.settled = false;
    }
  }, [rotY, reducedMotion]);

  useEffect(() => {
    const st = animStateRef.current;
    if (reducedMotion) {
      st.settled = true;
      st.currentY = targetY;
      st.currentScale = 1;
      st.currentRotY = rotY;
      st.targetRotY = rotY;
      if (groupRef.current) {
        groupRef.current.position.y = targetY;
        groupRef.current.scale.setScalar(1);
        groupRef.current.rotation.y = rotY;
      }
      return;
    }
    st.elapsed = 0;
    st.settled = false;
    st.currentY = isUnderTray
      ? Math.max(0.05, baseY - 0.14)
      : baseY + (item.placement === "under_desk" ? 0.18 : 0.48);
    st.currentScale = 0.86;
    if (groupRef.current) {
      groupRef.current.position.y = st.currentY;
      groupRef.current.scale.setScalar(st.currentScale);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assembleRevision, reducedMotion]);

  useEffect(() => {
    if (!reducedMotion) {
      animStateRef.current.settled = false;
    } else if (groupRef.current) {
      animStateRef.current.currentY = targetY;
      groupRef.current.position.y = targetY;
    }
  }, [targetY, reducedMotion]);

  useFrame((_, delta) => {
    const list = colorTweensRef.current;
    if (list.length > 0) {
      const now = performance.now();
      colorTweensRef.current = list.filter((tw) => {
        const t = Math.min(1, (now - tw.start) / 550);
        const e = 1 - Math.pow(1 - t, 3);
        tw.mat.color.lerpColors(tw.from, tw.to, e);
        if (tw.tweenEmissive) tw.mat.emissive.lerpColors(tw.fromE, tw.toE, e);
        return t < 1;
      });
      if (colorTweensRef.current.length > 0) invalidate();
    }

    const grp = groupRef.current;
    const st = animStateRef.current;
    if (!grp || st.settled) return;

    const dt = Math.min(delta, 0.05);
    st.elapsed += dt;
    const delay = itemIndex * 0.048;

    if (st.elapsed < delay) {
      grp.position.y = st.currentY;
      grp.scale.setScalar(st.currentScale);
      return;
    }

    st.currentY = THREE.MathUtils.damp(st.currentY, targetY, 8.5, dt);
    const popElapsed = Math.max(0, st.elapsed - delay);
    const targetPopScale = popElapsed < 0.22 ? 1.045 : 1;
    st.currentScale = THREE.MathUtils.damp(st.currentScale, targetPopScale, 12, dt);
    st.currentRotY = THREE.MathUtils.damp(st.currentRotY, st.targetRotY, 13, dt);
    grp.position.y = st.currentY;
    grp.scale.setScalar(st.currentScale);
    grp.rotation.y = st.currentRotY;

    if (
      popElapsed >= 0.22 &&
      Math.abs(st.currentY - targetY) < 0.0006 &&
      Math.abs(st.currentScale - 1) < 0.001 &&
      Math.abs(st.currentRotY - st.targetRotY) < 0.0008
    ) {
      st.currentY = targetY;
      st.currentScale = 1;
      st.currentRotY = st.targetRotY;
      st.settled = true;
      grp.position.y = targetY;
      grp.scale.setScalar(1);
      grp.rotation.y = st.targetRotY;
    } else {
      invalidate();
    }
  });

  useLayoutEffect(() => {
    const root = groupRef.current;
    if (!root) return;
    applyRenderStyleToGroup(root, renderStyle);
    optimizeGroupForPerformance(root, isLowEnd || renderStyle !== "studio", true);
    root.traverse((obj) => {
      if (
        (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Sprite) &&
        !obj.userData.isHitProxy
      ) {
        obj.raycast = NOOP_RAYCAST;
      }
    });
  }, [
    renderStyle,
    item.kind,
    item.panelLook,
    item.pcCaseStyle,
    item.rgbEnabled,
    item.monitorStyle,
    item.standType,
    item.monitorCurve,
    item.chairStyle,
    item.chairHeadrest,
    item.chairArmrests,
    item.chairBase,
    item.laptopStyle,
    item.orientation,
    item.mugStyle,
    item.speakerStyle,
    item.micStyle,
    item.micArmStyle,
    item.audioInterfaceStyle,
    item.standStyle,
    item.lampStyle,
    item.laptopStandStyle,
    item.mousepadStyle,
    item.notebookStyle,
    item.pianoStyle,
    item.consoleStyle,
    item.printerStyle,
    item.printer3dStyle,
    item.scannerStyle,
    item.finishColor,
    item.accentColor,
    item.finishStyle,
    item.bezelColor,
    item.lampOn,
    item.lidOpen,
    item.extensionStyle,
    item.drawerStyle,
    item.shelfStyle,
    item.speakerPair,
    item.wristRest,
    item.keyboardStyle,
    item.mouseStyle,
    w,
    d,
    h,
  ]);

  const fits = fitStatus?.fits ?? true;
  const hasClearanceConflict = Boolean(clearanceStatus?.hasConflict);
  const highlightColor =
    pulseWarning || !fits
      ? "#eb7366"
      : selected
        ? item.locked
          ? "#4ade80"
          : hasClearanceConflict
            ? "#eb7366"
            : "#e58f3c"
        : "#5ec79a";
  const showOutline = showFitOverlay && (!fits || selected || pulseWarning);

  const standAngleRad = onLaptopStand
    ? (Math.max(0, Math.min(45, standTiltDeg)) * Math.PI) / 180
    : 0;
  const standDs = onLaptopStand ? standDepthCm * CM_TO_M : 0;

  const isChair = item.kind === "chair";
  const isLaptop = item.kind === "laptop";
  const isLaptopStand = item.kind === "laptop_stand";
  const chairStyle = item.chairStyle ?? "ergo";
  const chairSeatY = chairStyle === "stool" ? h * 0.88 : Math.min(0.47, h * 0.43);
  const chairSeatW = Math.min(w * 0.78, 0.52);
  const chairSeatD = Math.min(d * 0.74, 0.5);
  const hitW = isChair ? chairSeatW : Math.max(w, 0.05);
  const hitH = isChair
    ? 0.07
    : isLaptopStand
      ? Math.min(h * 0.42, 0.045)
      : item.kind === "mousepad"
        ? Math.max(h, 0.008)
        : item.kind === "keyboard"
          ? Math.max(h, 0.045)
          : Math.max(h, 0.024);
  const hitD = isChair ? chairSeatD : Math.max(d, 0.05);
  const laptopDeckH = Math.min(0.012, Math.max(0.008, h * 0.58));

  return (
    <group
      ref={groupCbRef}
      position-x={x}
      position-z={z}
      onPointerDown={(e) => {
        e.stopPropagation();
        onSelect(item.id);
        onDragStart(item.id, e);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        onHover?.(item.id, true);
      }}
      onPointerOut={() => {
        onHover?.(item.id, false);
      }}
    >
      {!isLaptop && (
        <mesh
          position={[0, isChair ? chairSeatY : hitH / 2, 0]}
          userData={{ isHitProxy: true, skipToon: true, skipOutline: true }}
          raycast={hitProxyRaycast}
        >
          <boxGeometry args={[hitW, hitH, hitD]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
        </mesh>
      )}
      <group
        position={onLaptopStand ? [0, 0, -standDs * 0.12] : [0, 0, 0]}
        rotation={[standAngleRad, 0, 0]}
      >
        <group position={onLaptopStand ? [0, 0.005, standDs * 0.18] : [0, 0, 0]}>
          {isLaptop && (
            <>
              <mesh
                position={[0, Math.max(h, 0.032) / 2, 0]}
                userData={{ isHitProxy: true, skipToon: true, skipOutline: true }}
                raycast={hitProxyRaycast}
              >
                <boxGeometry args={[hitW, Math.max(h, 0.032), hitD]} />
                <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
              </mesh>
              {(item.lidOpen ?? true) && (
                <mesh
                  position={[0, laptopDeckH + d * 0.48, -d * 0.5 - Math.sin(0.32) * d * 0.44]}
                  rotation={[-0.32, 0, 0]}
                  userData={{ isHitProxy: true, skipToon: true, skipOutline: true }}
                  raycast={hitProxyRaycast}
                >
                  <boxGeometry args={[hitW, d * 0.96, 0.036]} />
                  <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
                </mesh>
              )}
            </>
          )}
          {item.kind === "monitor" && (
            <MonitorModel
              item={item}
              w={w}
              d={d}
              h={h}
              lightingMood={lightingMood}
              reducedMotion={reducedMotion}
              hasPcCase={hasPcCase}
              hasDisplaySource={hasDisplaySource}
              spanSlice={spanSlice}
              sharedScreen={sharedScreen}
              deskWidthCm={deskWidthCm}
              deskDepthCm={deskDepthCm}
              isLowEnd={isLowEnd}
              allowPointLight={allowPointLight}
            />
          )}
          {item.kind === "laptop" && (
            <LaptopModel
              item={item}
              w={w}
              d={d}
              h={h}
              lightingMood={lightingMood}
              selected={selected}
              mechanismRatio={clearanceStatus?.mechanismMaxRatio ?? 1}
              blocked={hasClearanceConflict}
              reducedMotion={reducedMotion}
              hasPcCase={hasPcCase}
              spanSlice={spanSlice}
              sharedScreen={sharedScreen}
              deskWidthCm={deskWidthCm}
              deskDepthCm={deskDepthCm}
              isLowEnd={isLowEnd}
            />
          )}
          {item.kind === "laptop_stand" && <LaptopStandModel item={item} w={w} d={d} h={h} />}
          {item.kind === "keyboard" && (
            <KeyboardModel
              item={item}
              w={w}
              d={d}
              h={h}
              lightingMood={lightingMood}
              reducedMotion={reducedMotion}
              deskWidthCm={deskWidthCm}
              deskDepthCm={deskDepthCm}
              isLowEnd={isLowEnd}
            />
          )}
          {item.kind === "mouse" && (
            <MouseModel
              item={item}
              w={w}
              d={d}
              h={h}
              lightingMood={lightingMood}
              reducedMotion={reducedMotion}
              isLowEnd={isLowEnd}
            />
          )}
          {item.kind === "mousepad" && <MousepadModel item={item} w={w} d={d} h={h} />}
          {item.kind === "lamp" && <LampModel item={item} w={w} d={d} h={h} reducedMotion={reducedMotion} />}
          {item.kind === "speaker" && <SpeakerModel item={item} w={w} d={d} h={h} />}
          {item.kind === "console" && <ConsoleModel item={item} w={w} d={d} h={h} />}
          {item.kind === "microphone" && <MicrophoneModel item={item} w={w} d={d} h={h} />}
          {item.kind === "mic_arm" && <MicArmModel item={item} w={w} d={d} h={h} />}
          {item.kind === "audio_interface" && <AudioInterfaceModel item={item} w={w} d={d} h={h} />}
          {item.kind === "headphone_stand" && (
            <HeadphoneStandModel
              item={item}
              w={w}
              d={d}
              h={h}
              lightingMood={lightingMood}
              reducedMotion={reducedMotion}
              isLowEnd={isLowEnd}
            />
          )}
          {item.kind === "notebook" && <NotebookModel item={item} w={w} d={d} h={h} />}
          {item.kind === "phone" && (
            <PhoneModel item={item} w={w} d={d} h={h} lightingMood={lightingMood} />
          )}
          {item.kind === "mug" && (
            <MugModel item={item} w={w} d={d} h={h} reducedMotion={reducedMotion} />
          )}
          {item.kind === "pen" && <PenModel item={item} w={w} d={d} h={h} />}
          {item.kind === "pc_case" && (
            <PcCaseModel
              item={item}
              w={w}
              d={d}
              h={h}
              fits={fits}
              reducedMotion={reducedMotion}
              lightingMood={lightingMood}
              deskWidthCm={deskWidthCm}
              deskDepthCm={deskDepthCm}
              isLowEnd={isLowEnd}
            />
          )}
          {item.kind === "desk_shelf" && <DeskShelfModel item={item} w={w} d={d} h={h} />}
          {item.kind === "drawer_unit" && (
            <DrawerUnitModel
              item={item}
              w={w}
              d={d}
              h={h}
              selected={selected}
              mechanismRatio={clearanceStatus?.mechanismMaxRatio ?? 1}
              blocked={hasClearanceConflict}
              reducedMotion={reducedMotion}
            />
          )}
          {item.kind === "side_extension" && <SideExtensionModel item={item} w={w} d={d} h={h} />}
          {item.kind === "chair" && (
            <ChairModel
              item={item}
              w={w}
              d={d}
              h={h}
              selected={selected}
              mechanismRatio={clearanceStatus?.mechanismMaxRatio ?? 1}
              reducedMotion={reducedMotion}
            />
          )}
          {item.kind === "printer" && <PrinterModel item={item} w={w} d={d} h={h} />}
          {item.kind === "printer_3d" && <Printer3dModel item={item} w={w} d={d} h={h} />}
          {item.kind === "scanner" && <ScannerModel item={item} w={w} d={d} h={h} />}
          {item.kind === "piano_keyboard" && <PianoKeyboardModel item={item} w={w} d={d} h={h} />}
        </group>
      </group>

      {!isUnderTray && !isSuspendedPc && standElevationCm === 0 && <ContactShadowPlane w={w} d={d} />}

      {showOutline && (
        <LaserFootprintOverlay
          w={w}
          d={d}
          y={isUnderTray ? h : 0.003}
          kind={item.kind}
          active={showOutline}
          fits={fits}
          color={highlightColor}
        />
      )}
    </group>
  );
}, deskItemMeshPropsEqual);

function LaserFootprintOverlay({
  w,
  d,
  y = 0.003,
  kind,
  active,
  fits,
  color,
}: {
  w: number;
  d: number;
  y?: number;
  kind: DeskItem["kind"];
  active: boolean;
  fits: boolean;
  color: string;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const edgesRef = useRef<THREE.Group>(null);
  const arcRef = useRef<THREE.MeshBasicMaterial>(null);
  const edgeOpacityRef = useRef(0);

  useFrame((_, delta) => {
    let animating = false;
    const targetOpacity = active ? (fits ? 0.85 : 0.95) : 0;
    if (Math.abs(edgeOpacityRef.current - targetOpacity) > 0.002) {
      animating = true;
      edgeOpacityRef.current = THREE.MathUtils.damp(edgeOpacityRef.current, targetOpacity, 10, delta);
      if (Math.abs(edgeOpacityRef.current - targetOpacity) <= 0.002) {
        edgeOpacityRef.current = targetOpacity;
      }
      if (edgesRef.current) {
        for (const child of edgesRef.current.children) {
          if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshBasicMaterial) {
            child.material.opacity = edgeOpacityRef.current;
          }
        }
      }
    }
    const targetArcOpacity = active ? 0.16 : 0;
    if (arcRef.current && Math.abs(arcRef.current.opacity - targetArcOpacity) > 0.002) {
      animating = true;
      arcRef.current.opacity = THREE.MathUtils.damp(arcRef.current.opacity, targetArcOpacity, 8, delta);
      if (Math.abs(arcRef.current.opacity - targetArcOpacity) <= 0.002) {
        arcRef.current.opacity = targetArcOpacity;
      }
    }
    if (animating) invalidate();
  });

  const padW = w + 0.012;
  const padD = d + 0.012;
  const lineT = 0.0035;

  return (
    <group position={[0, y, 0]}>
      <group ref={edgesRef}>
        <mesh position={[0, 0, -padD / 2]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[padW, lineT]} />
          <meshBasicMaterial color={color} transparent opacity={0} depthWrite={false} />
        </mesh>
        <mesh position={[0, 0, padD / 2]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[padW, lineT]} />
          <meshBasicMaterial color={color} transparent opacity={0} depthWrite={false} />
        </mesh>
        <mesh position={[-padW / 2, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[lineT, padD]} />
          <meshBasicMaterial color={color} transparent opacity={0} depthWrite={false} />
        </mesh>
        <mesh position={[padW / 2, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[lineT, padD]} />
          <meshBasicMaterial color={color} transparent opacity={0} depthWrite={false} />
        </mesh>
      </group>
      {kind === "monitor" && (
        <mesh position={[0, -0.0005, d / 2]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.5, 0.75, 36, 1, 0, Math.PI]} />
          <meshBasicMaterial
            ref={arcRef}
            color={color}
            transparent
            opacity={0}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      )}
      {kind === "keyboard" && (
        <mesh position={[0, -0.0005, d / 2]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.24, 0.48, 36, 1, 0, Math.PI]} />
          <meshBasicMaterial
            ref={arcRef}
            color={color}
            transparent
            opacity={0}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      )}
      {kind === "chair" && (
        <mesh position={[0, -0.0005, -d / 2]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.35, 0.48, 36, 1, 0, Math.PI]} />
          <meshBasicMaterial
            ref={arcRef}
            color={color}
            transparent
            opacity={0}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  );
}
