import { useRef, memo, useEffect, useMemo, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

import { effectiveBaseDimensions } from "../core/fitMath";
import type { ClearanceEvaluation } from "../core/clearanceMath";
import type { TightestMarginInfo } from "../core/fitSolver";
import type { AdjustmentSuggestion, DeskFitReport, DeskItem, DeskSpec } from "../core/types";
import { formatDims, formatLen, type LengthUnit } from "../core/units";

const CM_TO_M = 0.01;
const _projVec = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);

export interface ProjectedLabelSpec {
  id: string;
  text: string;
  tone: "neutral" | "accent" | "good" | "warn";
  localCm: [number, number, number];
}

export interface SelectedPillBoxSpec {
  xCm: number;
  yBottomCm: number;
  yTopCm: number;
  zCm: number;
  halfWCm: number;
  halfDCm: number;
  rotDeg: number;
  /** When true, coordinates are already in room world space (used for RoomItems). */
  worldSpace?: boolean;
}

export function buildDimensionLabels(params: {
  desk: DeskSpec;
  items: readonly DeskItem[];
  fitReport: DeskFitReport;
  clearanceReport?: ClearanceEvaluation;
  selectedItem: DeskItem | null;
  hoveredItem?: DeskItem | null;
  activeSuggestion?: AdjustmentSuggestion | null;
  tightestMargin: TightestMarginInfo | null;
  unit: LengthUnit;
  showDimensions: boolean;
  /** Phones: at most one projected tag so the small viewport stays readable. */
  compact?: boolean;
  /** Suppress the selected item's dimension pill when FloatingItemActionPill is shown. */
  suppressSelectedDims?: boolean;
}): ProjectedLabelSpec[] {
  const {
    desk,
    items,
    fitReport,
    clearanceReport,
    selectedItem,
    hoveredItem = null,
    activeSuggestion = null,
    tightestMargin,
    unit,
    showDimensions,
    compact = false,
    suppressSelectedDims = false,
  } = params;
  if (!showDimensions && !selectedItem && !hoveredItem && !activeSuggestion) return [];

  const labels: ProjectedLabelSpec[] = [];
  const topY = desk.heightCm;

  if (showDimensions && !compact) {
    labels.push({
      id: "desk-w",
      text: `W ${formatLen(desk.widthCm, unit)}`,
      tone: "accent",
      localCm: [0, topY + 2, desk.depthCm / 2 + 22],
    });
    labels.push({
      id: "desk-d",
      text: `D ${formatLen(desk.depthCm, unit)}`,
      tone: "accent",
      localCm: [-desk.widthCm / 2 - 20, topY + 2, 0],
    });
  }

  if (hoveredItem && !compact && hoveredItem.id !== selectedItem?.id) {
    const hoverY =
      hoveredItem.placement === "under_desk"
        ? hoveredItem.heightCm
        : topY + hoveredItem.heightCm;
    labels.push({
      id: "hover-dims",
      text: `${hoveredItem.label} · ${formatDims(
        hoveredItem.widthCm,
        hoveredItem.depthCm,
        hoveredItem.heightCm,
        unit,
      )}`,
      tone: "neutral",
      localCm: [hoveredItem.xCm, hoverY + 10, hoveredItem.zCm],
    });
  }

  if (selectedItem) {
    const baseY = selectedItem.placement === "under_desk" ? selectedItem.heightCm : topY + selectedItem.heightCm;
    const selClr = clearanceReport?.items[selectedItem.id];

    if (!compact && !suppressSelectedDims) {
      const dimsText = formatDims(
        selectedItem.widthCm,
        selectedItem.depthCm,
        selectedItem.heightCm,
        unit,
      );
      // Fold the mechanism number into the same tag instead of stacking a second bubble.
      const mechText = selClr?.hasConflict && selClr.mechanismLabel ? ` · ${selClr.mechanismLabel}` : "";
      labels.push({
        id: "sel-dims",
        text: `${selectedItem.label} · ${dimsText}${mechText}`,
        tone: "neutral",
        localCm: [selectedItem.xCm, baseY + 12, selectedItem.zCm],
      });
    }

    if (tightestMargin) {
      const isTight = tightestMargin.distanceCm <= 2;
      // On phones only surface the tag when it is actually a warning.
      if (!compact || isTight) {
        labels.push({
          id: "sel-margin",
          text:
            tightestMargin.distanceCm < 0
              ? `Overhang ${Math.abs(tightestMargin.distanceCm)} cm`
              : `${formatLen(tightestMargin.distanceCm, unit)} to ${tightestMargin.targetLabel}`,
          tone: isTight ? "warn" : "good",
          localCm: [selectedItem.xCm, Math.max(8, topY + 3), selectedItem.zCm + effectiveBaseDimensions(selectedItem).d / 2 + 8],
        });
      }
    }
  }

  if (activeSuggestion && activeSuggestion.suggestedXCm !== null && activeSuggestion.suggestedZCm !== null && !compact) {
    const target = items.find((it) => it.id === activeSuggestion.itemId);
    if (target) {
      const midX = (target.xCm + activeSuggestion.suggestedXCm) * 0.5;
      const midZ = (target.zCm + activeSuggestion.suggestedZCm) * 0.5;
      const arrowY = target.placement === "under_desk" ? target.heightCm + 14 : topY + target.heightCm + 14;
      labels.push({
        id: "sug-arrow",
        text: `→ ${activeSuggestion.actionLabel}`,
        tone: "good",
        localCm: [midX, arrowY, midZ],
      });
    }
  }

  if (showDimensions && !compact) {
    let warnShown = 0;
    for (const item of items) {
      if (warnShown >= 1) break;
      const st = fitReport.items[item.id];
      const clr = clearanceReport?.items[item.id];
      const hasIssue = (st && !st.fits) || Boolean(clr?.hasConflict);
      if (!hasIssue || item.id === selectedItem?.id) continue;
      warnShown++;
      const y = (item.placement === "under_desk" ? item.heightCm : topY + item.heightCm) + 12;
      labels.push({
        id: `warn-${item.id}`,
        text: st && !st.fits ? `! ${item.label}: Fix fit` : `! ${item.label}: Clearance`,
        tone: "warn",
        localCm: [item.xCm, y, item.zCm],
      });
    }
  }

  return labels;
}

/**
 * Renders 3D ruler bars + 10 cm / 50 cm tick marks along the desk edges inside desk-local space.
 */
export const DeskRulers3D = memo(function DeskRulers3D({
  desk,
  items = [],
  fitReport,
  clearanceReport,
  showRulers,
  selectedItem,
  activeSuggestion = null,
  isBlueprint = false,
}: {
  desk: DeskSpec;
  items?: readonly DeskItem[];
  fitReport?: DeskFitReport;
  clearanceReport?: ClearanceEvaluation;
  showRulers: boolean;
  selectedItem: DeskItem | null;
  activeSuggestion?: AdjustmentSuggestion | null;
  isBlueprint?: boolean;
}) {
  const topY = desk.heightCm * CM_TO_M + 0.004;
  const hw = (desk.widthCm * CM_TO_M) / 2;
  const hd = (desk.depthCm * CM_TO_M) / 2;
  const wM = desk.widthCm * CM_TO_M;
  const dM = desk.depthCm * CM_TO_M;

  const lineColor = isBlueprint ? "#93c5fd" : "#e58f3c";
  const tickColor = isBlueprint ? "#e0f2fe" : "#f6e7d4";

  const widthTicks = useMemo(() => {
    const out: { x: number; major: boolean }[] = [];
    for (let cm = 0; cm <= desk.widthCm; cm += 10) {
      out.push({ x: (cm - desk.widthCm / 2) * CM_TO_M, major: cm % 50 === 0 });
    }
    return out;
  }, [desk.widthCm]);

  const depthTicks = useMemo(() => {
    const out: { z: number; major: boolean }[] = [];
    for (let cm = 0; cm <= desk.depthCm; cm += 10) {
      out.push({ z: (cm - desk.depthCm / 2) * CM_TO_M, major: cm % 50 === 0 });
    }
    return out;
  }, [desk.depthCm]);

  const conflictingItems = useMemo(() => {
    if (!showRulers || !fitReport) return [];
    return items
      .filter((it) => {
        const st = fitReport.items[it.id];
        const clr = clearanceReport?.items[it.id];
        return (st && !st.fits) || Boolean(clr?.hasConflict);
      })
      .slice(0, 4);
  }, [showRulers, fitReport, clearanceReport, items]);

  const arrowSpec = useMemo(() => {
    if (!activeSuggestion || activeSuggestion.suggestedXCm === null || activeSuggestion.suggestedZCm === null) {
      return null;
    }
    const source = items.find((it) => it.id === activeSuggestion.itemId);
    if (!source) return null;
    const dx = (activeSuggestion.suggestedXCm - source.xCm) * CM_TO_M;
    const dz = (activeSuggestion.suggestedZCm - source.zCm) * CM_TO_M;
    const len = Math.hypot(dx, dz);
    if (len < 0.01) return null;
    const y = (source.placement === "under_desk" ? source.heightCm : desk.heightCm + source.heightCm) * CM_TO_M + 0.06;
    const midX = ((source.xCm + activeSuggestion.suggestedXCm) * 0.5) * CM_TO_M;
    const midZ = ((source.zCm + activeSuggestion.suggestedZCm) * 0.5) * CM_TO_M;
    const yaw = Math.atan2(dx, dz);
    return {
      midPos: [midX, y, midZ] as [number, number, number],
      tipPos: [activeSuggestion.suggestedXCm * CM_TO_M, y, activeSuggestion.suggestedZCm * CM_TO_M] as [number, number, number],
      len,
      yaw,
    };
  }, [activeSuggestion, items, desk.heightCm]);

  if (!showRulers && !selectedItem && !arrowSpec) return null;

  return (
    <group>
      {showRulers && (
        <>
          {/* Front & Back width bars + ticks */}
          {[1, -1].map((side) => (
            <group key={`wrail-${side}`}>
              <mesh position={[0, topY, side * (hd + 0.055)]}>
                <boxGeometry args={[wM, 0.004, 0.006]} />
                <meshBasicMaterial color={lineColor} transparent opacity={side === 1 ? 0.92 : 0.55} />
              </mesh>
              {widthTicks.map((t) => (
                <mesh
                  key={`wt-${side}-${t.x.toFixed(3)}`}
                  position={[t.x, topY, side * (hd + (t.major ? 0.04 : 0.048))]}
                >
                  <boxGeometry args={[t.major ? 0.007 : 0.004, 0.004, t.major ? 0.038 : 0.022]} />
                  <meshBasicMaterial color={tickColor} transparent opacity={t.major ? 0.95 : 0.68} />
                </mesh>
              ))}
            </group>
          ))}

          {/* Right & Left depth bars + ticks */}
          {[1, -1].map((side) => (
            <group key={`drail-${side}`}>
              <mesh position={[side * (hw + 0.055), topY, 0]}>
                <boxGeometry args={[0.006, 0.004, dM]} />
                <meshBasicMaterial color={lineColor} transparent opacity={side === 1 ? 0.92 : 0.55} />
              </mesh>
              {depthTicks.map((t) => (
                <mesh
                  key={`dt-${side}-${t.z.toFixed(3)}`}
                  position={[side * (hw + (t.major ? 0.04 : 0.048)), topY, t.z]}
                >
                  <boxGeometry args={[t.major ? 0.038 : 0.022, 0.004, t.major ? 0.007 : 0.004]} />
                  <meshBasicMaterial color={tickColor} transparent opacity={t.major ? 0.95 : 0.68} />
                </mesh>
              ))}
            </group>
          ))}

          {/* 3D Warning Leader Lines pointing from conflicting items to floating warning tags */}
          {conflictingItems.map((it) => {
            const baseYM = (it.placement === "under_desk" ? it.heightCm : desk.heightCm + it.heightCm) * CM_TO_M;
            return (
              <mesh key={`lead-${it.id}`} position={[it.xCm * CM_TO_M, baseYM + 0.06, it.zCm * CM_TO_M]}>
                <cylinderGeometry args={[0.0025, 0.0025, 0.12, 6]} />
                <meshBasicMaterial color="#eb7366" transparent opacity={0.85} />
              </mesh>
            );
          })}
        </>
      )}

      {/* Selected item leader ticks to desk back edge */}
      {selectedItem && selectedItem.placement === "on_desk" && (
        <group position={[0, topY + 0.002, 0]}>
          <mesh position={[selectedItem.xCm * CM_TO_M, 0, (-desk.depthCm / 2 + selectedItem.zCm) * 0.5 * CM_TO_M]}>
            <boxGeometry
              args={[
                0.003,
                0.002,
                Math.max(0.01, Math.abs(selectedItem.zCm + desk.depthCm / 2) * CM_TO_M),
              ]}
            />
            <meshBasicMaterial color="#38bdf8" transparent opacity={0.4} />
          </mesh>
        </group>
      )}

      {/* Interactive 3D direction arrow for clicked warning fly-to suggestion */}
      {arrowSpec && (
        <group>
          <mesh position={arrowSpec.midPos} rotation={[0, arrowSpec.yaw, 0]} userData={{ skipToon: true }}>
            <boxGeometry args={[0.014, 0.012, arrowSpec.len]} />
            <meshBasicMaterial color="#5ec79a" />
          </mesh>
          <mesh
            position={arrowSpec.tipPos}
            rotation={[Math.PI / 2, arrowSpec.yaw, 0]}
            userData={{ skipToon: true }}
          >
            <coneGeometry args={[0.028, 0.055, 8]} />
            <meshBasicMaterial color="#5ec79a" />
          </mesh>
        </group>
      )}
    </group>
  );
});

/**
 * Translucent preview ghost mesh rendered for "Will It Fit?" checks.
 */
export function FitPreviewGhostMesh({
  item,
  fits,
  deskHeightCm,
}: {
  item: DeskItem;
  fits: boolean;
  deskHeightCm: number;
}) {
  const color = fits ? "#5ec79a" : "#eb7366";
  const { w, d, h } = effectiveBaseDimensions(item);
  const yCenterCm = item.placement === "under_desk" ? h / 2 : deskHeightCm + h / 2;
  const rotY = (-item.rotationDeg * Math.PI) / 180;

  const edgesGeo = useMemo(() => {
    const boxGeo = new THREE.BoxGeometry(w * CM_TO_M, h * CM_TO_M, d * CM_TO_M);
    const edges = new THREE.EdgesGeometry(boxGeo);
    boxGeo.dispose();
    return edges;
  }, [w, h, d]);
  useEffect(() => () => edgesGeo.dispose(), [edgesGeo]);

  return (
    <group
      position={[item.xCm * CM_TO_M, yCenterCm * CM_TO_M, item.zCm * CM_TO_M]}
      rotation={[0, rotY, 0]}
    >
      <mesh>
        <boxGeometry args={[w * CM_TO_M, h * CM_TO_M, d * CM_TO_M]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.12}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <lineSegments geometry={edgesGeo}>
        <lineBasicMaterial color={color} transparent opacity={0.95} />
      </lineSegments>
    </group>
  );
}

/**
 * Updates absolutely-positioned HTML tag DOM nodes directly via useFrame for zero React re-renders.
 */
export function DimensionsProjectionBridge({
  desk,
  labels,
  labelRefs,
  selectedBox = null,
  selectedPillRef,
  eyeHorizonCm = null,
  eyeHorizonRef,
}: {
  desk: DeskSpec;
  labels: readonly ProjectedLabelSpec[];
  labelRefs: RefObject<Record<string, HTMLDivElement | null>>;
  selectedBox?: SelectedPillBoxSpec | null;
  selectedPillRef?: RefObject<HTMLDivElement | null>;
  eyeHorizonCm?: number | null;
  eyeHorizonRef?: RefObject<HTMLDivElement | null>;
}) {
  const { camera, size } = useThree();
  const deskRotY = (-desk.rotationDeg * Math.PI) / 180;

  const lastProjKeyRef = useRef("");
  const cachedPillSizeRef = useRef<{ w: number; h: number }>({ w: 300, h: 56 });
  const lastPillBoxRef = useRef<SelectedPillBoxSpec | null>(null);

  useFrame(() => {
    // Fast dirty-check: skip all 3D->2D projections and DOM style writes when camera, desk, labels & selection are unchanged
    const me = camera.matrixWorldInverse.elements;
    const pe0 = camera.projectionMatrix.elements[0] ?? 0;
    const projKey = `${me[0].toFixed(4)},${me[1].toFixed(4)},${me[2].toFixed(4)},${me[4].toFixed(4)},${me[5].toFixed(4)},${me[8].toFixed(4)},${me[12].toFixed(4)},${me[13].toFixed(4)},${me[14].toFixed(4)}|${pe0.toFixed(4)}|${size.width}x${size.height}|${desk.xCm},${desk.zCm},${deskRotY.toFixed(4)}|${labels.length}|${selectedBox ? `${selectedBox.xCm},${selectedBox.zCm},${selectedBox.yTopCm},${selectedBox.rotDeg}` : "none"}`;
    if (projKey === lastProjKeyRef.current) return;
    lastProjKeyRef.current = projKey;

    const refs = labelRefs.current;
    if (refs && labels.length > 0) {
      for (let i = 0; i < labels.length; i++) {
        const lbl = labels[i]!;
        const el = refs[lbl.id];
        if (!el) continue;

        _projVec.set(lbl.localCm[0] * CM_TO_M, lbl.localCm[1] * CM_TO_M, lbl.localCm[2] * CM_TO_M);
        _projVec.applyAxisAngle(_upAxis, deskRotY);
        _projVec.x += desk.xCm * CM_TO_M;
        _projVec.z += desk.zCm * CM_TO_M;
        _projVec.project(camera);

        if (_projVec.z > 1 || _projVec.z < -1) {
          el.style.opacity = "0";
          continue;
        }

        const sx = (_projVec.x * 0.5 + 0.5) * size.width;
        const sy = (-_projVec.y * 0.5 + 0.5) * size.height;
        el.style.opacity = "1";
        el.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-50%, -100%)`;
      }
    }

    const pillEl = selectedPillRef?.current;
    if (pillEl) {
      if (!selectedBox) {
        pillEl.style.opacity = "0";
        pillEl.style.pointerEvents = "none";
      } else {
        const rad = (-selectedBox.rotDeg * Math.PI) / 180;
        const cosR = Math.cos(rad);
        const sinR = Math.sin(rad);

        let minSy = Infinity;
        let minSx = Infinity;
        let maxSx = -Infinity;
        let validCount = 0;

        const isWorld = Boolean(selectedBox.worldSpace);
        for (let yi = 0; yi < 2; yi++) {
          const yCm = yi === 0 ? selectedBox.yBottomCm : selectedBox.yTopCm;
          for (let xi = -1; xi <= 1; xi += 2) {
            for (let zi = -1; zi <= 1; zi += 2) {
              const lx = xi * selectedBox.halfWCm;
              const lz = zi * selectedBox.halfDCm;
              const dxCm = selectedBox.xCm + lx * cosR - lz * sinR;
              const dzCm = selectedBox.zCm + lx * sinR + lz * cosR;

              _projVec.set(dxCm * CM_TO_M, yCm * CM_TO_M, dzCm * CM_TO_M);
              if (!isWorld) {
                _projVec.applyAxisAngle(_upAxis, deskRotY);
                _projVec.x += desk.xCm * CM_TO_M;
                _projVec.z += desk.zCm * CM_TO_M;
              }
              _projVec.project(camera);

              if (_projVec.z <= 1 && _projVec.z >= -1) {
                const px = (_projVec.x * 0.5 + 0.5) * size.width;
                const py = (-_projVec.y * 0.5 + 0.5) * size.height;
                if (py < minSy) minSy = py;
                if (px < minSx) minSx = px;
                if (px > maxSx) maxSx = px;
                validCount++;
              }
            }
          }
        }

        // Also project the visual top-center so X tracks the center cleanly.
        _projVec.set(selectedBox.xCm * CM_TO_M, selectedBox.yTopCm * CM_TO_M, selectedBox.zCm * CM_TO_M);
        if (!isWorld) {
          _projVec.applyAxisAngle(_upAxis, deskRotY);
          _projVec.x += desk.xCm * CM_TO_M;
          _projVec.z += desk.zCm * CM_TO_M;
        }
        _projVec.project(camera);

        if (validCount === 0 || _projVec.z > 1 || _projVec.z < -1) {
          pillEl.style.opacity = "0";
          pillEl.style.pointerEvents = "none";
        } else {
          const centerSx = (_projVec.x * 0.5 + 0.5) * size.width;
          const rawSx = Number.isFinite(minSx) && Number.isFinite(maxSx)
            ? Math.max(minSx, Math.min(maxSx, centerSx))
            : centerSx;
          const rawSy = minSy - 6;

          // Measure pill dimensions only when selection changes — avoids per-frame forced layout reflow
          if (lastPillBoxRef.current !== selectedBox) {
            lastPillBoxRef.current = selectedBox;
            const measuredW = pillEl.offsetWidth;
            const measuredH = pillEl.offsetHeight;
            if (measuredW > 0) cachedPillSizeRef.current.w = measuredW;
            if (measuredH > 0) cachedPillSizeRef.current.h = measuredH;
          }
          const halfW = Math.max(110, cachedPillSizeRef.current.w * 0.5 + 10);
          const pillH = Math.max(48, cachedPillSizeRef.current.h + 12);
          const minX = Math.min(halfW, size.width * 0.5);
          const maxX = Math.max(minX, size.width - halfW);
          const minY = Math.min(pillH + 46, size.height * 0.5);
          const maxY = Math.max(minY, size.height - 76);

          const sx = Math.max(minX, Math.min(maxX, rawSx));
          const sy = Math.max(minY, Math.min(maxY, rawSy));
          pillEl.style.opacity = "1";
          pillEl.style.pointerEvents = "auto";
          pillEl.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-50%, -100%)`;
        }
      }
    }

    const eyeEl = eyeHorizonRef?.current;
    if (eyeEl && eyeHorizonCm !== null) {
      _projVec.set(0, eyeHorizonCm * CM_TO_M, -desk.depthCm * 0.2 * CM_TO_M);
      _projVec.applyAxisAngle(_upAxis, deskRotY);
      _projVec.x += desk.xCm * CM_TO_M;
      _projVec.z += desk.zCm * CM_TO_M;
      _projVec.project(camera);
      if (_projVec.z > 1 || _projVec.z < -1) {
        eyeEl.style.opacity = "0";
      } else {
        const rawSy = (-_projVec.y * 0.5 + 0.5) * size.height;
        const clampedSy = Math.max(72, Math.min(size.height - 96, rawSy));
        eyeEl.style.opacity = "1";
        eyeEl.style.transform = `translate3d(0, ${Math.round(clampedSy)}px, 0) translateY(-50%)`;
      }
    }
  });

  return null;
}

/**
 * Subtle desk-surface forearm reach arcs (40 cm primary, 60 cm extended) shown with the Ergo HUD.
 */
export function ForearmReachArc3D({ desk }: { desk: DeskSpec }) {
  const y = desk.heightCm * CM_TO_M + 0.004;
  const frontZ = (desk.depthCm * 0.5) * CM_TO_M;
  const maxR = Math.min(0.65, Math.max(0.45, desk.depthCm * CM_TO_M * 0.88));
  const primaryR = Math.min(0.4, maxR * 0.65);

  return (
    <group position={[0, y, frontZ]}>
      <mesh rotation={[-Math.PI / 2, 0, Math.PI]} userData={{ skipToon: true }}>
        <ringGeometry args={[primaryR - 0.004, primaryR + 0.004, 48, 1, 0, Math.PI]} />
        <meshBasicMaterial color="#5ec79a" transparent opacity={0.48} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, Math.PI]} userData={{ skipToon: true }}>
        <ringGeometry args={[maxR - 0.004, maxR + 0.004, 56, 1, 0, Math.PI]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.34} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

const TONE_CLASS: Record<ProjectedLabelSpec["tone"], string> = {
  neutral: "border-white/25 bg-[#0a0e15]/85 text-white",
  accent: "border-[#e58f3c]/60 bg-[#0a0e15]/88 text-[#fbbf77]",
  good: "border-[#5ec79a]/60 bg-[#0a0e15]/88 text-[#5ec79a]",
  warn: "border-[#eb7366]/70 bg-[#1a0b0e]/90 text-[#fca5a5]",
};

export function DimensionsHtmlLayer({
  labels,
  labelRefs,
}: {
  labels: readonly ProjectedLabelSpec[];
  labelRefs: RefObject<Record<string, HTMLDivElement | null>>;
}) {
  if (labels.length === 0) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      {labels.map((lbl) => (
        <div
          key={lbl.id}
          ref={(node) => {
            if (labelRefs.current) labelRefs.current[lbl.id] = node;
          }}
          style={{ opacity: 0, left: 0, top: 0 }}
          className={`absolute whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium shadow-md backdrop-blur-sm transition-opacity duration-150 ${TONE_CLASS[lbl.tone]}`}
        >
          {lbl.text}
        </div>
      ))}
    </div>
  );
}
