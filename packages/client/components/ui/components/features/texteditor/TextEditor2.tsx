import { Accessor, createEffect, on, onCleanup, onMount } from "solid-js";

import { defaultKeymap, history } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { Compartment, EditorState } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { css } from "styled-system/css";

import { scrollableStyles } from "../../../directives/scrollable";
import { AutoCompleteSearchSpace } from "../../utils/autoComplete";

import { useDevice } from "@revolt/common";
import { deviceMac } from "@revolt/keybinds/active";
import { MENTION_TOKEN, needsLeadingSpace } from "@revolt/keybinds/mention";
import { codeMirrorAutoComplete } from "./codeMirrorAutoComplete";
import { commandPlugins } from "./codeMirrorCommand";
import { isInFencedCodeBlock } from "./codeMirrorCommon";
import { directedPlaceholder, lineDirections } from "./codeMirrorDirection";
import { smartLineWrapping } from "./codeMirrorLineWrap";
import { markPlugins } from "./codeMirrorMarks";
import { markdownTheme } from "./codeMirrorTheme";
import { codeMirrorWidgets } from "./codeMirrorWidgets";
import { editorHooks } from "./editorHooks";
import { formatKeymap } from "./formatKeys";

interface Props {
  /**
   * Auto focus the input on creation
   */
  autoFocus?: boolean;

  /**
   * Placeholder to show when no text is shown
   */
  placeholder?: string;

  /**
   * Accessible name of the text box, when the placeholder does not say what
   * it is for (the placeholder is used otherwise)
   */
  ariaLabel?: string;

  /**
   * Initial value to show in the text box
   */
  initialValue?: readonly [string];

  /**
   * Signal for sending a node replacement or focus request to the editor
   */
  nodeReplacement?: readonly [string | "_focus"];

  /**
   * Event is fired when the text content changes
   * @param value Text value
   */
  onChange: (value: string) => void;

  /**
   * Event is fired when user submits (Enter) content
   */
  onComplete?: () => void;

  /**
   * Event is fired when any keys are input
   */
  onTyping?: () => void;

  /**
   * Event is fired when 'previous context' is requested
   * i.e. edit the last message (given current is empty)
   */
  onPreviousContext?: () => void;

  /**
   * Text is being pasted: return true to take it (the box stays as it was),
   * as the composer does with text that makes a message too long
   * @param text Pasted text
   * @param before Text before the selection it replaces
   * @param after Text after that selection
   */
  onPasteText?: (text: string, before: string, after: string) => boolean;

  /**
   * Auto complete search space
   */
  autoCompleteSearchSpace?: Accessor<AutoCompleteSearchSpace>;
}

const placeholderCompartment = new Compartment();
const nameCompartment = new Compartment();

/**
 * The text box's accessible name (a placeholder alone does not name it)
 * @param name Name
 * @returns Content attributes extension
 */
function nameAttributes(name?: string) {
  return EditorView.contentAttributes.of(name ? { "aria-label": name } : {});
}

/**
 * Text editor powered by CodeMirror
 */
export function TextEditor2(props: Props) {
  const editorScrollbarClasses = scrollableStyles();

  const { isMobile } = useDevice();
  const codeMirror = document.createElement("div");
  codeMirror.className = editor;

  //Custom CSS
  codeMirror.style.minWidth = "0";

  /**
   * Handle 'Enter' key presses
   * Submit only if not currently in a code block
   */
  const enterKeymap = keymap.of([
    {
      key: isMobile ? "Ctrl-Enter" : "Enter",
      //TODO Ctrl-Enter is only detected on Firefox mobile, not Chrome mobile
      run: (view) => {
        if (!props.onComplete) return false;

        const cursor = view.state.selection.main;
        if (!isInFencedCodeBlock(view.state, cursor.from, cursor.to)) {
          props.onComplete();
          return true;
        } else {
          return false;
        }
      },
    },
  ]);

  /**
   * Handle 'ArrowUp' key presses
   */
  const arrowUpKeymap = keymap.of([
    {
      key: "ArrowUp",
      run: (view) => {
        if (view.state.doc.length > 0 || !props.onPreviousContext) return false;
        props.onPreviousContext();
        return true;
      },
    },
  ]);

  /**
   * CodeMirror instance
   */
  const view = new EditorView({
    parent: codeMirror,
    state: EditorState.create({
      doc: props.initialValue?.[0],
      extensions: [
        /* Enable browser spellchecking */
        EditorView.contentAttributes.of({
          spellcheck: "true",
          autocorrect: "true",
          autocapitalize: "true",
        }),

        /* Each line reads and sits in the direction of its first letter,
           so Arabic typed in the English app starts on the right and
           `/command name:` stays left to right in the Arabic one */
        lineDirections,

        /* Mount keymaps */
        enterKeymap,
        arrowUpKeymap,
        /* Ctrl+B bold, Ctrl+I italic (Command on a Mac) */
        formatKeymap(deviceMac()),
        keymap.of(defaultKeymap), // required for atomic ranges to work: https://github.com/codemirror/dev/issues/923

        /* Enable history */
        history(),

        /* Use the bundled Markdown syntax. Its own keys stay off: its
           Enter continued a quote or a list (`>>> text`, `- item`) with a
           new line instead of sending; Shift+Enter makes a new line */
        markdown({ base: markdownLanguage, addKeymap: false }),

        /* Linewrapping */
        smartLineWrapping,

        /* Placeholder */
        placeholderCompartment.of(
          // eslint-disable-next-line solid/reactivity
          props.placeholder ? directedPlaceholder(props.placeholder) : [],
        ),

        /* Accessible name */
        // eslint-disable-next-line solid/reactivity
        nameCompartment.of(
          nameAttributes(props.ariaLabel ?? props.placeholder),
        ),

        /* Autocomplete */
        // eslint-disable-next-line solid/reactivity
        codeMirrorAutoComplete(props.autoCompleteSearchSpace),

        /* Custom items */
        codeMirrorWidgets(),
        markPlugins,
        commandPlugins,

        /* Widgets */
        markdownTheme,

        /* Pasted text the owner of the box takes (a long message becomes
           a file); files on the clipboard are left to the paste collector */
        EditorView.domEventHandlers({
          paste(event, view) {
            if (!props.onPasteText) return false;
            const data = event.clipboardData;
            if (!data) return false;
            if ([...data.items].some((item) => item.kind === "file"))
              return false;
            const text = data.getData("text/plain");
            if (!text) return false;
            const { from, to } = view.state.selection.main;
            const taken = props.onPasteText(
              text,
              view.state.doc.sliceString(0, from),
              view.state.doc.sliceString(to),
            );
            if (taken) event.preventDefault();
            return taken;
          },
        }),

        /* Handle change event */
        // eslint-disable-next-line solid/reactivity
        EditorView.updateListener.of((view) => {
          if (view.docChanged) {
            const text = view.state.doc.toString().trim();
            props.onChange?.(text);
            if (text) props.onTyping?.();
          }
        }),
      ],
    }),
  });

  // CodeMirror listens on the window (resize, print, scroll parents) until
  // it is destroyed; without this every editor that ever opened stayed in
  // memory together with the channel page around it
  onCleanup(() => view.destroy());

  // the docked emoji panel closes on a tap into the text and puts the caret
  // where the finger was (editorHooks: no CodeMirror import there)
  editorHooks.set(view.dom, {
    posAt: (x, y) => view.posAtCoords({ x, y }),
    focusAt: (pos) => {
      view.focus();
      if (pos != null) view.dispatch({ selection: { anchor: pos } });
    },
  });

  // Apply shared scrollbar styles from the exported scrollable style classes.
  const scroller = codeMirror.querySelector<HTMLDivElement>(".cm-scroller");
  if (scroller) {
    scroller.classList.add(...editorScrollbarClasses.split(" "));
  }

  // what the editor was made with; the first run below only applies a change
  // made since (not deferred, for the same reason as the initial value)
  /* eslint-disable solid/reactivity */
  const madeWith = [
    props.placeholder,
    props.ariaLabel ?? props.placeholder,
  ] as const;
  /* eslint-enable solid/reactivity */

  // connect signals to extensions; the two follow the same text, so a channel
  // switch changes them in one update instead of laying out the editor twice
  createEffect(
    on(
      () => [props.placeholder, props.ariaLabel ?? props.placeholder] as const,
      ([text, name], previous = madeWith) => {
        if (text === previous[0] && name === previous[1]) return;
        view.dispatch({
          effects: [
            ...(text !== previous[0]
              ? [
                  placeholderCompartment.reconfigure(
                    text ? directedPlaceholder(text) : [],
                  ),
                ]
              : []),
            ...(name !== previous[1]
              ? [nameCompartment.reconfigure(nameAttributes(name))]
              : []),
          ],
        });
      },
    ),
  );

  // set initial value; not deferred: a value set after the editor was made
  // but before this effect first ran (a profile bio copied in by the form's
  // own effect) would be taken as the starting point and never shown. The
  // first run compares with the text the editor was made with instead.
  createEffect(
    on(
      () => props.initialValue?.[0] ?? "",
      (text) => {
        // the same text (an empty draft in the next channel): nothing to do
        if (text === view.state.doc.toString()) return;

        view.dispatch(
          view.state.update({
            changes: { from: 0, to: view.state.doc.length, insert: text },
            selection: {
              anchor: text.length,
            },
          }),
        );
      },
    ),
  );

  // apply changes
  createEffect(
    on(
      () => props.nodeReplacement,
      (value) => {
        if (value) {
          const text = value[0];
          if (text !== "_focus") {
            if (!isMobile) view.focus();
            // a mention (Shift+click) never runs into the word before it
            const at = view.state.selection.main.from;
            const before = at > 0 ? view.state.sliceDoc(at - 1, at) : "";
            view.dispatch(
              view.state.replaceSelection(
                MENTION_TOKEN.test(text) && needsLeadingSpace(before)
                  ? ` ${text}`
                  : text,
              ),
            );
            if (text) props.onTyping?.();
            props.onChange(view.state.doc.toString());
          } else {
            view.focus();
          }
        }
      },
      {
        defer: true,
      },
    ),
  );

  // auto focus on mount
  onMount(
    () =>
      props.autoFocus &&
      setTimeout(() => {
        view.focus();

        view.dispatch(
          view.state.update({
            selection: {
              anchor: view.state.doc.length,
            },
          }),
        );
      }, 0),
  );

  return <>{codeMirror}</>;
}

const editor = css({
  display: "inline-flex",
  height: "100%",
  width: "100%",
  flexGrow: 1,
  alignSelf: "center",

  color: "var(--md-sys-color-on-surface)",

  fontWeight: 400,
  fontSize: "var(--message-size)",
  // iPhone zooms into a field under 16 px every time it is focused
  _phone: { fontSize: "max(16px, var(--message-size))" },
  fontFamily: "var(--fonts-primary)",

  "& .cm-editor": {
    width: "100%",
    alignSelf: "center",
    // a definite cap from the box around it (the composer sets it), so a long
    // text scrolls in .cm-scroller; "100%" of an auto-height parent is no cap
    maxHeight: "var(--z-text-editor-max-height, 100%)",
  },

  "& .cm-editor.cm-focused": {
    outline: "none !important",
  },

  // copied from elements.ts
  "& .md-h1": {
    fontSize: "2em",
    fontWeight: 600,
  },
  "& .md-h2": {
    fontSize: "1.6em",
    fontWeight: 600,
  },
  "& .md-h3": {
    fontSize: "1.4em",
    fontWeight: 600,
  },
  "& .md-h4": {
    fontSize: "1.2em",
    fontWeight: 600,
  },
  "& .md-h5": {
    fontSize: "1em",
    fontWeight: 600,
  },
  "& .md-h6": {
    fontSize: "0.8em",
    fontWeight: 600,
  },

  "& .md-meta-atom": {
    fontSize: "inherit",
    fontWeight: "inherit",
  },

  "& .md-meta.md-list": {
    fontFamily: "var(--fonts-monospace)",
    fontWeight: "bold",
    opacity: "0.5",
  },

  "& .md-emph": {
    fontStyle: "italic",
  },

  "& .md-bold": {
    fontWeight: "bold",
  },

  "& .md-link": {
    textDecoration: "underline",
  },

  "& .md-strikethrough": {
    textDecoration: "line-through",
    textDecorationColor: "color-mix(in srgb, currentColor 40%, transparent)",
    textDecorationThickness: "2px",
  },

  "& .md-hr": {
    fontWeight: "bold",
  },

  "& .md-code": {
    fontFamily: "var(--fonts-monospace)",

    padding: "0.5px 4px",

    // the same quiet tint as sent messages (markdown/elements.ts)
    color: "var(--z-fg-primary)",
    caretColor: "currentColor",
    background: "color-mix(in srgb, var(--z-fg-primary) 10%, transparent)",
  },

  // adapted from elements.ts
  "& .md-quote.md-meta": {
    fontWeight: "bold",
  },

  "& .md-quote": {
    '&, &[class*="md-quote md-quote md-quote"]': {
      color: "var(--md-sys-color-on-secondary-container)",
      background: "var(--md-sys-color-secondary-container)",
      "--border": "var(--md-sys-color-secondary)",
    },

    '&[class="md-quote md-quote"], &[class="md-quote md-quote md-meta"], &[class="md-quote md-quote md-text"], &[class*="md-quote md-quote md-quote md-quote"]':
      {
        color: "var(--md-sys-color-on-tertiary-container)",
        background: "var(--md-sys-color-tertiary-container)",
        "--border": "var(--md-sys-color-tertiary)",
      },
  },

  // "& .md-comment": {},
});
