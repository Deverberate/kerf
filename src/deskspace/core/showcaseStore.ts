import { evaluateDeskFit } from "./fitMath";
import { LAYOUT_TEMPLATES, type DeskLayoutTemplate } from "./layoutTemplates";
import {
  loadInitialState,
  sanitizeLayoutForPersistence,
} from "./persistence";
import type { DeskItem, DeskSpec, LightingMood, RenderStyle } from "./types";

export const SHOWCASE_STORAGE_KEY = "kerf.showcase.v1";
export const SHOWCASE_LIKES_KEY = "kerf.showcase.likes.v1";

export type ShowcaseCategory =
  | "all"
  | "coding"
  | "creator"
  | "study"
  | "music"
  | "gaming"
  | "community";

export interface ShowcaseSetup {
  id: string;
  title: string;
  author: string;
  tagline: string;
  notes: string;
  category: Exclude<ShowcaseCategory, "all">;
  source: "curated" | "yours" | "imported";
  createdAt: number;
  mood: LightingMood;
  renderStyle: RenderStyle;
  desk: DeskSpec;
  items: DeskItem[];
  baseLikes: number;
}

export interface ShowcaseSummary {
  itemCount: number;
  usedPct: number;
  freePct: number;
  allFit: boolean;
  issueCount: number;
  topGear: string[];
}

const CURATED_META: Record<
  string,
  {
    author: string;
    category: Exclude<ShowcaseCategory, "all">;
    notes: string;
    renderStyle: RenderStyle;
    baseLikes: number;
  }
> = {
  dorm_study: {
    author: "Kerf Studio",
    category: "study",
    notes: "Compact 120×60 birch footprint tuned for dorms: angled laptop riser frees space for a TKL board, notebook, and warm study lamp.",
    renderStyle: "toon",
    baseLikes: 42,
  },
  coding_studio: {
    author: "Kerf Studio",
    category: "coding",
    notes: "180×80 matte black dual-system rig with a 34\" ultrawide on a 100 cm shelf, side laptop riser, and smoked-glass mATX tower.",
    renderStyle: "studio",
    baseLikes: 68,
  },
  video_call: {
    author: "Kerf Studio",
    category: "creator",
    notes: "Creator & call desk on 160×80 walnut: boom arm, key lamp, and audio hub positioned for clean camera framing.",
    renderStyle: "toon",
    baseLikes: 37,
  },
  music_producer: {
    author: "Kerf Studio",
    category: "music",
    notes: "Symmetrical left/right studio monitors, desktop audio interface, MIDI keys, and headphone stand on a wide 180×80 surface.",
    renderStyle: "studio",
    baseLikes: 51,
  },
  console_lounge: {
    author: "Kerf Studio",
    category: "gaming",
    notes: "Warm golden-hour 160×80 walnut lounge setup pairing a 34\" display with a flat console and accent chair.",
    renderStyle: "toon",
    baseLikes: 29,
  },
  studio_print: {
    author: "Kerf Studio",
    category: "creator",
    notes: "Heavy maker & studio bench (200×90) fitting an 88-key weighted piano, 220mm bedslinger 3D printer, A4 printer, and scanner.",
    renderStyle: "blueprint",
    baseLikes: 54,
  },
};

export function templateToShowcaseSetup(tpl: DeskLayoutTemplate, index: number): ShowcaseSetup {
  const meta = CURATED_META[tpl.id] ?? {
    author: "Kerf Studio",
    category: "coding" as const,
    notes: tpl.note,
    renderStyle: "toon" as const,
    baseLikes: 20,
  };
  return {
    id: `curated-${tpl.id}`,
    title: tpl.name,
    author: meta.author,
    tagline: tpl.tagline,
    notes: meta.notes,
    category: meta.category,
    source: "curated",
    createdAt: Date.UTC(2026, 11, 1 + index),
    mood: tpl.mood,
    renderStyle: meta.renderStyle,
    desk: { ...tpl.desk },
    items: tpl.items.map((it) => ({ ...it })),
    baseLikes: meta.baseLikes,
  };
}

export function getCuratedShowcaseSetups(): ShowcaseSetup[] {
  return LAYOUT_TEMPLATES.map((tpl, idx) => templateToShowcaseSetup(tpl, idx));
}

export function loadUserShowcaseSetups(): ShowcaseSetup[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(SHOWCASE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: ShowcaseSetup[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== "object") continue;
      const r = entry as Record<string, unknown>;
      if (
        typeof r.id !== "string" ||
        typeof r.title !== "string" ||
        !r.desk ||
        !Array.isArray(r.items)
      ) {
        continue;
      }
      const clean = sanitizeLayoutForPersistence(
        r.desk as DeskSpec,
        r.items as DeskItem[],
      );
      valid.push({
        id: r.id,
        title: r.title.slice(0, 60),
        author: typeof r.author === "string" && r.author.trim() ? r.author.slice(0, 32) : "You",
        tagline:
          typeof r.tagline === "string" && r.tagline.trim()
            ? r.tagline.slice(0, 100)
            : `${clean.desk.widthCm}×${clean.desk.depthCm} cm · ${clean.items.length} items`,
        notes: typeof r.notes === "string" ? r.notes.slice(0, 320) : "",
        category:
          r.category === "coding" ||
          r.category === "creator" ||
          r.category === "study" ||
          r.category === "music" ||
          r.category === "gaming" ||
          r.category === "community"
            ? r.category
            : "community",
        source: r.source === "imported" ? "imported" : "yours",
        createdAt: typeof r.createdAt === "number" ? r.createdAt : Date.now(),
        mood:
          r.mood === "golden_hour" || r.mood === "studio_overcast" || r.mood === "late_night"
            ? r.mood
            : "late_night",
        renderStyle:
          r.renderStyle === "toon" || r.renderStyle === "studio" || r.renderStyle === "blueprint"
            ? r.renderStyle
            : "toon",
        desk: clean.desk,
        items: clean.items,
        baseLikes: typeof r.baseLikes === "number" ? r.baseLikes : 1,
      });
    }
    return valid;
  } catch {
    return [];
  }
}

function saveUserShowcaseSetups(setups: ShowcaseSetup[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SHOWCASE_STORAGE_KEY, JSON.stringify(setups));
  } catch {
    // Ignore storage quota errors
  }
}

export function publishShowcaseSetup(params: {
  title: string;
  author: string;
  notes: string;
  category?: Exclude<ShowcaseCategory, "all">;
  source?: "yours" | "imported";
  mood: LightingMood;
  renderStyle: RenderStyle;
  desk: DeskSpec;
  items: readonly DeskItem[];
}): ShowcaseSetup[] {
  const clean = sanitizeLayoutForPersistence(params.desk, params.items);
  const title = params.title.trim().slice(0, 60) || `${clean.desk.widthCm}×${clean.desk.depthCm} Custom Setup`;
  const author = params.author.trim().slice(0, 32) || "You";
  const materialLabel =
    clean.desk.material === "walnut"
      ? "Walnut"
      : clean.desk.material === "birch"
        ? "Birch"
        : "Matte";
  const entry: ShowcaseSetup = {
    id: `user-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    title,
    author,
    tagline: `${clean.desk.widthCm}×${clean.desk.depthCm} ${materialLabel} · ${clean.items.length} items`,
    notes: params.notes.trim().slice(0, 320),
    category: params.category ?? "community",
    source: params.source ?? "yours",
    createdAt: Date.now(),
    mood: params.mood,
    renderStyle: params.renderStyle,
    desk: clean.desk,
    items: clean.items,
    baseLikes: 1,
  };
  const existing = loadUserShowcaseSetups();
  const next = [entry, ...existing].slice(0, 24);
  saveUserShowcaseSetups(next);
  return next;
}

export function deleteUserShowcaseSetup(id: string): ShowcaseSetup[] {
  const next = loadUserShowcaseSetups().filter((s) => s.id !== id);
  saveUserShowcaseSetups(next);
  return next;
}

export function loadLikedSetupIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(SHOWCASE_LIKES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function toggleShowcaseLike(id: string): string[] {
  const current = new Set(loadLikedSetupIds());
  if (current.has(id)) current.delete(id);
  else current.add(id);
  const next = Array.from(current);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(SHOWCASE_LIKES_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }
  return next;
}

export function parseShareLinkToSetup(
  input: string,
  titleOverride?: string,
  authorOverride?: string,
): { setup: Omit<ShowcaseSetup, "id" | "createdAt" | "baseLikes"> } | { error: string } {
  const trimmed = input.trim();
  if (!trimmed) return { error: "Paste a Kerf share link first." };

  let hashPart = trimmed;
  try {
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
      const url = new URL(trimmed);
      hashPart = url.hash;
    } else if (trimmed.includes("#layout=")) {
      hashPart = trimmed.slice(trimmed.indexOf("#layout="));
    } else if (trimmed.startsWith("layout=")) {
      hashPart = `#${trimmed}`;
    }
  } catch {
    return { error: "That doesn't look like a valid URL." };
  }

  if (!hashPart.startsWith("#layout=")) {
    return { error: "No #layout= payload found in that link." };
  }

  const prevHash = typeof window !== "undefined" ? window.location.hash : "";
  try {
    if (typeof window !== "undefined") {
      // Temporarily parse via loadInitialState without mutating history URL permanently
      const rawHash = hashPart.slice(1);
      const hashParams = new URLSearchParams(rawHash);
      const rawLayout = hashParams.get("layout");
      const camParam = hashParams.get("cam");
      const styleParam = hashParams.get("style");
      const moodParam = hashParams.get("mood");
      void camParam;

      const parsed = JSON.parse(rawLayout ?? decodeURIComponent(hashPart.slice(8))) as {
        desk?: DeskSpec;
        items?: DeskItem[];
      };
      if (!parsed?.desk || !Array.isArray(parsed.items)) {
        return { error: "Shared link layout data is incomplete." };
      }
      const clean = sanitizeLayoutForPersistence(parsed.desk, parsed.items);
      const mood: LightingMood =
        moodParam === "golden_hour" || moodParam === "studio_overcast" || moodParam === "late_night"
          ? moodParam
          : "late_night";
      const renderStyle: RenderStyle =
        styleParam === "toon" || styleParam === "studio" || styleParam === "blueprint"
          ? styleParam
          : "toon";

      return {
        setup: {
          title:
            titleOverride?.trim().slice(0, 60) ||
            `${clean.desk.widthCm}×${clean.desk.depthCm} Shared Setup`,
          author: authorOverride?.trim().slice(0, 32) || "Imported",
          tagline: `${clean.desk.widthCm}×${clean.desk.depthCm} cm · ${clean.items.length} items`,
          notes: "Imported from a Kerf share link — ready to inspect or remix.",
          category: "community",
          source: "imported",
          mood,
          renderStyle,
          desk: clean.desk,
          items: clean.items,
        },
      };
    }
    void prevHash;
    void loadInitialState;
    return { error: "Browser environment required." };
  } catch {
    return { error: "Could not decode that Kerf share link." };
  }
}

export function summarizeShowcaseSetup(setup: ShowcaseSetup): ShowcaseSummary {
  const fit = evaluateDeskFit(setup.desk, setup.items);
  const topGear = setup.items
    .filter((it) => it.kind !== "mousepad" && it.kind !== "pen" && it.kind !== "mug")
    .slice(0, 4)
    .map((it) => it.label);
  return {
    itemCount: setup.items.length,
    usedPct: 100 - fit.freeAreaPct,
    freePct: fit.freeAreaPct,
    allFit: fit.allFit,
    issueCount: fit.issueCount,
    topGear,
  };
}
