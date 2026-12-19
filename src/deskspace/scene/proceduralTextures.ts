import * as THREE from "three";

const cache = new Map<string, THREE.CanvasTexture>();

function seededRng(seedText: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    h ^= seedText.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = h >>> 0 || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function getWoodGrainTexture(baseHex: string, grainHex: string): THREE.CanvasTexture {
  const key = `wood:v2:${baseHex}:${grainHex}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const rnd = seededRng(`wood:${baseHex}:${grainHex}`);
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 512, 512);

    // Plank bands with per-plank tonal shift + dark seam / light edge
    const planks = 4;
    const plankH = 512 / planks;
    for (let pIdx = 0; pIdx < planks; pIdx++) {
      ctx.fillStyle = rnd() > 0.5 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.07)";
      ctx.fillRect(0, pIdx * plankH, 512, plankH);
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.fillRect(0, pIdx * plankH, 512, 2);
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      ctx.fillRect(0, pIdx * plankH + 2, 512, 1);
    }

    // Multi-octave grain streaks: long waves plus fine ripple
    for (let i = 0; i < 220; i++) {
      const y = rnd() * 512;
      const f1 = 0.008 + rnd() * 0.012;
      const f2 = 0.05 + rnd() * 0.05;
      const p1 = rnd() * Math.PI * 2;
      const p2 = rnd() * Math.PI * 2;
      const a1 = 2 + rnd() * 4;
      const a2 = 0.6 + rnd() * 1.2;
      ctx.strokeStyle = rnd() > 0.72 ? "#ffffff" : grainHex;
      ctx.globalAlpha = 0.07 + rnd() * 0.26;
      ctx.lineWidth = 0.6 + rnd() * 1.8;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= 512; x += 16) {
        ctx.lineTo(x, y + Math.sin(x * f1 + p1) * a1 + Math.sin(x * f2 + p2) * a2);
      }
      ctx.stroke();
    }

    // Knots: concentric elliptical rings with dark heart
    for (let k = 0; k < 3; k++) {
      const kx = 60 + rnd() * 392;
      const ky = 60 + rnd() * 392;
      for (let r = 3; r < 17; r += 3) {
        ctx.strokeStyle = grainHex;
        ctx.globalAlpha = 0.3 - r * 0.012;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(kx, ky, r * 1.7, r, 0.2, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.4;
      ctx.fillStyle = grainHex;
      ctx.beginPath();
      ctx.ellipse(kx, ky, 3.4, 2, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fine pore speckle
    for (let i = 0; i < 2600; i++) {
      ctx.globalAlpha = 0.04 + rnd() * 0.09;
      ctx.fillStyle = rnd() > 0.5 ? grainHex : "#000000";
      ctx.fillRect(rnd() * 512, rnd() * 512, 1 + rnd() * 2, 1);
    }
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

export function getWoodRoughnessTexture(): THREE.CanvasTexture {
  const key = "wood:roughness:v1";
  const existing = cache.get(key);
  if (existing) return existing;

  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const rnd = seededRng("wood:roughness:v1");
    ctx.fillStyle = "#909090";
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 160; i++) {
      const y = rnd() * 256;
      const v = Math.floor(110 + rnd() * 90);
      ctx.strokeStyle = `rgb(${v},${v},${v})`;
      ctx.globalAlpha = 0.25 + rnd() * 0.35;
      ctx.lineWidth = 0.8 + rnd() * 1.6;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= 256; x += 16) {
        ctx.lineTo(x, y + Math.sin(x * 0.03 + i) * 2.5);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  cache.set(key, tex);
  return tex;
}

export function getFabricTexture(): THREE.CanvasTexture {
  const key = "fabric:v2:deskmat";
  const existing = cache.get(key);
  if (existing) return existing;

  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const rnd = seededRng("fabric:deskmat");
    ctx.fillStyle = "#181c22";
    ctx.fillRect(0, 0, 256, 256);
    // Horizontal weave threads, alternating tonal rows
    for (let y = 0; y < 256; y += 2) {
      ctx.fillStyle = (y / 2) % 2 === 0 ? "#1e232c" : "#14181f";
      ctx.fillRect(0, y, 256, 2);
    }
    // Vertical threads as a faint offset sheen
    for (let x = 0; x < 256; x += 2) {
      ctx.fillStyle = (x / 2) % 2 === 0 ? "rgba(255,255,255,0.028)" : "rgba(0,0,0,0.05)";
      ctx.fillRect(x, 0, 1, 256);
    }
    // Fiber speckle
    for (let i = 0; i < 1400; i++) {
      ctx.globalAlpha = 0.03 + rnd() * 0.05;
      ctx.fillStyle = rnd() > 0.5 ? "#ffffff" : "#000000";
      ctx.fillRect(rnd() * 256, rnd() * 256, 1.5, 1);
    }
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(12, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

export function getContactShadowTexture(): THREE.CanvasTexture {
  const key = "shadow:contact";
  const existing = cache.get(key);
  if (existing) return existing;

  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
    grad.addColorStop(0, "rgba(0, 0, 0, 0.72)");
    grad.addColorStop(0.55, "rgba(0, 0, 0, 0.30)");
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }

  const tex = new THREE.CanvasTexture(canvas);
  cache.set(key, tex);
  return tex;
}

type KeyDef = { label: string; u: number };

const TKL_ROWS: KeyDef[][] = [
  [
    { label: "ESC", u: 1 }, { label: "", u: 0.6 },
    { label: "F1", u: 1 }, { label: "F2", u: 1 }, { label: "F3", u: 1 }, { label: "F4", u: 1 }, { label: "", u: 0.4 },
    { label: "F5", u: 1 }, { label: "F6", u: 1 }, { label: "F7", u: 1 }, { label: "F8", u: 1 }, { label: "", u: 0.4 },
    { label: "F9", u: 1 }, { label: "F10", u: 1 }, { label: "F11", u: 1 }, { label: "F12", u: 1 },
    { label: "", u: 0.4 }, { label: "PRT", u: 1 }, { label: "SCR", u: 1 }, { label: "PAU", u: 1 },
  ],
  [
    { label: "`", u: 1 }, { label: "1", u: 1 }, { label: "2", u: 1 }, { label: "3", u: 1 },
    { label: "4", u: 1 }, { label: "5", u: 1 }, { label: "6", u: 1 }, { label: "7", u: 1 },
    { label: "8", u: 1 }, { label: "9", u: 1 }, { label: "0", u: 1 }, { label: "-", u: 1 },
    { label: "=", u: 1 }, { label: "BKSP", u: 2 },
    { label: "", u: 0.4 }, { label: "INS", u: 1 }, { label: "HM", u: 1 }, { label: "PU", u: 1 },
  ],
  [
    { label: "TAB", u: 1.5 }, { label: "Q", u: 1 }, { label: "W", u: 1 }, { label: "E", u: 1 },
    { label: "R", u: 1 }, { label: "T", u: 1 }, { label: "Y", u: 1 }, { label: "U", u: 1 },
    { label: "I", u: 1 }, { label: "O", u: 1 }, { label: "P", u: 1 }, { label: "[", u: 1 },
    { label: "]", u: 1 }, { label: "\\", u: 1.5 },
    { label: "", u: 0.4 }, { label: "DEL", u: 1 }, { label: "END", u: 1 }, { label: "PD", u: 1 },
  ],
  [
    { label: "CAPS", u: 1.75 }, { label: "A", u: 1 }, { label: "S", u: 1 }, { label: "D", u: 1 },
    { label: "F", u: 1 }, { label: "G", u: 1 }, { label: "H", u: 1 }, { label: "J", u: 1 },
    { label: "K", u: 1 }, { label: "L", u: 1 }, { label: ";", u: 1 }, { label: "'", u: 1 },
    { label: "ENTER", u: 2.25 },
    { label: "", u: 3.4 },
  ],
  [
    { label: "SHIFT", u: 2.25 }, { label: "Z", u: 1 }, { label: "X", u: 1 }, { label: "C", u: 1 },
    { label: "V", u: 1 }, { label: "B", u: 1 }, { label: "N", u: 1 }, { label: "M", u: 1 },
    { label: ",", u: 1 }, { label: ".", u: 1 }, { label: "/", u: 1 }, { label: "SHIFT", u: 2.75 },
    { label: "", u: 1.4 }, { label: "▲", u: 1 }, { label: "", u: 1 },
  ],
  [
    { label: "CTRL", u: 1.25 }, { label: "CMD", u: 1.25 }, { label: "ALT", u: 1.25 },
    { label: "SPACE", u: 6.25 },
    { label: "ALT", u: 1.25 }, { label: "FN", u: 1.25 }, { label: "MENU", u: 1.25 }, { label: "CTRL", u: 1.25 },
    { label: "", u: 0.4 }, { label: "◀", u: 1 }, { label: "▼", u: 1 }, { label: "▶", u: 1 },
  ],
];

const LAPTOP_ROWS: KeyDef[][] = TKL_ROWS.map((row, idx) =>
  row.slice(0, idx === 0 ? 15 : idx === 3 ? 13 : idx === 4 ? 12 : idx === 5 ? 8 : 14),
);

const LAPTOP_PRO_STUDIO_ROWS: KeyDef[][] = [
  [
    { label: "esc", u: 1.4 }, { label: "F1", u: 1 }, { label: "F2", u: 1 }, { label: "F3", u: 1 },
    { label: "F4", u: 1 }, { label: "F5", u: 1 }, { label: "F6", u: 1 }, { label: "F7", u: 1 },
    { label: "F8", u: 1 }, { label: "F9", u: 1 }, { label: "F10", u: 1 }, { label: "F11", u: 1 },
    { label: "F12", u: 1 }, { label: "◉", u: 1.1 },
  ],
  [
    { label: "`", u: 1 }, { label: "1", u: 1 }, { label: "2", u: 1 }, { label: "3", u: 1 },
    { label: "4", u: 1 }, { label: "5", u: 1 }, { label: "6", u: 1 }, { label: "7", u: 1 },
    { label: "8", u: 1 }, { label: "9", u: 1 }, { label: "0", u: 1 }, { label: "-", u: 1 },
    { label: "=", u: 1 }, { label: "delete", u: 1.5 },
  ],
  [
    { label: "tab", u: 1.5 }, { label: "Q", u: 1 }, { label: "W", u: 1 }, { label: "E", u: 1 },
    { label: "R", u: 1 }, { label: "T", u: 1 }, { label: "Y", u: 1 }, { label: "U", u: 1 },
    { label: "I", u: 1 }, { label: "O", u: 1 }, { label: "P", u: 1 }, { label: "[", u: 1 },
    { label: "]", u: 1 }, { label: "\\", u: 1 },
  ],
  [
    { label: "caps", u: 1.75 }, { label: "A", u: 1 }, { label: "S", u: 1 }, { label: "D", u: 1 },
    { label: "F", u: 1 }, { label: "G", u: 1 }, { label: "H", u: 1 }, { label: "J", u: 1 },
    { label: "K", u: 1 }, { label: "L", u: 1 }, { label: ";", u: 1 }, { label: "'", u: 1 },
    { label: "return", u: 1.75 },
  ],
  [
    { label: "shift", u: 2.25 }, { label: "Z", u: 1 }, { label: "X", u: 1 }, { label: "C", u: 1 },
    { label: "V", u: 1 }, { label: "B", u: 1 }, { label: "N", u: 1 }, { label: "M", u: 1 },
    { label: ",", u: 1 }, { label: ".", u: 1 }, { label: "/", u: 1 }, { label: "shift", u: 2.25 },
  ],
  [
    { label: "fn", u: 1 }, { label: "⌃", u: 1 }, { label: "⌥", u: 1 }, { label: "⌘", u: 1.25 },
    { label: "SPACE", u: 5.25 },
    { label: "⌘", u: 1.25 }, { label: "⌥", u: 1 },
    { label: "◀", u: 0.9 }, { label: "▲▼", u: 0.95 }, { label: "▶", u: 0.9 },
  ],
];

const LAPTOP_GAMING_ROWS: KeyDef[][] = [
  [
    { label: "ESC", u: 1 }, { label: "M1", u: 0.9 }, { label: "M2", u: 0.9 }, { label: "M3", u: 0.9 }, { label: "M4", u: 0.9 },
    { label: "", u: 0.3 },
    { label: "F1", u: 0.95 }, { label: "F2", u: 0.95 }, { label: "F3", u: 0.95 }, { label: "F4", u: 0.95 },
    { label: "F5", u: 0.95 }, { label: "F6", u: 0.95 }, { label: "F7", u: 0.95 }, { label: "F8", u: 0.95 },
    { label: "F9", u: 0.95 }, { label: "F10", u: 0.95 }, { label: "DEL", u: 1.0 },
    { label: "", u: 0.3 }, { label: "NUM", u: 1.1 },
  ],
  [
    { label: "`", u: 0.95 }, { label: "1", u: 1 }, { label: "2", u: 1 }, { label: "3", u: 1 },
    { label: "4", u: 1 }, { label: "5", u: 1 }, { label: "6", u: 1 }, { label: "7", u: 1 },
    { label: "8", u: 1 }, { label: "9", u: 1 }, { label: "0", u: 1 }, { label: "-", u: 1 },
    { label: "=", u: 1 }, { label: "BKSP", u: 1.85 },
    { label: "", u: 0.3 }, { label: "7", u: 0.9 }, { label: "8", u: 0.9 },
  ],
  [
    { label: "TAB", u: 1.45 }, { label: "Q", u: 1 }, { label: "W", u: 1 }, { label: "E", u: 1 },
    { label: "R", u: 1 }, { label: "T", u: 1 }, { label: "Y", u: 1 }, { label: "U", u: 1 },
    { label: "I", u: 1 }, { label: "O", u: 1 }, { label: "P", u: 1 }, { label: "[", u: 1 },
    { label: "]", u: 1 }, { label: "\\", u: 1.35 },
    { label: "", u: 0.3 }, { label: "4", u: 0.9 }, { label: "5", u: 0.9 },
  ],
  [
    { label: "CAPS", u: 1.75 }, { label: "A", u: 1 }, { label: "S", u: 1 }, { label: "D", u: 1 },
    { label: "F", u: 1 }, { label: "G", u: 1 }, { label: "H", u: 1 }, { label: "J", u: 1 },
    { label: "K", u: 1 }, { label: "L", u: 1 }, { label: ";", u: 1 }, { label: "'", u: 1 },
    { label: "ENTER", u: 2.05 },
    { label: "", u: 0.3 }, { label: "1", u: 0.9 }, { label: "2", u: 0.9 },
  ],
  [
    { label: "SHIFT", u: 2.2 }, { label: "Z", u: 1 }, { label: "X", u: 1 }, { label: "C", u: 1 },
    { label: "V", u: 1 }, { label: "B", u: 1 }, { label: "N", u: 1 }, { label: "M", u: 1 },
    { label: ",", u: 1 }, { label: ".", u: 1 }, { label: "/", u: 1 }, { label: "SHIFT", u: 1.6 },
    { label: "", u: 0.3 }, { label: "▲", u: 1 }, { label: "", u: 0.8 },
  ],
  [
    { label: "CTRL", u: 1.25 }, { label: "FN", u: 1 }, { label: "WIN", u: 1 }, { label: "ALT", u: 1.15 },
    { label: "SPACE", u: 5.4 },
    { label: "ALT", u: 1 }, { label: "CTRL", u: 1 },
    { label: "", u: 0.2 }, { label: "◀", u: 1 }, { label: "▼", u: 1 }, { label: "▶", u: 1 },
    { label: "", u: 0.2 }, { label: "0", u: 1.7 },
  ],
];

const LAPTOP_RUGGED_ROWS: KeyDef[][] = [
  [
    { label: "ESC", u: 1 }, { label: "F1", u: 0.95 }, { label: "F2", u: 0.95 }, { label: "F3", u: 0.95 },
    { label: "F4", u: 0.95 }, { label: "", u: 0.3 },
    { label: "F5", u: 0.95 }, { label: "F6", u: 0.95 }, { label: "F7", u: 0.95 }, { label: "F8", u: 0.95 },
    { label: "", u: 0.3 },
    { label: "F9", u: 0.95 }, { label: "F10", u: 0.95 }, { label: "F11", u: 0.95 }, { label: "F12", u: 0.95 },
    { label: "INS", u: 0.95 }, { label: "DEL", u: 0.95 },
  ],
  [
    { label: "`", u: 1 }, { label: "1", u: 1 }, { label: "2", u: 1 }, { label: "3", u: 1 },
    { label: "4", u: 1 }, { label: "5", u: 1 }, { label: "6", u: 1 }, { label: "7", u: 1 },
    { label: "8", u: 1 }, { label: "9", u: 1 }, { label: "0", u: 1 }, { label: "-", u: 1 },
    { label: "=", u: 1 }, { label: "BKSP", u: 2.2 },
  ],
  [
    { label: "TAB", u: 1.5 }, { label: "Q", u: 1 }, { label: "W", u: 1 }, { label: "E", u: 1 },
    { label: "R", u: 1 }, { label: "T", u: 1 }, { label: "Y", u: 1 }, { label: "U", u: 1 },
    { label: "I", u: 1 }, { label: "O", u: 1 }, { label: "P", u: 1 }, { label: "[", u: 1 },
    { label: "]", u: 1 }, { label: "\\", u: 1.7 },
  ],
  [
    { label: "CAPS", u: 1.8 }, { label: "A", u: 1 }, { label: "S", u: 1 }, { label: "D", u: 1 },
    { label: "F", u: 1 }, { label: "G", u: 1 }, { label: "H", u: 1 }, { label: "J", u: 1 },
    { label: "K", u: 1 }, { label: "L", u: 1 }, { label: ";", u: 1 }, { label: "'", u: 1 },
    { label: "ENTER", u: 2.4 },
  ],
  [
    { label: "SHIFT", u: 2.3 }, { label: "Z", u: 1 }, { label: "X", u: 1 }, { label: "C", u: 1 },
    { label: "V", u: 1 }, { label: "B", u: 1 }, { label: "N", u: 1 }, { label: "M", u: 1 },
    { label: ",", u: 1 }, { label: ".", u: 1 }, { label: "/", u: 1 }, { label: "SHIFT", u: 1.9 },
    { label: "▲", u: 1 },
  ],
  [
    { label: "FN", u: 1.1 }, { label: "CTRL", u: 1.1 }, { label: "WIN", u: 1 }, { label: "ALT", u: 1.1 },
    { label: "SPACE", u: 5.2 },
    { label: "ALT", u: 1.1 }, { label: "PRT", u: 1 }, { label: "CTRL", u: 1 },
    { label: "◀", u: 0.9 }, { label: "▼", u: 0.9 }, { label: "▶", u: 0.8 },
  ],
];

const LAPTOP_CONVERTIBLE_ROWS: KeyDef[][] = [
  [
    { label: "ESC", u: 1.1 }, { label: "☀-", u: 1 }, { label: "☀+", u: 1 }, { label: "⊞", u: 1 },
    { label: "⌕", u: 1 }, { label: "🔇", u: 1 }, { label: "🔉", u: 1 }, { label: "🔊", u: 1 },
    { label: "⏮", u: 1 }, { label: "⏯", u: 1 }, { label: "⏭", u: 1 }, { label: "PRT", u: 1 },
    { label: "DEL", u: 1.1 }, { label: "⏻", u: 1.1 },
  ],
  [
    { label: "`", u: 1 }, { label: "1", u: 1 }, { label: "2", u: 1 }, { label: "3", u: 1 },
    { label: "4", u: 1 }, { label: "5", u: 1 }, { label: "6", u: 1 }, { label: "7", u: 1 },
    { label: "8", u: 1 }, { label: "9", u: 1 }, { label: "0", u: 1 }, { label: "-", u: 1 },
    { label: "=", u: 1 }, { label: "⌫", u: 1.3 },
  ],
  [
    { label: "TAB", u: 1.4 }, { label: "Q", u: 1 }, { label: "W", u: 1 }, { label: "E", u: 1 },
    { label: "R", u: 1 }, { label: "T", u: 1 }, { label: "Y", u: 1 }, { label: "U", u: 1 },
    { label: "I", u: 1 }, { label: "O", u: 1 }, { label: "P", u: 1 }, { label: "[", u: 1 },
    { label: "]", u: 1 }, { label: "\\", u: 0.9 },
  ],
  [
    { label: "CAPS", u: 1.65 }, { label: "A", u: 1 }, { label: "S", u: 1 }, { label: "D", u: 1 },
    { label: "F", u: 1 }, { label: "G", u: 1 }, { label: "H", u: 1 }, { label: "J", u: 1 },
    { label: "K", u: 1 }, { label: "L", u: 1 }, { label: ";", u: 1 }, { label: "'", u: 1 },
    { label: "ENTER", u: 1.65 },
  ],
  [
    { label: "SHIFT", u: 2.15 }, { label: "Z", u: 1 }, { label: "X", u: 1 }, { label: "C", u: 1 },
    { label: "V", u: 1 }, { label: "B", u: 1 }, { label: "N", u: 1 }, { label: "M", u: 1 },
    { label: ",", u: 1 }, { label: ".", u: 1 }, { label: "/", u: 1 }, { label: "SHIFT", u: 2.15 },
  ],
  [
    { label: "CTRL", u: 1.15 }, { label: "FN", u: 1 }, { label: "WIN", u: 1 }, { label: "ALT", u: 1.1 },
    { label: "SPACE", u: 5.1 },
    { label: "ALT", u: 1 }, { label: "PEN", u: 1.15 },
    { label: "◀", u: 0.9 }, { label: "▲▼", u: 1.0 }, { label: "▶", u: 0.9 },
  ],
];

export type KeyboardTextureVariant =
  | "tkl"
  | "laptop"
  | "laptop_pro_studio"
  | "laptop_ultrabook"
  | "laptop_gaming"
  | "laptop_rugged"
  | "laptop_convertible";

function getKeyboardLayoutSpec(variant: KeyboardTextureVariant): {
  rows: KeyDef[][];
  maxUnits: number;
} {
  switch (variant) {
    case "tkl":
      return { rows: TKL_ROWS, maxUnits: 18.4 };
    case "laptop_pro_studio":
      return { rows: LAPTOP_PRO_STUDIO_ROWS, maxUnits: 14.5 };
    case "laptop_ultrabook":
      return { rows: LAPTOP_PRO_STUDIO_ROWS, maxUnits: 14.5 };
    case "laptop_gaming":
      return { rows: LAPTOP_GAMING_ROWS, maxUnits: 16.9 };
    case "laptop_rugged":
      return { rows: LAPTOP_RUGGED_ROWS, maxUnits: 15.2 };
    case "laptop_convertible":
      return { rows: LAPTOP_CONVERTIBLE_ROWS, maxUnits: 14.3 };
    default:
      return { rows: LAPTOP_ROWS, maxUnits: 15 };
  }
}

export function getKeyboardTexture(variant: KeyboardTextureVariant): THREE.CanvasTexture {
  const key = `keyboard:v2:${variant}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 384;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const bgByVariant: Record<KeyboardTextureVariant, string> = {
      tkl: "#101319",
      laptop: "#101319",
      laptop_pro_studio: "#0c0e13",
      laptop_ultrabook: "#161b24",
      laptop_gaming: "#0b0d12",
      laptop_rugged: "#0d0f13",
      laptop_convertible: "#141a24",
    };
    ctx.fillStyle = bgByVariant[variant];
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const { rows, maxUnits } = getKeyboardLayoutSpec(variant);
    const padX = variant === "laptop_ultrabook" ? 10 : 16;
    const padY = 14;
    const usableW = canvas.width - padX * 2;
    const usableH = canvas.height - padY * 2;
    const isSlimFnRow = variant === "laptop_ultrabook" || variant === "laptop_convertible";
    const rowWeights = rows.map((_, i) => (isSlimFnRow && i === 0 ? 0.72 : 1));
    const totalWeight = rowWeights.reduce((a, b) => a + b, 0);
    const unitW = usableW / maxUnits;
    const gap = variant === "laptop_ultrabook" ? 2.5 : variant === "laptop_convertible" ? 5 : 4;
    const cornerRadius =
      variant === "laptop_convertible"
        ? 8
        : variant === "laptop_ultrabook"
          ? 3
          : variant === "laptop_gaming"
            ? 4
            : 5;

    let curY = padY;
    rows.forEach((row, rIdx) => {
      const rowH = (usableH * rowWeights[rIdx]!) / totalWeight;
      let curX = padX;
      const y = curY + gap * 0.5;
      const h = rowH - gap;

      row.forEach((k) => {
        const w = k.u * unitW - gap;
        if (k.label !== "") {
          let fill = "#222731";
          let stroke = "#343b48";
          let textColor = "#edf1f5";

          if (variant === "tkl" || variant === "laptop") {
            const isAccent = k.label === "ESC" || k.label === "ENTER";
            fill = isAccent ? "#b85d19" : "#222731";
            stroke = isAccent ? "#e58f3c" : "#343b48";
          } else if (variant === "laptop_pro_studio") {
            fill = "#161920";
            stroke = "#262c37";
            textColor = "#e2e8f0";
          } else if (variant === "laptop_ultrabook") {
            fill = "#333b48";
            stroke = "#4b5668";
            textColor = "#f1f5f9";
          } else if (variant === "laptop_gaming") {
            const isWasd = k.label === "W" || k.label === "A" || k.label === "S" || k.label === "D";
            const isArrow = k.label === "▲" || k.label === "▼" || k.label === "◀" || k.label === "▶";
            const isMacro = k.label.startsWith("M") && k.label.length === 2;
            fill = isWasd ? "#2c1420" : isMacro ? "#1d1c2b" : "#181c25";
            stroke = isWasd ? "#f43f5e" : isArrow ? "#fb7185" : isMacro ? "#818cf8" : "#2d3545";
            textColor = isWasd ? "#fda4af" : isArrow ? "#fda4af" : isMacro ? "#a5b4fc" : "#e2e8f0";
          } else if (variant === "laptop_rugged") {
            fill = "#181b21";
            stroke = "#2b303a";
            textColor = k.label === "FN" ? "#38bdf8" : "#dce3ec";
          } else if (variant === "laptop_convertible") {
            const isPenKey = k.label === "PEN";
            fill = isPenKey ? "#19334d" : "#263040";
            stroke = isPenKey ? "#38bdf8" : "#3d4c63";
            textColor = isPenKey ? "#7dd3fc" : "#f1f5f9";
          }

          ctx.fillStyle = fill;
          ctx.beginPath();
          ctx.roundRect(curX, y, Math.max(4, w), h, cornerRadius);
          ctx.fill();

          ctx.strokeStyle = stroke;
          ctx.lineWidth = variant === "laptop_gaming" && (k.label === "W" || k.label === "A" || k.label === "S" || k.label === "D") ? 2.4 : 1.5;
          ctx.stroke();

          // Subtle sculpted bottom bevel on ThinkPad / Rugged keys
          if (variant === "laptop_rugged") {
            ctx.strokeStyle = "rgba(255,255,255,0.07)";
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(curX + 5, y + h - 3);
            ctx.quadraticCurveTo(curX + w / 2, y + h + 1, curX + w - 5, y + h - 3);
            ctx.stroke();
          }

          // Touch ID sensor ring on Pro Studio top-right key
          if (variant === "laptop_pro_studio" && k.label === "◉") {
            ctx.strokeStyle = "#475569";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(curX + w / 2, y + h / 2, Math.min(w, h) * 0.28, 0, Math.PI * 2);
            ctx.stroke();
          } else if (variant === "laptop_ultrabook" && k.label === "◉") {
            // Subtle LED dot on Ultrabook power key
            ctx.fillStyle = "#7dd3fc";
            ctx.beginPath();
            ctx.arc(curX + w / 2, y + h / 2, 3.2, 0, Math.PI * 2);
            ctx.fill();
          } else if (k.label !== "SPACE") {
            ctx.fillStyle = textColor;
            ctx.font =
              k.label.length > 2
                ? "600 10.5px monospace"
                : variant === "laptop_gaming"
                  ? "700 15px sans-serif"
                  : "600 14px sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(k.label, curX + w / 2, y + h / 2 + 1);
          }

          // Green CapsLock LED indicator on Rugged Workstation
          if (variant === "laptop_rugged" && k.label === "CAPS") {
            ctx.fillStyle = "#34d399";
            ctx.beginPath();
            ctx.arc(curX + 10, y + 9, 2.6, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        curX += k.u * unitW;
      });
      curY += rowH;
    });

    // Subtle TrackPoint recess ring between G, H, and B on Rugged Workstation
    if (variant === "laptop_rugged") {
      const tpX = padX + 6.8 * unitW;
      const tpY = padY + (usableH * 3.92) / totalWeight;
      ctx.fillStyle = "#090b0e";
      ctx.beginPath();
      ctx.arc(tpX, tpY, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(225, 29, 72, 0.55)";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

export function getKeyboardRgbGlowTexture(variant: KeyboardTextureVariant): THREE.CanvasTexture {
  const key = `keyboard:rgb:v2:${variant}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 384;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const rainbow = ctx.createLinearGradient(0, 0, canvas.width, 0);
    if (variant === "laptop_pro_studio" || variant === "laptop_ultrabook") {
      rainbow.addColorStop(0.0, "#e2e8f0");
      rainbow.addColorStop(0.5, "#bae6fd");
      rainbow.addColorStop(1.0, "#e2e8f0");
    } else if (variant === "laptop_rugged") {
      rainbow.addColorStop(0.0, "#f8fafc");
      rainbow.addColorStop(0.5, "#e2e8f0");
      rainbow.addColorStop(1.0, "#cbd5e1");
    } else if (variant === "laptop_convertible") {
      rainbow.addColorStop(0.0, "#38bdf8");
      rainbow.addColorStop(0.5, "#818cf8");
      rainbow.addColorStop(1.0, "#38bdf8");
    } else {
      rainbow.addColorStop(0.0, "#ff2a6d");
      rainbow.addColorStop(0.18, "#ff8a00");
      rainbow.addColorStop(0.35, "#ffe600");
      rainbow.addColorStop(0.52, "#00f57a");
      rainbow.addColorStop(0.7, "#00e5ff");
      rainbow.addColorStop(0.86, "#4d6bff");
      rainbow.addColorStop(1.0, "#e040fb");
    }

    const { rows, maxUnits } = getKeyboardLayoutSpec(variant);
    const padX = variant === "laptop_ultrabook" ? 10 : 16;
    const padY = 14;
    const usableW = canvas.width - padX * 2;
    const usableH = canvas.height - padY * 2;
    const isSlimFnRow = variant === "laptop_ultrabook" || variant === "laptop_convertible";
    const rowWeights = rows.map((_, i) => (isSlimFnRow && i === 0 ? 0.72 : 1));
    const totalWeight = rowWeights.reduce((a, b) => a + b, 0);
    const unitW = usableW / maxUnits;
    const gap = variant === "laptop_ultrabook" ? 2.5 : variant === "laptop_convertible" ? 5 : 4;

    let curY = padY;
    rows.forEach((row, rIdx) => {
      const rowH = (usableH * rowWeights[rIdx]!) / totalWeight;
      let curX = padX;
      const y = curY + gap * 0.5;
      const h = rowH - gap;

      row.forEach((k) => {
        const w = k.u * unitW - gap;
        if (k.label !== "") {
          const isGamingWasd =
            variant === "laptop_gaming" &&
            (k.label === "W" || k.label === "A" || k.label === "S" || k.label === "D");

          // Soft outer glow stroke + crisp inner stroke (avoids ~90 software shadowBlur passes)
          ctx.save();
          ctx.strokeStyle = isGamingWasd ? "#ff2a6d" : rainbow;
          ctx.globalAlpha = 0.34;
          ctx.lineWidth = isGamingWasd ? 10 : 8;
          ctx.beginPath();
          ctx.roundRect(curX - 1, y - 1, Math.max(4, w) + 2, h + 2, 6);
          ctx.stroke();
          ctx.globalAlpha = 1;
          ctx.lineWidth = isGamingWasd ? 4 : 3.5;
          ctx.stroke();
          ctx.restore();

          ctx.fillStyle = "#080a0e";
          ctx.beginPath();
          ctx.roundRect(curX + 2, y + 2, Math.max(2, w - 4), Math.max(2, h - 4), 4);
          ctx.fill();

          if (k.label !== "SPACE" && k.label !== "◉") {
            ctx.fillStyle = isGamingWasd ? "#ff6b93" : rainbow;
            ctx.font = k.label.length > 2 ? "600 10.5px monospace" : "600 14px sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(k.label, curX + w / 2, y + h / 2 + 1);
          }
        }
        curX += k.u * unitW;
      });
      curY += rowH;
    });
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

export function getLidMarkTexture(
  mark: "dot" | "ring" | "stripe" | "grid" | "initials",
  initials = "",
  color = "#eef2f7",
): THREE.CanvasTexture {
  const cleanInitials = initials.trim().slice(0, 4).toUpperCase() || "DS";
  const key = `lidmark:${mark}:${cleanInitials}:${color}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.92;
    ctx.lineWidth = 6;

    if (mark === "dot") {
      ctx.beginPath();
      ctx.arc(128, 128, 22, 0, Math.PI * 2);
      ctx.fill();
    } else if (mark === "ring") {
      ctx.beginPath();
      ctx.arc(128, 128, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(128, 128, 8, 0, Math.PI * 2);
      ctx.fill();
    } else if (mark === "stripe") {
      ctx.fillRect(24, 118, 208, 12);
      ctx.globalAlpha = 0.55;
      ctx.fillRect(24, 138, 208, 5);
    } else if (mark === "grid") {
      for (let x = 86; x <= 170; x += 28) {
        for (let y = 86; y <= 170; y += 28) {
          ctx.beginPath();
          ctx.arc(x, y, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (mark === "initials") {
      ctx.font = "600 58px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(cleanInitials, 128, 128);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, tex);
  return tex;
}

export function getScreenPatternTexture(
  pattern: "off" | "solid" | "gradient" | "grid" | "waves" | "noise",
  colorHex: string,
): THREE.CanvasTexture {
  const key = `screen:v6:fast:${pattern}:${colorHex}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const isFlat = pattern === "off" || pattern === "solid";
  const W = isFlat ? 64 : 640;
  const H = isFlat ? 64 : 360;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    if (pattern === "off") {
      ctx.fillStyle = "#06080c";
      ctx.fillRect(0, 0, W, H);
    } else if (pattern === "solid") {
      ctx.fillStyle = colorHex;
      ctx.fillRect(0, 0, W, H);
    } else if (pattern === "gradient") {
      const grad = ctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, "#090e17");
      grad.addColorStop(0.52, colorHex);
      grad.addColorStop(1, "#080c13");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      const radial = ctx.createRadialGradient(W * 0.35, H * 0.32, 20, W * 0.5, H * 0.5, W * 0.72);
      radial.addColorStop(0, "rgba(255,255,255,0.14)");
      radial.addColorStop(1, "rgba(4,6,10,0.42)");
      ctx.fillStyle = radial;
      ctx.fillRect(0, 0, W, H);
    } else if (pattern === "grid") {
      const bg = ctx.createRadialGradient(W * 0.5, H * 0.5, 40, W * 0.5, H * 0.5, W * 0.65);
      bg.addColorStop(0, "#0d1522");
      bg.addColorStop(1, "#06090f");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      ctx.strokeStyle = colorHex;
      ctx.globalAlpha = 0.16;
      ctx.lineWidth = 1;
      for (let x = 0; x <= W; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, H);
        ctx.stroke();
      }
      for (let y = 0; y <= H; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(W, y + 0.5);
        ctx.stroke();
      }

      ctx.globalAlpha = 0.42;
      ctx.lineWidth = 1.5;
      for (let x = 0; x <= W; x += 128) {
        ctx.beginPath();
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, H);
        ctx.stroke();
      }
      for (let y = 0; y <= H; y += 128) {
        ctx.beginPath();
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(W, y + 0.5);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (pattern === "waves") {
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, "#070b12");
      bg.addColorStop(1, "#0b1220");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      ctx.strokeStyle = colorHex;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (let w = 0; w < 7; w++) {
        ctx.globalAlpha = 0.18 + w * 0.1;
        ctx.lineWidth = 2 + w * 0.35;
        ctx.beginPath();
        for (let x = 0; x <= W; x += 6) {
          const y = H * 0.5 + Math.sin(x * 0.0085 + w * 0.65) * (44 + w * 20);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (pattern === "noise") {
      const grad = ctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, "#0b1018");
      grad.addColorStop(0.55, colorHex);
      grad.addColorStop(1, "#080c12");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
      const imgData = ctx.getImageData(0, 0, W, H);
      const data = imgData.data;
      let seed = 1337;
      for (let i = 0; i < data.length; i += 4) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const grain = ((seed >>> 24) & 31) - 16;
        data[i] = Math.min(255, Math.max(0, data[i]! + grain));
        data[i + 1] = Math.min(255, Math.max(0, data[i + 1]! + grain));
        data[i + 2] = Math.min(255, Math.max(0, data[i + 2]! + grain));
      }
      ctx.putImageData(imgData, 0, 0);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = isFlat ? 1 : 4;
  tex.minFilter = isFlat ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = !isFlat;
  cache.set(key, tex);
  return tex;
}

export function getNotebookCoverTexture(
  title: string,
  body: string,
  coverHex: string,
): THREE.CanvasTexture {
  const cleanTitle = title.trim().slice(0, 22);
  const cleanBody = body.trim().slice(0, 48);
  const key = `note:${coverHex}:${cleanTitle}:${cleanBody}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 340;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = coverHex;
    ctx.fillRect(0, 0, 256, 340);

    // Subtle ruled lines
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = 1;
    for (let y = 72; y < 300; y += 26) {
      ctx.beginPath();
      ctx.moveTo(24, y);
      ctx.lineTo(232, y);
      ctx.stroke();
    }

    if (cleanTitle || cleanBody) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
      ctx.font = "600 18px sans-serif";
      ctx.fillText(cleanTitle || "Notes", 24, 58);

      ctx.fillStyle = "rgba(255, 255, 255, 0.65)";
      ctx.font = "400 13px monospace";
      const line1 = cleanBody.slice(0, 24);
      const line2 = cleanBody.slice(24, 48);
      if (line1) ctx.fillText(line1, 24, 94);
      if (line2) ctx.fillText(line2, 24, 120);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, tex);
  return tex;
}

export function getToonHalftoneTexture(
  baseHex: string,
  dotHex = "rgba(8, 12, 20, 0.36)",
): THREE.CanvasTexture {
  const key = `halftone:v3:${baseHex}:${dotHex}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = dotHex;
    const step = 16;
    for (let y = 0; y < 128; y += step) {
      const rowOffset = (y / step) % 2 === 0 ? 0 : step / 2;
      for (let x = 0; x < 128; x += step) {
        ctx.beginPath();
        ctx.arc((x + rowOffset) % 128, y + step * 0.5, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, tex);
  return tex;
}

export function getPatternedRugTexture(
  baseHex: string,
  borderHex: string,
  accentHex: string,
): THREE.CanvasTexture {
  const key = `rug:v3:${baseHex}:${borderHex}:${accentHex}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const rnd = seededRng(`rug:${baseHex}:${borderHex}:${accentHex}`);
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);

    // Woven fiber rows + speckle
    for (let y = 0; y < 256; y += 3) {
      ctx.fillStyle = (y / 3) % 2 === 0 ? "rgba(255,255,255,0.04)" : "rgba(0,0,0,0.05)";
      ctx.fillRect(0, y, 256, 2);
    }
    for (let i = 0; i < 1500; i++) {
      ctx.globalAlpha = 0.03 + rnd() * 0.05;
      ctx.fillStyle = rnd() > 0.5 ? "#ffffff" : "#000000";
      ctx.fillRect(rnd() * 256, rnd() * 256, 1.5, 1);
    }
    ctx.globalAlpha = 1;

    // Double border trim
    ctx.strokeStyle = borderHex;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 7;
    ctx.strokeRect(13, 13, 230, 230);
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, 208, 208);

    // Fine diamond lattice
    ctx.strokeStyle = accentHex;
    ctx.globalAlpha = 0.13;
    ctx.lineWidth = 1.4;
    const step = 32;
    for (let y = 40; y < 216; y += step) {
      for (let x = 40; x < 216; x += step) {
        ctx.beginPath();
        ctx.moveTo(x + 16, y + 3);
        ctx.lineTo(x + 29, y + 16);
        ctx.lineTo(x + 16, y + 29);
        ctx.lineTo(x + 3, y + 16);
        ctx.closePath();
        ctx.stroke();
      }
    }

    // Center medallion: concentric rotated squares
    ctx.globalAlpha = 0.22;
    ctx.strokeStyle = accentHex;
    for (const half of [44, 32, 20]) {
      ctx.beginPath();
      ctx.moveTo(128, 128 - half);
      ctx.lineTo(128 + half, 128);
      ctx.lineTo(128, 128 + half);
      ctx.lineTo(128 - half, 128);
      ctx.closePath();
      ctx.stroke();
    }
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.arc(128, 128, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

export function getArchitecturalWallTexture(baseHex: string): THREE.CanvasTexture {
  const key = `wall:v2:${baseHex}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const rnd = seededRng(`wall:${baseHex}`);
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.55, "#ededed");
    grad.addColorStop(1, "#c9ced6");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Plaster variation
    for (let i = 0; i < 2600; i++) {
      ctx.globalAlpha = 0.02 + rnd() * 0.045;
      ctx.fillStyle = rnd() > 0.5 ? "#ffffff" : "#10131a";
      ctx.fillRect(rnd() * 256, rnd() * 256, 2, 2);
    }
    ctx.globalAlpha = 1;

    // Panel seams: soft shadow line + hair highlight beside it
    for (const x of [64, 192]) {
      ctx.fillStyle = "rgba(15,18,25,0.10)";
      ctx.fillRect(x, 0, 2, 256);
      ctx.fillStyle = "rgba(255,255,255,0.10)";
      ctx.fillRect(x + 2, 0, 1, 256);
    }
    // Gentle floor-contact shadow gradient at the bottom
    const floorGrad = ctx.createLinearGradient(0, 196, 0, 256);
    floorGrad.addColorStop(0, "rgba(10,12,18,0)");
    floorGrad.addColorStop(1, "rgba(10,12,18,0.14)");
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, 196, 256, 60);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

export function getPegboardTexture(baseHex: string): THREE.CanvasTexture {
  const key = `pegboard:v2:${baseHex}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const rnd = seededRng(`pegboard:${baseHex}`);
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 192);

    // Fine board grain
    for (let i = 0; i < 900; i++) {
      ctx.globalAlpha = 0.03 + rnd() * 0.05;
      ctx.fillStyle = rnd() > 0.5 ? "#ffffff" : "#000000";
      ctx.fillRect(rnd() * 256, rnd() * 192, 2, 1);
    }
    ctx.globalAlpha = 1;

    ctx.strokeStyle = "rgba(255,255,255,0.09)";
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 188);

    for (let y = 18; y < 180; y += 16) {
      for (let x = 18; x < 242; x += 16) {
        // Hole shadow
        ctx.fillStyle = "#05070a";
        ctx.beginPath();
        ctx.arc(x, y, 2.6, 0, Math.PI * 2);
        ctx.fill();
        // Rim highlight bottom-right for stamped depth
        ctx.strokeStyle = "rgba(255,255,255,0.16)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(x, y, 2.6, 0.3, 1.9);
        ctx.stroke();
        // Top inner shadow crescent
        ctx.strokeStyle = "rgba(0,0,0,0.35)";
        ctx.beginPath();
        ctx.arc(x, y, 1.8, Math.PI * 1.05, Math.PI * 1.95);
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

export function getSteamPuffTexture(): THREE.CanvasTexture {
  const key = "steam:puff";
  const existing = cache.get(key);
  if (existing) return existing;

  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 3, 32, 32, 30);
    grad.addColorStop(0, "rgba(255, 255, 255, 0.48)");
    grad.addColorStop(0.55, "rgba(255, 255, 255, 0.14)");
    grad.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, tex);
  return tex;
}

export function getRgbGlowTexture(): THREE.CanvasTexture {
  const key = "rgb:glow:radial:v1";
  const existing = cache.get(key);
  if (existing) return existing;

  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, "rgba(255, 255, 255, 0.92)");
    grad.addColorStop(0.35, "rgba(255, 255, 255, 0.45)");
    grad.addColorStop(0.7, "rgba(255, 255, 255, 0.12)");
    grad.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, tex);
  return tex;
}

export function getSunsetSkyTexture(): THREE.CanvasTexture {
  const key = "scenery:sunset_sky:v1";
  const existing = cache.get(key);
  if (existing) return existing;

  const W = 512;
  const H = 512;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const rnd = seededRng("scenery:sunset_sky:v1");
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0.0, "#2b2452");
    grad.addColorStop(0.24, "#673b66");
    grad.addColorStop(0.5, "#c96250");
    grad.addColorStop(0.75, "#f49e52");
    grad.addColorStop(0.92, "#ffd17a");
    grad.addColorStop(1.0, "#ffe8a6");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Warm radial sun glow near lower-right horizon
    const sunGlow = ctx.createRadialGradient(W * 0.62, H * 0.62, 12, W * 0.62, H * 0.62, W * 0.56);
    sunGlow.addColorStop(0.0, "rgba(255, 245, 200, 0.72)");
    sunGlow.addColorStop(0.28, "rgba(255, 190, 110, 0.36)");
    sunGlow.addColorStop(0.65, "rgba(255, 130, 82, 0.12)");
    sunGlow.addColorStop(1.0, "rgba(255, 110, 80, 0)");
    ctx.fillStyle = sunGlow;
    ctx.fillRect(0, 0, W, H);

    // Subtle soft high-altitude dusk haze streaks
    for (let i = 0; i < 6; i++) {
      const y = H * (0.28 + i * 0.08 + rnd() * 0.03);
      const streak = ctx.createLinearGradient(0, y, W, y);
      streak.addColorStop(0, "rgba(255, 185, 135, 0)");
      streak.addColorStop(0.35 + rnd() * 0.25, "rgba(255, 210, 155, 0.16)");
      streak.addColorStop(1, "rgba(255, 185, 135, 0)");
      ctx.fillStyle = streak;
      ctx.fillRect(0, y - 5, W, 10 + rnd() * 12);
    }

    // Tiny early evening stars in the upper indigo band
    for (let i = 0; i < 24; i++) {
      const sx = rnd() * W;
      const sy = rnd() * H * 0.28;
      const r = 0.7 + rnd() * 1.25;
      ctx.fillStyle = `rgba(255, 245, 230, ${(0.25 + rnd() * 0.55).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

export function getSunbeamTexture(): THREE.CanvasTexture {
  const key = "scenery:sunbeam:v1";
  const existing = cache.get(key);
  if (existing) return existing;

  const W = 128;
  const H = 256;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const vGrad = ctx.createLinearGradient(0, 0, 0, H);
    vGrad.addColorStop(0.0, "rgba(255, 235, 185, 0.0)");
    vGrad.addColorStop(0.08, "rgba(255, 224, 160, 0.92)");
    vGrad.addColorStop(0.45, "rgba(255, 200, 128, 0.52)");
    vGrad.addColorStop(0.82, "rgba(255, 178, 105, 0.14)");
    vGrad.addColorStop(1.0, "rgba(255, 165, 95, 0.0)");
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, 0, W, H);

    ctx.globalCompositeOperation = "destination-in";
    const hGrad = ctx.createLinearGradient(0, 0, W, 0);
    hGrad.addColorStop(0.0, "rgba(255,255,255,0)");
    hGrad.addColorStop(0.22, "rgba(255,255,255,0.55)");
    hGrad.addColorStop(0.5, "rgba(255,255,255,1)");
    hGrad.addColorStop(0.78, "rgba(255,255,255,0.55)");
    hGrad.addColorStop(1.0, "rgba(255,255,255,0)");
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = "source-over";
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, tex);
  return tex;
}

export function getCloudPuffTexture(): THREE.CanvasTexture {
  const key = "scenery:cloud_puff:v1";
  const existing = cache.get(key);
  if (existing) return existing;

  const W = 128;
  const H = 64;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, W, H);
    const puffs: Array<[number, number, number, number, string]> = [
      [34, 38, 26, 15, "rgba(240, 166, 148, 0.65)"],
      [62, 28, 32, 19, "rgba(248, 186, 154, 0.78)"],
      [90, 38, 25, 14, "rgba(242, 168, 146, 0.64)"],
      [58, 40, 38, 13, "rgba(255, 218, 165, 0.85)"],
    ];
    for (const [cx, cy, rx, ry, color] of puffs) {
      const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, Math.max(rx, ry));
      grad.addColorStop(0, color);
      grad.addColorStop(0.65, color.replace(/[\d.]+\)$/, "0.32)"));
      grad.addColorStop(1, "rgba(255, 200, 160, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, tex);
  return tex;
}

export function getMotherboardPcbTexture(accentHex = "#38bdf8"): THREE.CanvasTexture {
  const key = `pc:mobo:v1:${accentHex}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const S = 512;
  const canvas = document.createElement("canvas");
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    const rnd = seededRng(`mobo:${accentHex}`);

    // Matte black fiberglass PCB substrate
    ctx.fillStyle = "#0b0e14";
    ctx.fillRect(0, 0, S, S);

    // Subtle fiberglass micro-weave & mounting grid
    for (let y = 0; y < S; y += 4) {
      ctx.fillStyle = (y / 4) % 2 === 0 ? "rgba(255,255,255,0.015)" : "rgba(0,0,0,0.08)";
      ctx.fillRect(0, y, S, 2);
    }
    ctx.fillStyle = "rgba(148, 163, 184, 0.08)";
    for (let y = 16; y < S; y += 24) {
      for (let x = 16; x < S; x += 24) {
        ctx.fillRect(x, y, 2, 2);
      }
    }

    // Copper & gold PCB trace buses (routed 45-degree bends)
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 38; i++) {
      const startX = 70 + rnd() * 370;
      const startY = 70 + rnd() * 370;
      const len1 = 22 + rnd() * 64;
      const diag = 14 + rnd() * 34;
      const dirX = rnd() > 0.5 ? 1 : -1;
      const dirY = rnd() > 0.5 ? 1 : -1;
      ctx.strokeStyle =
        i % 5 === 0
          ? "rgba(217, 159, 78, 0.28)"
          : i % 3 === 0
            ? "rgba(56, 189, 248, 0.16)"
            : "rgba(100, 116, 139, 0.22)";
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(startX + len1 * dirX, startY);
      ctx.lineTo(startX + (len1 + diag) * dirX, startY + diag * dirY);
      ctx.stroke();
    }

    // Rear I/O Armor Shroud (top-left)
    const ioGrad = ctx.createLinearGradient(16, 22, 92, 184);
    ioGrad.addColorStop(0, "#1d2330");
    ioGrad.addColorStop(0.5, "#283040");
    ioGrad.addColorStop(1, "#141821");
    ctx.fillStyle = ioGrad;
    ctx.beginPath();
    ctx.roundRect(16, 20, 74, 174, 6);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.14)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Diagonal cyber/stealth grooves + accent stripe on I/O armor
    ctx.strokeStyle = "rgba(0,0,0,0.45)";
    ctx.lineWidth = 3;
    for (let k = 0; k < 5; k++) {
      ctx.beginPath();
      ctx.moveTo(22, 44 + k * 14);
      ctx.lineTo(82, 28 + k * 14);
      ctx.stroke();
    }
    ctx.fillStyle = accentHex;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(24, 152, 54, 4);
    ctx.globalAlpha = 1;

    // Top VRM Heatsink with brushed aluminum cooling fins
    const vrmGrad = ctx.createLinearGradient(104, 18, 104, 68);
    vrmGrad.addColorStop(0, "#31394a");
    vrmGrad.addColorStop(1, "#181d27");
    ctx.fillStyle = vrmGrad;
    ctx.beginPath();
    ctx.roundRect(102, 18, 182, 50, 5);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.14)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    for (let x = 112; x < 276; x += 9) {
      ctx.fillStyle = "rgba(0,0,0,0.52)";
      ctx.fillRect(x, 22, 3, 42);
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      ctx.fillRect(x + 3, 22, 1, 42);
    }

    // Power chokes & silver capacitors around VRM
    for (let i = 0; i < 8; i++) {
      const cx = 112 + i * 21;
      ctx.fillStyle = "#222834";
      ctx.fillRect(cx, 74, 13, 13);
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 1;
      ctx.strokeRect(cx, 74, 13, 13);
      // Solid aluminum capacitor
      ctx.fillStyle = "#94a3b8";
      ctx.beginPath();
      ctx.arc(cx + 6.5, 96, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1e293b";
      ctx.beginPath();
      ctx.arc(cx + 6.5, 96, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // CPU Socket Retention Plate (center-top)
    ctx.fillStyle = "#171c25";
    ctx.fillRect(142, 114, 106, 106);
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 3;
    ctx.strokeRect(146, 118, 98, 98);
    // Socket corner mounting standoffs
    for (const [sx, sy] of [
      [134, 106],
      [256, 106],
      [134, 228],
      [256, 228],
    ] as const) {
      ctx.fillStyle = "#cbd5e1";
      ctx.beginPath();
      ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.arc(sx, sy, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4× DDR5 DIMM Slots (right of CPU socket)
    for (let slot = 0; slot < 4; slot++) {
      const dx = 316 + slot * 22;
      ctx.fillStyle = slot % 2 === 0 ? "#1e2533" : "#262f40";
      ctx.fillRect(dx, 76, 11, 174);
      ctx.strokeStyle = "rgba(255,255,255,0.16)";
      ctx.lineWidth = 1;
      ctx.strokeRect(dx, 76, 11, 174);
      // Latch clips top & bottom
      ctx.fillStyle = "#64748b";
      ctx.fillRect(dx - 1, 68, 13, 7);
      ctx.fillRect(dx - 1, 251, 13, 7);
    }

    // 24-Pin ATX Power Header (far right)
    ctx.fillStyle = "#141820";
    ctx.fillRect(434, 104, 28, 128);
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(434, 104, 28, 128);
    for (let r = 0; r < 12; r++) {
      ctx.fillStyle = "#94a3b8";
      ctx.fillRect(439, 109 + r * 10, 6, 5);
      ctx.fillRect(451, 109 + r * 10, 6, 5);
    }

    // M.2 NVMe Brushed Aluminum Heatsink Shield (above primary PCIe)
    const m2Grad = ctx.createLinearGradient(88, 256, 304, 288);
    m2Grad.addColorStop(0, "#242c3a");
    m2Grad.addColorStop(0.5, "#333d50");
    m2Grad.addColorStop(1, "#1a202c");
    ctx.fillStyle = m2Grad;
    ctx.beginPath();
    ctx.roundRect(84, 258, 212, 34, 4);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = accentHex;
    ctx.fillRect(96, 272, 36, 4);
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "700 11px monospace";
    ctx.fillText("M.2 NVMe GEN5", 142, 278);

    // Primary Steel-Reinforced PCIe ×16 Slot
    ctx.fillStyle = "#cbd5e1";
    ctx.fillRect(66, 308, 246, 16);
    ctx.fillStyle = "#090c12";
    ctx.fillRect(72, 312, 234, 8);
    ctx.fillStyle = "#d99f4e";
    for (let px = 76; px < 300; px += 6) {
      ctx.fillRect(px, 314, 3, 4);
    }

    // Secondary M.2 Shield + Lower PCIe Slot
    ctx.fillStyle = "#1c222e";
    ctx.beginPath();
    ctx.roundRect(84, 340, 200, 30, 4);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.1)";
    ctx.stroke();

    ctx.fillStyle = "#94a3b8";
    ctx.fillRect(66, 388, 224, 14);
    ctx.fillStyle = "#090c12";
    ctx.fillRect(72, 392, 212, 6);

    // CMOS CR2032 Silver Coin Battery
    const batGrad = ctx.createRadialGradient(132, 434, 2, 136, 438, 17);
    batGrad.addColorStop(0, "#f1f5f9");
    batGrad.addColorStop(0.7, "#94a3b8");
    batGrad.addColorStop(1, "#475569");
    ctx.fillStyle = batGrad;
    ctx.beginPath();
    ctx.arc(136, 438, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Chipset Heatsink (bottom-right)
    const chipGrad = ctx.createLinearGradient(330, 310, 468, 456);
    chipGrad.addColorStop(0, "#242b38");
    chipGrad.addColorStop(0.5, "#323b4e");
    chipGrad.addColorStop(1, "#161b24");
    ctx.fillStyle = chipGrad;
    ctx.beginPath();
    ctx.moveTo(334, 326);
    ctx.lineTo(458, 326);
    ctx.lineTo(468, 444);
    ctx.lineTo(352, 444);
    ctx.lineTo(334, 424);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineWidth = 2;
    ctx.stroke();
    // Accent geometric bar on chipset
    ctx.fillStyle = accentHex;
    ctx.fillRect(354, 352, 86, 5);
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    ctx.fillRect(354, 366, 56, 3);
    ctx.fillRect(354, 376, 72, 3);

    // Bottom I/O Pin Headers + Standoff Screw Holes
    for (let hx = 44; hx < 460; hx += 36) {
      ctx.fillStyle = "#161c26";
      ctx.fillRect(hx, 474, 24, 16);
      ctx.fillStyle = "#d99f4e";
      for (let p = 0; p < 4; p++) {
        ctx.fillRect(hx + 3 + p * 5, 478, 2, 2);
        ctx.fillRect(hx + 3 + p * 5, 484, 2, 2);
      }
    }
    for (const [mx, my] of [
      [18, 18],
      [294, 18],
      [488, 18],
      [18, 256],
      [488, 256],
      [18, 492],
      [488, 492],
    ] as const) {
      ctx.fillStyle = "#cbd5e1";
      ctx.beginPath();
      ctx.arc(mx, my, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#090c12";
      ctx.beginPath();
      ctx.arc(mx, my, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

export function getGpuShroudTexture(accentHex = "#38bdf8"): THREE.CanvasTexture {
  const key = `pc:gpu:v1:${accentHex}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const W = 512;
  const H = 128;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    // Dark anodized aluminum shroud body
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#242b38");
    bg.addColorStop(0.5, "#171c25");
    bg.addColorStop(1, "#11151d");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Top metallic backplate lip
    ctx.fillStyle = "#394254";
    ctx.fillRect(0, 0, W, 12);

    // Exposed silver aluminum heatsink fin stack (left & right cutouts)
    const drawFinBay = (x0: number, bayW: number) => {
      ctx.fillStyle = "#080b10";
      ctx.fillRect(x0, 24, bayW, 82);
      for (let x = x0 + 3; x < x0 + bayW - 3; x += 5) {
        ctx.fillStyle = "#94a3b8";
        ctx.fillRect(x, 26, 2, 78);
        ctx.fillStyle = "#475569";
        ctx.fillRect(x + 2, 26, 1, 78);
      }
      // Copper/nickel heatpipe passing horizontally across fins
      const hp = ctx.createLinearGradient(0, 58, 0, 74);
      hp.addColorStop(0, "#e2e8f0");
      hp.addColorStop(0.5, "#94a3b8");
      hp.addColorStop(1, "#334155");
      ctx.fillStyle = hp;
      ctx.fillRect(x0, 60, bayW, 12);
    };
    drawFinBay(20, 142);
    drawFinBay(346, 146);

    // Center shroud bridge with beveled branding plate
    ctx.fillStyle = "#1c222e";
    ctx.beginPath();
    ctx.roundRect(172, 18, 164, 92, 6);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Accent LED channel + crisp stenciled GPU lettering
    ctx.fillStyle = accentHex;
    ctx.fillRect(184, 28, 140, 6);
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "700 22px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("RTX · PRO", 254, 68);

    // Power connector recess on top-right
    ctx.fillStyle = "#090c12";
    ctx.fillRect(368, 16, 46, 22);
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(368, 16, 46, 22);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

export function getCaseMeshTexture(
  baseHex = "#1a1f28",
  pattern: "honeycomb" | "dots" = "honeycomb",
): THREE.CanvasTexture {
  const key = `pc:mesh:v1:${baseHex}:${pattern}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const S = 256;
  const canvas = document.createElement("canvas");
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, S, S);

    if (pattern === "honeycomb") {
      const r = 9;
      const dx = r * 1.75;
      const dy = r * 1.52;
      for (let row = -1; row < S / dy + 2; row++) {
        for (let col = -1; col < S / dx + 2; col++) {
          const cx = col * dx + (row % 2 === 0 ? 0 : dx * 0.5);
          const cy = row * dy;
          ctx.beginPath();
          for (let a = 0; a < 6; a++) {
            const ang = (a * Math.PI) / 3 + Math.PI / 6;
            const px = cx + Math.cos(ang) * (r * 0.78);
            const py = cy + Math.sin(ang) * (r * 0.78);
            if (a === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fillStyle = "#05070b";
          ctx.fill();
          ctx.strokeStyle = "rgba(255,255,255,0.12)";
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
    } else {
      const step = 12;
      for (let y = 6; y < S; y += step) {
        for (let x = 6; x < S; x += step) {
          ctx.fillStyle = "#06080d";
          ctx.beginPath();
          ctx.arc(x, y, 3.1, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "rgba(255,255,255,0.13)";
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.arc(x, y, 3.1, 0.3, 2.0);
          ctx.stroke();
        }
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

export function getPsuShroudTexture(accentHex = "#38bdf8"): THREE.CanvasTexture {
  const key = `pc:psu:v1:${accentHex}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const W = 512;
  const H = 128;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#131720";
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, W - 4, H - 4);

    // Recessed PSU badge window (left side)
    ctx.fillStyle = "#090c12";
    ctx.beginPath();
    ctx.roundRect(26, 20, 196, 88, 6);
    ctx.fill();
    ctx.strokeStyle = "#2d3646";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = accentHex;
    ctx.fillRect(40, 34, 4, 60);
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "700 26px monospace";
    ctx.fillText("850W", 56, 62);
    ctx.fillStyle = "#94a3b8";
    ctx.font = "600 13px monospace";
    ctx.fillText("80+ PLATINUM", 56, 86);

    // Angled airflow louvers across right half
    ctx.strokeStyle = "#06080c";
    ctx.lineWidth = 6;
    for (let x = 258; x < 476; x += 18) {
      ctx.beginPath();
      ctx.moveTo(x, 28);
      ctx.lineTo(x + 14, 100);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

export function getAioLcdTexture(accentHex = "#38bdf8"): THREE.CanvasTexture {
  const key = `pc:aio:lcd:v1:${accentHex}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const S = 256;
  const canvas = document.createElement("canvas");
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#05070b";
    ctx.fillRect(0, 0, S, S);

    // Subtle radial dial glow
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 118);
    grad.addColorStop(0, "rgba(56, 189, 248, 0.16)");
    grad.addColorStop(1, "rgba(5, 7, 11, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, S, S);

    // Background track ring
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(128, 128, 96, 0, Math.PI * 2);
    ctx.stroke();

    // Active telemetry arc
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 12;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(128, 128, 96, -Math.PI * 0.75, Math.PI * 0.45);
    ctx.stroke();

    // Crisp temp readout
    ctx.fillStyle = "#f8fafc";
    ctx.font = "700 54px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("42°", 130, 116);

    ctx.fillStyle = "#94a3b8";
    ctx.font = "600 18px monospace";
    ctx.fillText("CPU · AIO", 128, 164);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

export function getSpeakerConeTexture(coneHex = "#d4a63a"): THREE.CanvasTexture {
  const key = `audio:cone:v1:${coneHex}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const S = 256;
  const canvas = document.createElement("canvas");
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#0a0c10";
    ctx.fillRect(0, 0, S, S);
    const surround = ctx.createRadialGradient(128, 128, 86, 128, 128, 126);
    surround.addColorStop(0, "#1c212b");
    surround.addColorStop(0.55, "#2b3240");
    surround.addColorStop(1, "#090b0f");
    ctx.fillStyle = surround;
    ctx.beginPath();
    ctx.arc(128, 128, 125, 0, Math.PI * 2);
    ctx.fill();

    const coneGrad = ctx.createRadialGradient(128, 128, 18, 128, 128, 96);
    coneGrad.addColorStop(0, "#151820");
    coneGrad.addColorStop(0.32, coneHex);
    coneGrad.addColorStop(0.92, coneHex);
    coneGrad.addColorStop(1, "#12151c");
    ctx.fillStyle = coneGrad;
    ctx.beginPath();
    ctx.arc(128, 128, 94, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(128, 128, 92, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = "rgba(0,0,0,0.28)";
    ctx.lineWidth = 2;
    for (let i = -256; i < 512; i += 8) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 256, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i + 256, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
    }
    ctx.restore();

    const capGrad = ctx.createRadialGradient(118, 118, 4, 128, 128, 30);
    capGrad.addColorStop(0, "#3b4354");
    capGrad.addColorStop(0.6, "#141820");
    capGrad.addColorStop(1, "#07090d");
    ctx.fillStyle = capGrad;
    ctx.beginPath();
    ctx.arc(128, 128, 28, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

export function getMicMeshTexture(): THREE.CanvasTexture {
  const key = "audio:mic_mesh:v1";
  const existing = cache.get(key);
  if (existing) return existing;

  const S = 128;
  const canvas = document.createElement("canvas");
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#11151d";
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = "#8a95a8";
    ctx.lineWidth = 2.2;
    for (let i = -S; i < S * 2; i += 8) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + S, S);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i + S, 0);
      ctx.lineTo(i, S);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, tex);
  return tex;
}

export function getAudioMeterTexture(accentHex = "#38bdf8"): THREE.CanvasTexture {
  const key = `audio:meter:v1:${accentHex}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const W = 256;
  const H = 96;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#06090e";
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, W - 4, H - 4);

    const drawBar = (y: number, segsLit: number, label: string) => {
      ctx.fillStyle = "#94a3b8";
      ctx.font = "700 13px monospace";
      ctx.fillText(label, 12, y + 14);
      for (let i = 0; i < 16; i++) {
        const x = 32 + i * 13;
        const lit = i < segsLit;
        const col = i >= 14 ? "#f43f5e" : i >= 11 ? "#f59e0b" : "#22c55e";
        ctx.fillStyle = lit ? col : "#18202c";
        ctx.fillRect(x, y, 9, 16);
      }
    };
    drawBar(18, 12, "L");
    drawBar(44, 10, "R");

    ctx.fillStyle = accentHex;
    ctx.font = "600 12px monospace";
    ctx.fillText("48kHz · 24-BIT · +48V", 14, 82);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

export function getPeiBedTexture(): THREE.CanvasTexture {
  const key = "printer3d:pei_bed:v1";
  const existing = cache.get(key);
  if (existing) return existing;

  const S = 256;
  const canvas = document.createElement("canvas");
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#1d222b";
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = "rgba(226, 232, 240, 0.16)";
    ctx.lineWidth = 1;
    for (let i = 16; i < S; i += 24) {
      ctx.beginPath();
      ctx.moveTo(i, 12);
      ctx.lineTo(i, S - 12);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(12, i);
      ctx.lineTo(S - 12, i);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(245, 158, 11, 0.55)";
    ctx.lineWidth = 2;
    ctx.strokeRect(12, 12, S - 24, S - 24);
    ctx.fillStyle = "rgba(245, 158, 11, 0.72)";
    ctx.font = "700 12px monospace";
    ctx.fillText("PEI · 60°C", 18, S - 18);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}
