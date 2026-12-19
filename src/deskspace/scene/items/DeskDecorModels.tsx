import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

import type { DeskItem, LampStyleKind } from "../../core/types";
import { getSteamPuffTexture } from "../proceduralTextures";
import { getRoundedBoxGeometry } from "../roundedBoxCache";

export function LampModel({
  item,
  w,
  d,
  h,
  reducedMotion,
}: {
  item: DeskItem;
  w: number;
  d: number;
  h: number;
  reducedMotion: boolean;
}) {
  const style: LampStyleKind = item.lampStyle ?? "architect_arm";
  const baseR = Math.min(w, d) * 0.44;
  const isOn = item.lampOn ?? true;
  const finish = item.finishColor ?? (style === "banker_task" ? "#b8904a" : style === "mushroom_dome" ? "#ece6dc" : "#1b1f26");
  const accent = item.accentColor ?? "#c8a26a";
  const bulbMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const spotRef = useRef<THREE.SpotLight>(null);
  const targetRef = useRef<THREE.Object3D>(null);

  useLayoutEffect(() => {
    if (spotRef.current && targetRef.current) {
      spotRef.current.target = targetRef.current;
    }
  }, [isOn, style]);

  useFrame(({ clock }) => {
    if (!isOn || reducedMotion || !bulbMatRef.current) return;
    const t = clock.elapsedTime;
    const flicker = 1 + Math.sin(t * 17.3) * 0.002 + Math.sin(t * 29.7) * 0.0015;
    bulbMatRef.current.emissiveIntensity = (style === "halo_bar" ? 2.1 : 2.35) * flicker;
  });

  if (style === "halo_bar") {
    const barW = Math.max(w * 0.96, 0.24);
    const barY = h * 0.92;
    return (
      <group>
        {/* Weighted brushed aluminum base with touch dimmer ring */}
        <mesh position={[0, 0.008, -d * 0.08]} castShadow receiveShadow>
          <cylinderGeometry args={[baseR * 0.88, baseR * 0.95, 0.016, 28]} />
          <meshPhysicalMaterial color={finish} metalness={0.86} roughness={0.22} clearcoat={0.28} />
        </mesh>
        <mesh position={[0, 0.0165, -d * 0.08 + baseR * 0.42]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.008, 0.012, 18]} />
          <meshStandardMaterial
            color={isOn ? "#ffcf8c" : "#3a414e"}
            emissive={isOn ? "#ffaa55" : "#000000"}
            emissiveIntensity={isOn ? 1.4 : 0}
          />
        </mesh>
        {/* Slender vertical rear stem */}
        <mesh position={[0, barY * 0.5, -d * 0.16]} castShadow>
          <boxGeometry args={[0.014, barY, 0.012]} />
          <meshPhysicalMaterial color={finish} metalness={0.88} roughness={0.2} clearcoat={0.22} />
        </mesh>
        {/* Cantilevered top horizontal bridge */}
        <mesh position={[0, barY, -d * 0.02]} geometry={getRoundedBoxGeometry(0.016, 0.012, d * 0.34, 0.003)} castShadow>
          <meshPhysicalMaterial color={finish} metalness={0.88} roughness={0.2} />
        </mesh>
        {/* Floating LED task light bar */}
        <mesh position={[0, barY, d * 0.12]} geometry={getRoundedBoxGeometry(barW, 0.014, 0.026, 0.004)} castShadow>
          <meshPhysicalMaterial color={finish} metalness={0.85} roughness={0.22} clearcoat={0.3} />
        </mesh>
        {/* Frosted under-bar LED diffuser strip */}
        <mesh position={[0, barY - 0.0075, d * 0.12]} userData={{ skipToon: true }}>
          <boxGeometry args={[barW * 0.9, 0.002, 0.016]} />
          <meshStandardMaterial
            ref={bulbMatRef}
            color={isOn ? "#ffe3b8" : "#3a3d45"}
            emissive={isOn ? "#ffb866" : "#000000"}
            emissiveIntensity={isOn ? 2.1 : 0}
            toneMapped={!isOn}
          />
        </mesh>
        <object3D ref={targetRef} position={[0, 0.01, d * 0.16]} />
        {isOn && (
          <spotLight
            ref={spotRef}
            position={[0, barY - 0.02, d * 0.12]}
            color="#ffd199"
            intensity={3.2}
            distance={2.4}
            angle={1.05}
            penumbra={0.75}
            decay={1.5}
          />
        )}
      </group>
    );
  }

  if (style === "mushroom_dome") {
    const domeR = Math.min(w, d) * 0.48;
    const stemH = h * 0.68;
    return (
      <group>
        {/* Sculpted flared trumpet base */}
        <mesh position={[0, stemH * 0.12, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[domeR * 0.34, domeR * 0.62, stemH * 0.24, 28]} />
          <meshPhysicalMaterial color={finish} roughness={0.22} metalness={0.14} clearcoat={0.7} />
        </mesh>
        {/* Tapered waist stem */}
        <mesh position={[0, stemH * 0.56, 0]} castShadow>
          <cylinderGeometry args={[domeR * 0.19, domeR * 0.34, stemH * 0.72, 24]} />
          <meshPhysicalMaterial color={finish} roughness={0.22} metalness={0.14} clearcoat={0.7} />
        </mesh>
        {/* Glossy mushroom dome shade */}
        <mesh position={[0, h * 0.62, 0]} scale={[1, 0.78, 1]} castShadow receiveShadow>
          <sphereGeometry args={[domeR, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.54]} />
          <meshPhysicalMaterial
            color={finish}
            roughness={0.16}
            metalness={0.08}
            clearcoat={0.9}
            clearcoatRoughness={0.08}
            side={THREE.DoubleSide}
          />
        </mesh>
        {/* Top brass finial cap */}
        <mesh position={[0, h * 0.62 + domeR * 0.78, 0]}>
          <cylinderGeometry args={[0.011, 0.013, 0.008, 18]} />
          <meshPhysicalMaterial color={accent} metalness={0.9} roughness={0.2} />
        </mesh>
        {/* Warm opal underside diffuser bowl */}
        <mesh position={[0, h * 0.61, 0]} rotation={[Math.PI, 0, 0]} userData={{ skipToon: true }}>
          <sphereGeometry args={[domeR * 0.66, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.42]} />
          <meshStandardMaterial
            ref={bulbMatRef}
            color={isOn ? "#ffe1b0" : "#5c5a54"}
            emissive={isOn ? "#ffae58" : "#000000"}
            emissiveIntensity={isOn ? 2.15 : 0}
            roughness={0.3}
            toneMapped={!isOn}
          />
        </mesh>
        <object3D ref={targetRef} position={[0, 0.01, 0]} />
        {isOn && (
          <spotLight
            ref={spotRef}
            position={[0, h * 0.58, 0]}
            color="#ffb463"
            intensity={2.9}
            distance={2.1}
            angle={1.15}
            penumbra={0.82}
            decay={1.5}
          />
        )}
      </group>
    );
  }

  if (style === "banker_task") {
    const brass = "#c59b4f";
    const shadeCol = item.finishColor && item.finishColor !== "#1b1f26" ? item.finishColor : "#126b48";
    const shadeW = Math.min(w * 0.92, 0.22);
    return (
      <group>
        {/* Stepped antique brass pedestal */}
        <mesh position={[0, 0.01, -d * 0.06]} castShadow receiveShadow>
          <cylinderGeometry args={[baseR * 0.86, baseR * 0.98, 0.02, 24]} />
          <meshPhysicalMaterial color={brass} metalness={0.9} roughness={0.24} clearcoat={0.3} />
        </mesh>
        <mesh position={[0, 0.025, -d * 0.06]} castShadow>
          <cylinderGeometry args={[baseR * 0.52, baseR * 0.72, 0.014, 24]} />
          <meshPhysicalMaterial color={brass} metalness={0.92} roughness={0.22} />
        </mesh>
        {/* Curved vintage brass column */}
        <mesh position={[0, h * 0.42, -d * 0.1]} rotation={[0.08, 0, 0]} castShadow>
          <cylinderGeometry args={[0.008, 0.012, h * 0.72, 16]} />
          <meshPhysicalMaterial color={brass} metalness={0.92} roughness={0.2} />
        </mesh>
        {/* Twin Y-fork bracket holding the glass shade */}
        {([-1, 1] as const).map((side) => (
          <mesh key={side} position={[side * shadeW * 0.48, h * 0.78, d * 0.02]} rotation={[0.25, 0, side * -0.18]} castShadow>
            <cylinderGeometry args={[0.0045, 0.005, h * 0.22, 10]} />
            <meshPhysicalMaterial color={brass} metalness={0.92} roughness={0.2} />
          </mesh>
        ))}
        {/* Iconic curved emerald-glass banker shade */}
        <mesh
          position={[0, h * 0.82, d * 0.06]}
          rotation={[0.32, 0, Math.PI / 2]}
          castShadow
        >
          <cylinderGeometry args={[0.056, 0.056, shadeW, 24, 1, true, -Math.PI * 0.52, Math.PI * 1.04]} />
          <meshPhysicalMaterial
            color={shadeCol}
            emissive={isOn ? shadeCol : "#000000"}
            emissiveIntensity={isOn ? 0.55 : 0}
            roughness={0.14}
            metalness={0.08}
            clearcoat={0.92}
            side={THREE.DoubleSide}
          />
        </mesh>
        {/* Brass shade end caps */}
        {([-1, 1] as const).map((side) => (
          <mesh key={`cap-${side}`} position={[side * (shadeW * 0.5 + 0.002), h * 0.82, d * 0.06]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.014, 0.014, 0.006, 14]} />
            <meshPhysicalMaterial color={brass} metalness={0.92} roughness={0.2} />
          </mesh>
        ))}
        {/* Warm Edison bulb + pull chain */}
        <mesh position={[0, h * 0.79, d * 0.06]}>
          <sphereGeometry args={[0.02, 14, 14]} />
          <meshStandardMaterial
            ref={bulbMatRef}
            color={isOn ? "#ffd89b" : "#3a3d45"}
            emissive={isOn ? "#ffaa48" : "#000000"}
            emissiveIntensity={isOn ? 2.35 : 0}
            toneMapped={!isOn}
          />
        </mesh>
        <mesh position={[shadeW * 0.26, h * 0.68, d * 0.04]}>
          <cylinderGeometry args={[0.0014, 0.0014, 0.08, 8]} />
          <meshPhysicalMaterial color={brass} metalness={0.9} roughness={0.22} />
        </mesh>
        <mesh position={[shadeW * 0.26, h * 0.635, d * 0.04]}>
          <sphereGeometry args={[0.0045, 10, 10]} />
          <meshPhysicalMaterial color={brass} metalness={0.9} roughness={0.22} />
        </mesh>
        <object3D ref={targetRef} position={[0, 0.01, d * 0.22]} />
        {isOn && (
          <spotLight
            ref={spotRef}
            position={[0, h * 0.76, d * 0.08]}
            color="#ffba6b"
            intensity={3.1}
            distance={2.2}
            angle={0.88}
            penumbra={0.7}
            decay={1.5}
          />
        )}
      </group>
    );
  }

  // Default: "architect_arm" — articulated dual-segment spring-tension task lamp
  const jointY = h * 0.56;
  const jointZ = -baseR * 0.65;
  return (
    <group>
      {/* Weighted stepped base */}
      <mesh position={[0, 0.01, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[baseR * 0.94, baseR * 1.02, 0.02, 28]} />
        <meshPhysicalMaterial color={finish} metalness={0.86} roughness={0.22} clearcoat={0.32} />
      </mesh>
      <mesh position={[0, 0.023, -baseR * 0.16]} castShadow>
        <cylinderGeometry args={[0.018, 0.022, 0.016, 16]} />
        <meshPhysicalMaterial color="#2a303b" metalness={0.9} roughness={0.2} />
      </mesh>
      {/* Lower dual-rod articulated arm */}
      {([-0.008, 0.008] as const).map((ox, idx) => (
        <mesh
          key={`low-${idx}`}
          position={[ox, jointY * 0.52, -baseR * 0.42]}
          rotation={[-0.24, 0, 0]}
          castShadow
        >
          <cylinderGeometry args={[0.0042, 0.0046, jointY * 0.98, 10]} />
          <meshPhysicalMaterial color={finish} metalness={0.88} roughness={0.22} />
        </mesh>
      ))}
      {/* Mid-arm machined brass/chrome tension elbow knuckle */}
      <mesh position={[0, jointY, jointZ]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.011, 0.011, 0.028, 16]} />
        <meshPhysicalMaterial color={accent} metalness={0.92} roughness={0.2} />
      </mesh>
      {/* Upper articulated arm reaching forward */}
      <mesh
        position={[0, (jointY + h * 0.9) * 0.5, (jointZ + baseR * 0.16) * 0.5]}
        rotation={[0.68, 0, 0]}
        castShadow
      >
        <cylinderGeometry args={[0.0055, 0.0065, h * 0.46, 12]} />
        <meshPhysicalMaterial color={finish} metalness={0.88} roughness={0.22} />
      </mesh>
      {/* Head pivot knuckle */}
      <mesh position={[0, h * 0.91, baseR * 0.12]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.009, 0.009, 0.02, 14]} />
        <meshPhysicalMaterial color={accent} metalness={0.92} roughness={0.2} />
      </mesh>
      {/* Spun-metal conical task shade with top cooling crown */}
      <mesh position={[0, h * 0.86, baseR * 0.16]} rotation={[-0.28, 0, 0]} castShadow>
        <cylinderGeometry args={[0.026, 0.072, 0.088, 26, 1, true]} />
        <meshPhysicalMaterial color={finish} metalness={0.84} roughness={0.24} clearcoat={0.35} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, h * 0.905, baseR * 0.145]} rotation={[-0.28, 0, 0]} castShadow>
        <cylinderGeometry args={[0.022, 0.027, 0.026, 20]} />
        <meshPhysicalMaterial color={finish} metalness={0.86} roughness={0.24} />
      </mesh>
      {/* Glowing warm LED bulb */}
      <mesh position={[0, h * 0.82, baseR * 0.18]}>
        <sphereGeometry args={[0.021, 14, 14]} />
        <meshStandardMaterial
          ref={bulbMatRef}
          color={isOn ? "#ffcf8c" : "#3a3d45"}
          emissive={isOn ? "#ffaa55" : "#000000"}
          emissiveIntensity={isOn ? 2.35 : 0}
          toneMapped={!isOn}
        />
      </mesh>
      <object3D ref={targetRef} position={[0, 0.01, baseR * 0.18 + h * 0.44]} />
      {isOn && (
        <spotLight
          ref={spotRef}
          position={[0, h * 0.8, baseR * 0.18]}
          color="#ffb362"
          intensity={3.4}
          distance={2.4}
          angle={0.82}
          penumbra={0.68}
          decay={1.5}
        />
      )}
    </group>
  );
}

const DRINK_STYLE: Record<
  NonNullable<DeskItem["mugDrink"]>,
  { color: string; fogColor: string; vaporMode: "hot" | "cool" | "none"; fogScale: number }
> = {
  coffee: { color: "#2d1910", fogColor: "#ffffff", vaporMode: "hot", fogScale: 1.0 },
  matcha: { color: "#5e8f3c", fogColor: "#dcf2d2", vaporMode: "hot", fogScale: 0.9 },
  tea: { color: "#9c551c", fogColor: "#fff1d6", vaporMode: "hot", fogScale: 0.85 },
  cocoa: { color: "#3d2015", fogColor: "#ffece0", vaporMode: "hot", fogScale: 1.25 },
  iced: { color: "#5c3018", fogColor: "#cbe7ff", vaporMode: "cool", fogScale: 0.95 },
  water: { color: "#b6e1fa", fogColor: "#e8f6ff", vaporMode: "none", fogScale: 0 },
};

export function MugModel({
  item,
  w,
  d,
  h,
  reducedMotion,
}: {
  item: DeskItem;
  w: number;
  d: number;
  h: number;
  reducedMotion: boolean;
}) {
  const style = item.mugStyle ?? "classic";
  const drink = item.mugDrink ?? "coffee";
  const fillPct = Math.max(0, Math.min(100, item.mugFillPct ?? 78));
  const bodyColor = item.finishColor ?? "#e6e8ed";
  const drinkInfo = DRINK_STYLE[drink];
  const steamTex = useMemo(() => getSteamPuffTexture(), []);
  const steamARef = useRef<THREE.Sprite>(null);
  const steamBRef = useRef<THREE.Sprite>(null);

  const cupH = style === "espresso" ? h * 0.78 : h;
  const saucerH = style === "espresso" ? h * 0.14 : 0;
  const rTop =
    style === "espresso"
      ? Math.min(w, d) * 0.34
      : style === "travel"
        ? Math.min(w, d) * 0.44
        : style === "barrel"
          ? Math.min(w, d) * 0.42
          : Math.min(w, d) * 0.44;
  const rBot = style === "travel" ? rTop * 0.8 : style === "barrel" ? rTop * 0.9 : rTop * 0.88;
  const liquidMaxY = cupH * 0.88;
  const liquidMinY = cupH * 0.12;
  const liquidY = saucerH + THREE.MathUtils.lerp(liquidMinY, liquidMaxY, fillPct / 100);
  const innerTopR = rTop * 0.9;
  const innerBotR = rBot * 0.9;
  const floorY = saucerH + Math.max(0.006, cupH * 0.1);
  const liquidH = Math.max(0.004, liquidY - floorY);
  const innerH = Math.max(0.01, saucerH + cupH - floorY);
  const liquidT = THREE.MathUtils.clamp((liquidY - saucerH) / Math.max(0.001, cupH), 0, 1);
  const liquidTopR = THREE.MathUtils.lerp(innerBotR, innerTopR, liquidT) * 0.985;
  const liquidBotR = innerBotR * 0.985;
  const innerColor = style === "travel" ? "#9aa3ad" : "#efe9df";
  const showFog = !reducedMotion && fillPct > 5 && drinkInfo.vaporMode !== "none";

  useFrame(({ clock }) => {
    if (!showFog) return;
    const t = clock.elapsedTime;
    const fillBoost = 0.45 + (fillPct / 100) * 0.55;
    const baseOpacity = 0.42 * drinkInfo.fogScale * fillBoost;

    if (drinkInfo.vaporMode === "cool") {
      if (steamARef.current) {
        const p = (t * 0.22) % 1;
        steamARef.current.position.y = saucerH + cupH + 0.012 - p * 0.032;
        steamARef.current.position.x = Math.sin(t * 1.1) * 0.012 + p * 0.015;
        steamARef.current.material.opacity = Math.sin(p * Math.PI) * baseOpacity * 0.9;
        const s = 0.048 + p * 0.035;
        steamARef.current.scale.set(s, s, 1);
      }
      if (steamBRef.current) {
        const p = (t * 0.22 + 0.5) % 1;
        steamBRef.current.position.y = saucerH + cupH + 0.01 - p * 0.03;
        steamBRef.current.position.x = -Math.cos(t * 0.9) * 0.014 - p * 0.015;
        steamBRef.current.material.opacity = Math.sin(p * Math.PI) * baseOpacity * 0.8;
        const s = 0.044 + p * 0.032;
        steamBRef.current.scale.set(s, s, 1);
      }
      return;
    }

    if (steamARef.current) {
      const p = (t * 0.28) % 1;
      steamARef.current.position.y = saucerH + cupH + 0.012 + p * 0.08;
      steamARef.current.position.x = Math.sin(t * 1.4) * 0.007;
      steamARef.current.material.opacity = Math.sin(p * Math.PI) * baseOpacity;
      const s = 0.042 + p * 0.03;
      steamARef.current.scale.set(s, s, 1);
    }
    if (steamBRef.current) {
      const p = (t * 0.28 + 0.5) % 1;
      steamBRef.current.position.y = saucerH + cupH + 0.014 + p * 0.08;
      steamBRef.current.position.x = -Math.sin(t * 1.2 + 1) * 0.007;
      steamBRef.current.material.opacity = Math.sin(p * Math.PI) * baseOpacity * 0.85;
      const s = 0.038 + p * 0.026;
      steamBRef.current.scale.set(s, s, 1);
    }
  });

  return (
    <group>
      {style === "espresso" && (
        <mesh position={[0, saucerH * 0.5, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[Math.min(w, d) * 0.48, Math.min(w, d) * 0.34, saucerH, 22]} />
          <meshPhysicalMaterial color={bodyColor} roughness={0.28} metalness={0.04} clearcoat={0.25} />
        </mesh>
      )}

      <mesh position={[0, saucerH + cupH / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[rTop, rBot, cupH, 22, 1, true]} />
        <meshPhysicalMaterial
          color={bodyColor}
          roughness={style === "travel" ? 0.36 : 0.32}
          metalness={style === "travel" ? 0.65 : 0.06}
          clearcoat={style === "travel" ? 0.2 : 0.3}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh position={[0, saucerH + 0.004, 0]} castShadow>
        <cylinderGeometry args={[rBot, rBot * 0.94, 0.008, 22]} />
        <meshPhysicalMaterial
          color={bodyColor}
          roughness={style === "travel" ? 0.36 : 0.32}
          metalness={style === "travel" ? 0.65 : 0.06}
        />
      </mesh>

      {style === "travel" && (
        <>
          <mesh position={[0, cupH * 0.52, 0]}>
            <cylinderGeometry args={[rTop * 0.96, rBot * 1.04, cupH * 0.34, 22]} />
            <meshStandardMaterial color="#181d25" roughness={0.85} />
          </mesh>
          <mesh position={[0, cupH - 0.008, 0]}>
            <cylinderGeometry args={[rTop * 1.02, rTop * 1.01, 0.016, 22]} />
            <meshStandardMaterial color="#161920" roughness={0.45} metalness={0.3} />
          </mesh>
        </>
      )}

      <mesh position={[0, floorY + innerH / 2, 0]} userData={{ skipOutline: true }}>
        <cylinderGeometry args={[innerTopR, innerBotR, innerH, 20, 1, true]} />
        <meshStandardMaterial
          color={innerColor}
          roughness={style === "travel" ? 0.35 : 0.38}
          metalness={style === "travel" ? 0.8 : 0.02}
          side={THREE.BackSide}
        />
      </mesh>
      <mesh position={[0, floorY - 0.002, 0]} userData={{ skipOutline: true }}>
        <cylinderGeometry args={[innerBotR, innerBotR * 0.97, 0.004, 20]} />
        <meshStandardMaterial color={innerColor} roughness={0.42} />
      </mesh>
      <mesh position={[0, saucerH + cupH, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry
          args={[(rTop + innerTopR) / 2, Math.max(0.0015, (rTop - innerTopR) / 2), 10, 24]}
        />
        <meshPhysicalMaterial
          color={bodyColor}
          roughness={style === "travel" ? 0.36 : 0.32}
          metalness={style === "travel" ? 0.65 : 0.06}
        />
      </mesh>

      {fillPct > 2 && (
        <group position={[0, liquidY, 0]}>
          <mesh position={[0, -liquidH / 2, 0]}>
            <cylinderGeometry args={[liquidTopR, liquidBotR, liquidH, 20]} />
            <meshPhysicalMaterial
              color={drinkInfo.color}
              roughness={drink === "water" || drink === "iced" ? 0.08 : 0.22}
              metalness={0.05}
              clearcoat={0.75}
              transparent={drink === "water"}
              opacity={drink === "water" ? 0.82 : 1}
            />
          </mesh>
          {drink === "cocoa" &&
            (
              [
                [-rTop * 0.24, -rTop * 0.12],
                [rTop * 0.22, -rTop * 0.18],
                [rTop * 0.04, rTop * 0.26],
              ] as const
            ).map(([mx, mz], idx) => (
              <mesh key={idx} position={[mx, 0.005, mz]}>
                <cylinderGeometry args={[0.007, 0.007, 0.008, 10]} />
                <meshStandardMaterial color="#fff7ed" roughness={0.85} />
              </mesh>
            ))}
          {drink === "iced" &&
            (
              [
                [-rTop * 0.22, 0.08],
                [rTop * 0.18, -0.18],
              ] as const
            ).map(([ix, iz], idx) => (
              <mesh key={idx} position={[ix, 0.004, iz]} rotation={[0.18, idx * 0.8, 0.15]}>
                <boxGeometry args={[0.015, 0.012, 0.015]} />
                <meshPhysicalMaterial color="#e0f2fe" roughness={0.08} transparent opacity={0.72} />
              </mesh>
            ))}
        </group>
      )}

      {style !== "travel" && (
        <mesh
          position={[rTop * 0.96, saucerH + cupH * 0.54, 0]}
          rotation={[0, 0, -Math.PI / 2]}
          castShadow
        >
          <torusGeometry
            args={[cupH * (style === "espresso" ? 0.26 : 0.24), style === "barrel" ? 0.0065 : 0.005, 8, 16, Math.PI]}
          />
          <meshPhysicalMaterial color={bodyColor} roughness={0.32} metalness={0.06} />
        </mesh>
      )}

      {showFog && (
        <>
          <sprite ref={steamARef} position={[0, saucerH + cupH + 0.02, 0]} scale={[0.045, 0.045, 1]}>
            <spriteMaterial
              map={steamTex}
              color={drinkInfo.fogColor}
              transparent
              opacity={0.32}
              depthWrite={false}
            />
          </sprite>
          <sprite ref={steamBRef} position={[0, saucerH + cupH + 0.035, 0]} scale={[0.04, 0.04, 1]}>
            <spriteMaterial
              map={steamTex}
              color={drinkInfo.fogColor}
              transparent
              opacity={0.28}
              depthWrite={false}
            />
          </sprite>
        </>
      )}
    </group>
  );
}
