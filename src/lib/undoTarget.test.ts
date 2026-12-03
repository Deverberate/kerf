import { afterEach, describe, expect, it } from "vitest";

import { isEditableUndoTarget } from "./undoTarget";

/**
 * M4.4c shortcut guard regression tests.
 *
 * The build undo shortcut must never claim ⌘/Ctrl+Z from a text-editing surface,
 * and must own it everywhere else.
 */

function render(html: string): HTMLElement {
  document.body.innerHTML = html;
  return document.body.firstElementChild as HTMLElement;
}

afterEach(() => {
  document.body.innerHTML = "";
});

describe("isEditableUndoTarget", () => {
  it("protects inputs, textareas, selects and contenteditable subtrees", () => {
    expect(isEditableUndoTarget(render('<input value="x" />'))).toBe(true);
    expect(isEditableUndoTarget(render("<textarea>x</textarea>"))).toBe(true);
    expect(isEditableUndoTarget(render("<select><option>a</option></select>"))).toBe(true);

    // Nested focus inside `contenteditable=""` (which means true).
    const nested = render(
      '<div contenteditable=""><p><span><i>text</i></span></p></div>',
    ).querySelector("i");
    expect(isEditableUndoTarget(nested)).toBe(true);

    const explicit = render('<div contenteditable="true"><b>text</b></div>').querySelector(
      "b",
    );
    expect(isEditableUndoTarget(explicit)).toBe(true);
  });

  it("yields the shortcut for buttons, the bench and document chrome", () => {
    expect(isEditableUndoTarget(render('<button type="button">Undo</button>'))).toBe(false);
    expect(isEditableUndoTarget(render("<div>bench</div>"))).toBe(false);
    expect(isEditableUndoTarget(document.body)).toBe(false);

    const optedOut = render(
      '<div contenteditable="false"><span>label</span></div>',
    ).querySelector("span");
    expect(isEditableUndoTarget(optedOut)).toBe(false);

    expect(isEditableUndoTarget(null)).toBe(false);
    expect(isEditableUndoTarget(undefined)).toBe(false);
    expect(isEditableUndoTarget(window)).toBe(false);
    expect(isEditableUndoTarget(document)).toBe(false);
  });
});
