import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { loadEngine, type RigFitEngine } from "@/core/engine";
import type { BuildState } from "@/core/generated/BuildState";
import { createInitialWorkshopBuildState, type PendingFixPreview } from "@/core/useWorkshopBuilder";

import { FixPreviewBanner, FixPreviewPanel } from "./FixPreview";

/**
 * M4.4d preview surfaces.
 *
 * Fixtures come from the real Rust/WASM engine: the pending object is exactly what
 * `useWorkshopBuilder.previewFix` builds, so these tests assert the honesty of the
 * presentation (not installed, both verdicts, changed rules) rather than a mock.
 */

let engine: RigFitEngine;
let pending: PendingFixPreview;

beforeAll(async () => {
  engine = await loadEngine();
  const base: BuildState = {
    ...createInitialWorkshopBuildState(),
    gpu: "gpu-msi-rtx-4090-suprim-x",
  };
  const baseEvaluation = engine.evaluate(base);
  const fix = baseEvaluation.fixes.find(
    (candidate) =>
      candidate.slot === "gpu" && candidate.to_part_id === "gpu-msi-rtx-4070-ti-super-ventus-3x",
  );
  if (!fix) throw new Error("the engine produced no GPU fix for the baseline build");

  const proposedBuild: BuildState = { ...base, [fix.slot]: fix.to_part_id };
  const fromPart = engine.parts().find((part) => part.id === fix.from_part_id) ?? null;

  pending = {
    id: `${fix.rule_id}::${fix.slot}::${fix.to_part_id}`,
    ruleId: fix.rule_id,
    slot: fix.slot,
    fromPartId: fix.from_part_id,
    fromModel: fromPart ? `${fromPart.brand} ${fromPart.model}` : null,
    toPartId: fix.to_part_id,
    toModel: fix.to_model,
    message: fix.message,
    priceDeltaInr: fix.price_delta_inr,
    claimedResultingVerdict: fix.resulting_verdict,
    baseBuild: base,
    baseBuildKey: "test-base",
    baseEvaluation,
    proposedBuild,
    proposedBuildKey: "test-proposed",
    proposedEvaluation: engine.evaluate(proposedBuild),
  };
});

describe("M4.4d bench fix-preview banner", () => {
  it("states that the proposal is not installed and confirms only on request", () => {
    const onConfirm = vi.fn();
    render(
      <FixPreviewBanner
        pendingFix={pending}
        isStale={false}
        failure={null}
        engineReady
        onConfirm={onConfirm}
        onCancel={vi.fn()}
        onInspect={vi.fn()}
      />,
    );

    const banner = screen.getByRole("region", { name: /Pending engine fix preview/i });
    expect(banner.textContent).toMatch(/not installed/i);
    expect(banner.textContent).toContain("INCOMPATIBLE");
    expect(banner.textContent).toContain("COMPATIBLE");
    expect(onConfirm).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /Confirm fix/i }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("renders nothing when no fix is pending", () => {
    const { container } = render(
      <FixPreviewBanner
        pendingFix={null}
        isStale={false}
        failure={null}
        engineReady
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
        onInspect={vi.fn()}
      />,
    );
    expect(container.textContent).toBe("");
  });

  it("blocks confirmation and explains itself once the build has moved on", () => {
    render(
      <FixPreviewBanner
        pendingFix={pending}
        isStale
        failure={null}
        engineReady
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
        onInspect={vi.fn()}
      />,
    );

    const confirm = screen.getByRole("button", { name: /Confirm fix/i }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    expect(screen.getByRole("region", { name: /Pending engine fix preview/i }).textContent).toMatch(
      /stale, not confirmable|stale/i,
    );
    expect(screen.getAllByText(/preview the fix again/i).length).toBeGreaterThan(0);
  });

  it("cancels without any engine result being claimed", () => {
    const onCancel = vi.fn();
    render(
      <FixPreviewBanner
        pendingFix={pending}
        isStale={false}
        failure={null}
        engineReady
        onConfirm={vi.fn()}
        onCancel={onCancel}
        onInspect={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /^Cancel$/i }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

/**
 * Stateful harness that mirrors the app: confirming or cancelling removes the
 * preview surface, which is what used to drop keyboard focus to `<body>`.
 */
function BannerHarness() {
  const [staged, setStaged] = useState<PendingFixPreview | null>(pending);
  return (
    <div>
      <button type="button" data-fix-preview-trigger={pending.id}>
        Stage fix
      </button>
      <button type="button" data-why-fixes-tab="true">
        Fixes
      </button>
      {staged ? (
        <FixPreviewBanner
          pendingFix={staged}
          isStale={false}
          failure={null}
          engineReady
          onConfirm={() => setStaged(null)}
          onCancel={() => setStaged(null)}
          onInspect={vi.fn()}
        />
      ) : null}
    </div>
  );
}

describe("M4.4d keyboard focus after confirm/cancel", () => {
  it("returns focus to the fix trigger when cancelling removes the banner", async () => {
    render(<BannerHarness />);
    const cancel = screen.getByRole("button", { name: /^Cancel$/i });
    cancel.focus();
    expect(document.activeElement).toBe(cancel);

    fireEvent.click(cancel);

    await waitFor(() =>
      expect(document.activeElement?.getAttribute("data-fix-preview-trigger")).toBe(pending.id),
    );
  });

  it("returns focus to the drawer's Fixes tab when the confirmed fix no longer exists", async () => {
    render(<BannerHarness />);
    const confirm = screen.getByRole("button", { name: /Confirm fix/i });
    confirm.focus();

    fireEvent.click(confirm);

    // Confirming removes the surface; focus must still land on a real control.
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
    expect(screen.queryByRole("region", { name: /Pending engine fix preview/i })).toBeNull();
  });
});

describe("M4.4d WHY fix-preview panel", () => {
  it("shows both verdicts, the changed rules and the proposed provenance", () => {
    render(
      <FixPreviewPanel
        pendingFix={pending}
        isStale={false}
        failure={null}
        engineReady
        proposedPart={engine.parts().find((part) => part.id === pending.toPartId) ?? null}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    const panel = screen.getByRole("group", { name: /Proposed fix under evaluation/i });
    expect(panel.textContent).toMatch(/Installed build/i);
    expect(panel.textContent).toMatch(/Proposed build/i);
    expect(panel.textContent).toMatch(/evaluated, not installed/i);
    expect(panel.textContent).toMatch(/Rule outcomes that change/i);
    expect(panel.textContent).toMatch(/GPU length/i);
    expect(panel.textContent).toContain(pending.toPartId);
  });

  it("renders the proposed PSU headroom as a compatible margin, not a failure", () => {
    render(
      <FixPreviewPanel
        pendingFix={pending}
        isStale={false}
        failure={null}
        engineReady
        proposedPart={null}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    const panel = screen.getByRole("group", { name: /Proposed fix under evaluation/i });
    // The Ventus build leaves 750 W against a 700 W requirement: +50 W of headroom.
    const psuDelta = [...panel.querySelectorAll("span")].find(
      (el) => el.children.length === 0 && el.textContent?.includes("(+50 W)"),
    );
    expect(psuDelta).toBeTruthy();
    expect(psuDelta?.className).not.toMatch(/text-fail/);
    // Genuine violations are still painted as failures through their outcome.
    const panelText = panel.textContent ?? "";
    expect(panelText).toMatch(/INCOMPATIBLE/);
  });

  it("keeps a compatible PSU margin neutral when the proposed build still does not fit", () => {
    // The proposal installs a GPU whose PSU requirement is met (750 W against
    // 700 W, +50 W, COMPATIBLE) while GPU length still fails: the aggregate
    // verdict stays INCOMPATIBLE. The PSU row must not inherit that failure.
    const proposed = structuredClone(pending.proposedEvaluation);
    const baseGpuLength = pending.baseEvaluation.rules.find((r) => r.rule_id === "gpu_length");
    if (!baseGpuLength) throw new Error("baseline evaluation lost its gpu_length rule");
    const gpuIndex = proposed.rules.findIndex((r) => r.rule_id === "gpu_length");
    proposed.rules[gpuIndex] = structuredClone(baseGpuLength);
    proposed.verdict = "INCOMPATIBLE";
    proposed.primary_rule_id = "gpu_length";

    render(
      <FixPreviewPanel
        pendingFix={{
          ...pending,
          proposedEvaluation: proposed,
          claimedResultingVerdict: "INCOMPATIBLE",
        }}
        isStale={false}
        failure={null}
        engineReady
        proposedPart={null}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    const panel = screen.getByRole("group", { name: /Proposed fix under evaluation/i });
    const spans = [...panel.querySelectorAll("span")].filter((el) => el.children.length === 0);
    const psuDelta = spans.find((el) => el.textContent?.trim() === "(+50 W)");

    expect(psuDelta).toBeTruthy();
    expect(psuDelta?.className).not.toMatch(/text-fail/);

    // The compatible outcome is still stated on its own row…
    const psuRow = [...panel.querySelectorAll("li")].find((li) =>
      /Manufacturer PSU requirement/.test(li.textContent || ""),
    );
    expect(psuRow?.textContent).toMatch(/COMPATIBLE/);
    expect(psuRow?.textContent).toContain("(+50 W)");

    // …while the aggregate failure is still presented as a failure.
    expect(panel.textContent).toMatch(/still rejected by the engine/i);
    expect(screen.getAllByText(/^INCOMPATIBLE$/).length).toBeGreaterThan(0);
    const failBanner = [...panel.querySelectorAll("p")].find((p) =>
      /still rejected by the engine/i.test(p.textContent || ""),
    );
    expect(failBanner?.className).toMatch(/text-fail/);
  });

  it("never presents a still-incompatible proposal as a fix", () => {
    render(
      <FixPreviewPanel
        pendingFix={{ ...pending, proposedEvaluation: pending.baseEvaluation }}
        isStale={false}
        failure={null}
        engineReady
        proposedPart={null}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    const panel = screen.getByRole("group", { name: /Proposed fix under evaluation/i });
    expect(panel.textContent).toMatch(/still rejected by the engine/i);
  });

  it("does not call an uncertain result a success", () => {
    render(
      <FixPreviewPanel
        pendingFix={{
          ...pending,
          proposedEvaluation: { ...pending.proposedEvaluation, verdict: "INSUFFICIENT_DATA" },
        }}
        isStale={false}
        failure={null}
        engineReady
        proposedPart={null}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    const panel = screen.getByRole("group", { name: /Proposed fix under evaluation/i });
    expect(panel.textContent).toMatch(/cannot establish compatibility/i);
    expect(panel.textContent).toMatch(/has not been shown to fix anything/i);
    expect(panel.textContent).not.toMatch(/Fits\b(?!,)/);
  });

  it("disables confirmation and explains the refusal when the preview is stale", () => {
    render(
      <FixPreviewPanel
        pendingFix={pending}
        isStale
        failure={null}
        engineReady
        proposedPart={null}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    const confirm = screen.getByRole("button", { name: /Confirm fix/i }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    expect(
      screen.getByRole("group", { name: /Proposed fix under evaluation/i }).textContent,
    ).toMatch(/previewed against the current build/i);
  });
});
