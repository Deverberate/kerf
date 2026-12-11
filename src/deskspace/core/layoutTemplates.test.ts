import { describe, expect, it } from "vitest";

import { evaluateDeskFit } from "./fitMath";
import { LAYOUT_TEMPLATES } from "./layoutTemplates";
import { generateQrMatrix } from "./qrCode";

describe("layoutTemplates", () => {
  it("provides 5 editable templates that all pass evaluateDeskFit cleanly", () => {
    expect(LAYOUT_TEMPLATES.length).toBe(5);

    for (const tpl of LAYOUT_TEMPLATES) {
      expect(tpl.note).toMatch(/Example layout/i);
      const report = evaluateDeskFit(tpl.desk, tpl.items);
      expect(report.allFit).toBe(true);
      expect(report.issueCount).toBe(0);
    }
  });

  it("generates a square QR matrix with valid finder patterns for a live URL", () => {
    const mat = generateQrMatrix("https://deskspace.embarko.app");
    expect(mat.length).toBeGreaterThanOrEqual(25);
    expect(mat[0]?.length).toBe(mat.length);
    // Top-left 7x7 finder outer border
    expect(mat[0]?.[0]).toBe(true);
    expect(mat[0]?.[6]).toBe(true);
    expect(mat[3]?.[3]).toBe(true);
    expect(mat[0]?.[7]).toBe(false);
  });
});
