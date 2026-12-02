import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import App from "@/App";

/**
 * Interface tests against both the M3.4 Persistent Construction Workshop shell
 * and the real Rust/WASM compatibility engine (M1/M2 Verified Builds).
 *
 * Nothing compatibility-wise is mocked: switching to Verified Builds boots the
 * WebAssembly core and runs every real Rust assertion unchanged, while the
 * Workshop Shell tests verify layout boundaries, honest provisional states,
 * context-dependent limits, and mobile-safe fixed widths.
 */

const SCENARIOS = [
  { tab: /^Mid-tower$/i, verdict: "Fits" },
  { tab: /^Q58 tight$/i, verdict: "Cannot determine" },
  { tab: /^Q58 \+ 4090$/i, verdict: "Does not fit" },
  { tab: /^A4-H2O$/i, verdict: "Cannot determine" },
] as const;

const ALL_VERDICTS = ["Fits", "Fits, with disclaimers", "Does not fit", "Cannot determine"] as const;

async function renderAppInEngineMode() {
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: /^Verified Builds$/i }));
  return screen.findByRole("heading", { level: 1 });
}

function openTab(label: RegExp) {
  fireEvent.click(screen.getByRole("tab", { name: label }));
}

function drawings() {
  return screen.queryAllByRole("img", { name: /against a .* limit, a difference of/i });
}

function fixedWidthsWiderThan(root: ParentNode, limit: number): string[] {
  const offenders: string[] = [];
  const elements = Array.from(root.querySelectorAll<HTMLElement>("*"));
  for (const element of elements) {
    for (const token of Array.from(element.classList)) {
      const match = /^(?:min-)?w-\[(\d+(?:\.\d+)?)(px|rem)\]$/.exec(token);
      if (!match) continue;
      const value = match[2] === "rem" ? Number(match[1]) * 16 : Number(match[1]);
      if (value > limit) offenders.push(`${element.tagName.toLowerCase()}.${token}`);
    }
  }
  return offenders;
}

describe("M3.4 persistent construction workshop shell", () => {
  it("opens on the NR200P workshop shell with all 7 categories and provisional labels", async () => {
    render(<App />);

    const heading = await screen.findByRole("heading", { level: 1 });
    expect(heading.textContent).toMatch(/MasterBox NR200P/i);

    expect(screen.getByRole("region", { name: /Persistent Construction Bench/i })).toBeTruthy();
    expect(screen.getByRole("region", { name: /Docked Component Tray/i })).toBeTruthy();
    expect(screen.getByRole("complementary", { name: /Anchored WHY Evidence Drawer/i })).toBeTruthy();

    expect(screen.getAllByText(/Provisional Shell/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/7 Bays/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /05 Cooler/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /04 GPU/i })).toBeTruthy();
  });

  it("updates displayed cooler limits strictly by panel and GPU orientation context", () => {
    render(<App />);

    expect(screen.getByText(/155 mm \(Vented Steel Side Panel\)/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Glass \(153 mm\)/i }));
    expect(screen.getByText(/153 mm \(Tempered Glass Side Panel\)/i)).toBeTruthy();
    expect(screen.queryByText(/155 mm \(Vented Steel Side Panel\)/i)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Vertical \(76 mm\)/i }));
    expect(screen.getByText(/76 mm \(GPU Mounted Vertically\)/i)).toBeTruthy();
    expect(screen.getByText(/Gen3 BIOS Req\./i)).toBeTruthy();
  });

  it("switches tray categories and declares no fixed width wider than 390 px", () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
    render(<App />);

    expect(fixedWidthsWiderThan(document.body, 390)).toEqual([]);

    fireEvent.click(screen.getByRole("button", { name: /05 Cooler/i }));
    expect(screen.getAllByText(/No Cooler Installed \(Empty Bay\)/i).length).toBeGreaterThan(0);
    expect(fixedWidthsWiderThan(document.body, 390)).toEqual([]);

    fireEvent.click(screen.getByRole("button", { name: /06 PSU/i }));
    expect(screen.getAllByText(/SF750/i).length).toBeGreaterThan(0);
    expect(fixedWidthsWiderThan(document.body, 390)).toEqual([]);
  });
});

describe("M1/M2 verified builds · scenario tabs", () => {
  it("opens on the rejected build and shows the engine's verdict", async () => {
    const heading = await renderAppInEngineMode();
    expect(heading.textContent).toBe("Does not fit");
  });

  it("routes every tab to its own verdict state", async () => {
    await renderAppInEngineMode();

    for (const { tab, verdict } of SCENARIOS) {
      openTab(tab);
      const heading = await screen.findByRole("heading", { level: 1 });
      expect(heading.textContent).toBe(verdict);
    }
  });

  it("keeps exactly one report on screen at a time", async () => {
    await renderAppInEngineMode();

    for (const { tab, verdict } of SCENARIOS) {
      openTab(tab);
      const heading = await screen.findByRole("heading", { level: 1 });
      expect(heading.textContent).toBe(verdict);

      expect(screen.getAllByRole("tabpanel")).toHaveLength(1);

      for (const other of ALL_VERDICTS.filter((value) => value !== verdict)) {
        expect(screen.queryByRole("heading", { level: 1, name: other })).toBeNull();
      }
    }
  });

  it("shows the GPU mismatch from the engine's evidence", async () => {
    await renderAppInEngineMode();

    expect(screen.getByText(/320\.0 mm limit/)).toBeTruthy();
    expect(screen.getAllByText("336.0 mm").length).toBeGreaterThan(0);
    expect(screen.getAllByText("+16.0 mm").length).toBeGreaterThan(0);
  });
});

describe("M1/M2 verified builds · insufficient data", () => {
  it("presents the refusal instead of a verdict, and names the missing figure", async () => {
    await renderAppInEngineMode();
    openTab(/^A4-H2O$/i);

    const heading = await screen.findByRole("heading", { level: 1 });
    expect(heading.textContent).toBe("Cannot determine");
    expect(screen.getByText(/RigFit will not call this a pass/i)).toBeTruthy();

    expect(screen.getByText(/psu_max_length_mm/)).toBeTruthy();
    expect(screen.getAllByText(/PSU length/i).length).toBeGreaterThan(0);
  });

  it("draws no measurement when the leading rule has none", async () => {
    await renderAppInEngineMode();
    openTab(/^A4-H2O$/i);
    await screen.findByRole("heading", { level: 1 });

    expect(screen.queryAllByText(/gpu_length/i)).toHaveLength(0);
    expect(drawings()).toHaveLength(0);
    expect(screen.getByText(/Measurement unavailable/i)).toBeTruthy();
    expect(screen.getByText(/no passing measurement from another rule/i)).toBeTruthy();
  });
});

describe("M1/M2 verified builds · narrow layout", () => {
  it("declares no fixed width that a 390 px screen cannot fit", async () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
    const heading = await renderAppInEngineMode();
    expect(heading).toBeTruthy();

    expect(fixedWidthsWiderThan(document.body, 390)).toEqual([]);

    for (const { tab } of SCENARIOS) {
      openTab(tab);
      await screen.findByRole("heading", { level: 1 });
      expect(fixedWidthsWiderThan(document.body, 390)).toEqual([]);
    }
  });
});
