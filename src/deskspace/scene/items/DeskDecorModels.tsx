import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

import type { DeskItem } from "../../core/types";
import { getSteamPuffTexture } from "../proceduralTextures";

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
  const baseR = Math.min(w, d) * 0.46;
  const isOn = item.lampOn ?? true;
  const finish = item.finishColor ?? "#1b1f26";
  const bulbMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const spotRef = useRef<THREE.SpotLight>(null);
  const targetRef = useRef<THREE.Object3D>(null);

  useLayoutEffect(() => {
    if (spotRef.current && targetRef.current) {
      spotRef.current.target = targetRef.current;
    }
  }, [isOn]);

  useFrame(({ clock }) => {
    if (!isOn || reducedMotion || !bulbMatRef.current) return;
    const t = clock.elapsedTime;
    const flicker = 1 + Math.sin(t * 17.3) * 0.002 + Math.sin(t * 29.7) * 0.0015;
    bulbMatRef.current.emissiveIntensity = 2.35 * flicker;
  });

  return (
    <group>
      <mesh position={[0, 0.009, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[baseR, baseR * 1.04, 0.018, 28]} />
        <meshPhysicalMaterial color={finish} metalness={0.92} roughness={0.2} clearcoat={0.35} />
      </mesh>
      <mesh position={[0, h * 0.45, -baseR * 0.35]} rotation={[0.14, 0, 0]} castShadow>
        <cylinderGeometry args={[0.007, 0.009, h * 0.86, 12]} />
        <meshPhysicalMaterial color="#3c4556" metalness={0.95} roughness={0.18} clearcoat={0.25} />
      </mesh>
      <mesh position={[0, h * 0.86, baseR * 0.12]} rotation={[-0.3, 0, 0]} castShadow>
        <cylinderGeometry args={[0.032, 0.068, 0.075, 24]} />
        <meshPhysicalMaterial color={finish} metalness={0.88} roughness={0.22} clearcoat={0.35} />
      </mesh>
      <mesh position={[0, h * 0.82, baseR * 0.14]}>
        <sphereGeometry args={[0.02, 14, 14]} />
        <meshStandardMaterial
          ref={bulbMatRef}
          color={isOn ? "#ffcf8c" : "#3a3d45"}
          emissive={isOn ? "#ffaa55" : "#000000"}
          emissiveIntensity={isOn ? 2.35 : 0}
        />
      </mesh>
      <object3D ref={targetRef} position={[0, 0.01, baseR * 0.16 + h * 0.44]} />
      {isOn && (
        <>
          <spotLight
            ref={spotRef}
            position={[0, h * 0.8, baseR * 0.16]}
            color="#ffb362"
            intensity={3.4}
            distance={2.4}
            angle={0.82}
            penumbra={0.68}
            decay={1.5}
          />
          <pointLight
            position={[0, h * 0.76, baseR * 0.15]}
            color="#ffb15e"
            intensity={0.55}
            distance={0.8}
            decay={2}
          />
        </>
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
