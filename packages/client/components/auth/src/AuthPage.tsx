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

/** The card's column: about 600 px, the whole width on phones */
const FlowStack = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    width: "100%",
    maxWidth: "600px",
    margin: "auto 0",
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
              <div ref={flowElement} style={{ width: "100%" }}>
                <FlowBase>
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
