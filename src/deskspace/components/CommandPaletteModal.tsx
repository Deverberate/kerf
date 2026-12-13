import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cx } from "@/lib/cx";
import type { DeskLayoutTemplate } from "../core/layoutTemplates";
import { DESK_PRESETS, ITEM_TEMPLATES } from "../core/presets";
import type { CameraMode, DeskItemKind, DeskSpec, LightingMood, RenderStyle } from "../core/types";

interface ConsoleAction {
  id: string;
  label: string;
  badge: string;
  badgeTone?: "orange" | "green" | "blue";
  keywords: string;
  run: () => void;
}

interface PaletteRow {
  id: string;
  label: string;
  rightText: string;
  rightTone?: "orange" | "green" | "blue" | "muted";
  run: () => void;
}

interface PaletteSection {
  title: string;
  rows: PaletteRow[];
}

interface CommandPaletteModalProps {
  panelSurface: string;
  query: string;
  templates: readonly DeskLayoutTemplate[];
  onQueryChange: (q: string) => void;
  onAddItem: (kind: DeskItemKind) => void;
  onSelectDeskPreset: (preset: DeskSpec) => void;
  onSetDeskSize: (widthCm: number, depthCm: number) => void;
  onApplyTemplate: (tpl: DeskLayoutTemplate) => void;
  onSelectCameraMode: (mode: CameraMode) => void;
  onSelectRenderStyle: (style: RenderStyle) => void;
  onSelectMood: (mood: LightingMood) => void;
  onAutoFixAll: () => void;
  onToggleClearances: () => void;
  onToggleDimensions: () => void;
  onExportPlanSheet: () => void;
  onExportPoster: () => void;
  onCopyShareLink: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onClose: () => void;
}

function matchesCategoryKeyword(q: string, aliases: readonly string[]): boolean {
  if (!q || q.length < 3) return false;
  return aliases.some((alias) => alias.includes(q) || q.includes(alias));
}

export function CommandPaletteModal({
  panelSurface,
  query,
  templates,
  onQueryChange,
  onAddItem,
  onSelectDeskPreset,
  onSetDeskSize,
  onApplyTemplate,
  onSelectCameraMode,
  onSelectRenderStyle,
  onSelectMood,
  onAutoFixAll,
  onToggleClearances,
  onToggleDimensions,
  onExportPlanSheet,
  onExportPoster,
  onCopyShareLink,
  onUndo,
  onRedo,
  onClose,
}: CommandPaletteModalProps) {
  const q = query.trim().toLowerCase();
  const [activeIndex, setActiveIndex] = useState(0);
  const [activeNavTitle, setActiveNavTitle] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const sectionRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const rowRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const keyboardNavRef = useRef(false);

  const parsedDeskCommand = useMemo<ConsoleAction | null>(() => {
    const m = q.match(/^desk\s+(\d{2,3})\s*[x×,\s]\s*(\d{2,3})$/);
    if (!m) return null;
    const w = Math.max(60, Math.min(300, Number(m[1])));
    const d = Math.max(40, Math.min(150, Number(m[2])));
    return {
      id: `cmd-desk-${w}x${d}`,
      label: `Set desk size to ${w}×${d} cm`,
      badge: "Command",
      badgeTone: "orange",
      keywords: q,
      run: () => onSetDeskSize(w, d),
    };
  }, [q, onSetDeskSize]);

  const builtInCommands = useMemo<ConsoleAction[]>(
    () => [
      {
        id: "cmd-fix-all",
        label: "Fix all fit issues",
        badge: "Action",
        badgeTone: "green",
        keywords: "fix all auto fix collisions",
        run: onAutoFixAll,
      },
      {
        id: "cmd-cam-hero",
        label: "Camera: Hero 3/4",
        badge: "Camera",
        badgeTone: "blue",
        keywords: "cam camera hero",
        run: () => onSelectCameraMode("hero"),
      },
      {
        id: "cmd-cam-top",
        label: "Camera: Top-down plan",
        badge: "Camera",
        badgeTone: "blue",
        keywords: "cam camera top plan",
        run: () => onSelectCameraMode("top"),
      },
      {
        id: "cmd-cam-seated",
        label: "Camera: Seated POV",
        badge: "Camera",
        badgeTone: "blue",
        keywords: "cam camera seated pov",
        run: () => onSelectCameraMode("seated"),
      },
      {
        id: "cmd-cam-sweep",
        label: "Camera: Cinematic orbit",
        badge: "Camera",
        badgeTone: "blue",
        keywords: "cam camera sweep orbit",
        run: () => onSelectCameraMode("sweep"),
      },
      {
        id: "cmd-style-toon",
        label: "Style: Toon Diorama",
        badge: "Style",
        badgeTone: "orange",
        keywords: "style toon diorama",
        run: () => onSelectRenderStyle("toon"),
      },
      {
        id: "cmd-style-studio",
        label: "Style: Studio PBR",
        badge: "Style",
        badgeTone: "orange",
        keywords: "style studio pbr realistic",
        run: () => onSelectRenderStyle("studio"),
      },
      {
        id: "cmd-style-blueprint",
        label: "Style: Blueprint CAD",
        badge: "Style",
        badgeTone: "orange",
        keywords: "style blueprint cad",
        run: () => onSelectRenderStyle("blueprint"),
      },
      {
        id: "cmd-mood-golden",
        label: "Mood: Golden Hour",
        badge: "Mood",
        badgeTone: "orange",
        keywords: "mood golden hour warm",
        run: () => onSelectMood("golden_hour"),
      },
      {
        id: "cmd-mood-overcast",
        label: "Mood: Studio Overcast",
        badge: "Mood",
        badgeTone: "blue",
        keywords: "mood overcast studio daylight",
        run: () => onSelectMood("studio_overcast"),
      },
      {
        id: "cmd-mood-night",
        label: "Mood: Late Night",
        badge: "Mood",
        badgeTone: "blue",
        keywords: "mood night late_night dark",
        run: () => onSelectMood("late_night"),
      },
      {
        id: "cmd-clearances",
        label: "Toggle clearances overlay",
        badge: "View",
        badgeTone: "blue",
        keywords: "clearances toggle",
        run: onToggleClearances,
      },
      {
        id: "cmd-rulers",
        label: "Toggle dimension rulers",
        badge: "View",
        badgeTone: "blue",
        keywords: "rulers dimensions toggle",
        run: onToggleDimensions,
      },
      {
        id: "cmd-export-plan",
        label: "Export Plan Sheet PNG",
        badge: "Export",
        badgeTone: "green",
        keywords: "export plan sheet",
        run: onExportPlanSheet,
      },
      {
        id: "cmd-export-poster",
        label: "Export Hero Poster PNG",
        badge: "Export",
        badgeTone: "green",
        keywords: "export poster",
        run: onExportPoster,
      },
      {
        id: "cmd-share",
        label: "Copy shareable scene link",
        badge: "Share",
        badgeTone: "green",
        keywords: "share link copy url",
        run: onCopyShareLink,
      },
      {
        id: "cmd-undo",
        label: "Undo last change",
        badge: "History",
        keywords: "undo",
        run: onUndo,
      },
      {
        id: "cmd-redo",
        label: "Redo change",
        badge: "History",
        keywords: "redo",
        run: onRedo,
      },
    ],
    [
      onAutoFixAll,
      onSelectCameraMode,
      onSelectRenderStyle,
      onSelectMood,
      onToggleClearances,
      onToggleDimensions,
      onExportPlanSheet,
      onExportPoster,
      onCopyShareLink,
      onUndo,
      onRedo,
    ],
  );

  const matchingCommands = useMemo(() => {
    const list: ConsoleAction[] = [];
    if (parsedDeskCommand) list.push(parsedDeskCommand);
    const showAllCommands = matchesCategoryKeyword(q, ["command", "commands", "action", "actions"]);
    const filtered = q
      ? showAllCommands
        ? builtInCommands
        : builtInCommands.filter(
            (cmd) =>
              cmd.label.toLowerCase().includes(q) ||
              cmd.keywords.includes(q) ||
              cmd.badge.toLowerCase().includes(q),
          )
      : [];
    return [...list, ...filtered];
  }, [parsedDeskCommand, builtInCommands, q]);

  const sections = useMemo<PaletteSection[]>(() => {
    const out: PaletteSection[] = [];
    if (matchingCommands.length > 0) {
      out.push({
        title: "Commands",
        rows: matchingCommands.map((cmd) => ({
          id: cmd.id,
          label: cmd.label,
          rightText: cmd.badge,
          rightTone: cmd.badgeTone ?? "muted",
          run: cmd.run,
        })),
      });
    }

    const showAllParts = matchesCategoryKeyword(q, ["part", "parts", "item", "items", "gear"]);
    const matchingItems = showAllParts
      ? ITEM_TEMPLATES
      : ITEM_TEMPLATES.filter(
          (t) =>
            t.label.toLowerCase().includes(q) ||
            t.kind.replace(/_/g, " ").toLowerCase().includes(q),
        );
    if (matchingItems.length > 0) {
      out.push({
        title: "Parts",
        rows: matchingItems.map((tpl) => ({
          id: `part-${tpl.kind}`,
          label: `+ Add ${tpl.label}`,
          rightText: `${tpl.widthCm}×${tpl.depthCm} cm`,
          rightTone: "muted",
          run: () => onAddItem(tpl.kind),
        })),
      });
    }

    const showAllPresets = matchesCategoryKeyword(q, ["preset", "presets", "desk", "desks"]);
    const matchingPresets = showAllPresets
      ? DESK_PRESETS
      : DESK_PRESETS.filter((p) => p.label.toLowerCase().includes(q));
    if (matchingPresets.length > 0) {
      out.push({
        title: "Preset",
        rows: matchingPresets.map((preset) => ({
          id: `preset-${preset.id}`,
          label: `Desk: ${preset.label}`,
          rightText: "Preset",
          rightTone: "orange",
          run: () => onSelectDeskPreset(preset),
        })),
      });
    }

    const showAllExamples = matchesCategoryKeyword(q, [
      "example",
      "examples",
      "template",
      "templates",
    ]);
    const matchingTemplates = showAllExamples
      ? templates
      : templates.filter((t) => `${t.name} ${t.tagline}`.toLowerCase().includes(q));
    if (matchingTemplates.length > 0) {
      out.push({
        title: "Example",
        rows: matchingTemplates.map((tpl) => ({
          id: `example-${tpl.id}`,
          label: `Template: ${tpl.name}`,
          rightText: "Example",
          rightTone: "green",
          run: () => onApplyTemplate(tpl),
        })),
      });
    }

    return out;
  }, [matchingCommands, q, templates, onAddItem, onSelectDeskPreset, onApplyTemplate]);

  const { flatRows, sectionStartIndices } = useMemo(() => {
    const flat: PaletteRow[] = [];
    const starts: Record<string, number> = {};
    for (const sec of sections) {
      starts[sec.title] = flat.length;
      flat.push(...sec.rows);
    }
    return { flatRows: flat, sectionStartIndices: starts };
  }, [sections]);

  useEffect(() => {
    setActiveIndex(0);
    setActiveNavTitle(sections[0]?.title ?? null);
  }, [q, flatRows.length, sections]);

  useEffect(() => {
    if (!keyboardNavRef.current) return;
    keyboardNavRef.current = false;
    const el = rowRefs.current[activeIndex];
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [activeIndex]);

  const scrollToSection = (title: string) => {
    const el = sectionRefs.current[title];
    const container = listRef.current;
    if (el && container) {
      container.scrollTo({
        top: el.offsetTop - container.offsetTop,
        behavior: "smooth",
      });
    }
    setActiveNavTitle(title);
    const startIdx = sectionStartIndices[title];
    if (startIdx !== undefined) {
      setActiveIndex(startIdx);
    }
  };

  const executeAndClose = useCallback(
    (fn: () => void) => {
      fn();
      onClose();
      onQueryChange("");
    },
    [onClose, onQueryChange],
  );

  const handleEnter = () => {
    const target = flatRows[activeIndex] ?? flatRows[0];
    if (target) executeAndClose(target.run);
  };

  const navCategories = sections.filter(
    (s) => s.title === "Parts" || s.title === "Preset" || s.title === "Example",
  );

  let runningIdx = 0;

  return (
    <div
      onClick={onClose}
      className="pointer-events-auto fixed inset-0 z-50 flex items-start justify-center bg-black/60 px-3 pt-14 backdrop-blur-xs sm:px-4 sm:pt-24"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={cx(panelSurface, "w-full max-w-md overflow-hidden rounded-2xl p-3")}
      >
        <input
          type="text"
          autoFocus
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              if (flatRows.length === 0) return;
              e.preventDefault();
              keyboardNavRef.current = true;
              setActiveIndex((prev) => (prev + 1) % flatRows.length);
            } else if (e.key === "ArrowUp") {
              if (flatRows.length === 0) return;
              e.preventDefault();
              keyboardNavRef.current = true;
              setActiveIndex((prev) => (prev - 1 + flatRows.length) % flatRows.length);
            } else if (e.key === "Enter") {
              e.preventDefault();
              handleEnter();
            } else if (e.key === "Escape") {
              e.preventDefault();
              onClose();
            }
          }}
          placeholder="Try: parts, preset, example, action, desk 160x80..."
          className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder:text-white/40 focus:border-[#e58f3c] focus:outline-none"
        />

        {navCategories.length > 1 && (
          <div className="mt-2 flex items-center gap-1.5 border-b border-white/10 pb-2">
            <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-white/40">
              Jump
            </span>
            {navCategories.map((sec) => {
              const isSelected = activeNavTitle === sec.title;
              return (
                <button
                  key={sec.title}
                  type="button"
                  onClick={() => scrollToSection(sec.title)}
                  className={cx(
                    "rounded-lg border px-2.5 py-1 font-mono text-[10px] font-medium transition-colors",
                    isSelected
                      ? "border-[#e58f3c] bg-[#e58f3c]/20 text-white"
                      : "border-white/12 bg-white/5 text-white/70 hover:border-white/30 hover:text-white",
                  )}
                >
                  {sec.title}
                  <span className="ml-1 text-[9px] text-white/45">{sec.rows.length}</span>
                </button>
              );
            })}
          </div>
        )}

        {!q && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {[
              { label: "fix all", onClick: () => executeAndClose(onAutoFixAll) },
              { label: "cam top", onClick: () => executeAndClose(() => onSelectCameraMode("top")) },
              {
                label: "style blueprint",
                onClick: () => executeAndClose(() => onSelectRenderStyle("blueprint")),
              },
              { label: "clearances", onClick: () => executeAndClose(onToggleClearances) },
              { label: "export plan", onClick: () => executeAndClose(onExportPlanSheet) },
            ].map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={chip.onClick}
                className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 font-mono text-[10px] text-white/80 hover:border-[#e58f3c] hover:text-white"
              >
                {chip.label}
              </button>
            ))}
          </div>
        )}

        <div
          ref={listRef}
          className="mt-2.5 flex max-h-[60dvh] flex-col gap-1 overflow-y-auto scroll-smooth sm:max-h-72"
        >
          {sections.length === 0 ? (
            <p className="px-3 py-4 text-center font-mono text-xs text-white/45">
              No matching parts, presets, examples, or commands
            </p>
          ) : (
            sections.map((section) => (
              <div
                key={section.title}
                ref={(el) => {
                  sectionRefs.current[section.title] = el;
                }}
                className="flex flex-col gap-0.5"
              >
                <div className="px-2.5 pt-1.5 pb-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-white/45">
                  {section.title}
                </div>
                {section.rows.map((row) => {
                  const idx = runningIdx++;
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={row.id}
                      ref={(el) => {
                        rowRefs.current[idx] = el;
                      }}
                      type="button"
                      aria-selected={isActive}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => executeAndClose(row.run)}
                      className={cx(
                        "flex min-h-10 items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition-colors",
                        isActive
                          ? "bg-white/15 text-white ring-1 ring-[#e58f3c]/60"
                          : "text-white/85 hover:bg-white/10",
                      )}
                    >
                      <span>{row.label}</span>
                      <span
                        className={cx(
                          "font-mono text-[10px]",
                          row.rightTone === "green"
                            ? "text-[#5ec79a]"
                            : row.rightTone === "blue"
                              ? "text-[#7dd3fc]"
                              : row.rightTone === "orange"
                                ? "text-[#e58f3c]"
                                : "text-white/50",
                        )}
                      >
                        {row.rightText}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
