import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { KeybindAction, keybindFilter } from "@revolt/keybinds/keybindActions";
import { FilePasteCollector } from "@revolt/ui/components/utils/files/FilePasteCollector";
import { render } from "solid-js/web";

import {
  activeComposer,
  channelWriter,
  composerAt,
  eventIsFor,
  inActiveArea,
  noteComposerUse,
  registerComposer,
  resetComposers,
  setComposerRoot,
} from "./activeComposer";

vi.mock("@revolt/modal", () => ({ useModals: () => ({ showError: vi.fn() }) }));

/**
 * Two parts (or two sides of the split view), each with its own area and a
 * message box with an editor inside, like the app draws them
 */
function twoAreas(channelTop = "A", channelBottom = "B") {
  document.body.innerHTML = `
    <section data-composer-scope id="top">
      <div id="top-list" tabindex="0">messages</div>
      <div id="top-box"><div id="top-editor" contenteditable="true"></div></div>
    </section>
    <section data-composer-scope id="bottom">
      <div id="bottom-list" tabindex="0">messages</div>
      <div id="bottom-box"><div id="bottom-editor" contenteditable="true"></div></div>
    </section>`;
  const off = [
    registerComposer({ key: "top", channelId: () => channelTop }),
    registerComposer({ key: "bottom", channelId: () => channelBottom }),
  ];
  setComposerRoot("top", document.getElementById("top-box")!);
  setComposerRoot("bottom", document.getElementById("bottom-box")!);
  return () => off.forEach((fn) => fn());
}
const el = (id: string) => document.getElementById(id)!;

beforeEach(() => resetComposers());
afterEach(() => {
  resetComposers();
  document.body.innerHTML = "";
});

describe("the message box in use", () => {
  it("is the one you click or focus in, by part", () => {
    twoAreas();
    // nothing used yet: the first one
    expect(activeComposer()).toBe("top");
    el("bottom-list").dispatchEvent(
      new Event("pointerdown", { bubbles: true }),
    );
    expect(activeComposer()).toBe("bottom");
    el("top-editor").dispatchEvent(
      new FocusEvent("focusin", { bubbles: true }),
    );
    expect(activeComposer()).toBe("top");
  });

  it("an event belongs to the box of the place it happened in", () => {
    twoAreas();
    noteComposerUse("top");
    expect(composerAt(el("bottom-list"))).toBe("bottom");
    expect(eventIsFor("bottom", el("bottom-editor"))).toBe(true);
    expect(eventIsFor("top", el("bottom-editor"))).toBe(false);
    // from the page itself (a key with nothing focused): the box in use
    expect(eventIsFor("top", document.body)).toBe(true);
    expect(eventIsFor("bottom", document.body)).toBe(false);
  });

  it("the same channel twice: both views can write, the one used last edits", () => {
    twoAreas("A", "A");
    expect(channelWriter("A")).toBe("top");
    // the second view takes a paste in it at once, no step first
    expect(composerAt(el("bottom-list"))).toBe("bottom");
    expect(composerAt(el("bottom-editor"))).toBe("bottom");
    noteComposerUse("bottom");
    expect(channelWriter("A")).toBe("bottom");
    expect(activeComposer()).toBe("bottom");
  });

  it("a box that goes away is forgotten", () => {
    const off = twoAreas();
    noteComposerUse("bottom");
    off();
    expect(activeComposer()).toBeUndefined();
    expect(channelWriter("B")).toBeUndefined();
  });

  it("page-wide keys act in the area in use only", () => {
    twoAreas();
    noteComposerUse("bottom");
    expect(inActiveArea(el("bottom-list"))).toBe(true);
    expect(inActiveArea(el("top-list"))).toBe(false);
    // outside every area (one view on screen): always
    const outside = document.createElement("div");
    document.body.append(outside);
    expect(inActiveArea(outside)).toBe(true);
  });
});

describe("start typing", () => {
  const none = Object.fromEntries(
    Object.values(KeybindAction).map((action) => [action, 0]),
  ) as Record<KeybindAction, number>;
  const key = { key: "a", ctrlKey: false, metaKey: false };

  it("never moves the focus out of the message box you type in", () => {
    twoAreas();
    expect(
      keybindFilter(
        KeybindAction.CHAT_FOCUS_COMPOSITION,
        key,
        none,
        el("top-editor"),
      ),
    ).toBe(false);
    // a line inside the editor (CodeMirror's own elements)
    const line = document.createElement("div");
    el("top-editor").append(line);
    expect(
      keybindFilter(KeybindAction.CHAT_FOCUS_COMPOSITION, key, none, line),
    ).toBe(false);
    // Ctrl+V in the box too
    expect(
      keybindFilter(
        KeybindAction.CHAT_FOCUS_COMPOSITION,
        { key: "v", ctrlKey: true, metaKey: false },
        none,
        el("top-editor"),
      ),
    ).toBe(false);
  });

  it("still focuses a box from the message list", () => {
    twoAreas();
    expect(
      keybindFilter(
        KeybindAction.CHAT_FOCUS_COMPOSITION,
        key,
        none,
        el("top-list"),
      ),
    ).toBe(true);
  });
});

describe("pasting a picture", () => {
  const pasteFile = (target: Element) => {
    const file = new File(["x"], "image.png", { type: "image/png" });
    const event = new Event("paste", {
      bubbles: true,
      cancelable: true,
    }) as ClipboardEvent;
    Object.defineProperty(event, "clipboardData", {
      value: {
        items: [{ type: "image/png", getAsFile: () => file }],
      },
    });
    target.dispatchEvent(event);
  };

  it("goes to one box once, the one you paste in", async () => {
    twoAreas();
    const top = vi.fn();
    const bottom = vi.fn();
    const host = document.createElement("div");
    document.body.append(host);
    const dispose = render(
      () => (
        <>
          <FilePasteCollector
            onFiles={top}
            accept={(event) => eventIsFor("top", event.target)}
          />
          <FilePasteCollector
            onFiles={bottom}
            accept={(event) => eventIsFor("bottom", event.target)}
          />
        </>
      ),
      host,
    );
    pasteFile(el("top-editor"));
    await Promise.resolve();
    expect(top).toHaveBeenCalledTimes(1);
    expect(bottom).not.toHaveBeenCalled();

    pasteFile(el("bottom-editor"));
    await Promise.resolve();
    expect(top).toHaveBeenCalledTimes(1);
    expect(bottom).toHaveBeenCalledTimes(1);
    dispose();
  });
});
