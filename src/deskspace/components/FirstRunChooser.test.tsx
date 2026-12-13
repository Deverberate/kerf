// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LAYOUT_TEMPLATES } from "../core/layoutTemplates";
import { DESK_PRESETS } from "../core/presets";
import { FirstRunChooser } from "./FirstRunChooser";

afterEach(() => cleanup());

function renderChooser() {
  const props = {
    panelSurface: "bg-black",
    templates: LAYOUT_TEMPLATES,
    deskPresets: DESK_PRESETS,
    onPickTemplate: vi.fn(),
    onPickGuided: vi.fn(),
    onPickBlank: vi.fn(),
    onSkip: vi.fn(),
  };
  render(<FirstRunChooser {...props} />);
  return props;
}

describe("FirstRunChooser", () => {
  it("offers template, guided, and blank entry paths", () => {
    renderChooser();
    expect(screen.getByText(/Start from a template/i)).toBeTruthy();
    expect(screen.getByText(/Guided: pick my desk size/i)).toBeTruthy();
    expect(screen.getByText(/Blank desk/i)).toBeTruthy();
  });

  it("guided path picks a desk preset by exact cm", () => {
    const props = renderChooser();
    fireEvent.click(screen.getByText(/Guided: pick my desk size/i));
    const preset = DESK_PRESETS[0]!;
    fireEvent.click(screen.getByText(preset.label));
    expect(props.onPickGuided).toHaveBeenCalledWith(preset);
  });

  it("template path applies the chosen template", () => {
    const props = renderChooser();
    fireEvent.click(screen.getByText(/Start from a template/i));
    const tpl = LAYOUT_TEMPLATES[0]!;
    fireEvent.click(screen.getByText(tpl.name));
    expect(props.onPickTemplate).toHaveBeenCalledWith(tpl);
  });

  it("blank and skip are one tap", () => {
    const props = renderChooser();
    fireEvent.click(screen.getByText(/Blank desk/i));
    expect(props.onPickBlank).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByLabelText(/Skip — keep the demo desk/i));
    expect(props.onSkip).toHaveBeenCalledTimes(1);
  });
});
