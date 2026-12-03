/**
 * Whether a ⌘/Ctrl+Z keypress belongs to the focused editable surface.
 *
 * The application's build undo shortcut must never swallow the browser's own
 * text-editing undo, so any focus inside an input, textarea, select or
 * contenteditable subtree is left entirely alone. Everything else (buttons,
 * the bench, document chrome) is the application's to handle.
 */
export function isEditableUndoTarget(target: EventTarget | null | undefined): boolean {
  if (!target || typeof target !== "object") return false;

  const element = target as HTMLElement;
  if (typeof element.closest !== "function") return false;

  if (element.isContentEditable) return true;
  // `closest` also covers descendants of a contenteditable region, including
  // `contenteditable=""` (which means true) and excluding an explicit "false".
  if (element.closest("[contenteditable]:not([contenteditable='false'])")) return true;

  const tagName = element.tagName;
  return tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT";
}
