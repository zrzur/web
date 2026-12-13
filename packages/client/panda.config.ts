import { defineConfig } from "@pandacss/dev";
import Breakpoint from "./components/common/Breakpoint";

const condExt: Record<string, string> = {};

//Load breakpoint conditions
for (const bp in Breakpoint) {
  condExt[bp] = `@media ${Breakpoint[bp as keyof typeof Breakpoint]}`;
}

export default defineConfig({
  // Whether to use css reset
  preflight: true,

  // Where to look for your css declarations
  include: ["./src/**/*.{js,jsx,ts,tsx}", "./components/**/*.{js,jsx,ts,tsx}"],

  // hover styles only where hovering exists: on touch screens :hover sticks to
  // whatever was tapped last (a message, a row) until the next tap elsewhere
  conditions: {
    extend: {
      ...condExt,
      hover: ["@media (hover: hover)", "&:is(:hover, [data-hover])"],
    },
  },

  // Useful for theme customization
  theme: {
    extend: {
      keyframes: {
        // a light sweeping across a gold button
        zShine: {
          "0%, 55%": { transform: "translateX(-130%) skewX(-18deg)" },
          "100%": { transform: "translateX(230%) skewX(-18deg)" },
        },
        // a soft glow breathing behind the server's icon
        zHalo: {
          "0%, 100%": { opacity: 0.55, transform: "scale(0.94)" },
          "50%": { opacity: 1, transform: "scale(1.06)" },
        },
        // a rubber stamp pressed onto a card: in from large, settles tilted
        zStamp: {
          "0%": {
            opacity: 0,
            transform: "rotate(var(--stamp-turn)) scale(1.7)",
          },
          "100%": {
            opacity: 1,
            transform: "rotate(var(--stamp-turn)) scale(var(--stamp-size, 1))",
          },
        },
        // in-app tabs: a new tab rises into place
        zTabIn: {
          "0%": { opacity: 0, transform: "translateY(4px) scale(0.97)" },
          "100%": { opacity: 1, transform: "none" },
        },
        // the browser (0041): a page loading, a short bar running across
        zLoading: {
          "0%": { transform: "translateX(-100%)" },
          "100%": { transform: "translateX(260%)" },
        },
        // split view: the side view opens out of the page's edge
        zSplitIn: {
          "0%": { flexBasis: "0%", minWidth: "0px", opacity: 0 },
          "100%": { opacity: 1 },
        },
        zThinking: {
          "0%, 80%, 100%": { opacity: 0.3, transform: "scale(0.8)" },
          "40%": { opacity: 1, transform: "scale(1)" },
        },
        // three birds rising and falling: someone is typing
        zFlock: {
          "0%, 70%, 100%": { transform: "translateY(0)" },
          "35%": { transform: "translateY(-3px)" },
        },
        // settings save bar: leaving was held back by unsaved changes
        zNudge: {
          "0%, 100%": { transform: "translateX(0)" },
          "25%": { transform: "translateX(-6px)" },
          "75%": { transform: "translateX(6px)" },
        },
        materialPhysicsButtonSelect: {
          "0%": {
            paddingInline: "var(--padding-inline)",
          },
          "50%": {
            paddingInline: "calc(var(--padding-inline) + 8px)",
          },
          "100%": {
            paddingInline: "var(--padding-inline)",
          },
        },
        scrimFadeIn: {
          "0%": {
            background: "transparent",
          },
          "100%": {
            background: "var(--background)",
            backgroundSize: "cover",
            backgroundPosition: "center",
            backgroundRepeat: "no-repeat",
          },
        },
        // a badge appearing, or its count changing: a small pop
        zBadgePop: {
          "0%": { transform: "scale(0.4)", opacity: 0 },
          "100%": { transform: "scale(1)", opacity: 1 },
        },
        // a control's new icon (muted, deafened) arriving with a turn
        zIconSwap: {
          "0%": { transform: "scale(0.5) rotate(-20deg)", opacity: 0 },
          "100%": { transform: "none", opacity: 1 },
        },
        // a bar under the header coming down into place
        zDropIn: {
          "0%": { transform: "translateY(-100%)", opacity: 0 },
          "100%": { transform: "none", opacity: 1 },
        },
        // a line drawing itself out from one end
        zLineGrow: {
          "0%": { transform: "scaleX(0)" },
          "100%": { transform: "scaleX(1)" },
        },
        // a picture arriving: a fade, settling from a touch larger
        zImageIn: {
          "0%": { opacity: 0, transform: "scale(1.02)" },
          "100%": { opacity: 1, transform: "none" },
        },
        // a popover opening from its button: a touch smaller and lower
        zPopIn: {
          "0%": { opacity: 0, transform: "scale(0.96) translateY(6px)" },
          "100%": { opacity: 1, transform: "none" },
        },
        // a small line (typing, a hint) rising into place
        zRiseIn: {
          "0%": { transform: "translateY(4px)", opacity: 0 },
          "100%": { transform: "none", opacity: 1 },
        },
        // a message you jumped to: a clear accent wash that settles away
        zJumpFlash: {
          "0%": {
            background: "color-mix(in srgb, var(--z-accent) 22%, transparent)",
            boxShadow: "inset var(--flash-edge, 3px) 0 0 var(--z-accent)",
          },
          "60%": {
            background: "color-mix(in srgb, var(--z-accent) 14%, transparent)",
            boxShadow: "inset var(--flash-edge, 3px) 0 0 var(--z-accent)",
          },
          "100%": {
            background: "transparent",
            boxShadow: "inset var(--flash-edge, 3px) 0 0 transparent",
          },
        },
        // a bar of the app coming in: a short fade, as native apps do
        zFadeIn: {
          "0%": { opacity: 0 },
          "100%": { opacity: 1 },
        },
        slideIn: {
          "0%": {
            transform: "translateY(var(--translateY))",
          },
          "100%": {
            transform: "translateY(0px)",
          },
        },
        skeletonShimmer: {
          "0%": {
            backgroundPosition: "200% 0",
          },
          "100%": {
            backgroundPosition: "-200% 0",
          },
        },
        // loading placeholders without a gradient: a slow fade
        skeletonPulse: {
          "0%, 100%": { opacity: 1 },
          "50%": { opacity: 0.55 },
        },
        // the sign-in card rises into place once (reduced motion: none)
        authCardIn: {
          "0%": {
            opacity: 0,
            transform: "translateY(12px) scale(0.985)",
          },
          "100%": {
            opacity: 1,
            transform: "none",
          },
        },
        authHintIn: {
          "0%": {
            opacity: 0,
            transform: "translateY(4px)",
          },
          "100%": {
            opacity: 1,
            transform: "translateY(0)",
          },
        },
        // the sign-in showcase: its cards rise in, a voice level moves,
        // the LIVE dot breathes (reduced motion: none of it)
        authFloatIn: {
          "0%": { opacity: 0, transform: "translateY(18px)" },
          "100%": { opacity: 1, transform: "none" },
        },
        authLevel: {
          "0%": { transform: "scaleY(0.35)" },
          "100%": { transform: "scaleY(1)" },
        },
        authPulse: {
          "0%, 100%": { opacity: 1 },
          "50%": { opacity: 0.35 },
        },
        authDotIn: {
          "0%": {
            opacity: 0,
            transform: "translateY(8px)",
          },
          "100%": {
            opacity: 1,
            transform: "translateY(0)",
          },
        },
      },
    },
  },

  // The output directory for your css system
  outdir: "styled-system",

  // Enable jsx code gen
  jsxFramework: "solid",

  hash: true,
  minify: true,
});
