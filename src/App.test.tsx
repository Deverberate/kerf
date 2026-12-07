import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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

function renderInWorkshopMode() {
  window.history.replaceState({}, "", "/?mode=workshop");
  render(<App />);
}

function openProofBench() {
  const btn = screen.queryByRole("button", { name: /^Proof Bench$/i });
  if (btn) fireEvent.click(btn);
}

describe("M4.2 persistent construction workshop shell (editable BuildState + WASM)", () => {
  it("opens on the Editorial Landing Page and navigates cleanly to Studio", async () => {
    window.history.replaceState({}, "", "/");
    render(<App />);

    expect(screen.getByRole("heading", { level: 1, name: /Measure before you build/i })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Workshop Shell$/i })).toBeNull();

    const studioButtons = screen.getAllByRole("button", { name: /Open Studio/i });
    fireEvent.click(studioButtons[0]!);
    expect(screen.getByRole("region", { name: /Editorial Hardware Stage/i })).toBeTruthy();
    expect(screen.getByRole("complementary", { name: /In this build/i })).toBeTruthy();
  });

  it("previews without mutating BuildState, then installs, removes, and filters candidates", async () => {
    renderInWorkshopMode();
    openProofBench();
    await screen.findByText(/Canonical BuildState · Rust WASM v4/i);

    // Wait for initial batch evaluation (Ventus 4070 Ti SUPER + NH-L9x65 -> Fits).
    const replaceBtn = await screen.findByRole("button", {
      name: /Replace with .*4090 SUPRIM X/i,
    });

    // Click Preview on 4090 SUPRIM X -> opens preview in WHY Drawer without replacing 4070 Ti SUPER!
    fireEvent.click(
      screen.getByRole("button", {
        name: /Preview .*4090 SUPRIM X/i,
      }),
    );
    expect(screen.getByText(/Previewing swap \(build unchanged\)/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Remove .*4070 Ti SUPER/i })).toBeTruthy();

    // Explicitly install/replace with 4090 SUPRIM X -> updates verdict to Does not fit!
    fireEvent.click(replaceBtn);
    await screen.findByText(/^Does not fit · \d+ rules$/i);
    expect(screen.getByRole("button", { name: /Remove .*4090 SUPRIM X/i })).toBeTruthy();

    // Keyboard arrow navigation inside carousel slides does not mutate installed GPU.
    const installedSlide = screen
      .getAllByRole("article")
      .find((el) => el.getAttribute("aria-current") === "true")!;
    expect(installedSlide).toBeTruthy();
    fireEvent.keyDown(installedSlide.parentElement!, { key: "ArrowLeft" });
    expect(screen.getByRole("button", { name: /Remove .*4090 SUPRIM X/i })).toBeTruthy();

    // Filter candidate input in Tray.
    const filterInput = screen.getByRole("textbox", { name: /Filter GPU candidates/i });
    fireEvent.change(filterInput, { target: { value: "Ventus" } });
    const filteredSlides = screen.getAllByRole("article");
    expect(filteredSlides).toHaveLength(1);
    expect(filteredSlides[0]?.textContent).toMatch(/4070 Ti SUPER/i);

    // Switch to Cooler bay (NH-L9x65 installed by default) -> remove with confirmation & reinstall.
    fireEvent.click(screen.getByRole("button", { name: /05 Cooler/i }));
    const removeCooler = await screen.findByRole("button", {
      name: /Remove Noctua NH-L9x65/i,
    });
    fireEvent.click(removeCooler);
    fireEvent.click(
      screen.getByRole("button", { name: /Confirm removing Noctua NH-L9x65/i }),
    );
    const installCooler = await screen.findByRole("button", {
      name: /Install Noctua NH-L9x65/i,
    });
    fireEvent.click(installCooler);
    await screen.findByRole("button", { name: /Remove Noctua NH-L9x65/i });
  });

  it("updates BuildState config (Glass, Vertical Mount, Riser, BIOS Gen3) and surfaces honest INSUFFICIENT_DATA & NOT_MODELLED", async () => {
    renderInWorkshopMode();
    openProofBench();
    await screen.findByText(/Canonical BuildState · Rust WASM v4/i);
    await screen.findByText(/^Fits · \d+ rules$/i);

    fireEvent.click(screen.getByRole("button", { name: /Chassis Config/i }));

    // Hero starter starts on Tempered Glass -> cooler ceiling 153 mm reflected, and toggles cleanly to Steel (155 mm) and back.
    expect(screen.getByText(/COOLER LIMIT: 153 MM/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Steel$/i }));
    expect(screen.getByText(/COOLER LIMIT: 155 MM/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Glass$/i }));
    expect(screen.getByText(/COOLER LIMIT: 153 MM/i)).toBeTruthy();

    // Switch to Vertical Mount + Riser Installed + BIOS Gen3 -> INSUFFICIENT_DATA (unverified MB downgrade) & NOT_MODELLED.
    fireEvent.click(screen.getByRole("button", { name: /^Vertical Mount$/i }));
    expect(screen.getByText(/COOLER LIMIT: 76 MM/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Installed$/i }));
    fireEvent.click(screen.getByRole("button", { name: /^Gen3$/i }));

    await screen.findByText(/Cannot determine · \d+ rules/i);
    expect(screen.getByText(/2 Not Modelled/i)).toBeTruthy();
  });

  it("switches tray categories cleanly on a 390 px viewport without horizontal fixed overflow", async () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
    render(<App />);

    openProofBench();
    await screen.findByText(/Canonical BuildState · Rust WASM v4/i);
    expect(fixedWidthsWiderThan(document.body, 390)).toEqual([]);

    fireEvent.click(screen.getByRole("button", { name: /05 Cooler/i }));
    expect(fixedWidthsWiderThan(document.body, 390)).toEqual([]);

    fireEvent.click(screen.getByRole("button", { name: /06 PSU/i }));
    expect(screen.getAllByText(/SF750/i).length).toBeGreaterThan(0);
    expect(fixedWidthsWiderThan(document.body, 390)).toEqual([]);
  });

  it("M4.4d stages an engine fix as a preview and applies it only on explicit confirmation", async () => {
    renderInWorkshopMode();
    openProofBench();
    await screen.findByText(/Canonical BuildState · Rust WASM v4/i);
    await screen.findByText(/^Fits · \d+ rules$/i);

    // Explicitly install the incompatible 4090 SUPRIM X so the engine produces fix recommendations.
    fireEvent.click(
      await screen.findByRole("button", { name: /Replace with .*4090 SUPRIM X/i }),
    );
    await screen.findByText(/^Does not fit · \d+ rules$/i);
    expect(screen.getByText(/1\/20 reversible/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Remove .*4090 SUPRIM X/i })).toBeTruthy();

    const fixButtons = screen.getAllByRole("button", { name: /Preview fix/i });
    expect(fixButtons.length).toBeGreaterThan(0);
    const ventusFixButton =
      fixButtons.find((btn) =>
        btn.getAttribute("data-fix-preview-trigger")?.endsWith("::gpu-msi-rtx-4070-ti-super-ventus-3x"),
      ) ?? fixButtons[0]!;
    fireEvent.click(ventusFixButton);

    const banner = await screen.findByRole("region", { name: /Pending engine fix preview/i });
    expect(banner.textContent).toMatch(/not installed/i);
    // A staged preview is not a mutation: undo count remains 1/20, 4090 still installed.
    expect(screen.getByText(/1\/20 reversible/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Remove .*4090 SUPRIM X/i })).toBeTruthy();
    expect(screen.getByText(/^Does not fit · \d+ rules$/i)).toBeTruthy();

    fireEvent.click(within(banner).getByRole("button", { name: /Confirm fix/i }));

    await screen.findByText(/^Fits · \d+ rules$/i);
    expect(screen.queryByRole("region", { name: /Pending engine fix preview/i })).toBeNull();
    expect(screen.getByText(/2\/20 reversible/i)).toBeTruthy();
    expect(screen.getAllByText(/Apply engine fix:/i).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: /Remove .*4070 Ti SUPER/i })).toBeTruthy();

    // Undo reverses exactly that fix and nothing else.
    fireEvent.click(screen.getByRole("button", { name: /Undo Apply engine fix/i }));
    await screen.findByText(/^Does not fit · \d+ rules$/i);
    expect(screen.getByRole("button", { name: /Remove .*4090 SUPRIM X/i })).toBeTruthy();
    expect(screen.getByText(/1\/20 reversible/i)).toBeTruthy();
  });
});

describe("M4.4e physical proof experience", () => {
  it("answers the cold load in plain language and synchronises proof with WHY", async () => {
    renderInWorkshopMode();
    openProofBench();
    await screen.findByText(/^Fits · \d+ rules$/i);

    // 1. Purpose, 2. engine verdict, 3. plain verdict headline, 4. action.
    const brief = screen.getByRole("region", { name: "First run brief" });
    expect(brief.textContent).toContain("Build a PC. Test whether the parts fit. See the evidence.");
    expect(brief.textContent).toContain("COMPATIBLE");
    expect(brief.textContent).toContain("Every constraint RigFit checked passes on published data.");
    expect(within(brief).getByRole("button", { name: /Inspect the evidence/i })).toBeTruthy();

    // The proof surface is present for the same canonical build.
    expect(screen.getByRole("region", { name: "Orthographic physical proof" })).toBeTruthy();
    expect(screen.getAllByRole("figure").length).toBeGreaterThan(0);

    // Selecting an annotation highlights the same rule in WHY and mutates nothing.
    fireEvent.click(screen.getByRole("button", { name: /^Side/ }));
    const lengthAnnotation = document.querySelector<HTMLButtonElement>(
      '[data-proof-annotation="gpu_length"]',
    );
    expect(lengthAnnotation).toBeTruthy();
    fireEvent.click(lengthAnnotation!);

    const whyRule = document.querySelector('[data-why-rule="gpu_length"]')!;
    expect(whyRule.querySelector('[aria-pressed="true"]')).toBeTruthy();
    expect(screen.getByText(/Selected: gpu_length/)).toBeTruthy();
    expect(screen.getByText(/^Fits · \d+ rules$/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Remove .*4070 Ti SUPER/i })).toBeTruthy();
  });

  it("clears a selection whose rule the next canonical build no longer has", async () => {
    renderInWorkshopMode();
    openProofBench();
    await screen.findByText(/^Fits · \d+ rules$/i);

    fireEvent.click(screen.getByRole("button", { name: /^Side/ }));
    fireEvent.click(document.querySelector<HTMLButtonElement>('[data-proof-annotation="gpu_length"]')!);
    expect(screen.getByText(/Selected: gpu_length/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Remove .*4070 Ti SUPER/i }));
    fireEvent.click(screen.getByRole("button", { name: /Confirm removing .*4070 Ti SUPER/i }));

    await waitFor(() => {
      expect(screen.queryByText(/Selected: gpu_length/)).toBeNull();
    });
    expect(document.querySelector('[data-why-rule="gpu_length"]')).toBeNull();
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
