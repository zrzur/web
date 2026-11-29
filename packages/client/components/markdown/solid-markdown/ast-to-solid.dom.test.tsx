// Owner, 2026-11-29: "[object Object]" on the profile page. The renderer
// gave every component of ours the source node, and the styled ones put it
// on the page: <p node="[object Object]">.
import { html } from "property-information";
import type { JSX } from "solid-js";
import { render } from "solid-js/web";
import { expect, it } from "vitest";

import { childrenToSolid } from "./ast-to-solid";

it("puts no internal object on the page", () => {
  // a component that, like a styled one, passes every prop on
  const Passing = (
    props: Record<string, unknown> & { children?: JSX.Element },
  ) => <p {...(props as JSX.HTMLAttributes<HTMLParagraphElement>)} />;
  const tree = {
    type: "root",
    children: [
      {
        type: "element",
        tagName: "p",
        properties: {},
        children: [{ type: "text", value: "Founder" }],
      },
    ],
  };
  const root = document.createElement("div");
  const dispose = render(
    () => (
      <>
        {childrenToSolid(
          {
            options: { components: { p: Passing } } as never,
            schema: html,
            listDepth: 0,
          },
          tree as never,
        )}
      </>
    ),
    root,
  );
  const p = root.querySelector("p")!;
  expect(p.textContent).toBe("Founder");
  expect(p.hasAttribute("node")).toBe(false);
  expect(root.innerHTML).not.toContain("[object Object]");
  dispose();
});
