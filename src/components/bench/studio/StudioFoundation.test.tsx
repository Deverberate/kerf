import { lazy } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import App from "@/App";
import { loadEngine } from "@/core/engine";
import type { BuildState } from "@/core/generated/BuildState";

import { buildCaseProof } from "./caseProof";
import { detectWebGLSupport } from "./webglSupport";
import { WorkshopStudioShell } from "./WorkshopStudioShell";
import type { StudioFoundationCanvasProps } from "./StudioFoundationCanvas";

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
});
