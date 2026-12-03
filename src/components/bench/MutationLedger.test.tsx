import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { MutationReceipt } from "@/core/useWorkshopBuilder";

import { MutationLedger } from "./MutationLedger";

/**
 * M4.4c construction ledger: it may only report outcomes the engine already
 * accepted, and undo must be visibly unavailable when there is nothing to reverse.
 */

const BASE_PROPS = {
  canUndo: false,
  undoLabel: null,
  undoDepth: 0,
  historyLimit: 20,
  engineReady: true,
  onUndo: vi.fn(),
};

function receipt(overrides: Partial<MutationReceipt> = {}): MutationReceipt {
  return {
    kind: "install",
    slot: "cooler",
    label: "Install Noctua NH-L9x65",
    status: "applied",
    sequence: 1,
    ...overrides,
  };
}

describe("M4.4c MutationLedger", () => {
  it("shows a disabled undo and an honest empty state when nothing was mutated", () => {
    render(<MutationLedger {...BASE_PROPS} lastMutation={null} />);

    const undo = screen.getByRole("button", {
      name: /Undo unavailable — no reversible mutation/i,
    });
    expect(undo.hasAttribute("disabled")).toBe(true);
    expect(screen.getByText("0/20 reversible")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toMatch(/No component mutations yet/i);
  });

  it("names the exact reversible mutation and invokes undo once", () => {
    const onUndo = vi.fn();
    render(
      <MutationLedger
        {...BASE_PROPS}
        canUndo
        undoDepth={1}
        undoLabel="Undo Install Noctua NH-L9x65"
        onUndo={onUndo}
        lastMutation={receipt()}
      />,
    );

    const undo = screen.getByRole("button", { name: "Undo Install Noctua NH-L9x65" });
    expect(undo.hasAttribute("disabled")).toBe(false);
    expect(screen.getByText("1/20 reversible")).toBeTruthy();

    const status = screen.getByRole("status");
    expect(status.textContent).toMatch(/Applied/);
    expect(status.textContent).toMatch(/Install Noctua NH-L9x65/);

    fireEvent.click(undo);
    expect(onUndo).toHaveBeenCalledTimes(1);
  });

  it("reports a restored mutation as restored, not as a new installation", () => {
    render(
      <MutationLedger
        {...BASE_PROPS}
        undoDepth={0}
        lastMutation={receipt({ status: "restored", kind: "remove", label: "Remove MSI RTX 4090" })}
      />,
    );

    const status = screen.getByRole("status");
    expect(status.textContent).toMatch(/Restored/);
    expect(status.textContent).toMatch(/Remove MSI RTX 4090/);
    expect(screen.getByRole("button", { name: /Undo unavailable/i }).hasAttribute("disabled")).toBe(
      true,
    );
  });

  it("surfaces a rejected mutation and disables undo while the engine is unavailable", () => {
    render(
      <MutationLedger
        {...BASE_PROPS}
        engineReady={false}
        canUndo
        undoDepth={1}
        undoLabel="Undo Remove MSI RTX 4090"
        lastMutation={receipt({ status: "rejected", kind: "remove", label: "Remove MSI RTX 4090" })}
      />,
    );

    expect(screen.getByRole("status").textContent).toMatch(/Rejected/);
    const undo = screen.getByRole("button", { name: /engine not ready/i });
    expect(undo.hasAttribute("disabled")).toBe(true);
  });
});
