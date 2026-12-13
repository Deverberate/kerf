// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DEFAULT_DEMO_DESK, DEFAULT_DEMO_ITEMS } from "../core/presets";
import type { DeskItem } from "../core/types";
import { MobileInspectorSheet } from "./MobileInspectorSheet";

afterEach(() => {
  cleanup();
});

const baseProps = {
  panelSurface: "bg-black",
  desk: DEFAULT_DEMO_DESK,
  items: DEFAULT_DEMO_ITEMS,
  selectedFit: undefined,
  selectedClearance: undefined,
  selectedClearanceSpec: undefined,
  typedPurpose: "Primary display",
  unit: "cm" as const,
  markable: true,
  onToggleExpanded: vi.fn(),
  onSetExpanded: vi.fn(),
  onUpdateDesk: vi.fn(),
  onUpdateSelected: vi.fn(),
  onRotateSelected: vi.fn(),
  onPlacePerfectly: vi.fn(),
  onSetTiltDeg: vi.fn(),
  onDeleteSelected: vi.fn(),
  onClearSelection: vi.fn(),
  onLocalMediaSelected: vi.fn(),
  onApplySuggestion: vi.fn(),
};

describe("MobileInspectorSheet", () => {
  it("renders desk editing mode when no item is selected and covers <900px viewports", () => {
    const { container } = render(
      <MobileInspectorSheet {...baseProps} selectedItem={null} expanded={true} />,
    );
    const root = container.firstElementChild as HTMLElement;
    expect(root.className).toContain("min-[900px]:hidden");
    expect(screen.getByText(/Tap to Resize/i)).toBeTruthy();
    expect(screen.getByText("Walnut")).toBeTruthy();

    fireEvent.click(screen.getByText("Birch"));
    expect(baseProps.onUpdateDesk).toHaveBeenCalled();
  });

  it("renders item Size, Mods, and Mark tabs when a markable item is selected and expanded", () => {
    const laptop: DeskItem = {
      id: "lap-1",
      kind: "laptop",
      label: '14" Laptop',
      widthCm: 32,
      depthCm: 22.5,
      heightCm: 1.6,
      xCm: 0,
      zCm: 0,
      rotationDeg: 0,
      placement: "on_desk",
    };

    render(
      <MobileInspectorSheet {...baseProps} selectedItem={laptop} expanded={true} />,
    );

    expect(screen.getByText('14" Laptop')).toBeTruthy();
    expect(screen.getByText("Size")).toBeTruthy();
    expect(screen.getByText("Mods")).toBeTruthy();
    expect(screen.getByText("Mark")).toBeTruthy();

    fireEvent.click(screen.getByText("Mods"));
    expect(screen.getByText("Screen")).toBeTruthy();

    fireEvent.click(screen.getByText("Mark"));
    expect(screen.getByText("Ring")).toBeTruthy();

    fireEvent.click(screen.getByLabelText("Rotate 90 degrees"));
    expect(baseProps.onRotateSelected).toHaveBeenCalled();
  });
});
