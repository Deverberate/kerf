import { memo, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  Check,
  Copy,
  Heart,
  Link2,
  MessageSquare,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from "lucide-react";

import { cx } from "@/lib/cx";
import { copyTextWithFallback } from "../core/clipboard";
import { encodeShareLayoutUrl } from "../core/persistence";
import {
  deleteUserShowcaseSetup,
  getCuratedShowcaseSetups,
  loadLikedSetupIds,
  loadUserShowcaseSetups,
  parseShareLinkToSetup,
  publishShowcaseSetup,
  summarizeShowcaseSetup,
  toggleShowcaseLike,
  type ShowcaseCategory,
  type ShowcaseSetup,
} from "../core/showcaseStore";
import type { DeskItem, DeskItemKind, DeskSpec, LightingMood, RenderStyle } from "../core/types";

interface ShowcaseViewProps {
  open: boolean;
  panelSurface: string;
  currentDesk: DeskSpec;
  currentItems: readonly DeskItem[];
  currentMood: LightingMood;
  currentRenderStyle: RenderStyle;
  onImportSetup: (setup: ShowcaseSetup) => void;
  onOpenFeedback: () => void;
  onClose: () => void;
}

const ITEM_COLOR_MAP: Partial<Record<DeskItemKind, string>> = {
  monitor: "#38bdf8",
  laptop: "#818cf8",
  laptop_stand: "#6366f1",
  keyboard: "#e58f3c",
  mouse: "#fbbf77",
  mousepad: "#334155",
  pc_case: "#34d399",
  console: "#34d399",
  speaker: "#c084fc",
  audio_interface: "#c084fc",
  mic_arm: "#c084fc",
  headphone_stand: "#c084fc",
  piano_keyboard: "#a855f7",
  desk_shelf: "#64748b",
  drawer_unit: "#475569",
  side_extension: "#475569",
  chair: "#1e293b",
  lamp: "#fde047",
  printer_3d: "#fb7185",
  printer: "#94a3b8",
  scanner: "#94a3b8",
};

const SetupBlueprintSvg = memo(function SetupBlueprintSvg({
  desk,
  items,
  className,
}: {
  desk: DeskSpec;
  items: readonly DeskItem[];
  className?: string;
}) {
  const pad = 44;
  const vbW = Math.max(120, desk.widthCm) + pad * 2;
  const vbH = Math.max(80, desk.depthCm) + pad * 2 + 24;
  const halfW = desk.widthCm / 2;
  const halfD = desk.depthCm / 2;
  const deskFill =
    desk.material === "walnut"
      ? "rgba(120, 74, 42, 0.34)"
      : desk.material === "birch"
        ? "rgba(216, 186, 144, 0.24)"
        : "rgba(30, 38, 52, 0.65)";

  return (
    <svg
      viewBox={`${-vbW / 2} ${-vbH / 2 + 8} ${vbW} ${vbH}`}
      className={cx("h-full w-full select-none", className)}
      aria-hidden="true"
    >
      <defs>
        <pattern id={`grid-${desk.id}`} width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(148,163,184,0.08)" strokeWidth="0.8" />
        </pattern>
      </defs>
      <rect
        x={-vbW / 2}
        y={-vbH / 2 + 8}
        width={vbW}
        height={vbH}
        fill={`url(#grid-${desk.id})`}
      />

      <rect
        x={-halfW}
        y={-halfD}
        width={desk.widthCm}
        height={desk.depthCm}
        rx={3}
        fill={deskFill}
        stroke="rgba(255,255,255,0.28)"
        strokeWidth="1.4"
      />

      {[...items]
        .sort((a, b) => {
          const rank = (k: DeskItemKind) =>
            k === "chair" ? 0 : k === "mousepad" ? 1 : k === "desk_shelf" || k === "laptop_stand" ? 2 : 3;
          return rank(a.kind) - rank(b.kind);
        })
        .map((it) => {
          const color = ITEM_COLOR_MAP[it.kind] ?? "#94a3b8";
          const isSupport = it.kind === "mousepad" || it.kind === "desk_shelf" || it.kind === "chair";
          return (
            <g
              key={it.id}
              transform={`translate(${it.xCm}, ${it.zCm}) rotate(${it.rotationDeg})`}
            >
              <rect
                x={-it.widthCm / 2}
                y={-it.depthCm / 2}
                width={it.widthCm}
                height={it.depthCm}
                rx={it.kind === "mug" ? it.widthCm / 2 : 1.5}
                fill={color}
                fillOpacity={isSupport ? 0.22 : 0.42}
                stroke={color}
                strokeOpacity={isSupport ? 0.55 : 0.9}
                strokeWidth="1.1"
              />
            </g>
          );
        })}

      <text
        x={0}
        y={-halfD - 10}
        textAnchor="middle"
        fill="rgba(255,255,255,0.48)"
        fontSize="9"
        fontFamily="ui-monospace, Menlo, monospace"
      >
        {desk.widthCm} × {desk.depthCm} cm
      </text>
    </svg>
  );
});

export function ShowcaseView({
  open,
  panelSurface,
  currentDesk,
  currentItems,
  currentMood,
  currentRenderStyle,
  onImportSetup,
  onOpenFeedback,
  onClose,
}: ShowcaseViewProps) {
  const [rendered, setRendered] = useState(open);
  const [visible, setVisible] = useState(open);

  useEffect(() => {
    if (open) {
      setRendered(true);
      const id = requestAnimationFrame(() => {
        requestAnimationFrame(() => setVisible(true));
      });
      return () => cancelAnimationFrame(id);
    } else {
      setVisible(false);
      const timer = window.setTimeout(() => setRendered(false), 380);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  const curatedSetups = useMemo(() => getCuratedShowcaseSetups(), []);
  const [userSetups, setUserSetups] = useState<ShowcaseSetup[]>(() => loadUserShowcaseSetups());
  const [likedIds, setLikedIds] = useState<string[]>(() => loadLikedSetupIds());

  const [filterTab, setFilterTab] = useState<"all" | "yours" | ShowcaseCategory>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSetup, setSelectedSetup] = useState<ShowcaseSetup | null>(null);

  const [composerOpen, setComposerOpen] = useState(false);
  const [composerTab, setComposerTab] = useState<"publish" | "import">("publish");

  const [pubTitle, setPubTitle] = useState("");
  const [pubAuthor, setPubAuthor] = useState("");
  const [pubCategory, setPubCategory] = useState<Exclude<ShowcaseCategory, "all">>("coding");
  const [pubNotes, setPubNotes] = useState("");

  const [shareInput, setShareInput] = useState("");
  const [shareTitle, setShareTitle] = useState("");
  const [shareAuthor, setShareAuthor] = useState("");

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (selectedSetup) {
          setSelectedSetup(null);
        } else if (composerOpen) {
          setComposerOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, selectedSetup, composerOpen, onClose]);

  const allSetups = useMemo(() => [...userSetups, ...curatedSetups], [userSetups, curatedSetups]);

  const setupSummaries = useMemo(
    () => new Map(allSetups.map((s) => [s.id, summarizeShowcaseSetup(s)])),
    [allSetups],
  );

  const filteredSetups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allSetups.filter((s) => {
      if (filterTab === "yours" && s.source === "curated") return false;
      if (
        filterTab !== "all" &&
        filterTab !== "yours" &&
        s.category !== filterTab
      ) {
        return false;
      }
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.author.toLowerCase().includes(q) ||
        s.tagline.toLowerCase().includes(q) ||
        s.notes.toLowerCase().includes(q) ||
        s.items.some((it) => it.label.toLowerCase().includes(q))
      );
    });
  }, [allSetups, filterTab, searchQuery]);

  const handlePublishCurrent = () => {
    const next = publishShowcaseSetup({
      title: pubTitle,
      author: pubAuthor,
      notes: pubNotes,
      category: pubCategory,
      source: "yours",
      mood: currentMood,
      renderStyle: currentRenderStyle,
      desk: currentDesk,
      items: currentItems,
    });
    setUserSetups(next);
    setPubTitle("");
    setPubNotes("");
    setComposerOpen(false);
    setFilterTab("all");
    toast.success("Published your setup to Showcase!");
  };

  const handleImportLink = (launchImmediately: boolean) => {
    const res = parseShareLinkToSetup(shareInput, shareTitle, shareAuthor);
    if ("error" in res) {
      toast.error(res.error);
      return;
    }
    const next = publishShowcaseSetup({
      title: res.setup.title,
      author: res.setup.author,
      notes: res.setup.notes,
      category: res.setup.category,
      source: "imported",
      mood: res.setup.mood,
      renderStyle: res.setup.renderStyle,
      desk: res.setup.desk,
      items: res.setup.items,
    });
    setUserSetups(next);
    setShareInput("");
    setShareTitle("");
    setShareAuthor("");
    setComposerOpen(false);
    const created = next[0];
    if (launchImmediately && created) {
      onImportSetup(created);
    } else {
      toast.success("Added shared setup to Showcase!");
    }
  };

  const handleDelete = (id: string) => {
    setUserSetups(deleteUserShowcaseSetup(id));
    if (selectedSetup?.id === id) setSelectedSetup(null);
    toast("Removed setup from Showcase");
  };

  const handleLike = (id: string) => {
    setLikedIds(toggleShowcaseLike(id));
  };

  if (!rendered) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Kerf Setup Showcase"
      className={cx(
        "fixed inset-0 z-40 flex flex-col bg-[#07090d]/95 backdrop-blur-2xl transition-all duration-400 ease-[cubic-bezier(0.22,1,0.36,1)]",
        visible
          ? "pointer-events-auto translate-y-0 scale-100 opacity-100"
          : "pointer-events-none translate-y-5 scale-[0.985] opacity-0",
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-15"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(56,189,248,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.16) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />

      <header className="relative z-10 border-b border-white/10 bg-[#0b0e14]/80 px-4 py-3 backdrop-blur-xl sm:px-6 sm:py-4">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="spring-pill inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/8 px-3 py-1.5 font-mono text-[11px] text-white hover:bg-white/15"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              <span>Back to 3D Stage</span>
            </button>
            <div>
              <h1 className="flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-[0.18em] text-white sm:text-sm">
                <Sparkles className="size-3.5 text-[#e58f3c]" aria-hidden="true" />
                <span>Setup Showcase</span>
              </h1>
              <p className="hidden text-[11px] text-white/55 sm:block">
                Inspect community &amp; studio builds, publish yours, or import any setup to give it your own twist.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenFeedback}
              className="spring-pill inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/8 px-3 py-1.5 font-mono text-[11px] text-white/85 hover:bg-white/15 hover:text-white"
            >
              <MessageSquare className="size-3.5 text-[#38bdf8]" aria-hidden="true" />
              <span>Feedback</span>
            </button>
            <button
              type="button"
              onClick={() => setComposerOpen((v) => !v)}
              className="spring-pill inline-flex items-center gap-1.5 rounded-full bg-[#e58f3c] px-3.5 py-1.5 font-mono text-[11px] font-semibold text-[#090b0e] hover:opacity-95"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              <span>Add Setup</span>
            </button>
          </div>
        </div>
      </header>

      <div className="relative z-10 flex-1 overflow-y-auto px-4 py-5 sm:px-6 sm:py-6">
        <div className="mx-auto max-w-6xl space-y-5">
          {composerOpen && (
            <section
              aria-label="Add or import a setup"
              className={cx(
                panelSurface,
                "rounded-2xl p-4 sm:p-5",
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setComposerTab("publish")}
                    className={cx(
                      "rounded-full px-3 py-1 font-mono text-[11px] transition-colors",
                      composerTab === "publish"
                        ? "bg-[#e58f3c] font-semibold text-[#090b0e]"
                        : "bg-white/8 text-white/75 hover:bg-white/15",
                    )}
                  >
                    Publish Current Desk
                  </button>
                  <button
                    type="button"
                    onClick={() => setComposerTab("import")}
                    className={cx(
                      "inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-[11px] transition-colors",
                      composerTab === "import"
                        ? "bg-[#38bdf8] font-semibold text-[#090b0e]"
                        : "bg-white/8 text-white/75 hover:bg-white/15",
                    )}
                  >
                    <Link2 className="size-3" aria-hidden="true" />
                    <span>Import Share Link</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setComposerOpen(false)}
                  aria-label="Close add setup panel"
                  className="rounded-full p-1 text-white/60 hover:bg-white/10 hover:text-white"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>

              {composerTab === "publish" ? (
                <div className="mt-4 grid gap-4 md:grid-cols-[240px_1fr]">
                  <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-black/35 p-3">
                    <div className="h-36 w-full">
                      <SetupBlueprintSvg desk={currentDesk} items={currentItems} />
                    </div>
                    <div className="mt-2 font-mono text-[10px] text-white/60">
                      {currentDesk.widthCm}×{currentDesk.depthCm} cm · {currentItems.length} items
                    </div>
                  </div>
                  <div className="space-y-3">
                    <div className="grid gap-3 sm:grid-cols-3">
                      <input
                        type="text"
                        value={pubTitle}
                        onChange={(e) => setPubTitle(e.target.value)}
                        placeholder="Setup title (e.g., Midnight Dev Rig)"
                        maxLength={60}
                        className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-white/40 focus:border-[#e58f3c]/60 focus:outline-none sm:col-span-2"
                      />
                      <input
                        type="text"
                        value={pubAuthor}
                        onChange={(e) => setPubAuthor(e.target.value)}
                        placeholder="Your name / handle"
                        maxLength={32}
                        className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-white/40 focus:border-[#e58f3c]/60 focus:outline-none"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-white/50">
                        Category:
                      </span>
                      {(["coding", "creator", "study", "music", "gaming", "community"] as const).map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setPubCategory(cat)}
                          className={cx(
                            "rounded-full px-2.5 py-0.5 font-mono text-[10px] capitalize transition-colors",
                            pubCategory === cat
                              ? "bg-white text-[#090b0e] font-semibold"
                              : "bg-white/8 text-white/70 hover:bg-white/15",
                          )}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                    <textarea
                      value={pubNotes}
                      onChange={(e) => setPubNotes(e.target.value)}
                      placeholder="Short note about what makes this setup work (optional)"
                      maxLength={320}
                      rows={2}
                      className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-white/40 focus:border-[#e58f3c]/60 focus:outline-none"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handlePublishCurrent}
                        className="spring-pill inline-flex items-center gap-1.5 rounded-full bg-[#e58f3c] px-4 py-2 font-mono text-[11px] font-semibold text-[#090b0e] hover:opacity-95"
                      >
                        <Check className="size-3.5" aria-hidden="true" />
                        <span>Publish to Showcase</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  <p className="text-xs text-white/70">
                    Paste a Kerf share link (<code className="rounded bg-white/10 px-1 py-0.5 font-mono text-[10px]">#layout=...</code>) from a friend to inspect it here or load it straight onto your 3D stage.
                  </p>
                  <textarea
                    value={shareInput}
                    onChange={(e) => setShareInput(e.target.value)}
                    placeholder="Paste a Kerf share link (#layout=...)"
                    rows={2}
                    className="w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-[11px] text-white placeholder:text-white/35 focus:border-[#38bdf8]/60 focus:outline-none"
                  />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <input
                      type="text"
                      value={shareTitle}
                      onChange={(e) => setShareTitle(e.target.value)}
                      placeholder="Custom title (optional)"
                      maxLength={60}
                      className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-white/40 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={shareAuthor}
                      onChange={(e) => setShareAuthor(e.target.value)}
                      placeholder="Author name (optional)"
                      maxLength={32}
                      className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-white/40 focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => handleImportLink(false)}
                      className="rounded-full border border-white/20 bg-white/10 px-4 py-2 font-mono text-[11px] text-white hover:bg-white/15"
                    >
                      Save to Showcase
                    </button>
                    <button
                      type="button"
                      onClick={() => handleImportLink(true)}
                      className="spring-pill inline-flex items-center gap-1.5 rounded-full bg-[#38bdf8] px-4 py-2 font-mono text-[11px] font-semibold text-[#090b0e] hover:opacity-95"
                    >
                      <Wand2 className="size-3.5" aria-hidden="true" />
                      <span>Import &amp; Remix on Stage</span>
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "all", label: `All (${allSetups.length})` },
                  { id: "yours", label: `Your Setups (${userSetups.length})` },
                  { id: "coding", label: "Coding" },
                  { id: "creator", label: "Creator" },
                  { id: "music", label: "Music" },
                  { id: "study", label: "Study" },
                  { id: "gaming", label: "Gaming" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterTab(tab.id)}
                  className={cx(
                    "spring-pill rounded-full px-3 py-1 font-mono text-[11px] transition-colors",
                    filterTab === tab.id
                      ? "bg-white font-semibold text-[#090b0e]"
                      : "border border-white/12 bg-white/6 text-white/75 hover:bg-white/12 hover:text-white",
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-white/40" aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search setups or gear..."
                className="w-full rounded-full border border-white/15 bg-black/45 py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-white/40 focus:border-[#38bdf8]/60 focus:outline-none"
              />
            </div>
          </div>

          {filteredSetups.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-black/35 px-6 py-12 text-center">
              <p className="text-sm text-white/80">No setups match this filter yet.</p>
              <p className="mt-1 text-xs text-white/50">
                Publish your current 3D desk or paste a friend&apos;s Kerf share link using Add Setup.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filteredSetups.map((setup) => {
                const summary = setupSummaries.get(setup.id) ?? summarizeShowcaseSetup(setup);
                const isLiked = likedIds.includes(setup.id);
                const likeCount = setup.baseLikes + (isLiked ? 1 : 0);

                return (
                  <article
                    key={setup.id}
                    className={cx(
                      panelSurface,
                      "group flex flex-col overflow-hidden rounded-2xl transition-transform duration-200 hover:-translate-y-0.5 hover:border-white/25",
                    )}
                  >
                    <div
                      onClick={() => setSelectedSetup(setup)}
                      className="relative h-44 cursor-pointer border-b border-white/10 bg-[#080c12]/80 p-3"
                    >
                      <SetupBlueprintSvg desk={setup.desk} items={setup.items} />
                      <div className="absolute left-3 top-3 flex items-center gap-1.5">
                        <span
                          className={cx(
                            "rounded-full px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.1em]",
                            setup.source === "curated"
                              ? "bg-[#38bdf8]/20 text-[#7dd3fc]"
                              : setup.source === "imported"
                                ? "bg-purple-500/20 text-purple-300"
                                : "bg-[#e58f3c]/20 text-[#fbbf77]",
                          )}
                        >
                          {setup.source === "curated"
                            ? "Curated"
                            : setup.source === "imported"
                              ? "Imported"
                              : "Yours"}
                        </span>
                        <span
                          className={cx(
                            "rounded-full px-2 py-0.5 font-mono text-[9px]",
                            summary.allFit
                              ? "bg-[#5ec79a]/15 text-[#5ec79a]"
                              : "bg-[#eb7366]/15 text-[#eb7366]",
                          )}
                        >
                          {summary.allFit ? `${summary.usedPct}% used` : `${summary.issueCount} issue${summary.issueCount === 1 ? "" : "s"}`}
                        </span>
                      </div>
                      {setup.source !== "curated" && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDelete(setup.id);
                          }}
                          aria-label={`Delete ${setup.title}`}
                          className="absolute right-2.5 top-2.5 rounded-full bg-black/50 p-1.5 text-white/55 opacity-0 transition-opacity hover:bg-[#eb7366]/20 hover:text-[#eb7366] group-hover:opacity-100"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-4">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h2 className="text-sm font-semibold text-white">{setup.title}</h2>
                            <p className="font-mono text-[10px] text-white/50">
                              by {setup.author} · {setup.tagline}
                            </p>
                          </div>
                        </div>
                        {setup.notes && (
                          <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-white/70">
                            {setup.notes}
                          </p>
                        )}
                        <div className="mt-3 flex flex-wrap gap-1">
                          {summary.topGear.map((g, idx) => (
                            <span
                              key={`${setup.id}-g-${idx}`}
                              className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[9px] text-white/70"
                            >
                              {g}
                            </span>
                          ))}
                          {setup.items.length > summary.topGear.length && (
                            <span className="rounded-md px-1.5 py-0.5 font-mono text-[9px] text-white/45">
                              +{setup.items.length - summary.topGear.length} more
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/10 pt-3">
                        <button
                          type="button"
                          onClick={() => handleLike(setup.id)}
                          aria-label={isLiked ? "Unlike setup" : "Like setup"}
                          className={cx(
                            "inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-mono text-[10px] transition-colors",
                            isLiked
                              ? "bg-rose-500/20 text-rose-300"
                              : "bg-white/6 text-white/65 hover:bg-white/12 hover:text-white",
                          )}
                        >
                          <Heart className={cx("size-3", isLiked && "fill-current")} aria-hidden="true" />
                          <span>{likeCount}</span>
                        </button>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedSetup(setup)}
                            className="rounded-full border border-white/15 bg-white/8 px-3 py-1 font-mono text-[10px] text-white/85 hover:bg-white/15"
                          >
                            View
                          </button>
                          <button
                            type="button"
                            onClick={() => onImportSetup(setup)}
                            className="spring-pill inline-flex items-center gap-1 rounded-full bg-[#e58f3c] px-3 py-1 font-mono text-[10px] font-semibold text-[#090b0e] hover:opacity-95"
                          >
                            <Wand2 className="size-3" aria-hidden="true" />
                            <span>Import &amp; Twist</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {selectedSetup && (
        <div
          onClick={() => setSelectedSetup(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={cx(
              panelSurface,
              "flex max-h-[88dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl",
            )}
          >
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
              <div>
                <h2 className="text-base font-semibold text-white">{selectedSetup.title}</h2>
                <p className="font-mono text-[10px] text-white/55">
                  by {selectedSetup.author} · {selectedSetup.tagline}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSetup(null)}
                aria-label="Close setup inspector"
                className="rounded-full p-1.5 text-white/60 hover:bg-white/10 hover:text-white"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              <div className="h-56 w-full rounded-xl border border-white/10 bg-[#080c12] p-3">
                <SetupBlueprintSvg desk={selectedSetup.desk} items={selectedSetup.items} />
              </div>

              {selectedSetup.notes && (
                <p className="text-xs leading-relaxed text-white/80">{selectedSetup.notes}</p>
              )}

              <div>
                <h3 className="mb-2 font-mono text-[10px] uppercase tracking-[0.14em] text-white/50">
                  Gear Manifest ({selectedSetup.items.length} items)
                </h3>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {selectedSetup.items.map((it) => (
                    <div
                      key={it.id}
                      className="flex items-center justify-between rounded-lg border border-white/10 bg-black/30 px-2.5 py-1.5 text-xs"
                    >
                      <span className="truncate font-medium text-white/90">{it.label}</span>
                      <span className="shrink-0 font-mono text-[10px] text-white/50">
                        {it.widthCm}×{it.depthCm}×{it.heightCm} cm
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-black/30 px-5 py-3">
              <button
                type="button"
                onClick={async () => {
                  const url = encodeShareLayoutUrl(
                    window.location.origin,
                    selectedSetup.desk,
                    selectedSetup.items,
                    { renderStyle: selectedSetup.renderStyle, mood: selectedSetup.mood },
                  );
                  const ok = await copyTextWithFallback(url);
                  if (ok) toast.success("Copied setup share link");
                  else toast("Could not access clipboard");
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/8 px-3.5 py-1.5 font-mono text-[11px] text-white/85 hover:bg-white/15"
              >
                <Copy className="size-3.5" aria-hidden="true" />
                <span>Copy Share Link</span>
              </button>

              <button
                type="button"
                onClick={() => onImportSetup(selectedSetup)}
                className="spring-pill inline-flex items-center gap-1.5 rounded-full bg-[#e58f3c] px-4 py-1.5 font-mono text-[11px] font-semibold text-[#090b0e] hover:opacity-95"
              >
                <Wand2 className="size-3.5" aria-hidden="true" />
                <span>Import &amp; Give It Your Twist</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
