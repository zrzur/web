import { styled } from "styled-system/jsx";

/**
 * Container to prevent text overflow.
 *
 * Text people wrote (a status, a description) gets `dir="auto"`: it reads in
 * its own direction and is cut at its own end, while it stays on the page's
 * side. In Arabic an English status was cut at its start ("…r rules") and
 * "/play" read "play/".
 */
export const OverflowingText = styled("div", {
  base: {
    overflow: "hidden",
    whiteSpace: "nowrap",
    textOverflow: "ellipsis",
    "&[dir=auto]": { textAlign: "left" },
    "[dir=rtl] &": {
      "&[dir=auto]": { textAlign: "right" },
      "&:has(> [dir=auto]:only-child)": { textAlign: "right" },
    },

    // the same for a box that holds only a name in its own direction (a
    // span with `dir="auto"`): cut at the name's own end, on the page's
    // side. In Arabic "maher_test" showed "...her_test" (Maher, 2026-12-13)
    "&:has(> [dir=auto]:only-child)": {
      unicodeBidi: "plaintext",
      textAlign: "left",
    },

    "& *": {
      overflow: "hidden",
      whiteSpace: "nowrap",
      textOverflow: "ellipsis",
    },
  },
});
