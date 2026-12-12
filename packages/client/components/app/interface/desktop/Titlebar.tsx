import {
  Match,
  Show,
  Switch,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
} from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useClientLifecycle } from "@revolt/client";
import { State } from "@revolt/client/Controller";
import { CONFIGURATION } from "@revolt/common";
import { lazy } from "@revolt/common/lib/lazyPart";
import { useModals } from "@revolt/modal";
import { useLocation } from "@revolt/routing";
import { Avatar, Button } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { pendingUpdate } from "../../../../src/serviceWorkerInterface";
import { usePlaceLabel } from "./placeLabel";
import { useTabs } from "./tabs/TabsContext";
import titlebarMark from "./titlebar-mark.png?url";

const isMacOS = navigator.platform.startsWith("Mac");

const isNative = !!window.native;

/**
 * The desktop app draws the window's frame itself unless "Custom window
 * frame" is switched off in its settings; then the system draws one, with
 * its own title, icon and buttons. Ours showed a second set under it (owner,
 * 2026-11-18): the logo and the three buttons belong to our frame only.
 */
const ownsFrame = (): boolean => {
  if (!isNative) return false;
  try {
    return (
      (window.desktopConfig.get() as { customFrame?: boolean }).customFrame !==
      false
    );
  } catch {
    return true;
  }
};

/**
 * Top bar across the whole window, on the frame colour shared with the
 * server rail. Shows where you are (server icon + name, or the page) in the
 * centre, connection problems in place of that title, and on the desktop
 * app the window controls and drag area.
 *
 * @param props.bare Window controls only, no location title (sign-in pages)
 */
// loaded on first use: the bar is drawn before the rest of the app, and a
// direct import of the team helpers from here leaves the page empty
const GroupPicture = lazy(() =>
  import("@revolt/ui/components/features/profiles/GroupPicture").then(
    (module) => ({ default: module.GroupPicture }),
  ),
);

// in-app tabs: only for people who turned them on, so not in the first download
const TabStrip = lazy(() =>
  import("./tabs/TabStrip").then((module) => ({ default: module.TabStrip })),
);

export function Titlebar(props: { bare?: boolean }) {
  const [isMaximised, setIsMaximised] = createSignal(
    isNative ? window.desktopConfig.get().windowState.isMaximised : false,
  );
  const { lifecycle } = useClientLifecycle();
  const location = useLocation();
  const { t } = useLingui();

  // the browser knows the network is gone before the socket gives up
  const [online, setOnline] = createSignal(navigator.onLine);
  const goOnline = () => setOnline(true);
  const goOffline = () => setOnline(false);
  window.addEventListener("online", goOnline);
  window.addEventListener("offline", goOffline);
  onCleanup(() => {
    window.removeEventListener("online", goOnline);
    window.removeEventListener("offline", goOffline);
  });

  function isDisconnected() {
    if (!online()) return true;
    return [
      State.Connecting,
      State.Disconnected,
      State.Reconnecting,
      State.Offline,
    ].includes(lifecycle.state());
  }

  // phones: the bar only appears with news. "Connecting…" at app start
  // usually lasts a moment; showing the bar for it would push the whole screen
  // down and back up. A lasting problem (offline, disconnected, connecting for
  // over 1.5 s) or an update waiting shows it.
  const [phoneShow, setPhoneShow] = createSignal(false);
  createEffect(() => {
    // read, so the wait starts again when the state changes
    lifecycle.state();
    setPhoneShow(false);
    if (!isDisconnected()) return;
    // A phone coming back from the background has a dead connection for a
    // moment, every time: saying so each time is noise (owner, 2026-11-18,
    // an installed app on an iPhone). Nothing for the first 4 s of any break;
    // only a device that is offline is told at once.
    if (!online()) return setPhoneShow(true);
    const timer = setTimeout(() => setPhoneShow(true), PHONE_QUIET_MS);
    onCleanup(() => clearTimeout(timer));
  });

  function maximise() {
    window.native.maximise();
    setIsMaximised((t) => !t);
  }

  /** What the centre of the bar shows for the current route */
  const placeLabel = usePlaceLabel();
  // in-app tabs (off unless turned on): the bar takes the centre's place
  const tabs = useTabs();
  // no tabs over any settings (user, server, channel, bot…): owner,
  // 2026-12-11, the bar must not show there at all
  const modals = useModals();
  const tabsOn = () =>
    !props.bare && !!tabs?.barVisible() && !modals?.isOpen("settings");
  // tabs on: the same bar from the first tab on, its height, back/forward,
  // search and + never come and go (owner, 2026-12-11)
  const showTabs = () => tabsOn();
  const context = createMemo(() => placeLabel(location.pathname));

  return (
    <Base
      data-desktop-titlebar
      data-disconnected={isDisconnected()}
      data-native={isNative}
      data-tabs={showTabs()}
      // phones show a waiting update on top of the tab bar (PhoneUpdateRow)
      data-phone-show={phoneShow()}
      style={{ "-webkit-user-select": "none", "-webkit-app-region": "drag" }}
      // Arabic mirrors the whole bar: tabs from the right, the window's
      // buttons on the left (as Windows does for right-to-left apps). A
      // Mac keeps its traffic lights on the left, so the bar stays as is.
      dir={isMacOS && isNative ? "ltr" : undefined}
    >
      {/* room for the macOS traffic lights */}
      <Side data-macos={isMacOS && isNative}>
        {/* with tabs, back and forward stand where the logo was
            (owner, 2026-12-11) */}
        <Show when={ownsFrame() && !showTabs()}>
          <img
            src={titlebarMark}
            alt="Zrzur"
            width={24}
            height={24}
            draggable={false}
            style={{
              "object-fit": "contain",
              "border-radius": "50%",
              "margin-inline": "12px",
              "flex-shrink": 0,
            }}
          />
        </Show>
      </Side>

      <Centre>
        <Show when={!props.bare}>
          <Switch
            fallback={
              <Context>
                <Show
                  when={!context().group}
                  fallback={
                    <GroupPicture channel={context().group!} size={18} />
                  }
                >
                  <Show
                    when={context().image !== undefined || !context().icon}
                    fallback={<Icon name={context().icon!} size={16} />}
                  >
                    <Avatar
                      size={18}
                      src={context().image}
                      fallback={context().name}
                      shape="rounded-square"
                    />
                  </Show>
                </Show>
                <span dir="auto">{context().name}</span>
              </Context>
            }
          >
            {/* the connection dropped: only that Zrzur is on its way back,
                with a turning ring (owner, 2026-12-06). It retries by itself,
                at once when the network returns, so there is nothing to press */}
            <Match when={lifecycle.state() === State.Connecting && online()}>
              <Status role="status">
                <Turning aria-hidden="true" />
                {t`Connecting…`}
              </Status>
            </Match>
            <Match when={isDisconnected()}>
              <Status role="status">
                <Turning aria-hidden="true" />
                {t`Zrzur is reconnecting…`}
              </Status>
            </Match>
            <Match when={showTabs()}>
              <TabStrip />
            </Match>
          </Switch>
        </Show>
      </Centre>

      <Side data-end>
        <Show when={!props.bare && CONFIGURATION.SUPPORT_URL}>
          {(url) => (
            <Support
              href={url()}
              target="_blank"
              rel="noopener noreferrer"
              title={t`Zrzur has no ads and no investors: the people who use it keep it running`}
              style={{ "-webkit-app-region": "no-drag" }}
            >
              <Icon name="heart" size={14} />
              <span>{t`Support Zrzur`}</span>
            </Support>
          )}
        </Show>
        <Show when={pendingUpdate()}>
          <UpdateSlot
            style={{ "-webkit-app-region": "no-drag" }}
            title={t`A new version of Zrzur is ready`}
          >
            <Button size="xs" onPress={pendingUpdate()}>
              {t`Update`}
            </Button>
          </UpdateSlot>
        </Show>
        <Show when={ownsFrame() && !isMacOS}>
          <Action
            aria-label={t`Minimise`}
            style={{ "-webkit-app-region": "no-drag" }}
            onClick={window.native.minimise}
          >
            <Icon name="minus" size={16} />
          </Action>
          <Action
            aria-label={isMaximised() ? t`Restore down` : t`Maximise`}
            style={{ "-webkit-app-region": "no-drag" }}
            onClick={maximise}
          >
            <Show
              when={isMaximised()}
              fallback={<Icon name="square" size={14} />}
            >
              <Icon name="window-restore" size={14} />
            </Show>
          </Action>
          <Action
            data-close
            aria-label={t`Close`}
            style={{ "-webkit-app-region": "no-drag" }}
            onClick={window.native.close}
          >
            <Icon name="x" size={16} />
          </Action>
        </Show>
      </Side>
    </Base>
  );
}

/** Phones: how long a broken connection is not mentioned */
const PHONE_QUIET_MS = 4000;

const Base = styled("div", {
  base: {
    flexShrink: 0,
    position: "relative",
    zIndex: 100,
    // mirrors in Arabic (the window's buttons go left); a Mac keeps it
    // left to right through the dir attribute
    display: "grid",
    gridTemplateColumns: "1fr auto 1fr",
    alignItems: "center",
    height: "var(--z-titlebar-height, 32px)",
    userSelect: "none",
    // the frame: same colour as the server rail
    background: "var(--z-bg-frame)",
    color: "var(--z-fg-secondary)",
    "--z-icon-color": "var(--z-icon-muted)",

    // tabs: the bar starts at the logo and fills the width
    "&[data-tabs='true']": {
      // a taller row, so tabs are easy to hit
      height: "42px",
      gridTemplateColumns: "auto minmax(0, 1fr) auto",
      "& > :nth-child(2)": { maxWidth: "none", justifyContent: "flex-start" },
    },

    "&[data-disconnected='true']": {
      background:
        "color-mix(in srgb, var(--z-status-warning) 18%, var(--z-bg-frame))",
    },

    // phones in the browser: the channel and page headers already say where
    // you are, so the bar only appears for a connection problem (the 32 px
    // go to the chat), tall enough to tap "Reconnect now"
    _phone: {
      "&[data-disconnected='true']": { minHeight: "44px" },
      // A small pill that lies over the top of the app and moves nothing
      // (it was a band above the whole app that pushed everything down each
      // time the connection blinked). As wide as its words, never wider than
      // the screen; the words wrap inside it and are not cut.
      "&:not([data-native='true'])": {
        direction: "inherit",
        position: "fixed",
        top: "calc(var(--z-safe-top, 0px) + 8px)",
        insetInlineStart: "50%",
        translate: "-50% 0",
        width: "max-content",
        maxWidth: "calc(100vw - 24px)",
        height: "auto",
        display: "flex",
        justifyContent: "center",
        paddingInline: "16px",
        borderRadius: "22px",
        boxShadow: "var(--z-popover-lift, 0 12px 32px rgb(0 0 0 / 0.45))",
        // the two empty sides of the wide bar take no room here
        "& > :not(:nth-child(2))": { display: "none" },
      },
      _rtl: {
        "&:not([data-native='true'])": { translate: "50% 0" },
      },
      "&:not([data-native='true']):not([data-phone-show='true'])": {
        display: "none",
      },
    },
  },
});

const Side = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    height: "100%",
    minWidth: 0,

    // the macOS window buttons sit at the left edge (8 px in, three 12 px
    // buttons 8 px apart): the logo starts after them, not under them. The
    // bar is always left to right, so this is the left side in Arabic too.
    "&[data-macos='true']": {
      minWidth: "76px",
      paddingLeft: "72px",
    },
    "&[data-end]": {
      justifyContent: "flex-end",
      gap: "6px",
    },
  },
});

const Centre = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    minWidth: 0,
    maxWidth: "50vw",
    _phone: { maxWidth: "none" },
  },
});

const Context = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    minWidth: 0,
    fontSize: "13px",
    fontWeight: 600,
    color: "var(--z-fg-primary)",

    "& > span": {
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
  },
});

/** A small ring that turns while Zrzur reconnects */
const Turning = styled("span", {
  base: {
    flexShrink: 0,
    width: "12px",
    height: "12px",
    borderRadius: "50%",
    border:
      "2px solid color-mix(in srgb, var(--z-fg-primary) 22%, transparent)",
    borderTopColor: "var(--z-fg-primary)",
    animation: "zSpin 0.9s linear infinite",
    "@media (prefers-reduced-motion: reduce)": {
      animation: "zSpin 2.4s linear infinite",
    },
  },
});

const Status = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    fontSize: "13px",
    fontWeight: 600,
    color: "var(--z-fg-primary)",
    _phone: {
      flexWrap: "wrap",
      justifyContent: "center",
      textAlign: "center",
      columnGap: "8px",
    },

    "& a": {
      cursor: "pointer",
      color: "var(--z-accent-text, var(--z-accent))",
      textDecoration: "underline",
      _phone: {
        display: "inline-flex",
        alignItems: "center",
        minHeight: "44px",
        paddingInline: "8px",
      },
    },
  },
});

/** "Update" in the bar; phones have their own row above the tab bar */
const Support = styled("a", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    height: "24px",
    paddingInline: "10px",
    marginInline: "6px",
    borderRadius: "999px",
    fontSize: "12px",
    fontWeight: 600,
    whiteSpace: "nowrap",
    textDecoration: "none",
    color: "var(--z-fg-secondary)",
    "--z-icon-color": "var(--z-accent, #E0195F)",
    background: "transparent",
    transition: "background-color 0.1s ease, color 0.1s ease",
    _hover: {
      background: "var(--z-nav-hover)",
      color: "var(--z-fg-primary)",
    },
    _focusVisible: {
      outline: "2px solid var(--z-accent, #E0195F)",
      outlineOffset: "1px",
    },
    _phone: { display: "none" },
  },
});

const UpdateSlot = styled("div", {
  base: {
    direction: "inherit",
    _phone: { display: "none" },
  },
});

const Action = styled("a", {
  base: {
    cursor: "pointer",
    display: "grid",
    placeItems: "center",
    height: "100%",
    width: "44px",
    color: "var(--z-fg-secondary)",
    "--z-icon-color": "currentColor",
    transition: "background-color 0.1s ease",

    _hover: {
      background: "var(--z-nav-hover)",
      color: "var(--z-fg-primary)",
    },
    "&[data-close]:hover": {
      background: "#E81123",
      color: "#fff",
    },
  },
});
