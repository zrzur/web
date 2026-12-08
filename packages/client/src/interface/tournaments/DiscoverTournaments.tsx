import { For, Show, createEffect, createSignal, on, onCleanup } from "solid-js";

import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

// the module itself: the discover index pulls in the whole Discover app
import { Hero } from "@revolt/app/interface/discover/Hero";
import { useClient } from "@revolt/client";
import { Button, FloatingSelect, MenuItem } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { DiscoverCard } from "./DiscoverCard";
import { useTournamentLabels } from "./labels";
import { EmptyState, SelectHeight, TournamentError } from "./parts";
import {
  type DiscoverSummary,
  type Tournament,
  type TournamentRegion,
  type TournamentStatus,
  REGIONS,
  stampMs,
  tournamentApi,
  tournamentHref,
} from "./tournamentApi";

/** Statuses Discover can filter by ("" is everything not over) */
const STATUSES = [
  "",
  "Registration",
  "CheckIn",
  "Running",
  "Finished",
] as const;

/** One page of Discover tournaments (the server sends up to 50) */
const PAGE = 50;

/**
 * The cursor for a server that sends no `next`: the card latest in start
 * order. Featured cards lead a page, so the last card shown is not it.
 */
export function lastByStart(items: Tournament[]): string | undefined {
  let last: Tournament | undefined;
  for (const item of items)
    if (
      !last ||
      stampMs(item.starts_at) > stampMs(last.starts_at) ||
      (stampMs(item.starts_at) === stampMs(last.starts_at) &&
        item._id > last._id)
    )
      last = item;
  return last?._id;
}

/**
 * Discover → Tournaments: public tournaments of every server, featured
 * ones first, with a line saying how many start today, take sign-ups and
 * are being played right now. Filters: game, region and status.
 */
export function DiscoverTournaments(
  props: {
    /** The game typed in Discover's search at the top, in place of our field */
    query?: () => string;
    /** Empty Discover's search too, when the filters are cleared */
    onClearQuery?: () => void;
  } = {},
) {
  const { t } = useLingui();
  const client = useClient();
  const labels = useTournamentLabels();
  const api = () => tournamentApi(client());

  const [game, setGame] = createSignal("");
  const [typed, setTyped] = createSignal("");
  const [region, setRegion] = createSignal<TournamentRegion | "">("");
  const [status, setStatus] = createSignal<TournamentStatus | "">("");
  const [items, setItems] = createSignal<Tournament[]>([]);
  const [loading, setLoading] = createSignal(true);
  /** The cursor of the next page; none on the last one */
  const [more, setMore] = createSignal<string>();
  const [error, setError] = createSignal<unknown>();
  const [summary, setSummary] = createSignal<DiscoverSummary>();

  // the game is typed: ask once the typing pauses
  let wait: ReturnType<typeof setTimeout> | undefined;
  const onType = (value: string) => {
    setTyped(value);
    clearTimeout(wait);
    wait = setTimeout(() => setGame(value.trim()), 350);
  };
  onCleanup(() => clearTimeout(wait));
  createEffect(
    on(
      () => props.query?.(),
      (value) => {
        if (value !== undefined) onType(value);
      },
      { defer: true },
    ),
  );

  let token = 0;
  async function load(after?: string) {
    const mine = ++token;
    setLoading(true);
    setError(undefined);
    try {
      const page = await api().discover({
        game: game() || undefined,
        region: region() || undefined,
        status: status() || undefined,
        after,
      });
      if (mine !== token) return;
      setItems((now) => {
        if (!after) return page.items;
        const seen = new Set(now.map((item) => item._id));
        return [...now, ...page.items.filter((item) => !seen.has(item._id))];
      });
      setMore(
        page.next ??
          (page.items.length >= PAGE ? lastByStart(page.items) : undefined),
      );
    } catch (err) {
      if (mine === token) setError(err);
    } finally {
      if (mine === token) setLoading(false);
    }
  }

  createEffect(on([game, region, status], () => void load()));

  void api()
    .discoverSummary()
    .then(setSummary)
    .catch(() => undefined);

  const href = (item: Tournament) =>
    tournamentHref(client(), item.server, item._id);
  const filtered = () => !!(game() || region() || status());
  const featured = () => items().filter((item) => item.featured);
  const rest = () => items().filter((item) => !item.featured);

  const card = (item: Tournament) => (
    <DiscoverCard
      tournament={item}
      href={href(item)}
      serverName={item.server_name}
    />
  );

  return (
    <Wrap data-testid="discover-tournaments">
      {/* the servers tab's header: the sky, the title on its lower part */}
      <Hero lit={summary()?.live_now ?? 0}>
        <h1 tabIndex={-1} data-view-heading>
          <Trans>
            Find your next <em>tournament</em>
          </Trans>
        </h1>
        <p>
          <Trans>Public tournaments of every server on Zrzur.</Trans>
        </p>
      </Hero>
      <header>
        <Show when={summary()}>
          {(line) => (
            <Summary data-testid="discover-summary">
              <span>
                <Icon name="calendar" size={16} />
                {t`${plural(line().starting_today, { one: "# starts today", other: "# start today" })}`}
              </span>
              <span>
                <Icon name="user-plus" size={16} />
                {t`${plural(line().open_registration, { one: "# open for sign-up", other: "# open for sign-up" })}`}
              </span>
              <span data-live={line().live_now > 0 ? "" : undefined}>
                <Icon name="waveform" size={16} />
                {t`${plural(line().live_now, { one: "# live now", other: "# live now" })}`}
              </span>
            </Summary>
          )}
        </Show>
      </header>

      <Filters role="search" data-no-game={props.query ? "" : undefined}>
        <Show when={!props.query}>
          <label>
            <Icon name="magnifying-glass" size={16} />
            <input
              type="text"
              enterkeyhint="search"
              autocomplete="off"
              value={typed()}
              maxLength={48}
              placeholder={t`Game`}
              aria-label={t`Search by game`}
              data-testid="discover-game"
              onInput={(event) => onType(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                clearTimeout(wait);
                setGame(typed().trim());
              }}
            />
          </label>
        </Show>
        <SelectHeight>
          <FloatingSelect
            aria-label={t`Region`}
            value={region()}
            data-testid="discover-region"
            onChange={(event) =>
              setRegion(event.currentTarget.value as TournamentRegion | "")
            }
          >
            <MenuItem value="">{t`Every region`}</MenuItem>
            <For each={REGIONS.filter((value) => value !== "All")}>
              {(value) => (
                <MenuItem value={value}>{labels.region(value)}</MenuItem>
              )}
            </For>
          </FloatingSelect>
        </SelectHeight>
        <SelectHeight>
          <FloatingSelect
            aria-label={t`Status`}
            value={status()}
            data-testid="discover-status"
            onChange={(event) =>
              setStatus(event.currentTarget.value as TournamentStatus | "")
            }
          >
            <For each={STATUSES}>
              {(value) => (
                <MenuItem value={value}>
                  {value ? labels.status(value) : t`Not over yet`}
                </MenuItem>
              )}
            </For>
          </FloatingSelect>
        </SelectHeight>
      </Filters>

      <Show when={error()}>
        <EmptyState
          role="alert"
          data-testid="discover-error"
          icon="warning"
          title={t`Tournaments couldn't be loaded`}
        >
          <TournamentError error={error()} />
          <Button size="sm" variant="tonal" onPress={() => void load()}>
            <Trans>Try again</Trans>
          </Button>
        </EmptyState>
      </Show>

      <Show when={!error()}>
        <Show
          when={!loading() || items().length}
          fallback={
            <Wall aria-busy="true">
              <For each={[0, 1, 2, 3, 4, 5, 6, 7]}>
                {() => <Skeleton data-skeleton aria-hidden="true" />}
              </For>
            </Wall>
          }
        >
          <Show
            when={items().length}
            fallback={
              <EmptyState
                data-testid="discover-empty"
                icon="trophy"
                title={
                  filtered()
                    ? t`No tournament matches these filters.`
                    : t`No public tournaments right now.`
                }
                hint={
                  filtered()
                    ? undefined
                    : t`Public tournaments of every server show here.`
                }
              >
                <Show when={filtered()}>
                  <Button
                    size="sm"
                    variant="tonal"
                    onPress={() => {
                      setTyped("");
                      setGame("");
                      props.onClearQuery?.();
                      setRegion("");
                      setStatus("");
                    }}
                  >
                    <Trans>Clear filters</Trans>
                  </Button>
                </Show>
              </EmptyState>
            }
          >
            <Show when={featured().length}>
              <h2>
                <Icon name="star" size={16} />
                {t({ message: "Featured", context: "discover: featured row" })}
              </h2>
              <Wall data-testid="discover-featured">
                <For each={featured()}>{card}</For>
              </Wall>
              <Show when={rest().length}>
                <h2>
                  <Trans>All tournaments</Trans>
                </h2>
              </Show>
            </Show>
            <Wall data-testid="discover-list">
              <For each={rest()}>{card}</For>
            </Wall>
            <Show when={more()}>
              <More>
                <Button
                  size="sm"
                  variant="tonal"
                  isDisabled={loading()}
                  onPress={() => void load(more())}
                  data-testid="discover-more"
                >
                  <Trans>Show more</Trans>
                </Button>
              </More>
            </Show>
          </Show>
        </Show>
      </Show>
    </Wrap>
  );
}

const Wrap = styled("section", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "16px",
    paddingBlock: "0 32px",
    "& h2": {
      display: "flex",
      alignItems: "center",
      gap: "6px",
      margin: 0,
      fontSize: "15px",
      fontWeight: 700,
      "--z-icon-color": "var(--z-fg-secondary)",
    },
    "& header": {
      display: "flex",
      flexDirection: "column",
      gap: "8px",
    },
  },
});

const Summary = styled("p", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "8px 16px",
    margin: 0,
    fontSize: "13px",
    color: "var(--z-fg-secondary)",
    fontVariantNumeric: "tabular-nums",
    "--z-icon-color": "var(--z-fg-muted)",
    "& span": { display: "inline-flex", alignItems: "center", gap: "6px" },
    "& [data-live]": {
      color: "var(--z-fg-primary)",
      fontWeight: 600,
      "--z-icon-color": "var(--z-danger)",
    },
  },
});

const Filters = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "8px",
    // on Discover's page the fields take the raised colour of the teams
    // filter and "My teams" (owner, 2026-12-08: the field colour sat darker
    // than the page and the two selects nearly vanished); Discover only
    "--z-field-bg": "var(--z-btn-tonal-bg, var(--z-btn-surface-bg))",
    "--z-field-border":
      "var(--z-btn-tonal-border, var(--z-btn-surface-border))",
    "& button[aria-haspopup]:hover": {
      background: "var(--z-btn-tonal-hover, var(--z-btn-surface-hover))",
    },
    // one toolbar row: the search takes the room, the two selects share
    // the rest (the select's own box is 100 % wide, so it needs a basis)
    "& > div > div": { flex: "1 1 180px", width: "auto", minWidth: 0 },
    // the game is searched at the top of Discover: the two selects alone
    "&[data-no-game] > div > div": { flex: "0 1 220px" },
    "& > label": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      flex: "2 1 260px",
      minWidth: 0,
      paddingInline: "14px",
      borderRadius: "var(--z-shape-field, var(--z-radius))",
      border: "1px solid var(--z-field-border, var(--z-border-strong))",
      background: "var(--z-field-bg, var(--z-bg-input))",
      "--z-icon-color": "var(--z-fg-muted)",
      minHeight: "var(--z-control-xl, 44px)",
      transition:
        "border-color var(--z-motion-fast, 120ms) var(--z-ease-standard, ease)",
      _focusWithin: {
        borderColor: "var(--z-accent)",
        boxShadow: "var(--z-field-focus-shadow, none)",
        "--z-icon-color": "var(--z-accent-text, var(--z-accent))",
      },
    },
    "& input": {
      flex: 1,
      minWidth: 0,
      border: "none",
      outline: "none",
      background: "transparent",
      color: "var(--z-fg-primary)",
      font: "inherit",
      fontSize: "14px",
    },
  },
});

/** Discover's wall (Discover.tsx `Rows`): 4, 3, 2, 1 columns, one card size */
const Wall = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
    "@media (min-width: 900px) and (max-width: 1099px)": {
      gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
    },
    "@media (min-width: 601px) and (max-width: 899px)": {
      gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    },
    // rows as tall as their tallest card; every card in a row stretches to
    // it and pins its footer, so there is no dead space and no fixed height
    gridAutoRows: "auto",
    alignItems: "stretch",
    gap: "8px",
    _phone: { gridTemplateColumns: "minmax(0, 1fr)" },
  },
});

/** Discover's card skeleton: the banner, then a quiet body */
const Skeleton = styled("div", {
  base: {
    // about a card with one tag row
    height: "264px",
    minHeight: "220px",
    borderRadius: "var(--z-shape-card)",
    border: "1px solid var(--dz-edge, var(--z-border-subtle))",
    background:
      "linear-gradient(var(--dz-glass-hover, var(--z-bg-raised)) 100px, var(--z-card-bg) 100px)",
  },
});

const More = styled("div", {
  base: { display: "flex", justifyContent: "center" },
});
