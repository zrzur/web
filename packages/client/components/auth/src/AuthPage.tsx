import { JSX, Show, createEffect, on } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { Titlebar } from "@revolt/app/interface/desktop/Titlebar";
import { useClientLifecycle } from "@revolt/client";
import { State } from "@revolt/client/Controller";
import { brandMarkSrc } from "@revolt/common/lib/brandMark";
import { SOURCE_CODE_URL } from "@revolt/common/lib/buildInfo";
import { A, useLocation } from "@revolt/routing";
import { useState } from "@revolt/state";
import { IconButton, iconSize } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { dark_mode as MdDarkMode } from "@revolt/ui/icons/legacy";

import { BrandName } from "@revolt/ui/components/design/BrandName";
import { Sky } from "@revolt/ui/components/design/Sky";
import { FlowBase } from "./flows/Flow";

import GitHub from "./flows/github.svg?component-solid";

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
    // the fields as everywhere in the app: a touch darker than the card they
    // sit in (owner, 2026-12-07: the lighter fields did not belong to the card)
    "--z-field-border":
      "color-mix(in srgb, var(--z-fg-primary) 9%, transparent)",
  },
});

// Only the page scrolls; desktop window controls stay outside this viewport.
const PageViewport = styled("div", {
  base: {
    flex: "1 1 0",
    minHeight: 0,
    overflowX: "hidden",
    overflowY: "auto",
    // a field scrolled into view (on-screen keyboard, Tab) keeps some air
    // above and below instead of sitting on the edge
    scrollPaddingBlock: "24px",
  },
});

/** One calm column under the flock; the sky runs behind the top of it */
const Page = styled("main", {
  base: {
    position: "relative",
    isolation: "isolate",
    boxSizing: "border-box",
    display: "grid",
    gridTemplateRows: "auto minmax(0, 1fr) auto",
    // one column exactly as wide as the page: without this the column took
    // the width of its longest row (the footer links in German), and at
    // 320 px the whole form ran past the right edge of the screen
    gridTemplateColumns: "minmax(0, 1fr)",
    width: "100%",
    minHeight: "100%",
    padding: "16px 24px",
    _phone: { padding: "8px 16px 16px" },
  },
});

const SkyBand = styled("div", {
  base: {
    position: "absolute",
    zIndex: -1,
    insetInline: 0,
    top: 0,
    height: "320px",
    overflow: "hidden",
    // a low glow of the brand under the flock: raspberry at the centre fading
    // into the night's indigo, gone before the card's text
    background:
      "radial-gradient(55% 90% at 50% 0%, rgb(224 25 95 / 0.14), transparent 70%), radial-gradient(80% 100% at 50% 0%, rgb(84 96 214 / 0.10), transparent 75%)",
    // phones: a plain sign-in page, as in the mobile app
    _phone: { display: "none" },
  },
});

/** The lockup: the mark, unchanged, and the name as text */
const Brand = styled("div", {
  base: {
    _phone: { visibility: "hidden" },
    display: "flex",
    alignItems: "center",
    gap: "8px",
    minWidth: 0,
    "& img": { display: "block", objectFit: "contain" },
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

const TopbarActions = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    "@media (max-width: 460px)": { gap: "8px" },
  },
});

/**
 * The other way in, at the foot of the card: "New to Zrzur? Create account"
 * (it sat in the top corner, far from the form: owner, 2026-12-06)
 */
const AccountSwitch = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: "4px 8px",
    // one quiet line under the form, no rule above it (as in the mobile app)
    paddingBlockStart: "4px",
    color: "var(--z-fg-secondary)",
    fontSize: "14px",
    lineHeight: "20px",

    "& a": {
      display: "inline-flex",
      alignItems: "center",
      minHeight: "24px",
      _phone: { minHeight: "44px" },
      borderRadius: "var(--z-radius-xs, 4px)",
      color: "var(--z-link)",
      fontWeight: 600,
      textDecoration: "none",
      _hover: { textDecoration: "underline" },
      _focusVisible: {
        outline: "2px solid var(--z-focus)",
        outlineOffset: "2px",
      },
    },

    "@media (max-width: 480px)": {
      paddingBlockStart: "16px",
    },
  },
});

const FlowWrap = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 0,
    paddingBlock: "48px 40px",
    _phone: { alignItems: "flex-start", paddingBlock: "24px 16px" },
  },
});

/** Phones: the mark, centred over the form (the mobile app's sign-in) */
const PhoneLogo = styled("div", {
  base: {
    display: "none",
    _phone: {
      display: "flex",
      justifyContent: "center",
      width: "100%",
      marginBlockEnd: "28px",
      "& img": { display: "block" },
    },
  },
});

/** The card's column: 480 px, the whole width on phones */
const FlowStack = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    width: "100%",
    maxWidth: "480px",
    margin: "auto 0",
    // wide screens: the form and the welcome panel side by side
    "@media (min-width: 960px)": { maxWidth: "880px" },
  },
});

/**
 * The card on wide screens: the form at the start, a welcome panel at the
 * end, one box with one frame (owner, 2026-12-07: the sign-in page should
 * look like a real app's). Narrower screens and phones keep the form alone.
 */
const Split = styled("div", {
  base: {
    width: "100%",
    "@media (min-width: 960px)": {
      display: "grid",
      gridTemplateColumns: "minmax(0, 1fr) 380px",
      overflow: "hidden",
      borderRadius: "var(--z-radius-lg, 16px)",
      border: "1px solid var(--z-card-border, var(--z-border-soft))",
      background: "var(--z-card-bg)",
      boxShadow: "var(--z-card-lift), 0 24px 64px -32px rgb(0 0 0 / 0.7)",
      animation: "authCardIn 360ms var(--z-ease-standard, ease) both",
      _motionReduce: { animation: "none" },
      // the form's own frame steps back: the split is the box
      "& .z-auth-card": {
        background: "transparent",
        border: "none",
        borderRadius: 0,
        boxShadow: "none",
        animation: "none",
      },
    },
  },
});

const Aside = styled("aside", {
  base: {
    display: "none",
    "@media (min-width: 960px)": {
      position: "relative",
      display: "flex",
      flexDirection: "column",
      justifyContent: "center",
      gap: "24px",
      padding: "40px 36px",
      overflow: "hidden",
      borderInlineStart: "1px solid var(--z-card-border)",
      // raspberry from the top, violet from the foot, over the night
      background:
        "radial-gradient(120% 60% at 50% 0%, color-mix(in srgb, var(--z-accent) 22%, transparent), transparent 70%), radial-gradient(110% 60% at 50% 100%, color-mix(in srgb, #7B61FF 20%, transparent), transparent 70%), color-mix(in srgb, var(--z-bg-sidebar) 70%, var(--z-bg-app))",
    },

    "& h2": {
      margin: 0,
      color: "var(--z-header-primary, var(--z-fg-primary))",
      fontSize: "24px",
      fontWeight: 700,
      lineHeight: "32px",
      textWrap: "balance",
      "&:lang(ar)": { lineHeight: "40px" },
    },
    "& p": {
      margin: "6px 0 0",
      color: "var(--z-fg-secondary)",
      fontSize: "15px",
      lineHeight: "24px",
      textWrap: "pretty",
      "&:lang(ar)": { lineHeight: "28px" },
    },
    "& ul": {
      display: "flex",
      flexDirection: "column",
      gap: "12px",
      margin: 0,
      padding: 0,
      listStyle: "none",
    },
    "& li": {
      display: "flex",
      alignItems: "center",
      gap: "12px",
      color: "var(--z-fg-primary)",
      fontSize: "14px",
      fontWeight: 500,
      lineHeight: "20px",
    },
    // each feature in a small tile of its own colour
    "& li > span": {
      display: "grid",
      placeItems: "center",
      flex: "none",
      width: "36px",
      height: "36px",
      borderRadius: "10px",
      background: "color-mix(in srgb, var(--tone) 16%, transparent)",
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--tone) 24%, transparent)",
      "--z-icon-color": "var(--tone)",
    },
  },
});

/** The mark on the welcome panel, in a soft tile with a glow under it */
const AsideMark = styled("div", {
  base: {
    display: "grid",
    placeItems: "center",
    width: "72px",
    height: "72px",
    borderRadius: "20px",
    background:
      "linear-gradient(160deg, color-mix(in srgb, var(--z-fg-primary) 10%, transparent), color-mix(in srgb, var(--z-fg-primary) 3%, transparent))",
    boxShadow:
      "inset 0 1px 0 rgb(255 255 255 / 0.08), 0 12px 32px -12px color-mix(in srgb, var(--z-accent) 60%, transparent)",
    "& img": { display: "block" },
  },
});

const Footer = styled("footer", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    // long link names (German) take a second row instead of the page's width
    flexWrap: "wrap",
    gap: "0 16px",
    minHeight: "44px",
    color: "var(--z-fg-secondary)",
    fontSize: "13px",
    lineHeight: "20px",

    "& nav": {
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      flexWrap: "wrap",
      gap: "0 16px",
    },

    "& a": {
      display: "inline-flex",
      alignItems: "center",
      // 24 px target (WCAG 2.5.8), 44 px on phones
      minHeight: "24px",
      _phone: { minHeight: "44px", minWidth: "44px", justifyContent: "center" },
      color: "inherit",
      textDecoration: "none",
    },

    "& a:hover": { color: "var(--z-fg-primary)" },
  },
});

const Socials = styled("nav", {
  base: {
    "& a": {
      display: "grid",
      height: "28px",
      minWidth: "28px",
      placeItems: "center",
      _phone: { height: "44px", minWidth: "44px" },
    },

    "& svg": {
      color: "inherit",
    },
  },
});

let hasMountedAuthFlow = false;

/**
 * Shared layout for every logged-out account flow.
 */
export function AuthPage(props: { children?: JSX.Element }) {
  const { t } = useLingui();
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
                {
                  opacity: 0,
                  transform: `translate3d(${fromX}px, 6px, 0)`,
                },
                {
                  opacity: 1,
                  transform: "translate3d(0, 0, 0)",
                },
              ],
              {
                duration: 280,
                easing: "cubic-bezier(0.05, 0.7, 0.1, 1)",
              },
            );
          });
        }
      },
    ),
  );

  return (
    <Root>
      {/* desktop app only: window controls and drag area, no page title */}
      <Show when={window.native}>
        <Titlebar bare />
      </Show>
      <PageViewport data-auth-scroll>
        <Page>
          <SkyBand>
            <Sky />
          </SkyBand>
          <Topbar>
            {/* the desktop app's title bar already carries the logo: one
                  logo, not two (owner, 2026-11-13); the spacer keeps the
                  buttons at the end of the row */}
            <Show when={!window.native} fallback={<span aria-hidden="true" />}>
              <Brand data-auth-brand>
                <img
                  src={brandMarkSrc(state.theme.activeTheme.darkMode)}
                  alt=""
                  width={32}
                  height={32}
                />
                <BrandName />
              </Brand>
            </Show>

            <TopbarActions>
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

          <FlowWrap>
            <FlowStack>
              <Show when={!window.native}>
                <PhoneLogo aria-hidden="true">
                  <img
                    src={brandMarkSrc(state.theme.activeTheme.darkMode)}
                    alt=""
                    width={56}
                    height={56}
                  />
                </PhoneLogo>
              </Show>
              <Split>
              <div ref={flowElement} style={{ width: "100%" }}>
                <FlowBase class="z-auth-card">
                  {props.children}
                  {/* only where an account is chosen: logging in and
                        creating one; signed in already (username or age
                        step) or logging in right now: no switching */}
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
                            </A>
                          </>
                        }
                      >
                        <span>
                          <Trans>Already have an account?</Trans>
                        </span>
                        <A href="/login/auth">
                          <Trans>Log in</Trans>
                        </A>
                      </Show>
                    </AccountSwitch>
                  </Show>
                </FlowBase>
              </div>
              <Aside data-auth-aside>
                <AsideMark>
                  <img
                    src={brandMarkSrc(state.theme.activeTheme.darkMode)}
                    alt=""
                    width={44}
                    height={44}
                  />
                </AsideMark>
                <div>
                  <h2>
                    <Trans>Where your people meet</Trans>
                  </h2>
                  <p>
                    <Trans>
                      Servers, voice and playing together, in your language.
                    </Trans>
                  </p>
                </div>
                <ul>
                  <li style={{ "--tone": "var(--z-accent-text, #FF7AA8)" }}>
                    <span>
                      <Icon name="users-three" size={20} />
                    </span>
                    <Trans>Servers for friends and communities</Trans>
                  </li>
                  <li style={{ "--tone": "#9D8CFF" }}>
                    <span>
                      <Icon name="speaker-high" size={20} />
                    </span>
                    <Trans>Clear voice and screen sharing</Trans>
                  </li>
                  <li style={{ "--tone": "#F5C04A" }}>
                    <span>
                      <Icon name="trophy" size={20} />
                    </span>
                    <Trans>Tournaments, events and levels</Trans>
                  </li>
                </ul>
              </Aside>
              </Split>
            </FlowStack>
          </FlowWrap>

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
              <a href="https://zrzur.com/guide" target="_blank" rel="noopener">
                <Trans>Help</Trans>
              </a>
            </nav>
            <Socials aria-label={t`Social links`}>
              <a href={SOURCE_CODE_URL} target="_blank" aria-label="GitHub">
                <GitHub width={20} height={20} />
              </a>
            </Socials>
          </Footer>
        </Page>
      </PageViewport>
    </Root>
  );
}
