import { For, createMemo, createSignal } from "solid-js";
import { render } from "solid-js/web";
import { expect, test } from "vitest";

import { keepUnchanged } from "./ordering";

/**
 * Owner, 2026-11-29: opening a channel low in the server's list jumped the
 * list back to the top. Every change built the categories again as new
 * objects, <For> took all their rows out of the page and put new ones in,
 * and the browser lost the scroll. The rows must stay the same elements.
 */
test("opening a channel keeps the sidebar's rows in the page", () => {
  const general = { id: "general" },
    ideas = { id: "ideas" };
  const [opened, setOpened] = createSignal("general");
  const root = document.createElement("div");

  const dispose = render(() => {
    const categories = createMemo<
      { id: string; title: string; channels: { id: string }[] }[]
    >((previous) => {
      opened(); // what changes when a channel is opened
      return keepUnchanged(previous, [
        { id: "community", title: "Community", channels: [general, ideas] },
        { id: "voice", title: "Voice", channels: [] },
      ]);
    });
    return (
      <For each={categories()}>
        {(category) => <section data-id={category.id} />}
      </For>
    );
  }, root);

  const before = [...root.querySelectorAll("section")];
  setOpened("ideas");
  const after = [...root.querySelectorAll("section")];
  expect(after).toHaveLength(2);
  after.forEach((row, i) => expect(row).toBe(before[i]));
  dispose();
});
