import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import App from "@/App";

describe("Kerf App", () => {
  it("opens on Kerf at / and renders the 3D desk configurator", () => {
    window.history.replaceState({}, "", "/");
    render(<App />);

    expect(screen.getAllByText(/KERF/i).length).toBeGreaterThan(0);
    const sceneBtn = screen.getByRole("button", { name: /Scene/i });
    expect(sceneBtn).toBeTruthy();
    fireEvent.click(sceneBtn);
    const exportTab = screen.getByRole("tab", { name: /^Export$/i });
    fireEvent.click(exportTab);
    expect(screen.getByRole("button", { name: /Reset/i })).toBeTruthy();
  });

  it("opens the animated adjustments dropdown when clicking the fit status pill", () => {
    window.history.replaceState({}, "", "/");
    render(<App />);

    const statusPill = screen.getByRole("button", { name: /items? need adjustment|All \d+ items fit/i });
    fireEvent.click(statusPill);
    expect(screen.getByRole("region", { name: /Suggested Adjustments/i })).toBeTruthy();
  });

  it("renders a 404 recovery page on unknown paths", () => {
    window.history.replaceState({}, "", "/does-not-exist");
    render(<App />);
    expect(screen.getByText(/404 · Route Not Found/i)).toBeTruthy();
  });
});
