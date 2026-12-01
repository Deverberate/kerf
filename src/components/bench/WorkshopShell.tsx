import { useCallback, useEffect, useState } from "react";
import { Compass, PanelRightOpen } from "lucide-react";

import type { Category } from "@/core/generated/Category";
import { cx } from "@/lib/cx";

import { BenchCanvasPlaceholder } from "./BenchCanvasPlaceholder";
import { ComponentTray } from "./ComponentTray";
import { WhyEvidenceDrawer } from "./WhyEvidenceDrawer";
import {
  NR200P_SPECS,
  SHOT_PRESETS,
  TRAY_SLOTS,
  TRAY_SPECIMENS,
  type AnchorId,
  type CameraShotId,
  type GpuOrientation,
  type SidePanelMode,
  type SpecimenCard,
  type WhySectionId,
} from "./benchSpecimens";

/**
 * M3.4 Persistent Construction Workshop Shell.
 *
 * Unites Surfaces A (Persistent Bench), B (Fit Overlay HUD), C (Docked
 * Component Tray), and D (Anchored WHY Evidence Drawer) inside one continuous
 * studio viewport without dashboard tabs or Three.js/WASM math.
 */
export function WorkshopShell() {
  const [activeShot, setActiveShot] = useState<CameraShotId>("overview");
  const [activeCategory, setActiveCategory] = useState<Category>("gpu");
  const [panelMode, setPanelMode] = useState<SidePanelMode>("steel");
  const [gpuOrientation, setGpuOrientation] = useState<GpuOrientation>("horizontal");
  const [fitOverlayVisible, setFitOverlayVisible] = useState(true);
  const [blueprint2DMode, setBlueprint2DMode] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [whySection, setWhySection] = useState<WhySectionId>("spatial");
  const [activeAnchor, setActiveAnchor] = useState<AnchorId | null>("case.gpu_bay.horizontal");
  const [inspectedSpecimen, setInspectedSpecimen] = useState<SpecimenCard>(
    () => TRAY_SPECIMENS.gpu[0]!,
  );

  const handleSelectShot = useCallback((shotId: CameraShotId) => {
    setActiveShot(shotId);
    const preset = SHOT_PRESETS.find((s) => s.id === shotId);
    if (preset) {
      setActiveAnchor(preset.anchorFocus);
      setActiveCategory(preset.categoryFocus);
    }
  }, []);

  const handleSelectCategory = useCallback((category: Category) => {
    setActiveCategory(category);
    const slot = TRAY_SLOTS.find((s) => s.category === category);
    if (slot) {
      setActiveAnchor(slot.anchorId);
    }
    const firstSpecimen = TRAY_SPECIMENS[category]?.[0];
    if (firstSpecimen) {
      setInspectedSpecimen(firstSpecimen);
    }
    if (category === "gpu") setActiveShot("gpu_bay");
    else if (category === "cooler" || category === "memory" || category === "cpu") {
      setActiveShot("cooler_bay");
    } else if (category === "psu") setActiveShot("psu_bay");
    else setActiveShot("overview");
  }, []);

  const handleInspectAnchor = useCallback((anchorId: AnchorId, section: WhySectionId) => {
    setActiveAnchor(anchorId);
    setWhySection(section);
    setDrawerOpen(true);
  }, []);

  const handleInspectSpecimen = useCallback((specimen: SpecimenCard) => {
    setInspectedSpecimen(specimen);
    setWhySection(specimen.targetWhySection);
    setDrawerOpen(true);
  }, []);

  const handleJumpToSection = useCallback((section: WhySectionId) => {
    setWhySection(section);
    setDrawerOpen(true);
  }, []);

  const handleResetBench = useCallback(() => {
    setActiveShot("overview");
    setActiveCategory("gpu");
    setPanelMode("steel");
    setGpuOrientation("horizontal");
    setFitOverlayVisible(true);
    setBlueprint2DMode(false);
    setActiveAnchor("case.gpu_bay.horizontal");
    setInspectedSpecimen(TRAY_SPECIMENS.gpu[0]!);
    setWhySection("spatial");
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      {/* Studio Sub-bar: Goal context + Responsive WHY Drawer / 2D Blueprint triggers */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-panel px-3 py-2 sm:px-4">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-ink">
            Bench: {NR200P_SPECS.name}
          </h1>
          <span className="label-drafting text-ink-faint">
            Goal specimen: Compact 1440p · Layout Shell M3.4
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setBlueprint2DMode((prev) => !prev)}
            aria-pressed={blueprint2DMode}
            className={cx(
              "inline-flex min-h-[44px] items-center gap-1.5 rounded-[2px] border px-2.5 font-mono text-[10px] uppercase tracking-[0.12em] transition-colors xl:min-h-[34px]",
              blueprint2DMode
                ? "border-accent-border bg-accent-surface text-accent"
                : "border-line bg-surface-recessed text-ink-dim hover:border-line-strong hover:text-ink",
            )}
          >
            <Compass className="size-3.5" aria-hidden="true" />
            <span>2D Blueprint</span>
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen((prev) => !prev)}
            aria-expanded={drawerOpen}
            className={cx(
              "inline-flex min-h-[44px] items-center gap-1.5 rounded-[2px] border px-2.5 font-mono text-[10px] uppercase tracking-[0.12em] transition-colors xl:hidden",
              drawerOpen
                ? "border-accent-border bg-accent-surface text-accent"
                : "border-line bg-surface-elevated text-ink hover:border-line-strong",
            )}
          >
            <PanelRightOpen className="size-3.5" aria-hidden="true" />
            <span>WHY Drawer</span>
          </button>
        </div>
      </div>

      {/* Tri-Surface Persistent Bench Layout */}
      <div className="flex min-h-0 flex-1 flex-col xl:flex-row">
        {/* Left/Center Main Stage: Construction Bench + Docked Component Tray */}
        <div className="flex min-w-0 flex-1 flex-col gap-3 p-2.5 sm:p-3.5">
          <BenchCanvasPlaceholder
            activeShot={activeShot}
            onSelectShot={handleSelectShot}
            activeCategory={activeCategory}
            panelMode={panelMode}
            onPanelModeChange={setPanelMode}
            gpuOrientation={gpuOrientation}
            onGpuOrientationChange={setGpuOrientation}
            fitOverlayVisible={fitOverlayVisible}
            onToggleFitOverlay={() => setFitOverlayVisible((prev) => !prev)}
            blueprint2DMode={blueprint2DMode}
            onResetBench={handleResetBench}
            onInspectAnchor={handleInspectAnchor}
          />

          <ComponentTray
            activeCategory={activeCategory}
            onSelectCategory={handleSelectCategory}
            inspectedId={inspectedSpecimen.id}
            onInspectSpecimen={handleInspectSpecimen}
            onJumpToSection={handleJumpToSection}
          />
        </div>

        {/* Surface D: Anchored WHY Evidence Drawer (Docked Rail / Slide-over / Bottom Sheet) */}
        <WhyEvidenceDrawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          activeSection={whySection}
          onSelectSection={setWhySection}
          activeAnchor={activeAnchor}
          panelMode={panelMode}
          gpuOrientation={gpuOrientation}
          inspectedSpecimen={inspectedSpecimen}
        />
      </div>
    </div>
  );
}
