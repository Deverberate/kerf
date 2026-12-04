import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { loadEngine, type RigFitEngine } from "@/core/engine";
import type { BuildEvaluation } from "@/core/generated/BuildEvaluation";
import type { BuildState } from "@/core/generated/BuildState";
import type { Component } from "@/core/generated/Component";

import { FirstRunBrief } from "./FirstRunBrief";
import { ProofProjections } from "./ProofProjections";
import type { OrthographicViewId } from "./orthographicProof";

/**
 * M4.4e — physical proof experience.
 *
 * These tests drive the real Rust/WASM evaluation of the real initial build, so
 * every figure asserted below is the engine's own `Evidence`; nothing is stubbed.
 */

let engine: RigFitEngine;
let partsById: Map<string, Component>;
let rejectEvaluation: BuildEvaluation;
let fitEvaluation: BuildEvaluation;

const REJECT: BuildState = {
  case: "case-cm-nr200p",
  motherboard: "mb-asus-rog-strix-b650e-i",
  cpu: "cpu-amd-ryzen-5-7600",
  cooler: "cooler-noctua-nh-u12s",
  memory: "mem-gskill-trident-z5-32gb",
  gpu: "gpu-msi-rtx-4090-suprim-x",
  psu: "psu-corsair-sf750",
  gpu_orientation: "horizontal",
  panel_mode: "steel",
  uses_riser: null,
  bios_pcie_link_speed: "unknown",
};

const FIT: BuildState = {
  ...REJECT,
  cooler: "cooler-noctua-nh-l9x65",
  gpu: "gpu-msi-rtx-4070-ti-super-ventus-3x",
};

beforeAll(async () => {
  engine = await loadEngine();
  partsById = new Map(engine.parts().map((part) => [part.id, structuredClone(part)]));
  rejectEvaluation = engine.evaluate(REJECT);
  fitEvaluation = engine.evaluate(FIT);
});

function Harness({
  build = REJECT,
  evaluation = rejectEvaluation,
  initialView = "front",
  initialRule = null,
  layout = "desktop",
}: {
  build?: BuildState;
  evaluation?: BuildEvaluation;
  initialView?: OrthographicViewId;
  initialRule?: string | null;
  layout?: "desktop" | "mobile";
}) {
  const [view, setView] = useState<OrthographicViewId>(initialView);
  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(initialRule);

  return (
    <ProofProjections
      build={build}
      evaluation={evaluation}
      partsById={partsById}
      activeView={view}
      onSelectView={setView}
      selectedRuleId={selectedRuleId}
      onSelectRule={setSelectedRuleId}
      layout={layout}
    />
  );
}

function figure(name: RegExp) {
  return screen.getByRole("figure", { name });
}

function annotation(ruleId: string) {
  return document.querySelector<HTMLButtonElement>(`[data-proof-annotation="${ruleId}"]`);
}

describe("M4.4e desktop composition — hero plus two synchronised companions", () => {
  it("renders all three orthographic views with the selected one as hero", () => {
    render(<Harness />);

    expect(screen.getByRole("region", { name: "Orthographic physical proof" })).toBeTruthy();

    const front = figure(/Front elevation projection \(X–Y\)/);
    const side = figure(/Side elevation projection \(Z–Y\)/);
    const top = figure(/Top plan projection \(X–Z\)/);

    expect(within(front).getByText(/Hero · Front/)).toBeTruthy();
    expect(within(side).getByText(/Companion · Side/)).toBeTruthy();
    expect(within(top).getByText(/Companion · Top/)).toBeTruthy();

    const viewButtons = within(screen.getByRole("group", { name: "Projection view" })).getAllByRole(
      "button",
    );
    expect(viewButtons.map((button) => button.getAttribute("aria-pressed"))).toEqual([
      "true",
      "false",
      "false",
    ]);
  });

  it("promotes a selected view to hero while the other two stay as companions", () => {
    render(<Harness />);

    fireEvent.click(screen.getByRole("button", { name: /^Side/ }));

    expect(within(figure(/Side elevation projection \(Z–Y\)/)).getByText(/Hero · Side/)).toBeTruthy();
    expect(
      within(figure(/Front elevation projection \(X–Y\)/)).getByText(/Companion · Front/),
    ).toBeTruthy();
    expect(within(figure(/Top plan projection \(X–Z\)/)).getByText(/Companion · Top/)).toBeTruthy();

    const sideButton = screen.getByRole("button", { name: /^Side/ });
    expect(sideButton.getAttribute("aria-pressed")).toBe("true");
    expect(sideButton.getAttribute("data-proof-view")).toBe("side");
  });

  it("projects only the axes each view owns", () => {
    render(<Harness />);

    const front = figure(/Front elevation/);
    const side = figure(/Side elevation/);
    const top = figure(/Top plan/);

    // Front X–Y: thickness, GPU height, cooler height — never length.
    expect(within(front).getByRole("button", { name: /GPU thickness/i })).toBeTruthy();
    expect(within(front).getByRole("button", { name: /GPU height/i })).toBeTruthy();
    expect(within(front).getByRole("button", { name: /Cooler height/i })).toBeTruthy();
    expect(within(front).queryByRole("button", { name: /GPU length/i })).toBeNull();

    // Side Z–Y: length, PSU length, cooler height — never thickness.
    expect(within(side).getByRole("button", { name: /GPU length/i })).toBeTruthy();
    expect(within(side).getByRole("button", { name: /PSU length/i })).toBeTruthy();
    expect(within(side).queryByRole("button", { name: /GPU thickness/i })).toBeNull();

    // Top X–Z: thickness, length, PSU length — never cooler height.
    expect(within(top).getByRole("button", { name: /GPU thickness/i })).toBeTruthy();
    expect(within(top).getByRole("button", { name: /GPU length/i })).toBeTruthy();
    expect(within(top).queryByRole("button", { name: /Cooler height/i })).toBeNull();
  });
});

describe("M4.4e measurement annotations and dimension chains", () => {
  it("states the engine's actual dimension, documented limit and signed margin", () => {
    render(<Harness initialView="side" />);

    const gpuLength = annotation("gpu_length")!;
    expect(gpuLength.textContent).toContain("GPU length");
    expect(gpuLength.textContent).toContain("336.0 mm");
    expect(gpuLength.textContent).toContain("330.0 mm");
    expect(gpuLength.textContent).toContain("+6.0 mm");
    expect(gpuLength.textContent).toContain("LIMIT EXCEEDED (1D)");

    const cooler = annotation("cooler_height")!;
    expect(cooler.textContent).toContain("158.0 mm");
    expect(cooler.textContent).toContain("155.0 mm");
    expect(cooler.textContent).toContain("+3.0 mm");

    // Passing measurement keeps its margin distinct from a failure.
    // SF750 is 100 mm long against the NR200P's documented 130 mm bay limit.
    const psu = annotation("psu_length")!;
    expect(psu.textContent).toContain("100.0 mm");
    expect(psu.textContent).toContain("130.0 mm");
    expect(psu.textContent).toContain("−30.0 mm");
    expect(psu.textContent).toMatch(/CLEARANCE/);
  });

  it("never fabricates a figure when the documented limit is unpublished", () => {
    const a4 = engine.evaluate({ ...REJECT, case: "case-lian-li-a4-h2o" });
    render(<Harness build={{ ...REJECT, case: "case-lian-li-a4-h2o" }} evaluation={a4} initialView="side" />);

    const psu = annotation("psu_length")!;
    expect(psu.textContent).toContain("? mm");
    expect(psu.textContent).toContain("INSUFFICIENT DATA");
    expect(psu.textContent).not.toMatch(/\b0\.0 mm\b/);
  });

  it("marks not-modelled regions distinctly with their scope", () => {
    const q58 = engine.evaluate({
      ...REJECT,
      case: "case-lian-li-q58",
      cooler: "cooler-noctua-nh-l9x65",
      gpu: "gpu-msi-rtx-4070-ti-super-ventus-3x",
      uses_riser: true,
      bios_pcie_link_speed: "gen3",
    });
    render(<Harness build={REJECT} evaluation={q58} />);

    expect(screen.getAllByText(/NOT MODELLED ·/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/not modelled/i).length).toBeGreaterThan(0);
  });
});

describe("M4.4e selection synchronisation", () => {
  it("selects the rule that was activated and marks it pressed", () => {
    render(<Harness initialView="side" />);

    const gpuLength = annotation("gpu_length")!;
    expect(gpuLength.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(gpuLength);
    expect(gpuLength.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText(/Rear PCIe bracket datum/)).toBeTruthy();
  });

  it("explains a selected rule that has no projection instead of drawing one", () => {
    render(<Harness initialRule="mfg_psu_requirement" />);

    const notice = screen.getByText(/has no projection/i);
    expect(notice.parentElement?.textContent).toMatch(/Manufacturer PSU requirement/);
    expect(notice.parentElement?.textContent).toMatch(/not millimetres/);
    expect(document.querySelector('[data-proof-annotation="mfg_psu_requirement"]')).toBeNull();
    expect(document.querySelector('[data-proof-rule="mfg_psu_requirement"]')).toBeNull();
  });
});

describe("M4.4e mobile composition — exactly one projection", () => {
  it("shows only the active view and keeps the selector reachable", () => {
    render(<Harness layout="mobile" />);

    expect(screen.getAllByRole("figure")).toHaveLength(1);
    expect(figure(/Front elevation projection \(X–Y\)/)).toBeTruthy();
    expect(screen.queryByRole("figure", { name: /Side elevation projection/ })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /^Top/ }));

    expect(screen.getAllByRole("figure")).toHaveLength(1);
    expect(figure(/Top plan projection \(X–Z\)/)).toBeTruthy();

    for (const button of [
      screen.getByRole("button", { name: /^Front/ }),
      screen.getByRole("button", { name: /^Side/ }),
      screen.getByRole("button", { name: /^Top/ }),
    ]) {
      expect(button.className).toMatch(/min-h-\[44px\]/);
    }
  });

  it("keeps annotations and their numbers readable in the single view", () => {
    render(<Harness layout="mobile" initialView="side" />);

    const gpuLength = annotation("gpu_length")!;
    expect(gpuLength.textContent).toContain("336.0 mm");
    expect(gpuLength.textContent).toContain("+6.0 mm");
    expect(gpuLength.className).not.toMatch(/hidden/);
  });

  it("centers projection window headers and keeps narrow exceedance callouts inside bounds", () => {
    render(<Harness layout="mobile" initialView="top" />);

    const svg = document.querySelector<SVGSVGElement>('figure[aria-label*="Top plan"] svg[role="img"]')!;
    const header = Array.from(svg.querySelectorAll("text")).find((node) =>
      node.textContent?.includes("PROJECTION WINDOW"),
    );
    expect(header?.getAttribute("text-anchor")).toBe("middle");
    const headerX = Number(header?.getAttribute("x"));
    expect(headerX).toBeGreaterThanOrEqual(118);
    expect(headerX).toBeLessThanOrEqual(344 - 118);

    // Narrow Top X-Z frame combines actual + (+delta) into one non-overlapping label
    const combinedLabels = Array.from(svg.querySelectorAll("text")).map((node) => node.textContent);
    expect(combinedLabels).toContain("336 (+6)");
    expect(combinedLabels).toContain("78 (+18)");
    expect(combinedLabels.some((label) => label?.includes("EXCEEDS"))).toBe(false);
  });
});

describe("M4.4e first-run brief", () => {
  it("answers what RigFit does, what the verdict is, and why the build fails", () => {
    const onInspect = vi.fn();
    render(<FirstRunBrief evaluation={rejectEvaluation} engineReady onInspect={onInspect} />);

    const brief = screen.getByRole("region", { name: "First run brief" });
    expect(brief.textContent).toContain("Build a PC. Test whether the parts fit. See the evidence.");
    expect(brief.textContent).toContain("INCOMPATIBLE");
    expect(brief.textContent).toContain("GPU length");
    expect(brief.textContent).toContain("336.0 mm");
    expect(brief.textContent).toContain("330.0 mm limit");
    expect(brief.textContent).toContain("+6.0 mm");
    expect(brief.textContent).toContain(
      "The graphics card is 6.0 mm longer than the documented case limit.",
    );

    fireEvent.click(screen.getByRole("button", { name: /Inspect the evidence/i }));
    expect(onInspect).toHaveBeenCalledWith("gpu_length");
  });

  it("does not invent an issue for a build the engine accepts", () => {
    render(<FirstRunBrief evaluation={fitEvaluation} engineReady onInspect={vi.fn()} />);

    const brief = screen.getByRole("region", { name: "First run brief" });
    expect(brief.textContent).toContain("COMPATIBLE");
    expect(brief.textContent).not.toMatch(/longer than the documented case limit/);
    expect(brief.textContent).not.toMatch(/may not physically fit/);
  });

  it("waits honestly when no evaluation exists yet", () => {
    render(<FirstRunBrief evaluation={null} engineReady={false} onInspect={vi.fn()} />);

    const brief = screen.getByRole("region", { name: "First run brief" });
    expect(brief.textContent).toContain("Build a PC. Test whether the parts fit.");
    expect(brief.textContent).toMatch(/Starting the Rust\/WASM engine/);
    expect(brief.textContent).not.toMatch(/INCOMPATIBLE|COMPATIBLE/);
  });
});
