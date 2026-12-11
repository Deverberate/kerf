import { useEffect, useMemo, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

import { effectiveBaseDimensions } from "../core/fitMath";
import type { ClearanceEvaluation } from "../core/clearanceMath";
import type { TightestMarginInfo } from "../core/fitSolver";
import type { DeskFitReport, DeskItem, DeskSpec } from "../core/types";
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

export function buildDimensionLabels(params: {
  desk: DeskSpec;
  items: readonly DeskItem[];
  fitReport: DeskFitReport;
  clearanceReport?: ClearanceEvaluation;
  selectedItem: DeskItem | null;
  tightestMargin: TightestMarginInfo | null;
  unit: LengthUnit;
  showDimensions: boolean;
}): ProjectedLabelSpec[] {
  const {
    desk,
    items,
    fitReport,
    clearanceReport,
    selectedItem,
    tightestMargin,
    unit,
    showDimensions,
  } = params;
  if (!showDimensions && !selectedItem) return [];

  const labels: ProjectedLabelSpec[] = [];
  const topY = desk.heightCm;

  if (showDimensions) {
    labels.push({
      id: "desk-w",
      text: `W ${formatLen(desk.widthCm, unit)}`,
      tone: "accent",
      localCm: [0, topY + 2, desk.depthCm / 2 + 12],
    });
    labels.push({
      id: "desk-d",
      text: `D ${formatLen(desk.depthCm, unit)}`,
      tone: "accent",
      localCm: [desk.widthCm / 2 + 14, topY + 2, 0],
    });
  }

  if (selectedItem) {
    const baseY = selectedItem.placement === "under_desk" ? selectedItem.heightCm : topY + selectedItem.heightCm;
    const dimsText = formatDims(
      selectedItem.widthCm,
      selectedItem.depthCm,
      selectedItem.heightCm,
      unit,
    );
    labels.push({
      id: "sel-dims",
      text: `${selectedItem.label} · ${dimsText}`,
      tone: "neutral",
      localCm: [selectedItem.xCm, baseY + 12, selectedItem.zCm],
    });

    if (tightestMargin) {
      labels.push({
        id: "sel-margin",
        text:
          tightestMargin.distanceCm < 0
            ? `Overhang ${Math.abs(tightestMargin.distanceCm)} cm`
            : `${formatLen(tightestMargin.distanceCm, unit)} to ${tightestMargin.targetLabel}`,
        tone: tightestMargin.distanceCm <= 2 ? "warn" : "good",
        localCm: [selectedItem.xCm, Math.max(8, topY + 3), selectedItem.zCm + effectiveBaseDimensions(selectedItem).d / 2 + 8],
      });
    }
  }

  if (showDimensions) {
    let warnShown = 0;
    for (const item of items) {
      if (warnShown >= 3) break;
      const st = fitReport.items[item.id];
      const clr = clearanceReport?.items[item.id];
      const hasIssue = (st && !st.fits) || Boolean(clr?.hasConflict);
      if (!hasIssue || item.id === selectedItem?.id) continue;
      warnShown++;
      const y = (item.placement === "under_desk" ? item.heightCm : topY + item.heightCm) + 10;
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
export function DeskRulers3D({
  desk,
  showRulers,
  selectedItem,
  isBlueprint = false,
}: {
  desk: DeskSpec;
  showRulers: boolean;
  selectedItem: DeskItem | null;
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

  if (!showRulers && !selectedItem) return null;

  return (
    <group>
      {showRulers && (
        <>
          {/* Front width bar */}
          <mesh position={[0, topY, hd + 0.055]}>
            <boxGeometry args={[wM, 0.003, 0.004]} />
            <meshBasicMaterial color={lineColor} transparent opacity={0.85} />
          </mesh>
          {widthTicks.map((t) => (
            <mesh key={`wt-${t.x.toFixed(3)}`} position={[t.x, topY, hd + (t.major ? 0.044 : 0.05)]}>
              <boxGeometry args={[t.major ? 0.004 : 0.002, 0.003, t.major ? 0.026 : 0.014]} />
              <meshBasicMaterial color={tickColor} transparent opacity={t.major ? 0.9 : 0.55} />
            </mesh>
          ))}

          {/* Right depth bar */}
          <mesh position={[hw + 0.055, topY, 0]}>
            <boxGeometry args={[0.004, 0.003, dM]} />
            <meshBasicMaterial color={lineColor} transparent opacity={0.85} />
          </mesh>
          {depthTicks.map((t) => (
            <mesh key={`dt-${t.z.toFixed(3)}`} position={[hw + (t.major ? 0.044 : 0.05), topY, t.z]}>
              <boxGeometry args={[t.major ? 0.026 : 0.014, 0.003, t.major ? 0.004 : 0.002]} />
              <meshBasicMaterial color={tickColor} transparent opacity={t.major ? 0.9 : 0.55} />
            </mesh>
          ))}
        </>
      )}

      {/* Selected item leader ticks to desk center edges */}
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
    </group>
  );
}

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

  const edgesGeo = useMemo(
    () => new THREE.EdgesGeometry(new THREE.BoxGeometry(w * CM_TO_M, h * CM_TO_M, d * CM_TO_M)),
    [w, h, d],
  );
  useEffect(() => () => edgesGeo.dispose(), [edgesGeo]);

  return (
    <group
      position={[item.xCm * CM_TO_M, yCenterCm * CM_TO_M, item.zCm * CM_TO_M]}
      rotation={[0, rotY, 0]}
    >
      <mesh>
        <boxGeometry args={[w * CM_TO_M, h * CM_TO_M, d * CM_TO_M]} />
        <meshBasicMaterial color={color} transparent opacity={0.22} depthWrite={false} />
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
}: {
  desk: DeskSpec;
  labels: readonly ProjectedLabelSpec[];
  labelRefs: RefObject<Record<string, HTMLDivElement | null>>;
}) {
  const { camera, size } = useThree();
  const deskRotY = (-desk.rotationDeg * Math.PI) / 180;

  useFrame(() => {
    const refs = labelRefs.current;
    if (!refs || labels.length === 0) return;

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
  });

  return null;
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
