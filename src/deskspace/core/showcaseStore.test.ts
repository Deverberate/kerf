import { describe, expect, it, beforeEach } from "vitest";
import {
  deleteUserShowcaseSetup,
  getCuratedShowcaseSetups,
  parseShareLinkToSetup,
  publishShowcaseSetup,
  summarizeShowcaseSetup,
} from "./showcaseStore";
import { encodeShareLayoutUrl } from "./persistence";
import { DEFAULT_DEMO_DESK, DEFAULT_DEMO_ITEMS } from "./presets";

describe("showcaseStore", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    const stub: Storage = {
      get length() {
        return store.size;
      },
      clear: () => store.clear(),
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, String(v)),
      removeItem: (k: string) => void store.delete(k),
      key: (i: number) => [...store.keys()][i] ?? null,
    };
    Object.defineProperty(window, "localStorage", { value: stub, configurable: true });
  });

  it("loads curated setups from LAYOUT_TEMPLATES with fit summaries", () => {
    const curated = getCuratedShowcaseSetups();
    expect(curated.length).toBeGreaterThanOrEqual(6);
    const summary = summarizeShowcaseSetup(curated[0]!);
    expect(summary.itemCount).toBeGreaterThan(0);
    expect(summary.usedPct).toBeGreaterThan(0);
  });

  it("publishes and deletes a user setup in localStorage", () => {
    const saved = publishShowcaseSetup({
      title: "My Custom Desk",
      author: "Jonah",
      notes: "Testing publish",
      mood: "late_night",
      renderStyle: "toon",
      desk: DEFAULT_DEMO_DESK,
      items: DEFAULT_DEMO_ITEMS,
    });
    expect(saved.length).toBe(1);
    expect(saved[0]!.title).toBe("My Custom Desk");
    expect(saved[0]!.author).toBe("Jonah");

    const afterDelete = deleteUserShowcaseSetup(saved[0]!.id);
    expect(afterDelete.length).toBe(0);
  });

  it("parses a Kerf share URL into an importable showcase setup", () => {
    const url = encodeShareLayoutUrl(window.location.origin, DEFAULT_DEMO_DESK, DEFAULT_DEMO_ITEMS, {
      renderStyle: "blueprint",
      mood: "golden_hour",
    });
    const res = parseShareLinkToSetup(url, "Friend Rig", "Alex");
    expect("setup" in res).toBe(true);
    if ("setup" in res) {
      expect(res.setup.title).toBe("Friend Rig");
      expect(res.setup.author).toBe("Alex");
      expect(res.setup.renderStyle).toBe("blueprint");
      expect(res.setup.mood).toBe("golden_hour");
      expect(res.setup.items.length).toBe(DEFAULT_DEMO_ITEMS.length);
    }
  });

  it("returns an error for invalid share links", () => {
    const res = parseShareLinkToSetup("#not-a-layout");
    expect("error" in res).toBe(true);
  });
});
