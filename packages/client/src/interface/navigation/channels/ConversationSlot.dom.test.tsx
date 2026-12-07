import { render } from "solid-js/web";
import { expect, test } from "vitest";

import { ConversationSlot } from "./ConversationSlot";

/**
 * Browser test, 2026-12-08: disbanding a team deleted its chat, the
 * conversation list shrank, and the virtual list asked once more for a place
 * past its new end. `item.item` was undefined and reading its `id` broke the
 * page ("Cannot read properties of undefined (reading 'id')" in
 * HomeSidebar). Such a place stays empty now.
 */
test("a conversation that is gone leaves an empty place, not an error", () => {
  const root = document.createElement("div");
  const read: string[] = [];
  const row = (channel: () => { id: string }) => {
    read.push(channel().id);
    return <a href={`/channel/${channel().id}`}>{channel().id}</a>;
  };

  const dispose = render(
    () => (
      <>
        <ConversationSlot
          item={{ item: { id: "C1" }, style: { top: "0px" }, tabIndex: 0 }}
        >
          {row}
        </ConversationSlot>
        <ConversationSlot
          item={{ item: undefined, style: { top: "48px" }, tabIndex: -1 }}
        >
          {row}
        </ConversationSlot>
      </>
    ),
    root,
  );

  const [first, gone] = [...root.children] as HTMLElement[];
  expect(first.querySelector("a")?.getAttribute("href")).toBe("/channel/C1");
  expect(gone.style.top).toBe("48px");
  expect(gone.childElementCount).toBe(0);
  expect(read).toEqual(["C1"]);
  dispose();
});
