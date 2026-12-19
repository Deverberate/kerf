import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

import type {
  AudioInterfaceStyleKind,
  DeskItem,
  LightingMood,
  MicArmStyleKind,
  MicStyleKind,
  SpeakerStyleKind,
} from "../../core/types";
import {
  getAudioMeterTexture,
  getCaseMeshTexture,
  getFabricTexture,
  getMicMeshTexture,
  getSpeakerConeTexture,
  getWoodGrainTexture,
} from "../proceduralTextures";
import { getRoundedBoxGeometry } from "../roundedBoxCache";
import { finishProps, MarkPlane } from "./itemHelpers";

function SpeakerUnit({
  item,
  w,
  d,
  h,
  xOffset,
}: {
  item: DeskItem;
  w: number;
  d: number;
  h: number;
  xOffset: number;
}) {
  const style: SpeakerStyleKind = item.speakerStyle ?? "studio_monitor";
  const mat = finishProps(item.finishStyle, 0.48, 0.22);
  const bodyColor = item.finishColor ?? (style === "bookshelf_wood" ? "#7a5234" : "#181b20");
  const accent = item.accentColor ?? (style === "studio_monitor" ? "#eab308" : "#38bdf8");
  const rgbOn = Boolean(item.rgbEnabled);

  const coneTex = useMemo(
    () => getSpeakerConeTexture(style === "studio_monitor" ? accent : "#3b4352"),
    [style, accent],
  );
  const woodTex = useMemo(
    () => (style === "bookshelf_wood" ? getWoodGrainTexture("#785134", "#3d2514") : null),
    [style],
  );
  const fabricTex = useMemo(
    () => (style === "bookshelf_wood" ? getFabricTexture() : null),
    [style],
  );
  const meshTex = useMemo(
    () => (style === "soundbar" ? getCaseMeshTexture("#181d26", "dots") : null),
    [style],
  );

  const footH = 0.005;
  const cabH = Math.max(0.04, h - footH);
  const wooferR = Math.min(w, cabH) * 0.31;
  const tweeterR = Math.min(w, cabH) * 0.135;

  if (style === "soundbar") {
    return (
      <group position={[xOffset, 0, 0]}>
        {/* Dual low-profile rubberized riser feet */}
        {([-0.34, 0.34] as const).map((fx, i) => (
          <mesh key={i} position={[w * fx, footH / 2, 0]} castShadow>
            <boxGeometry args={[w * 0.12, footH, d * 0.65]} />
            <meshStandardMaterial color="#0b0d12" roughness={0.9} />
          </mesh>
        ))}
        {/* Sleek acoustic bar chassis */}
        <mesh
          position={[0, footH + cabH / 2, 0]}
          geometry={getRoundedBoxGeometry(w, cabH, d, Math.min(cabH * 0.25, 0.008), 2)}
          castShadow
          receiveShadow
        >
          <meshPhysicalMaterial color={bodyColor} {...mat} />
        </mesh>
        {/* Front perforated acoustic grille */}
        <mesh position={[0, footH + cabH * 0.52, d / 2 + 0.0012]}>
          <planeGeometry args={[w * 0.94, cabH * 0.78]} />
          <meshStandardMaterial
            map={meshTex ?? undefined}
            color="#d0d6e0"
            roughness={0.55}
            metalness={0.45}
          />
        </mesh>
        {/* Subtle dual internal driver silhouettes behind grille */}
        {([-0.28, 0.28] as const).map((dx, i) => (
          <mesh key={i} position={[w * dx, footH + cabH * 0.52, d / 2 + 0.0007]}>
            <circleGeometry args={[cabH * 0.32, 20]} />
            <meshStandardMaterial color="#0b0e14" roughness={0.7} />
          </mesh>
        ))}
        {/* Bottom-front glowing volume/status lightbar */}
        <mesh position={[0, footH + cabH * 0.14, d / 2 + 0.0022]} userData={{ skipToon: true }}>
          <boxGeometry args={[w * (rgbOn ? 0.72 : 0.22), 0.0032, 0.002]} />
          <meshStandardMaterial
            color={accent}
            emissive={accent}
            emissiveIntensity={rgbOn ? 2.4 : 1.1}
            toneMapped={false}
          />
        </mesh>
        {/* Top tactile media buttons */}
        {([-0.06, -0.02, 0.02, 0.06] as const).map((bx, i) => (
          <mesh key={i} position={[bx, h + 0.0008, 0]}>
            <cylinderGeometry args={[0.004, 0.004, 0.0018, 12]} />
            <meshPhysicalMaterial color="#64748b" metalness={0.8} roughness={0.25} />
          </mesh>
        ))}
      </group>
    );
  }

  return (
    <group position={[xOffset, 0, 0]}>
      {/* Acoustic isolation pad / tilted feet */}
      <mesh position={[0, footH / 2, 0]} castShadow>
        <boxGeometry args={[w * 0.86, footH, d * 0.86]} />
        <meshStandardMaterial color="#0b0d12" roughness={0.92} />
      </mesh>

      {/* Main speaker enclosure */}
      <mesh
        position={[0, footH + cabH / 2, 0]}
        geometry={getRoundedBoxGeometry(w, cabH, d, Math.min(w * 0.09, 0.008), 2)}
        castShadow
        receiveShadow
      >
        <meshPhysicalMaterial
          color={style === "bookshelf_wood" ? "#c28d5e" : bodyColor}
          map={woodTex ?? undefined}
          {...(style === "bookshelf_wood"
            ? { roughness: 0.56, metalness: 0.04, clearcoat: 0.18 }
            : mat)}
        />
      </mesh>

      {style === "bookshelf_wood" ? (
        <>
          {/* Recessed dark acoustic baffle + woven cloth magnetic grille */}
          <mesh position={[0, footH + cabH * 0.52, d / 2 + 0.0025]} castShadow>
            <boxGeometry args={[w * 0.86, cabH * 0.84, 0.005]} />
            <meshPhysicalMaterial
              map={fabricTex ?? undefined}
              color="#262b34"
              roughness={0.9}
              sheen={0.35}
            />
          </mesh>
          {/* Brass hi-fi crest badge at bottom center */}
          <mesh position={[0, footH + cabH * 0.08, d / 2 + 0.003]}>
            <boxGeometry args={[w * 0.22, 0.006, 0.002]} />
            <meshPhysicalMaterial color="#d4a359" metalness={0.9} roughness={0.22} />
          </mesh>
        </>
      ) : (
        <>
          {/* Front matte acoustic baffle plate */}
          <mesh position={[0, footH + cabH / 2, d / 2 + 0.0008]}>
            <planeGeometry args={[w * 0.9, cabH * 0.92]} />
            <meshStandardMaterial color="#101319" roughness={0.62} metalness={0.18} />
          </mesh>

          {/* Sculpted 3D Woofer: outer bezel ring + textured Kevlar/carbon cone + 3D dust cap */}
          <group position={[0, footH + cabH * 0.4, d / 2 + 0.0018]}>
            <mesh>
              <torusGeometry args={[wooferR, 0.0045, 10, 28]} />
              <meshPhysicalMaterial color="#252c38" metalness={0.65} roughness={0.3} />
            </mesh>
            <mesh position={[0, 0, -0.0005]}>
              <circleGeometry args={[wooferR * 0.98, 28]} />
              <meshStandardMaterial map={coneTex} roughness={0.55} metalness={0.15} />
            </mesh>
            <mesh position={[0, 0, 0.001]} scale={[1, 1, 0.45]}>
              <sphereGeometry args={[wooferR * 0.26, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
              <meshPhysicalMaterial color="#12161e" roughness={0.22} metalness={0.35} clearcoat={0.6} />
            </mesh>
            {/* RGB halo ring for rgb_compact */}
            {style === "rgb_compact" && (
              <mesh position={[0, 0, 0.002]} userData={{ skipToon: true, skipOutline: true }}>
                <torusGeometry args={[wooferR * 1.07, 0.0028, 8, 28]} />
                <meshStandardMaterial
                  color={accent}
                  emissive={accent}
                  emissiveIntensity={rgbOn ? 2.4 : 1.1}
                  toneMapped={false}
                />
              </mesh>
            )}
          </group>

          {/* Sculpted Waveguide Tweeter */}
          <group position={[0, footH + cabH * 0.78, d / 2 + 0.0018]}>
            <mesh>
              <torusGeometry args={[tweeterR, 0.0032, 10, 22]} />
              <meshPhysicalMaterial color="#2b3342" metalness={0.75} roughness={0.26} />
            </mesh>
            <mesh position={[0, 0, 0.0005]} scale={[1, 1, 0.5]}>
              <sphereGeometry args={[tweeterR * 0.65, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
              <meshPhysicalMaterial color="#384152" metalness={0.65} roughness={0.25} clearcoat={0.5} />
            </mesh>
          </group>

          {/* Front Slotted Bass Reflex Port (Studio Monitor) */}
          {style === "studio_monitor" && (
            <mesh position={[0, footH + cabH * 0.09, d / 2 + 0.0016]}>
              <boxGeometry args={[w * 0.62, cabH * 0.055, 0.002]} />
              <meshStandardMaterial color="#05070a" roughness={0.95} />
            </mesh>
          )}

          {/* Power LED dot */}
          <mesh position={[w * 0.34, footH + cabH * 0.88, d / 2 + 0.002]} userData={{ skipToon: true }}>
            <circleGeometry args={[0.0032, 10]} />
            <meshBasicMaterial color={style === "rgb_compact" ? accent : "#4ade80"} />
          </mesh>
        </>
      )}

      <MarkPlane
        item={item}
        baseSize={w}
        position={[0, footH + cabH * 0.16, d / 2 + 0.0026]}
        rotation={[0, 0, 0]}
      />
    </group>
  );
}

export function SpeakerModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const isPair = Boolean(item.speakerPair) && item.speakerStyle !== "soundbar";
  const singleW = isPair ? (w - 0.06) / 2 : w;
  if (!isPair) return <SpeakerUnit item={item} w={singleW} d={d} h={h} xOffset={0} />;
  const offset = singleW / 2 + 0.03;
  return (
    <group>
      <SpeakerUnit item={item} w={singleW} d={d} h={h} xOffset={-offset} />
      <SpeakerUnit item={item} w={singleW} d={d} h={h} xOffset={offset} />
    </group>
  );
}

export function MicrophoneModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const style: MicStyleKind = item.micStyle ?? "broadcast_dynamic";
  const baseR = Math.min(w, d) * 0.45;
  const color = item.finishColor ?? (style === "retro_ribbon" ? "#cbd5e1" : "#1f242d");
  const accent = item.accentColor ?? (style === "usb_rgb" ? "#f43f5e" : "#38bdf8");
  const rgbOn = Boolean(item.rgbEnabled);
  const meshTex = useMemo(() => getMicMeshTexture(), []);

  if (style === "broadcast_dynamic") {
    return (
      <group>
        {/* Heavy weighted circular base */}
        <mesh position={[0, 0.009, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[baseR * 0.96, baseR * 1.04, 0.018, 28]} />
          <meshPhysicalMaterial color={color} metalness={0.86} roughness={0.24} clearcoat={0.22} />
        </mesh>
        {/* Vertical riser post */}
        <mesh position={[0, h * 0.28, -0.01]} castShadow>
          <cylinderGeometry args={[0.0085, 0.011, h * 0.46, 16]} />
          <meshPhysicalMaterial color="#384152" metalness={0.92} roughness={0.2} />
        </mesh>
        {/* U-shaped yoke bracket + knurled thumb screws */}
        <group position={[0, h * 0.62, 0]} rotation={[0.18, 0, 0]}>
          <mesh position={[0, -0.042, 0]} castShadow>
            <boxGeometry args={[0.072, 0.008, 0.016]} />
            <meshPhysicalMaterial color={color} metalness={0.88} roughness={0.25} />
          </mesh>
          {([-1, 1] as const).map((side) => (
            <group key={side}>
              <mesh position={[side * 0.034, 0.005, 0]} castShadow>
                <boxGeometry args={[0.006, 0.095, 0.014]} />
                <meshPhysicalMaterial color={color} metalness={0.88} roughness={0.25} />
              </mesh>
              <mesh position={[side * 0.042, 0.038, 0]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.009, 0.009, 0.01, 16]} />
                <meshPhysicalMaterial color="#94a3b8" metalness={0.92} roughness={0.2} />
              </mesh>
            </group>
          ))}
          {/* Horizontal broadcast-style cylindrical dynamic body */}
          <mesh position={[0, 0.038, -0.015]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.025, 0.024, 0.11, 22]} />
            <meshPhysicalMaterial color={color} metalness={0.78} roughness={0.32} />
          </mesh>
          {/* Rear XLR connector collar */}
          <mesh position={[0, 0.038, -0.074]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.011, 0.011, 0.016, 14]} />
            <meshPhysicalMaterial color="#64748b" metalness={0.92} roughness={0.2} />
          </mesh>
          {/* Matte acoustic foam windscreen cap */}
          <mesh position={[0, 0.038, 0.056]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <capsuleGeometry args={[0.0275, 0.046, 12, 20]} />
            <meshStandardMaterial color="#14171e" roughness={0.94} metalness={0.02} />
          </mesh>
          {/* Subtle accent trim ring */}
          <mesh position={[0, 0.038, 0.024]}>
            <torusGeometry args={[0.0256, 0.0018, 8, 22]} />
            <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.9} />
          </mesh>
        </group>
      </group>
    );
  }

  if (style === "usb_rgb") {
    return (
      <group>
        {/* Base with subtle tilt fork */}
        <mesh position={[0, 0.008, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[baseR * 0.9, baseR, 0.016, 26]} />
          <meshPhysicalMaterial color={color} metalness={0.8} roughness={0.26} />
        </mesh>
        <mesh position={[0, h * 0.14, 0]} castShadow>
          <cylinderGeometry args={[0.009, 0.012, h * 0.22, 14]} />
          <meshPhysicalMaterial color="#2a313e" metalness={0.85} roughness={0.24} />
        </mesh>
        {/* Shock-mount suspension cradle rings */}
        <group position={[0, h * 0.56, 0]} rotation={[0.12, 0, 0]}>
          <mesh position={[0, -h * 0.16, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.036, 0.0032, 8, 24]} />
            <meshPhysicalMaterial color="#1f2530" metalness={0.75} roughness={0.3} />
          </mesh>
          {/* Glowing internal RGB core behind mesh */}
          <mesh position={[0, h * 0.08, 0]} userData={{ skipToon: true }}>
            <cylinderGeometry args={[0.022, 0.022, h * 0.42, 20]} />
            <meshStandardMaterial
              color={accent}
              emissive={accent}
              emissiveIntensity={rgbOn ? 2.4 : 1.1}
              toneMapped={false}
            />
          </mesh>
          {/* Perforated outer metal mesh sleeve */}
          <mesh position={[0, h * 0.08, 0]} castShadow>
            <cylinderGeometry args={[0.0255, 0.0255, h * 0.44, 22]} />
            <meshStandardMaterial
              map={meshTex}
              color="#94a3b8"
              roughness={0.42}
              metalness={0.72}
              transparent
              opacity={0.72}
            />
          </mesh>
          {/* Bottom knurled gain dial */}
          <mesh position={[0, -h * 0.18, 0]} castShadow>
            <cylinderGeometry args={[0.026, 0.024, 0.026, 20]} />
            <meshPhysicalMaterial color={color} metalness={0.85} roughness={0.24} />
          </mesh>
          {/* Top tap-to-mute cap + glowing ring */}
          <mesh position={[0, h * 0.31, 0]} castShadow>
            <cylinderGeometry args={[0.025, 0.0255, 0.012, 22]} />
            <meshPhysicalMaterial color={color} metalness={0.82} roughness={0.22} />
          </mesh>
          <mesh position={[0, h * 0.317, 0]} rotation={[Math.PI / 2, 0, 0]} userData={{ skipToon: true }}>
            <torusGeometry args={[0.018, 0.002, 8, 22]} />
            <meshBasicMaterial color={accent} />
          </mesh>
        </group>
      </group>
    );
  }

  if (style === "retro_ribbon") {
    return (
      <group>
        {/* Classic stepped chrome base */}
        <mesh position={[0, 0.008, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[baseR * 0.92, baseR * 1.05, 0.016, 28]} />
          <meshPhysicalMaterial color={color} metalness={0.94} roughness={0.14} clearcoat={0.5} />
        </mesh>
        <mesh position={[0, 0.022, 0]} castShadow>
          <cylinderGeometry args={[baseR * 0.48, baseR * 0.72, 0.014, 22]} />
          <meshPhysicalMaterial color={color} metalness={0.94} roughness={0.14} />
        </mesh>
        {/* Chrome vertical shaft */}
        <mesh position={[0, h * 0.36, 0]} castShadow>
          <cylinderGeometry args={[0.007, 0.009, h * 0.62, 16]} />
          <meshPhysicalMaterial color="#dbe2ec" metalness={0.96} roughness={0.12} />
        </mesh>
        {/* Iconic ribbed chrome pill headbasket */}
        <group position={[0, h * 0.78, 0]} rotation={[0.14, 0, 0]}>
          <mesh castShadow>
            <capsuleGeometry args={[0.028, 0.036, 12, 20]} />
            <meshStandardMaterial color="#141820" roughness={0.85} />
          </mesh>
          {([-0.024, -0.012, 0, 0.012, 0.024] as const).map((ry, idx) => (
            <mesh key={idx} position={[0, ry, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.029, 0.0028, 8, 24]} />
              <meshPhysicalMaterial color={color} metalness={0.96} roughness={0.14} />
            </mesh>
          ))}
          {/* Center vertical spine rib */}
          <mesh>
            <boxGeometry args={[0.007, 0.084, 0.06]} />
            <meshPhysicalMaterial color={color} metalness={0.96} roughness={0.14} />
          </mesh>
        </group>
      </group>
    );
  }

  // Default: studio_condenser (AT2020 / U87 with spider shock mount)
  return (
    <group>
      <mesh position={[0, 0.009, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[baseR * 0.94, baseR * 1.02, 0.018, 26]} />
        <meshPhysicalMaterial color={color} metalness={0.88} roughness={0.22} clearcoat={0.25} />
      </mesh>
      <mesh position={[0, h * 0.25, 0]} castShadow>
        <cylinderGeometry args={[0.008, 0.01, h * 0.42, 14]} />
        <meshPhysicalMaterial color="#3c4556" metalness={0.92} roughness={0.18} />
      </mesh>
      {/* Spider elastic shock mount */}
      <group position={[0, h * 0.64, 0]} rotation={[0.12, 0, 0]}>
        {([-0.028, 0.018] as const).map((ry, idx) => (
          <mesh key={idx} position={[0, ry, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.038, 0.003, 8, 24]} />
            <meshPhysicalMaterial color="#2a313e" metalness={0.8} roughness={0.28} />
          </mesh>
        ))}
        {/* Machined aluminum body */}
        <mesh position={[0, -0.006, 0]} castShadow>
          <cylinderGeometry args={[0.023, 0.021, h * 0.36, 22]} />
          <meshPhysicalMaterial color={color} metalness={0.86} roughness={0.24} clearcoat={0.22} />
        </mesh>
        {/* Metallic wire-mesh headbasket */}
        <mesh position={[0, h * 0.22, 0]} castShadow>
          <cylinderGeometry args={[0.0235, 0.0235, h * 0.18, 22]} />
          <meshStandardMaterial map={meshTex} color="#cbd5e1" metalness={0.88} roughness={0.26} />
        </mesh>
        {/* Top dome cap */}
        <mesh position={[0, h * 0.31, 0]}>
          <sphereGeometry args={[0.0235, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
          <meshStandardMaterial map={meshTex} color="#cbd5e1" metalness={0.88} roughness={0.26} />
        </mesh>
        {/* Gain/Mute status LED */}
        <mesh position={[0, -0.02, 0.023]} userData={{ skipToon: true }}>
          <circleGeometry args={[0.003, 10]} />
          <meshBasicMaterial color={accent} />
        </mesh>
      </group>
    </group>
  );
}

export function MicArmModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const style: MicArmStyleKind = item.micArmStyle ?? "low_profile";
  const color = item.finishColor ?? "#222731";
  const accent = item.accentColor ?? "#38bdf8";
  const meshTex = useMemo(() => getMicMeshTexture(), []);

  const clampZ = -d * 0.42;

  if (style === "scissor_boom") {
    return (
      <group>
        {/* Heavy desk C-clamp + thumbscrew */}
        <mesh position={[0, 0.018, clampZ]} geometry={getRoundedBoxGeometry(Math.min(w, 0.068), 0.036, 0.066, 0.004)} castShadow receiveShadow>
          <meshPhysicalMaterial color={color} metalness={0.88} roughness={0.24} />
        </mesh>
        <mesh position={[0, -0.012, clampZ - 0.028]}>
          <boxGeometry args={[0.052, 0.036, 0.01]} />
          <meshPhysicalMaterial color="#151922" metalness={0.85} roughness={0.28} />
        </mesh>
        {/* Twin parallel lower scissor struts + tension spring */}
        {([-0.011, 0.011] as const).map((sx, idx) => (
          <mesh key={`lo-${idx}`} position={[sx, h * 0.42, -d * 0.24]} rotation={[-0.44, 0, 0]} castShadow>
            <boxGeometry args={[0.007, h * 0.72, 0.014]} />
            <meshPhysicalMaterial color={color} metalness={0.88} roughness={0.22} />
          </mesh>
        ))}
        <mesh position={[0, h * 0.42, -d * 0.24]} rotation={[-0.44, 0, 0]}>
          <cylinderGeometry args={[0.0045, 0.0045, h * 0.44, 10]} />
          <meshPhysicalMaterial color="#94a3b8" metalness={0.94} roughness={0.18} />
        </mesh>
        {/* Knurled elbow pivot knob */}
        <mesh position={[0, h * 0.76, -d * 0.08]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.018, 0.018, 0.044, 18]} />
          <meshPhysicalMaterial color="#181d26" metalness={0.86} roughness={0.24} />
        </mesh>
        {/* Twin parallel upper struts */}
        {([-0.009, 0.009] as const).map((sx, idx) => (
          <mesh key={`hi-${idx}`} position={[sx, h * 0.82, d * 0.12]} rotation={[1.28, 0, 0]} castShadow>
            <boxGeometry args={[0.006, d * 0.56, 0.012]} />
            <meshPhysicalMaterial color={color} metalness={0.88} roughness={0.22} />
          </mesh>
        ))}
        {/* Spider shock mount + condenser mic + circular pop filter */}
        <group position={[0, h * 0.68, d * 0.36]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.036, 0.003, 8, 22]} />
            <meshPhysicalMaterial color="#252c38" metalness={0.82} roughness={0.28} />
          </mesh>
          <mesh position={[0, -0.025, 0]} castShadow>
            <cylinderGeometry args={[0.022, 0.02, 0.095, 18]} />
            <meshPhysicalMaterial color="#161b24" metalness={0.82} roughness={0.28} />
          </mesh>
          <mesh position={[0, 0.035, 0]} castShadow>
            <cylinderGeometry args={[0.0225, 0.0225, 0.045, 18]} />
            <meshStandardMaterial map={meshTex} color="#cbd5e1" metalness={0.85} roughness={0.25} />
          </mesh>
          {/* Circular mesh pop filter in front of capsule */}
          <mesh position={[0, 0.02, 0.052]}>
            <torusGeometry args={[0.046, 0.0035, 8, 24]} />
            <meshStandardMaterial color="#181c24" roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.02, 0.052]}>
            <circleGeometry args={[0.044, 24]} />
            <meshStandardMaterial color="#0b0e14" transparent opacity={0.68} side={THREE.DoubleSide} />
          </mesh>
        </group>
      </group>
    );
  }

  if (style === "studio_tube") {
    return (
      <group>
        {/* Machined desk flange */}
        <mesh position={[0, 0.012, clampZ]} castShadow receiveShadow>
          <cylinderGeometry args={[0.034, 0.038, 0.024, 22]} />
          <meshPhysicalMaterial color={color} metalness={0.9} roughness={0.2} />
        </mesh>
        {/* Clean cylindrical vertical tube */}
        <mesh position={[0, h * 0.44, clampZ]} castShadow>
          <cylinderGeometry args={[0.012, 0.014, h * 0.84, 18]} />
          <meshPhysicalMaterial color={color} metalness={0.9} roughness={0.2} clearcoat={0.28} />
        </mesh>
        {/* Machined elbow cap */}
        <mesh position={[0, h * 0.86, clampZ]} castShadow>
          <sphereGeometry args={[0.018, 16, 14]} />
          <meshPhysicalMaterial color="#64748b" metalness={0.94} roughness={0.18} />
        </mesh>
        {/* Horizontal cylindrical boom tube */}
        <mesh position={[0, h * 0.84, 0]} rotation={[Math.PI / 2 + 0.08, 0, 0]} castShadow>
          <cylinderGeometry args={[0.011, 0.012, d * 0.82, 18]} />
          <meshPhysicalMaterial color={color} metalness={0.9} roughness={0.2} clearcoat={0.28} />
        </mesh>
        {/* Suspended broadcast dynamic mic with On-Air LED ring */}
        <group position={[0, h * 0.72, d * 0.36]}>
          <mesh position={[0, 0.06, 0]}>
            <cylinderGeometry args={[0.005, 0.005, 0.09, 12]} />
            <meshPhysicalMaterial color="#94a3b8" metalness={0.92} roughness={0.2} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.025, 0.024, 0.115, 20]} />
            <meshPhysicalMaterial color="#171b24" metalness={0.8} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0, 0.062]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <capsuleGeometry args={[0.027, 0.04, 10, 18]} />
            <meshStandardMaterial color="#11141a" roughness={0.94} />
          </mesh>
          <mesh position={[0, 0, -0.058]} userData={{ skipToon: true }}>
            <torusGeometry args={[0.022, 0.0026, 8, 22]} />
            <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.8} toneMapped={false} />
          </mesh>
        </group>
      </group>
    );
  }

  // Default: low_profile (low-profile articulated arm style)
  return (
    <group>
      {/* Heavy C-clamp with anodized top cap */}
      <mesh
        position={[0, 0.018, clampZ]}
        geometry={getRoundedBoxGeometry(Math.min(w, 0.072), 0.036, 0.072, 0.004)}
        castShadow
        receiveShadow
      >
        <meshPhysicalMaterial color={color} metalness={0.88} roughness={0.22} clearcoat={0.25} />
      </mesh>
      {/* Short vertical turret */}
      <mesh position={[0, h * 0.24, clampZ]} castShadow>
        <cylinderGeometry args={[0.016, 0.018, h * 0.38, 18]} />
        <meshPhysicalMaterial color={color} metalness={0.9} roughness={0.2} />
      </mesh>
      {/* Lower horizontal magnetic-channel aluminum boom */}
      <mesh
        position={[0.035, h * 0.44, -d * 0.14]}
        rotation={[0, 0.22, 0]}
        geometry={getRoundedBoxGeometry(0.024, 0.028, d * 0.56, 0.004)}
        castShadow
      >
        <meshPhysicalMaterial color={color} metalness={0.88} roughness={0.22} clearcoat={0.25} />
      </mesh>
      {/* Precision mid-elbow circular friction joint */}
      <mesh position={[0.07, h * 0.48, d * 0.1]} castShadow>
        <cylinderGeometry args={[0.02, 0.02, 0.042, 18]} />
        <meshPhysicalMaterial color="#141820" metalness={0.92} roughness={0.2} />
      </mesh>
      <mesh position={[0.07, h * 0.48 + 0.022, d * 0.1]}>
        <cylinderGeometry args={[0.013, 0.013, 0.004, 16]} />
        <meshPhysicalMaterial color="#94a3b8" metalness={0.94} roughness={0.18} />
      </mesh>
      {/* Upper angled forearm segment */}
      <mesh
        position={[0.035, h * 0.58, d * 0.24]}
        rotation={[-0.22, -0.25, 0]}
        geometry={getRoundedBoxGeometry(0.022, 0.024, d * 0.38, 0.004)}
        castShadow
      >
        <meshPhysicalMaterial color={color} metalness={0.88} roughness={0.22} clearcoat={0.25} />
      </mesh>
      {/* Ball-head riser + broadcast mic head */}
      <group position={[0, h * 0.72, d * 0.38]}>
        <mesh position={[0, -0.042, 0]}>
          <sphereGeometry args={[0.012, 14, 12]} />
          <meshPhysicalMaterial color="#64748b" metalness={0.94} roughness={0.18} />
        </mesh>
        <mesh rotation={[Math.PI / 2 + 0.14, 0, 0]} castShadow>
          <cylinderGeometry args={[0.025, 0.024, 0.11, 20]} />
          <meshPhysicalMaterial color="#181c24" metalness={0.8} roughness={0.28} />
        </mesh>
        <mesh position={[0, 0.01, 0.06]} rotation={[Math.PI / 2 + 0.14, 0, 0]} castShadow>
          <capsuleGeometry args={[0.027, 0.042, 10, 18]} />
          <meshStandardMaterial color="#11141a" roughness={0.94} />
        </mesh>
        <mesh position={[0, 0.004, 0.024]} rotation={[0.14, 0, 0]} userData={{ skipToon: true }}>
          <torusGeometry args={[0.0258, 0.002, 8, 22]} />
          <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.4} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

export function AudioInterfaceModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const style: AudioInterfaceStyleKind = item.audioInterfaceStyle ?? "studio_2in";
  const bodyColor = item.finishColor ?? (style === "studio_2in" ? "#991b1b" : "#222731");
  const accent = item.accentColor ?? "#38bdf8";
  const meterTex = useMemo(() => getAudioMeterTexture(accent), [accent]);

  if (style === "broadcast_mixer") {
    return (
      <group>
        {/* Angled broadcast console chassis */}
        <mesh
          position={[0, h * 0.45, 0]}
          geometry={getRoundedBoxGeometry(w, h * 0.85, d, 0.006, 2)}
          castShadow
          receiveShadow
        >
          <meshPhysicalMaterial color={bodyColor} metalness={0.55} roughness={0.34} clearcoat={0.2} />
        </mesh>
        {/* Top recessed dark deck */}
        <mesh position={[0, h * 0.885, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[w * 0.94, d * 0.92]} />
          <meshStandardMaterial color="#0e1218" roughness={0.6} />
        </mesh>
        {/* OLED VU Meter Screen (top-left) */}
        <mesh position={[-w * 0.18, h * 0.892, -d * 0.28]} rotation={[-Math.PI / 2, 0, 0]} userData={{ skipToon: true }}>
          <planeGeometry args={[w * 0.48, d * 0.24]} />
          <meshBasicMaterial map={meterTex} toneMapped={false} />
        </mesh>
        {/* 4× Motorized Vertical Fader Channels + LED Level Strips */}
        {([-0.34, -0.18, -0.02, 0.14] as const).map((fx, idx) => (
          <group key={idx} position={[w * fx, h * 0.89, d * 0.14]}>
            {/* Fader slot */}
            <mesh position={[0, 0.001, 0]}>
              <boxGeometry args={[0.0035, 0.002, d * 0.44]} />
              <meshStandardMaterial color="#05070a" />
            </mesh>
            {/* Glowing LED meter strip beside fader */}
            <mesh position={[0.011, 0.0015, 0.02 - idx * 0.008]} userData={{ skipToon: true }}>
              <boxGeometry args={[0.003, 0.002, d * (0.24 + (idx % 2) * 0.08)]} />
              <meshBasicMaterial color={idx === 0 ? "#22c55e" : accent} />
            </mesh>
            {/* Sculpted fader cap */}
            <mesh position={[0, 0.008, (idx - 1.5) * 0.012]} castShadow>
              <boxGeometry args={[0.014, 0.012, 0.022]} />
              <meshPhysicalMaterial color="#cbd5e1" metalness={0.85} roughness={0.22} />
            </mesh>
          </group>
        ))}
        {/* 4× Backlit RGB Mute / SFX Pads on Right */}
        {([
          [0.3, -0.22, "#f43f5e"],
          [0.4, -0.22, "#38bdf8"],
          [0.3, -0.04, "#a855f7"],
          [0.4, -0.04, "#22c55e"],
          [0.3, 0.14, "#f59e0b"],
          [0.4, 0.14, "#38bdf8"],
        ] as const).map(([px, pz, col], idx) => (
          <mesh key={idx} position={[w * px, h * 0.895, d * pz]} userData={{ skipToon: true }}>
            <boxGeometry args={[w * 0.075, 0.005, d * 0.12]} />
            <meshStandardMaterial color={col} emissive={col} emissiveIntensity={1.2} toneMapped={false} />
          </mesh>
        ))}
        {/* Large Master Rotary Encoder (bottom-right) */}
        <mesh position={[w * 0.35, h * 0.94, d * 0.32]} castShadow>
          <cylinderGeometry args={[0.015, 0.016, 0.016, 20]} />
          <meshPhysicalMaterial color="#cbd5e1" metalness={0.92} roughness={0.2} />
        </mesh>
      </group>
    );
  }

  if (style === "pro_4in") {
    return (
      <group>
        <mesh
          position={[0, h / 2, 0]}
          geometry={getRoundedBoxGeometry(w, h, d, Math.min(h * 0.14, 0.005), 2)}
          castShadow
          receiveShadow
        >
          <meshPhysicalMaterial color={bodyColor} metalness={0.82} roughness={0.26} clearcoat={0.25} />
        </mesh>
        {/* Top OLED Stereo VU Meter + Large Central Monitor Knob */}
        <mesh position={[-w * 0.14, h + 0.001, -d * 0.05]} rotation={[-Math.PI / 2, 0, 0]} userData={{ skipToon: true }}>
          <planeGeometry args={[w * 0.46, d * 0.38]} />
          <meshBasicMaterial map={meterTex} toneMapped={false} />
        </mesh>
        <group position={[w * 0.28, h + 0.001, 0]}>
          <mesh position={[0, 0.01, 0]} castShadow>
            <cylinderGeometry args={[Math.min(w, d) * 0.19, Math.min(w, d) * 0.2, 0.02, 24]} />
            <meshPhysicalMaterial color="#cbd5e1" metalness={0.94} roughness={0.18} />
          </mesh>
          <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} userData={{ skipToon: true }}>
            <ringGeometry args={[Math.min(w, d) * 0.21, Math.min(w, d) * 0.24, 24]} />
            <meshBasicMaterial color={accent} />
          </mesh>
        </group>
        {/* Front fascia with 4× combo jacks + tactile switches */}
        <mesh position={[0, h / 2, d / 2 + 0.0008]}>
          <planeGeometry args={[w * 0.94, h * 0.8]} />
          <meshStandardMaterial color="#0d1016" roughness={0.5} metalness={0.4} />
        </mesh>
        {([-0.34, -0.18, -0.02, 0.14] as const).map((jx, idx) => (
          <group key={idx} position={[w * jx, h * 0.5, d / 2 + 0.002]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[h * 0.24, h * 0.24, 0.003, 16]} />
              <meshStandardMaterial color="#1d232e" metalness={0.7} roughness={0.35} />
            </mesh>
            <mesh position={[0, 0, 0.0018]}>
              <circleGeometry args={[h * 0.14, 14]} />
              <meshStandardMaterial color="#05070a" />
            </mesh>
          </group>
        ))}
        {/* Headphone output + 48V indicator on front right */}
        <mesh position={[w * 0.34, h * 0.5, d / 2 + 0.0022]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[h * 0.14, h * 0.14, 0.004, 14]} />
          <meshPhysicalMaterial color="#94a3b8" metalness={0.92} roughness={0.2} />
        </mesh>
      </group>
    );
  }

  // Default: studio_2in (compact 2-input desktop interface style)
  return (
    <group>
      <mesh
        position={[0, h / 2, 0]}
        geometry={getRoundedBoxGeometry(w, h, d, Math.min(h * 0.18, 0.006), 2)}
        castShadow
        receiveShadow
      >
        <meshPhysicalMaterial color={bodyColor} metalness={0.82} roughness={0.26} clearcoat={0.28} />
      </mesh>
      {/* Glossy dark front faceplate */}
      <mesh position={[0, h / 2, d / 2 + 0.0008]}>
        <planeGeometry args={[w * 0.94, h * 0.84]} />
        <meshPhysicalMaterial color="#0c0f15" metalness={0.45} roughness={0.25} clearcoat={0.5} />
      </mesh>
      {/* 2× XLR/TRS Combo Jacks (left) */}
      {([-0.34, -0.18] as const).map((jx, idx) => (
        <group key={idx} position={[w * jx, h * 0.5, d / 2 + 0.002]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[h * 0.28, h * 0.28, 0.003, 18]} />
            <meshPhysicalMaterial color="#252c38" metalness={0.75} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0, 0.0018]}>
            <circleGeometry args={[h * 0.16, 14]} />
            <meshStandardMaterial color="#05070a" />
          </mesh>
        </group>
      ))}
      {/* 2× Gain Knobs with glowing LED gain halo rings */}
      {([-0.02, 0.1] as const).map((kx, idx) => (
        <group key={idx} position={[w * kx, h * 0.52, d / 2 + 0.002]}>
          <mesh position={[0, 0, 0.006]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[h * 0.18, h * 0.2, 0.012, 16]} />
            <meshPhysicalMaterial color="#1f2530" metalness={0.75} roughness={0.28} />
          </mesh>
          <mesh position={[0, 0, 0.0012]} userData={{ skipToon: true }}>
            <torusGeometry args={[h * 0.22, 0.0018, 8, 20]} />
            <meshBasicMaterial color={idx === 0 ? "#22c55e" : accent} />
          </mesh>
        </group>
      ))}
      {/* 48V Phantom Power LED button */}
      <mesh position={[w * 0.04, h * 0.22, d / 2 + 0.002]} userData={{ skipToon: true }}>
        <boxGeometry args={[0.009, 0.004, 0.002]} />
        <meshBasicMaterial color="#f43f5e" />
      </mesh>
      {/* Large Knurled Monitor Volume Knob (right) */}
      <mesh position={[w * 0.27, h * 0.52, d / 2 + 0.009]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[h * 0.3, h * 0.32, 0.016, 22]} />
        <meshPhysicalMaterial color="#cbd5e1" metalness={0.94} roughness={0.18} />
      </mesh>
      {/* Headphone 1/4" jack */}
      <mesh position={[w * 0.41, h * 0.46, d / 2 + 0.0025]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[h * 0.12, h * 0.12, 0.004, 14]} />
        <meshPhysicalMaterial color="#94a3b8" metalness={0.92} roughness={0.2} />
      </mesh>
    </group>
  );
}

export function HeadphoneStandModel({
  item,
  w,
  d,
  h,
  lightingMood = "late_night",
  reducedMotion = false,
  isLowEnd = false,
}: {
  item: DeskItem;
  w: number;
  d: number;
  h: number;
  lightingMood?: LightingMood;
  reducedMotion?: boolean;
  isLowEnd?: boolean;
}) {
  const baseR = Math.min(w, d) * 0.45;
  const style = item.standStyle ?? "u_arch";
  const color = item.finishColor ?? "#2c333f";
  const accent = item.accentColor ?? "#38bdf8";
  const rgbOn = Boolean(item.rgbEnabled) || style === "rgb_tower";
  const isDark = lightingMood === "late_night";
  const woodTex = useMemo(
    () => (style === "walnut_arch" ? getWoodGrainTexture("#785134", "#3d2514") : null),
    [style],
  );

  const rgbGroupRef = useRef<THREE.Group>(null);
  const rgbMatsRef = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const rgbMixRef = useRef(rgbOn ? 1 : 0);
  const rgbScratch = useRef(new THREE.Color());
  const rgbAccumRef = useRef(0);

  useFrame(({ clock }, delta) => {
    const target = rgbOn ? 1 : 0;
    const prevMix = rgbMixRef.current;
    const nextMix = reducedMotion
      ? target
      : THREE.MathUtils.damp(prevMix, target, 6.5, Math.min(delta, 0.05));
    const settled = Math.abs(nextMix - target) < 0.002;
    const curMix = settled ? target : nextMix;
    rgbMixRef.current = curMix;
    const active = curMix > 0.005;
    const transitioning = Math.abs(curMix - prevMix) > 0.0001 || (settled && prevMix !== target);

    if (transitioning || active) {
      if (rgbGroupRef.current) rgbGroupRef.current.visible = active;
      const intensity = (isDark ? 2.4 : 1.5) * curMix;
      rgbMatsRef.current.forEach((mat) => {
        if (mat) mat.emissiveIntensity = intensity;
      });
    }

    if (!active || reducedMotion) return;
    rgbAccumRef.current += delta;
    if (rgbAccumRef.current < (isLowEnd ? 0.12 : 0.06)) return;
    rgbAccumRef.current = 0;
    const hue = (clock.getElapsedTime() * 0.15) % 1;
    rgbMatsRef.current.forEach((mat, idx) => {
      if (!mat) return;
      rgbScratch.current.setHSL((hue + idx * 0.22) % 1, 0.95, 0.58);
      mat.color.copy(rgbScratch.current);
      mat.emissive.copy(rgbScratch.current);
    });
  });

  const cupY = h * 0.58;
  const cupX = 0.072;

  return (
    <group>
      {/* ==================== STAND VARIANTS ==================== */}
      {style === "walnut_arch" ? (
        <group>
          {/* Bent Walnut Omega-style Arch Stand */}
          <mesh position={[0, 0.006, 0]} geometry={getRoundedBoxGeometry(w * 0.88, 0.012, d * 0.78, 0.004)} castShadow receiveShadow>
            <meshPhysicalMaterial map={woodTex ?? undefined} color="#c28d5e" roughness={0.52} metalness={0.05} clearcoat={0.22} />
          </mesh>
          {([-1, 1] as const).map((side) => (
            <mesh
              key={side}
              position={[side * 0.044, h * 0.44, 0]}
              rotation={[0, 0, side * 0.08]}
              geometry={getRoundedBoxGeometry(0.012, h * 0.84, d * 0.68, 0.004)}
              castShadow
            >
              <meshPhysicalMaterial map={woodTex ?? undefined} color="#c28d5e" roughness={0.52} metalness={0.05} clearcoat={0.22} />
            </mesh>
          ))}
          <mesh position={[0, h * 0.86, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.042, 0.042, d * 0.68, 22, 1, false, 0, Math.PI]} />
            <meshPhysicalMaterial map={woodTex ?? undefined} color="#c28d5e" roughness={0.52} metalness={0.05} clearcoat={0.22} />
          </mesh>
        </group>
      ) : (
        <group>
          {/* Weighted Chamfered Metal Base */}
          <mesh position={[0, 0.008, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[baseR * 0.95, baseR * 1.02, 0.016, 28]} />
            <meshPhysicalMaterial color={color} metalness={0.86} roughness={0.24} clearcoat={0.25} />
          </mesh>
          {style === "rgb_tower" ? (
            <>
              {/* Gaming Angular Triangular Tower Column */}
              <mesh position={[0, h * 0.48, -0.006]} castShadow>
                <cylinderGeometry args={[0.014, 0.022, h * 0.92, 3]} />
                <meshPhysicalMaterial color="#181d26" metalness={0.82} roughness={0.28} />
              </mesh>
              {/* Front vertical RGB diffuser strip on tower */}
              <mesh position={[0, h * 0.48, 0.008]} userData={{ skipToon: true }}>
                <boxGeometry args={[0.0045, h * 0.78, 0.003]} />
                <meshStandardMaterial
                  ref={(m) => { rgbMatsRef.current[3] = m; }}
                  color={accent}
                  emissive={accent}
                  emissiveIntensity={rgbOn ? (isDark ? 2.4 : 1.5) : 0}
                  toneMapped={false}
                />
              </mesh>
              {/* Top angled gaming hook */}
              <mesh position={[0, h * 0.94, 0.005]} geometry={getRoundedBoxGeometry(0.056, 0.016, 0.052, 0.004)} castShadow>
                <meshPhysicalMaterial color="#181d26" metalness={0.85} roughness={0.26} />
              </mesh>
            </>
          ) : (
            <>
              {/* Sleek Machined Aluminum Post */}
              <mesh position={[0, h * 0.48, 0]} castShadow>
                <cylinderGeometry args={[0.0075, 0.0095, h * 0.92, 16]} />
                <meshPhysicalMaterial color={color} metalness={0.9} roughness={0.2} />
              </mesh>
              {style === "u_arch" ? (
                <mesh position={[0, h * 0.91, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
                  <cylinderGeometry args={[0.028, 0.028, 0.044, 18, 1, false, 0, Math.PI]} />
                  <meshPhysicalMaterial color={color} metalness={0.86} roughness={0.24} />
                </mesh>
              ) : (
                <mesh position={[0, h * 0.94, 0]} geometry={getRoundedBoxGeometry(0.068, 0.012, 0.046, 0.004)} castShadow>
                  <meshPhysicalMaterial color={color} metalness={0.86} roughness={0.24} />
                </mesh>
              )}
            </>
          )}
        </group>
      )}

      {/* ==================== SCULPTED STUDIO HEADPHONES ==================== */}
      {/* Padded Stitched Headband */}
      <mesh position={[0, h * 0.81, 0]} castShadow>
        <torusGeometry args={[0.072, 0.0115, 14, 28, Math.PI]} />
        <meshPhysicalMaterial color="#171b24" roughness={0.74} metalness={0.08} sheen={0.35} />
      </mesh>
      {/* Brushed Aluminum Adjustment Sliders & Yoke Forks */}
      {([-1, 1] as const).map((side) => (
        <group key={`hp-${side}`}>
          <mesh position={[side * cupX, h * 0.72, 0]} castShadow>
            <boxGeometry args={[0.006, 0.046, 0.014]} />
            <meshPhysicalMaterial color="#94a3b8" metalness={0.92} roughness={0.2} />
          </mesh>
          {/* Outer Sculpted Oval Earcup Shell */}
          <group position={[side * cupX, cupY, 0]} rotation={[0, 0, side * 0.1]}>
            <mesh scale={[0.62, 1.15, 0.95]} castShadow>
              <sphereGeometry args={[0.036, 22, 16]} />
              <meshPhysicalMaterial color="#1d222c" roughness={0.34} metalness={0.36} clearcoat={0.35} />
            </mesh>
            {/* Metallic Outer Trim Ring */}
            <mesh position={[side * 0.016, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
              <torusGeometry args={[0.026, 0.0022, 8, 22]} />
              <meshPhysicalMaterial color="#64748b" metalness={0.9} roughness={0.22} />
            </mesh>
            {/* Plush Oval Memory-Foam Earpad Cushion */}
            <mesh position={[-side * 0.015, 0, 0]} rotation={[0, Math.PI / 2, 0]} scale={[0.92, 1.14, 0.9]}>
              <torusGeometry args={[0.029, 0.011, 12, 24]} />
              <meshPhysicalMaterial color="#11141a" roughness={0.88} metalness={0.04} sheen={0.4} />
            </mesh>
          </group>
        </group>
      ))}

      {/* RGB Rings on Earcups + Base */}
      <group ref={rgbGroupRef} visible={rgbOn}>
        <mesh
          position={[-cupX - 0.02, cupY, 0]}
          rotation={[0, Math.PI / 2, 0]}
          scale={[0.92, 1.12, 1]}
          userData={{ skipToon: true, skipOutline: true }}
        >
          <torusGeometry args={[0.027, 0.0024, 8, 24]} />
          <meshStandardMaterial
            ref={(m) => { rgbMatsRef.current[0] = m; }}
            color="#38bdf8"
            emissive="#38bdf8"
            emissiveIntensity={rgbOn ? (isDark ? 2.4 : 1.5) : 0}
            roughness={0.25}
            toneMapped={false}
          />
        </mesh>
        <mesh
          position={[cupX + 0.02, cupY, 0]}
          rotation={[0, Math.PI / 2, 0]}
          scale={[0.92, 1.12, 1]}
          userData={{ skipToon: true, skipOutline: true }}
        >
          <torusGeometry args={[0.027, 0.0024, 8, 24]} />
          <meshStandardMaterial
            ref={(m) => { rgbMatsRef.current[1] = m; }}
            color="#a855f7"
            emissive="#a855f7"
            emissiveIntensity={rgbOn ? (isDark ? 2.4 : 1.5) : 0}
            roughness={0.25}
            toneMapped={false}
          />
        </mesh>
        {style !== "walnut_arch" && (
          <mesh
            position={[0, 0.0165, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            userData={{ skipToon: true, skipOutline: true }}
          >
            <torusGeometry args={[baseR * 0.96, 0.0024, 8, 28]} />
            <meshStandardMaterial
              ref={(m) => { rgbMatsRef.current[2] = m; }}
              color="#f43f5e"
              emissive="#f43f5e"
              emissiveIntensity={rgbOn ? (isDark ? 2.4 : 1.5) : 0}
              roughness={0.25}
              toneMapped={false}
            />
          </mesh>
        )}
      </group>
    </group>
  );
}
