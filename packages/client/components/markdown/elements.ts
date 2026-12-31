import { cva } from "styled-system/css";
import { styled } from "styled-system/jsx";
import type { SystemStyleObject } from "styled-system/types";

/**
 * Text blocks take their direction from their own content, so Latin text
 * keeps its punctuation in place inside a right-to-left interface and
 * Arabic text reads right-to-left inside a left-to-right one
 */
const autoDirection = { defaultProps: { dir: "auto" } } as const;

/**
 * List items and table cells: each line is read in its own order, but the
 * bullet, the number and the cell stay on the interface's side (one side
 * for everything, owner 2026-12-18; styles.css)
 */
const ownOrder = { defaultProps: { "data-own-order": "" } } as const;

const inlineCodeStyles: SystemStyleObject = {
  flexShrink: 0,
  padding: "1px 4px",
  borderRadius: "var(--borderRadius-md)",

  // a quiet tint of the text colour, so it sits right on light themes too
  // (a fixed near-black pill stood out on every light theme)
  color: "var(--z-fg-primary)",
  background: "color-mix(in srgb, var(--z-fg-primary) 10%, transparent)",
};

export const paragraph = styled(
  "p",
  {
    base: {
      "&>code": inlineCodeStyles,
      // `-# text`: a small, muted line
      "&[data-subtext]": {
        fontSize: "0.8125em",
        lineHeight: "1.375",
        color: "var(--z-fg-muted)",
      },
    },
    variants: {
      emojiSize: {
        small: {
          // inherit default
        },
        medium: {
          "--emoji-size": "var(--emoji-size-medium)",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          lineHeight: 1,
          paddingBlock: "2px",
        },
        large: {
          "--emoji-size": "var(--emoji-size-large)",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          lineHeight: 1,
          paddingBlock: "2px",
        },
      },
    },
  },
  autoDirection,
);

export const emphasis = styled("em", {
  base: {
    fontStyle: "italic",
  },
});

export const strong = styled("strong", {
  base: {
    fontWeight: "bold",
  },
});

/** `__text__`: underlined */
export const underline = styled("u", {
  base: {
    textDecoration: "underline",
  },
});

export const strikethrough = styled("del", {
  base: {
    textDecoration: "line-through",
  },
});

export const heading1 = styled(
  "h1",
  {
    base: {
      fontSize: "2em",
      fontWeight: 600,
    },
  },
  autoDirection,
);

export const heading2 = styled(
  "h2",
  {
    base: {
      fontSize: "1.6em",
      fontWeight: 600,
    },
  },
  autoDirection,
);

export const heading3 = styled(
  "h3",
  {
    base: {
      fontSize: "1.4em",
      fontWeight: 600,
    },
  },
  autoDirection,
);

export const heading4 = styled(
  "h4",
  {
    base: {
      fontSize: "1.2em",
      fontWeight: 600,
    },
  },
  autoDirection,
);

export const heading5 = styled(
  "h5",
  {
    base: {
      fontSize: "1em",
      fontWeight: 600,
    },
  },
  autoDirection,
);

export const heading6 = styled(
  "h6",
  {
    base: {
      fontSize: "0.8em",
      fontWeight: 600,
    },
  },
  autoDirection,
);

export const listItem = styled(
  "li",
  {
    base: {},
  },
  ownOrder,
);

export const unorderedList = styled("ul", {
  base: {
    listStylePosition: "outside",
    paddingInlineStart: "1.5em",

    "& li": {
      listStyleType: "disc",
    },

    "& li li": {
      listStyleType: "circle",
    },
  },
});

export const orderedList = styled("ol", {
  base: {
    listStylePosition: "outside",
    paddingInlineStart: "1.5em",
    listStyleType: "none",
    counterReset: "list-counter var(--start-number, 0)",

    "& li": {
      display: "list-item",
      counterIncrement: "list-counter",

      "&::before": {
        content: 'counter(list-counter) ". "',
        // on the interface's side, before an Arabic line in English too
        float: "inline-start",
        marginInlineEnd: "0.35em",
        fontWeight: "inherit",
      },
    },
  },
});

export const blockquote = styled("blockquote", {
  base: {
    margin: "var(--gap-sm) 0",
    padding: "var(--gap-sm) var(--gap-md)",
    borderRadius: "var(--borderRadius-sm)",
    borderInlineStart: "var(--gap-sm) solid var(--border)",

    "&, & > blockquote > blockquote": {
      color: "var(--md-sys-color-on-secondary-container)",
      background: "var(--md-sys-color-secondary-container)",
      "--border": "var(--md-sys-color-secondary)",
    },

    "& > blockquote, & > blockquote > blockquote > blockquote": {
      color: "var(--md-sys-color-on-tertiary-container)",
      background: "var(--md-sys-color-tertiary-container)",
      "--border": "var(--md-sys-color-tertiary)",
    },

    "& blockquote": {
      borderBlock: "1px solid var(--border)",
      borderInlineEnd: "1px solid var(--border)",
    },
  },
});

export const table = styled("table", {
  base: {
    borderCollapse: "collapse",
  },
});

export const tableHeader = styled(
  "th",
  {
    base: {
      fontWeight: 600,
      padding: "var(--gap-sm)",
      border: "1px solid var(--md-sys-color-outline)",
    },
  },
  ownOrder,
);

export const tableElement = styled(
  "td",
  {
    base: {
      padding: "var(--gap-sm)",
      border: "1px solid var(--md-sys-color-outline)",
    },
  },
  ownOrder,
);

export const code = styled("code", {
  base: {
    fontFamily: "var(--fonts-monospace)",
  },
});

export const time = cva({
  base: inlineCodeStyles,
});

export const img = styled("img", {
  base: {
    maxWidth: "100%",
    height: "auto",
    borderRadius: "var(--borderRadius-md)",
  },
});
