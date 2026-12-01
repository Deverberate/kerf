import { ExternalLink, ShieldAlert, Wrench, X } from "lucide-react";

import { Chip, InsetFrame, SectionHead, StatusIcon } from "@/components/ui";
import { cx } from "@/lib/cx";

import {
  NR200P_SPECS,
  getActiveCoolerLimit,
  type AnchorId,
  type GpuOrientation,
  type SidePanelMode,
  type SpecimenCard,
  type WhySectionId,
} from "./benchSpecimens";

interface WhyEvidenceDrawerProps {
  open: boolean;
  onClose: () => void;
  activeSection: WhySectionId;
  onSelectSection: (section: WhySectionId) => void;
  activeAnchor: AnchorId | null;
  panelMode: SidePanelMode;
  gpuOrientation: GpuOrientation;
  inspectedSpecimen: SpecimenCard;
}

const SECTION_TABS: readonly { id: WhySectionId; label: string }[] = [
  { id: "spatial", label: "Spatial" },
  { id: "logical", label: "Logical / Elec" },
  { id: "fixes", label: "Fixes" },
  { id: "provenance", label: "Provenance" },
];

/**
 * Surface D: Anchored WHY Evidence Drawer.
 *
 * Responsive geometry per docs/M3-3-BENCH-DESIGN.md:
 * - Desktop (`>= 1280px`, xl): Docked 360px right rail inside the persistent bench.
 * - Tablet (`640px – 1279px`): Right slide-over drawer (`max-w-[360px]`) without
 *   unmounting the bench viewport.
 * - Mobile (`< 640px`): Bottom sheet (`h-[72dvh]`) with sticky close affordance
 *   and single internal vertical scroll.
 *
 * Every numeric comparison shown inside the M3.4 shell uses explicit
 * published-spec / provisional labels (no engine verdicts or collision math
 * invented in TypeScript).
 */
export function WhyEvidenceDrawer({
  open,
  onClose,
  activeSection,
  onSelectSection,
  activeAnchor,
  panelMode,
  gpuOrientation,
  inspectedSpecimen,
}: WhyEvidenceDrawerProps) {
  const coolerLimit = getActiveCoolerLimit(panelMode, gpuOrientation);
  const isVertical = gpuOrientation === "vertical";

  return (
    <>
      {/* Solid scrim on tablet/mobile when drawer or bottom sheet is open (no backdrop-filter) */}
      {open ? (
        <div
          className="fixed inset-0 z-30 bg-carbon-950/80 xl:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      ) : null}

      <aside
        aria-label="Anchored WHY Evidence Drawer"
        className={cx(
          "flex flex-col bg-surface-panel",
          // Desktop docked 360px rail
          "xl:static xl:z-auto xl:flex xl:w-[360px] xl:shrink-0 xl:border-l xl:border-line",
          // Responsive overlay modes below 1280px
          open
            ? "fixed inset-x-0 bottom-0 z-40 h-[72dvh] max-h-[76dvh] rounded-t-[2px] border-t-2 border-accent-border sm:inset-x-auto sm:inset-y-0 sm:right-0 sm:h-auto sm:max-h-none sm:w-full sm:max-w-[360px] sm:rounded-none sm:border-l sm:border-t-0"
            : "hidden xl:flex",
        )}
      >
        {/* Sticky Drawer Header */}
        <div className="shrink-0 border-b border-line bg-surface-recessed">
          {/* Mobile bottom-sheet visual grip bar */}
          <div className="flex justify-center pt-2 sm:hidden" aria-hidden="true">
            <span className="h-1 w-10 rounded-[1px] bg-line-strong" />
          </div>

          <div className="flex items-center justify-between gap-2 px-4 py-2.5">
            <div className="min-w-0">
              <p className="label-drafting text-accent">Anchored WHY Drawer</p>
              <p className="mt-0.5 truncate font-mono text-[11px] text-ink">
                {inspectedSpecimen.brand} {inspectedSpecimen.model}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close WHY evidence drawer"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[2px] border border-line bg-surface-panel text-ink-dim hover:border-line-strong hover:text-ink xl:hidden"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>

          {/* Section Quick-Jump Pills */}
          <div className="flex flex-wrap gap-1 border-t border-line px-3 py-2">
            {SECTION_TABS.map((tab) => {
              const active =
                activeSection === tab.id ||
                (tab.id === "logical" && activeSection === "electrical");
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectSection(tab.id)}
                  aria-pressed={active}
                  className={cx(
                    "min-h-[36px] rounded-[2px] border px-2 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors xl:min-h-[28px]",
                    active
                      ? "border-accent-border bg-accent-surface text-accent"
                      : "border-line bg-surface-panel text-ink-faint hover:text-ink-dim",
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Evidence Receipt Stack */}
        <div className="min-h-0 flex-1 divide-y divide-line overflow-y-auto overscroll-contain">
          {/* 01 VERDICT SHELL */}
          <section aria-labelledby="why-verdict-heading" className="border-l-2 border-l-unknown p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="label-drafting num-tech text-accent">01 · Verdict Shell</span>
              <Chip tone="unknown" showIcon>
                Shell · M3.4
              </Chip>
            </div>

            <h2 id="why-verdict-heading" className="mt-2.5 text-base font-semibold tracking-tight text-ink">
              Provisional Shell (No Verdict Computed)
            </h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-ink-dim">
              Final compatibility verdicts and deltas will be evaluated exclusively by Rust (
              <span className="font-mono text-ink">rigfit-core</span> WASM) in M4 after catalog
              auditing.
            </p>
            {activeAnchor ? (
              <p className="mt-2 font-mono text-[10px] text-accent">
                Focused anchor: {activeAnchor}
              </p>
            ) : null}
          </section>

          {/* 02 SPATIAL EVIDENCE PLACEHOLDER */}
          <section
            aria-labelledby="why-spatial-heading"
            className={cx("p-4", activeSection === "spatial" && "bg-surface-recessed/35")}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="label-drafting num-tech text-accent">02 · Spatial Evidence</span>
              <Chip tone="warn">Spatial · Placeholder</Chip>
            </div>

            <h3 id="why-spatial-heading" className="mt-2 text-sm font-medium text-ink">
              NR200P Documented Envelope vs Provisional GPU
            </h3>

            {/* Active context-dependent cooler limit card */}
            <InsetFrame className="mt-3 p-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="label-spec text-ink-dim">Active Cooler Limit</span>
                <span className="num-tech font-mono text-sm font-medium text-accent">
                  {coolerLimit.mm} mm
                </span>
              </div>
              <p className="mt-1 font-mono text-[10px] text-ink-faint">{coolerLimit.label}</p>
            </InsetFrame>

            {/* Provisional Published Spec Comparison Diagram Placeholder */}
            <figure className="mt-3 rounded-[2px] border border-dashed border-warn-border bg-surface-recessed/60 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="label-drafting text-warn">Measurement Placeholder</span>
                <span className="label-drafting text-ink-faint">Pending M4 audit</span>
              </div>

              <svg
                viewBox="0 0 300 84"
                className="mt-2.5 h-auto w-full"
                role="img"
                aria-label="Provisional published spec comparison diagram placeholder for NR200P 330 mm GFX L and RTX 4090 336 mm body"
              >
                <line x1="16" y1="62" x2="284" y2="62" className="stroke-ink-muted" strokeWidth="1" />
                {/* Case GFX L Bar */}
                <rect x="16" y="16" width="220" height="14" className="fill-carbon-700 stroke-accent" strokeWidth="1" />
                <text x="18" y="12" className="fill-accent font-mono" fontSize="9.5">
                  NR200P GFX L: 330 mm (incl. conn.)
                </text>

                {/* Card Body Bar */}
                <rect x="16" y="36" width="234" height="14" className="fill-carbon-800 stroke-warn" strokeWidth="1" strokeDasharray="3 2" />
                <text x="18" y="75" className="fill-ink-dim font-mono" fontSize="9.5">
                  SUPRIM X Body: 336 mm (provisional)
                </text>
              </svg>

              <figcaption className="mt-2 border-t border-line pt-2 font-mono text-[10px] leading-relaxed text-ink-faint">
                Published body vs connector-inclusive GFX L (`330 × 156 × 60 mm`) requires M4 datum
                verification. Tight-fit disclaimers use rule-specific Rust policies (retained M1/M2
                Q58 <span className="text-ink">2.0 mm</span> case), not a universal 5 mm cutoff.
              </figcaption>
            </figure>
          </section>

          {/* 03 LOGICAL & ELECTRICAL PLACEHOLDERS */}
          <section
            aria-labelledby="why-logical-heading"
            className={cx(
              "p-4",
              (activeSection === "logical" || activeSection === "electrical") &&
                "bg-surface-recessed/35",
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="label-drafting num-tech text-accent">
                03 · Logical & Electrical
              </span>
              <Chip tone="neutral">M4 Rule Spec</Chip>
            </div>

            <h3 id="why-logical-heading" className="sr-only">
              Logical and electrical evidence placeholders
            </h3>

            {/* riser_generation context placeholder */}
            <div className="mt-3 rounded-[2px] border border-line bg-surface-recessed p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="label-spec text-ink">riser_generation</span>
                <Chip tone={isVertical ? "warn" : "neutral"}>
                  {isVertical ? "Gen3 BIOS Req." : "Not Applicable"}
                </Chip>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-ink-dim">
                {isVertical
                  ? "NR200P ships with a PCIe 3.0 x16 riser; pairing PCIe 4.0 parts requires setting Gen3 link speed in BIOS (warning when unconfirmed, never auto-incompatible)."
                  : "GPU mounted horizontally directly in mb.pcie_x16_primary; case riser is inactive."}
              </p>
            </div>

            {/* Separated Check A vs Check B Electrical Placeholders */}
            <div className="mt-2.5 space-y-2">
              <div className="rounded-[2px] border border-line bg-surface-recessed p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="label-spec text-ink">Check A · Est. System Load</span>
                  <span className="label-drafting text-ink-faint">is_estimate</span>
                </div>
                <p className="mt-1 font-mono text-[10px] leading-relaxed text-ink-dim">
                  Compares estimated draw (CPU TDP + GPU wattage + 100 W platform allowance) vs
                  rated PSU (`SF750 · 750 W`). Reconciles `psu_headroom` in M4.
                </p>
              </div>

              <div className="rounded-[2px] border border-line bg-surface-recessed p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="label-spec text-ink">Check B · Mfg PSU Floor</span>
                  <span className="label-drafting text-warn">850 W Min / 1000 W Rec</span>
                </div>
                <p className="mt-1 font-mono text-[10px] leading-relaxed text-ink-dim">
                  MSI RTX 4090 SUPRIM X specifies `480 W` max gaming, `850 W` min PSU, `1000 W` rec
                  PSU, and `16-pin × 1` power connector. Evaluated separately from load estimates.
                </p>
              </div>
            </div>
          </section>

          {/* 04 FIX-ACTION PLACEMENT */}
          <section
            aria-labelledby="why-fixes-heading"
            className={cx("p-4", activeSection === "fixes" && "bg-surface-recessed/35")}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="label-drafting num-tech text-accent">04 · Fix Placement</span>
              <span className="label-drafting text-ink-faint">Interactive in M4</span>
            </div>

            <h3 id="why-fixes-heading" className="sr-only">
              Fix action placement placeholders
            </h3>

            <div className="mt-3 rounded-[2px] border border-dashed border-line-strong bg-surface-recessed/50 p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[12px] font-medium text-ink">
                    MSI RTX 4070 Ti SUPER VENTUS 3X
                  </p>
                  <p className="mt-0.5 font-mono text-[10px] text-ink-faint">
                    Provisional candidate swap · length 308 mm body
                  </p>
                </div>
                <Wrench className="size-3.5 shrink-0 text-ink-faint" aria-hidden="true" />
              </div>

              <button
                type="button"
                disabled
                className="mt-3 flex min-h-[44px] w-full items-center justify-center rounded-[2px] border border-dashed border-line-strong bg-surface-panel font-mono text-[10px] uppercase tracking-[0.12em] text-ink-faint opacity-75 xl:min-h-[36px]"
              >
                Apply Fix (Enabled in M4)
              </button>
            </div>
          </section>

          {/* 05 PROVENANCE & NOT MODELLED BOUNDARY */}
          <section
            aria-labelledby="why-provenance-heading"
            className={cx("p-4", activeSection === "provenance" && "bg-surface-recessed/35")}
          >
            <SectionHead
              index="05"
              title="Provenance & Boundary"
              className="-mx-4 -mt-4 mb-3"
            />
            <h3 id="why-provenance-heading" className="sr-only">
              Source provenance and unmodelled boundaries
            </h3>

            <ul className="space-y-1.5 font-mono text-[10px] text-ink-dim">
              <li className="flex items-center justify-between gap-2">
                <span>NR200P ({NR200P_SPECS.sku})</span>
                <span className="inline-flex items-center gap-1 text-ink-faint">
                  {NR200P_SPECS.sourceHost}
                  <ExternalLink className="size-2.5" aria-hidden="true" />
                </span>
              </li>
              <li className="flex items-center justify-between gap-2">
                <span>RTX 4090 SUPRIM X 24G</span>
                <span className="inline-flex items-center gap-1 text-ink-faint">
                  msi.com
                  <ExternalLink className="size-2.5" aria-hidden="true" />
                </span>
              </li>
            </ul>

            {/* Distinct NOT_MODELLED boundary (#3c4652 hairline) */}
            <div className="mt-3 rounded-[2px] border border-dashed border-line-strong bg-carbon-950/60 p-3">
              <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-dim">
                <ShieldAlert className="size-3 text-ink-faint" aria-hidden="true" />
                <span>NOT MODELLED — CHECK PHYSICALLY</span>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-ink-faint">
                Dynamic GPU 16-pin cable bend radius, airflow turbulence, and AIO tube routing are
                explicitly unmodelled and never implied as passing.
              </p>
            </div>

            <div className="mt-3 flex items-center gap-2 font-mono text-[10px] text-ink-faint">
              <StatusIcon tone="unknown" className="size-3" />
              <span>Engine-verified live builds remain accessible in Verified Builds (M1/M2).</span>
            </div>
          </section>
        </div>
      </aside>
    </>
  );
}
