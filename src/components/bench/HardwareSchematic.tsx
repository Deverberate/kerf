import type { Category } from "@/core/generated/Category";
import { cx } from "@/lib/cx";

/**
 * Lightweight CAD-style vector silhouettes for hardware categories.
 *
 * Adapted selectively from the M3.3 design archive so constrained mobile and
 * desktop devices render crisp technical placeholders with zero image assets
 * or WebGL overhead.
 */
export function HardwareSchematic({
  category,
  className,
  accented = false,
}: {
  category: Category;
  className?: string;
  accented?: boolean;
}) {
  const strokePrimary = accented ? "stroke-accent" : "stroke-ink-faint/80";
  const strokeSecondary = "stroke-ink-muted";

  return (
    <svg
      viewBox="0 0 120 64"
      fill="none"
      aria-hidden="true"
      className={cx("h-full w-full", className)}
    >
      <line
        x1="8"
        y1="32"
        x2="112"
        y2="32"
        className="stroke-line"
        strokeWidth="0.75"
        strokeDasharray="2 3"
      />
      <line
        x1="60"
        y1="6"
        x2="60"
        y2="58"
        className="stroke-line"
        strokeWidth="0.75"
        strokeDasharray="2 3"
      />

      {category === "gpu" ? (
        <g>
          <rect x="16" y="16" width="88" height="30" rx="1" className={strokePrimary} strokeWidth="1.25" />
          <circle cx="34" cy="31" r="9" className={strokeSecondary} strokeWidth="1" />
          <circle cx="60" cy="31" r="9" className={strokeSecondary} strokeWidth="1" />
          <circle cx="86" cy="31" r="9" className={strokeSecondary} strokeWidth="1" />
          <circle cx="34" cy="31" r="2.2" className={strokePrimary} strokeWidth="1" />
          <circle cx="60" cy="31" r="2.2" className={strokePrimary} strokeWidth="1" />
          <circle cx="86" cy="31" r="2.2" className={strokePrimary} strokeWidth="1" />
          <rect x="24" y="46" width="28" height="4" className={strokeSecondary} strokeWidth="1" />
          <line x1="16" y1="10" x2="104" y2="10" className={strokePrimary} strokeWidth="0.9" />
          <line x1="16" y1="7" x2="16" y2="13" className={strokePrimary} strokeWidth="0.9" />
          <line x1="104" y1="7" x2="104" y2="13" className={strokePrimary} strokeWidth="0.9" />
        </g>
      ) : null}

      {category === "cpu" ? (
        <g>
          <rect x="38" y="12" width="44" height="40" rx="1" className={strokePrimary} strokeWidth="1.25" />
          <rect x="46" y="18" width="28" height="28" rx="1" className={strokeSecondary} strokeWidth="1" />
          <path d="M40 48L44 48L40 44Z" className="fill-accent" />
        </g>
      ) : null}

      {category === "motherboard" ? (
        <g>
          <rect x="34" y="8" width="52" height="48" rx="1" className={strokePrimary} strokeWidth="1.25" />
          <rect x="44" y="16" width="18" height="18" className={strokeSecondary} strokeWidth="1" />
          <line x1="68" y1="14" x2="68" y2="36" className={strokeSecondary} strokeWidth="1.5" />
          <line x1="73" y1="14" x2="73" y2="36" className={strokeSecondary} strokeWidth="1.5" />
          <line x1="42" y1="44" x2="76" y2="44" className={strokePrimary} strokeWidth="1.5" />
          <line x1="42" y1="49" x2="66" y2="49" className={strokeSecondary} strokeWidth="1.5" />
        </g>
      ) : null}

      {category === "memory" ? (
        <g>
          <rect x="24" y="18" width="72" height="10" rx="1" className={strokePrimary} strokeWidth="1.2" />
          <rect x="24" y="34" width="72" height="10" rx="1" className={strokeSecondary} strokeWidth="1.1" />
        </g>
      ) : null}

      {category === "cooler" ? (
        <g>
          <rect x="36" y="12" width="48" height="36" rx="1" className={strokePrimary} strokeWidth="1.25" />
          <line x1="42" y1="18" x2="78" y2="18" className={strokeSecondary} strokeWidth="1" />
          <line x1="42" y1="24" x2="78" y2="24" className={strokeSecondary} strokeWidth="1" />
          <line x1="42" y1="30" x2="78" y2="30" className={strokeSecondary} strokeWidth="1" />
          <line x1="42" y1="36" x2="78" y2="36" className={strokeSecondary} strokeWidth="1" />
          <line x1="48" y1="48" x2="48" y2="54" className={strokePrimary} strokeWidth="1.2" />
          <line x1="72" y1="48" x2="72" y2="54" className={strokePrimary} strokeWidth="1.2" />
        </g>
      ) : null}

      {category === "psu" ? (
        <g>
          <rect x="26" y="14" width="68" height="36" rx="1" className={strokePrimary} strokeWidth="1.25" />
          <circle cx="52" cy="32" r="12" className={strokeSecondary} strokeWidth="1" />
          <rect x="74" y="22" width="12" height="8" className={strokeSecondary} strokeWidth="1" />
          <rect x="74" y="34" width="12" height="8" className={strokeSecondary} strokeWidth="1" />
        </g>
      ) : null}

      {category === "case" ? (
        <g>
          <rect x="28" y="8" width="64" height="48" rx="1" className={strokePrimary} strokeWidth="1.25" />
          <rect
            x="34"
            y="14"
            width="40"
            height="34"
            rx="1"
            className={strokeSecondary}
            strokeWidth="1"
            strokeDasharray="2 2"
          />
          <line x1="80" y1="14" x2="80" y2="48" className={strokeSecondary} strokeWidth="1" />
        </g>
      ) : null}
    </svg>
  );
}
