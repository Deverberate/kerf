// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { StepperNumberInput } from "./StepperNumberInput";

afterEach(() => cleanup());

describe("StepperNumberInput draft commits", () => {
  it("does not call onChange while typing, commits on Enter", () => {
    const onChange = vi.fn();
    render(<StepperNumberInput label="Width" value={60} min={10} max={200} onChange={onChange} />);
    const input = screen.getByDisplayValue("60");
    fireEvent.change(input, { target: { value: "61" } });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith(61);
  });

  it("step buttons commit immediately from the current value", () => {
    const onChange = vi.fn();
    render(<StepperNumberInput label="Width" value={60} min={10} max={200} step={2} onChange={onChange} />);
    fireEvent.click(screen.getByLabelText("Increase Width"));
    expect(onChange).toHaveBeenCalledWith(62);
    fireEvent.click(screen.getByLabelText("Decrease Width"));
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it("Escape reverts the draft without committing", () => {
    const onChange = vi.fn();
    render(<StepperNumberInput label="Width" value={60} min={10} max={200} onChange={onChange} />);
    const input = screen.getByDisplayValue("60");
    fireEvent.change(input, { target: { value: "999" } });
    fireEvent.keyDown(input, { key: "Escape" });
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue("60")).toBeTruthy();
  });
});
