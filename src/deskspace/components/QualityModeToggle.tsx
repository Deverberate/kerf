import { type CSSProperties, useState } from "react";
import { Sparkles, Zap } from "lucide-react";

import { cx } from "@/lib/cx";

interface QualityModeToggleProps {
  liteMode: boolean;
  onToggle: () => void;
  variant?: "hero" | "hud";
  className?: string;
}

export function QualityModeToggle({
  liteMode,
  onToggle,
  variant = "hud",
  className,
}: QualityModeToggleProps) {
  const [pulseKey, setPulseKey] = useState(0);

  const handleClick = () => {
    setPulseKey((k) => k + 1);
    onToggle();
  };

  const isHero = variant === "hero";

  return (
    <button
      type="button"
      role="switch"
      aria-checked={liteMode}
      aria-label={liteMode ? "Switch to High Quality mode" : "Switch to Lite mode"}
      title={
        liteMode
          ? "Lite mode active (fast & phone-friendly) — click for High Quality (L)"
          : "High Quality mode active (full lighting & shadows) — click for Lite (L)"
      }
      onClick={handleClick}
      className={cx(
        "group relative grid grid-cols-2 items-center rounded-full border font-mono transition-all duration-300 active:scale-[0.96]",
        isHero
          ? "w-full max-w-[272px] p-1 text-[10.5px] sm:w-auto sm:min-w-[254px]"
          : "shrink-0 p-0.5 text-[10px]",
        liteMode
          ? "border-[#5ec79a]/60 bg-[#091410]/92 shadow-[0_8px_24px_-8px_rgba(94,199,154,0.52),inset_0_1px_0_rgba(255,255,255,0.12)]"
          : "border-[#e58f3c]/50 bg-[#120e09]/92 shadow-[0_8px_24px_-8px_rgba(229,143,60,0.46),inset_0_1px_0_rgba(255,255,255,0.12)]",
        className,
      )}
    >
      {/* Keyed ripple ring on toggle so button stays mounted for smooth capsule glide */}
      {pulseKey > 0 ? (
        <span
          key={pulseKey}
          aria-hidden="true"
          style={
            {
              "--pulse-color": liteMode
                ? "rgb(94 199 154 / 0.62)"
                : "rgb(229 143 60 / 0.62)",
            } as CSSProperties
          }
          className="toggle-pulse pointer-events-none absolute inset-0 rounded-full"
        />
      ) : null}

      {/* Spring-sliding active capsule */}
      <span
        aria-hidden="true"
        className={cx(
          "pointer-events-none absolute rounded-full transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]",
          isHero ? "bottom-1 top-1 left-1 w-[calc(50%-4px)]" : "bottom-0.5 top-0.5 left-0.5 w-[calc(50%-2px)]",
          liteMode
            ? "translate-x-full bg-gradient-to-r from-[#7ae0b5] to-[#5ec79a] shadow-[0_4px_16px_-2px_rgba(94,199,154,0.68)]"
            : "translate-x-0 bg-gradient-to-r from-[#f6b16a] to-[#e58f3c] shadow-[0_4px_16px_-2px_rgba(229,143,60,0.68)]",
        )}
      />

      <span
        className={cx(
          "relative z-10 inline-flex items-center justify-center whitespace-nowrap transition-colors duration-200",
          isHero ? "min-h-[30px] gap-1.5 px-3" : "min-h-[26px] gap-1 px-2.5 sm:min-h-[28px]",
          !liteMode ? "font-semibold text-[#080a0f]" : "text-white/60 group-hover:text-white/85",
        )}
      >
        <Sparkles
          className={cx(
            "shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]",
            isHero ? "size-3" : "size-2.5 sm:size-3",
            !liteMode ? "scale-110 rotate-0" : "scale-90 -rotate-12 opacity-70",
          )}
          aria-hidden="true"
        />
        {isHero ? (
          <span>High Quality</span>
        ) : (
          <>
            <span className="hidden min-[1280px]:inline">High Quality</span>
            <span className="min-[1280px]:hidden">HQ</span>
          </>
        )}
      </span>

      <span
        className={cx(
          "relative z-10 inline-flex items-center justify-center whitespace-nowrap transition-colors duration-200",
          isHero ? "min-h-[30px] gap-1.5 px-3" : "min-h-[26px] gap-1 px-2.5 sm:min-h-[28px]",
          liteMode ? "font-semibold text-[#06140e]" : "text-white/60 group-hover:text-white/85",
        )}
      >
        <Zap
          className={cx(
            "shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]",
            isHero ? "size-3" : "size-2.5 sm:size-3",
            liteMode ? "scale-110 rotate-0 fill-current" : "scale-90 rotate-12 opacity-70",
          )}
          aria-hidden="true"
        />
        <span>Lite</span>
      </span>
    </button>
  );
}
