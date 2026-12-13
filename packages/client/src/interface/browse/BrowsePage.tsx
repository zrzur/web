/**
 * The browser tab (proposal 0041): any web page, inside the app.
 *
 * In the desktop app the page is a view of the app's own engine, laid by
 * the app exactly over this page's stage (browser.rs): a real browser with
 * its own sandbox, a private profile and no door into the app. This page
 * only draws the bar (the address, the buttons) and says where the stage
 * is. On the web a page cannot show other sites (most forbid being framed),
 * so there the address opens in a new browser tab, and a video link plays
 * in the video tab.
 *
 * Memory: the view is shown only while this page is; out of sight it is
 * hidden and parked by its address, so the same tab coming back finds it
 * as it was. The app keeps at most three views (browser.rs KEEP).
 */
import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  onMount,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { useLocation, useNavigate } from "@solidjs/router";
import { styled } from "styled-system/jsx";

import { useTabs } from "@revolt/app/interface/desktop/tabs/TabsContext";
import {
  browseFromPath,
  browsePath,
  pageHost,
  readAddress,
} from "@revolt/state/stores/browsePlace";
import {
  startVideo,
  videoFromLink,
  videoPath,
} from "@revolt/state/stores/videoPlace";
import { Header } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

type Native = NonNullable<NonNullable<Window["native"]>["browser"]>;

/** The app's own address: never shown inside the browser */
const appOrigin = () => window.location.origin;

/** Views out of sight, by the address they were at: a tab coming back */
const parked = new Map<string, number>();
let lastId = 0;

/** Quick links of the start page: sites people open beside a chat */
const QUICK = [
  ["YouTube", "https://www.youtube.com/"],
  ["Twitch", "https://www.twitch.tv/"],
  ["Kick", "https://kick.com/"],
  ["ويكيبيديا", "https://ar.wikipedia.org/"],
  ["Wikipedia", "https://en.wikipedia.org/"],
  ["X", "https://x.com/"],
  ["Reddit", "https://www.reddit.com/"],
  ["GitHub", "https://github.com/"],
] as const;

/** The address as people read it (`ويكي`, not `%D9%88…`) */
function readable(page?: string) {
  if (!page) return "";
  try {
    return decodeURI(page);
  } catch {
    return page;
  }
}

/** Elements of the app that open over the page (menus, dialogs) */
const OVER = '[role="menu"],[role="dialog"],[role="listbox"],[role="tooltip"]';

export function BrowsePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const tabs = useTabs();
  const { t } = useLingui();
  const native = (): Native | undefined => window.native?.browser;

  const page = createMemo(() => browseFromPath(location.pathname));
  const [address, setAddress] = createSignal(readable(page()));
  const [editing, setEditing] = createSignal(false);
  const [loading, setLoading] = createSignal(false);
  const [title, setTitle] = createSignal("");
  const [saved, setSaved] = createSignal("");
  let stage: HTMLDivElement | undefined;
  let field: HTMLInputElement | undefined;

  // one view per page shown; a parked view at the same address comes back
  let id = 0;
  /** The address the view is at (so our own replace does not reload it) */
  let at = "";

  createEffect(
    on(page, (current) => {
      if (!editing()) setAddress(readable(current));
    }),
  );

  /** Open what was typed or chosen */
  const open = (text: string) => {
    const target = readAddress(text, appOrigin());
    if (!target) return;
    setEditing(false);
    field?.blur();
    if (!native()) {
      // the web: a video plays here, anything else in a new browser tab
      const video = videoFromLink(target);
      if (video) {
        const path = videoPath(video);
        startVideo(path);
        navigate(path);
      } else {
        window.open(target, "_blank", "noopener,noreferrer");
      }
      return;
    }
    navigate(browsePath(target));
  };

  // --- the desktop app's view ---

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

  onMount(() => {
    const view = native();
    if (!view) return;
    let last = "";
    let hidden = true;

    const place = () => {
      const current = page();
      if (!stage || !current) return;
      const r = rect();
      const out = r.width < 2 || r.height < 2 || document.hidden || covered();
      if (out) {
        if (!hidden) view.hide(id);
        hidden = true;
        return;
      }
      const key = `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)},${Math.round(r.height)},${window.devicePixelRatio}`;
      if (key === last && !hidden) return;
      last = key;
      hidden = false;
      void view.show(id, at || current, r).catch(() => undefined);
    };

    const stop = view.onState((state) => {
      if (state.id !== id) return;
      if (state.loading !== undefined) setLoading(state.loading);
      if (state.title !== undefined) setTitle(state.title);
      if (state.downloaded) {
        setSaved(state.downloaded);
        setTimeout(() => setSaved(""), 6000);
      }
      if (state.popup) {
        const path = browsePath(state.popup);
        if (!tabs?.enabled() || !tabs.openPath(path)) navigate(path);
      }
      if (state.url && state.url !== at) {
        at = state.url;
        // the tab keeps where the page went (no new history entry)
        if (browseFromPath(location.pathname) !== state.url)
          navigate(browsePath(state.url), { replace: true });
      }
    });

    // the address changed from outside (typed, a link, the app's back)
    createEffect(
      on(page, (current) => {
        if (!current) {
          if (id) view.hide(id);
          hidden = true;
          return;
        }
        if (!id) {
          id = parked.get(current) ?? ++lastId;
          parked.delete(current);
          at = current;
          last = "";
          place();
          return;
        }
        if (current !== at) {
          at = current;
          setLoading(true);
          void view.go(id, "open", current).catch(() => undefined);
        }
      }),
    );

    // where the stage is: it moves with split view, parts and the sidebar
    const timer = setInterval(place, 200);
    const observer =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(place);
    if (stage) observer?.observe(stage);
    window.addEventListener("resize", place);
    document.addEventListener("visibilitychange", place);

    onCleanup(() => {
      clearInterval(timer);
      observer?.disconnect();
      window.removeEventListener("resize", place);
      document.removeEventListener("visibilitychange", place);
      stop();
      if (id) {
        view.hide(id);
        if (at) parked.set(at, id);
      }
    });
  });

  // Ctrl+L: the address
  onMount(() => {
    const key = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "l") {
        event.preventDefault();
        field?.focus();
        field?.select();
      }
    };
    window.addEventListener("keydown", key);
    onCleanup(() => window.removeEventListener("keydown", key));
  });

  const go = (action: "back" | "forward" | "reload" | "stop") => {
    if (id)
      void native()
        ?.go(id, action)
        .catch(() => undefined);
  };
  const secure = () => page()?.startsWith("https:") ?? true;

  return (
    <Base>
      <Header placement="primary">
        <Bar>
          <Show when={native() && page()}>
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
              aria-label={t`Forward`}
              title={t`Forward`}
            >
              <Icon name="arrow-right" size={18} />
            </BarButton>
            <BarButton
              type="button"
              onClick={() => go(loading() ? "stop" : "reload")}
              aria-label={loading() ? t`Stop` : t`Reload`}
              title={loading() ? t`Stop` : t`Reload`}
            >
              <Icon name={loading() ? "x" : "arrow-clockwise"} size={18} />
            </BarButton>
          </Show>
          <Address
            onSubmit={(event) => {
              event.preventDefault();
              open(address());
            }}
            data-secure={secure()}
          >
            <Show
              when={page() && !editing()}
              fallback={<Icon name="magnifying-glass" size={16} />}
            >
              <span
                title={secure() ? t`Secure connection` : t`Not secure`}
                aria-label={secure() ? t`Secure connection` : t`Not secure`}
                role="img"
              >
                <Icon name={secure() ? "lock-simple" : "warning"} size={16} />
              </span>
            </Show>
            <input
              ref={field}
              // an address reads left to right; the hint, the page's way
              dir={address() ? "ltr" : undefined}
              type="text"
              inputMode="url"
              spellcheck={false}
              autocomplete="off"
              value={address()}
              aria-label={t`Address or search`}
              placeholder={t`Search with DuckDuckGo or type an address`}
              onFocus={(event) => {
                setEditing(true);
                event.currentTarget.select();
              }}
              onBlur={() => {
                setEditing(false);
                setAddress(readable(page()));
              }}
              onInput={(event) => setAddress(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  setAddress(readable(page()));
                  event.currentTarget.blur();
                }
              }}
            />
          </Address>
          <Show when={page()}>
            {(current) => (
              <>
                <BarButton
                  type="button"
                  aria-label={t`Copy link`}
                  title={t`Copy link`}
                  onClick={() =>
                    void navigator.clipboard
                      ?.writeText(current())
                      .catch(() => undefined)
                  }
                >
                  <Icon name="copy" size={18} />
                </BarButton>
                <BarLink
                  href={current()}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t`Open in your browser`}
                  title={t`Open in your browser`}
                >
                  <Icon name="arrow-square-out" size={18} />
                </BarLink>
              </>
            )}
          </Show>
        </Bar>
      </Header>
      <Show when={loading()}>
        <LoadingLine aria-hidden="true" />
      </Show>
      <Show when={saved()}>
        <Saved role="status">
          <Icon name="download-simple" size={16} />
          <span>
            <Trans>Saved in Downloads: {saved()}</Trans>
          </span>
        </Saved>
      </Show>

      <Show when={page()} fallback={<StartPage open={open} />}>
        {(current) => (
          <Show
            when={native()}
            fallback={<OnTheWeb page={current()} open={open} />}
          >
            <Stage ref={stage} title={title()} />
          </Show>
        )}
      </Show>
    </Base>
  );
}

/** No page yet: what to open */
function StartPage(props: { open: (text: string) => void }) {
  return (
    <Start>
      <Icon name="globe" size={40} />
      <h2>
        <Trans>Browse beside the chat</Trans>
      </h2>
      <p>
        <Show
          when={window.native?.browser}
          fallback={
            <Trans>
              On the web, pages open in a new browser tab and videos play here.
              In the Zrzur desktop app, every site opens right here.
            </Trans>
          }
        >
          <Trans>
            Type an address or search above. Every site opens here, in a private
            window of its own: it cannot reach Zrzur, your camera or your
            microphone, and it is forgotten when the app closes.
          </Trans>
        </Show>
      </p>
      <Quick>
        <For each={QUICK}>
          {([name, url]) => (
            <li>
              <button type="button" onClick={() => props.open(url)}>
                <bdi>{name}</bdi>
              </button>
            </li>
          )}
        </For>
      </Quick>
    </Start>
  );
}

/** The web app with a page: it cannot be shown here */
function OnTheWeb(props: { page: string; open: (text: string) => void }) {
  return (
    <Start>
      <Icon name="globe" size={40} />
      <h2 dir="ltr">{pageHost(props.page)}</h2>
      <p>
        <Trans>
          Sites cannot be shown inside a web page. Open it in a new browser tab,
          or use the Zrzur desktop app to browse right here.
        </Trans>
      </p>
      <OpenButton type="button" onClick={() => props.open(props.page)}>
        <Icon name="arrow-square-out" size={16} />
        <Show
          when={videoFromLink(props.page)}
          fallback={<Trans>Open in a new browser tab</Trans>}
        >
          <Trans>Watch here</Trans>
        </Show>
      </OpenButton>
    </Start>
  );
}

const Base = styled("div", {
  base: {
    width: "100%",
    minWidth: 0,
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
    flex: 1,
    minWidth: 0,
    display: "flex",
    alignItems: "center",
    gap: "4px",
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
  "&:hover": { color: "var(--z-fg-primary)", background: "var(--z-hover)" },
  _focusVisible: { outline: "2px solid var(--z-focus)" },
};

const BarButton = styled("button", { base: control });
const BarLink = styled("a", { base: control });

const Address = styled("form", {
  base: {
    flex: 1,
    minWidth: "80px",
    height: "32px",
    display: "flex",
    alignItems: "center",
    gap: "6px",
    paddingInline: "10px",
    borderRadius: "8px",
    border: "1px solid var(--z-border-subtle)",
    background: "var(--z-bg-input, var(--z-bg-shell))",
    color: "var(--z-fg-muted)",
    "&:focus-within": { outline: "2px solid var(--z-focus)", outlineOffset: 0 },
    '&[data-secure="false"] > span': { color: "var(--z-danger, #e5484d)" },
    "& > span": { display: "inline-flex" },
    "& input": {
      flex: 1,
      minWidth: 0,
      height: "100%",
      border: "none",
      outline: "none",
      background: "transparent",
      color: "var(--z-fg-primary)",
      font: "inherit",
      fontSize: "13px",
    },
  },
});

const LoadingLine = styled("div", {
  base: {
    position: "absolute",
    insetInline: 0,
    top: "var(--header-height, 48px)",
    height: "2px",
    zIndex: 1,
    background: "var(--z-accent)",
  },
});

const Saved = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    padding: "6px 12px",
    fontSize: "13px",
    color: "var(--z-fg-primary)",
    borderBottom: "1px solid var(--z-border-subtle)",
  },
});

/** Where the app lays the view: nothing of ours is drawn in it */
const Stage = styled("div", {
  base: { flex: 1, minHeight: 0, background: "#fff" },
});

const Start = styled("div", {
  base: {
    margin: "auto",
    padding: "40px 16px",
    width: "min(560px, 100%)",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    textAlign: "center",
    gap: "10px",
    color: "var(--z-fg-muted)",
    "& h2": {
      margin: 0,
      fontSize: "20px",
      fontWeight: 650,
      color: "var(--z-fg-primary)",
    },
    "& p": { margin: "0 0 8px", lineHeight: 1.55 },
  },
});

const Quick = styled("ul", {
  base: {
    margin: 0,
    padding: 0,
    listStyle: "none",
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: "8px",
    "& button": {
      padding: "6px 12px",
      borderRadius: "8px",
      border: "1px solid var(--z-border-subtle)",
      background: "transparent",
      color: "var(--z-fg-primary)",
      font: "inherit",
      fontSize: "13px",
      cursor: "pointer",
      "&:hover": { background: "var(--z-hover)" },
      _focusVisible: { outline: "2px solid var(--z-focus)" },
    },
  },
});

const OpenButton = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    padding: "8px 14px",
    borderRadius: "8px",
    border: "none",
    background: "var(--z-accent)",
    color: "var(--z-on-accent, #fff)",
    font: "inherit",
    fontWeight: 600,
    cursor: "pointer",
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
  },
});
