import { memo, useEffect, useMemo } from "react";
import * as THREE from "three";

import { effectiveBaseDimensions } from "../core/fitMath";
import type { DeskFitReport, DeskItem, DeskSpec, RenderStyle } from "../core/types";
import { CM_TO_M } from "./items/itemHelpers";

const NOOP_RAYCAST = () => {};

interface CableSpec {
  id: string;
  geometry: THREE.TubeGeometry;
  plugPos: [number, number, number];
  plugRotY: number;
  color: string;
}

const POWERED_KINDS = new Set<DeskItem["kind"]>([
  "monitor",
  "pc_case",
  "console",
  "lamp",
  "speaker",
  "printer",
  "printer_3d",
]);

const USB_KINDS = new Set<DeskItem["kind"]>([
  "keyboard",
  "laptop",
  "audio_interface",
  "microphone",
  "scanner",
]);

function localToDesk(
  itemX: number,
  itemZ: number,
  rotY: number,
  lx: number,
  lz: number,
): [number, number] {
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  return [itemX + lx * cos + lz * sin, itemZ - lx * sin + lz * cos];
}

export const CableRoutingLayer = memo(function CableRoutingLayer({
  desk,
  items,
  fitReport,
  visible,
  renderStyle,
  isLowEnd = false,
}: {
  desk: DeskSpec;
  items: readonly DeskItem[];
  fitReport: DeskFitReport;
  visible: boolean;
  renderStyle: RenderStyle;
  isLowEnd?: boolean;
}) {
  const cables = useMemo<CableSpec[]>(() => {
    if (!visible) return [];

    const byId = new Map(items.map((it) => [it.id, it]));
    const w = desk.widthCm * CM_TO_M;
    const d = desk.depthCm * CM_TO_M;
    const deskTopY = desk.heightCm * CM_TO_M;
    const grommetX = THREE.MathUtils.clamp(-0.1, -w / 2 + 0.12, w / 2 - 0.12);
    const grommetZ = -d / 2 + 0.085;
    const corridorZ = -d / 2 + 0.042;
    const powerStripX = THREE.MathUtils.clamp(0.18, -w / 2 + 0.24, w / 2 - 0.24);
    const powerStripY = deskTopY - 0.032 - 0.022;
    const powerStripZ = -d / 2 + 0.11;
    const segments = isLowEnd ? 12 : 18;

    const specs: CableSpec[] = [];
    let powerSlotIdx = 0;

    for (const item of items) {
      const isPower = POWERED_KINDS.has(item.kind);
      const isUsb = USB_KINDS.has(item.kind);
      if (!isPower && !isUsb) continue;
      if (item.placement !== "on_desk" && item.kind !== "pc_case") continue;

      const eff = effectiveBaseDimensions(item);
      const iw = eff.w * CM_TO_M;
      const id = eff.d * CM_TO_M;
      const ih = eff.h * CM_TO_M;
      const itemX = item.xCm * CM_TO_M;
      const itemZ = item.zCm * CM_TO_M;
      const rotY = (-item.rotationDeg * Math.PI) / 180;

      const fit = fitReport.items[item.id];
      const stand = fit?.onStandId ? byId.get(fit.onStandId) : undefined;
      const standElevM = stand ? stand.heightCm * CM_TO_M : 0;
      const standDepthM = stand ? effectiveBaseDimensions(stand).d * CM_TO_M : 0;
      const baseY =
        item.placement === "under_desk"
          ? 0.002
          : item.kind === "laptop" && stand?.kind === "laptop_stand" && standElevM > 0
            ? deskTopY + standElevM * 0.55
            : deskTopY + standElevM;

      // Port position on the rear face of the item
      let portY = baseY + Math.min(ih * 0.28, 0.055);
      if (item.kind === "monitor") portY = baseY + ih * 0.42;
      else if (item.kind === "laptop") portY = baseY + 0.012;
      else if (item.kind === "keyboard") portY = baseY + ih * 0.45;
      else if (item.kind === "pc_case") portY = baseY + ih * 0.22;

      const rearClearance = Math.max(id, standDepthM) / 2 + 0.022;
      const portLocalX = item.kind === "keyboard" ? -iw * 0.25 : 0;

      const [px, pz] = localToDesk(itemX, itemZ, rotY, portLocalX, -id / 2 - 0.004);
      const [ex, ez] = localToDesk(itemX, itemZ, rotY, portLocalX, -rearClearance);

      const surfaceY = deskTopY + 0.0045;
      const points: THREE.Vector3[] = [
        new THREE.Vector3(px, portY, pz),
        new THREE.Vector3(ex, Math.max(surfaceY, portY - 0.035), ez),
      ];

      if (item.placement === "under_desk") {
        // Under-desk PC case routes directly up to the power strip with a natural loop
        const midX = THREE.MathUtils.lerp(ex, powerStripX, 0.5);
        const sagY = Math.min(portY, powerStripY) - 0.08;
        points.push(
          new THREE.Vector3(midX, Math.max(0.06, sagY), THREE.MathUtils.lerp(ez, powerStripZ, 0.5)),
          new THREE.Vector3(powerStripX - 0.06 + (powerSlotIdx % 4) * 0.04, powerStripY + 0.01, powerStripZ),
        );
        powerSlotIdx++;
      } else {
        // Surface-hugging curve into the rear corridor, then through the grommet
        const clampedCorridorZ = Math.min(ez, corridorZ);
        const approachX = THREE.MathUtils.lerp(ex, grommetX, 0.35);
        points.push(
          new THREE.Vector3(ex, surfaceY, Math.min(ez - 0.015, ez)),
          new THREE.Vector3(approachX, surfaceY, clampedCorridorZ),
          new THREE.Vector3(
            grommetX + (ex - grommetX) * 0.08,
            deskTopY + 0.005,
            grommetZ - 0.012,
          ),
          new THREE.Vector3(grommetX, deskTopY + 0.002, grommetZ),
        );

        if (isPower) {
          const slotOffset = -0.075 + (powerSlotIdx % 5) * 0.036;
          powerSlotIdx++;
          points.push(
            new THREE.Vector3(
              THREE.MathUtils.lerp(grommetX, powerStripX, 0.45),
              deskTopY - 0.115,
              grommetZ + 0.025,
            ),
            new THREE.Vector3(powerStripX + slotOffset, powerStripY + 0.012, powerStripZ),
          );
        } else {
          // USB peripherals tuck cleanly below the grommet
          points.push(new THREE.Vector3(grommetX, deskTopY - 0.055, grommetZ + 0.01));
        }
      }

      const curve = new THREE.CatmullRomCurve3(points, false, "centripetal", 0.45);
      const radius = isPower ? 0.0028 : 0.0021;
      const geometry = new THREE.TubeGeometry(curve, segments, radius, 6, false);

      const cableColor =
        renderStyle === "blueprint"
          ? "#38bdf8"
          : isPower
            ? "#181d26"
            : item.accentColor ?? "#2c3442";

      specs.push({
        id: item.id,
        geometry,
        plugPos: [px, portY, pz],
        plugRotY: rotY,
        color: cableColor,
      });
    }

    return specs;
  }, [desk.widthCm, desk.depthCm, desk.heightCm, items, fitReport, visible, renderStyle, isLowEnd]);

  useEffect(() => {
    return () => {
      for (const c of cables) {
        c.geometry.dispose();
      }
    };
  }, [cables]);

  if (!visible || cables.length === 0) return null;

  return (
    <group
      position={[desk.xCm * CM_TO_M, 0, desk.zCm * CM_TO_M]}
      rotation={[0, (-desk.rotationDeg * Math.PI) / 180, 0]}
    >
      {cables.map((c) => (
        <group key={c.id}>
          <mesh geometry={c.geometry} raycast={NOOP_RAYCAST}>
            <meshStandardMaterial
              color={c.color}
              roughness={renderStyle === "blueprint" ? 0.4 : 0.74}
              metalness={renderStyle === "blueprint" ? 0.2 : 0.12}
            />
          </mesh>
          {/* Molded strain-relief connector plug at port */}
          <mesh
            position={c.plugPos}
            rotation={[Math.PI / 2, 0, c.plugRotY]}
            raycast={NOOP_RAYCAST}
          >
            <cylinderGeometry args={[0.0042, 0.0038, 0.012, 8]} />
            <meshStandardMaterial color="#11151c" roughness={0.45} metalness={0.5} />
          </mesh>
        </group>
      ))}
    </group>
  );
});
