import { For, JSX, Show, createEffect, on } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { Titlebar } from "@revolt/app/interface/desktop/Titlebar";
import { useClientLifecycle } from "@revolt/client";
import { State } from "@revolt/client/Controller";
import { brandMarkSrc } from "@revolt/common/lib/brandMark";
import { SOURCE_CODE_URL } from "@revolt/common/lib/buildInfo";
import { Language, Languages, OFFERED_LANGUAGES } from "@revolt/i18n/Languages";
import { A, useLocation } from "@revolt/routing";
import { useState } from "@revolt/state";
import { FloatingSelect, IconButton, MenuItem, iconSize } from "@revolt/ui";
import { type IconName, Icon } from "@revolt/ui/icons/Icon";

import { dark_mode as MdDarkMode } from "@revolt/ui/icons/legacy";

import { BrandName } from "@revolt/ui/components/design/BrandName";
import { FlowBase } from "./flows/Flow";

import GitHub from "./flows/github.svg?component-solid";

/*
 * The signed-out page (owner, 2026-12-08: "build me a modern one, a page
 * that looks like a real sign-in page"). Wide screens: the form on the
 * start side of the window, and a showcase panel on the end side drawn
 * from the app's own pieces (a voice room, an event, a live match) over
 * the brand's night gradient with the flock. Narrow screens and phones:
 * the form alone, the mark above it. No floating card.
 */

const Root = styled("div", {
  base: {
    width: "100%",
    height: "100%",
    minHeight: 0,
    display: "flex",
    flexDirection: "column",
    color: "var(--z-fg-primary)",
    background: "var(--z-bg-frame)",
    overflow: "hidden",
    "--z-field-border":
      "color-mix(in srgb, var(--z-fg-primary) 10%, transparent)",
    // links on these pages wear the brand, not the chat's link blue
    "--z-auth-link": "var(--z-accent-text, var(--z-accent))",
  },
});

// Only the page scrolls; desktop window controls stay outside this viewport.
const PageViewport = styled("div", {
  base: {
    flex: "1 1 0",
    minHeight: 0,
    overflowX: "hidden",
    overflowY: "auto",
    scrollPaddingBlock: "24px",
  },
});

/** The two halves: the form, then the showcase (wide windows only) */
const Shell = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    minHeight: "100%",
    "@media (min-width: 1024px)": {
      gridTemplateColumns: "minmax(460px, 5fr) minmax(0, 6fr)",
      // wide windows: the page is exactly the window, never taller; if a
      // short window cannot hold the form, only the form scrolls (owner,
      // 2026-12-11: the desktop app should not scroll the whole page)
      height: "100%",
      minHeight: 0,
    },
  },
});

const FormPane = styled("main", {
  base: {
    position: "relative",
    boxSizing: "border-box",
    display: "grid",
    gridTemplateRows: "auto minmax(0, 1fr) auto",
    gridTemplateColumns: "minmax(0, 1fr)",
    minHeight: "100%",
    padding: "20px 32px",
    _phone: { padding: "8px 16px 12px" },
    "@media (min-width: 1024px)": {
      minHeight: 0,
      overflowY: "auto",
      overflowX: "hidden",
    },
    "@media (max-height: 820px)": { paddingBlock: "12px" },
  },
});

/** A soft brand glow behind the form on narrow screens (no showcase) */
const NarrowGlow = styled("div", {
  base: {
    position: "absolute",
    zIndex: -1,
    insetInline: 0,
    top: 0,
    height: "280px",
    pointerEvents: "none",
    background:
      "radial-gradient(60% 80% at 50% 0%, rgb(224 25 95 / 0.16), transparent 70%)",
    "@media (min-width: 1024px)": { display: "none" },
  },
});

const Topbar = styled("header", {
  base: {
    display: "flex",
    alignItems: "center",
    minHeight: "48px",
    justifyContent: "space-between",
    gap: "12px",
  },
});

/** The lockup: the mark, unchanged, and the name as text */
const Brand = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    minWidth: 0,
    "& img": { display: "block", objectFit: "contain" },
  },
});

const TopbarActions = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
  },
});

/**
 * The language: a quiet pill with the globe, opening the app's own select
 * menu (every name written in its own language)
 */
const LanguagePick = styled("div", {
  base: {
    position: "relative",
    width: "fit-content",
    minWidth: "148px",
    "--z-icon-color": "currentColor",
    "& > svg, & > .z-icon": {
      position: "absolute",
      insetInlineStart: "12px",
      top: "50%",
      transform: "translateY(-50%)",
      pointerEvents: "none",
      zIndex: 1,
      color: "var(--z-fg-secondary)",
    },
  },
});

const languageTrigger = css({
  height: "36px",
  minHeight: "36px !important",
  paddingInline: "36px 10px !important",
  borderRadius: "999px !important",
  background: "transparent !important",
  boxShadow: "none !important",
  color: "var(--z-fg-secondary) !important",
  fontSize: "13px !important",
  fontWeight: 600,
  _hover: {
    color: "var(--z-fg-primary) !important",
    background: "var(--z-nav-hover) !important",
  },
  _phone: { height: "44px", minHeight: "44px !important" },
});

const FormArea = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 0,
    paddingBlock: "40px",
    "@media (max-height: 820px)": { paddingBlock: "12px" },
    _phone: { alignItems: "flex-start", paddingBlock: "20px 16px" },
  },
});

/** The form's column: 400 px, the whole width on phones */
const FormColumn = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    width: "100%",
    maxWidth: "400px",
  },
});

/** Narrow screens: the mark above the form (no showcase there) */
const ColumnMark = styled("div", {
  base: {
    display: "flex",
    marginBlockEnd: "24px",
    "& img": { display: "block" },
    _phone: { justifyContent: "center", marginBlockEnd: "20px" },
    "@media (min-width: 1024px)": { display: "none" },
  },
});

/**
 * The other way in, under the form: "New to Zrzur? Create account"
 */
const AccountSwitch = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: "4px 8px",
    paddingBlockStart: "20px",
    borderBlockStart:
      "1px solid color-mix(in srgb, var(--z-fg-primary) 8%, transparent)",
    color: "var(--z-fg-secondary)",
    fontSize: "14px",
    lineHeight: "20px",

    "& a": {
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      minHeight: "24px",
      _phone: { minHeight: "44px" },
      borderRadius: "var(--z-radius-xs, 4px)",
      color: "var(--z-auth-link)",
      fontWeight: 600,
      textDecoration: "none",
      "--z-icon-color": "currentColor",
      _hover: { textDecoration: "underline" },
      _focusVisible: {
        outline: "2px solid var(--z-focus)",
        outlineOffset: "2px",
      },
    },
  },
});

const Footer = styled("footer", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: "8px 16px",
    minHeight: "44px",
    color: "var(--z-fg-muted, var(--z-fg-secondary))",
    fontSize: "13px",
    lineHeight: "20px",
    _phone: { justifyContent: "center" },

    "& nav": {
      display: "flex",
      alignItems: "center",
      flexWrap: "wrap",
      gap: "0 16px",
    },

    "& a": {
      display: "inline-flex",
      alignItems: "center",
      minHeight: "24px",
      _phone: { minHeight: "44px", minWidth: "44px", justifyContent: "center" },
      borderRadius: "var(--z-radius-xs, 4px)",
      color: "inherit",
      textDecoration: "none",
      _focusVisible: {
        outline: "2px solid var(--z-focus)",
        outlineOffset: "2px",
      },
    },

    "& a:hover": { color: "var(--z-fg-primary)" },
    "& svg": { color: "inherit" },
  },
});

/* ── The showcase ─────────────────────────────────────────────────────── */

const Showcase = styled("aside", {
  base: {
    display: "none",
    "@media (min-width: 1024px)": {
      position: "relative",
      isolation: "isolate",
      display: "flex",
      flexDirection: "column",
      justifyContent: "center",
      margin: "12px",
      marginInlineStart: 0,
      padding: "56px clamp(40px, 5vw, 80px)",
      minHeight: 0,
      overflow: "hidden",
      borderRadius: "28px",
      color: "#F4F4FB",
      alignItems: "center",
      textAlign: "center",
      // as the Zrzur Lounge banner (owner, 2026-12-09): the app's own
      // night, our mark repeated faintly in the accent, the big mark on top
      background: "var(--z-bg-app, #0E1016)",
      boxShadow:
        "inset 0 0 0 1px var(--z-border-subtle, rgb(255 255 255 / 0.06))",
    },
  },
});

/** The mark's outline (as in brand/mark-white.svg), for the pattern */
const MARK_PATH =
  "M84 78L172 78C181 78 187 81 193 88L226 124C237 136 237 148 226 159L210 175C199 186 185 186 175 176L166 167C162 163 157 161 150 161L106 161C99 161 94 163 90 167L81 176C71 186 57 186 46 175L30 159C19 148 19 136 30 124L63 88C69 81 75 78 84 78ZM68 126C70 113 78 104 89 104C102 103 112 112 115 125C117 132 112 135 107 131C101 126 96 122 91 122C85 122 80 126 75 131C70 135 67 132 68 126ZM188 126C186 113 178 104 167 104C154 103 144 112 141 125C139 132 144 135 149 131C155 126 160 122 165 122C171 122 176 126 181 131C186 135 189 132 188 126Z";

/**
 * What people do in Zrzur, drawn with the app's own icons: the pattern
 * behind the logo (owner, 2026-12-09: one of our own that fits the
 * project, not the Lounge banner)
 */
const PATTERN_ICONS: IconName[] = [
  "chat-circle",
  "game-controller",
  "microphone",
  "trophy",
  "headphones",
  "calendar",
  "smiley",
  "music-note",
  "video-camera",
  "users-three",
  "heart",
  "rocket-launch",
  "speaker-high",
  "star",
  "confetti",
  "sparkle",
];
/** A number between 0 and 1 from the Halton sequence: spread, never in rows */
function halton(index: number, base: number) {
  let result = 0;
  let fraction = 1 / base;
  for (let i = index; i > 0; i = Math.floor(i / base)) {
    result += fraction * (i % base);
    fraction /= base;
  }
  return result;
}

/**
 * The icons scattered over the panel, each in a place of its own, with its
 * own size, turn and strength (owner, 2026-12-09: not in columns, top to
 * bottom; each one somewhere else). Fixed numbers, so the picture is the
 * same every visit; none in the middle, where the logo and words are.
 */
const PATTERN_CELLS = Array.from({ length: 90 }, (_, i) => ({
  x: 3 + halton(i + 1, 2) * 94,
  y: 3 + halton(i + 1, 3) * 94,
  i,
}))
  .filter(({ x, y }) => ((x - 50) / 30) ** 2 + ((y - 50) / 30) ** 2 > 1)
  .map(({ x, y, i }) => {
    // other bases than the place, so size and strength follow no side
    const pick = (base: number, list: readonly (number | string)[]) =>
      list[Math.floor(halton(i + 1, base) * list.length)];
    return {
      icon: PATTERN_ICONS[Math.floor(halton(i + 1, 7) * PATTERN_ICONS.length)],
      x: `${x.toFixed(1)}%`,
      y: `${y.toFixed(1)}%`,
      size: pick(5, [20, 24, 26, 30, 34, 38, 44]) as number,
      turn: `${pick(11, [-24, -16, -8, 0, 8, 16, 24])}deg`,
      // a few stand out, most stay quiet
      strength: pick(13, ["16%", "18%", "22%", "26%", "30%", "40%"]) as string,
    };
  });

/** The scattered icons, faint in the accent */
const ShowcasePattern = styled("div", {
  base: {
    position: "absolute",
    zIndex: -1,
    inset: 0,
    pointerEvents: "none",
    overflow: "hidden",
    "& > span": {
      position: "absolute",
      insetInlineStart: "var(--x)",
      top: "var(--y)",
      display: "flex",
      transform: "translate(-50%, -50%) rotate(var(--turn))",
      color:
        "color-mix(in srgb, var(--z-accent, #E0195F) var(--strength), var(--z-bg-app, #0E1016))",
      "--z-icon-color": "currentColor",
    },
  },
});

/** Our logo, large and white in the middle, lit by the accent */
const ShowcaseLogo = styled("svg", {
  base: {
    width: "clamp(180px, 28%, 300px)",
    height: "auto",
    flexShrink: 0,
    display: "block",
    marginBlockEnd: "28px",
    "@media (max-height: 820px)": {
      width: "clamp(140px, 22%, 220px)",
      marginBlockEnd: "20px",
    },
    filter:
      "drop-shadow(0 0 48px color-mix(in srgb, var(--z-accent, #E0195F) 45%, transparent)) drop-shadow(0 18px 32px rgb(0 0 0 / 0.5))",
  },
});

const ShowcaseText = styled("div", {
  base: {
    maxWidth: "580px",
    "& h2": {
      margin: 0,
      fontSize: "clamp(28px, 2.4vw, 36px)",
      lineHeight: 1.15,
      fontWeight: 800,
      letterSpacing: "-0.01em",
      textWrap: "balance",
      "&:lang(ar)": { lineHeight: 1.45, letterSpacing: 0 },
    },
    "& p": {
      margin: "14px auto 0",
      maxWidth: "440px",
      color: "rgb(236 236 248 / 0.74)",
      fontSize: "16px",
      lineHeight: "26px",
      textWrap: "pretty",
      "&:lang(ar)": { lineHeight: "30px" },
    },
  },
});

/** The three pieces of the app, overlapping a little, tilted by nothing */
const Preview = styled("div", {
  base: {
    position: "relative",
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
    gap: "16px",
    maxWidth: "560px",
    marginBlock: "40px 36px",
  },
});

const Glass = styled("div", {
  base: {
    boxSizing: "border-box",
    padding: "16px",
    borderRadius: "18px",
    background: "rgb(20 21 34 / 0.72)",
    backdropFilter: "blur(14px)",
    boxShadow:
      "inset 0 1px 0 rgb(255 255 255 / 0.08), 0 0 0 1px rgb(255 255 255 / 0.07), 0 24px 48px -24px rgb(0 0 0 / 0.8)",
    "--z-icon-color": "rgb(236 236 248 / 0.72)",
    animation: "authFloatIn 640ms cubic-bezier(0.05, 0.7, 0.1, 1) both",
    _motionReduce: { animation: "none" },
  },
});

const CardHead = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    fontSize: "13px",
    fontWeight: 700,
    "& small": {
      marginInlineStart: "auto",
      color: "rgb(236 236 248 / 0.55)",
      fontSize: "12px",
      fontWeight: 500,
    },
  },
});

/** Voice room: people in a row (the app's own pictures), the one talking
 * ringed in green, a muted one with the crossed microphone */
const People = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-start",
    gap: "12px",
    marginBlockStart: "14px",
    "& figure": {
      position: "relative",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "6px",
      margin: 0,
      minWidth: 0,
    },
    "& img": {
      display: "block",
      width: "40px",
      height: "40px",
      borderRadius: "50%",
    },
    "& figure[data-talking] img": {
      boxShadow: "0 0 0 2px #141522, 0 0 0 4px #3BD67F",
    },
    "& em": {
      position: "absolute",
      top: "26px",
      insetInlineEnd: "-4px",
      display: "grid",
      placeItems: "center",
      width: "18px",
      height: "18px",
      borderRadius: "50%",
      background: "#E5484D",
      boxShadow: "0 0 0 2px #141522",
      "--z-icon-color": "#fff",
    },
    "& figcaption": {
      maxWidth: "52px",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      fontSize: "11px",
      fontWeight: 600,
      color: "rgb(236 236 248 / 0.7)",
    },
  },
});

/** Someone shares a screen in the room */
const ScreenTag = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "4px",
    marginInlineStart: "auto",
    padding: "2px 7px",
    borderRadius: "6px",
    background: "rgb(229 72 77 / 0.16)",
    color: "#FF8E92",
    fontSize: "11px",
    fontWeight: 700,
    "--z-icon-color": "currentColor",
  },
});

/** A voice level: bars that move gently */
const Level = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-end",
    gap: "3px",
    height: "22px",
    marginBlockStart: "14px",
    "& span": {
      flex: "1 1 0",
      borderRadius: "2px",
      background:
        "linear-gradient(to top, rgb(59 214 127 / 0.9), rgb(59 214 127 / 0.35))",
      transformOrigin: "bottom",
      animation: "authLevel 1.4s ease-in-out infinite alternate",
      _motionReduce: { animation: "none" },
    },
  },
});

const EventRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    marginBlockStart: "14px",
  },
});

const DateTile = styled("div", {
  base: {
    display: "grid",
    placeItems: "center",
    flex: "none",
    width: "48px",
    height: "52px",
    borderRadius: "12px",
    background: "rgb(224 25 95 / 0.18)",
    boxShadow: "inset 0 0 0 1px rgb(224 25 95 / 0.35)",
    lineHeight: 1,
    "& b": { fontSize: "20px", fontWeight: 800 },
    "& span": {
      fontSize: "11px",
      fontWeight: 700,
      color: "#FF8AB3",
      textTransform: "uppercase",
    },
  },
});

const EventText = styled("div", {
  base: {
    minWidth: 0,
    "& strong": { display: "block", fontSize: "15px", fontWeight: 700 },
    "& span": {
      display: "flex",
      alignItems: "center",
      gap: "6px",
      marginBlockStart: "4px",
      color: "rgb(236 236 248 / 0.6)",
      fontSize: "12px",
    },
  },
});

/** The match: two sides and their scores, LIVE */
const MatchCard = styled(Glass, {
  base: {
    alignSelf: "start",
    animationDelay: "180ms",
  },
});

const Side = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    marginBlockStart: "10px",
    fontSize: "14px",
    fontWeight: 600,
    "& img": {
      width: "26px",
      height: "26px",
      borderRadius: "8px",
    },
    "& b": {
      marginInlineStart: "auto",
      fontSize: "16px",
      fontWeight: 800,
      fontVariantNumeric: "tabular-nums",
    },
    "&[data-lead] b": { color: "#3BD67F" },
  },
});

/** Under the event: who comes, and your answer stamped like a ticket */
const StampLine = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "8px",
    marginBlockStart: "14px",
  },
});

const Faces = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    "& img": {
      width: "22px",
      height: "22px",
      borderRadius: "50%",
      boxShadow: "0 0 0 2px #171827",
      marginInlineEnd: "-6px",
    },
    "& b": {
      marginInlineStart: "12px",
      fontSize: "11px",
      fontWeight: 700,
      color: "rgb(236 236 248 / 0.6)",
    },
  },
});

/** The event page's own stamp: outlined, a little tilted */
const ShowStamp = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "5px",
    minHeight: "24px",
    paddingInline: "9px",
    borderRadius: "6px",
    border: "2px solid currentColor",
    color: "#55DCC8",
    fontSize: "12px",
    fontWeight: 700,
    whiteSpace: "nowrap",
    transform: "rotate(-4deg)",
    "--z-icon-color": "currentColor",
  },
});

/** Two messages from the server's chat */
const ChatCard = styled(Glass, {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
  },
});

const Msg = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-start",
    gap: "10px",
    "& > img": {
      flex: "none",
      width: "30px",
      height: "30px",
      borderRadius: "50%",
    },
    "& b": { fontSize: "13px", fontWeight: 700 },
    "& p": {
      margin: "2px 0 0",
      fontSize: "13px",
      lineHeight: "18px",
      color: "rgb(236 236 248 / 0.78)",
    },
  },
});

const Reactions = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    marginBlockStart: "8px",
    "& span": {
      padding: "1px 7px",
      borderRadius: "999px",
      background: "rgb(224 25 95 / 0.16)",
      boxShadow: "inset 0 0 0 1px rgb(224 25 95 / 0.4)",
      fontSize: "11px",
      fontWeight: 700,
    },
    "& img": { width: "24px", height: "24px" },
  },
});

const LivePill = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    marginInlineStart: "auto",
    padding: "2px 8px",
    borderRadius: "999px",
    background: "#E0195F",
    color: "#fff",
    fontSize: "11px",
    fontWeight: 800,
    letterSpacing: "0.04em",
    "&::before": {
      content: '""',
      width: "6px",
      height: "6px",
      borderRadius: "50%",
      background: "#fff",
      animation: "authPulse 1.6s ease-in-out infinite",
      _motionReduce: { animation: "none" },
    },
  },
});

/** The three feature pills under the showcase: hidden for now (owner, 2026-12-09) */
const SHOW_FEATURES = false;
/** The four app cards (lobby, events, chat, final): hidden for now (owner, 2026-12-09) */
const SHOW_PREVIEW = false;

const Features = styled("ul", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "10px",
    margin: 0,
    padding: 0,
    listStyle: "none",
    "& li": {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      padding: "8px 14px 8px 10px",
      borderRadius: "999px",
      background: "rgb(255 255 255 / 0.06)",
      boxShadow: "inset 0 0 0 1px rgb(255 255 255 / 0.09)",
      fontSize: "13px",
      fontWeight: 600,
      color: "rgb(244 244 251 / 0.9)",
      "--z-icon-color": "var(--tone)",
    },
  },
});

/** Every language the app speaks, in its own name */
function LanguagePicker() {
  const { t, i18n } = useLingui();
  const { locale } = useState();
  const current = () => i18n().locale as Language;
  const name = (id: string) =>
    Languages[id as Language]?.display ?? id.toUpperCase();
  return (
    <LanguagePick data-testid="auth-language">
      <Icon name="globe" size={16} />
      <FloatingSelect
        aria-label={t`Language`}
        value={current()}
        class={languageTrigger}
        onChange={(event) =>
          locale.switch(event.currentTarget.value as Language)
        }
      >
        <For each={OFFERED_LANGUAGES as string[]}>
          {(id) => (
            <MenuItem value={id}>
              <span lang={id}>{name(id)}</span>
            </MenuItem>
          )}
        </For>
      </FloatingSelect>
    </LanguagePick>
  );
}

/** The people of the showcase, with the app's own default pictures */
const VOICE_PEOPLE: {
  name: "sami" | "lina" | "rami" | "nour";
  picture: string;
  talking?: boolean;
  muted?: boolean;
}[] = [
  { name: "sami", picture: "/avatars/avatar-02-cherry.svg", talking: true },
  { name: "lina", picture: "/avatars/avatar-15-violet.svg" },
  { name: "rami", picture: "/avatars/avatar-10-teal.svg" },
  { name: "nour", picture: "/avatars/avatar-05-amber.svg", muted: true },
];

/** The showcase's game night: the coming Friday, 21:00 */
const SHOWCASE_DAY = (() => {
  const day = new Date();
  day.setDate(day.getDate() + ((5 - day.getDay() + 7) % 7 || 7));
  day.setHours(21, 0, 0, 0);
  return day;
})();

let hasMountedAuthFlow = false;

/**
 * Shared layout for every logged-out account flow.
 */
export function AuthPage(props: { children?: JSX.Element }) {
  const { t, i18n } = useLingui();
  // first names as people write them in each language
  const names = () => ({
    sami: t`Sami`,
    lina: t`Lina`,
    rami: t`Rami`,
    nour: t`Nour`,
  });
  const state = useState();
  const location = useLocation();
  const { lifecycle } = useClientLifecycle();
  const isCreate = () => location.pathname.includes("/login/create");
  const showSwitch = () =>
    (isCreate() || /\/login(\/auth)?\/?$/.test(location.pathname)) &&
    ![State.Onboarding, State.AgeRequired, State.LoggingIn].includes(
      lifecycle.state(),
    );

  const reduceMotion =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let flowElement: HTMLDivElement | undefined;
  let activeFlowAnimation: Animation | undefined;

  createEffect(
    on(
      () => location.pathname,
      () => {
        const shouldAnimate = hasMountedAuthFlow;
        hasMountedAuthFlow = true;

        if (shouldAnimate && !reduceMotion) {
          requestAnimationFrame(() => {
            activeFlowAnimation?.cancel();
            // the next step comes in from the end of the line: the right in
            // left-to-right text, the left in Arabic
            const fromX = document.documentElement.dir === "rtl" ? -20 : 20;
            activeFlowAnimation = flowElement?.animate(
              [
                { opacity: 0, transform: `translate3d(${fromX}px, 6px, 0)` },
                { opacity: 1, transform: "translate3d(0, 0, 0)" },
              ],
              { duration: 280, easing: "cubic-bezier(0.05, 0.7, 0.1, 1)" },
            );
          });
        }
      },
    ),
  );

  const mark = (size: number, onDark = false) => (
    <img
      src={brandMarkSrc(onDark || state.theme.activeTheme.darkMode)}
      alt=""
      width={size}
      height={size}
    />
  );

  return (
    <Root>
      {/* desktop app only: window controls and drag area, no page title */}
      <Show when={window.native}>
        <Titlebar bare />
      </Show>
      <PageViewport data-auth-scroll>
        <Shell>
          <FormPane>
            <NarrowGlow />
            <Topbar>
              {/* the desktop app's title bar already carries the logo */}
              <Show
                when={!window.native}
                fallback={<span aria-hidden="true" />}
              >
                <Brand data-auth-brand>
                  {mark(30)}
                  <BrandName />
                </Brand>
              </Show>

              <TopbarActions>
                <LanguagePicker />
                <IconButton
                  aria-label={t`Toggle colour theme`}
                  onPress={() =>
                    state.theme.setMode(
                      state.theme.activeTheme.darkMode ? "light" : "dark",
                    )
                  }
                >
                  <MdDarkMode {...iconSize("20px")} />
                </IconButton>
              </TopbarActions>
            </Topbar>

            <FormArea>
              <FormColumn ref={flowElement}>
                <Show when={!window.native}>
                  <ColumnMark aria-hidden="true">{mark(52)}</ColumnMark>
                </Show>
                <FlowBase class="z-auth-card">
                  {props.children}
                  {/* only where an account is chosen: logging in and
                      creating one */}
                  <Show when={showSwitch()}>
                    <AccountSwitch>
                      <Show
                        when={isCreate()}
                        fallback={
                          <>
                            <span>
                              <Trans>New to Zrzur?</Trans>
                            </span>
                            <A href="/login/create">
                              <Trans>Create account</Trans>
                              <Icon name="arrow-right" size={16} />
                            </A>
                          </>
                        }
                      >
                        <span>
                          <Trans>Already have an account?</Trans>
                        </span>
                        <A href="/login/auth">
                          <Trans>Log in</Trans>
                          <Icon name="arrow-right" size={16} />
                        </A>
                      </Show>
                    </AccountSwitch>
                  </Show>
                </FlowBase>
              </FormColumn>
            </FormArea>

            <Footer>
              <nav aria-label={t`Legal`}>
                {/* the legal pages and the guide live on the website */}
                <a
                  href="https://zrzur.com/legal/terms"
                  target="_blank"
                  rel="noopener"
                >
                  <Trans>Terms</Trans>
                </a>
                <a
                  href="https://zrzur.com/legal/privacy"
                  target="_blank"
                  rel="noopener"
                >
                  <Trans>Privacy</Trans>
                </a>
                <a
                  href="https://zrzur.com/guide"
                  target="_blank"
                  rel="noopener"
                >
                  <Trans>Help</Trans>
                </a>
              </nav>
              <nav aria-label={t`Social links`}>
                <a
                  href={SOURCE_CODE_URL}
                  target="_blank"
                  rel="noopener"
                  aria-label="GitHub"
                >
                  <GitHub width={18} height={18} />
                </a>
              </nav>
            </Footer>
          </FormPane>

          <Showcase data-auth-aside>
            <ShowcasePattern aria-hidden="true">
              <For each={PATTERN_CELLS}>
                {(cell) => (
                  <span
                    style={{
                      "--x": cell.x,
                      "--y": cell.y,
                      "--turn": cell.turn,
                      "--strength": cell.strength,
                    }}
                  >
                    <Icon name={cell.icon} size={cell.size} />
                  </span>
                )}
              </For>
            </ShowcasePattern>
            <ShowcaseLogo viewBox="20 76 216 112" aria-hidden="true">
              <path fill="#FFFFFF" fill-rule="evenodd" d={MARK_PATH} />
            </ShowcaseLogo>
            <ShowcaseText>
              <h2>
                <Trans>Talk, play and meet up, all in one place</Trans>
              </h2>
              <p>
                <Trans>
                  Text and voice channels, events and tournaments for your
                  friends and communities, in your own language.
                </Trans>
              </p>
            </ShowcaseText>

            {/* a picture of the app made of its own parts and pictures;
                words in it are read from the headline and the list below */}
            {/* hidden for now (owner, 2026-12-09); set SHOW_PREVIEW to bring it back */}
            <Show when={SHOW_PREVIEW}>
              <Preview aria-hidden="true">
                <Glass>
                  <CardHead>
                    <Icon name="speaker-high" size={16} />
                    <span>{t`Lobby`}</span>
                    <ScreenTag>
                      <Icon name="monitor" size={12} />
                      {t`Screen share`}
                    </ScreenTag>
                  </CardHead>
                  <People>
                    <For each={VOICE_PEOPLE}>
                      {(person) => (
                        <figure
                          data-talking={person.talking || undefined}
                          data-muted={person.muted || undefined}
                        >
                          <img src={person.picture} alt="" draggable={false} />
                          <Show when={person.muted}>
                            <em>
                              <Icon name="microphone-slash" size={11} />
                            </em>
                          </Show>
                          <figcaption>{names()[person.name]}</figcaption>
                        </figure>
                      )}
                    </For>
                  </People>
                  <Level>
                    <For
                      each={[
                        0.4, 0.8, 0.55, 1, 0.65, 0.9, 0.35, 0.7, 0.5, 0.85,
                      ]}
                    >
                      {(height, index) => (
                        <span
                          style={{
                            height: `${height * 100}%`,
                            "animation-delay": `${index() * -0.13}s`,
                          }}
                        />
                      )}
                    </For>
                  </Level>
                </Glass>

                <Glass style={{ "animation-delay": "60ms" }}>
                  <CardHead>
                    <Icon name="calendar" size={16} />
                    <span>{t`Events`}</span>
                  </CardHead>
                  <EventRow>
                    <DateTile>
                      <span>
                        {new Intl.DateTimeFormat(i18n().locale, {
                          weekday: "short",
                        }).format(SHOWCASE_DAY)}
                      </span>
                      <b>
                        {new Intl.DateTimeFormat(i18n().locale, {
                          day: "numeric",
                        }).format(SHOWCASE_DAY)}
                      </b>
                    </DateTile>
                    <EventText>
                      <strong>{t`Game night`}</strong>
                      <span>
                        <Icon name="clock" size={13} />
                        {new Intl.DateTimeFormat(i18n().locale, {
                          hour: "numeric",
                          minute: "2-digit",
                        }).format(SHOWCASE_DAY)}
                        {" · "}
                        {t`Lobby`}
                      </span>
                    </EventText>
                  </EventRow>
                  <StampLine>
                    <Faces>
                      <For each={VOICE_PEOPLE}>
                        {(person) => <img src={person.picture} alt="" />}
                      </For>
                      <b>+8</b>
                    </Faces>
                    <ShowStamp>
                      <Icon name="hand-waving" size={14} />
                      {t`You are going`}
                    </ShowStamp>
                  </StampLine>
                </Glass>

                <ChatCard style={{ "animation-delay": "120ms" }}>
                  <Msg>
                    <img src={VOICE_PEOPLE[1].picture} alt="" />
                    <div>
                      <b>{names().lina}</b>
                      <p dir="auto">{t`Who is in for the final tonight?`}</p>
                    </div>
                  </Msg>
                  <Msg>
                    <img src={VOICE_PEOPLE[2].picture} alt="" />
                    <div>
                      <b>{names().rami}</b>
                      <p dir="auto">{t`Me! I am saving you a seat.`}</p>
                      <Reactions>
                        <span>🔥 4</span>
                        <span>🎮 3</span>
                      </Reactions>
                    </div>
                  </Msg>
                </ChatCard>

                <MatchCard>
                  <CardHead>
                    <Icon name="trophy" size={16} />
                    <span>
                      {t({ message: "Final", context: "tournament round" })}
                    </span>
                    <LivePill>
                      {t({ message: "Live", context: "tournament status" })}
                    </LivePill>
                  </CardHead>
                  <Side data-lead>
                    <img src="/avatars/avatar-01-raspberry.svg" alt="" />
                    <span>{t`Damascus`}</span>
                    <b>2</b>
                  </Side>
                  <Side>
                    <img src="/avatars/avatar-14-indigo.svg" alt="" />
                    <span>{t`Aleppo`}</span>
                    <b>1</b>
                  </Side>
                </MatchCard>
              </Preview>
            </Show>

            {/* hidden for now (owner, 2026-12-09); set SHOW_FEATURES to bring them back */}
            <Show when={SHOW_FEATURES}>
              <Features>
                <li style={{ "--tone": "#FF8AB3" }}>
                  <Icon name="users-three" size={18} />
                  <Trans>Servers for friends and communities</Trans>
                </li>
                <li style={{ "--tone": "#B3A8FF" }}>
                  <Icon name="speaker-high" size={18} />
                  <Trans>Clear voice and screen sharing</Trans>
                </li>
                <li style={{ "--tone": "#F5C04A" }}>
                  <Icon name="trophy" size={18} />
                  <Trans>Tournaments, events and levels</Trans>
                </li>
              </Features>
            </Show>
          </Showcase>
        </Shell>
      </PageViewport>
    </Root>
  );
}
