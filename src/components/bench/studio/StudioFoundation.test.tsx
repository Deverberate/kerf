import { lazy, type ReactNode } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";

const r3fMockState = vi.hoisted(() => ({
  invalidate: vi.fn(),
  camera: null as unknown as THREE.PerspectiveCamera,
  controlsTarget: null as unknown as THREE.Vector3,
  controlsUpdate: vi.fn(),
  frameCallbacks: [] as Array<(state: unknown, delta: number) => void>,
  listeners: new Map<string, Set<() => void>>(),
}));

vi.mock("@react-three/fiber", async () => {
  const actual = await vi.importActual<typeof import("@react-three/fiber")>("@react-three/fiber");
  return {
    ...actual,
    Canvas: ({ children }: { children?: ReactNode }) => (
      <div data-testid="mock-r3f-canvas">{children}</div>
    ),
    useThree: (selector?: (state: unknown) => unknown) => {
      const state = {
        gl: {
          domElement: document.createElement("canvas"),
          capabilities: { isWebGL2: true, maxTextureSize: 4096 },
          extensions: { has: () => false, get: () => null },
          compile: vi.fn(),
          getRenderTarget: vi.fn(() => null),
          setRenderTarget: vi.fn(),
          setState: vi.fn(),
          getDrawingBufferSize: vi.fn(() => new THREE.Vector2(800, 420)),
          getPixelRatio: vi.fn(() => 1),
          state: { buffers: { depth: { setMask: vi.fn() } } },
        },
        scene: new THREE.Scene(),
        camera: r3fMockState.camera,
        invalidate: r3fMockState.invalidate,
        raycaster: { params: { Line: { threshold: 1 } } },
      };
      return selector ? selector(state) : state;
    },
    useFrame: (cb: (state: unknown, delta: number) => void) => {
      r3fMockState.frameCallbacks.push(cb);
    },
  };
});

vi.mock("three/examples/jsm/controls/OrbitControls.js", () => ({
  OrbitControls: class {
    enableDamping = false;
    enablePan = true;
    minDistance = 0.4;
    maxDistance = 6.5;
    maxPolarAngle = Math.PI;
    minPolarAngle = 0;
    target = r3fMockState.controlsTarget;
    update = r3fMockState.controlsUpdate;
    addEventListener(event: string, fn: () => void) {
      if (!r3fMockState.listeners.has(event)) {
        r3fMockState.listeners.set(event, new Set());
      }
      r3fMockState.listeners.get(event)!.add(fn);
    }
    removeEventListener(event: string, fn: () => void) {
      r3fMockState.listeners.get(event)?.delete(fn);
    }
    dispose() {}
  },
}));

vi.mock("three/examples/jsm/environments/RoomEnvironment.js", () => ({
  RoomEnvironment: class {
    dispose() {}
  },
}));

import App from "@/App";
import { loadEngine } from "@/core/engine";
import type { BuildState } from "@/core/generated/BuildState";

import { buildCaseProof } from "./caseProof";
import {
  NR200P_EXTERIOR_DISCLOSURE,
  NR200P_ILLUSTRATIVE_DIMENSIONS,
} from "./nr200pGeometry";
import { detectWebGLSupport } from "./webglSupport";
import { WorkshopStudioShell } from "./WorkshopStudioShell";
import StudioFoundationCanvas, {
  CAMERA_SHOT_PRESETS,
  NR200P_EXTERIOR_STAGE_POSITION,
  resolveExteriorRenderState,
  stepCameraTransition,
  type StudioFoundationCanvasProps,
} from "./StudioFoundationCanvas";

describe("M5.1 Rendering Foundation", () => {
  describe("detectWebGLSupport", () => {
    it("detects webgl2 and releases the probe context via WEBGL_lose_context", () => {
      const loseContext = vi.fn();
      const fakeGl = {
        getExtension: vi.fn(() => ({ loseContext })),
      };
      const fakeCanvas = {
        getContext: vi.fn((id: string) => (id === "webgl2" ? fakeGl : null)),
      } as unknown as HTMLCanvasElement;

      const result = detectWebGLSupport(fakeCanvas);

      expect(result).toEqual({
        supported: true,
        contextVersion: "webgl2",
        reason: null,
      });
      expect(fakeGl.getExtension).toHaveBeenCalledWith("WEBGL_lose_context");
      expect(loseContext).toHaveBeenCalledTimes(1);
    });

    it("falls back to webgl1 when webgl2 returns null", () => {
      const fakeGl = { getExtension: vi.fn(() => null) };
      const fakeCanvas = {
        getContext: vi.fn((id: string) => (id === "webgl" ? fakeGl : null)),
      } as unknown as HTMLCanvasElement;

      const result = detectWebGLSupport(fakeCanvas);

      expect(result).toEqual({
        supported: true,
        contextVersion: "webgl",
        reason: null,
      });
    });

    it("reports unsupported safely when getContext returns null or throws", () => {
      const nullCanvas = {
        getContext: vi.fn(() => null),
      } as unknown as HTMLCanvasElement;
      expect(detectWebGLSupport(nullCanvas).supported).toBe(false);

      const throwingCanvas = {
        getContext: vi.fn(() => {
          throw new Error("Driver blocked WebGL");
        }),
      } as unknown as HTMLCanvasElement;
      const threwResult = detectWebGLSupport(throwingCanvas);
      expect(threwResult.supported).toBe(false);
      expect(threwResult.reason).toContain("threw");
    });
  });

  describe("WorkshopStudioShell lifecycle & fallback", () => {
    it("skips loading 3D studio and mounts functional 2D fallback when WebGL is unsupported", () => {
      const studioSpy = vi.fn(() => <div data-testid="studio-canvas" />);
      const onSwitchTo2D = vi.fn();

      render(
        <WorkshopStudioShell
          webglCheck={() => ({
            supported: false,
            contextVersion: null,
            reason: "No WebGL GPU context available in headless mode.",
          })}
          StudioCanvasComponent={studioSpy}
          onSwitchTo2D={onSwitchTo2D}
          renderFallbackProof={() => (
            <div role="region" aria-label="Orthographic physical proof">
              Live 2D Proof Fallback
            </div>
          )}
        />,
      );

      expect(studioSpy).not.toHaveBeenCalled();
      expect(screen.getByText(/WebGL unavailable/i)).toBeTruthy();
      expect(screen.getByRole("region", { name: "Orthographic physical proof" })).toBeTruthy();

      fireEvent.click(screen.getByRole("button", { name: /Use 2D Proof/i }));
      expect(onSwitchTo2D).toHaveBeenCalledTimes(1);
    });

    it("shows loading fallback while lazy 3D chunk resolves and cleans up on unmount", async () => {
      let resolveModule!: (mod: {
        default: (props: StudioFoundationCanvasProps) => React.JSX.Element;
      }) => void;
      const pendingPromise = new Promise<{
        default: (props: StudioFoundationCanvasProps) => React.JSX.Element;
      }>((resolve) => {
        resolveModule = resolve;
      });
      const unmountSpy = vi.fn();

      const FakeLazyCanvas = lazy(() => pendingPromise);

      const { unmount } = render(
        <WorkshopStudioShell
          webglCheck={() => ({ supported: true, contextVersion: "webgl2", reason: null })}
          StudioCanvasComponent={FakeLazyCanvas}
          onSwitchTo2D={() => {}}
          renderFallbackProof={() => <div>2D Proof</div>}
        />,
      );

      expect(screen.getByText(/Loading 3D Studio Engine/i)).toBeTruthy();

      await act(async () => {
        const LoadedStub = ({ onReady }: StudioFoundationCanvasProps) => {
          void onReady;
          return <div data-testid="resolved-3d-canvas">Studio Ready</div>;
        };
        resolveModule({
          default: (props) => {
            // Attach unmount spy via ref callback on child element.
            return (
              <div
                ref={(el) => {
                  if (!el) unmountSpy();
                }}
              >
                <LoadedStub {...props} />
              </div>
            );
          },
        });
      });

      await waitFor(() => {
        expect(screen.getByTestId("resolved-3d-canvas")).toBeTruthy();
      });

      unmount();
      expect(unmountSpy).toHaveBeenCalled();
    });

    it("catches initialization errors in StudioErrorBoundary with functional 2D proof and Retry recovery", () => {
      let shouldThrow = true;
      const ThrowOnInitCanvas = () => {
        if (shouldThrow) {
          throw new Error("Simulated WebGLRenderer creation failure");
        }
        return <div data-testid="recovered-3d-canvas">Recovered Studio</div>;
      };

      // Silence expected React ErrorBoundary console noise during negative test.
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      render(
        <WorkshopStudioShell
          webglCheck={() => ({ supported: true, contextVersion: "webgl2", reason: null })}
          StudioCanvasComponent={ThrowOnInitCanvas}
          onSwitchTo2D={() => {}}
          renderFallbackProof={() => (
            <div role="region" aria-label="Orthographic physical proof">
              Interactive 2D Fallback
            </div>
          )}
        />,
      );

      expect(screen.getByText(/3D Studio initialization failed/i)).toBeTruthy();
      expect(screen.getByText(/Simulated WebGLRenderer creation failure/i)).toBeTruthy();
      expect(screen.getByRole("region", { name: "Orthographic physical proof" })).toBeTruthy();

      shouldThrow = false;
      fireEvent.click(screen.getByRole("button", { name: /Retry 3D/i }));
      expect(screen.getByTestId("recovered-3d-canvas")).toBeTruthy();

      errorSpy.mockRestore();
    });

    it("falls back to interactive 2D proof on webglcontextlost and supports Retry recovery", () => {
      const StubCanvas = ({ onContextLost }: StudioFoundationCanvasProps) => (
        <div>
          <button type="button" onClick={onContextLost}>
            Simulate Lost Context
          </button>
        </div>
      );

      render(
        <WorkshopStudioShell
          webglCheck={() => ({ supported: true, contextVersion: "webgl2", reason: null })}
          StudioCanvasComponent={StubCanvas}
          onSwitchTo2D={() => {}}
          renderFallbackProof={() => (
            <div role="region" aria-label="Orthographic physical proof">
              Live 2D Proof During Context Loss
            </div>
          )}
        />,
      );

      fireEvent.click(screen.getByRole("button", { name: /Simulate Lost Context/i }));
      expect(screen.getByText(/WebGL context lost/i)).toBeTruthy();
      expect(screen.getByRole("region", { name: "Orthographic physical proof" })).toBeTruthy();

      fireEvent.click(screen.getByRole("button", { name: /Retry 3D/i }));
      expect(screen.getByRole("button", { name: /Simulate Lost Context/i })).toBeTruthy();
    });
  });

  describe("M5.4b workshop proof integration", () => {
    it("displays evaluated components, provenance, spatial vs textual separation, and forwards proof props cleanly", async () => {
      const engine = await loadEngine();
      const partsById = new Map(engine.parts().map((p) => [p.id, structuredClone(p)]));
      const build: BuildState = {
        case: "case-cm-nr200p",
        motherboard: "mb-asus-rog-strix-b650e-i",
        cpu: "cpu-amd-ryzen-5-7600",
        cooler: "cooler-noctua-nh-l9x65",
        memory: "mem-gskill-trident-z5-32gb",
        gpu: "gpu-msi-rtx-4090-suprim-x",
        psu: "psu-corsair-sf750",
        gpu_orientation: "horizontal",
        panel_mode: "tempered_glass",
        uses_riser: false,
        bios_pcie_link_speed: "unknown",
      };
      const evaluation = engine.evaluate(build);
      const proof = buildCaseProof({
        casePart: partsById.get(build.case!)!,
        gpuPart: partsById.get(build.gpu!)!,
        coolerPart: partsById.get(build.cooler!)!,
        psuPart: partsById.get(build.psu!)!,
        evaluation,
      });

      const receivedProps = vi.fn();
      const onSelectRule = vi.fn();
      const StubCanvas = (props: StudioFoundationCanvasProps) => {
        receivedProps(props);
        return (
          <button type="button" onClick={() => props.onSelectRule?.("gpu_length")}>
            Stub 3D Mesh
          </button>
        );
      };

      render(
        <WorkshopStudioShell
          proof={proof}
          partsById={partsById}
          selectedRuleId="gpu_thickness"
          onSelectRule={onSelectRule}
          webglCheck={() => ({ supported: true, contextVersion: "webgl2", reason: null })}
          StudioCanvasComponent={StubCanvas}
          onSwitchTo2D={() => {}}
          renderFallbackProof={() => <div>2D Proof</div>}
        />,
      );

      expect(screen.getByText(/MasterBox NR200P · GeForce RTX 4090 SUPRIM X 24G/)).toBeTruthy();
      expect(screen.getByText(/Manufacturer specs \(not OEM CAD\)/)).toBeTruthy();
      expect(screen.getByText(/coolermaster\.com/i)).toBeTruthy();
      expect(screen.getByText(/msi\.com/i)).toBeTruthy();
      expect(screen.getByText(/Breach volumes show measured clearance excess/)).toBeTruthy();

      const disclosures = screen.getByLabelText("3D studio proof disclosures");
      expect(disclosures.textContent).toContain("Spatial (5):");
      expect(disclosures.textContent).toContain("GPU length (Z): 336.0 mm/330.0 mm (+6.0 mm)");
      expect(disclosures.textContent).toContain("GPU thickness (X): 78.0 mm/60.0 mm (+18.0 mm)");
      expect(disclosures.textContent).toContain("GPU height (Y): 142.0 mm/156.0 mm (−14.0 mm)");
      expect(disclosures.textContent).toContain("Textual-only (8):");
      expect(disclosures.textContent).toContain("Manufacturer PSU requirement: 750 W/850 W");

      expect(receivedProps).toHaveBeenCalledWith(
        expect.objectContaining({
          proof,
          selectedRuleId: "gpu_thickness",
        }),
      );

      fireEvent.click(screen.getByRole("button", { name: "Stub 3D Mesh" }));
      expect(onSelectRule).toHaveBeenCalledWith("gpu_length");
    });

    it("shows omission notice when GPU geometry is suppressed (disputed/missing) and keeps App 2D fallback interactive", async () => {
      const engine = await loadEngine();
      const partsById = new Map(engine.parts().map((p) => [p.id, structuredClone(p)]));
      const disputedEval = structuredClone(
        engine.evaluate({
          case: "case-cm-nr200p",
          gpu: "gpu-msi-rtx-4090-suprim-x",
          cooler: "cooler-noctua-nh-l9x65",
          psu: "psu-corsair-sf750",
        }),
      );
      disputedEval.rules.find((r) => r.rule_id === "gpu_length")!.evidence!.disputed = true;

      const omittedProof = buildCaseProof({
        casePart: partsById.get("case-cm-nr200p")!,
        gpuPart: partsById.get("gpu-msi-rtx-4090-suprim-x")!,
        coolerPart: partsById.get("cooler-noctua-nh-l9x65")!,
        psuPart: partsById.get("psu-corsair-sf750")!,
        evaluation: disputedEval,
      });

      render(
        <WorkshopStudioShell
          proof={omittedProof}
          partsById={partsById}
          webglCheck={() => ({ supported: true, contextVersion: "webgl2", reason: null })}
          StudioCanvasComponent={() => <div data-testid="omitted-canvas" />}
          onSwitchTo2D={() => {}}
          renderFallbackProof={() => <div>2D Proof</div>}
        />,
      );

      expect(screen.getByText(/3D GPU envelope omitted:/i)).toBeTruthy();

      // App integration check: switching to 3D Studio in jsdom (no WebGL) preserves functional 2D proof.
      render(<App />);
      await screen.findByText(/Canonical BuildState · Rust WASM v4/i);
      fireEvent.click(screen.getByRole("button", { name: /3D Studio/i }));
      expect(screen.getByText(/WebGL unavailable/i)).toBeTruthy();
      expect(screen.getByRole("region", { name: "Orthographic physical proof" })).toBeTruthy();
    });

    it("supports interactive spatial and textual HUD pills with non-spatial selection disclosure", async () => {
      const engine = await loadEngine();
      const partsById = new Map(engine.parts().map((p) => [p.id, structuredClone(p)]));
      const build: BuildState = {
        case: "case-cm-nr200p",
        motherboard: "mb-asus-rog-strix-b650e-i",
        cpu: "cpu-amd-ryzen-5-7600",
        cooler: "cooler-noctua-nh-l9x65",
        memory: "mem-gskill-trident-z5-32gb",
        gpu: "gpu-msi-rtx-4090-suprim-x",
        psu: "psu-corsair-sf750",
        gpu_orientation: "horizontal",
        panel_mode: "tempered_glass",
        uses_riser: false,
        bios_pcie_link_speed: "unknown",
      };
      const evaluation = engine.evaluate(build);
      const proof = buildCaseProof({
        casePart: partsById.get(build.case!)!,
        gpuPart: partsById.get(build.gpu!)!,
        coolerPart: partsById.get(build.cooler!)!,
        psuPart: partsById.get(build.psu!)!,
        evaluation,
      });

      const onSelectRule = vi.fn();
      const { rerender } = render(
        <WorkshopStudioShell
          proof={proof}
          partsById={partsById}
          selectedRuleId="gpu_length"
          onSelectRule={onSelectRule}
          webglCheck={() => ({ supported: true, contextVersion: "webgl2", reason: null })}
          StudioCanvasComponent={() => <div data-testid="canvas-stub" />}
          onSwitchTo2D={() => {}}
          renderFallbackProof={() => <div>2D Proof</div>}
        />,
      );

      const spatialBtn = screen.getByRole("button", {
        name: "Select spatial finding GPU length",
      });
      const textualBtn = screen.getByRole("button", {
        name: "Select textual finding Manufacturer PSU requirement",
      });

      expect(spatialBtn.getAttribute("aria-pressed")).toBe("true");
      expect(textualBtn.getAttribute("aria-pressed")).toBe("false");
      expect(screen.getByRole("status", { name: "Selected finding status" }).textContent).toMatch(
        /Highlighted in 3D proof \(Z axis/i,
      );

      fireEvent.click(textualBtn);
      expect(onSelectRule).toHaveBeenCalledWith("mfg_psu_requirement");

      rerender(
        <WorkshopStudioShell
          proof={proof}
          partsById={partsById}
          selectedRuleId="mfg_psu_requirement"
          onSelectRule={onSelectRule}
          webglCheck={() => ({ supported: true, contextVersion: "webgl2", reason: null })}
          StudioCanvasComponent={() => <div data-testid="canvas-stub" />}
          onSwitchTo2D={() => {}}
          renderFallbackProof={() => <div>2D Proof</div>}
        />,
      );

      expect(spatialBtn.getAttribute("aria-pressed")).toBe("false");
      expect(textualBtn.getAttribute("aria-pressed")).toBe("true");
      const status = screen.getByRole("status", { name: "Selected finding status" });
      expect(status.textContent).toContain("Manufacturer PSU requirement");
      expect(status.textContent).toContain("INCOMPATIBLE");
      expect(status.textContent).toMatch(/Available in WHY drawer; no supported 3D proof geometry/i);
    });
  });

  describe("M5.6b NR200P exterior integration", () => {
    it("resolves exterior presentation strictly for NR200P and settles camera transition helpers deterministically", async () => {
      const engine = await loadEngine();
      const partsById = new Map(engine.parts().map((p) => [p.id, structuredClone(p)]));

      const nrBuild: BuildState = {
        case: "case-cm-nr200p",
        motherboard: "mb-asus-rog-strix-b650e-i",
        cpu: "cpu-amd-ryzen-5-7600",
        cooler: "cooler-noctua-nh-l9x65",
        memory: "mem-gskill-trident-z5-32gb",
        gpu: "gpu-msi-rtx-4070-ti-super-ventus-3x",
        psu: "psu-corsair-sf750",
        gpu_orientation: "horizontal",
        panel_mode: "tempered_glass",
        uses_riser: false,
      };
      const nrProof = buildCaseProof({
        casePart: partsById.get("case-cm-nr200p")!,
        gpuPart: partsById.get(nrBuild.gpu!)!,
        coolerPart: partsById.get(nrBuild.cooler!)!,
        psuPart: partsById.get(nrBuild.psu!)!,
        evaluation: engine.evaluate(nrBuild),
      });

      const q58Build: BuildState = { ...nrBuild, case: "case-lian-li-q58", uses_riser: true };
      const q58Proof = buildCaseProof({
        casePart: partsById.get("case-lian-li-q58")!,
        gpuPart: partsById.get(q58Build.gpu!)!,
        coolerPart: partsById.get(q58Build.cooler!)!,
        psuPart: partsById.get(q58Build.psu!)!,
        evaluation: engine.evaluate(q58Build),
      });

      const emptyCaseProof = buildCaseProof({
        casePart: null,
        gpuPart: partsById.get(nrBuild.gpu!)!,
        coolerPart: partsById.get(nrBuild.cooler!)!,
        psuPart: partsById.get(nrBuild.psu!)!,
        evaluation: engine.evaluate({ ...nrBuild, case: null }),
      });

      // Only NR200P renders exterior; Cutaway shows TG window, hides opaque steel primary panel, and ghosts opposite panel for Cooler & RAM visibility.
      expect(resolveExteriorRenderState(nrProof, "tempered_glass", "cutaway")).toEqual({
        shouldRender: true,
        panelMode: "tempered_glass",
        showPrimarySidePanel: true,
        primaryPanelOpacity: 1,
        oppositePanelOpacity: 0.16,
      });
      expect(resolveExteriorRenderState(nrProof, "steel", "cutaway")).toEqual({
        shouldRender: true,
        panelMode: "steel",
        showPrimarySidePanel: false,
        primaryPanelOpacity: 0,
        oppositePanelOpacity: 0.16,
      });
      expect(resolveExteriorRenderState(nrProof, "steel", "assembled")).toEqual({
        shouldRender: true,
        panelMode: "steel",
        showPrimarySidePanel: true,
        primaryPanelOpacity: 1,
        oppositePanelOpacity: 1,
      });
      // Visual stage seats lower interior frame rail top flush at PLINTH_TOP_Y_M (0.005 m) without touching ProofScene.
      expect(
        NR200P_EXTERIOR_STAGE_POSITION[1] +
          NR200P_ILLUSTRATIVE_DIMENSIONS.footHeightM +
          NR200P_ILLUSTRATIVE_DIMENSIONS.frameBeamThicknessM,
      ).toBeCloseTo(0.005, 6);
      expect(resolveExteriorRenderState(nrProof, "tempered_glass", "proof_only").shouldRender).toBe(false);
      expect(resolveExteriorRenderState(q58Proof, "tempered_glass", "cutaway").shouldRender).toBe(false);
      expect(resolveExteriorRenderState(emptyCaseProof, "tempered_glass", "cutaway").shouldRender).toBe(false);

      // Shot presets and stepCameraTransition math
      expect(Object.keys(CAMERA_SHOT_PRESETS)).toEqual([
        "overview",
        "gpu_bay",
        "cooler_bay",
        "psu_bay",
      ]);
      const mid = stepCameraTransition(0.14, 0.04, 0.36);
      expect(mid.done).toBe(false);
      expect(mid.easedT).toBeCloseTo(0.5, 5);
      // Verify single-step delta clamping (0.50 s delta capped to 0.05 s step)
      const clamped = stepCameraTransition(0, 0.50, 0.36);
      expect(clamped.nextElapsed).toBeCloseTo(0.05, 5);
      expect(clamped.done).toBe(false);
      const end = stepCameraTransition(0.32, 0.05, 0.36);
      expect(end.done).toBe(true);
      expect(end.easedT).toBe(1);
    });

    it("manages Cutaway/Assembled/Proof Only modes in WorkshopStudioShell without changing proof, verdict, or selected rule", async () => {
      const engine = await loadEngine();
      const partsById = new Map(engine.parts().map((p) => [p.id, structuredClone(p)]));
      const build: BuildState = {
        case: "case-cm-nr200p",
        motherboard: "mb-asus-rog-strix-b650e-i",
        cpu: "cpu-amd-ryzen-5-7600",
        cooler: "cooler-noctua-nh-l9x65",
        memory: "mem-gskill-trident-z5-32gb",
        gpu: "gpu-msi-rtx-4090-suprim-x",
        psu: "psu-corsair-sf750",
        gpu_orientation: "horizontal",
        panel_mode: "steel",
        uses_riser: false,
      };
      const evaluation = engine.evaluate(build);
      const nrProof = buildCaseProof({
        casePart: partsById.get(build.case!)!,
        gpuPart: partsById.get(build.gpu!)!,
        coolerPart: partsById.get(build.cooler!)!,
        psuPart: partsById.get(build.psu!)!,
        evaluation,
      });

      const received = vi.fn();
      const StubCanvas = (props: StudioFoundationCanvasProps) => {
        received(props);
        return <div data-testid="m56b-stub" />;
      };

      const { rerender } = render(
        <WorkshopStudioShell
          proof={nrProof}
          partsById={partsById}
          panelMode="steel"
          activeShot="gpu_bay"
          selectedRuleId="gpu_length"
          onSelectRule={vi.fn()}
          webglCheck={() => ({ supported: true, contextVersion: "webgl2", reason: null })}
          StudioCanvasComponent={StubCanvas}
          onSwitchTo2D={() => {}}
          renderFallbackProof={() => <div>2D Proof</div>}
        />,
      );

      // Cutaway is default; disclosure clarifies non-OEM CAD silhouette.
      const cutawayBtn = screen.getByRole("button", { name: "Cutaway" });
      const assembledBtn = screen.getByRole("button", { name: "Assembled" });
      const proofOnlyBtn = screen.getByRole("button", { name: "Proof Only" });
      expect(cutawayBtn.getAttribute("aria-pressed")).toBe("true");
      expect(screen.getByText(/not OEM CAD or manufacturer-verified exterior tolerances/i)).toBeTruthy();
      expect(received).toHaveBeenLastCalledWith(
        expect.objectContaining({
          panelMode: "steel",
          activeShot: "gpu_bay",
          presentationMode: "cutaway",
          selectedRuleId: "gpu_length",
        }),
      );

      // Switching modes leaves verdict, measurements, and selectedRuleId unchanged.
      const snapshotText = () => ({
        status: screen.getByRole("status", { name: "Selected finding status" }).textContent,
        lenBtn: screen.getByRole("button", { name: "Select spatial finding GPU length" }).textContent,
      });
      const beforeSwitch = snapshotText();

      fireEvent.click(assembledBtn);
      expect(assembledBtn.getAttribute("aria-pressed")).toBe("true");
      expect(screen.getByText(/Assembled view is visual presentation only/i)).toBeTruthy();
      expect(received).toHaveBeenLastCalledWith(
        expect.objectContaining({ presentationMode: "assembled", panelMode: "steel" }),
      );
      expect(snapshotText()).toEqual(beforeSwitch);

      fireEvent.click(proofOnlyBtn);
      expect(proofOnlyBtn.getAttribute("aria-pressed")).toBe("true");
      expect(screen.queryByText(NR200P_EXTERIOR_DISCLOSURE.summary)).toBeNull();
      expect(received).toHaveBeenLastCalledWith(
        expect.objectContaining({ presentationMode: "proof_only" }),
      );
      expect(snapshotText()).toEqual(beforeSwitch);

      // Non-NR200P case omits NR200P exterior mode buttons and disclosure.
      const q58Proof = buildCaseProof({
        casePart: partsById.get("case-lian-li-q58")!,
        gpuPart: partsById.get(build.gpu!)!,
        coolerPart: partsById.get(build.cooler!)!,
        psuPart: partsById.get(build.psu!)!,
        evaluation: engine.evaluate({ ...build, case: "case-lian-li-q58", uses_riser: true }),
      });
      rerender(
        <WorkshopStudioShell
          proof={q58Proof}
          partsById={partsById}
          panelMode="tempered_glass"
          activeShot="overview"
          selectedRuleId="gpu_length"
          onSelectRule={vi.fn()}
          webglCheck={() => ({ supported: true, contextVersion: "webgl2", reason: null })}
          StudioCanvasComponent={StubCanvas}
          onSwitchTo2D={() => {}}
          renderFallbackProof={() => <div>2D Proof</div>}
        />,
      );
      expect(screen.queryByRole("group", { name: "3D exterior presentation mode" })).toBeNull();
    });

    it("renders Nr200pExterior in StudioFoundationCanvas for NR200P only, switches panel variants, and transitions camera shots cleanly", async () => {
      const pmremSpy = vi
        .spyOn(THREE.PMREMGenerator.prototype, "fromScene")
        .mockReturnValue({ texture: new THREE.Texture(), dispose: vi.fn() } as unknown as THREE.WebGLRenderTarget);
      const pmremCompileSpy = vi
        .spyOn(THREE.PMREMGenerator.prototype, "compileEquirectangularShader")
        .mockImplementation(() => {});
      const pmremDisposeSpy = vi
        .spyOn(THREE.PMREMGenerator.prototype, "dispose")
        .mockImplementation(() => {});
      const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      const origMatchMedia = window.matchMedia;
      let reducedMatches = false;
      window.matchMedia = vi.fn().mockImplementation((query: string) => ({
        matches: reducedMatches,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })) as unknown as typeof window.matchMedia;

      const engine = await loadEngine();
      const partsById = new Map(engine.parts().map((p) => [p.id, structuredClone(p)]));
      const baseBuild: BuildState = {
        case: "case-cm-nr200p",
        motherboard: "mb-asus-rog-strix-b650e-i",
        cpu: "cpu-amd-ryzen-5-7600",
        cooler: "cooler-noctua-nh-l9x65",
        memory: "mem-gskill-trident-z5-32gb",
        gpu: "gpu-msi-rtx-4070-ti-super-ventus-3x",
        psu: "psu-corsair-sf750",
        gpu_orientation: "horizontal",
        panel_mode: "tempered_glass",
        uses_riser: false,
      };
      const nrProof = buildCaseProof({
        casePart: partsById.get("case-cm-nr200p")!,
        gpuPart: partsById.get(baseBuild.gpu!)!,
        coolerPart: partsById.get(baseBuild.cooler!)!,
        psuPart: partsById.get(baseBuild.psu!)!,
        evaluation: engine.evaluate(baseBuild),
      });

      r3fMockState.camera = new THREE.PerspectiveCamera();
      r3fMockState.controlsTarget = new THREE.Vector3();
      r3fMockState.invalidate.mockClear();
      r3fMockState.frameCallbacks = [];

      const { container, rerender, unmount } = render(
        <StudioFoundationCanvas
          proof={nrProof}
          panelMode="tempered_glass"
          activeShot="overview"
          presentationMode="cutaway"
          onContextLost={vi.fn()}
          onContextRestored={vi.fn()}
        />,
      );

      // NR200P Cutaway + TG mounts exterior shell + glass panel alongside proof stage.
      expect(container.querySelector('group[name="nr200p-exterior-visual-shell"]')).toBeTruthy();
      expect(container.querySelector('group[name="nr200p-primary-panel-tempered_glass"]')).toBeTruthy();
      expect(container.querySelector('group[name="engine-proof-stage"]')).toBeTruthy();

      // Switch to Assembled + Steel -> steel panel mounts.
      rerender(
        <StudioFoundationCanvas
          proof={nrProof}
          panelMode="steel"
          activeShot="overview"
          presentationMode="assembled"
          onContextLost={vi.fn()}
          onContextRestored={vi.fn()}
        />,
      );
      expect(container.querySelector('group[name="nr200p-primary-panel-steel"]')).toBeTruthy();

      // Switch to Proof Only -> exterior removed completely, proof stage untouched.
      rerender(
        <StudioFoundationCanvas
          proof={nrProof}
          panelMode="steel"
          activeShot="overview"
          presentationMode="proof_only"
          onContextLost={vi.fn()}
          onContextRestored={vi.fn()}
        />,
      );
      expect(container.querySelector('group[name="nr200p-exterior-visual-shell"]')).toBeNull();
      expect(container.querySelector('group[name="engine-proof-stage"]')).toBeTruthy();

      // Non-NR200P and missing case -> exterior does not render even in Cutaway mode.
      const q58Proof = buildCaseProof({
        casePart: partsById.get("case-lian-li-q58")!,
        gpuPart: partsById.get(baseBuild.gpu!)!,
        coolerPart: partsById.get(baseBuild.cooler!)!,
        psuPart: partsById.get(baseBuild.psu!)!,
        evaluation: engine.evaluate({ ...baseBuild, case: "case-lian-li-q58", uses_riser: true }),
      });
      rerender(
        <StudioFoundationCanvas
          proof={q58Proof}
          panelMode="tempered_glass"
          activeShot="overview"
          presentationMode="cutaway"
          onContextLost={vi.fn()}
          onContextRestored={vi.fn()}
        />,
      );
      expect(container.querySelector('group[name="nr200p-exterior-visual-shell"]')).toBeNull();

      const missingCaseProof = buildCaseProof({
        casePart: null,
        gpuPart: partsById.get(baseBuild.gpu!)!,
        coolerPart: partsById.get(baseBuild.cooler!)!,
        psuPart: partsById.get(baseBuild.psu!)!,
        evaluation: engine.evaluate({ ...baseBuild, case: null }),
      });
      rerender(
        <StudioFoundationCanvas
          proof={missingCaseProof}
          panelMode="tempered_glass"
          activeShot="overview"
          presentationMode="cutaway"
          onContextLost={vi.fn()}
          onContextRestored={vi.fn()}
        />,
      );
      expect(container.querySelector('group[name="nr200p-exterior-visual-shell"]')).toBeNull();

      // Smooth camera transition + rapid shot change -> latest shot wins and stops invalidating when settled.
      rerender(
        <StudioFoundationCanvas
          proof={nrProof}
          panelMode="tempered_glass"
          activeShot="gpu_bay"
          presentationMode="cutaway"
          onContextLost={vi.fn()}
          onContextRestored={vi.fn()}
        />,
      );
      rerender(
        <StudioFoundationCanvas
          proof={nrProof}
          panelMode="tempered_glass"
          activeShot="psu_bay"
          presentationMode="cutaway"
          onContextLost={vi.fn()}
          onContextRestored={vi.fn()}
        />,
      );
      const latestFrame = r3fMockState.frameCallbacks[r3fMockState.frameCallbacks.length - 1]!;
      // Advance >= 0.40s across frames to settle transition
      for (let i = 0; i < 10; i++) {
        latestFrame({}, 0.05);
      }
      expect(r3fMockState.camera.position.x).toBeCloseTo(CAMERA_SHOT_PRESETS.psu_bay.position[0], 4);
      expect(r3fMockState.camera.position.y).toBeCloseTo(CAMERA_SHOT_PRESETS.psu_bay.position[1], 4);
      expect(r3fMockState.camera.position.z).toBeCloseTo(CAMERA_SHOT_PRESETS.psu_bay.position[2], 4);
      expect(r3fMockState.controlsTarget.x).toBeCloseTo(CAMERA_SHOT_PRESETS.psu_bay.target[0], 4);

      // Manual orbit drift followed by reselecting the active shot (bumped shotRevision) restores preset framing.
      r3fMockState.camera.position.set(0.95, 0.55, 0.95);
      rerender(
        <StudioFoundationCanvas
          proof={nrProof}
          panelMode="tempered_glass"
          activeShot="psu_bay"
          shotRevision={1}
          presentationMode="cutaway"
          onContextLost={vi.fn()}
          onContextRestored={vi.fn()}
        />,
      );
      for (let i = 0; i < 10; i++) {
        latestFrame({}, 0.05);
      }
      expect(r3fMockState.camera.position.x).toBeCloseTo(CAMERA_SHOT_PRESETS.psu_bay.position[0], 4);
      expect(r3fMockState.camera.position.z).toBeCloseTo(CAMERA_SHOT_PRESETS.psu_bay.position[2], 4);

      const invalidatesAfterSettle = r3fMockState.invalidate.mock.calls.length;
      latestFrame({}, 0.05);
      expect(r3fMockState.invalidate.mock.calls.length).toBe(invalidatesAfterSettle);

      // Reduced motion -> immediate snap on shot change with no per-frame interpolation needed.
      reducedMatches = true;
      rerender(
        <StudioFoundationCanvas
          proof={nrProof}
          panelMode="tempered_glass"
          activeShot="cooler_bay"
          shotRevision={1}
          presentationMode="cutaway"
          onContextLost={vi.fn()}
          onContextRestored={vi.fn()}
        />,
      );
      expect(r3fMockState.camera.position.x).toBeCloseTo(
        CAMERA_SHOT_PRESETS.cooler_bay.position[0],
        4,
      );
      expect(r3fMockState.controlsTarget.x).toBeCloseTo(
        CAMERA_SHOT_PRESETS.cooler_bay.target[0],
        4,
      );

      unmount();
      window.matchMedia = origMatchMedia;
      pmremSpy.mockRestore();
      pmremCompileSpy.mockRestore();
      pmremDisposeSpy.mockRestore();
      consoleErrorSpy.mockRestore();
    });
  });
});
