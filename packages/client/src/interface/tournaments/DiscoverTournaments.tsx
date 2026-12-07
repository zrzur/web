import { For, Show, createEffect, createSignal, on, onCleanup } from "solid-js";

import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { Button, FloatingSelect, MenuItem } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { CommentaryBadge } from "./Commentary";
import { Cards, Empty, Skeleton, TournamentCard } from "./TournamentList";
import { useTournamentLabels } from "./labels";
import { TournamentError } from "./parts";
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
export function DiscoverTournaments() {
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
    <CardWrap>
      <TournamentCard
        tournament={item}
        href={href(item)}
        serverName={item.server_name}
      />
      <CommentaryBadge tournament={item} compact />
    </CardWrap>
  );

  return (
    <Wrap data-testid="discover-tournaments">
      <header>
        <h1 tabIndex={-1} data-view-heading>
          <Trans>Tournaments</Trans>
        </h1>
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

      <Filters role="search">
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
      </Filters>

      <Show when={error()}>
        <Empty role="alert" data-testid="discover-error">
          <TournamentError error={error()} />
          <Button size="sm" variant="tonal" onPress={() => void load()}>
            <Trans>Try again</Trans>
          </Button>
        </Empty>
      </Show>

      <Show when={!error()}>
        <Show
          when={!loading() || items().length}
          fallback={
            <Cards aria-busy="true">
              <Skeleton />
              <Skeleton />
              <Skeleton />
            </Cards>
          }
        >
          <Show
            when={items().length}
            fallback={
              <Empty data-testid="discover-empty">
                <Icon name="trophy" size={24} />
                <strong>
                  {filtered()
                    ? t`No tournament matches these filters.`
                    : t`No public tournaments right now.`}
                </strong>
                <Show when={filtered()}>
                  <Button
                    size="sm"
                    variant="tonal"
                    onPress={() => {
                      setTyped("");
                      setGame("");
                      setRegion("");
                      setStatus("");
                    }}
                  >
                    <Trans>Clear filters</Trans>
                  </Button>
                </Show>
              </Empty>
            }
          >
            <Show when={featured().length}>
              <h2>
                <Icon name="star" size={16} />
                <Trans>Featured</Trans>
              </h2>
              <Cards data-testid="discover-featured">
                <For each={featured()}>{card}</For>
              </Cards>
              <Show when={rest().length}>
                <h2>
                  <Trans>All tournaments</Trans>
                </h2>
              </Show>
            </Show>
            <Cards data-testid="discover-list">
              <For each={rest()}>{card}</For>
            </Cards>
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
    paddingBlock: "16px 32px",
    "& h1": {
      margin: 0,
      fontSize: "24px",
      fontWeight: 700,
      _phone: { fontSize: "20px" },
    },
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
    "& label": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      flex: "1 1 220px",
      minWidth: 0,
      minHeight: "var(--z-control-lg, 40px)",
      paddingInline: "12px",
      borderRadius: "var(--z-shape-field, var(--z-radius))",
      border: "1px solid var(--z-field-border, var(--z-border-strong))",
      background: "var(--z-field-bg, var(--z-bg-input))",
      "--z-icon-color": "var(--z-fg-muted)",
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

const CardWrap = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    minWidth: 0,
    "& > [data-testid=commentary-badge]": { alignSelf: "flex-start" },
  },
});

const More = styled("div", {
  base: { display: "flex", justifyContent: "center" },
});
