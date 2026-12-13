import type { Element, Root, RootContent } from "hast";

import { textDirection } from "@revolt/i18n/bidi";

/** Blocks that hold other blocks, each with its own `dir="auto"` */
const CONTAINERS = new Set(["ul", "ol", "blockquote", "table"]);

/** Text of a block, without code (which is always left to right) */
function textOf(node: RootContent | Root): string {
  if (node.type === "text") return node.value;
  if (
    node.type === "element" &&
    (node.tagName === "code" || node.tagName === "pre")
  )
    return "";
  return "children" in node ? node.children.map(textOf).join(" ") : "";
}

/**
 * A list, quote or table reads in the direction of its first letter, so an
 * Arabic list keeps its bullets and an Arabic quote its bar on the right in
 * any interface language. `dir="auto"` cannot do this for them: the browser
 * skips children that carry their own `dir` (every item and paragraph
 * does), finds no letter and falls back to left to right.
 */
export function rehypeBlockDirection() {
  return (tree: Root) => {
    const visit = (node: Root | Element) => {
      for (const child of node.children) {
        if (child.type !== "element") continue;
        if (CONTAINERS.has(child.tagName)) {
          const dir = textDirection(textOf(child));
          if (dir) child.properties = { ...child.properties, dir };
        }
        visit(child);
      }
    };
    visit(tree);
  };
}
