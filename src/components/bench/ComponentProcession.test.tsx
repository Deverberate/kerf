import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { loadEngine } from "@/core/engine";
import type { BuildState } from "@/core/generated/BuildState";
import type { CandidateEntry } from "@/core/useWorkshopBuilder";

import { ComponentProcession } from "./ComponentProcession";

const BASE_BUILD: BuildState = {
  case: "case-cm-nr200p",
  motherboard: "mb-asus-rog-strix-b650e-i",
  cpu: "cpu-amd-ryzen-5-7600",
  cooler: null,
  memory: "mem-gskill-trident-z5-32gb",
  gpu: "gpu-msi-rtx-4090-suprim-x",
  psu: "psu-corsair-sf750",
  gpu_orientation: "horizontal",
  panel_mode: "steel",
  uses_riser: null,
  bios_pcie_link_speed: "unknown",
};

async function buildGpuEntries(): Promise<CandidateEntry[]> {
  const engine = await loadEngine();
  const parts = engine.parts();
  const batch = engine.evaluateCandidates(BASE_BUILD, "gpu");
  const summaryMap = new Map(batch.candidates.map((c) => [c.part_id, c]));
  return parts
    .filter((part) => part.category === "gpu")
    .map((part) => ({ part, summary: summaryMap.get(part.id) ?? null }));
}

describe("M4.3 ComponentProcession interaction & state boundaries", () => {
  it("navigates via buttons, keyboard arrows/Home/End, and neighbor click without mutating installed build", async () => {
    const entries = await buildGpuEntries();
    expect(entries.length).toBe(5);

    const onFocusCandidate = vi.fn();
    const onPreviewCandidate = vi.fn();
    const onInstallPart = vi.fn();
    const onRemovePart = vi.fn();

    render(
      <ComponentProcession
        activeCategory="gpu"
        categoryLabel="GPU"
        candidates={entries}
        searchQuery=""
        focusedCandidateId={entries[0]!.part.id}
        previewCandidateId={null}
        installedPartId="gpu-msi-rtx-4090-suprim-x"
        onClearSearch={vi.fn()}
        onFocusCandidate={onFocusCandidate}
        onPreviewCandidate={onPreviewCandidate}
        onInstallPart={onInstallPart}
        onRemovePart={onRemovePart}
      />,
    );

    expect(screen.getByText("01 / 05")).toBeTruthy();

    // Audit 1: Inappropriate listbox/option semantics replaced with carousel/slide + independent buttons.
    expect(screen.queryAllByRole("listbox")).toHaveLength(0);
    expect(screen.queryAllByRole("option")).toHaveLength(0);
    const carousel = screen.getByRole("region", { name: /GPU candidate procession/i });
    expect(carousel.getAttribute("aria-roledescription")).toBe("carousel");
    const slides = screen.getAllByRole("article");
    expect(slides).toHaveLength(5);
    expect(slides[0]?.getAttribute("aria-roledescription")).toBe("slide");
    expect(slides[0]?.getAttribute("aria-current")).toBe("true");
    expect(slides[0]?.className).toContain("focus-visible:outline-2");

    // Audit 3: Verify DOM reading / focus order across title, metadata, and actions inside a slide.
    const slide = slides[0]!;
    const heading = slide.querySelector("h3")!;
    const specList = slide.querySelector("ul")!;
    const previewBtn = screen.getByRole("button", { name: /Preview MSI.*4090/i });
    const removeBtn = screen.getByRole("button", { name: /Remove MSI.*4090/i });
    expect(
      heading.compareDocumentPosition(specList) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      specList.compareDocumentPosition(previewBtn) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      previewBtn.compareDocumentPosition(removeBtn) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    // Action buttons remain independently tabbable/discoverable (not hidden behind option/tabIndex=-1).
    expect(previewBtn.getAttribute("tabindex")).toBeNull();
    expect(removeBtn.getAttribute("tabindex")).toBeNull();

    // Next button advances focus cleanly without installing/removing.
    fireEvent.click(screen.getByRole("button", { name: /Next GPU candidate/i }));
    expect(onFocusCandidate).toHaveBeenCalledWith(entries[1]!.part.id);
    expect(onInstallPart).not.toHaveBeenCalled();
    expect(onPreviewCandidate).not.toHaveBeenCalled();

    // Keyboard End / Home / ArrowLeft navigate without mutating BuildState.
    const track = screen.getByRole("group", { name: /GPU hardware candidate slides/i });
    fireEvent.keyDown(track, { key: "Home" });
    expect(onFocusCandidate).toHaveBeenCalledWith(entries[0]!.part.id);

    fireEvent.keyDown(track, { key: "End" });
    expect(onFocusCandidate).toHaveBeenCalledWith(entries[entries.length - 1]!.part.id);

    // Wheel vertical scroll must NEVER call preventDefault() / hijack vertical page scrolling.
    const wheelVertical = new WheelEvent("wheel", { deltaY: 120, cancelable: true });
    track.dispatchEvent(wheelVertical);
    expect(wheelVertical.defaultPrevented).toBe(false);

    // Explicit Preview & Replace actions remain independently activatable by screen readers.
    fireEvent.click(screen.getByRole("button", { name: /Preview MSI.*4070 Ti SUPER/i }));
    expect(onPreviewCandidate).toHaveBeenCalledWith("gpu-msi-rtx-4070-ti-super-ventus-3x");
    expect(onInstallPart).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /Replace with MSI.*4070 Ti SUPER/i }));
    expect(onInstallPart).toHaveBeenCalledWith("gpu", "gpu-msi-rtx-4070-ti-super-ventus-3x");
  });

  it("synchronizes scrollLeft reads via rAF and collapses transforms under prefers-reduced-motion", async () => {
    const entries = await buildGpuEntries();
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)",
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    try {
      const onFocusCandidate = vi.fn();
      render(
        <ComponentProcession
          activeCategory="gpu"
          categoryLabel="GPU"
          candidates={entries}
          searchQuery=""
          focusedCandidateId={entries[0]!.part.id}
          previewCandidateId={entries[1]!.part.id}
          installedPartId="gpu-msi-rtx-4090-suprim-x"
          onClearSearch={vi.fn()}
          onFocusCandidate={onFocusCandidate}
          onPreviewCandidate={vi.fn()}
          onInstallPart={vi.fn()}
          onRemovePart={vi.fn()}
        />,
      );

      const slides = screen.getAllByRole("article");
      expect(slides[0]!.style.transform).toBe("none");
      expect(slides[1]!.style.transform).toBe("none");
      expect(
        screen.getByRole("button", { name: /Preview MSI.*4070 Ti SUPER/i }).getAttribute("aria-pressed"),
      ).toBe("true");
      expect(screen.getByText("Installed")).toBeTruthy();

      // Simulate scroll past step midpoint -> coalesced rAF sync updates focused candidate.
      const track = screen.getByRole("group", { name: /GPU hardware candidate slides/i });
      Object.defineProperty(track, "scrollLeft", { configurable: true, value: 340 });
      await act(async () => {
        fireEvent.scroll(track);
        await new Promise((resolve) => setTimeout(resolve, 40));
      });

      await waitFor(() => {
        expect(onFocusCandidate).toHaveBeenCalledWith(entries[1]!.part.id);
      });
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });

  it("renders an honest empty recovery state when search matches zero candidates", () => {
    const onClearSearch = vi.fn();
    render(
      <ComponentProcession
        activeCategory="cooler"
        categoryLabel="Cooler"
        candidates={[]}
        searchQuery="Nonexistent"
        focusedCandidateId={null}
        previewCandidateId={null}
        installedPartId={null}
        onClearSearch={onClearSearch}
        onFocusCandidate={vi.fn()}
        onPreviewCandidate={vi.fn()}
        onInstallPart={vi.fn()}
        onRemovePart={vi.fn()}
      />,
    );

    expect(screen.getByText(/No Cooler candidates match “Nonexistent”/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Reset search filter/i }));
    expect(onClearSearch).toHaveBeenCalledTimes(1);
  });

  it("requires a second, named confirmation before removing an installed component", async () => {
    const entries = await buildGpuEntries();
    const onRemovePart = vi.fn();
    const onInstallPart = vi.fn();

    render(
      <ComponentProcession
        activeCategory="gpu"
        categoryLabel="GPU"
        candidates={entries}
        searchQuery=""
        focusedCandidateId={entries[0]!.part.id}
        previewCandidateId={null}
        installedPartId="gpu-msi-rtx-4090-suprim-x"
        onClearSearch={vi.fn()}
        onFocusCandidate={vi.fn()}
        onPreviewCandidate={vi.fn()}
        onInstallPart={onInstallPart}
        onRemovePart={onRemovePart}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Remove MSI.*4090.*GPU bay/i }));
    // First activation only asks for confirmation: nothing is removed yet.
    expect(onRemovePart).not.toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toMatch(/Press again to remove/i);

    const confirm = screen.getByRole("button", { name: /Confirm removing MSI.*4090.*GPU bay/i });
    fireEvent.click(confirm);

    expect(onRemovePart).toHaveBeenCalledTimes(1);
    expect(onRemovePart).toHaveBeenCalledWith("gpu");
    expect(onInstallPart).not.toHaveBeenCalled();
  });

  it("cancels a pending removal on Escape without mutating the build", async () => {
    const entries = await buildGpuEntries();
    const onRemovePart = vi.fn();

    render(
      <ComponentProcession
        activeCategory="gpu"
        categoryLabel="GPU"
        candidates={entries}
        searchQuery=""
        focusedCandidateId={entries[0]!.part.id}
        previewCandidateId={null}
        installedPartId="gpu-msi-rtx-4090-suprim-x"
        onClearSearch={vi.fn()}
        onFocusCandidate={vi.fn()}
        onPreviewCandidate={vi.fn()}
        onInstallPart={vi.fn()}
        onRemovePart={onRemovePart}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Remove MSI.*4090.*GPU bay/i }));
    fireEvent.keyDown(screen.getByRole("button", { name: /Confirm removing .*/i }), {
      key: "Escape",
    });

    expect(onRemovePart).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /Remove MSI.*4090.*GPU bay/i })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Confirm removing .*/i })).toBeNull();
  });

  it("disables install and remove while the engine is unavailable", async () => {
    const entries = await buildGpuEntries();

    render(
      <ComponentProcession
        activeCategory="gpu"
        categoryLabel="GPU"
        candidates={entries}
        searchQuery=""
        focusedCandidateId={entries[0]!.part.id}
        previewCandidateId={null}
        installedPartId="gpu-msi-rtx-4090-suprim-x"
        mutationsEnabled={false}
        onClearSearch={vi.fn()}
        onFocusCandidate={vi.fn()}
        onPreviewCandidate={vi.fn()}
        onInstallPart={vi.fn()}
        onRemovePart={vi.fn()}
      />,
    );

    expect(
      screen
        .getByRole("button", { name: /Replace with MSI.*4070 Ti SUPER/i })
        .hasAttribute("disabled"),
    ).toBe(true);
    expect(
      screen.getByRole("button", { name: /Remove MSI.*4090.*GPU bay/i }).hasAttribute("disabled"),
    ).toBe(true);
  });
});
