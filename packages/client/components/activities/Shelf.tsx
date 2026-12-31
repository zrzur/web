/**
 * Everything that may be opened in this room or chat, and the page of one
 * of them. One box; the page slides over the list and the way back is on
 * top.
 */
import {
  For,
  Match,
  Show,
  Switch,
  createMemo,
  createSignal,
  onCleanup,
  onMount,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { textMatches } from "@revolt/common/lib/arabicFold";
import { Button } from "@revolt/ui/components/design/Button";
import { Dialog } from "@revolt/ui/components/design/Dialog";
import { useSnackbar } from "@revolt/ui/components/design/Snackbar";
import { Icon } from "@revolt/ui/icons/Icon";

import { allowedLink } from "./allowedLink";
import { activityApi } from "./api";
import { isBeside, play, startOwn } from "./flow";
import type { Came } from "./known";
import { anywhereLink } from "./links";
import {
  ActivitySign,
  Cover,
  Line,
  SmallButton,
  TestMark,
  plainColour,
  useFile,
} from "./parts";
import { activityZone } from "./place";
import { kindsHere, offeredIn, using } from "./store";
import type { ActivityKind, AppAd, AppCard, AppShelf, FileRef } from "./types";
import {
  KIND_ORDER,
  kindLine,
  kindName,
  kindWord,
  peopleWord,
  shopName,
  startProblem,
  tagWords,
} from "./words";

type Own = Exclude<ActivityKind, "app">;
/** What a tile and its page show, whatever it is */
type Entry = {
  key: string;
  name: string;
  line: string;
  kind: ActivityKind;
  icon?: FileRef | null;
  cover?: FileRef | null;
  colour?: string | null;
  card?: AppCard;
  ad?: AppAd;
  own?: Own;
  test?: boolean;
};

const RECENT = "zrzur:activities-recent";
/** What was opened last in this browser, for this account */
function recent(me: string): string[] {
  try {
    const all = JSON.parse(localStorage.getItem(RECENT) ?? "{}")[me];
    return Array.isArray(all)
      ? all.filter((x) => typeof x === "string").slice(0, 6)
      : [];
  } catch {
    return [];
  }
}
function used(me: string, key: string) {
  try {
    const all = JSON.parse(localStorage.getItem(RECENT) ?? "{}");
    all[me] = [key, ...recent(me).filter((k) => k !== key)].slice(0, 6);
    localStorage.setItem(RECENT, JSON.stringify(all));
  } catch {
    // storage blocked: the row stays away
  }
}

const entryOf = (card: AppCard, test?: boolean): Entry => ({
  key: card.app_id,
  name: card.name,
  line: card.description ?? "",
  kind: "app",
  icon: card.icon,
  cover: card.cover,
  colour: card.colour,
  card,
  test,
});
const entryOfAd = (ad: AppAd): Entry =>
  ad.kind === "activity"
    ? { ...entryOf(ad.app), key: ad._id, ad }
    : {
        key: ad._id,
        name: ad.name,
        line: ad.line ?? "",
        kind: "app",
        icon: ad.icon,
        cover: ad.cover,
        colour: ad.colour,
        ad,
      };

export function Shelf(props: {
  show?: boolean;
  onClose: () => void;
  channel?: string;
  /** from a link: this one's page, and no list behind it */
  card?: AppCard;
  came?: Came;
}) {
  const { t, i18n } = useLingui();
  const client = useClient();
  const snackbar = useSnackbar();
  const me = () => client().user?.id ?? "";
  const [shelf, setShelf] = createSignal<AppShelf>();
  const [wrong, setWrong] = createSignal(false);
  const [query, setQuery] = createSignal("");
  const [open, setOpen] = createSignal<Entry | undefined>(
    props.card && entryOf(props.card, props.card.test),
  );
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string>();
  let gone = false;
  onCleanup(() => (gone = true));

  const api = () => activityApi(using()!.client);
  async function load() {
    if (!props.channel || !using()) return;
    setWrong(false);
    try {
      const got = await api().shelf(props.channel, using()!.language());
      if (!gone) setShelf(got);
    } catch {
      if (!gone) setWrong(true);
    }
  }
  onMount(() => !props.card && void load());

  // pages need a place of their own to live; without one only ours without
  // a page is offered
  const pages = () => !!activityZone();
  const own = createMemo<Entry[]>(() =>
    kindsHere(
      shelf()?.ours ?? offeredIn(props.channel ?? "")?.own ?? [],
    ).flatMap((kind) =>
      kind === "app"
        ? []
        : [
            {
              key: kind,
              name: kindName(kind),
              line: kindLine(kind),
              kind,
              own: kind,
            },
          ],
    ),
  );
  const apps = createMemo(() =>
    pages() ? (shelf()?.apps ?? []).map((c) => entryOf(c)) : [],
  );
  const testing = createMemo(() =>
    pages() ? (shelf()?.testing ?? []).map((c) => entryOf(c, true)) : [],
  );
  const ads = createMemo(() =>
    (shelf()?.ads ?? [])
      .filter((ad) => ad.kind === "outside" || pages())
      .slice(0, 2)
      .map(entryOfAd),
  );
  const matches = (e: Entry) => {
    const needle = query().trim().toLocaleLowerCase();
    return !needle || textMatches(`${e.name}\n${e.line}`, needle);
  };
  const found = () => [...own(), ...apps(), ...testing()].filter(matches);
  const before = () =>
    recent(me()).flatMap(
      (key) => [...own(), ...apps()].find((e) => e.key === key) ?? [],
    );
  /** The rows of a kind, once there are enough to need them */
  const kinds = () =>
    apps().length < 7
      ? []
      : KIND_ORDER.map((kind) => ({
          kind,
          list: apps().filter((e) => (e.card?.kind ?? "other") === kind),
        })).filter((row) => row.list.length);

  const seen = (e: Entry, what: "shown" | "opened" | "pressed") => {
    if (e.ad)
      void api()
        .adSeen(e.ad._id, what)
        .catch(() => undefined);
  };
  function look(e: Entry) {
    seen(e, "opened");
    setError(undefined);
    setOpen(e);
  }

  async function start(e: Entry, test = false) {
    if (busy() || !props.channel) return;
    setError(undefined);
    seen(e, "pressed");
    used(me(), e.card?.app_id ?? e.key);
    if (e.own) {
      props.onClose();
      return void startOwn(props.channel, e.own);
    }
    if (!e.card) return;
    setBusy(true);
    const r = await play(
      props.channel,
      e.card,
      {
        came: props.came ?? {},
        // its test version beside the published one, or a test alone
        test: test || !!e.card.test,
      },
      () => gone || !props.show,
    );
    if (gone) return;
    setBusy(false);
    if ("error" in r) setError(startProblem(r.error));
    else props.onClose();
  }

  const runs = () => shelf()?.activity;
  const joins = (e: Entry) =>
    !!runs() &&
    (e.own ? runs()!.kind === e.own : runs()!.app?.app_id === e.card?.app_id);

  return (
    <Dialog
      show={!!props.show}
      onClose={props.onClose}
      bare
      width={500}
      showClose={false}
    >
      <Box data-activity-shelf={open() ? "card" : "list"}>
        <Show
          when={open()}
          fallback={
            <>
              <Search>
                <Icon name="magnifying-glass" size={20} aria-hidden="true" />
                <input
                  type="search"
                  value={query()}
                  placeholder={t`Search activities`}
                  aria-label={t`Search activities`}
                  onInput={(e) => setQuery(e.currentTarget.value)}
                />
              </Search>
              <Scroll>
                <Switch>
                  <Match when={wrong()}>
                    <Empty>
                      <Trans>Something went wrong.</Trans>
                      <Button size="sm" variant="tonal" onPress={load}>
                        <Trans>Try again</Trans>
                      </Button>
                    </Empty>
                  </Match>
                  <Match when={!shelf()}>
                    <Empty>
                      <Trans>Loading…</Trans>
                    </Empty>
                  </Match>
                  <Match when={query().trim()}>
                    <Show
                      when={found().length}
                      fallback={
                        <Empty>
                          <Trans>Nothing found</Trans>
                        </Empty>
                      }
                    >
                      <Tiles list={found()} open={look} />
                    </Show>
                  </Match>
                  <Match
                    when={!own().length && !apps().length && !testing().length}
                  >
                    <Empty>
                      <Trans>Nothing to start here yet</Trans>
                    </Empty>
                  </Match>
                  <Match when={true}>
                    <Show when={before().length}>
                      <h3>
                        <Trans>Recently used</Trans>
                      </h3>
                      <Before>
                        <For each={before()}>
                          {(e) => (
                            <button
                              type="button"
                              aria-label={e.name}
                              title={e.name}
                              onClick={() => look(e)}
                            >
                              <ActivitySign
                                kind={e.kind}
                                name={e.name}
                                icon={e.icon}
                                size={44}
                              />
                            </button>
                          )}
                        </For>
                      </Before>
                    </Show>
                    <Show when={ads().length}>
                      <h3>
                        <Trans>Ads</Trans>
                      </h3>
                      <Tiles
                        list={ads()}
                        open={look}
                        shown={(e) => seen(e, "shown")}
                      />
                    </Show>
                    <h3>
                      <Trans>Activities</Trans>
                    </h3>
                    <Tiles list={[...own(), ...apps()]} open={look} />
                    <For each={kinds()}>
                      {(row) => (
                        <>
                          <h3>{i18n()._(kindWord(row.kind)!)}</h3>
                          <Tiles list={row.list} open={look} />
                        </>
                      )}
                    </For>
                    <Show when={testing().length}>
                      <h3>
                        <Trans>In testing</Trans>
                      </h3>
                      <Tiles list={testing()} open={look} />
                    </Show>
                  </Match>
                </Switch>
              </Scroll>
            </>
          }
        >
          {(e) => (
            <Page
              entry={e()}
              back={props.card ? undefined : () => setOpen(undefined)}
              busy={busy()}
              error={error()}
              joins={joins(e())}
              start={
                props.channel ? (test) => void start(e(), test) : undefined
              }
              pressed={() => seen(e(), "pressed")}
              copied={() =>
                snackbar.show({ message: t`Link copied`, replaceActive: true })
              }
            />
          )}
        </Show>
      </Box>
    </Dialog>
  );
}

function Tiles(props: {
  list: Entry[];
  open: (e: Entry) => void;
  shown?: (e: Entry) => void;
}) {
  return (
    <Grid>
      <For each={props.list}>
        {(e) => (
          <Tile
            type="button"
            data-activity-tile={e.key}
            ref={(el) => {
              if (!props.shown) return;
              // counted once, when half of it was really on the screen
              const watch = new IntersectionObserver(
                (all) => {
                  if (!all.some((x) => x.isIntersecting)) return;
                  watch.disconnect();
                  props.shown!(e);
                },
                { threshold: 0.5 },
              );
              watch.observe(el);
              onCleanup(() => watch.disconnect());
            }}
            onClick={() => props.open(e)}
          >
            <Cover
              kind={e.kind}
              name={e.name}
              file={e.cover}
              icon={e.icon}
              colour={e.colour}
            />
            <Show when={e.ad}>
              <AdMark>
                <Trans>Ad</Trans>
              </AdMark>
            </Show>
            <About>
              <ActivitySign
                kind={e.kind}
                name={e.name}
                icon={e.icon}
                size={36}
              />
              <span>
                <Line look="name">{e.name}</Line>
                <Line look="quiet">
                  <Said dir={e.card || e.ad ? "auto" : undefined}>
                    {e.line}
                  </Said>
                </Line>
              </span>
            </About>
          </Tile>
        )}
      </For>
    </Grid>
  );
}

function Page(props: {
  entry: Entry;
  back?: () => void;
  busy: boolean;
  error?: string;
  joins: boolean;
  /** none: there is no room or chat to open it in */
  start?: (test: boolean) => void;
  pressed: () => void;
  copied: () => void;
}) {
  const { t, i18n } = useLingui();
  const file = useFile();
  const e = () => props.entry;
  const card = () => e().card;
  const outside = () => {
    const ad = e().ad;
    return ad?.kind === "outside" ? ad : undefined;
  };
  const preview = () => {
    const p = card()?.preview;
    const type = (p?.metadata as { type?: string } | undefined)?.type;
    return p && { src: file(p, type === "Video"), video: type === "Video" };
  };
  const outUrl = () => {
    const ad = outside();
    return ad && allowedLink(ad.url, [location.origin]);
  };
  return (
    <Scroll page>
      <Band style={{ background: plainColour(e().colour) }}>
        <Show when={props.back} fallback={<span />}>
          <SmallButton
            icon={document.dir === "rtl" ? "arrow-right" : "arrow-left"}
            label={t`Back`}
            onPress={() => props.back!()}
          />
        </Show>
        <Show when={card() && !card()!.test && !e().test}>
          <SmallButton
            icon="link"
            label={t`Copy link`}
            onPress={() =>
              void navigator.clipboard
                .writeText(anywhereLink(location.origin, card()!.app_id))
                .then(props.copied)
                .catch(() => undefined)
            }
          />
        </Show>
      </Band>
      <Sign>
        <ActivitySign
          kind={e().kind}
          name={e().name}
          icon={e().icon}
          size={72}
        />
      </Sign>
      <Show
        when={preview()?.src}
        fallback={
          <Show when={!e().own}>
            <Cover
              kind={e().kind}
              name={e().name}
              file={e().cover}
              icon={e().icon}
              colour={e().colour}
            />
          </Show>
        }
      >
        <Show
          when={preview()!.video}
          fallback={<Preview src={preview()!.src} alt="" />}
        >
          <Video src={preview()!.src} muted loop autoplay playsinline />
        </Show>
      </Show>
      <Title>{e().name}</Title>
      <Show when={card()?.developer}>
        <Quiet>
          <Trans>by {card()!.developer}</Trans>
          <Show when={e().test}>
            <TestMark>
              <Trans>Test</Trans>
            </TestMark>
          </Show>
        </Quiet>
      </Show>
      <Show when={e().ad}>
        {(ad) => (
          <Quiet>
            <Show
              when={ad().payer && ad().payer !== ad().advertiser}
              fallback={<Trans>Paid by {ad().advertiser}</Trans>}
            >
              <Trans>
                Paid by {ad().payer}, for {ad().advertiser}
              </Trans>
            </Show>
          </Quiet>
        )}
      </Show>
      <Show when={card()}>
        {(c) => (
          <Chips>
            <span title={t`How many can take part`}>
              <Icon name="users" size={16} aria-hidden="true" />
              {peopleWord(c().min_people, c().max_people)}
            </span>
            <For each={tagWords(c())}>{(w) => <span>{i18n()._(w)}</span>}</For>
          </Chips>
        )}
      </Show>
      <Text>{outside()?.text || outside()?.line || e().line}</Text>
      <Show when={e().own === "watch"}>
        <Quiet>
          <Trans>
            One video at the same moment for everyone in it. YouTube sees your
            internet address, as on its own site. Not end-to-end encrypted.
          </Trans>
        </Quiet>
      </Show>
      <Show when={card()?.purchases}>
        <Quiet>
          <Trans>There is something to buy in it</Trans>
        </Quiet>
      </Show>
      <Show when={props.error}>
        <Wrong role="alert">{props.error}</Wrong>
      </Show>
      <Switch>
        <Match when={outside()}>
          <Show when={outUrl()}>
            {(url) => (
              <Button
                variant="filled"
                size="lg"
                onPress={() => {
                  props.pressed();
                  window.open(url(), "_blank", "noopener,noreferrer");
                }}
              >
                <Trans>
                  View on {shopName(outside()!.shop, url().hostname)}
                </Trans>
              </Button>
            )}
          </Show>
        </Match>
        <Match when={props.start}>
          <Button
            variant="filled"
            size="lg"
            isDisabled={props.busy}
            onPress={() => props.start!(false)}
            data-activity="start"
          >
            <Show when={props.joins} fallback={<Trans>Start</Trans>}>
              <Trans>Join</Trans>
            </Show>
          </Button>
          <Show when={card()?.can_test && isBeside(card()!, true)}>
            <Button
              variant="outlined"
              size="lg"
              isDisabled={props.busy}
              onPress={() => props.start!(true)}
              data-activity="start-test"
            >
              <Trans>Start test version</Trans>
            </Button>
          </Show>
        </Match>
        <Match when={true}>
          <Quiet>
            <Trans>
              Open a chat or join a voice room where activities are switched on.
            </Trans>
          </Quiet>
        </Match>
      </Switch>
      <Show when={card()}>
        <Quiet>
          <Icon name="cloud" size={16} aria-hidden="true" />
          <Trans>Runs on the developer's server</Trans>
        </Quiet>
      </Show>
    </Scroll>
  );
}

/** The developer's own words, in whatever language: cut at their end, and
 * still at the side the app's language starts */
const Said = styled("span", {
  base: {
    display: "block",
    overflow: "hidden",
    textOverflow: "ellipsis",
    textAlign: "left",
    "[dir=rtl] &": { textAlign: "right" },
  },
});
const Box = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    height: "min(680px, 86dvh)",
    minWidth: 0,
    color: "var(--z-fg-primary)",
    "& h3": {
      margin: 0,
      marginBlockStart: "8px",
      fontSize: "14px",
      fontWeight: 600,
    },
  },
});
const Search = styled("label", {
  base: {
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    gap: "10px",
    height: "44px",
    margin: "16px",
    paddingInline: "12px",
    border: "1px solid var(--z-field-border)",
    borderRadius: "10px",
    background: "var(--z-field-bg)",
    _focusWithin: { boxShadow: "var(--z-field-focus-shadow)" },
    "& input": {
      flex: 1,
      minWidth: 0,
      border: "none",
      outline: "none",
      background: "transparent",
      color: "inherit",
      font: "inherit",
      fontSize: "15px",
      _phone: { fontSize: "16px" },
    },
  },
});
const Scroll = styled("div", {
  base: {
    flex: 1,
    minHeight: 0,
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    overflowY: "auto",
    paddingInline: "16px",
    paddingBlockEnd: "16px",
  },
  variants: { page: { true: { gap: "10px", "& > *": { flexShrink: 0 } } } },
});
const Empty = styled("div", {
  base: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "12px",
    fontSize: "14px",
    color: "var(--z-fg-secondary)",
  },
});
const Before = styled("div", {
  base: {
    flexShrink: 0,
    display: "flex",
    gap: "20px",
    "& button": {
      padding: 0,
      border: "none",
      borderRadius: "11px",
      background: "transparent",
      color: "inherit",
      font: "inherit",
      cursor: "pointer",
      _focusVisible: { outline: "2px solid var(--z-focus)" },
    },
  },
});
const Grid = styled("div", {
  base: {
    flexShrink: 0,
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: "12px",
  },
});
const Tile = styled("button", {
  base: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    minWidth: 0,
    padding: "6px 6px 8px",
    border: "1px solid var(--z-border-subtle)",
    borderRadius: "14px",
    background: "var(--z-bg-raised)",
    color: "inherit",
    font: "inherit",
    fontSize: "14px",
    textAlign: "start",
    cursor: "pointer",
    transition: "transform .1s ease, border-color .15s ease",
    _hover: { borderColor: "var(--z-field-border-hover)" },
    _active: { transform: "scale(0.985)" },
    _focusVisible: { outline: "2px solid var(--z-focus)" },
    _motionReduce: { transition: "none" },
  },
});
const About = styled("span", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    minWidth: 0,
    "& > span:last-child": {
      minWidth: 0,
      display: "flex",
      flexDirection: "column",
      gap: "2px",
    },
  },
});
const AdMark = styled("span", {
  base: {
    position: "absolute",
    top: "12px",
    insetInlineEnd: "12px",
    paddingInline: "7px",
    paddingBlock: "2px",
    borderRadius: "6px",
    background: "var(--z-bg-floating)",
    fontSize: "12px",
    fontWeight: 600,
  },
});
const Band = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-start",
    justifyContent: "space-between",
    height: "92px",
    marginInline: "-16px",
    padding: "8px",
    background: "var(--z-bg-raised)",
  },
});
const Sign = styled("div", {
  base: {
    alignSelf: "flex-start",
    marginBlockStart: "-50px",
    padding: "4px",
    marginInlineStart: "-4px",
    borderRadius: "22px",
    background: "var(--z-bg-modal)",
  },
});
const Preview = styled("img", {
  base: {
    width: "100%",
    maxHeight: "280px",
    objectFit: "cover",
    borderRadius: "10px",
  },
});
const Video = styled("video", {
  base: { width: "100%", maxHeight: "280px", borderRadius: "10px" },
});
const Title = styled("h2", {
  base: {
    margin: 0,
    fontSize: "20px",
    fontWeight: 700,
    overflowWrap: "anywhere",
  },
});
const Quiet = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    fontSize: "13px",
    lineHeight: "18px",
    color: "var(--z-fg-secondary)",
  },
});
const Chips = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "6px",
    "& > span": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      paddingInline: "8px",
      height: "24px",
      borderRadius: "7px",
      background: "var(--z-bg-raised)",
      fontSize: "13px",
      fontVariantNumeric: "tabular-nums",
    },
  },
});
const Text = styled("p", {
  base: {
    margin: 0,
    fontSize: "14px",
    lineHeight: "20px",
    whiteSpace: "pre-line",
    overflowWrap: "anywhere",
  },
});
const Wrong = styled("div", {
  base: { fontSize: "14px", color: "var(--z-danger)" },
});
