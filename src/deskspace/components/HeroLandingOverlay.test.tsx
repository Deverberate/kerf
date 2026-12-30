import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { LAYOUT_TEMPLATES } from "../core/layoutTemplates";
import { HeroLandingOverlay } from "./HeroLandingOverlay";

function makeProps(overrides: Partial<Parameters<typeof HeroLandingOverlay>[0]> = {}) {
  return {
    open: true,
    activeTemplateId: "coding_studio",
    renderStyle: "toon" as const,
    templates: LAYOUT_TEMPLATES,
    deskWidthCm: 160,
    deskDepthCm: 80,
    freeAreaPct: 75,
    allFit: true,
    onSelectTemplate: vi.fn(),
    onSelectRenderStyle: vi.fn(),
    onEnterStudio: vi.fn(),
    onOpenFitCheck: vi.fn(),
    ...overrides,
  };
}

describe("HeroLandingOverlay", () => {
  it("renders nothing when closed", () => {
    const { container } = render(<HeroLandingOverlay {...makeProps({ open: false })} />);
    expect(container.firstChild).toBeNull();
  });

  it("displays live telemetry and collision state", () => {
    const { rerender } = render(<HeroLandingOverlay {...makeProps()} />);
    expect(screen.getByText(/160×80 cm · 75% free/)).toBeTruthy();

    rerender(<HeroLandingOverlay {...makeProps({ allFit: false })} />);
    expect(screen.getByText(/160×80 cm · Collision detected/)).toBeTruthy();
  });

  it("triggers preset morph, render style, and CTA callbacks", () => {
    const props = makeProps();
    render(<HeroLandingOverlay {...props} />);

    fireEvent.click(screen.getByRole("button", { name: /Dorm Study/i }));
    expect(props.onSelectTemplate).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Studio" }));
    expect(props.onSelectRenderStyle).toHaveBeenCalledWith("studio", expect.any(Object));

    fireEvent.click(screen.getByRole("button", { name: /Enter Studio/i }));
    expect(props.onEnterStudio).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /Test My Desk Size/i }));
    expect(props.onOpenFitCheck).toHaveBeenCalledTimes(1);
  });

  it("toggles between High Quality and Lite mode from the landing area", () => {
    const onToggleLiteMode = vi.fn();
    const { rerender } = render(
      <HeroLandingOverlay {...makeProps({ liteMode: false, onToggleLiteMode })} />,
    );

    const qualitySwitch = screen.getByRole("switch", { name: /Switch to Lite mode/i });
    expect(qualitySwitch.getAttribute("aria-checked")).toBe("false");
    expect(screen.getByText(/Full lighting & shadows/i)).toBeTruthy();

    fireEvent.click(qualitySwitch);
    expect(onToggleLiteMode).toHaveBeenCalledTimes(1);

    rerender(<HeroLandingOverlay {...makeProps({ liteMode: true, onToggleLiteMode })} />);
    const liteSwitch = screen.getByRole("switch", { name: /Switch to High Quality mode/i });
    expect(liteSwitch.getAttribute("aria-checked")).toBe("true");
    expect(screen.getByText(/Fast · phone-friendly/i)).toBeTruthy();
  });
});
