import * as THREE from "three";

const cache = new Map<string, THREE.CanvasTexture>();

export function getWoodGrainTexture(baseHex: string, grainHex: string): THREE.CanvasTexture {
  const key = `wood:${baseHex}:${grainHex}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = grainHex;
    ctx.globalAlpha = 0.4;
    for (let i = 0; i < 160; i++) {
      const y = (i / 160) * 512;
      ctx.lineWidth = 1.2 + (i % 3);
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= 512; x += 32) {
        const wave = Math.sin(x * 0.015 + i * 0.7) * 4.2;
        ctx.lineTo(x, y + wave);
      }
      ctx.stroke();
    }
    // Subtle dark wood pore striations & plank bands
    ctx.globalAlpha = 0.16;
    for (let b = 0; b < 6; b++) {
      ctx.fillStyle = grainHex;
      ctx.fillRect(0, b * 85, 512, 24);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, tex);
  return tex;
}

export function getFabricTexture(): THREE.CanvasTexture {
  const key = "fabric:deskmat";
  const existing = cache.get(key);
  if (existing) return existing;

  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#181c22";
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = "#222730";
    for (let y = 0; y < 128; y += 4) {
      for (let x = 0; x < 128; x += 4) {
        if ((x + y) % 8 === 0) {
          ctx.fillRect(x, y, 2, 2);
        }
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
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

export function getKeyboardTexture(variant: "tkl" | "laptop"): THREE.CanvasTexture {
  const key = `keyboard:${variant}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 384;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#101319";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const rows = variant === "tkl" ? TKL_ROWS : LAPTOP_ROWS;
    const maxUnits = variant === "tkl" ? 18.4 : 15;
    const padX = 16;
    const padY = 14;
    const usableW = canvas.width - padX * 2;
    const usableH = canvas.height - padY * 2;
    const rowH = usableH / rows.length;
    const unitW = usableW / maxUnits;
    const gap = 4;

    rows.forEach((row, rIdx) => {
      let curX = padX;
      const y = padY + rIdx * rowH + gap * 0.5;
      const h = rowH - gap;

      row.forEach((k) => {
        const w = k.u * unitW - gap;
        if (k.label !== "") {
          const isAccent = k.label === "ESC" || k.label === "ENTER";
          ctx.fillStyle = isAccent ? "#b85d19" : "#222731";
          ctx.beginPath();
          ctx.roundRect(curX, y, Math.max(4, w), h, 5);
          ctx.fill();

          ctx.strokeStyle = isAccent ? "#e58f3c" : "#343b48";
          ctx.lineWidth = 1.5;
          ctx.stroke();

          if (k.label !== "SPACE") {
            ctx.fillStyle = "#edf1f5";
            ctx.font = k.label.length > 2 ? "600 11px monospace" : "600 15px sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(k.label, curX + w / 2, y + h / 2 + 1);
          }
        }
        curX += k.u * unitW;
      });
    });
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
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
  const key = `screen:${pattern}:${colorHex}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    if (pattern === "off") {
      ctx.fillStyle = "#07090d";
      ctx.fillRect(0, 0, 512, 320);
    } else if (pattern === "solid") {
      ctx.fillStyle = colorHex;
      ctx.fillRect(0, 0, 512, 320);
    } else if (pattern === "gradient") {
      const grad = ctx.createLinearGradient(0, 0, 512, 320);
      grad.addColorStop(0, "#0b111a");
      grad.addColorStop(0.55, colorHex);
      grad.addColorStop(1, "#090d14");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 320);
    } else if (pattern === "grid") {
      ctx.fillStyle = "#090e15";
      ctx.fillRect(0, 0, 512, 320);
      ctx.strokeStyle = colorHex;
      ctx.globalAlpha = 0.38;
      ctx.lineWidth = 1;
      for (let x = 0; x <= 512; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 320);
        ctx.stroke();
      }
      for (let y = 0; y <= 320; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(512, y);
        ctx.stroke();
      }
    } else if (pattern === "waves") {
      ctx.fillStyle = "#080c12";
      ctx.fillRect(0, 0, 512, 320);
      ctx.strokeStyle = colorHex;
      ctx.lineWidth = 2.5;
      for (let w = 0; w < 6; w++) {
        ctx.globalAlpha = 0.25 + w * 0.1;
        ctx.beginPath();
        for (let x = 0; x <= 512; x += 12) {
          const y = 160 + Math.sin(x * 0.015 + w * 0.7) * (28 + w * 12);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    } else if (pattern === "noise") {
      ctx.fillStyle = colorHex;
      ctx.fillRect(0, 0, 512, 320);
      ctx.fillStyle = "#07090d";
      for (let i = 0; i < 2400; i++) {
        ctx.globalAlpha = (i % 5) * 0.05;
        ctx.fillRect((i * 73) % 512, (i * 137) % 320, 3, 3);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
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
  const key = `rug:v2:${baseHex}:${borderHex}:${accentHex}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle tonal woven fibers
    for (let y = 0; y < 256; y += 4) {
      ctx.fillStyle = y % 8 === 0 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.045)";
      ctx.fillRect(0, y, 256, 2);
    }

    // Muted inner border trim
    ctx.strokeStyle = borderHex;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 6;
    ctx.strokeRect(14, 14, 228, 228);

    // Subtle 15% contrast tonal geometric weave (no bright neon grid)
    ctx.strokeStyle = accentHex;
    ctx.globalAlpha = 0.16;
    ctx.lineWidth = 1.5;
    const step = 64;
    for (let y = 24; y < 224; y += step) {
      for (let x = 24; x < 224; x += step) {
        ctx.beginPath();
        ctx.moveTo(x + 32, y + 6);
        ctx.lineTo(x + 58, y + 32);
        ctx.lineTo(x + 32, y + 58);
        ctx.lineTo(x + 6, y + 32);
        ctx.closePath();
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, tex);
  return tex;
}

export function getArchitecturalWallTexture(baseHex: string): THREE.CanvasTexture {
  const key = `wall:${baseHex}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.55, "#ededed");
    grad.addColorStop(1, "#cfd3da");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Very fine plaster variation so tall walls don't look like flat plastic
    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.04)";
      ctx.fillRect((i * 73) % 256, (i * 137) % 256, 2, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, tex);
  return tex;
}

export function getPegboardTexture(baseHex: string): THREE.CanvasTexture {
  const key = `pegboard:${baseHex}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 192);
    ctx.strokeStyle = "rgba(255,255,255,0.07)";
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 188);

    ctx.fillStyle = "#080a0f";
    for (let y = 18; y < 180; y += 16) {
      for (let x = 18; x < 242; x += 16) {
        ctx.beginPath();
        ctx.arc(x, y, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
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
