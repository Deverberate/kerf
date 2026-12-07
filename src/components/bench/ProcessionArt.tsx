import { useState } from "react";
import type { Component } from "@/core/generated/Component";
import type { Tone } from "@/components/ui";
import { cx } from "@/lib/cx";

const PART_PHOTO_IDS = new Set<string>([
  "case-cm-nr200p",
  "case-lian-li-q58",
  "case-lian-li-a4-h2o",
  "case-lian-li-o11-vision",
  "case-fractal-north",
  "gpu-msi-rtx-4090-suprim-x",
  "gpu-msi-rtx-4070-ti-super-ventus-3x",
  "gpu-nvidia-rtx-4080-super-fe",
  "gpu-asus-proart-rtx-4070-super",
  "gpu-amd-rx-7900-xtx-ref",
  "cpu-amd-ryzen-5-7600",
  "cpu-intel-i5-14600k",
  "cpu-amd-ryzen-7-7800x3d",
  "cpu-intel-i7-14700k",
  "mb-asus-rog-strix-b650e-i",
  "mb-msi-mag-b650-tomahawk",
  "mb-asus-rog-strix-b760-i",
  "mb-msi-mag-z790-tomahawk",
  "cooler-noctua-nh-l9x65",
  "cooler-noctua-nh-u12s",
  "cooler-thermalright-axp90-x47",
  "cooler-noctua-nh-d12l",
  "mem-gskill-trident-z5-32gb",
  "mem-corsair-vengeance-32gb",
  "mem-kingston-fury-beast-rgb-32gb",
  "psu-corsair-sf750",
  "psu-corsair-rm1000x",
  "psu-corsair-sf1000",
  "psu-msi-mag-a850gl",
]);

const TONE_HEX: Record<Tone, string> = {
  pass: "#5ec79a",
  warn: "#e0b354",
  fail: "#eb7366",
  unknown: "#8ca8c7",
  neutral: "#93a4b5",
};

function specValue(part: Component, key: string): number | null {
  const entries = part.specs[key];
  if (!entries || entries.length === 0) return null;
  for (const entry of entries) {
    if (entry.value != null && Number.isFinite(entry.value)) return entry.value;
  }
  return null;
}

function gpuSpanPx(lengthMm: number | null): number {
  if (lengthMm == null) return 236;
  const normalised = (lengthMm - 190) / 180;
  return 206 + Math.min(Math.max(normalised, 0), 1) * 88;
}

function FanWheel({
  cx: centerX,
  cy: centerY,
  r,
  gradientId,
  blades,
}: {
  cx: number;
  cy: number;
  r: number;
  gradientId: string;
  blades: number;
}) {
  return (
    <g>
      <circle cx={centerX} cy={centerY} r={r} fill={`url(#${gradientId})`} />
      <circle
        cx={centerX}
        cy={centerY}
        r={r}
        fill="none"
        stroke="rgb(255 255 255 / 0.12)"
        strokeWidth="0.9"
      />
      {Array.from({ length: blades }, (_, index) => (
        <ellipse
          key={index}
          cx={centerX}
          cy={centerY - r * 0.46}
          rx={r * 0.2}
          ry={r * 0.39}
          fill="rgb(255 255 255 / 0.055)"
          transform={`rotate(${(360 / blades) * index} ${centerX} ${centerY})`}
        />
      ))}
      {Array.from({ length: blades }, (_, index) => (
        <line
          key={`edge-${index}`}
          x1={centerX}
          y1={centerY}
          x2={centerX}
          y2={centerY - r * 0.85}
          stroke="rgb(255 255 255 / 0.075)"
          strokeWidth="0.7"
          transform={`rotate(${(360 / blades) * index + 12} ${centerX} ${centerY})`}
        />
      ))}
      <circle
        cx={centerX}
        cy={centerY}
        r={r * 0.27}
        fill="#0b0e12"
        stroke="rgb(255 255 255 / 0.14)"
        strokeWidth="0.9"
      />
      <circle cx={centerX} cy={centerY} r={r * 0.1} fill="rgb(255 255 255 / 0.06)" />
    </g>
  );
}

/**
 * Hardware artwork for all seven PC bays.
 *
 * Renders extracted transparent WebP product cutouts when available for the
 * audited catalog part, falling back cleanly to illustrative SVG geometry.
 */
export function ProcessionArt({
  part,
  tone,
  accented = false,
  idPrefix,
  className,
}: {
  part: Component;
  tone: Tone;
  accented?: boolean;
  idPrefix: string;
  className?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  if (PART_PHOTO_IDS.has(part.id) && !imgFailed) {
    return (
      <img
        src={`/parts/${part.id}.webp`}
        alt=""
        aria-hidden="true"
        draggable={false}
        decoding="async"
        onError={() => setImgFailed(true)}
        className={cx("h-full w-full select-none object-contain", className)}
      />
    );
  }

  const accentHex = accented ? "#e58f3c" : TONE_HEX[tone];
  const safeId = idPrefix.replace(/[^a-zA-Z0-9_-]/g, "_");
  const bodyGrad = `${safeId}-body`;
  const plateGrad = `${safeId}-plate`;
  const accentGrad = `${safeId}-accent`;
  const fanGrad = `${safeId}-fan`;

  return (
    <svg
      viewBox="0 0 340 132"
      className={cx("h-full w-full select-none", className)}
      aria-hidden="true"
      fill="none"
    >
      <defs>
        <linearGradient id={bodyGrad} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2c333c" />
          <stop offset="0.38" stopColor="#1d232b" />
          <stop offset="0.74" stopColor="#141920" />
          <stop offset="1" stopColor="#0c1015" />
        </linearGradient>
        <linearGradient id={plateGrad} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#252c35" />
          <stop offset="1" stopColor="#12161c" />
        </linearGradient>
        <linearGradient id={accentGrad} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={accentHex} stopOpacity="0.06" />
          <stop offset="0.44" stopColor={accentHex} stopOpacity="0.9" />
          <stop offset="0.76" stopColor={accentHex} stopOpacity="0.32" />
          <stop offset="1" stopColor={accentHex} stopOpacity="0.04" />
        </linearGradient>
        <radialGradient id={fanGrad} cx="0.42" cy="0.34" r="0.72">
          <stop offset="0" stopColor="#3a424d" />
          <stop offset="0.62" stopColor="#1b2028" />
          <stop offset="1" stopColor="#0c0f14" />
        </radialGradient>
      </defs>

      {renderCategoryProfile(part, accentHex, bodyGrad, plateGrad, accentGrad, fanGrad)}
    </svg>
  );
}

function renderCategoryProfile(
  part: Component,
  accentHex: string,
  bodyGrad: string,
  plateGrad: string,
  accentGrad: string,
  fanGrad: string,
) {
  switch (part.category) {
    case "gpu": {
      const lengthMm = specValue(part, "length_mm");
      const span = gpuSpanPx(lengthMm);
      const left = 170 - span / 2;
      const right = left + span;
      const top = 34;
      const bottom = 94;

      if (lengthMm == null) {
        return (
          <g>
            <rect
              x={left}
              y={top}
              width={span}
              height={bottom - top}
              stroke="rgb(255 255 255 / 0.2)"
              strokeWidth="1.1"
              strokeDasharray="5 4"
            />
            <circle
              cx={left + span / 2}
              cy={(top + bottom) / 2}
              r="11"
              stroke="rgb(255 255 255 / 0.22)"
              strokeWidth="1"
              strokeDasharray="3 3"
            />
            <text
              x="170"
              y="114"
              textAnchor="middle"
              fill="rgb(255 255 255 / 0.42)"
              fontFamily="var(--font-mono)"
              fontSize="8.5"
              letterSpacing="1.5"
            >
              UNPUBLISHED ENVELOPE
            </text>
          </g>
        );
      }

      const isTriple = lengthMm >= 290;
      const fanRadius = isTriple ? 20 : 22;
      const centers = isTriple
        ? [left + span * 0.23, left + span * 0.5, left + span * 0.77]
        : [left + span * 0.34, left + span * 0.68];

      return (
        <g>
          <ellipse cx="170" cy="110" rx={span * 0.54} ry="6.5" fill="rgb(0 0 0 / 0.56)" />
          <path
            d={`M${left + 10} ${top - 8} H${right - 16} L${right - 3} ${top + 2} H${left + 10} Z`}
            fill="#11161c"
            stroke="rgb(255 255 255 / 0.09)"
            strokeWidth="0.8"
          />
          <path
            d={`M${left} ${top} H${right - 14} L${right} ${top + 13} V${bottom} H${left} Z`}
            fill={`url(#${bodyGrad})`}
            stroke="rgb(255 255 255 / 0.14)"
            strokeWidth="1"
          />
          <rect x={left + 2} y={top + 1.5} width={span - 18} height="1.6" fill={`url(#${accentGrad})`} />
          {Array.from({ length: 8 }, (_, i) => (
            <line
              key={`fin-${i}`}
              x1={left + 7 + i * 3.2}
              y1={top + 8}
              x2={left + 7 + i * 3.2}
              y2={bottom - 5}
              stroke="rgb(255 255 255 / 0.045)"
              strokeWidth="1"
            />
          ))}
          {centers.map((cxPos, idx) => (
            <FanWheel
              key={`gpu-fan-${idx}`}
              cx={cxPos}
              cy={(top + bottom) / 2 + 1}
              r={fanRadius}
              gradientId={fanGrad}
              blades={7}
            />
          ))}
          <rect
            x={left + span * 0.42}
            y={top - 5}
            width="20"
            height="5"
            fill="#0a0d11"
            stroke="rgb(255 255 255 / 0.18)"
            strokeWidth="0.8"
          />
          <rect
            x={left - 8}
            y={top + 4}
            width="8"
            height={bottom - top - 8}
            fill="#151a20"
            stroke="rgb(255 255 255 / 0.14)"
            strokeWidth="0.9"
          />
          <rect x={left + 4} y={bottom - 8} width="24" height="2" fill={accentHex} opacity="0.6" />
        </g>
      );
    }

    case "cooler": {
      const heightMm = specValue(part, "height_mm");
      const isLowProfile = heightMm != null && heightMm <= 105;

      if (isLowProfile) {
        return (
          <g>
            <ellipse cx="170" cy="109" rx="78" ry="6" fill="rgb(0 0 0 / 0.54)" />
            <rect
              x="98"
              y="34"
              width="144"
              height="56"
              rx="2"
              fill={`url(#${bodyGrad})`}
              stroke="rgb(255 255 255 / 0.14)"
              strokeWidth="1"
            />
            {Array.from({ length: 12 }, (_, i) => (
              <line
                key={`lp-fin-${i}`}
                x1={104 + i * 11.5}
                y1="38"
                x2={104 + i * 11.5}
                y2="86"
                stroke="rgb(255 255 255 / 0.06)"
                strokeWidth="1.2"
              />
            ))}
            <FanWheel cx={170} cy={62} r={24} gradientId={fanGrad} blades={9} />
            <rect x="118" y="90" width="104" height="8" fill="#12171e" stroke="rgb(255 255 255 / 0.12)" strokeWidth="0.8" />
            <rect x="100" y="35.5" width="140" height="1.5" fill={`url(#${accentGrad})`} />
          </g>
        );
      }

      return (
        <g>
          <ellipse cx="170" cy="112" rx="74" ry="6" fill="rgb(0 0 0 / 0.56)" />
          {/* Tower fin stack */}
          <rect
            x="118"
            y="22"
            width="104"
            height="68"
            rx="1.5"
            fill={`url(#${bodyGrad})`}
            stroke="rgb(255 255 255 / 0.14)"
            strokeWidth="1"
          />
          {Array.from({ length: 9 }, (_, i) => (
            <line
              key={`fin-${i}`}
              x1="122"
              y1={28 + i * 7}
              x2="218"
              y2={28 + i * 7}
              stroke="rgb(255 255 255 / 0.09)"
              strokeWidth="0.9"
            />
          ))}
          {/* Heatpipe caps on top */}
          {[136, 152, 168, 184, 200].map((hx) => (
            <circle
              key={hx}
              cx={hx}
              cy="22"
              r="3.2"
              fill="#b87344"
              stroke="rgb(255 255 255 / 0.25)"
              strokeWidth="0.6"
            />
          ))}
          {/* Side mounted axial fan */}
          <rect
            x="100"
            y="26"
            width="18"
            height="60"
            rx="1"
            fill={`url(#${plateGrad})`}
            stroke="rgb(255 255 255 / 0.16)"
            strokeWidth="0.9"
          />
          <rect x="100" y="27" width="18" height="2" fill={accentHex} opacity="0.7" />
          {/* Coldplate + copper heatpipes descending */}
          <path d="M142 90 L152 100 H188 L198 90" stroke="#b87344" strokeWidth="2.2" />
          <rect x="148" y="98" width="44" height="6" fill="#20262e" stroke="rgb(255 255 255 / 0.16)" strokeWidth="0.8" />
        </g>
      );
    }

    case "psu": {
      const lengthMm = specValue(part, "length_mm");
      const widthPx = lengthMm != null && lengthMm >= 120 ? 156 : 134;
      const left = 170 - widthPx / 2;

      return (
        <g>
          <ellipse cx="170" cy="111" rx={widthPx * 0.56} ry="6" fill="rgb(0 0 0 / 0.56)" />
          <path
            d={`M${left} 30 H${left + widthPx - 12} L${left + widthPx} 42 V94 H${left} Z`}
            fill={`url(#${bodyGrad})`}
            stroke="rgb(255 255 255 / 0.14)"
            strokeWidth="1"
          />
          <rect x={left + 2} y="31.5" width={widthPx - 16} height="1.6" fill={`url(#${accentGrad})`} />
          <FanWheel cx={left + widthPx * 0.36} cy={63} r={22} gradientId={fanGrad} blades={9} />
          {/* Modular header bank */}
          <rect
            x={left + widthPx * 0.65}
            y="40"
            width={widthPx * 0.27}
            height="44"
            rx="1"
            fill="#0b0e13"
            stroke="rgb(255 255 255 / 0.12)"
            strokeWidth="0.8"
          />
          {[46, 56, 66, 76].map((yPos) => (
            <rect
              key={yPos}
              x={left + widthPx * 0.69}
              y={yPos}
              width={widthPx * 0.19}
              height="6"
              fill="#171d25"
              stroke="rgb(255 255 255 / 0.14)"
              strokeWidth="0.6"
            />
          ))}
          <rect x={left + 6} y="86" width="22" height="2" fill={accentHex} opacity="0.6" />
        </g>
      );
    }

    case "case": {
      const hasVerticalRiser = part.attrs.layout?.includes("sandwich") || part.id.includes("q58") || part.id.includes("a4");
      return (
        <g>
          <ellipse cx="170" cy="114" rx="92" ry="6.5" fill="rgb(0 0 0 / 0.58)" />
          {/* Main chassis frame */}
          <path
            d="M84 22 H244 L256 34 V102 H84 Z"
            fill={`url(#${bodyGrad})`}
            stroke="rgb(255 255 255 / 0.15)"
            strokeWidth="1"
          />
          <rect x="86" y="23.5" width="154" height="1.6" fill={`url(#${accentGrad})`} />
          {/* Internal mesh / cutaway bay */}
          <rect
            x="96"
            y="34"
            width="112"
            height="58"
            fill="#0d1117"
            stroke="rgb(255 255 255 / 0.11)"
            strokeWidth="0.8"
            strokeDasharray={hasVerticalRiser ? "3 2" : undefined}
          />
          {/* Ventilation louvers */}
          {Array.from({ length: 6 }, (_, i) => (
            <line
              key={`vent-${i}`}
              x1="104"
              y1={42 + i * 8}
              x2="198"
              y2={42 + i * 8}
              stroke="rgb(255 255 255 / 0.06)"
              strokeWidth="1"
            />
          ))}
          {/* Front I/O strip */}
          <rect x="220" y="34" width="24" height="58" fill={`url(#${plateGrad})`} stroke="rgb(255 255 255 / 0.1)" strokeWidth="0.8" />
          <circle cx="232" cy="46" r="3" stroke={accentHex} strokeWidth="1" />
          <rect x="228" y="56" width="8" height="16" fill="#0b0e12" stroke="rgb(255 255 255 / 0.15)" strokeWidth="0.7" />
          {/* Chassis feet */}
          <rect x="92" y="102" width="18" height="4" fill="#181e25" />
          <rect x="230" y="102" width="18" height="4" fill="#181e25" />
        </g>
      );
    }

    case "motherboard": {
      const isItx = (part.attrs.form_factor ?? "").toLowerCase().includes("mini-itx");
      const boardWidth = isItx ? 104 : 132;
      const left = 170 - boardWidth / 2;

      return (
        <g>
          <ellipse cx="170" cy="112" rx={boardWidth * 0.55} ry="6" fill="rgb(0 0 0 / 0.56)" />
          <path
            d={`M${left} 18 H${left + boardWidth - 10} L${left + boardWidth} 28 V102 H${left} Z`}
            fill={`url(#${bodyGrad})`}
            stroke="rgb(255 255 255 / 0.15)"
            strokeWidth="1"
          />
          <rect x={left + 2} y="19.5" width={boardWidth - 14} height="1.5" fill={`url(#${accentGrad})`} />
          {/* Rear I/O / VRM armor shroud */}
          <rect x={left + 6} y="26" width="18" height="48" fill={`url(#${plateGrad})`} stroke="rgb(255 255 255 / 0.14)" strokeWidth="0.8" />
          {/* CPU Socket retention plate */}
          <rect x={left + 34} y="30" width="32" height="32" rx="1" fill="#12171e" stroke="rgb(255 255 255 / 0.18)" strokeWidth="0.9" />
          <rect x={left + 40} y="36" width="20" height="20" fill="#0b0e12" stroke={accentHex} strokeOpacity="0.45" strokeWidth="0.8" />
          {/* DIMM slots */}
          <line x1={left + 78} y1="28" x2={left + 78} y2="66" stroke="rgb(255 255 255 / 0.2)" strokeWidth="2.4" />
          <line x1={left + 85} y1="28" x2={left + 85} y2="66" stroke="rgb(255 255 255 / 0.14)" strokeWidth="2.4" />
          {/* Reinforced PCIe x16 slot */}
          <rect x={left + 20} y="82" width={boardWidth - 36} height="6" fill="#232a33" stroke={accentHex} strokeOpacity="0.65" strokeWidth="0.9" />
          <rect x={left + 24} y="70" width="44" height="7" fill="#171d24" stroke="rgb(255 255 255 / 0.12)" strokeWidth="0.7" />
        </g>
      );
    }

    case "cpu": {
      return (
        <g>
          <ellipse cx="170" cy="112" rx="64" ry="6" fill="rgb(0 0 0 / 0.56)" />
          {/* Green-slate substrate PCB */}
          <rect
            x="122"
            y="22"
            width="96"
            height="80"
            rx="2"
            fill="#142322"
            stroke="rgb(255 255 255 / 0.18)"
            strokeWidth="1"
          />
          {/* Machined nickel IHS heatspreader */}
          <path
            d="M134 30 H206 V94 H134 Z"
            fill={`url(#${plateGrad})`}
            stroke="rgb(255 255 255 / 0.2)"
            strokeWidth="1"
          />
          <rect x="136" y="31.5" width="68" height="1.6" fill={`url(#${accentGrad})`} />
          <rect x="148" y="42" width="44" height="38" rx="1" fill="#181f27" stroke="rgb(255 255 255 / 0.1)" strokeWidth="0.8" />
          {/* Pin 1 orientation index */}
          <path d="M126 98 L136 98 L126 88 Z" fill={accentHex} />
        </g>
      );
    }

    case "memory": {
      return (
        <g>
          <ellipse cx="170" cy="109" rx="108" ry="6" fill="rgb(0 0 0 / 0.55)" />
          {/* Rear DIMM module */}
          <path
            d="M78 34 H264 L272 42 V64 H78 Z"
            fill="#161b22"
            stroke="rgb(255 255 255 / 0.12)"
            strokeWidth="0.9"
          />
          <rect x="86" y="64" width="176" height="4" fill="#c9a24d" opacity="0.6" />
          {/* Front foreground DIMM module */}
          <path
            d="M66 52 H256 L264 60 V86 H66 Z"
            fill={`url(#${bodyGrad})`}
            stroke="rgb(255 255 255 / 0.16)"
            strokeWidth="1"
          />
          <rect x="68" y="53.5" width="186" height="1.8" fill={`url(#${accentGrad})`} />
          <rect x="74" y="86" width="182" height="4.5" fill="#c9a24d" opacity="0.8" />
          {[96, 130, 164, 198].map((xPos) => (
            <line key={xPos} x1={xPos} y1="62" x2={xPos + 10} y2="78" stroke="rgb(255 255 255 / 0.08)" strokeWidth="1.2" />
          ))}
        </g>
      );
    }
  }
}
