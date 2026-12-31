import { RangeSetBuilder } from "@codemirror/state";
import {
  type DecorationSet,
  type ViewUpdate,
  Decoration,
  EditorView,
  placeholder,
  ViewPlugin,
} from "@codemirror/view";

import { textDirection } from "@revolt/i18n/bidi";

const lineDirection = {
  ltr: Decoration.line({ attributes: { dir: "ltr" } }),
  rtl: Decoration.line({ attributes: { dir: "rtl" } }),
};

function decorate(view: EditorView) {
  const builder = new RangeSetBuilder<Decoration>();
  for (const { from, to } of view.visibleRanges) {
    for (let pos = from; pos <= to; ) {
      const line = view.state.doc.lineAt(pos);
      const dir = textDirection(line.text);
      if (dir) builder.add(line.from, line.from, lineDirection[dir]);
      pos = line.to + 1;
    }
  }
  return builder.finish();
}

/**
 * Each line reads in the direction of its first letter (mentions and emoji
 * codes do not count), whatever the interface language: `/command name:`
 * stays left to right in the Arabic one. Every line starts on the
 * interface's side (owner, 2026-12-18; styles.css). A line with no letter yet (an empty box) keeps
 * the interface's direction, like the box around it. Set as `dir` on each
 * line rather than `dir="auto"` on the whole text, which took the first
 * letter of everything (placeholder included) for every line.
 */
export const lineDirections = [
  ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = decorate(view);
      }
      update(update: ViewUpdate) {
        if (update.docChanged || update.viewportChanged)
          this.decorations = decorate(update.view);
      }
    },
    { decorations: (plugin) => plugin.decorations },
  ),
  /* CodeMirror reads each line's direction for the cursor and selection */
  EditorView.perLineTextDirection.of(true),
  EditorView.theme({
    ".cm-content": { textAlign: "start" },
  }),
];

/**
 * The placeholder reads in the interface's direction ("{0} schreiben" stays
 * German with an Arabic channel name in it; the name itself is isolated by
 * the translation, see i18n/bidi.ts). It has no `dir` of its own: the empty
 * line and the box inherit the page's, also after a language switch.
 */
export function directedPlaceholder(text: string) {
  return placeholder(text);
}
