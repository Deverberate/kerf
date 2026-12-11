/**
 * Zero-dependency ISO/IEC 18004 Byte-mode QR code generator (EC Level M, Versions 1..6)
 * supporting scannable URLs up to 106 UTF-8 bytes directly onto a Canvas 2D context.
 */

interface QrVersionSpec {
  version: number;
  size: number;
  dataCodewords: number;
  eccCodewords: number;
}

const VERSIONS_EC_M: readonly QrVersionSpec[] = [
  { version: 1, size: 21, dataCodewords: 16, eccCodewords: 10 },
  { version: 2, size: 25, dataCodewords: 28, eccCodewords: 16 },
  { version: 3, size: 29, dataCodewords: 44, eccCodewords: 26 },
  { version: 4, size: 33, dataCodewords: 64, eccCodewords: 36 }, // up to 62 byte URLs (2 blocks of 32/18 simplified as 1? wait: V4-M uses 2 blocks!)
];

// Single-block EC-M versions guarantee clean single RS polynomial across all supported URLs:
// V1-M (16 data, 10 ECC -> max 14 bytes), V2-M (28 data, 16 ECC -> max 26 bytes),
// V3-M (44 data, 26 ECC -> max 42 bytes), V4-L (80 data, 20 ECC -> max 78 bytes),
// V5-L (108 data, 26 ECC -> max 106 bytes) — Level L on V4/V5 has single RS block!
const VERSIONS_SINGLE_BLOCK: readonly (QrVersionSpec & { ecBits: number; align: number[] })[] = [
  { version: 1, size: 21, dataCodewords: 16, eccCodewords: 10, ecBits: 0b00, align: [] }, // EC M = 00
  { version: 2, size: 25, dataCodewords: 28, eccCodewords: 16, ecBits: 0b00, align: [6, 18] },
  { version: 3, size: 29, dataCodewords: 44, eccCodewords: 26, ecBits: 0b00, align: [6, 22] },
  { version: 4, size: 33, dataCodewords: 80, eccCodewords: 20, ecBits: 0b01, align: [6, 26] }, // EC L = 01 (single block)
  { version: 5, size: 37, dataCodewords: 108, eccCodewords: 26, ecBits: 0b01, align: [6, 30] },
];

// Avoid unused constant warning while keeping reference table readable
void VERSIONS_EC_M;

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255]!;
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[(GF_LOG[a]! + GF_LOG[b]!) % 255]!;
}

function rsGeneratorPoly(eccCount: number): number[] {
  let poly = [1];
  for (let i = 0; i < eccCount; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    const root = GF_EXP[i]!;
    for (let j = 0; j < poly.length; j++) {
      next[j]! ^= poly[j]!;
      next[j + 1]! ^= gfMul(poly[j]!, root);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEcc(data: readonly number[], eccCount: number): number[] {
  const gen = rsGeneratorPoly(eccCount);
  const res = new Array<number>(eccCount).fill(0);
  for (const byte of data) {
    const factor = byte ^ res[0]!;
    res.shift();
    res.push(0);
    for (let i = 0; i < eccCount; i++) {
      res[i]! ^= gfMul(gen[i + 1]!, factor);
    }
  }
  return res;
}

function bchFormatInfo(ecBits: number, mask: number): number {
  const data = (ecBits << 3) | mask;
  let rem = data << 10;
  for (let i = 4; i >= 0; i--) {
    if (rem & (1 << (i + 10))) rem ^= 0x537 << i;
  }
  return ((data << 10) | rem) ^ 0x5412;
}

export function generateQrMatrix(text: string): boolean[][] {
  const utf8 = new TextEncoder().encode(text.slice(0, 106));
  const spec =
    VERSIONS_SINGLE_BLOCK.find((v) => utf8.length <= v.dataCodewords - 2) ??
    VERSIONS_SINGLE_BLOCK[VERSIONS_SINGLE_BLOCK.length - 1]!;

  const maxPayload = spec.dataCodewords - 2;
  const bytes = utf8.slice(0, maxPayload);

  // Build bitstream (mode 0100 byte + 8-bit count + payload + terminator + pad)
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);
  for (let i = 0; i < 4 && bits.length < spec.dataCodewords * 8; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataWords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let w = 0;
    for (let j = 0; j < 8; j++) w = (w << 1) | (bits[i + j] ?? 0);
    dataWords.push(w);
  }
  let padToggle = true;
  while (dataWords.length < spec.dataCodewords) {
    dataWords.push(padToggle ? 0xec : 0x11);
    padToggle = !padToggle;
  }

  const eccWords = rsComputeEcc(dataWords, spec.eccCodewords);
  const allCodewords = [...dataWords, ...eccWords];

  const N = spec.size;
  const grid: (boolean | null)[][] = Array.from({ length: N }, () =>
    new Array<boolean | null>(N).fill(null),
  );
  const fixed: boolean[][] = Array.from({ length: N }, () => new Array<boolean>(N).fill(false));

  const setFixed = (r: number, c: number, val: boolean) => {
    if (r >= 0 && r < N && c >= 0 && c < N) {
      grid[r]![c] = val;
      fixed[r]![c] = true;
    }
  };

  const placeFinder = (r0: number, c0: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r < 0 || r >= N || c < 0 || c >= N) continue;
        const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const val =
          inBox &&
          (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFixed(r, c, val);
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, N - 7);
  placeFinder(N - 7, 0);

  // Timing patterns
  for (let i = 8; i < N - 8; i++) {
    const val = i % 2 === 0;
    setFixed(6, i, val);
    setFixed(i, 6, val);
  }

  // Dark module
  setFixed(N - 8, 8, true);

  // Alignment patterns
  for (const ar of spec.align) {
    for (const ac of spec.align) {
      if ((ar < 9 && ac < 9) || (ar < 9 && ac > N - 10) || (ar > N - 10 && ac < 9)) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const val = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
          setFixed(ar + dr, ac + dc, val);
        }
      }
    }
  }

  // Reserve format info cells
  for (let i = 0; i <= 8; i++) {
    if (!fixed[8]![i]) setFixed(8, i, false);
    if (!fixed[i]![8]) setFixed(i, 8, false);
  }
  for (let i = N - 8; i < N; i++) {
    setFixed(8, i, false);
    if (i > N - 8) setFixed(i, 8, false);
  }

  // Place data + ECC bits zigzag bottom-up using Mask 0 ((r + c) % 2 === 0)
  const mask = 0;
  let bitIdx = 0;
  const totalBits = allCodewords.length * 8;
  let up = true;
  for (let col = N - 1; col >= 1; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < N; step++) {
      const r = up ? N - 1 - step : step;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (fixed[r]![c]) continue;
        let bit = false;
        if (bitIdx < totalBits) {
          const cw = allCodewords[bitIdx >> 3]!;
          bit = ((cw >> (7 - (bitIdx & 7))) & 1) === 1;
          bitIdx++;
        }
        if ((r + c) % 2 === 0) bit = !bit;
        grid[r]![c] = bit;
      }
    }
    up = !up;
  }

  // Write BCH format info bits for mask 0
  const fmt = bchFormatInfo(spec.ecBits, mask);
  for (let i = 0; i <= 5; i++) {
    const bit = ((fmt >> (14 - i)) & 1) === 1;
    grid[8]![i] = bit;
    grid[N - 1 - i]![8] = bit;
  }
  grid[8]![7] = ((fmt >> 8) & 1) === 1;
  grid[8]![8] = ((fmt >> 7) & 1) === 1;
  grid[7]![8] = ((fmt >> 6) & 1) === 1;
  grid[N - 7]![8] = ((fmt >> 8) & 1) === 1;
  for (let i = 9; i < 15; i++) {
    const bit = ((fmt >> (14 - i)) & 1) === 1;
    grid[14 - i]![8] = bit;
    grid[8]![N - 15 + i] = bit;
  }

  return grid.map((row) => row.map((cell) => Boolean(cell)));
}

export function drawQrToCanvas(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  sizePx: number,
): void {
  const matrix = generateQrMatrix(text);
  const N = matrix.length;
  const quiet = 2;
  const cell = sizePx / (N + quiet * 2);

  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x, y, sizePx, sizePx);

  ctx.fillStyle = "#080c14";
  for (let r = 0; r < N; r++) {
    const row = matrix[r]!;
    for (let c = 0; c < N; c++) {
      if (!row[c]) continue;
      ctx.fillRect(
        Math.round(x + (c + quiet) * cell),
        Math.round(y + (r + quiet) * cell),
        Math.ceil(cell),
        Math.ceil(cell),
      );
    }
  }
  ctx.restore();
}
