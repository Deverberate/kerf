import type { PanelMode } from "@/core/generated/PanelMode";

/**
 * M5.6a — Pure Authoring Descriptors for an Illustrative Cooler Master NR200P Exterior.
 *
 * ARCHITECTURAL & PROVENANCE BOUNDARIES:
 * - This module defines visual-only stage proportions and silhouettes in metres.
 * - All dimensions, radii, panel thicknesses, perforation zones, and cutouts are
 *   authored visual approximations for recognizable industrial form — NOT OEM CAD
 *   and NOT manufacturer-verified engineering specifications.
 * - Coordinate space (`visual_exterior_stage`):
 *     * Origin `[0, 0, 0]` sits centered on X/Z at the bottom foot contact plane (`Y = 0`).
 *     * `+X` faces the viewer showcase side panel (tempered glass or vented steel).
 *     * `-X` faces the opposite motherboard-tray solid panel.
 *     * `+Y` points upward through the foot lift and top mesh shroud.
 *     * `+Z` points toward the front fascia and lower chin recess; `-Z` is the rear I/O & PCIe bulkhead.
 * - Never import or couple `CaseProofModel`, Rust compatibility rules, or local GPU bay bounds here.
 */

export type ExteriorVec3 = readonly [number, number, number];

export interface ExteriorVisualDisclosure {
  readonly isIllustrative: true;
  readonly isOemCad: false;
  readonly coordinateSpace: "visual_exterior_stage";
  readonly modelScope: "authored_silhouette";
  readonly summary: string;
}

export const NR200P_EXTERIOR_DISCLOSURE: ExteriorVisualDisclosure = {
  isIllustrative: true,
  isOemCad: false,
  coordinateSpace: "visual_exterior_stage",
  modelScope: "authored_silhouette",
  summary:
    "Illustrative authored Cooler Master NR200P visual silhouette in stage-local coordinates (not OEM CAD or manufacturer-verified exterior tolerances).",
};

/**
 * Illustrative stage proportions (metres) chosen strictly for visual silhouette.
 * Deliberately decoupled from `CaseProofModel` GPU/cooler/PSU bay proof datums.
 */
export const NR200P_ILLUSTRATIVE_DIMENSIONS = {
  widthM: 0.186,
  bodyHeightM: 0.274,
  depthM: 0.376,
  footHeightM: 0.016,
  footRadiusM: 0.014,
  footInsetXM: 0.024,
  footInsetZM: 0.032,
  frameBeamThicknessM: 0.011,
  panelThicknessM: 0.003,
  topCapHeightM: 0.016,
  frontFasciaThicknessM: 0.012,
  frontChinHeightM: 0.022,
  frontChinRecessM: 0.007,
  rearBulkheadThicknessM: 0.005,
} as const;

export type ExteriorMaterialRole =
  | "frame"
  | "shell"
  | "recess"
  | "foot"
  | "mesh"
  | "cutout"
  | "glass"
  | "frit"
  | "accent"
  | "fastener";

export interface ExteriorBoxElement {
  readonly id: string;
  readonly role: ExteriorMaterialRole;
  readonly center: ExteriorVec3;
  readonly size: ExteriorVec3;
}

export interface ExteriorCylinderElement {
  readonly id: string;
  readonly role: "foot" | "recess" | "accent" | "fastener";
  readonly center: ExteriorVec3;
  readonly radiusTop: number;
  readonly radiusBottom: number;
  readonly height: number;
}

export interface ExteriorPcieSlotCutout {
  readonly id: string;
  readonly index: 1 | 2 | 3;
  readonly center: ExteriorVec3;
  readonly size: ExteriorVec3;
  readonly dividerRib: ExteriorBoxElement | null;
}

export interface TemperedGlassPanelDescriptor {
  readonly kind: "tempered_glass";
  readonly glassPane: ExteriorBoxElement;
  readonly fritBorder: readonly ExteriorBoxElement[];
  readonly fasteners: readonly ExteriorCylinderElement[];
}

export interface SteelVentedPanelDescriptor {
  readonly kind: "steel";
  readonly surroundFrames: readonly ExteriorBoxElement[];
  readonly perforatedPlate: ExteriorBoxElement;
  readonly pullTabRecess: ExteriorBoxElement;
}

export type PrimarySidePanelDescriptor =
  | TemperedGlassPanelDescriptor
  | SteelVentedPanelDescriptor;

export interface Nr200pExteriorSpec {
  readonly disclosure: ExteriorVisualDisclosure;
  readonly panelMode: PanelMode;
  readonly overallEnvelope: {
    readonly widthM: number;
    readonly totalHeightM: number;
    readonly bodyHeightM: number;
    readonly depthM: number;
    readonly footHeightM: number;
    readonly bodyMinYM: number;
    readonly bodyMaxYM: number;
  };
  readonly feet: readonly ExteriorCylinderElement[];
  readonly frameBars: readonly ExteriorBoxElement[];
  readonly frontAssembly: {
    readonly mainFascia: ExteriorBoxElement;
    readonly perimeterSeam: readonly ExteriorBoxElement[];
    readonly chinRecess: ExteriorBoxElement;
    readonly chinUnderLip: ExteriorBoxElement;
  };
  readonly topAssembly: {
    readonly shroudRails: readonly ExteriorBoxElement[];
    readonly topMeshInset: ExteriorBoxElement;
    readonly ioBezel: ExteriorBoxElement;
    readonly powerButtonBody: ExteriorCylinderElement;
    readonly powerButtonRing: ExteriorCylinderElement;
    readonly usbPorts: readonly ExteriorBoxElement[];
  };
  readonly rearAssembly: {
    readonly bulkheadPanels: readonly ExteriorBoxElement[];
    readonly rearIoCutout: ExteriorBoxElement;
    readonly rearPsuInletCutout: ExteriorBoxElement;
    readonly rearFanVent: ExteriorBoxElement;
    readonly pcieSlots: readonly ExteriorPcieSlotCutout[];
  };
  readonly oppositeSidePanel: readonly ExteriorBoxElement[];
  readonly primarySidePanel: PrimarySidePanelDescriptor;
}

function r(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

function buildFourFeet(
  halfW: number,
  halfD: number,
  footH: number,
  radius: number,
  insetX: number,
  insetZ: number,
): ExteriorCylinderElement[] {
  const xOff = r(halfW - insetX);
  const zOff = r(halfD - insetZ);
  const yCenter = r(footH / 2);

  return [
    { id: "foot-front-right", role: "foot", center: [xOff, yCenter, zOff], radiusTop: radius, radiusBottom: r(radius * 0.92), height: footH },
    { id: "foot-front-left", role: "foot", center: [-xOff, yCenter, zOff], radiusTop: radius, radiusBottom: r(radius * 0.92), height: footH },
    { id: "foot-rear-right", role: "foot", center: [xOff, yCenter, -zOff], radiusTop: radius, radiusBottom: r(radius * 0.92), height: footH },
    { id: "foot-rear-left", role: "foot", center: [-xOff, yCenter, -zOff], radiusTop: radius, radiusBottom: r(radius * 0.92), height: footH },
  ];
}

function buildFrameSkeleton(
  w: number,
  bodyH: number,
  d: number,
  bodyMinY: number,
  t: number,
): ExteriorBoxElement[] {
  const halfW = w / 2;
  const halfD = d / 2;
  const bodyMaxY = bodyMinY + bodyH;
  const xRail = r(halfW - t / 2);
  const zPost = r(halfD - t / 2);
  const yBottom = r(bodyMinY + t / 2);
  const yTop = r(bodyMaxY - t / 2);
  const verticalSpan = r(bodyH - 2 * t);
  const yMid = r(bodyMinY + bodyH / 2);
  const innerSpanX = r(w - 2 * t);
  const innerSpanZ = r(d - 2 * t);

  return [
    // Four vertical corner posts
    { id: "frame-post-front-pos-x", role: "frame", center: [xRail, yMid, zPost], size: [t, verticalSpan, t] },
    { id: "frame-post-front-neg-x", role: "frame", center: [-xRail, yMid, zPost], size: [t, verticalSpan, t] },
    { id: "frame-post-rear-pos-x", role: "frame", center: [xRail, yMid, -zPost], size: [t, verticalSpan, t] },
    { id: "frame-post-rear-neg-x", role: "frame", center: [-xRail, yMid, -zPost], size: [t, verticalSpan, t] },
    // Bottom perimeter deck rails & cross brace
    { id: "frame-bottom-pos-x", role: "frame", center: [xRail, yBottom, 0], size: [t, t, d] },
    { id: "frame-bottom-neg-x", role: "frame", center: [-xRail, yBottom, 0], size: [t, t, d] },
    { id: "frame-bottom-front", role: "frame", center: [0, yBottom, zPost], size: [innerSpanX, t, t] },
    { id: "frame-bottom-rear", role: "frame", center: [0, yBottom, -zPost], size: [innerSpanX, t, t] },
    { id: "frame-bottom-floor-pan", role: "recess", center: [0, r(bodyMinY + 0.002), 0], size: [innerSpanX, 0.004, innerSpanZ] },
    // Top chassis perimeter rails
    { id: "frame-top-pos-x", role: "frame", center: [xRail, yTop, 0], size: [t, t, d] },
    { id: "frame-top-neg-x", role: "frame", center: [-xRail, yTop, 0], size: [t, t, d] },
    { id: "frame-top-front", role: "frame", center: [0, yTop, zPost], size: [innerSpanX, t, t] },
    { id: "frame-top-rear", role: "frame", center: [0, yTop, -zPost], size: [innerSpanX, t, t] },
  ];
}

function buildFrontAssembly(
  w: number,
  bodyH: number,
  halfD: number,
  bodyMinY: number,
  tFront: number,
  chinH: number,
  chinRecess: number,
): Nr200pExteriorSpec["frontAssembly"] {
  const upperH = r(bodyH - chinH);
  const frontZ = r(halfD - tFront / 2);
  const upperCenterY = r(bodyMinY + chinH + upperH / 2);
  const chinCenterY = r(bodyMinY + chinH / 2);
  const seamT = 0.003;

  return {
    mainFascia: {
      id: "front-fascia",
      role: "shell",
      center: [0, upperCenterY, frontZ],
      size: [r(w - 0.004), upperH, tFront],
    },
    perimeterSeam: [
      { id: "front-chamfer-left", role: "recess", center: [r(-(w - seamT) / 2), upperCenterY, r(frontZ - 0.002)], size: [seamT, r(upperH - 0.008), r(tFront * 0.7)] },
      { id: "front-chamfer-right", role: "recess", center: [r((w - seamT) / 2), upperCenterY, r(frontZ - 0.002)], size: [seamT, r(upperH - 0.008), r(tFront * 0.7)] },
    ],
    // Recessed air-intake chin at bottom of front faceplate (distinctive NR200P undercut)
    chinRecess: {
      id: "front-chin-recess",
      role: "recess",
      center: [0, chinCenterY, r(halfD - (tFront - chinRecess) / 2 - chinRecess)],
      size: [r(w - 0.022), chinH, r(tFront - chinRecess)],
    },
    chinUnderLip: {
      id: "front-chin-lip",
      role: "frame",
      center: [0, r(bodyMinY + 0.0035), r(halfD - tFront / 2)],
      size: [r(w - 0.008), 0.007, tFront],
    },
  };
}

function buildTopAssembly(
  w: number,
  halfD: number,
  bodyMaxY: number,
  topH: number,
): Nr200pExteriorSpec["topAssembly"] {
  const railW = 0.016;
  const meshW = r(w - 2 * railW);
  const capMidY = r(bodyMaxY + topH / 2);
  const meshD = r(halfD * 2 - 0.068);
  const meshCenterZ = -0.018;
  const ioCenterZ = r(halfD - 0.024);

  return {
    shroudRails: [
      { id: "top-rail-pos-x", role: "shell", center: [r(w / 2 - railW / 2), capMidY, 0], size: [railW, topH, r(halfD * 2)] },
      { id: "top-rail-neg-x", role: "shell", center: [r(-w / 2 + railW / 2), capMidY, 0], size: [railW, topH, r(halfD * 2)] },
      { id: "top-rail-rear", role: "shell", center: [0, capMidY, r(-halfD + 0.008)], size: [meshW, topH, 0.016] },
    ],
    topMeshInset: {
      id: "top-mesh-inset",
      role: "mesh",
      center: [0, r(bodyMaxY + topH * 0.38), meshCenterZ],
      size: [meshW, r(topH * 0.72), meshD],
    },
    ioBezel: {
      id: "top-io-strip",
      role: "shell",
      center: [0, capMidY, ioCenterZ],
      size: [meshW, topH, 0.048],
    },
    powerButtonBody: {
      id: "top-power-button",
      role: "recess",
      center: [0, r(bodyMaxY + topH + 0.0005), r(ioCenterZ + 0.004)],
      radiusTop: 0.0065,
      radiusBottom: 0.0065,
      height: 0.0015,
    },
    powerButtonRing: {
      id: "top-power-button-accent",
      role: "accent",
      center: [0, r(bodyMaxY + topH + 0.0008), r(ioCenterZ + 0.004)],
      radiusTop: 0.008,
      radiusBottom: 0.008,
      height: 0.0008,
    },
    usbPorts: [
      { id: "top-io-usb-1", role: "cutout", center: [-0.028, r(bodyMaxY + topH - 0.001), ioCenterZ], size: [0.013, 0.003, 0.006] },
      { id: "top-io-usb-2", role: "cutout", center: [0.028, r(bodyMaxY + topH - 0.001), ioCenterZ], size: [0.013, 0.003, 0.006] },
    ],
  };
}

function buildRearAssembly(
  w: number,
  bodyH: number,
  halfD: number,
  bodyMinY: number,
  tRear: number,
): Nr200pExteriorSpec["rearAssembly"] {
  const rearZ = r(-halfD + tRear / 2);
  const slotWidthM = 0.088;
  const slotHeightM = 0.015;
  const slotPitchY = 0.020;
  const firstSlotY = r(bodyMinY + 0.030);
  const slotCenterX = r(w / 2 - 0.018 - slotWidthM / 2);

  const pcieSlots: ExteriorPcieSlotCutout[] = ([1, 2, 3] as const).map((index) => {
    const cy = r(firstSlotY + (index - 1) * slotPitchY);
    const ribY = r(cy + slotPitchY / 2);
    return {
      id: `pcie-slot-${index}`,
      index,
      center: [slotCenterX, cy, rearZ],
      size: [slotWidthM, slotHeightM, r(tRear + 0.002)],
      dividerRib:
        index < 3
          ? {
              id: `pcie-rib-${index}`,
              role: "fastener",
              center: [slotCenterX, ribY, r(rearZ + 0.0005)],
              size: [slotWidthM, r(slotPitchY - slotHeightM), r(tRear + 0.001)],
            }
          : null,
    };
  });

  const rearIoCutout: ExteriorBoxElement = {
    id: "rear-io-cutout",
    role: "cutout",
    center: [r(w / 2 - 0.038), r(bodyMinY + 0.145), rearZ],
    size: [0.044, 0.145, r(tRear + 0.002)],
  };

  const rearPsuInletCutout: ExteriorBoxElement = {
    id: "rear-psu-inlet-cutout",
    role: "cutout",
    center: [r(-w / 2 + 0.036), r(bodyMinY + bodyH - 0.042), rearZ],
    size: [0.028, 0.022, r(tRear + 0.002)],
  };

  const rearFanVent: ExteriorBoxElement = {
    id: "rear-fan-vent",
    role: "mesh",
    center: [r(-w / 2 + 0.056), r(bodyMinY + 0.132), rearZ],
    size: [0.072, 0.084, r(tRear * 0.7)],
  };

  // Solid sheet-metal rear bulkhead regions framing the recessed I/O, AC inlet, fan vent, and 3 PCIe slots
  const bulkheadPanels: ExteriorBoxElement[] = [
    { id: "rear-plate-pos-x-edge", role: "shell", center: [r(w / 2 - 0.011), r(bodyMinY + bodyH / 2), rearZ], size: [0.014, r(bodyH - 0.022), tRear] },
    { id: "rear-plate-neg-x-edge", role: "shell", center: [r(-w / 2 + 0.011), r(bodyMinY + bodyH / 2), rearZ], size: [0.014, r(bodyH - 0.022), tRear] },
    { id: "rear-plate-top-header", role: "shell", center: [0, r(bodyMinY + bodyH - 0.015), rearZ], size: [r(w - 0.044), 0.012, tRear] },
    { id: "rear-plate-bottom-apron", role: "shell", center: [0, r(bodyMinY + 0.0165), rearZ], size: [r(w - 0.036), 0.011, tRear] },
    { id: "rear-plate-lower-left", role: "shell", center: [r(-0.044), r(bodyMinY + 0.056), rearZ], size: [0.062, 0.068, tRear] },
    { id: "rear-plate-center-spine", role: "shell", center: [0.016, r(bodyMinY + 0.1755), rearZ], size: [0.034, 0.175, tRear] },
    { id: "rear-plate-upper-io-cap", role: "shell", center: [0.055, r(bodyMinY + 0.240), rearZ], size: [0.044, 0.045, tRear] },
    { id: "rear-plate-upper-fan-bridge", role: "shell", center: [-0.037, r(bodyMinY + 0.1975), rearZ], size: [0.072, 0.047, tRear] },
    { id: "rear-plate-psu-right-fill", role: "shell", center: [-0.022, r(bodyMinY + 0.242), rearZ], size: [0.042, 0.042, tRear] },
    { id: "rear-plate-mid-divider", role: "shell", center: [r(w / 2 - 0.018 - slotWidthM / 2), r(bodyMinY + 0.078), rearZ], size: [slotWidthM, 0.008, tRear] },
  ];

  return {
    bulkheadPanels,
    rearIoCutout,
    rearPsuInletCutout,
    rearFanVent,
    pcieSlots,
  };
}

function buildPrimarySidePanel(
  panelMode: PanelMode,
  w: number,
  bodyH: number,
  d: number,
  bodyMinY: number,
  panelT: number,
): PrimarySidePanelDescriptor {
  const panelX = r(w / 2 - panelT / 2);
  const centerY = r(bodyMinY + bodyH / 2);
  const innerH = r(bodyH - 0.022);
  const innerD = r(d - 0.024);

  if (panelMode === "tempered_glass") {
    const fritBand = 0.008;
    const glassH = r(innerH - 2 * fritBand);
    const glassD = r(innerD - 2 * fritBand);

    return {
      kind: "tempered_glass",
      glassPane: {
        id: "side-panel-tempered-glass",
        role: "glass",
        center: [panelX, centerY, 0],
        size: [panelT, glassH, glassD],
      },
      fritBorder: [
        { id: "tg-frit-top", role: "frit", center: [panelX, r(centerY + glassH / 2 + fritBand / 2), 0], size: [panelT, fritBand, innerD] },
        { id: "tg-frit-bottom", role: "frit", center: [panelX, r(centerY - glassH / 2 - fritBand / 2), 0], size: [panelT, fritBand, innerD] },
        { id: "tg-frit-front", role: "frit", center: [panelX, centerY, r(glassD / 2 + fritBand / 2)], size: [panelT, glassH, fritBand] },
        { id: "tg-frit-rear", role: "frit", center: [panelX, centerY, r(-glassD / 2 - fritBand / 2)], size: [panelT, glassH, fritBand] },
      ],
      fasteners: [
        { id: "tg-pin-front", role: "fastener", center: [r(panelX + 0.001), r(centerY + innerH / 2 - 0.012), r(innerD / 2 - 0.022)], radiusTop: 0.003, radiusBottom: 0.003, height: 0.002 },
        { id: "tg-pin-rear", role: "fastener", center: [r(panelX + 0.001), r(centerY + innerH / 2 - 0.012), r(-innerD / 2 + 0.022)], radiusTop: 0.003, radiusBottom: 0.003, height: 0.002 },
      ],
    };
  }

  // Steel vented side panel variant: solid peripheral frame + central procedural mesh perforation plate
  const surroundBand = 0.022;
  const ventH = r(innerH - 2 * surroundBand);
  const ventD = r(innerD - 2 * surroundBand);

  return {
    kind: "steel",
    surroundFrames: [
      { id: "steel-side-top", role: "shell", center: [panelX, r(centerY + ventH / 2 + surroundBand / 2), 0], size: [panelT, surroundBand, innerD] },
      { id: "steel-side-bottom", role: "shell", center: [panelX, r(centerY - ventH / 2 - surroundBand / 2), 0], size: [panelT, surroundBand, innerD] },
      { id: "steel-side-front", role: "shell", center: [panelX, centerY, r(ventD / 2 + surroundBand / 2)], size: [panelT, ventH, surroundBand] },
      { id: "steel-side-rear", role: "shell", center: [panelX, centerY, r(-ventD / 2 - surroundBand / 2)], size: [panelT, ventH, surroundBand] },
    ],
    perforatedPlate: {
      id: "side-panel-steel-mesh",
      role: "mesh",
      center: [r(panelX - 0.0005), centerY, 0],
      size: [r(panelT * 0.8), ventH, ventD],
    },
    pullTabRecess: {
      id: "steel-side-pull-tab",
      role: "recess",
      center: [panelX, r(centerY + innerH / 2 - 0.011), 0],
      size: [r(panelT + 0.001), 0.006, 0.036],
    },
  };
}

/**
 * Derives the complete pure descriptor tree for the illustrative NR200P
 * exterior shell in `visual_exterior_stage` coordinates.
 */
export function buildNr200pExteriorSpec(
  panelMode: PanelMode = "tempered_glass",
): Nr200pExteriorSpec {
  const {
    widthM: w,
    bodyHeightM: bodyH,
    depthM: d,
    footHeightM: footH,
    footRadiusM,
    footInsetXM,
    footInsetZM,
    frameBeamThicknessM,
    panelThicknessM,
    topCapHeightM,
    frontFasciaThicknessM,
    frontChinHeightM,
    frontChinRecessM,
    rearBulkheadThicknessM,
  } = NR200P_ILLUSTRATIVE_DIMENSIONS;

  const halfW = w / 2;
  const halfD = d / 2;
  const bodyMinY = footH;
  const bodyMaxY = r(footH + bodyH);
  const totalHeightM = r(bodyMaxY + topCapHeightM);

  const oppPanelX = r(-halfW + panelThicknessM / 2);
  const midY = r(bodyMinY + bodyH / 2);

  return {
    disclosure: NR200P_EXTERIOR_DISCLOSURE,
    panelMode,
    overallEnvelope: {
      widthM: w,
      totalHeightM,
      bodyHeightM: bodyH,
      depthM: d,
      footHeightM: footH,
      bodyMinYM: bodyMinY,
      bodyMaxYM: bodyMaxY,
    },
    feet: buildFourFeet(halfW, halfD, footH, footRadiusM, footInsetXM, footInsetZM),
    frameBars: buildFrameSkeleton(w, bodyH, d, bodyMinY, frameBeamThicknessM),
    frontAssembly: buildFrontAssembly(
      w,
      bodyH,
      halfD,
      bodyMinY,
      frontFasciaThicknessM,
      frontChinHeightM,
      frontChinRecessM,
    ),
    topAssembly: buildTopAssembly(w, halfD, bodyMaxY, topCapHeightM),
    rearAssembly: buildRearAssembly(w, bodyH, halfD, bodyMinY, rearBulkheadThicknessM),
    oppositeSidePanel: [
      {
        id: "opposite-side-panel",
        role: "shell",
        center: [oppPanelX, midY, 0],
        size: [panelThicknessM, r(bodyH - 0.022), r(d - 0.024)],
      },
    ],
    primarySidePanel: buildPrimarySidePanel(
      panelMode,
      w,
      bodyH,
      d,
      bodyMinY,
      panelThicknessM,
    ),
  };
}
