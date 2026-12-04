import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { loadEngine, type RigFitEngine } from "@/core/engine";
import type { StudioFoundationCanvasProps } from "./studio/StudioFoundationCanvas";

vi.mock("./studio/webglSupport", () => ({
  detectWebGLSupport: () => ({
    supported: true,
    contextVersion: "webgl2" as const,
    reason: null,
  }),
}));

vi.mock("./studio/StudioFoundationCanvas", () => ({
  default: function StubStudioFoundationCanvas({
    proof,
    selectedRuleId,
    onSelectRule,
    onReady,
  }: StudioFoundationCanvasProps) {
    // Signal canvas readiness safely without infinite loops; tests assert passed props.
    void onReady;
    return (
      <div
        data-testid="stub-3d-canvas"
        data-selected-rule={selectedRuleId ?? ""}
        data-has-gpu-assembly={String(Boolean(proof?.gpuAssembly))}
      >
        <button type="button" onClick={() => onSelectRule?.("gpu_length")}>
          3D Mesh GPU Length
        </button>
        <button type="button" onClick={() => onSelectRule?.("gpu_thickness")}>
          3D Mesh GPU Thickness
        </button>
        <button type="button" onClick={() => onSelectRule?.("gpu_height")}>
          3D Mesh GPU Height
        </button>
        <button type="button" onClick={() => onSelectRule?.("cooler_height")}>
          3D Gauge Cooler Height
        </button>
        <button type="button" onClick={() => onSelectRule?.("psu_length")}>
          3D Gauge PSU Length
        </button>
      </div>
    );
  },
}));

import { WorkshopShell } from "./WorkshopShell";

let engine: RigFitEngine;

beforeAll(async () => {
  engine = await loadEngine();
});

beforeEach(() => {
  vi.restoreAllMocks();
});

function whyCard(ruleId: string): HTMLElement {
  const card = document.querySelector<HTMLElement>(`[data-why-rule="${ruleId}"]`);
  if (!card) throw new Error(`Missing WHY card for rule ${ruleId}`);
  return card;
}

describe("M5.4c bidirectional WHY ↔ 3D Proof selection connection", () => {
  it("synchronizes 3D → WHY, WHY → 3D, section routing (psu_length/gpu_power), and smart scroll visibility without re-running evaluate", async () => {
    const evalSpy = vi.spyOn(engine, "evaluate");

    render(
      <WorkshopShell
        engineState={{ status: "ready", engine }}
        onRetryEngine={vi.fn()}
      />,
    );

    await screen.findByText(/^Does not fit · \d+ rules$/i);

    // Switch into 3D Studio mode and verify lazy canvas stub mounts with no selection yet.
    fireEvent.click(screen.getByRole("button", { name: /3D Studio/i }));
    const canvasStub = await screen.findByTestId("stub-3d-canvas");
    expect(canvasStub.getAttribute("data-selected-rule")).toBe("");

    const scrollSpy = vi.fn();
    Element.prototype.scrollIntoView = scrollSpy;

    const evalsAfterBoot = evalSpy.mock.calls.length;

    // 1. 3D → WHY: Selecting `psu_length` from 3D opens drawer, routes to Spatial (not Electrical),
    //    highlights WHY card, and scrolls card into view when layout box is off-screen.
    const psuCard = whyCard("psu_length");
    const aside = screen.getByRole("complementary", { name: /Anchored WHY Evidence Drawer/i });
    const scrollContainer = aside.querySelector<HTMLElement>(".overflow-y-auto")!;
    vi.spyOn(scrollContainer, "getBoundingClientRect").mockReturnValue({
      top: 100,
      bottom: 400,
      left: 0,
      right: 360,
      width: 360,
      height: 300,
      x: 0,
      y: 100,
      toJSON: () => ({}),
    });
    vi.spyOn(psuCard, "getBoundingClientRect").mockReturnValue({
      top: 520,
      bottom: 610,
      left: 0,
      right: 340,
      width: 340,
      height: 90,
      x: 0,
      y: 520,
      toJSON: () => ({}),
    });

    fireEvent.click(screen.getByRole("button", { name: "3D Gauge PSU Length" }));

    expect(canvasStub.getAttribute("data-selected-rule")).toBe("psu_length");
    expect(screen.getByRole("button", { name: /WHY Drawer/i }).getAttribute("aria-expanded")).toBe("true");
    expect(within(aside).getByRole("button", { name: /^Spatial$/i }).getAttribute("aria-pressed")).toBe("true");
    expect(within(psuCard).getByRole("button").getAttribute("aria-pressed")).toBe("true");
    expect(scrollSpy).toHaveBeenCalledTimes(1);
    expect(scrollSpy).toHaveBeenCalledWith({ block: "nearest", behavior: "smooth" });

    // Avoid unnecessary scrolling if the next selected card (`gpu_height`) is already inside the viewport.
    scrollSpy.mockClear();
    const heightCard = whyCard("gpu_height");
    vi.spyOn(heightCard, "getBoundingClientRect").mockReturnValue({
      top: 150,
      bottom: 240,
      left: 0,
      right: 340,
      width: 340,
      height: 90,
      x: 0,
      y: 150,
      toJSON: () => ({}),
    });

    fireEvent.click(screen.getByRole("button", { name: "3D Mesh GPU Height" }));
    expect(canvasStub.getAttribute("data-selected-rule")).toBe("gpu_height");
    expect(within(heightCard).getByRole("button").getAttribute("aria-pressed")).toBe("true");
    expect(scrollSpy).not.toHaveBeenCalled();

    // 2. WHY → 3D: Clicking Crosshair on `gpu_thickness` updates 3D canvas & 3D HUD spatial pill.
    const thicknessCard = whyCard("gpu_thickness");
    fireEvent.click(
      within(thicknessCard).getByRole("button", { name: /Select GPU thickness finding/i }),
    );
    expect(canvasStub.getAttribute("data-selected-rule")).toBe("gpu_thickness");
    expect(
      screen.getByRole("button", { name: "Select spatial finding GPU thickness" }).getAttribute("aria-pressed"),
    ).toBe("true");

    // 3. Textual-only selection (`mfg_psu_requirement` & `gpu_power`) routes to Logical & Elec
    //    and discloses absence of 3D geometry without triggering evaluation or fabricating 3D geometry.
    const psuReqTextualBtn = screen.getByRole("button", {
      name: "Select textual finding Manufacturer PSU requirement",
    });
    fireEvent.click(psuReqTextualBtn);
    expect(psuReqTextualBtn.getAttribute("aria-pressed")).toBe("true");
    expect(within(aside).getByRole("button", { name: /^Logical \/ Elec$/i }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(screen.getByRole("status", { name: "Selected finding status" }).textContent).toMatch(
      /no supported 3D proof geometry/i,
    );

    const gpuPowerCard = whyCard("gpu_power");
    fireEvent.click(within(gpuPowerCard).getByRole("button", { name: /Select .* finding/i }));
    expect(
      within(aside).getByRole("button", { name: /^Logical \/ Elec$/i }).getAttribute("aria-pressed"),
    ).toBe("true");

    // Pure selection interactions must NEVER invoke compatibility re-evaluation.
    expect(evalSpy).toHaveBeenCalledTimes(evalsAfterBoot);

    // Selecting `cooler_height` works once a cooler is installed into the Cooler bay.
    fireEvent.click(screen.getByRole("button", { name: /05 Cooler/i }));
    const installCoolerBtn = await screen.findByRole("button", {
      name: /Install .*NH-L9x65/i,
    });
    fireEvent.click(installCoolerBtn);
    await waitFor(() => {
      expect(document.querySelector('[data-why-rule="cooler_height"]')).toBeTruthy();
    });
    fireEvent.click(screen.getByRole("button", { name: "3D Gauge Cooler Height" }));
    expect(canvasStub.getAttribute("data-selected-rule")).toBe("cooler_height");
    expect(within(whyCard("cooler_height")).getByRole("button").getAttribute("aria-pressed")).toBe("true");
  });

  it("preserves selection across 2D/3D switching, drawer close/reopen, and valid GPU swaps; clears when removed", async () => {
    render(
      <WorkshopShell
        engineState={{ status: "ready", engine }}
        onRetryEngine={vi.fn()}
      />,
    );

    await screen.findByText(/^Does not fit · \d+ rules$/i);

    // Select `gpu_length` in 3D, switch to 2D, and back to 3D: selection must survive.
    fireEvent.click(screen.getByRole("button", { name: /3D Studio/i }));
    const canvasStub = await screen.findByTestId("stub-3d-canvas");
    fireEvent.click(screen.getByRole("button", { name: "3D Mesh GPU Length" }));

    expect(screen.getByText(/Selected: gpu_length/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /2D Proof/i }));
    expect(screen.getByText(/Selected: gpu_length/)).toBeTruthy();
    expect(
      within(whyCard("gpu_length")).getByRole("button").getAttribute("aria-pressed"),
    ).toBe("true");

    fireEvent.click(screen.getByRole("button", { name: /3D Studio/i }));
    expect((await screen.findByTestId("stub-3d-canvas")).getAttribute("data-selected-rule")).toBe(
      "gpu_length",
    );

    // Closing drawer keeps bench/3D selection active; re-selecting a rule opens drawer again cleanly.
    fireEvent.click(screen.getByRole("button", { name: /Close WHY evidence drawer/i }));
    expect(screen.getByRole("button", { name: /WHY Drawer/i }).getAttribute("aria-expanded")).toBe("false");
    expect(canvasStub.getAttribute("data-selected-rule")).toBe("gpu_length");

    fireEvent.click(screen.getByRole("button", { name: "3D Mesh GPU Thickness" }));
    expect(screen.getByRole("button", { name: /WHY Drawer/i }).getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText(/Selected: gpu_thickness/)).toBeTruthy();

    // Swapping GPU keeps `gpu_thickness` valid & selected when the new GPU still evaluates it.
    const replaceBtn = await screen.findByRole("button", {
      name: /Replace with .*4070 Ti SUPER/i,
    });
    fireEvent.click(replaceBtn);
    await screen.findByText(/^Fits · \d+ rules$/i);
    expect(screen.getByText(/Selected: gpu_thickness/)).toBeTruthy();
    expect(screen.getByTestId("stub-3d-canvas").getAttribute("data-selected-rule")).toBe(
      "gpu_thickness",
    );

    // Removing the GPU drops `gpu_thickness`, so stale selection clears automatically.
    fireEvent.click(screen.getByRole("button", { name: /Remove .*4070 Ti SUPER/i }));
    fireEvent.click(screen.getByRole("button", { name: /Confirm removing .*4070 Ti SUPER/i }));

    await waitFor(() => {
      expect(screen.queryByText(/Selected: gpu_thickness/)).toBeNull();
    });
    expect(screen.getByTestId("stub-3d-canvas").getAttribute("data-selected-rule")).toBe("");
  });
});
