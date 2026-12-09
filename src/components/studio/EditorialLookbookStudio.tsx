import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowLeft, ArrowRight, Box, Check, ChevronLeft, ChevronRight, Download, Layers, Plus, Share2, Sparkles, X } from "lucide-react";

import { Chip, ToneDot, VERDICT_PRESENTATION, ruleTitle } from "@/components/ui";
import {
  BouncySegmentedSwitch,
  CopyActionButton,
  DisabledReasonButton,
  HeartFavoriteButton,
  HoldToFillButton,
  PlusActionMenu,
  SlideToConfirm,
  SpinnerCheckButton,
  StatusToastBanner,
} from "@/components/ui/TactileControls";
import type { BuildState } from "@/core/generated/BuildState";
import type { Category } from "@/core/generated/Category";
import type { Component } from "@/core/generated/Component";
import type { EngineState } from "@/core/useEngine";
import { useWorkshopBuilder } from "@/core/useWorkshopBuilder";
import { cx } from "@/lib/cx";
import { exportProofReceiptPng } from "@/lib/exportProofReceipt";
import { formatDelta, formatInr, formatQuantity } from "@/lib/format";
import type { StudioTheme } from "@/lib/useStudioTheme";

import { ProcessionArt } from "../bench/ProcessionArt";
import {
  SLOT_METADATA,
  computeSlotStatus,
  verdictTone,
  type CameraShotId,
} from "../bench/benchSpecimens";
import { buildCaseProof } from "../bench/studio/caseProof";
import { preloadFormaBuildModels } from "../bench/studio/FormaAssembly3D";
import {
  FORMA_RGB_PRESETS,
  hasFormaCaseModel,
  type FormaRgbPresetId,
} from "../bench/studio/formaMountAnchors";
import { StudioErrorBoundary } from "../bench/studio/StudioErrorBoundary";
import type { StudioPresentationMode } from "../bench/studio/StudioFoundationCanvas";
import { detectWebGLSupport } from "../bench/studio/webglSupport";
import { EditorialChassisCutaway2D } from "./EditorialChassisCutaway2D";

const LazyStudioFoundationCanvas = lazy(() => import("../bench/studio/StudioFoundationCanvas"));

type StageMode = "carousel" | "inspect" | "chassis3d";

const ORDERED_SLOTS: readonly {
  category: Category;
  shortLabel: string;
  headline: string;
  subtitle: string;
}[] = [
  {
    category: "case",
    shortLabel: "Chassis",
    headline: "Select the Chassis.",
    subtitle: "Five real enclosures, exact manufacturer clearances. Tap to inspect.",
  },
  {
    category: "gpu",
    shortLabel: "GPU",
    headline: "Select the GPU.",
    subtitle: "Compare physical lengths and power floors against your chassis.",
  },
  {
    category: "motherboard",
    shortLabel: "Board",
    headline: "Select the Board.",
    subtitle: "Form factor and socket checked live by the compatibility engine.",
  },
  {
    category: "cpu",
    shortLabel: "CPU",
    headline: "Select the Processor.",
    subtitle: "Verified socket match and disclosed thermal power budget.",
  },
  {
    category: "cooler",
    shortLabel: "Cooler",
    headline: "Select the Cooler.",
    subtitle: "Measured against active tempered-glass and steel side-panel limits.",
  },
  {
    category: "memory",
    shortLabel: "RAM",
    headline: "Select the Memory.",
    subtitle: "Checked against cooler overhang and module clearance.",
  },
  {
    category: "psu",
    shortLabel: "PSU",
    headline: "Select the Power.",
    subtitle: "Form factor, bay depth, and manufacturer wattage minimums.",
  },
];

const SLOT_RULE_IDS: Record<Category, readonly string[]> = {
  case: ["mb_form_factor", "gpu_length", "gpu_thickness", "gpu_height", "cooler_height", "psu_length", "psu_form_factor"],
  gpu: ["gpu_length", "gpu_thickness", "gpu_height", "gpu_power_connector", "mfg_psu_requirement", "pcie_riser_gen"],
  motherboard: ["cpu_socket", "mb_form_factor", "memory_type", "pcie_riser_gen"],
  cpu: ["cpu_socket", "cooler_socket"],
  cooler: ["cooler_height", "cooler_socket", "memory_clearance"],
  memory: ["memory_type", "memory_clearance"],
  psu: ["psu_form_factor", "psu_length", "mfg_psu_requirement", "estimated_load", "gpu_power_connector"],
};

interface Hotspot {
  id: string;
  xPct: number;
  yPct: number;
  label: string;
  detail: string;
  tone: "pass" | "warn" | "fail" | "unknown" | "neutral";
}

function buildHotspotsForPart(
  part: Component,
  rules: ReturnType<typeof useWorkshopBuilder>["buildEvaluation"],
): Hotspot[] {
  const spots: Hotspot[] = [];
  const findRule = (id: string) => rules?.rules.find((r) => r.rule_id === id) ?? null;

  if (part.category === "gpu") {
    const len = findRule("gpu_length");
    const thick = findRule("gpu_thickness");
    const pwr = findRule("mfg_psu_requirement");
    spots.push({
      id: "gpu_length",
      xPct: 50,
      yPct: 36,
      label: len?.evidence
        ? `Length · ${formatQuantity("mm", len.evidence.actual)} / ${formatQuantity("mm", len.evidence.limit)} (${formatDelta("mm", len.evidence.delta)})`
        : `Length · ${part.specs.length_mm?.[0]?.value ?? "?"} mm`,
      detail: len?.findings[0]?.message ?? "Manufacturer card body length",
      tone: len ? verdictTone(len.outcome) : "neutral",
    });
    spots.push({
      id: "gpu_thickness",
      xPct: 26,
      yPct: 62,
      label: thick?.evidence
        ? `Thickness · ${formatQuantity("mm", thick.evidence.actual)} / ${formatQuantity("mm", thick.evidence.limit)}`
        : `Thickness · ${part.specs.thickness_mm?.[0]?.value ?? "?"} mm`,
      detail: thick?.findings[0]?.message ?? "Card slot thickness",
      tone: thick ? verdictTone(thick.outcome) : "neutral",
    });
    spots.push({
      id: "mfg_psu_requirement",
      xPct: 74,
      yPct: 56,
      label: pwr?.evidence
        ? `PSU Floor · ${pwr.evidence.actual} W / ${pwr.evidence.limit} W`
        : `Power · ${part.specs.power_w?.[0]?.value ?? "?"} W`,
      detail: pwr?.findings[0]?.message ?? "Manufacturer recommended PSU",
      tone: pwr ? verdictTone(pwr.outcome) : "neutral",
    });
  } else if (part.category === "case") {
    const gpuMax = part.specs.gpu_max_length_mm?.[0]?.value;
    const clrMax = part.specs.cooler_max_height_mm?.[0]?.value;
    const psuMax = part.specs.psu_max_length_mm?.[0]?.value;
    spots.push({
      id: "case_gpu",
      xPct: 48,
      yPct: 62,
      label: `GPU Bay · ≤ ${gpuMax ?? "unpublished"} mm`,
      detail: "Published maximum GPU length clearance",
      tone: "neutral",
    });
    spots.push({
      id: "case_cooler",
      xPct: 44,
      yPct: 36,
      label: `Cooler Ceiling · ≤ ${clrMax ?? "unpublished"} mm`,
      detail: "Published maximum CPU cooler height",
      tone: "neutral",
    });
    spots.push({
      id: "case_psu",
      xPct: 72,
      yPct: 46,
      label: psuMax != null ? `PSU Bay · ≤ ${psuMax} mm` : "PSU Depth · Unpublished",
      detail: psuMax != null ? "Published PSU clearance" : "Manufacturer publishes no max PSU length",
      tone: psuMax != null ? "neutral" : "unknown",
    });
  } else if (part.category === "cooler") {
    const clr = findRule("cooler_height");
    spots.push({
      id: "cooler_height",
      xPct: 50,
      yPct: 38,
      label: clr?.evidence
        ? `Height · ${formatQuantity("mm", clr.evidence.actual)} / ${formatQuantity("mm", clr.evidence.limit)} (${formatDelta("mm", clr.evidence.delta)})`
        : `Height · ${part.specs.height_mm?.[0]?.value ?? "?"} mm`,
      detail: clr?.findings[0]?.message ?? "Published cooler height",
      tone: clr ? verdictTone(clr.outcome) : "neutral",
    });
  } else if (part.category === "psu") {
    const psuLen = findRule("psu_length");
    spots.push({
      id: "psu_length",
      xPct: 50,
      yPct: 50,
      label: psuLen?.evidence
        ? `Depth · ${formatQuantity("mm", psuLen.evidence.actual)} / ${formatQuantity("mm", psuLen.evidence.limit)}`
        : `${part.specs.wattage_w?.[0]?.value ?? "?"} W · ${part.specs.length_mm?.[0]?.value ?? "?"} mm`,
      detail: psuLen?.findings[0]?.message ?? "Published PSU depth",
      tone: psuLen ? verdictTone(psuLen.outcome) : "neutral",
    });
  } else {
    spots.push({
      id: part.id,
      xPct: 50,
      yPct: 48,
      label: `${part.brand} ${part.model}`,
      detail: part.attrs.socket ? `Socket ${part.attrs.socket}` : "Audited catalog component",
      tone: "pass",
    });
  }

  return spots;
}

export interface EditorialLookbookStudioProps {
  engineState: EngineState;
  onRetryEngine: () => void;
  studioTheme: StudioTheme;
  launchBuild?: BuildState | null;
  launchRevision?: number;
  onCaseChange?: (caseId: string) => void;
}

/**
 * Locked 100dvh borderless editorial hardware lookbook & 3D assembly studio.
 *
 * Mirrors the calm, zero-box, smooth carousel -> focus -> hotspot -> 3D cutaway
 * flow while keeping Rust/WASM as the sole compatibility authority.
 */
export function EditorialLookbookStudio({
  engineState,
  onRetryEngine,
  studioTheme,
  launchBuild = null,
  launchRevision = 0,
  onCaseChange,
}: EditorialLookbookStudioProps) {
  const readyEngine = engineState.status === "ready" ? engineState.engine : null;
  const builder = useWorkshopBuilder(readyEngine);

  const [stageMode, setStageMode] = useState<StageMode>("carousel");
  const [activeHotspotId, setActiveHotspotId] = useState<string | null>(null);
  const [activeShot, setActiveShot] = useState<CameraShotId>("overview");
  const [shotRevision, setShotRevision] = useState(0);
  const [presentationMode, setPresentationMode] = useState<StudioPresentationMode>("cutaway");
  // 3D Forma modular assembly by default; 2D editorial cutaway stays one click away.
  const [proof2D, setProof2D] = useState(false);
  const [explodeFactor, setExplodeFactor] = useState(0);
  const [pulledOutSlot, setPulledOutSlot] = useState<Category | null>(null);
  const [rgbPresetId, setRgbPresetId] = useState<FormaRgbPresetId>("amber");
  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const initializedFromUrlRef = useRef(false);
  const lastAppliedLaunchRevRef = useRef(0);

  useEffect(() => {
    if (builder.build.case && onCaseChange) {
      onCaseChange(builder.build.case);
    }
  }, [builder.build.case, onCaseChange]);

  // Apply a Verified Build when launched directly from the Verified Builds tab.
  useEffect(() => {
    if (!readyEngine || !launchBuild || launchRevision === 0) return;
    if (lastAppliedLaunchRevRef.current === launchRevision) return;
    lastAppliedLaunchRevRef.current = launchRevision;

    const slots: Category[] = ["case", "motherboard", "cpu", "cooler", "memory", "gpu", "psu"];
    for (const slot of slots) {
      const partId = launchBuild[slot];
      if (partId && builder.partsById.has(partId)) {
        builder.installPart(slot, partId);
      }
    }
    if (launchBuild.gpu_orientation) builder.setGpuOrientation(launchBuild.gpu_orientation);
    if (launchBuild.panel_mode) builder.setPanelMode(launchBuild.panel_mode);
    setPulledOutSlot(null);
    setExplodeFactor(0);
    setProof2D(false);
    setStageMode("chassis3d");
    setActiveShot("overview");
    setShotRevision((n) => n + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readyEngine, launchBuild, launchRevision]);

  // Hydrate shared build from URL params if present; otherwise open on the hero RTX 4090 +6 mm breach.
  useEffect(() => {
    if (!readyEngine || initializedFromUrlRef.current) return;
    initializedFromUrlRef.current = true;

    const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
    const paramSlots: Array<[string, Category]> = [
      ["case", "case"],
      ["gpu", "gpu"],
      ["cpu", "cpu"],
      ["mb", "motherboard"],
      ["cooler", "cooler"],
      ["ram", "memory"],
      ["psu", "psu"],
    ];

    let appliedFromUrl = false;
    if (params) {
      for (const [key, cat] of paramSlots) {
        const val = params.get(key);
        if (val && builder.partsById.has(val)) {
          builder.installPart(cat, val);
          appliedFromUrl = true;
        }
      }
    }

    if (!appliedFromUrl && builder.partsById.has("gpu-msi-rtx-4090-suprim-x")) {
      builder.installPart("gpu", "gpu-msi-rtx-4090-suprim-x");
      builder.setActiveCategory("gpu");
    } else {
      builder.setActiveCategory("case");
    }
    // Run once when WASM engine becomes ready.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readyEngine]);

  const handleCopyShareLink = useCallback(async (): Promise<boolean> => {
    if (typeof window === "undefined") return false;
    const url = new URL(window.location.href);
    url.searchParams.set("mode", "studio");
    if (builder.build.case) url.searchParams.set("case", builder.build.case);
    if (builder.build.gpu) url.searchParams.set("gpu", builder.build.gpu);
    if (builder.build.cpu) url.searchParams.set("cpu", builder.build.cpu);
    if (builder.build.motherboard) url.searchParams.set("mb", builder.build.motherboard);
    if (builder.build.cooler) url.searchParams.set("cooler", builder.build.cooler);
    if (builder.build.memory) url.searchParams.set("ram", builder.build.memory);
    if (builder.build.psu) url.searchParams.set("psu", builder.build.psu);
    try {
      await navigator.clipboard?.writeText(url.toString());
      setToast({ id: Date.now(), tone: "success", message: "Shareable build link copied" });
      return true;
    } catch {
      setToast({ id: Date.now(), tone: "error", message: "Clipboard unavailable in this browser" });
      return false;
    }
  }, [builder.build]);

  const applyStudioPreset = useCallback(
    (preset: "breach" | "fit" | "refusal") => {
      if (!readyEngine) return;
      builder.setGpuOrientation("horizontal");
      builder.setPanelMode("tempered_glass");
      builder.installPart("cpu", "cpu-amd-ryzen-5-7600");
      builder.installPart("motherboard", "mb-asus-rog-strix-b650e-i");
      builder.installPart("cooler", "cooler-noctua-nh-l9x65");
      builder.installPart("memory", "mem-gskill-trident-z5-32gb");
      builder.installPart("psu", "psu-corsair-sf750");
      if (preset === "breach") {
        builder.installPart("case", "case-cm-nr200p");
        builder.installPart("gpu", "gpu-msi-rtx-4090-suprim-x");
        builder.setActiveCategory("gpu");
      } else if (preset === "fit") {
        builder.installPart("case", "case-cm-nr200p");
        builder.installPart("gpu", "gpu-msi-rtx-4070-ti-super-ventus-3x");
        builder.setActiveCategory("gpu");
      } else {
        builder.installPart("case", "case-lian-li-a4-h2o");
        builder.installPart("gpu", "gpu-msi-rtx-4070-ti-super-ventus-3x");
        builder.setActiveCategory("case");
      }
    },
    [builder, readyEngine],
  );

  const stepIndex = Math.max(
    0,
    ORDERED_SLOTS.findIndex((s) => s.category === builder.activeCategory),
  );
  const currentStep = ORDERED_SLOTS[stepIndex] ?? ORDERED_SLOTS[0]!;
  const candidates = builder.candidatesForSlot;
  const installedId = builder.build[builder.activeCategory] ?? null;
  const activeIdx = Math.max(
    0,
    candidates.findIndex((c) => c.part.id === (builder.focusedCandidateId ?? installedId)),
  );
  const focalEntry = candidates[activeIdx] ?? candidates[0] ?? null;
  const [expandedNoticeSlots, setExpandedNoticeSlots] = useState<Partial<Record<Category, boolean>>>({});
  const [toast, setToast] = useState<{ id: number; tone: "success" | "error"; message: string } | null>(null);
  const [favorites, setFavorites] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = window.localStorage.getItem("rigfit.favorites.v1");
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (!toast) return undefined;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  const buildFingerprint = useMemo(
    () =>
      [
        builder.build.case ?? "",
        builder.build.motherboard ?? "",
        builder.build.cpu ?? "",
        builder.build.cooler ?? "",
        builder.build.memory ?? "",
        builder.build.gpu ?? "",
        builder.build.psu ?? "",
      ].join("|"),
    [builder.build],
  );
  const isBuildFavorited = favorites.includes(buildFingerprint);

  const toggleFavoriteBuild = useCallback(() => {
    setFavorites((prev) => {
      const exists = prev.includes(buildFingerprint);
      const next = exists ? prev.filter((k) => k !== buildFingerprint) : [...prev, buildFingerprint];
      try {
        window.localStorage.setItem("rigfit.favorites.v1", JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      setToast({
        id: Date.now(),
        tone: "success",
        message: exists ? "Removed build from saved list" : "Build saved to bookmarks",
      });
      return next;
    });
  }, [buildFingerprint]);

  const handleResetAllSlots = useCallback(() => {
    for (const meta of ORDERED_SLOTS) {
      builder.removePart(meta.category);
    }
    setStageMode("carousel");
    setToast({ id: Date.now(), tone: "success", message: "All build slots cleared" });
  }, [builder]);

  const cycleActiveSlotPart = useCallback(
    (delta: -1 | 1) => {
      if (candidates.length <= 1) return;
      const curIdx = candidates.findIndex((c) => c.part.id === installedId);
      const baseIdx = curIdx >= 0 ? curIdx : 0;
      const nextIdx = (baseIdx + delta + candidates.length) % candidates.length;
      const nextPart = candidates[nextIdx]?.part;
      if (nextPart) {
        builder.installPart(builder.activeCategory, nextPart.id);
      }
    },
    [candidates, installedId, builder],
  );

  // Continuous spring-smoothed carousel position for buttery trackpad, wheel, and drag scrolling.
  const stageTrackRef = useRef<HTMLDivElement | null>(null);
  const [displayPos, setDisplayPos] = useState<number>(activeIdx);
  const [isDragging, setIsDragging] = useState(false);
  const [tilt, setTilt] = useState<{ rx: number; ry: number; mx: number; my: number; active: boolean }>({
    rx: 0,
    ry: 0,
    mx: 50,
    my: 50,
    active: false,
  });

  const tiltRafRef = useRef<number | null>(null);
  const canHoverTilt = useMemo(
    () =>
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(hover: hover) and (pointer: fine)").matches,
    [],
  );

  // Idle-preload 3D GLB prototypes for the active build so entering 3D Proof is instant.
  useEffect(() => {
    if (!readyEngine) return undefined;
    const win = typeof window !== "undefined" ? (window as Window & { requestIdleCallback?: (cb: () => void) => number; cancelIdleCallback?: (id: number) => void }) : null;
    if (win?.requestIdleCallback) {
      const id = win.requestIdleCallback(() => preloadFormaBuildModels(builder.build));
      return () => win.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(() => preloadFormaBuildModels(builder.build), 300);
    return () => window.clearTimeout(timer);
  }, [readyEngine, builder.build]);

  const handleTiltMove = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (isDragging || !canHoverTilt) return;
      const el = event.currentTarget;
      const clientX = event.clientX;
      const clientY = event.clientY;
      if (tiltRafRef.current !== null) return;
      tiltRafRef.current = requestAnimationFrame(() => {
        tiltRafRef.current = null;
        const rect = el.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
        const ny = ((clientY - rect.top) / rect.height) * 2 - 1;
        setTilt({
          rx: -ny * 7.5,
          ry: nx * 11,
          mx: ((nx + 1) / 2) * 100,
          my: ((ny + 1) / 2) * 100,
          active: true,
        });
      });
    },
    [isDragging, canHoverTilt],
  );

  useEffect(() => {
    return () => {
      if (tiltRafRef.current !== null) cancelAnimationFrame(tiltRafRef.current);
    };
  }, []);

  const resetTilt = useCallback(() => {
    setTilt((prev) => (prev.active ? { rx: 0, ry: 0, mx: 50, my: 50, active: false } : prev));
  }, []);
  const displayPosRef = useRef<number>(activeIdx);
  const targetPosRef = useRef<number>(activeIdx);
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const wheelSnapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startPos: number;
    lastX: number;
    lastTime: number;
    velocity: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startPos: 0,
    lastX: 0,
    lastTime: 0,
    velocity: 0,
    moved: false,
  });
  const suppressClickRef = useRef(false);
  const prevCategoryRef = useRef<Category>(builder.activeCategory);

  const clampWithRubberBand = useCallback((value: number, maxIndex: number) => {
    if (value < 0) return value * 0.24;
    if (value > maxIndex) return maxIndex + (value - maxIndex) * 0.24;
    return value;
  }, []);

  const startSpringLoop = useCallback(() => {
    if (rafRef.current !== null) return;
    lastFrameRef.current = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameRef.current) / 1000));
      lastFrameRef.current = now;

      const current = displayPosRef.current;
      const target = targetPosRef.current;
      const diff = target - current;

      if (Math.abs(diff) < 0.0012 && !dragStateRef.current.active) {
        displayPosRef.current = target;
        setDisplayPos(target);
        rafRef.current = null;
        return;
      }

      // Frame-rate independent critically damped exponential glide (smooth at 60Hz & 120Hz).
      const rate = dragStateRef.current.active ? 28 : 13.5;
      const next = current + diff * (1 - Math.exp(-rate * dt));
      displayPosRef.current = next;
      setDisplayPos(next);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, []);

  // Snap immediately on category switch; glide smoothly when activeIdx changes within a category.
  useEffect(() => {
    if (prevCategoryRef.current !== builder.activeCategory) {
      prevCategoryRef.current = builder.activeCategory;
      if (wheelSnapTimerRef.current) clearTimeout(wheelSnapTimerRef.current);
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      displayPosRef.current = activeIdx;
      targetPosRef.current = activeIdx;
      setDisplayPos(activeIdx);
      return;
    }
    if (!dragStateRef.current.active) {
      targetPosRef.current = activeIdx;
      startSpringLoop();
    }
  }, [activeIdx, builder.activeCategory, startSpringLoop]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        // Clear the handle too: StrictMode's mount/unmount/mount cycle would
        // otherwise leave a canceled id in the ref, and `startSpringLoop`
        // would permanently early-return (dead wheel/drag/click carousel).
        rafRef.current = null;
      }
      if (wheelSnapTimerRef.current) {
        clearTimeout(wheelSnapTimerRef.current);
        wheelSnapTimerRef.current = null;
      }
    };
  }, []);

  const commitSnappedIndex = useCallback(
    (rawIndex: number) => {
      const maxIndex = Math.max(0, candidates.length - 1);
      const clamped = Math.max(0, Math.min(maxIndex, Math.round(rawIndex)));
      targetPosRef.current = clamped;
      startSpringLoop();
      const entry = candidates[clamped];
      if (entry && entry.part.id !== (builder.focusedCandidateId ?? installedId)) {
        builder.setFocusedCandidateId(entry.part.id);
      }
    },
    [candidates, builder, installedId, startSpringLoop],
  );

  // Native non-passive wheel listener across the stage for silky two-finger trackpad & wheel scrolling.
  useEffect(() => {
    const el = stageTrackRef.current;
    if (!el || stageMode !== "carousel" || candidates.length <= 1) return;

    const onWheel = (event: WheelEvent) => {
      const primaryDelta =
        Math.abs(event.deltaX) >= Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (Math.abs(primaryDelta) < 0.5) return;

      event.preventDefault();
      const maxIndex = candidates.length - 1;
      const sensitivity = event.deltaMode === 1 ? 0.14 : 0.0036;
      const rawNext = targetPosRef.current + primaryDelta * sensitivity;
      targetPosRef.current = clampWithRubberBand(rawNext, maxIndex);
      startSpringLoop();

      const nearest = Math.max(0, Math.min(maxIndex, Math.round(targetPosRef.current)));
      const nearestEntry = candidates[nearest];
      if (nearestEntry && nearestEntry.part.id !== (builder.focusedCandidateId ?? installedId)) {
        builder.setFocusedCandidateId(nearestEntry.part.id);
      }

      if (wheelSnapTimerRef.current) clearTimeout(wheelSnapTimerRef.current);
      wheelSnapTimerRef.current = setTimeout(() => {
        commitSnappedIndex(targetPosRef.current);
      }, 110);
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [
    stageMode,
    candidates,
    builder,
    installedId,
    clampWithRubberBand,
    startSpringLoop,
    commitSnappedIndex,
  ]);

  const handlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (stageMode !== "carousel" || candidates.length <= 1) return;
      if (event.button !== 0) return;
      if ((event.target as HTMLElement).closest("button")) return;

      if (wheelSnapTimerRef.current) clearTimeout(wheelSnapTimerRef.current);
      dragStateRef.current = {
        active: true,
        pointerId: event.pointerId,
        startX: event.clientX,
        startPos: displayPosRef.current,
        lastX: event.clientX,
        lastTime: performance.now(),
        velocity: 0,
        moved: false,
      };
      setIsDragging(false);
    },
    [stageMode, candidates.length],
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragStateRef.current;
      if (!drag.active || drag.pointerId !== event.pointerId) return;

      const dx = event.clientX - drag.startX;
      if (!drag.moved && Math.abs(dx) > 6) {
        drag.moved = true;
        setIsDragging(true);
        event.currentTarget.setPointerCapture?.(event.pointerId);
      }
      if (!drag.moved) return;

      const now = performance.now();
      const dt = Math.max(1, now - drag.lastTime);
      drag.velocity = (event.clientX - drag.lastX) / dt;
      drag.lastX = event.clientX;
      drag.lastTime = now;

      const maxIndex = Math.max(0, candidates.length - 1);
      const rawPos = drag.startPos - dx / 290;
      targetPosRef.current = clampWithRubberBand(rawPos, maxIndex);
      startSpringLoop();
    },
    [candidates.length, clampWithRubberBand, startSpringLoop],
  );

  const finishPointerDrag = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragStateRef.current;
      if (!drag.active || drag.pointerId !== event.pointerId) return;

      drag.active = false;
      setIsDragging(false);
      if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
        event.currentTarget.releasePointerCapture?.(event.pointerId);
      }

      if (drag.moved) {
        suppressClickRef.current = true;
        setTimeout(() => {
          suppressClickRef.current = false;
        }, 40);

        let target = Math.round(targetPosRef.current);
        if (Math.abs(drag.velocity) > 0.35) {
          target = drag.velocity < 0 ? Math.ceil(displayPosRef.current) : Math.floor(displayPosRef.current);
        }
        commitSnappedIndex(target);
      } else {
        commitSnappedIndex(activeIdx);
      }
    },
    [activeIdx, commitSnappedIndex],
  );

  const webglSupported = useMemo(() => detectWebGLSupport().supported, []);

  const caseProof = useMemo(() => {
    const casePart = builder.build.case ? (builder.partsById.get(builder.build.case) ?? null) : null;
    const gpuPart = builder.build.gpu ? (builder.partsById.get(builder.build.gpu) ?? null) : null;
    const coolerPart = builder.build.cooler ? (builder.partsById.get(builder.build.cooler) ?? null) : null;
    const psuPart = builder.build.psu ? (builder.partsById.get(builder.build.psu) ?? null) : null;
    return buildCaseProof({
      casePart,
      gpuPart,
      coolerPart,
      psuPart,
      evaluation: builder.buildEvaluation,
    });
  }, [builder.build, builder.partsById, builder.buildEvaluation]);

  const hotspots = useMemo(
    () => (focalEntry ? buildHotspotsForPart(focalEntry.part, builder.buildEvaluation) : []),
    [focalEntry, builder.buildEvaluation],
  );

  useEffect(() => {
    setActiveHotspotId(hotspots[0]?.id ?? null);
  }, [focalEntry?.part.id, stageMode, hotspots]);

  const selectSlot = useCallback(
    (category: Category) => {
      builder.setActiveCategory(category);
      setActiveHotspotId(null);
      if (stageMode === "inspect") {
        setStageMode("carousel");
      }
      if (stageMode === "chassis3d") {
        // Keep the user's camera angle steady; when explode is at 0, smoothly pull out only the clicked component.
        if (category === "case") {
          setPulledOutSlot(null);
        } else {
          setPulledOutSlot((prev) => (prev === category ? null : category));
        }
      }
    },
    [builder, stageMode],
  );

  const stepSlot = useCallback(
    (delta: number) => {
      const next = ORDERED_SLOTS[(stepIndex + delta + ORDERED_SLOTS.length) % ORDERED_SLOTS.length];
      if (next) selectSlot(next.category);
    },
    [stepIndex, selectSlot],
  );

  // Keyboard navigation for silky demo-video recording (Left/Right + Escape).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (event.key === "Escape" && stageMode !== "carousel") {
        setStageMode("carousel");
        return;
      }
      if (stageMode === "carousel" && candidates.length > 1) {
        if (event.key === "ArrowRight") {
          const next = candidates[(activeIdx + 1) % candidates.length];
          if (next) builder.setFocusedCandidateId(next.part.id);
        } else if (event.key === "ArrowLeft") {
          const prev = candidates[(activeIdx - 1 + candidates.length) % candidates.length];
          if (prev) builder.setFocusedCandidateId(prev.part.id);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [stageMode, candidates, activeIdx, builder]);

  const verdictMeta = builder.buildEvaluation
    ? VERDICT_PRESENTATION[builder.buildEvaluation.verdict]
    : null;

  const primaryRule = builder.buildEvaluation?.rules.find(
    (r) => r.rule_id === builder.buildEvaluation?.primary_rule_id,
  );

  if (engineState.status === "error") {
    return (
      <div className="flex flex-1 items-center justify-center p-8 text-center">
        <div className="max-w-md space-y-4">
          <p className="text-sm font-medium text-fail">{engineState.failure.message}</p>
          <button
            type="button"
            onClick={onRetryEngine}
            className="rounded-full bg-ink px-5 py-2.5 text-xs font-medium text-surface-panel"
          >
            Retry Engine
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid min-h-0 w-full flex-1 grid-cols-1 bg-surface-panel lg:h-[calc(100dvh-56px)] lg:max-h-[calc(100dvh-56px)] lg:grid-cols-[1fr_360px] lg:overflow-hidden">
      {/* LEFT ~72% — BORDERLESS FULL-BLEED STUDIO STAGE */}
      <section
        aria-label="Editorial Hardware Stage"
        className="relative flex min-h-[540px] flex-col justify-between overflow-hidden bg-surface-panel lg:min-h-0"
      >
        {stageMode === "chassis3d" ? (
          /* STATE C: BORDERLESS FULL-BLEED 3D CHASSIS PROOF */
          <div className="animate-studio-expand relative flex h-full w-full flex-1 flex-col">
            {/* Top-left quiet title */}
            <div className="pointer-events-none absolute left-6 top-6 z-20 flex flex-col gap-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint">
                {proof2D ? "2D Chassis Cutaway" : "3D Chassis Proof"}
              </span>
              <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
                {builder.build.case
                  ? builder.partsById.get(builder.build.case)?.model
                  : "No Chassis"}
              </h1>
              {primaryRule?.evidence && primaryRule.outcome === "INCOMPATIBLE" ? (
                <span className="num-tech mt-0.5 inline-flex w-fit items-center gap-1.5 rounded-full bg-fail-surface px-2.5 py-0.5 font-mono text-[11px] font-medium text-fail">
                  {ruleTitle(primaryRule.rule_id)} · {formatDelta("mm", primaryRule.evidence.delta)}
                </span>
              ) : null}
            </div>

            {/* Top-center Camera Shot Preset Pill */}
            {!proof2D ? (
              <div className="absolute left-1/2 top-5 z-20 hidden -translate-x-1/2 sm:inline-flex">
                <BouncySegmentedSwitch
                  ariaLabel="3D camera angle presets"
                  value={activeShot}
                  onChange={(camId) => {
                    setActiveShot(camId);
                    setShotRevision((n) => n + 1);
                  }}
                  options={[
                    { id: "overview", label: "Overview" },
                    { id: "gpu_bay", label: "GPU" },
                    { id: "cooler_bay", label: "Cooler" },
                    { id: "psu_bay", label: "PSU" },
                  ]}
                />
              </div>
            ) : null}

            {/* Single circular close button top-right */}
            <button
              type="button"
              onClick={() => setStageMode("carousel")}
              aria-label="Return to part carousel"
              className="absolute right-6 top-6 z-20 inline-flex size-10 items-center justify-center rounded-full border border-line bg-surface-panel/90 text-ink transition-transform hover:scale-105"
            >
              <X className="size-4" aria-hidden="true" />
            </button>

            {/* Full-height 2D Editorial Cutaway (Default) or Optional 3D Orbit */}
            <div className="relative h-full min-h-[480px] w-full flex-1">
              {!proof2D && webglSupported && !contextLost ? (
                <StudioErrorBoundary
                  onRetry={() => setContextLost(false)}
                  onFallbackTo2D={() => setProof2D(true)}
                  fallbackContent={
                    <EditorialChassisCutaway2D
                      build={builder.build}
                      evaluation={builder.buildEvaluation}
                      partsById={builder.partsById}
                      activeShot={activeShot}
                      selectedRuleId={selectedRuleId}
                      onSelectRule={setSelectedRuleId}
                      onSelectSlot={selectSlot}
                    />
                  }
                >
                  <Suspense
                    fallback={
                      <div className="flex h-full items-center justify-center text-xs text-ink-faint">
                        Loading 3D Studio…
                      </div>
                    }
                  >
                    <LazyStudioFoundationCanvas
                      proof={caseProof}
                      build={builder.build}
                      panelMode={builder.build.panel_mode ?? "tempered_glass"}
                      activeShot={activeShot}
                      shotRevision={shotRevision}
                      presentationMode={presentationMode}
                      selectedRuleId={selectedRuleId}
                      onSelectRule={setSelectedRuleId}
                      studioTheme={studioTheme}
                      explodeFactor={explodeFactor}
                      highlightedSlot={pulledOutSlot}
                      rgbPresetId={rgbPresetId}
                      onContextLost={() => setContextLost(true)}
                      onContextRestored={() => setContextLost(false)}
                    />
                  </Suspense>
                </StudioErrorBoundary>
              ) : (
                <EditorialChassisCutaway2D
                  build={builder.build}
                  evaluation={builder.buildEvaluation}
                  partsById={builder.partsById}
                  activeShot={activeShot}
                  selectedRuleId={selectedRuleId}
                  onSelectRule={setSelectedRuleId}
                  onSelectSlot={selectSlot}
                />
              )}
            </div>

            {/* Clean Floating Bottom Control Pill */}
            <div className="absolute inset-x-0 bottom-5 z-20 flex flex-wrap items-center justify-center gap-2 px-4">
              <button
                type="button"
                onClick={() => {
                  setActiveShot("overview");
                  setShotRevision((n) => n + 1);
                  setPulledOutSlot(null);
                }}
                className="inline-flex items-center rounded-full border border-line bg-surface-panel/95 px-3.5 py-2 text-[11px] font-medium text-ink shadow-sm backdrop-blur-md transition-colors hover:bg-surface-recessed"
              >
                Reset View
              </button>

              {/* Quick-Swap Active Slot Dock directly in 3D view */}
              {candidates.length > 1 ? (
                <div className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-panel/95 p-1 shadow-sm backdrop-blur-md">
                  <button
                    type="button"
                    aria-label={`Previous ${currentStep.shortLabel}`}
                    onClick={() => cycleActiveSlotPart(-1)}
                    className="inline-flex size-6 items-center justify-center rounded-full text-ink-dim transition-colors hover:bg-surface-recessed hover:text-ink"
                  >
                    <ChevronLeft className="size-3.5" aria-hidden="true" />
                  </button>
                  <span className="max-w-[140px] truncate px-1 font-mono text-[10px] uppercase tracking-[0.08em] text-ink">
                    {currentStep.shortLabel}: {installedId ? builder.partsById.get(installedId)?.model : "None"}
                  </span>
                  <button
                    type="button"
                    aria-label={`Next ${currentStep.shortLabel}`}
                    onClick={() => cycleActiveSlotPart(1)}
                    className="inline-flex size-6 items-center justify-center rounded-full text-ink-dim transition-colors hover:bg-surface-recessed hover:text-ink"
                  >
                    <ChevronRight className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
              ) : null}

              {/* Live Chassis Panel / Mount Config — drops NR200P cooler ceiling live (153 / 155 / 76 mm) */}
              {caseProof.partIds.caseId === "case-cm-nr200p" ? (
                <div className="inline-flex items-center gap-0.5 rounded-full border border-line bg-surface-panel/95 p-1 shadow-sm">
                  <button
                    type="button"
                    onClick={() => {
                      builder.setGpuOrientation("horizontal");
                      builder.setPanelMode("tempered_glass");
                    }}
                    className={cx(
                      "rounded-full px-2.5 py-1.5 text-[11px] font-medium transition-colors",
                      (builder.build.gpu_orientation ?? "horizontal") === "horizontal" &&
                        (builder.build.panel_mode ?? "tempered_glass") === "tempered_glass"
                        ? "bg-surface-elevated text-ink"
                        : "text-ink-faint hover:text-ink",
                    )}
                  >
                    Glass
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      builder.setGpuOrientation("horizontal");
                      builder.setPanelMode("steel");
                    }}
                    className={cx(
                      "rounded-full px-2.5 py-1.5 text-[11px] font-medium transition-colors",
                      (builder.build.gpu_orientation ?? "horizontal") === "horizontal" &&
                        builder.build.panel_mode === "steel"
                        ? "bg-surface-elevated text-ink"
                        : "text-ink-faint hover:text-ink",
                    )}
                  >
                    Steel
                  </button>
                  <button
                    type="button"
                    onClick={() => builder.setGpuOrientation("vertical")}
                    className={cx(
                      "rounded-full px-2.5 py-1.5 text-[11px] font-medium transition-colors",
                      builder.build.gpu_orientation === "vertical"
                        ? "bg-surface-elevated text-ink"
                        : "text-ink-faint hover:text-ink",
                    )}
                  >
                    Vertical
                  </button>
                </div>
              ) : null}

              {!proof2D && caseProof.partIds.caseId ? (
                <BouncySegmentedSwitch
                  ariaLabel="Case presentation mode"
                  value={presentationMode === "assembled" ? "assembled" : "cutaway"}
                  onChange={(m) => {
                    setPresentationMode(m);
                    setSelectedRuleId(null);
                  }}
                  options={[
                    { id: "cutaway", label: "Cutaway" },
                    { id: "assembled", label: "Assembled" },
                  ]}
                />
              ) : null}

              {!proof2D && hasFormaCaseModel(caseProof.partIds.caseId) && presentationMode !== "proof_only" ? (
                <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface-panel/95 px-2.5 py-1 shadow-sm">
                  <button
                    type="button"
                    aria-pressed={explodeFactor > 0.05}
                    onClick={() => setExplodeFactor((prev) => (prev > 0.05 ? 0 : 1))}
                    className={cx(
                      "rounded-full px-2 py-1 text-[11px] font-medium transition-colors",
                      explodeFactor > 0.05
                        ? "bg-ink text-surface-panel"
                        : "text-ink-dim hover:text-ink",
                    )}
                  >
                    Explode
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(explodeFactor * 100)}
                    onChange={(e) => setExplodeFactor(Number(e.target.value) / 100)}
                    aria-label="Explode view distance"
                    className="h-1 w-16 cursor-pointer accent-accent"
                  />
                  <div
                    role="group"
                    aria-label="Case RGB lighting preset"
                    className="flex items-center gap-1 border-l border-line pl-2"
                  >
                    {FORMA_RGB_PRESETS.map((preset) => {
                      const active = rgbPresetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          title={`RGB: ${preset.label}`}
                          aria-label={`RGB lighting ${preset.label}`}
                          aria-pressed={active}
                          onClick={() => setRgbPresetId(preset.id)}
                          className={cx(
                            "size-4 rounded-full border transition-transform",
                            active
                              ? "scale-110 border-ink ring-2 ring-ink/25"
                              : "border-line-strong opacity-80 hover:opacity-100",
                          )}
                          style={{ backgroundColor: preset.swatch }}
                        />
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <button
                type="button"
                onClick={() => setProof2D((prev) => !prev)}
                className="liquid-glass spring-pill inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-[11px] font-medium text-ink"
              >
                {proof2D ? (
                  <>
                    <Box className="size-3.5 text-accent" aria-hidden="true" />
                    <span>3D</span>
                  </>
                ) : (
                  <>
                    <Layers className="size-3.5 text-accent" aria-hidden="true" />
                    <span>2D</span>
                  </>
                )}
              </button>

              <PlusActionMenu
                items={[
                  {
                    id: "share",
                    label: "Copy Share Link",
                    icon: <Share2 className="size-3.5 text-accent" aria-hidden="true" />,
                    onSelect: () => {
                      void handleCopyShareLink();
                    },
                  },
                  {
                    id: "receipt",
                    label: "Export Receipt PNG",
                    icon: <Download className="size-3.5 text-pass" aria-hidden="true" />,
                    onSelect: () => {
                      if (!builder.buildEvaluation) return;
                      exportProofReceiptPng({
                        build: builder.build,
                        evaluation: builder.buildEvaluation,
                        partsById: builder.partsById,
                      });
                      setToast({ id: Date.now(), tone: "success", message: "Proof Receipt PNG exported" });
                    },
                  },
                  {
                    id: "fav",
                    label: isBuildFavorited ? "Unsave Build" : "Save Build",
                    icon: <Sparkles className="size-3.5 text-fail" aria-hidden="true" />,
                    onSelect: toggleFavoriteBuild,
                  },
                ]}
              />
            </div>
          </div>
        ) : (
          /* STATE A (CAROUSEL) & STATE B (FOCUSED INSPECT) */
          <div
            ref={stageTrackRef}
            className="relative flex h-full flex-1 flex-col justify-between px-6 py-7 sm:px-10 sm:py-9"
          >
            {/* Editorial Top-Left Headline + Close Button in Inspect Mode */}
            <div className="flex items-start justify-between gap-4">
              <div className="transition-opacity duration-300">
                {stageMode === "inspect" && focalEntry ? (
                  <>
                    <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-faint">
                      {focalEntry.part.brand} · {currentStep.shortLabel}
                    </p>
                    <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
                      {focalEntry.part.model}
                    </h1>
                  </>
                ) : (
                  <>
                    <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
                      {currentStep.headline}
                    </h1>
                    <p className="mt-1.5 text-xs text-ink-dim sm:text-sm">
                      {currentStep.subtitle}
                    </p>
                  </>
                )}
              </div>

              {stageMode === "inspect" ? (
                <button
                  type="button"
                  onClick={() => setStageMode("carousel")}
                  aria-label="Close inspection view"
                  className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-line bg-surface-panel text-ink transition-transform hover:scale-105"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              ) : null}
            </div>

            {/* Center Borderless Floating Stage — trackpad, wheel, and drag scrollable */}
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finishPointerDrag}
              onPointerCancel={finishPointerDrag}
              className={cx(
                "relative my-auto flex min-h-[300px] select-none items-center justify-center touch-pan-y sm:min-h-[380px]",
                stageMode === "carousel" && candidates.length > 1
                  ? isDragging
                    ? "cursor-grabbing"
                    : "cursor-grab"
                  : "",
              )}
            >
              {candidates.map((entry, idx) => {
                const offset = idx - displayPos;
                const absOffset = Math.abs(offset);
                const isFocal = idx === activeIdx;
                const isInstalled = installedId === entry.part.id;
                const summary = entry.summary;
                const tone = summary ? verdictTone(summary.verdict) : "neutral";
                const hiddenByInspect = stageMode === "inspect" && !isFocal;

                // Continuous depth-of-field curves so swiping & dragging feel genuinely buttery.
                const focusWeight = Math.max(0, 1 - absOffset);
                const scale =
                  stageMode === "inspect"
                    ? isFocal
                      ? 1.18
                      : 0.7
                    : 0.8 + focusWeight * 0.24 - Math.max(0, absOffset - 1) * 0.08;
                const yLift = stageMode === "inspect" ? 0 : (1 - focusWeight) * 16;
                const opacity = hiddenByInspect
                  ? 0
                  : Math.max(0.24, 0.56 + focusWeight * 0.44 - Math.max(0, absOffset - 1) * 0.22);
                const blurPx = stageMode === "inspect" ? 0 : (1 - focusWeight) * 1.6;
                const tx = hiddenByInspect ? offset * 360 : offset * 296;

                return (
                  <div
                    key={entry.part.id}
                    onClick={() => {
                      if (suppressClickRef.current) return;
                      if (!isFocal) {
                        builder.setFocusedCandidateId(entry.part.id);
                      } else if (stageMode === "carousel") {
                        setStageMode("inspect");
                      }
                    }}
                    style={{
                      transform: `translate3d(${tx}px, ${yLift}px, 0) scale(${scale})`,
                      opacity,
                      filter: blurPx > 0.05 ? `blur(${blurPx.toFixed(2)}px)` : "none",
                      pointerEvents: hiddenByInspect ? "none" : "auto",
                      willChange: "transform, opacity, filter",
                    }}
                    className={cx(
                      "group absolute flex w-[300px] flex-col items-center sm:w-[430px]",
                      stageMode === "inspect"
                        ? "transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                        : "",
                      isFocal ? "z-20 cursor-pointer" : "z-10 cursor-pointer",
                    )}
                  >
                    {/* Pure Floating 2.5D Hardware Relief Stage — ZERO card border */}
                    <div
                      onMouseMove={isFocal ? handleTiltMove : undefined}
                      onMouseLeave={isFocal ? resetTilt : undefined}
                      style={{ perspective: "1100px" }}
                      className="relative flex h-52 w-full items-center justify-center sm:h-64"
                    >
                      <div
                        style={{
                          transform:
                            isFocal && !isDragging
                              ? `rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg) translateZ(${tilt.active ? 10 : 0}px)`
                              : "rotateX(0deg) rotateY(0deg) translateZ(0px)",
                          transition: tilt.active
                            ? "transform 160ms cubic-bezier(0.22, 1, 0.36, 1)"
                            : "transform 520ms cubic-bezier(0.22, 1, 0.36, 1)",
                          transformStyle: "preserve-3d",
                        }}
                        className="relative flex h-full w-full items-center justify-center"
                      >
                        <ProcessionArt
                          part={entry.part}
                          tone={tone}
                          accented={isFocal}
                          idPrefix={`lookbook-${entry.part.id}`}
                          className="h-full w-full drop-shadow-[0_18px_22px_rgba(0,0,0,0.22)]"
                        />

                        {/* Subtle studio softbox specular sheen following cursor tilt */}
                        {isFocal && tilt.active ? (
                          <div
                            aria-hidden="true"
                            style={{
                              background: `radial-gradient(circle at ${tilt.mx.toFixed(1)}% ${tilt.my.toFixed(1)}%, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0) 58%)`,
                            }}
                            className="pointer-events-none absolute inset-0 rounded-2xl mix-blend-soft-light transition-opacity duration-200"
                          />
                        ) : null}
                      </div>

                      {/* Detached elliptical studio floor shadow — shifts opposite tilt for physical depth */}
                      <div
                        aria-hidden="true"
                        style={{
                          transform: isFocal
                            ? `translate3d(${(-tilt.ry * 1.4).toFixed(1)}px, 0, 0) scale(${tilt.active ? 0.94 : 1})`
                            : "translate3d(0, 0, 0)",
                          transition: "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)",
                          background:
                            studioTheme === "dark"
                              ? "radial-gradient(ellipse at center, rgba(0,0,0,0.58) 0%, rgba(0,0,0,0) 72%)"
                              : "radial-gradient(ellipse at center, rgba(0,0,0,0.22) 0%, rgba(0,0,0,0) 72%)",
                        }}
                        className="pointer-events-none absolute -bottom-3 left-1/2 h-6 w-3/5 -translate-x-1/2 rounded-full blur-[4px]"
                      />

                      {/* Floating circular VIEW button on center hover (Nike style) */}
                      {isFocal && stageMode === "carousel" ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setStageMode("inspect");
                          }}
                          className="absolute right-10 top-1/2 z-30 flex size-14 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-ink/85 font-mono text-[10px] uppercase tracking-[0.14em] text-surface-panel opacity-0 backdrop-blur-xs transition-all duration-200 hover:scale-105 group-hover:opacity-100"
                        >
                          VIEW
                        </button>
                      ) : null}

                    </div>

                    {/* Minimal Floating Caption Underneath Active Piece */}
                    <div
                      className={cx(
                        "mt-4 flex flex-col items-center text-center transition-opacity duration-300",
                        isFocal ? "opacity-100" : "opacity-0",
                      )}
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-ink">
                          {entry.part.brand} {entry.part.model}
                        </span>
                        {summary ? <ToneDot tone={tone} /> : null}
                      </div>

                      {summary?.verdict === "INCOMPATIBLE" && summary.primary_finding ? (
                        <p className="mt-1 max-w-[36ch] text-[11px] text-fail">
                          {summary.primary_finding}
                        </p>
                      ) : null}

                      {/* Clean Spec Pills Below the Unobstructed Product Image in VIEW / Inspect Mode */}
                      {isFocal && stageMode === "inspect" && hotspots.length > 0 ? (
                        <div
                          className="mt-3 flex flex-wrap items-center justify-center gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {hotspots.map((spot) => {
                            const active = activeHotspotId === spot.id;
                            return (
                              <button
                                key={spot.id}
                                type="button"
                                onClick={() => setActiveHotspotId(spot.id)}
                                className={cx(
                                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[10px] transition-colors",
                                  active
                                    ? "border-line-strong bg-surface-elevated text-ink"
                                    : "border-line bg-surface-panel text-ink-dim hover:border-line-strong hover:text-ink",
                                )}
                              >
                                <ToneDot tone={spot.tone} />
                                <span className="num-tech">{spot.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      ) : null}

                      <div className="mt-3 flex items-center gap-2">
                        <button
                          type="button"
                          disabled={!readyEngine || isInstalled}
                          onClick={(e) => {
                            e.stopPropagation();
                            builder.installPart(builder.activeCategory, entry.part.id);
                          }}
                          className={cx(
                            "inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-4 text-xs font-medium transition-all",
                            isInstalled
                              ? "border border-line bg-surface-recessed text-ink-dim"
                              : "bg-ink text-surface-panel hover:opacity-90",
                          )}
                        >
                          {isInstalled ? (
                            <>
                              <Check className="size-3.5 text-pass" aria-hidden="true" />
                              <span>In build</span>
                            </>
                          ) : (
                            <>
                              <Plus className="size-3.5" aria-hidden="true" />
                              <span>Select {currentStep.shortLabel}</span>
                            </>
                          )}
                        </button>

                        {stageMode === "carousel" ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setStageMode("inspect");
                            }}
                            className="inline-flex min-h-[34px] items-center rounded-full border border-line px-3.5 text-xs font-medium text-ink-dim transition-colors hover:border-line-strong hover:text-ink"
                          >
                            Specs
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bottom Nike-Style Ultra-Minimal Hairline Progress Rail */}
            {stageMode === "inspect" ? (
              <div className="flex items-center justify-center pt-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-faint">
                  Verified manufacturer specs · Press Esc to return
                </span>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-4 pt-2">
                <div className="flex flex-1 items-center gap-3">
                  <button
                    type="button"
                    onClick={() => stepSlot(-1)}
                    aria-label="Previous component category"
                    className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-ink-dim transition-colors hover:bg-surface-recessed hover:text-ink"
                  >
                    <ArrowLeft className="size-4" aria-hidden="true" />
                  </button>

                  <div className="flex flex-1 items-center gap-2 sm:gap-3">
                    {ORDERED_SLOTS.map((slot, i) => {
                      const active = slot.category === builder.activeCategory;
                      return (
                        <button
                          key={slot.category}
                          type="button"
                          onClick={() => selectSlot(slot.category)}
                          className={cx(
                            "group flex flex-col items-start gap-1.5 overflow-hidden text-left transition-all duration-300",
                            active ? "flex-[2.4]" : "flex-1",
                          )}
                        >
                          <span
                            className={cx(
                              "block h-[2px] w-full transition-colors duration-300",
                              active
                                ? "bg-ink"
                                : "bg-line group-hover:bg-line-strong",
                            )}
                          />
                          <span
                            className={cx(
                              "num-tech w-full truncate font-mono text-[10px] transition-colors",
                              active ? "font-medium text-ink" : "text-ink-faint group-hover:text-ink-dim",
                            )}
                          >
                            {String(i + 1).padStart(2, "0")}{" "}
                            {active ? slot.shortLabel : ""}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => stepSlot(1)}
                    aria-label="Next component category"
                    className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-ink-dim transition-colors hover:bg-surface-recessed hover:text-ink"
                  >
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* RIGHT ~28% — QUIET "IN THIS BUILD" LOOKBOOK RAIL */}
      <aside
        aria-label="In this build"
        className="flex flex-col border-t border-line bg-surface-panel lg:h-full lg:min-h-0 lg:overflow-hidden lg:border-l lg:border-t-0"
      >
        <div className="flex shrink-0 flex-col gap-2.5 px-6 pb-3 pt-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <h2 className="mr-1 text-sm font-medium tracking-tight text-ink">In this build</h2>
              <CopyActionButton label="Share" copiedLabel="Copied" onCopy={handleCopyShareLink} />
              {builder.buildEvaluation ? (
                <SpinnerCheckButton
                  label="Receipt"
                  busyLabel="Exporting..."
                  doneLabel="Exported"
                  ariaLabel="Export PNG Proof Receipt"
                  icon={<Download className="size-3" aria-hidden="true" />}
                  onAction={() => {
                    exportProofReceiptPng({
                      build: builder.build,
                      evaluation: builder.buildEvaluation!,
                      partsById: builder.partsById,
                    });
                    setToast({ id: Date.now(), tone: "success", message: "Proof Receipt PNG exported" });
                  }}
                />
              ) : null}
              <HeartFavoriteButton active={isBuildFavorited} onToggle={toggleFavoriteBuild} />
            </div>
            {verdictMeta ? (
              <Chip tone={verdictMeta.tone} showIcon>
                {verdictMeta.label}
              </Chip>
            ) : null}
          </div>

          {/* 3-Click Verdict Presets: Does not fit · Fits · Honest Refusal */}
          <div className="flex items-center gap-1.5" role="group" aria-label="Curated build presets">
            {(
              [
                { id: "breach", label: "4090 Breach" },
                { id: "fit", label: "Clean Fit" },
                { id: "refusal", label: "A4-H2O Refusal" },
              ] as const
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyStudioPreset(preset.id)}
                className="rounded-full border border-line px-2.5 py-0.5 font-mono text-[10px] text-ink-faint transition-colors hover:border-line-strong hover:text-ink"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Clean Hairline-Divided 7-Slot List with Inline Plain-English Rust Conflict Flags */}
        <div className="min-h-0 flex-1 divide-y divide-line overflow-y-auto px-6">
          {SLOT_METADATA.map((meta) => {
            const status = computeSlotStatus(meta, builder.build, builder.partsById, builder.buildEvaluation);
            const isActiveSlot = meta.category === builder.activeCategory;
            const part = status.installedPart;
            const slotFix = builder.buildEvaluation?.fixes.find((f) => f.slot === meta.category) ?? null;

            const slotRuleIds = SLOT_RULE_IDS[meta.category];
            const slotIssues = (builder.buildEvaluation?.rules ?? []).filter(
              (r) =>
                slotRuleIds.includes(r.rule_id) &&
                r.outcome !== "COMPATIBLE" &&
                r.findings[0]?.message,
            );
            // Prefer hard INCOMPATIBLE rules first; avoid repeating case-level GPU breach on both Case and GPU unless GPU is empty.
            const primaryIssue =
              slotIssues.find((r) => r.outcome === "INCOMPATIBLE" && !(meta.category === "case" && r.rule_id.startsWith("gpu_"))) ??
              slotIssues.find((r) => r.outcome === "INSUFFICIENT_DATA" && !(meta.category === "case" && r.rule_id === "psu_length" && builder.build.psu)) ??
              slotIssues.find((r) => r.outcome === "COMPATIBLE_WITH_DISCLAIMERS") ??
              null;
            const isHardConflict = primaryIssue?.outcome === "INCOMPATIBLE";
            const isWarnIssue = primaryIssue?.outcome === "COMPATIBLE_WITH_DISCLAIMERS";
            const isUnknownIssue = primaryIssue?.outcome === "INSUFFICIENT_DATA";

            return (
              <div
                key={meta.category}
                className={cx(
                  "py-3 transition-colors",
                  isHardConflict && "-mx-6 border-l-2 border-l-fail bg-fail-surface/45 px-6",
                  !isHardConflict && isWarnIssue && "-mx-6 border-l-2 border-l-warn bg-warn-surface/35 px-6",
                  !isHardConflict && !isWarnIssue && isUnknownIssue && "-mx-6 border-l-2 border-l-unknown bg-unknown-surface/35 px-6",
                )}
              >
                <button
                  type="button"
                  onClick={() => selectSlot(meta.category)}
                  className="group flex w-full items-center gap-3.5 text-left"
                >
                  <div className="flex size-12 shrink-0 items-center justify-center rounded-[2px] bg-surface-recessed/70 p-1.5">
                    {part ? (
                      <ProcessionArt
                        part={part}
                        tone={status.tone}
                        accented={isActiveSlot}
                        idPrefix={`rail-${part.id}`}
                        className="h-full w-full"
                      />
                    ) : (
                      <span className="font-mono text-[9px] text-ink-faint">—</span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-ink-faint">
                        {part ? part.brand : meta.label}
                      </p>
                      {isHardConflict ? (
                        <span className="inline-flex items-center gap-1 font-mono text-[9px] font-medium uppercase tracking-[0.08em] text-fail">
                          · Conflict
                        </span>
                      ) : isWarnIssue ? (
                        <span className="inline-flex items-center gap-1 font-mono text-[9px] font-medium uppercase tracking-[0.08em] text-warn">
                          · Notice
                        </span>
                      ) : isUnknownIssue ? (
                        <span className="inline-flex items-center gap-1 font-mono text-[9px] font-medium uppercase tracking-[0.08em] text-unknown">
                          · Unverified
                        </span>
                      ) : null}
                    </div>
                    <p
                      className={cx(
                        "mt-0.5 truncate text-xs font-medium transition-colors",
                        isActiveSlot ? "text-ink" : "text-ink-dim group-hover:text-ink",
                      )}
                    >
                      {part ? part.model : `Add ${meta.label}`}
                    </p>
                    {part?.price_inr?.value != null ? (
                      <p className="num-tech mt-0.5 font-mono text-[11px] text-ink-faint">
                        {formatInr(part.price_inr.value)}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <ToneDot tone={status.tone} />
                  </div>
                </button>

                {/* Hard conflicts show immediately inline; non-fatal notices stay compact with 1-click expand */}
                {primaryIssue?.findings[0]?.message ? (
                  isHardConflict ? (
                    <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-snug text-fail">
                      <AlertTriangle className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
                      <span>{primaryIssue.findings[0].message}</span>
                    </p>
                  ) : (
                    <div className="mt-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedNoticeSlots((prev) => ({
                            ...prev,
                            [meta.category]: !prev[meta.category],
                          }))
                        }
                        className={cx(
                          "inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.08em] transition-opacity hover:opacity-80",
                          isWarnIssue ? "text-warn" : "text-unknown",
                        )}
                      >
                        <AlertTriangle className="size-3 shrink-0" aria-hidden="true" />
                        <span>
                          {expandedNoticeSlots[meta.category] ? "Hide note" : "View note"}
                        </span>
                      </button>
                      {expandedNoticeSlots[meta.category] ? (
                        <p
                          className={cx(
                            "mt-1 text-[11px] leading-snug",
                            isWarnIssue ? "text-warn" : "text-unknown",
                          )}
                        >
                          {primaryIssue.findings[0].message}
                        </p>
                      ) : null}
                    </div>
                  )
                ) : null}

                {/* Inline Verified Rust Fix CTA when this slot fails */}
                {slotFix ? (
                  <div className="mt-2 flex items-center justify-between gap-2 rounded-full border border-fail-border/60 bg-surface-panel/90 px-3 py-1">
                    <span className="truncate text-[11px] font-medium text-ink">
                      Fix: {slotFix.to_model}
                    </span>
                    <button
                      type="button"
                      onClick={() => builder.installPart(slotFix.slot, slotFix.to_part_id)}
                      className="shrink-0 rounded-full bg-ink px-2.5 py-0.5 text-[10px] font-medium text-surface-panel transition-opacity hover:opacity-85"
                    >
                      Apply
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        {/* Pinned Bottom Summary + One Solid Primary CTA (Nike Style) */}
        <div className="shrink-0 border-t border-line bg-surface-panel px-6 py-5">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-ink">Complete the build</p>
              <p className="text-[11px] text-ink-faint">
                Indicative INR ·{" "}
                {builder.buildEvaluation
                  ? `${Math.round(builder.buildEvaluation.totals.load_w)} W est.`
                  : "Evaluating…"}
              </p>
            </div>
            <span className="num-tech font-mono text-lg font-semibold text-ink">
              {builder.buildEvaluation
                ? formatInr(builder.buildEvaluation.totals.price_inr)
                : "—"}
            </span>
          </div>

          {stageMode === "chassis3d" ? (
            <button
              type="button"
              onClick={() => setStageMode("carousel")}
              className="spring-pill mt-4 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-ink px-5 text-xs font-medium text-surface-panel hover:opacity-90"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              <span>Back to Parts</span>
            </button>
          ) : (
            <div className="mt-4 flex flex-col gap-2">
              <DisabledReasonButton
                label="Place in Chassis"
                disabled={!builder.build.case}
                disabledReason="Select a chassis first to inspect 3D clearances"
                icon={<ArrowRight className="size-3.5" aria-hidden="true" />}
                onClick={() => {
                  setActiveShot("overview");
                  setShotRevision((n) => n + 1);
                  setStageMode("chassis3d");
                }}
              />
              <div className="hidden sm:flex justify-center">
                <HoldToFillButton label="Hold to Reset Build" onComplete={handleResetAllSlots} className="w-full" />
              </div>
              <div className="sm:hidden">
                <SlideToConfirm label="Slide to reset build" onConfirm={handleResetAllSlots} />
              </div>
            </div>
          )}
        </div>
      </aside>
      <StatusToastBanner toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
