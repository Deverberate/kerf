import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import App from "@/App";

/**
 * Interface tests against the real engine.
 *
 * Nothing here is mocked: `App` boots the WebAssembly core and every verdict and
 * number asserted below was computed by Rust. What these tests protect is the
 * wiring — that each build reaches its own state, that only one report is ever
 * on screen, and that the screen does not invent a measurement it was not given.
 */

/** The four builds, and the state each is supposed to reach. */
const SCENARIOS = [
  { tab: /^Mid-tower$/i, verdict: "Fits" },
  { tab: /^Q58 tight$/i, verdict: "Fits, with disclaimers" },
  { tab: /^Q58 \+ 4090$/i, verdict: "Does not fit" },
  { tab: /^A4-H2O$/i, verdict: "Cannot determine" },
] as const;

const ALL_VERDICTS = SCENARIOS.map((scenario) => scenario.verdict);

async function renderApp() {
  render(<App />);
  return screen.findByRole("heading", { level: 1 });
}

function openTab(label: RegExp) {
  fireEvent.click(screen.getByRole("tab", { name: label }));
}

/** The dimension drawing, whether it renders as the wide SVG or the ruler form. */
function drawings() {
  return screen.queryAllByRole("img", { name: /against a .* limit, a difference of/i });
}

describe("scenario tabs", () => {
  it("opens on the rejected build and shows the engine's verdict", async () => {
    const heading = await renderApp();
    expect(heading.textContent).toBe("Does not fit");
  });

  it("routes every tab to its own verdict state", async () => {
    await renderApp();

    for (const { tab, verdict } of SCENARIOS) {
      openTab(tab);
      const heading = await screen.findByRole("heading", { level: 1 });
      expect(heading.textContent).toBe(verdict);
    }
  });

  it("keeps exactly one report on screen at a time", async () => {
    await renderApp();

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
    await renderApp();

    expect(screen.getByText(/320\.0 mm limit/)).toBeTruthy();
    expect(screen.getAllByText("336.0 mm").length).toBeGreaterThan(0);
    expect(screen.getAllByText("+16.0 mm").length).toBeGreaterThan(0);
  });
});

describe("insufficient data", () => {
  it("presents the refusal instead of a verdict, and names the missing figure", async () => {
    await renderApp();
    openTab(/^A4-H2O$/i);

    const heading = await screen.findByRole("heading", { level: 1 });
    expect(heading.textContent).toBe("Cannot determine");
    expect(screen.getByText(/RigFit will not call this a pass/i)).toBeTruthy();

    // The engine names the unpublished value; the interface does not guess it.
    expect(screen.getByText(/psu_max_length_mm/)).toBeTruthy();
    expect(screen.getAllByText(/PSU length/i).length).toBeGreaterThan(0);
  });

  it("draws no measurement when the leading rule has none", async () => {
    await renderApp();
    openTab(/^A4-H2O$/i);
    await screen.findByRole("heading", { level: 1 });

    // No substituted measurement: a passing GPU length here would read as a pass.
    expect(screen.queryAllByText(/gpu_length/i)).toHaveLength(0);
    expect(drawings()).toHaveLength(0);
    expect(screen.getByText(/Measurement unavailable/i)).toBeTruthy();
    expect(screen.getByText(/no passing measurement from another rule/i)).toBeTruthy();
  });
});

describe("narrow layout", () => {
  /**
   * jsdom performs no layout, so it cannot measure overflow. What it can check
   * is the thing that caused it: a fixed width wider than the phone. The real
   * pixel measurement is done in the browser.
   */
  const VIEWPORT_PX = 390;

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

  it("declares no fixed width that a 390 px screen cannot fit", async () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: VIEWPORT_PX });
    const heading = await renderApp();
    expect(heading).toBeTruthy();

    expect(fixedWidthsWiderThan(document.body, VIEWPORT_PX)).toEqual([]);

    for (const { tab } of SCENARIOS) {
      openTab(tab);
      await screen.findByRole("heading", { level: 1 });
      expect(fixedWidthsWiderThan(document.body, VIEWPORT_PX)).toEqual([]);
    }
  });
});
