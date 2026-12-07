import { useMemo } from "react";
import * as THREE from "three";

import type { Component } from "@/core/generated/Component";
import type { StudioTheme } from "@/lib/useStudioTheme";

const MM_TO_M = 0.001;

function readSpecMm(part: Component, key: string, fallbackMm: number): number {
  const entries = part.specs[key];
  const val = entries?.[0]?.value;
  return typeof val === "number" && Number.isFinite(val) && val > 0 ? val : fallbackMm;
}

/**
 * Dimension-accurate procedural 3D industrial-design hardware sculpture.
 *
 * Purely visual presentation for the Character-Select carousel ("Fidelity can
 * vary, coordinates cannot"): reads real published mm dimensions from `catalog.json`
 * and never computes or overrides Rust compatibility verdicts.
 */
export function HardwareSculpture3D({
  part,
  studioTheme = "light",
}: {
  part: Component;
  studioTheme?: StudioTheme;
}) {
  const isLight = studioTheme === "light";

  const palette = useMemo(
    () => ({
      body: isLight ? "#1f2329" : "#252a31",
      bodySecondary: isLight ? "#323842" : "#38404a",
      metal: isLight ? "#b9bfc7" : "#9aa3ae",
      accent: isLight ? "#b85d19" : "#e58f3c",
      pcb: isLight ? "#181d22" : "#15191e",
      glass: isLight ? "#a5b2c0" : "#5e6e80",
    }),
    [isLight],
  );

  if (part.category === "gpu") {
    const lengthM = readSpecMm(part, "length_mm", 310) * MM_TO_M;
    const heightM = readSpecMm(part, "height_mm", 130) * MM_TO_M;
    const thicknessM = readSpecMm(part, "thickness_mm", 55) * MM_TO_M;
    const fanCount = lengthM > 0.28 ? 3 : 2;
    const fanRadius = Math.min(heightM * 0.36, (lengthM / fanCount) * 0.4);

    return (
      <group name={`sculpture-gpu-${part.id}`} position={[0, heightM / 2 + 0.015, 0]}>
        {/* Main anodized shroud */}
        <mesh>
          <boxGeometry args={[lengthM, heightM, thicknessM]} />
          <meshStandardMaterial color={palette.body} roughness={0.38} metalness={0.62} />
        </mesh>
        {/* Brushed aluminum backplate */}
        <mesh position={[0, 0, -thicknessM / 2 - 0.002]}>
          <boxGeometry args={[lengthM * 0.98, heightM * 0.96, 0.004]} />
          <meshStandardMaterial color={palette.metal} roughness={0.28} metalness={0.85} />
        </mesh>
        {/* Accent trim strip */}
        <mesh position={[0, heightM / 2 - 0.008, thicknessM / 2 + 0.001]}>
          <boxGeometry args={[lengthM * 0.6, 0.005, 0.003]} />
          <meshStandardMaterial color={palette.accent} roughness={0.3} metalness={0.7} />
        </mesh>
        {/* Recessed fan rings */}
        {Array.from({ length: fanCount }).map((_, idx) => {
          const span = lengthM * 0.78;
          const x = -span / 2 + (idx / (fanCount - 1)) * span;
          return (
            <mesh
              key={idx}
              position={[x, 0, thicknessM / 2 + 0.0015]}
              rotation={[Math.PI / 2, 0, 0]}
            >
              <cylinderGeometry args={[fanRadius, fanRadius, 0.004, 28]} />
              <meshStandardMaterial color={palette.bodySecondary} roughness={0.5} metalness={0.4} />
            </mesh>
          );
        })}
        {/* Rear PCIe I/O bracket */}
        <mesh position={[-lengthM / 2 - 0.003, -0.005, 0]}>
          <boxGeometry args={[0.006, heightM * 1.05, thicknessM * 0.72]} />
          <meshStandardMaterial color={palette.metal} roughness={0.25} metalness={0.9} />
        </mesh>
      </group>
    );
  }

  if (part.category === "case") {
    const lengthM = readSpecMm(part, "gpu_max_length_mm", 330) * MM_TO_M * 1.12;
    const heightM = readSpecMm(part, "cooler_max_height_mm", 155) * MM_TO_M * 1.75;
    const widthM = Math.max(0.16, readSpecMm(part, "cooler_max_height_mm", 155) * MM_TO_M * 1.18);

    return (
      <group name={`sculpture-case-${part.id}`} position={[0, heightM / 2 + 0.012, 0]}>
        {/* Matte steel chassis frame */}
        <mesh>
          <boxGeometry args={[lengthM, heightM, widthM]} />
          <meshStandardMaterial color={palette.body} roughness={0.55} metalness={0.35} />
        </mesh>
        {/* Smoked tempered glass side window inset */}
        <mesh position={[0, 0.004, widthM / 2 + 0.0015]}>
          <boxGeometry args={[lengthM * 0.86, heightM * 0.82, 0.004]} />
          <meshPhysicalMaterial
            color={palette.glass}
            roughness={0.08}
            metalness={0.1}
            transparent
            opacity={isLight ? 0.34 : 0.28}
            depthWrite={false}
          />
        </mesh>
        {/* Top anodized ventilation cap */}
        <mesh position={[0, heightM / 2 + 0.003, 0]}>
          <boxGeometry args={[lengthM * 0.96, 0.006, widthM * 0.96]} />
          <meshStandardMaterial color={palette.bodySecondary} roughness={0.42} metalness={0.55} />
        </mesh>
        {/* Grounded feet */}
        {[
          [-lengthM * 0.38, -heightM / 2 - 0.006, -widthM * 0.36],
          [lengthM * 0.38, -heightM / 2 - 0.006, -widthM * 0.36],
          [-lengthM * 0.38, -heightM / 2 - 0.006, widthM * 0.36],
          [lengthM * 0.38, -heightM / 2 - 0.006, widthM * 0.36],
        ].map((pos, idx) => (
          <mesh key={idx} position={pos as [number, number, number]}>
            <cylinderGeometry args={[0.012, 0.012, 0.012, 16]} />
            <meshStandardMaterial color={palette.metal} roughness={0.35} metalness={0.75} />
          </mesh>
        ))}
      </group>
    );
  }

  if (part.category === "cooler") {
    const heightM = readSpecMm(part, "height_mm", 120) * MM_TO_M;
    const isLowProfile = heightM < 0.09;
    const widthM = isLowProfile ? 0.095 : 0.125;
    const depthM = isLowProfile ? 0.095 : 0.072;

    return (
      <group name={`sculpture-cooler-${part.id}`} position={[0, heightM / 2 + 0.01, 0]}>
        {/* Aluminum fin stack */}
        <mesh>
          <boxGeometry args={[widthM, heightM * 0.84, depthM]} />
          <meshStandardMaterial color={palette.metal} roughness={0.32} metalness={0.82} />
        </mesh>
        {/* Copper coldplate base */}
        <mesh position={[0, -heightM * 0.45, 0]}>
          <boxGeometry args={[0.044, heightM * 0.1, 0.044]} />
          <meshStandardMaterial color={palette.accent} roughness={0.28} metalness={0.85} />
        </mesh>
        {/* Fan housing */}
        <mesh
          position={
            isLowProfile
              ? [0, heightM * 0.44, 0]
              : [0, 0, depthM / 2 + 0.012]
          }
        >
          <boxGeometry
            args={
              isLowProfile
                ? [widthM * 0.96, 0.016, depthM * 0.96]
                : [widthM * 0.96, heightM * 0.78, 0.024]
            }
          />
          <meshStandardMaterial color={palette.body} roughness={0.48} metalness={0.35} />
        </mesh>
      </group>
    );
  }

  if (part.category === "psu") {
    const lengthM = readSpecMm(part, "length_mm", 120) * MM_TO_M;
    const isSfx = (part.attrs.form_factor ?? "").toUpperCase().includes("SFX");
    const widthM = isSfx ? 0.125 : 0.15;
    const heightM = isSfx ? 0.0635 : 0.086;

    return (
      <group name={`sculpture-psu-${part.id}`} position={[0, heightM / 2 + 0.01, 0]}>
        <mesh>
          <boxGeometry args={[lengthM, heightM, widthM]} />
          <meshStandardMaterial color={palette.body} roughness={0.46} metalness={0.5} />
        </mesh>
        {/* Fan grille ring */}
        <mesh position={[0, heightM / 2 + 0.001, 0]}>
          <cylinderGeometry args={[Math.min(lengthM, widthM) * 0.36, Math.min(lengthM, widthM) * 0.36, 0.003, 28]} />
          <meshStandardMaterial color={palette.bodySecondary} roughness={0.4} metalness={0.65} />
        </mesh>
        {/* Accent badge */}
        <mesh position={[lengthM / 2 + 0.001, 0, 0]}>
          <boxGeometry args={[0.003, heightM * 0.24, widthM * 0.45]} />
          <meshStandardMaterial color={palette.accent} roughness={0.35} metalness={0.6} />
        </mesh>
      </group>
    );
  }

  if (part.category === "motherboard") {
    const isItx = (part.attrs.form_factor ?? "").toUpperCase().includes("ITX");
    const sizeX = isItx ? 0.17 : 0.244;
    const sizeY = isItx ? 0.17 : 0.305;

    return (
      <group name={`sculpture-mb-${part.id}`} position={[0, sizeY / 2 + 0.015, 0]}>
        {/* Matte PCB */}
        <mesh>
          <boxGeometry args={[sizeX, sizeY, 0.006]} />
          <meshStandardMaterial color={palette.pcb} roughness={0.65} metalness={0.25} />
        </mesh>
        {/* VRM & I/O armor */}
        <mesh position={[-sizeX * 0.32, sizeY * 0.14, 0.016]}>
          <boxGeometry args={[sizeX * 0.24, sizeY * 0.48, 0.026]} />
          <meshStandardMaterial color={palette.bodySecondary} roughness={0.36} metalness={0.72} />
        </mesh>
        {/* CPU Socket */}
        <mesh position={[0.005, sizeY * 0.14, 0.007]}>
          <boxGeometry args={[0.048, 0.048, 0.008]} />
          <meshStandardMaterial color={palette.metal} roughness={0.3} metalness={0.85} />
        </mesh>
        {/* Primary PCIe x16 slot */}
        <mesh position={[-0.01, -sizeY * 0.22, 0.008]}>
          <boxGeometry args={[0.092, 0.01, 0.01]} />
          <meshStandardMaterial color={palette.accent} roughness={0.3} metalness={0.8} />
        </mesh>
      </group>
    );
  }

  if (part.category === "memory") {
    const heightM = readSpecMm(part, "height_mm", 44) * MM_TO_M;
    return (
      <group name={`sculpture-ram-${part.id}`} position={[0, heightM / 2 + 0.01, 0]}>
        {[-0.012, 0.012].map((z, idx) => (
          <group key={idx} position={[0, 0, z]}>
            <mesh>
              <boxGeometry args={[0.133, heightM, 0.008]} />
              <meshStandardMaterial color={palette.body} roughness={0.32} metalness={0.75} />
            </mesh>
            <mesh position={[0, heightM / 2 + 0.002, 0]}>
              <boxGeometry args={[0.13, 0.004, 0.007]} />
              <meshStandardMaterial color={palette.metal} roughness={0.22} metalness={0.9} />
            </mesh>
          </group>
        ))}
      </group>
    );
  }

  // CPU IHS + substrate
  return (
    <group name={`sculpture-cpu-${part.id}`} position={[0, 0.03, 0]}>
      <mesh>
        <boxGeometry args={[0.045, 0.004, 0.045]} />
        <meshStandardMaterial color={palette.pcb} roughness={0.5} metalness={0.3} />
      </mesh>
      <mesh position={[0, 0.0045, 0]}>
        <boxGeometry args={[0.036, 0.005, 0.036]} />
        <meshStandardMaterial
          color={palette.metal}
          roughness={0.22}
          metalness={0.92}
        />
      </mesh>
    </group>
  );
}

export function sculptureEdgeColor(studioTheme: StudioTheme): THREE.ColorRepresentation {
  return studioTheme === "light" ? "#525860" : "#838f9c";
}
