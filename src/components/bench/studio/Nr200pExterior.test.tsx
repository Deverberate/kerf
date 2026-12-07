import { render } from "@testing-library/react";
import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";

const invalidateSpy = vi.fn();
vi.mock("@react-three/fiber", async () => {
  const actual = await vi.importActual<typeof import("@react-three/fiber")>("@react-three/fiber");
  return {
    ...actual,
    useThree: (selector?: (state: { invalidate: () => void }) => unknown) => {
      const state = { invalidate: invalidateSpy };
      return selector ? selector(state) : state;
    },
  };
});

import {
  NR200P_EXTERIOR_DISCLOSURE,
  NR200P_ILLUSTRATIVE_DIMENSIONS,
  buildNr200pExteriorSpec,
  type ExteriorBoxElement,
  type ExteriorCylinderElement,
} from "./nr200pGeometry";
import {
  EXTERIOR_PALETTE,
  NOOP_RAYCAST,
  Nr200pExterior,
  createPerforatedSteelTexture,
} from "./Nr200pExterior";

function expectFiniteBox(box: ExteriorBoxElement): void {
  for (const v of [...box.center, ...box.size]) {
    expect(Number.isFinite(v)).toBe(true);
  }
  expect(box.size[0]).toBeGreaterThan(0);
  expect(box.size[1]).toBeGreaterThan(0);
  expect(box.size[2]).toBeGreaterThan(0);
}

function expectFiniteCylinder(cyl: ExteriorCylinderElement): void {
  for (const v of cyl.center) {
    expect(Number.isFinite(v)).toBe(true);
  }
  expect(Number.isFinite(cyl.radiusTop) && cyl.radiusTop > 0).toBe(true);
  expect(Number.isFinite(cyl.radiusBottom) && cyl.radiusBottom > 0).toBe(true);
  expect(Number.isFinite(cyl.height) && cyl.height > 0).toBe(true);
}

describe("M5.6a nr200pGeometry pure visual descriptors", () => {
  it("exposes explicit non-OEM illustrative disclosure and visual_exterior_stage coordinate space", () => {
    const spec = buildNr200pExteriorSpec("tempered_glass");

    expect(spec.disclosure).toEqual(NR200P_EXTERIOR_DISCLOSURE);
    expect(spec.disclosure.isIllustrative).toBe(true);
    expect(spec.disclosure.isOemCad).toBe(false);
    expect(spec.disclosure.coordinateSpace).toBe("visual_exterior_stage");
    expect(spec.disclosure.modelScope).toBe("authored_silhouette");
    expect(spec.disclosure.summary).toMatch(/not OEM CAD/i);

    expect(spec.overallEnvelope.footHeightM).toBe(NR200P_ILLUSTRATIVE_DIMENSIONS.footHeightM);
    expect(spec.overallEnvelope.bodyMinYM).toBe(NR200P_ILLUSTRATIVE_DIMENSIONS.footHeightM);
    expect(spec.overallEnvelope.totalHeightM).toBeGreaterThan(spec.overallEnvelope.bodyHeightM);
  });

  it("defines valid finite elements for frame, four feet, front chin, top mesh/IO, rear IO, and three PCIe slots", () => {
    const spec = buildNr200pExteriorSpec("tempered_glass");

    // Four symmetric corner feet seated on Y = 0 stage plane
    expect(spec.feet).toHaveLength(4);
    for (const foot of spec.feet) {
      expectFiniteCylinder(foot);
      expect(foot.center[1]).toBeCloseTo(spec.overallEnvelope.footHeightM / 2, 6);
    }

    // Structural skeleton beams and opposite panel
    expect(spec.frameBars.length).toBeGreaterThanOrEqual(12);
    spec.frameBars.forEach(expectFiniteBox);
    spec.oppositeSidePanel.forEach(expectFiniteBox);

    // Front fascia and lower chin undercut
    expectFiniteBox(spec.frontAssembly.mainFascia);
    spec.frontAssembly.perimeterSeam.forEach(expectFiniteBox);
    expectFiniteBox(spec.frontAssembly.chinRecess);
    expectFiniteBox(spec.frontAssembly.chinUnderLip);
    expect(spec.frontAssembly.chinRecess.center[1]).toBeLessThan(
      spec.frontAssembly.mainFascia.center[1],
    );

    // Top mesh deck and front I/O strip + restrained amber power ring
    spec.topAssembly.shroudRails.forEach(expectFiniteBox);
    expectFiniteBox(spec.topAssembly.topMeshInset);
    expectFiniteBox(spec.topAssembly.ioBezel);
    expectFiniteCylinder(spec.topAssembly.powerButtonBody);
    expectFiniteCylinder(spec.topAssembly.powerButtonRing);
    expect(spec.topAssembly.powerButtonRing.role).toBe("accent");
    expect(spec.topAssembly.usbPorts).toHaveLength(2);
    spec.topAssembly.usbPorts.forEach(expectFiniteBox);

    // Rear bulkhead, motherboard IO, PSU pass-through, fan vent, and 3 PCIe slots
    spec.rearAssembly.bulkheadPanels.forEach(expectFiniteBox);
    expectFiniteBox(spec.rearAssembly.rearIoCutout);
    expectFiniteBox(spec.rearAssembly.rearPsuInletCutout);
    expectFiniteBox(spec.rearAssembly.rearFanVent);

    expect(spec.rearAssembly.pcieSlots).toHaveLength(3);
    expect(spec.rearAssembly.pcieSlots.map((slot) => slot.index)).toEqual([1, 2, 3]);
    for (const slot of spec.rearAssembly.pcieSlots) {
      for (const v of [...slot.center, ...slot.size]) {
        expect(Number.isFinite(v)).toBe(true);
      }
      expect(slot.size[0]).toBeGreaterThan(0);
      expect(slot.size[1]).toBeGreaterThan(0);
      expect(slot.size[2]).toBeGreaterThan(0);
      if (slot.dividerRib) expectFiniteBox(slot.dividerRib);
    }
  });

  it("switches primarySidePanel cleanly between tempered_glass and steel variants", () => {
    const tg = buildNr200pExteriorSpec("tempered_glass");
    expect(tg.panelMode).toBe("tempered_glass");
    expect(tg.primarySidePanel.kind).toBe("tempered_glass");
    if (tg.primarySidePanel.kind !== "tempered_glass") throw new Error("expected tempered_glass");
    expectFiniteBox(tg.primarySidePanel.glassPane);
    expect(tg.primarySidePanel.fritBorder).toHaveLength(4);
    tg.primarySidePanel.fritBorder.forEach(expectFiniteBox);
    expect(tg.primarySidePanel.fasteners).toHaveLength(2);
    tg.primarySidePanel.fasteners.forEach(expectFiniteCylinder);

    const steel = buildNr200pExteriorSpec("steel");
    expect(steel.panelMode).toBe("steel");
    expect(steel.primarySidePanel.kind).toBe("steel");
    if (steel.primarySidePanel.kind !== "steel") throw new Error("expected steel");
    expect(steel.primarySidePanel.surroundFrames).toHaveLength(4);
    steel.primarySidePanel.surroundFrames.forEach(expectFiniteBox);
    expectFiniteBox(steel.primarySidePanel.perforatedPlate);
    expectFiniteBox(steel.primarySidePanel.pullTabRecess);
  });
});

describe("M5.6a Nr200pExterior component invariants", () => {
  it("disables raycasting on all exterior meshes, renders panel variants, and disposes resources on unmount", () => {
    invalidateSpy.mockClear();
    expect(EXTERIOR_PALETTE.accent).toBe("#e58f3c");
    expect(createPerforatedSteelTexture()).toBeNull();

    const matDisposeSpy = vi.spyOn(THREE.Material.prototype, "dispose");
    const geoDisposeSpy = vi.spyOn(THREE.BufferGeometry.prototype, "dispose");
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const { container, rerender, unmount } = render(
      <Nr200pExterior panelMode="tempered_glass" />,
    );

    const rootGroup = container.querySelector('group[name="nr200p-exterior-visual-shell"]');
    expect(rootGroup).toBeTruthy();
    expect(container.querySelector('group[name="nr200p-feet"]')).toBeTruthy();
    expect(container.querySelector('group[name="nr200p-front-fascia"]')).toBeTruthy();
    expect(container.querySelector('group[name="nr200p-top-shroud"]')).toBeTruthy();
    expect(container.querySelector('group[name="nr200p-rear-bulkhead"]')).toBeTruthy();
    expect(container.querySelector('group[name="nr200p-pcie-slots"]')).toBeTruthy();
    expect(container.querySelector('group[name="nr200p-primary-panel-tempered_glass"]')).toBeTruthy();
    expect(container.querySelector('group[name="nr200p-primary-panel-steel"]')).toBeNull();
    expect(invalidateSpy).toHaveBeenCalledTimes(1);

    // Every rendered mesh and lineSegments must attach NOOP_RAYCAST so proof picking never gets blocked.
    const meshes = Array.from(container.querySelectorAll("mesh, lineSegments"));
    expect(meshes.length).toBeGreaterThan(20);
    for (const el of meshes) {
      const reactPropsKey = Object.keys(el).find((k) => k.startsWith("__reactProps$"));
      const props = reactPropsKey
        ? ((el as unknown as Record<string, { raycast?: unknown }>)[reactPropsKey])
        : undefined;
      expect(props?.raycast).toBe(NOOP_RAYCAST);
    }

    // Switching panel variant swaps primary panel cleanly and invalidates demand frame.
    rerender(<Nr200pExterior panelMode="steel" />);
    expect(container.querySelector('group[name="nr200p-primary-panel-steel"]')).toBeTruthy();
    expect(container.querySelector('group[name="nr200p-primary-panel-tempered_glass"]')).toBeNull();
    expect(invalidateSpy).toHaveBeenCalledTimes(2);

    // Hiding primary showcase panel supports future cutaway inspection without altering frame.
    rerender(<Nr200pExterior panelMode="steel" showPrimarySidePanel={false} />);
    expect(container.querySelector('group[name="nr200p-primary-panel-steel"]')).toBeNull();
    expect(container.querySelector('group[name="nr200p-frame"]')).toBeTruthy();

    const matDisposalsBefore = matDisposeSpy.mock.calls.length;
    const geoDisposalsBefore = geoDisposeSpy.mock.calls.length;
    unmount();

    expect(matDisposeSpy.mock.calls.length).toBeGreaterThan(matDisposalsBefore);
    expect(geoDisposeSpy.mock.calls.length).toBeGreaterThan(geoDisposalsBefore);

    matDisposeSpy.mockRestore();
    geoDisposeSpy.mockRestore();
    consoleErrorSpy.mockRestore();
  });

  it("creates and disposes perforated CanvasTexture, updates oppositePanelOpacity without version churn, and cleans up across repeated mount/unmount cycles", () => {
    const fillRect = vi.fn();
    const beginPath = vi.fn();
    const arc = vi.fn();
    const fill = vi.fn();
    const mock2DContext = {
      fillStyle: "",
      fillRect,
      beginPath,
      arc,
      fill,
    } as unknown as CanvasRenderingContext2D;

    const getContextSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockImplementation(((contextId: string) =>
        contextId === "2d" ? mock2DContext : null) as typeof HTMLCanvasElement.prototype.getContext);
    const texDisposeSpy = vi.spyOn(THREE.CanvasTexture.prototype, "dispose");
    const matDisposeSpy = vi.spyOn(THREE.Material.prototype, "dispose");
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const standaloneTex = createPerforatedSteelTexture();
      expect(standaloneTex).toBeInstanceOf(THREE.CanvasTexture);
      expect(standaloneTex!.wrapS).toBe(THREE.RepeatWrapping);
      expect(standaloneTex!.wrapT).toBe(THREE.RepeatWrapping);
      expect(standaloneTex!.colorSpace).toBe(THREE.SRGBColorSpace);
      expect(standaloneTex!.repeat.x).toBe(8);
      expect(standaloneTex!.repeat.y).toBe(5);
      expect(arc).toHaveBeenCalled();
      standaloneTex!.dispose();
      const disposalsAfterStandalone = texDisposeSpy.mock.calls.length;

      // Repeated mount/unmount cleanly creates and disposes owned CanvasTextures and materials.
      for (let cycle = 0; cycle < 3; cycle++) {
        const { container, rerender, unmount } = render(
          <Nr200pExterior panelMode="steel" oppositePanelOpacity={0.16} />,
        );
        const oppMesh = container.querySelector('mesh[name="opposite-side-panel"]');
        expect(oppMesh).toBeTruthy();

        const reactPropsKey = Object.keys(oppMesh!).find((k) => k.startsWith("__reactProps$"));
        const oppMat = reactPropsKey
          ? ((oppMesh as unknown as Record<string, { material?: THREE.MeshStandardMaterial }>)[
              reactPropsKey
            ]?.material)
          : undefined;
        expect(oppMat).toBeDefined();
        const initialVersion = oppMat!.version;
        expect(oppMat!.opacity).toBeCloseTo(0.16, 4);
        expect(oppMat!.depthWrite).toBe(false);

        rerender(<Nr200pExterior panelMode="steel" oppositePanelOpacity={1} />);
        expect(oppMat!.opacity).toBe(1);
        expect(oppMat!.depthWrite).toBe(true);
        // Phase 2B hygiene: updating opacity/depthWrite at constant transparent=true avoids redundant needsUpdate version bumps.
        expect(oppMat!.version).toBe(initialVersion);

        const matsBeforeUnmount = matDisposeSpy.mock.calls.length;
        unmount();
        expect(texDisposeSpy.mock.calls.length).toBe(disposalsAfterStandalone + cycle + 1);
        expect(matDisposeSpy.mock.calls.length).toBeGreaterThan(matsBeforeUnmount);
      }
    } finally {
      getContextSpy.mockRestore();
      texDisposeSpy.mockRestore();
      matDisposeSpy.mockRestore();
      consoleErrorSpy.mockRestore();
    }
  });
});
