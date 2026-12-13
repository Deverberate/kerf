import type { DeskItem } from "../../core/types";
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
  const mat = finishProps(item.finishStyle, 0.55, 0.2);
  return (
    <group position={[xOffset, 0, 0]}>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <meshPhysicalMaterial color={item.finishColor ?? "#181b20"} {...mat} />
      </mesh>
      <mesh position={[0, h * 0.36, d / 2 + 0.001]}>
        <circleGeometry args={[Math.min(w, h) * 0.32, 24]} />
        <meshStandardMaterial color="#0d0f12" roughness={0.4} metalness={0.3} />
      </mesh>
      <mesh position={[0, h * 0.74, d / 2 + 0.001]}>
        <circleGeometry args={[Math.min(w, h) * 0.14, 20]} />
        <meshStandardMaterial color="#2b313c" roughness={0.3} metalness={0.6} />
      </mesh>
      <MarkPlane
        item={item}
        baseSize={w}
        position={[0, h * 0.12, d / 2 + 0.0015]}
        rotation={[0, 0, 0]}
      />
    </group>
  );
}

export function SpeakerModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const isPair = Boolean(item.speakerPair);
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
  const baseR = Math.min(w, d) * 0.46;
  const color = item.finishColor ?? "#262c36";
  return (
    <group>
      <mesh position={[0, 0.01, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[baseR, baseR * 1.04, 0.02, 24]} />
        <meshPhysicalMaterial color={color} metalness={0.9} roughness={0.2} clearcoat={0.28} />
      </mesh>
      <mesh position={[0, h * 0.32, 0]} castShadow>
        <cylinderGeometry args={[0.008, 0.01, h * 0.55, 14]} />
        <meshPhysicalMaterial color="#3c4556" metalness={0.94} roughness={0.18} />
      </mesh>
      <mesh position={[0, h * 0.68, 0]} rotation={[0.15, 0, 0]} castShadow>
        <cylinderGeometry args={[0.024, 0.022, h * 0.36, 20]} />
        <meshPhysicalMaterial color={color} metalness={0.88} roughness={0.22} clearcoat={0.25} />
      </mesh>
      <mesh position={[0, h * 0.86, 0.01]} rotation={[0.15, 0, 0]} castShadow>
        <cylinderGeometry args={[0.024, 0.024, h * 0.18, 20]} />
        <meshPhysicalMaterial color="#586375" metalness={0.95} roughness={0.26} />
      </mesh>
    </group>
  );
}

export function MicArmModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const color = item.finishColor ?? "#2a313d";
  return (
    <group>
      <mesh position={[0, 0.018, -d * 0.4]} castShadow receiveShadow>
        <boxGeometry args={[Math.min(w, 0.07), 0.036, 0.07]} />
        <meshPhysicalMaterial color={color} metalness={0.9} roughness={0.2} clearcoat={0.25} />
      </mesh>
      <mesh position={[0, h * 0.42, -d * 0.25]} rotation={[-0.48, 0, 0]} castShadow>
        <boxGeometry args={[0.022, h * 0.72, 0.022]} />
        <meshPhysicalMaterial color={color} metalness={0.9} roughness={0.2} clearcoat={0.25} />
      </mesh>
      <mesh position={[0, h * 0.8, 0.02]} rotation={[1.18, 0, 0]} castShadow>
        <boxGeometry args={[0.018, d * 0.68, 0.018]} />
        <meshPhysicalMaterial color={color} metalness={0.92} roughness={0.18} clearcoat={0.25} />
      </mesh>
      <mesh position={[0, h * 0.66, d * 0.32]} rotation={[0.4, 0, 0]} castShadow>
        <cylinderGeometry args={[0.025, 0.025, 0.13, 18]} />
        <meshPhysicalMaterial color="#181e27" metalness={0.78} roughness={0.28} />
      </mesh>
    </group>
  );
}

export function AudioInterfaceModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  return (
    <group>
      <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <meshPhysicalMaterial color={item.finishColor ?? "#2d3440"} metalness={0.78} roughness={0.28} clearcoat={0.25} />
      </mesh>
      <mesh position={[0, h / 2, d / 2 + 0.001]}>
        <planeGeometry args={[w * 0.94, h * 0.82]} />
        <meshPhysicalMaterial color="#121418" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[w * 0.26, h * 0.5, d / 2 + 0.008]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[h * 0.3, h * 0.3, 0.014, 20]} />
        <meshPhysicalMaterial color="#b4bcc8" metalness={0.92} roughness={0.2} />
      </mesh>
    </group>
  );
}

export function HeadphoneStandModel({ item, w, d, h }: { item: DeskItem; w: number; d: number; h: number }) {
  const baseR = Math.min(w, d) * 0.45;
  const style = item.standStyle ?? "u_arch";
  const color = item.finishColor ?? "#2c333f";

  return (
    <group>
      <mesh position={[0, 0.008, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[baseR, baseR, 0.016, 24]} />
        <meshPhysicalMaterial color={color} metalness={0.85} roughness={0.26} />
      </mesh>
      <mesh position={[0, h * 0.48, 0]} castShadow>
        <cylinderGeometry args={[0.008, 0.01, h * 0.92, 14]} />
        <meshPhysicalMaterial color={color} metalness={0.88} roughness={0.22} />
      </mesh>
      {style === "u_arch" ? (
        <mesh position={[0, h * 0.92, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.025, 0.025, 0.04, 16, 1, false, 0, Math.PI]} />
          <meshPhysicalMaterial color={color} metalness={0.85} roughness={0.25} />
        </mesh>
      ) : (
        <mesh position={[0, h * 0.94, 0]} castShadow>
          <boxGeometry args={[0.06, 0.012, 0.045]} />
          <meshPhysicalMaterial color={color} metalness={0.85} roughness={0.25} />
        </mesh>
      )}
      <mesh position={[0, h * 0.86, 0]} castShadow>
        <torusGeometry args={[0.068, 0.01, 12, 24, Math.PI]} />
        <meshPhysicalMaterial color="#161920" roughness={0.5} metalness={0.2} />
      </mesh>
      <mesh position={[-0.068, h * 0.64, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.04, 0.04, 0.028, 20]} />
        <meshPhysicalMaterial color="#1c2028" roughness={0.45} metalness={0.3} />
      </mesh>
      <mesh position={[0.068, h * 0.64, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.04, 0.04, 0.028, 20]} />
        <meshPhysicalMaterial color="#1c2028" roughness={0.45} metalness={0.3} />
      </mesh>
    </group>
  );
}
