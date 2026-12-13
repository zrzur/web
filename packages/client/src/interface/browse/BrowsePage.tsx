/**
 * Watch links in Zrzur (proposal 0041): a video or live page of a watch site
 * (YouTube, Kick, Twitch…), inside the app, beside the chat.
 *
 * Only in the desktop app, and only once the person turns it on (Advanced).
 * The app lays a view of the site exactly over this page's stage
 * (browser.rs): its own sandbox, a private profile forgotten on close, no
 * camera, microphone or door into the app, watch sites only. This page draws
 * the bar and says where the stage is. Not a browser to wander the web in:
 * the bar takes a link of a watch site and nothing else, and a link of
 * another site opens in the person's own browser, only when they choose.
 *
 * Memory: one view for the whole app, shown only while a page of it is on
 * screen, and closed (its sound too) when no page shows it.
 */
import { Show, createEffect, createSignal, on, onCleanup } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { useLocation, useNavigate } from "@solidjs/router";
import { styled } from "styled-system/jsx";

import {
  browserBuiltIn,
  useInAppBrowser,
} from "@revolt/app/interface/features";
import { useState } from "@revolt/state";
import {
  browseFromPath,
  browsePath,
  pageHost,
  watchPage,
} from "@revolt/state/stores/browsePlace";
import { Header } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

type Native = NonNullable<NonNullable<Window["native"]>["browser"]>;

/**
 * One view for the whole app (one link at a time). The page showing it owns
 * it: a page that closes or steps aside hides it only while it still owns
 * it, so a part opening a link never loses the view to one going away.
 */
const VIEW = 1;
const [owner, setOwner] = createSignal<symbol>();

/** Elements of the app that open over the page (menus, dialogs) */
const OVER =
  '[role="menu"],[role="dialog"],[role="alertdialog"],[aria-modal="true"],[role="listbox"],[role="tooltip"],[role="alert"]';

/** Marks that turn text around without being seen (bidi controls, joiners):
 * a path could hide its real order behind them */
const UNSEEN = /[\u061C\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;

/** The address as people read it (`ويكي`, not `%D9%88…`) */
function readable(page?: string) {
  if (!page) return "";
  try {
    return decodeURI(page).replace(UNSEEN, "");
  } catch {
    return page.replace(UNSEEN, "");
  }
}

/** The address without its site, for the bar: `/watch?v=…` */
function rest(page: string) {
  try {
    const url = new URL(page);
    const tail = readable(url.pathname + url.search + url.hash);
    return tail === "/" ? "" : tail;
  } catch {
    return "";
  }
}

export function BrowsePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useLingui();
  const state = useState();
  const available = useInAppBrowser();
  const native = (): Native | undefined =>
    available() ? window.native?.browser : undefined;

  const page = () => browseFromPath(location.pathname);
  const [loading, setLoading] = createSignal(false);
  const [outside, setOutside] = createSignal("");
  const [sound, setSound] = createSignal({ audio: false, muted: false });
  /** The view's address while it is off the watch sites (a sign-in page
   * the site sent it to): the bar shows it, the tab keeps the video */
  const [away, setAway] = createSignal("");
  const [editing, setEditing] = createSignal(false);
  const [refused, setRefused] = createSignal(false);
  let stage: HTMLDivElement | undefined;

  const me = Symbol("browse page");
  const mine = () => owner() === me;
  /** Where this page wants the view (follows the page's own moves) */
  let at = "";
  let claim = () => {};

  const rect = () => {
    const r = stage!.getBoundingClientRect();
    return { x: r.left, y: r.top, width: r.width, height: r.height };
  };

  /** Something of the app open over the stage: the view steps aside */
  const covered = () => {
    const r = stage!.getBoundingClientRect();
    for (const el of document.querySelectorAll(OVER)) {
      const o = el.getBoundingClientRect();
      if (
        o.width > 0 &&
        o.height > 0 &&
        o.left < r.right &&
        o.right > r.left &&
        o.top < r.bottom &&
        o.bottom > r.top
      )
        return true;
    }
    return false;
  };

  // set up once the app's view is there: the person's switch is read from
  // settings that load a moment after the page (at start, it reads off)
  createEffect(() => {
    const view = native();
    if (!view) return;
    let last = "";
    let hidden = true;

    const place = () => {
      const current = page();
      // another page has the view: this one waits for a click, never
      // takes it back by itself (two pages would pass it back and forth)
      if (!stage || !current || !mine()) {
        hidden = true;
        return;
      }
      const r = rect();
      if (r.width < 2 || r.height < 2 || document.hidden || covered()) {
        if (!hidden && mine()) view.hide(VIEW);
        hidden = true;
        return;
      }
      const key = `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)},${Math.round(r.height)},${window.devicePixelRatio}`;
      if (key === last && !hidden) return;
      last = key;
      hidden = false;
      // the app takes the view to this address if it is elsewhere
      void view.show(VIEW, at || current, r).catch(() => undefined);
    };

    /** This page takes the one view: a page opened or sent a new link
     * last, or the person asked for it here */
    claim = () => {
      setOwner(me);
      last = "";
      hidden = true;
      place();
    };

    const stop = view.onState((state) => {
      if (state.id !== VIEW || !mine()) return;
      if (state.loading !== undefined) setLoading(state.loading);
      // a link of another site: never opened by itself, the person decides
      if (state.outside) setOutside(state.outside);
      if (state.audio !== undefined)
        setSound({ audio: state.audio, muted: !!state.muted });
      if (state.url && state.url !== at) {
        at = state.url;
        setOutside("");
        const watch = watchPage(state.url);
        setAway(watch ? "" : state.url);
        // the tab keeps where the page went (no new history entry)
        if (watch && browseFromPath(location.pathname) !== watch)
          navigate(browsePath(watch), { replace: true });
      }
    });

    // a new address for this page (another link opened here): the view
    // goes there; its own moves come back as `at` and change nothing
    createEffect(
      on(page, (current) => {
        if (!current || current === at) return;
        at = current;
        claim();
      }),
    );

    // where the stage is: it moves with split view, parts and the sidebar
    const timer = setInterval(() => {
      watch();
      place();
    }, 200);
    const observer =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(place);
    let watched: HTMLDivElement | undefined;
    const watch = () => {
      if (stage && stage !== watched) {
        watched = stage;
        observer?.observe(stage);
      }
    };
    watch();
    window.addEventListener("resize", place);
    document.addEventListener("visibilitychange", place);

    onCleanup(() => {
      clearInterval(timer);
      observer?.disconnect();
      window.removeEventListener("resize", place);
      document.removeEventListener("visibilitychange", place);
      stop();
      // no page shows it any more: it goes, and its sound with it
      if (mine()) {
        view.close(VIEW);
        setOwner(undefined);
      }
    });
  });

  const shown = (current: string) => away() || current;

  /** A link typed or pasted in the bar: watch sites only */
  const submit = (value: string) => {
    const watch = watchPage(value.trim());
    if (!watch) {
      setRefused(true);
      return;
    }
    setRefused(false);
    setEditing(false);
    if (watch !== page()) navigate(browsePath(watch));
  };

  const go = (
    action: "back" | "forward" | "reload" | "stop" | "mute" | "unmute",
  ) => {
    if (mine())
      void native()
        ?.go(VIEW, action)
        .catch(() => undefined);
  };

  return (
    <Base>
      <Show
        when={page()}
        fallback={
          <Gone>
            <Icon name="play" size={32} />
          </Gone>
        }
      >
        {(current) => (
          <>
            <Header placement="primary">
              <Bar>
                <Show when={native()}>
                  <BarButton
                    type="button"
                    onClick={() => go("back")}
                    aria-label={t`Back`}
                    title={t`Back`}
                  >
                    <Icon name="arrow-left" size={18} />
                  </BarButton>
                  <BarButton
                    type="button"
                    onClick={() => go("forward")}
                    aria-label={t({ message: "Forward", context: "browser" })}
                    title={t({ message: "Forward", context: "browser" })}
                  >
                    <Icon name="arrow-right" size={18} />
                  </BarButton>
                  <BarButton
                    type="button"
                    onClick={() => go(loading() ? "stop" : "reload")}
                    aria-label={loading() ? t`Stop` : t`Reload`}
                    title={loading() ? t`Stop` : t`Reload`}
                  >
                    <Icon
                      name={loading() ? "x" : "arrow-clockwise"}
                      size={18}
                    />
                  </BarButton>
                </Show>
                <Show
                  when={editing() && native()}
                  fallback={
                    <Address
                      type="button"
                      dir="ltr"
                      title={readable(shown(current()))}
                      aria-label={t`Address`}
                      onClick={() => native() && setEditing(true)}
                    >
                      <Icon name="lock-simple" size={14} />
                      <strong>{pageHost(shown(current()))}</strong>
                      <span>{rest(shown(current()))}</span>
                    </Address>
                  }
                >
                  <Typed
                    ref={(el) =>
                      queueMicrotask(() => (el.focus(), el.select()))
                    }
                    dir="ltr"
                    type="url"
                    spellcheck={false}
                    autocomplete="off"
                    aria-label={t`Address`}
                    aria-invalid={refused()}
                    value={readable(shown(current()))}
                    onInput={() => setRefused(false)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter")
                        submit(event.currentTarget.value);
                      if (event.key === "Escape") {
                        setRefused(false);
                        setEditing(false);
                      }
                    }}
                    onBlur={() => {
                      setRefused(false);
                      setEditing(false);
                    }}
                  />
                </Show>
                <Show when={native() && sound().audio}>
                  <BarButton
                    type="button"
                    onClick={() => go(sound().muted ? "unmute" : "mute")}
                    aria-label={sound().muted ? t`Unmute` : t`Mute`}
                    aria-pressed={sound().muted}
                    title={sound().muted ? t`Unmute` : t`Mute`}
                  >
                    <Icon
                      name={sound().muted ? "speaker-slash" : "speaker-high"}
                      size={18}
                    />
                  </BarButton>
                </Show>
                <BarButton
                  type="button"
                  aria-label={t`Copy link`}
                  title={t`Copy link`}
                  onClick={() =>
                    void navigator.clipboard
                      ?.writeText(shown(current()))
                      .catch(() => undefined)
                  }
                >
                  <Icon name="copy" size={18} />
                </BarButton>
                <BarLink
                  href={shown(current())}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t`Open in your browser`}
                  title={t`Open in your browser`}
                >
                  <Icon name="arrow-square-out" size={18} />
                </BarLink>
              </Bar>
            </Header>
            <Line data-on={loading()} aria-hidden="true">
              <span />
            </Line>
            <Show when={refused()}>
              <Note role="alert">
                <Icon name="warning-circle" size={16} />
                <Text>
                  <Trans>Only links of video and live sites open here.</Trans>
                </Text>
              </Note>
            </Show>
            <Show when={outside()}>
              {(link) => (
                <Note role="status">
                  <Icon name="arrow-square-out" size={16} />
                  <Text>
                    <Trans>
                      <bdi dir="ltr">{pageHost(link())}</bdi> opens in your
                      browser.
                    </Trans>
                  </Text>
                  <NoteLink
                    href={link()}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setOutside("")}
                  >
                    <Trans context="link">Open</Trans>
                  </NoteLink>
                  <BarButton
                    type="button"
                    aria-label={t`Close`}
                    title={t`Close`}
                    onClick={() => setOutside("")}
                  >
                    <Icon name="x" size={16} />
                  </BarButton>
                </Note>
              )}
            </Show>
            <Show
              when={native()}
              fallback={
                // watching here is off (or this is not the desktop app):
                // nothing runs; the person chooses
                <Off>
                  <Show when={browserBuiltIn()}>
                    <Icon name="globe" size={28} />
                    <strong>
                      <Trans>Watch links in Zrzur</Trans>
                    </strong>
                  </Show>
                  <Choices>
                    <Show when={browserBuiltIn()}>
                      <TurnOn
                        type="button"
                        onClick={() =>
                          state.settings.setValue("advanced:browser", true)
                        }
                      >
                        <Trans>Turn on</Trans>
                      </TurnOn>
                    </Show>
                    <NoteLink
                      href={current()}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Icon name="arrow-square-out" size={16} />
                      <Trans>Open in your browser</Trans>
                    </NoteLink>
                  </Choices>
                </Off>
              }
            >
              <Stage ref={stage}>
                <Show when={!mine()}>
                  <Here type="button" onClick={() => claim()}>
                    <Icon name="play" size={20} />
                    <Trans>Watch here</Trans>
                  </Here>
                </Show>
              </Stage>
            </Show>
          </>
        )}
      </Show>
    </Base>
  );
}

const Base = styled("div", {
  base: {
    width: "100%",
    minWidth: 0,
    // the part gives the width, the bar never asks for more: without this
    // the bar's natural width pushed a narrow part's page wider, and the
    // view was laid past the window's edge (Maher, 2026-12-13)
    contain: "inline-size",
    minHeight: 0,
    flexGrow: 1,
    display: "flex",
    flexDirection: "column",
    position: "relative",
    background: "var(--z-bg-chat)",
  },
});

const Bar = styled("div", {
  base: {
    // a long address never pushes the buttons (or the page) wider
    flex: "1 1 0",
    minWidth: 0,
    overflow: "hidden",
    display: "flex",
    alignItems: "center",
    gap: "2px",
  },
});

const control = {
  flexShrink: 0,
  width: "32px",
  height: "32px",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  border: "none",
  borderRadius: "6px",
  background: "transparent",
  color: "var(--z-fg-muted)",
  cursor: "pointer",
  transition:
    "color 120ms ease, background-color 120ms ease, transform 120ms ease",
  "&:hover": { color: "var(--z-fg-primary)", background: "var(--z-hover)" },
  "&:active": { transform: "scale(0.94)" },
  _focusVisible: { outline: "2px solid var(--z-focus)" },
};

const BarButton = styled("button", { base: control });
const BarLink = styled("a", { base: control });

const address = {
  flex: "1 1 0",
  minWidth: 0,
  height: "30px",
  marginInline: "6px",
  paddingInline: "10px",
  borderRadius: "8px",
  background: "var(--z-bg-input, var(--z-bg-shell))",
};

/** The address typed in: the same box, ready to take a link */
const Typed = styled("input", {
  base: {
    ...address,
    font: "inherit",
    fontSize: "13px",
    color: "var(--z-fg-primary)",
    border: "none",
    outline: "2px solid var(--z-focus)",
    '&[aria-invalid="true"]': { outlineColor: "var(--z-danger, #e5484d)" },
  },
});

const Address = styled("button", {
  base: {
    border: "none",
    cursor: "text",
    textAlign: "start",
    font: "inherit",
    flex: "1 1 0",
    minWidth: 0,
    height: "30px",
    marginInline: "6px",
    display: "flex",
    alignItems: "center",
    gap: "6px",
    paddingInline: "10px",
    borderRadius: "8px",
    background: "var(--z-bg-input, var(--z-bg-shell))",
    color: "var(--z-fg-muted)",
    fontSize: "13px",
    whiteSpace: "nowrap",
    overflow: "hidden",
    userSelect: "text",
    "& svg": { flexShrink: 0 },
    "& strong": {
      color: "var(--z-fg-primary)",
      fontWeight: 600,
      flexShrink: 0,
    },
    "& > span:last-child": {
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
    },
    "&:hover": { color: "var(--z-fg-primary)" },
    _focusVisible: { outline: "2px solid var(--z-focus)" },
  },
});

/** Loading: a short bar runs across under the header */
const Line = styled("div", {
  base: {
    height: "2px",
    flexShrink: 0,
    overflow: "hidden",
    opacity: 0,
    transition: "opacity 200ms ease",
    '&[data-on="true"]': { opacity: 1 },
    "& span": {
      display: "block",
      width: "40%",
      height: "100%",
      background: "var(--z-accent)",
      animation: "zLoading 1.1s cubic-bezier(0.4, 0, 0.2, 1) infinite",
    },
    "@media (prefers-reduced-motion: reduce)": {
      "& span": { animation: "none", width: "100%" },
    },
  },
});

const Note = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "4px 8px 4px 12px",
    fontSize: "13px",
    color: "var(--z-fg-primary)",
    borderBottom: "1px solid var(--z-border-subtle)",
  },
});

const Text = styled("span", {
  base: { flex: 1, minWidth: 0, textAlign: "start" },
});

const NoteLink = styled("a", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    padding: "4px 10px",
    borderRadius: "6px",
    background: "var(--z-accent)",
    color: "var(--z-on-accent, #fff)",
    fontWeight: 600,
    fontSize: "13px",
    textDecoration: "none",
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
  },
});

/** Where the app lays the view: nothing of ours is drawn in it */
/** Another part plays the video: one click brings it here */
const Here = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "8px",
    padding: "8px 14px",
    borderRadius: "999px",
    border: "none",
    cursor: "pointer",
    font: "inherit",
    fontWeight: 600,
    color: "var(--z-fg-primary)",
    background: "var(--z-bg-input, var(--z-bg-chat))",
    transition: "transform 0.12s ease-out",
    _active: { transform: "scale(0.97)" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
  },
});

const Stage = styled("div", {
  base: {
    flex: 1,
    minHeight: 0,
    // room around the site, as around the app's cards, and the same
    // rounding as the view the app lays over it (8 px on Windows 11)
    margin: "0 8px 8px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: "8px",
    background: "var(--z-bg-shell, #000)",
  },
});

/** Watching here is off: a small card in the middle of the part */
const Off = styled("div", {
  base: {
    margin: "auto",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "10px",
    padding: "20px 24px",
    maxWidth: "400px",
    textAlign: "center",
    color: "var(--z-fg-muted)",
    "& strong": { color: "var(--z-fg-primary)", fontSize: "15px" },
  },
});

const Choices = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: "8px",
    marginTop: "4px",
  },
});

const TurnOn = styled("button", {
  base: {
    font: "inherit",
    cursor: "pointer",
    padding: "4px 12px",
    borderRadius: "6px",
    border: "1px solid var(--z-border-strong)",
    background: "transparent",
    color: "var(--z-fg-primary)",
    fontWeight: 600,
    fontSize: "13px",
    _hover: { background: "var(--z-bg-raised)" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
  },
});

const Gone = styled("div", {
  base: {
    margin: "auto",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    color: "var(--z-fg-muted)",
  },
});
