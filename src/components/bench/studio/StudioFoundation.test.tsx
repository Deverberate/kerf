import { lazy } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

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
});
