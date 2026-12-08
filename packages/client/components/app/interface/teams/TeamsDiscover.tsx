import {
  type JSX,
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createSignal,
  on,
  onCleanup,
  onMount,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { API } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import {
  type Listing,
  ListingCard,
  Meta,
  Pill,
  PrimaryButton,
} from "@revolt/app/interface/discover";
import { useClient } from "@revolt/client";
import {
  type Team,
  type TeamRequest,
  TEAM_LANGUAGES,
  TEAM_REGIONS,
  teamApi,
  teamFileUrl,
  teamLimits,
} from "@revolt/client/teams";
import { useNavigate } from "@revolt/routing";
import { Button } from "@revolt/ui";
import { TeamArt } from "@revolt/ui/components/features/profiles/TeamArt";
import { TeamAvatar } from "@revolt/ui/components/features/profiles/TeamAvatar";
import { TeamTag } from "@revolt/ui/components/features/profiles/TeamTag";
import { Icon } from "@revolt/ui/icons/Icon";

import { useTeamLabels } from "./labels";
import { Empty, Loading, Note, TeamProblem } from "./parts";

/** A team as a Discover card: logo, banner, games as tags, its members */
export function teamListing(team: Team): Listing {
  const file = (value: Team["logo"], tag: string) =>
    !value
      ? undefined
      : ((typeof value === "string"
          ? { _id: value, tag }
          : { tag, ...value }) as unknown as API.File);
  return {
    kind: "servers",
    id: team._id,
    name: team.name,
    description: team.recruiting.note || team.description,
    icon: file(team.logo, "icons"),
    // the banner is a paid look: it pauses below its level
    banner: teamLimits(team).banner ? file(team.banner, "banners") : undefined,
    verified: false,
    featured: false,
    tags: team.games,
    language: team.languages[0],
    count: team.member_count ?? 0,
  };
}

/** Highlighted teams (level 3) first, the rest as they came */
export function recruitingOrder(teams: Team[]) {
  return [
    ...teams.filter((team) => team.featured),
    ...teams.filter((team) => !team.featured),
  ];
}

/** Where the reader stands with a team on Discover */
export type TeamStanding = "member" | "applied" | "invited" | "none";

/**
 * Your own state with a team: Discover lists only `chat` for the teams you
 * are in (the server's rule), the captain is on the team itself, and your
 * pending requests say the rest
 */
export function teamStanding(
  team: Pick<Team, "_id" | "captain" | "chat">,
  me: string | undefined,
  requests: Pick<TeamRequest, "team" | "kind" | "status">[],
): TeamStanding {
  if (team.chat || (me && team.captain === me)) return "member";
  const pending = requests.filter(
    (request) => request.team === team._id && request.status === "Pending",
  );
  if (pending.some((request) => request.kind === "Invite")) return "invited";
  if (pending.some((request) => request.kind === "Application"))
    return "applied";
  return "none";
}

/**
 * Discover's Teams tab (proposal 0008): "Recruiting now", the teams open
 * for applications, filtered by game, region and language. The cards are
 * Discover's own; a card opens the team's page, where one applies.
 */
export function TeamsDiscover(props: {
  /** Discover's grid of cards */
  Grid: (props: {
    children: JSX.Element;
    style?: JSX.CSSProperties;
  }) => JSX.Element;
  /** Discover's results heading */
  Head: (props: { children: JSX.Element }) => JSX.Element;
  /** Discover's loading cards */
  Skeletons?: (props: { count: number }) => JSX.Element;
  /** Discover's empty box */
  EmptyBox?: (props: { children: JSX.Element }) => JSX.Element;
  /** Discover's section heading (Hand-picked) */
  Section?: (props: {
    icon: "seal-check";
    title: JSX.Element;
    children: JSX.Element;
  }) => JSX.Element;
  /** Discover's top (the servers tab's title over the sky) */
  Hero?: (props: { lit: number; children: JSX.Element }) => JSX.Element;
  /** The game typed in Discover's search at the top, in place of our field */
  query?: () => string;
}) {
  const { t } = useLingui();
  const client = useClient();
  const navigate = useNavigate();
  const labels = useTeamLabels();

  const [ownGame, setGame] = createSignal("");
  const game = () => (props.query ? props.query() : ownGame());
  const [region, setRegion] = createSignal("");
  const [language, setLanguage] = createSignal("");
  const [teams, setTeams] = createSignal<Team[]>();
  const [next, setNext] = createSignal<string>();
  const [loadingMore, setLoadingMore] = createSignal(false);
  const [error, setError] = createSignal<unknown>();

  let latest = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const filters = () => ({
    game: game().trim() || undefined,
    region: region() || undefined,
    language: language() || undefined,
  });

  async function load(after?: string) {
    const ask = ++latest;
    if (after) setLoadingMore(true);
    try {
      const page = await teamApi(client()).discover({ ...filters(), after });
      if (ask !== latest) return;
      setTeams(
        after
          ? [...(teams() ?? []), ...page.teams]
          : recruitingOrder(page.teams),
      );
      setNext(page.next);
      setError(undefined);
    } catch (err) {
      if (ask === latest) {
        setError(err);
        setTeams((current) => current ?? []);
      }
    } finally {
      setLoadingMore(false);
    }
  }

  // the game is typed: ask after a pause; the lists ask at once
  createEffect(
    on([region, language], () => {
      clearTimeout(timer);
      void load();
    }),
  );
  createEffect(
    on(
      game,
      () => {
        clearTimeout(timer);
        timer = setTimeout(() => void load(), 350);
      },
      { defer: true },
    ),
  );

  // your invites and applications, so a card shows where you stand
  const [mine, setMine] = createSignal<TeamRequest[]>([]);
  onMount(() =>
    teamApi(client())
      .myRequests()
      .then(setMine)
      .catch(() => undefined),
  );
  const standing = (team: Team) =>
    teamStanding(team, client().user?.id, mine());

  const open = (team: Team) => navigate(`/team/${team._id}`);
  // two or more featured teams get their own strip; a single one stays in
  // the wall, first, with its Featured mark (no lonely card in a row)
  const featured = () => (teams() ?? []).filter((team) => team.featured);
  const strip = () => featured().length >= 2;
  const others = () =>
    strip()
      ? (teams() ?? []).filter((team) => !team.featured)
      : (teams() ?? []);
  const card = (team: Team) => (
    <TeamCard team={team} standing={standing(team)} onOpen={() => open(team)} />
  );

  return (
    <>
      <Show
        when={props.Hero}
        fallback={
          <props.Head>
            <div>
              <h2 tabIndex={-1} data-view-heading>
                <Trans>Recruiting now</Trans>
              </h2>
              <Note>
                <Trans>Teams looking for players. Open one to apply.</Trans>
              </Note>
            </div>
          </props.Head>
        }
      >
        {props.Hero!({
          lit: teams()?.length ?? 0,
          children: (
            <>
              <h1 tabIndex={-1} data-view-heading>
                <Trans>
                  Teams looking for <em>players</em>
                </Trans>
              </h1>
              <p>
                <Trans>Open a team to apply, or start your own.</Trans>
              </p>
            </>
          ),
        })}
      </Show>

      <Filters
        role="search"
        aria-label={t`Filter teams`}
        data-no-game={props.query ? "" : undefined}
      >
        <Show when={!props.query}>
          <label>
            <Icon name="magnifying-glass" size={16} />
            <input
              type="search"
              aria-label={t`Game`}
              value={game()}
              placeholder={t`Game`}
              maxLength={48}
              onInput={(event) => setGame(event.currentTarget.value)}
              data-testid="discover-team-game"
            />
          </label>
        </Show>
        {/* one filter for region and language (owner, 2026-12-08: the
            two selects "as one filter"), in the box of "My teams" */}
        <TeamFilter
          region={region()}
          language={language()}
          onRegion={setRegion}
          onLanguage={setLanguage}
        />
        <Button
          size="xl"
          variant="tonal"
          data-testid="discover-my-teams"
          onPress={() => navigate("/teams")}
        >
          <Icon name="users-three" size={16} />
          <Trans>My teams</Trans>
        </Button>
      </Filters>

      <Switch>
        <Match when={error() && !teams()?.length}>
          <TeamProblem error={error()} />
        </Match>
        <Match when={!teams()}>
          <Show when={props.Skeletons} fallback={<Loading />}>
            <props.Grid style={WALL}>
              {props.Skeletons!({ count: 8 })}
            </props.Grid>
          </Show>
        </Match>
        <Match when={!teams()!.length}>
          <EmptyResults
            Box={props.EmptyBox}
            filtered={!!(game() || region() || language())}
            onCreate={() => navigate("/teams/new")}
          />
        </Match>
        <Match when>
          <Show when={strip()}>
            <Featured Section={props.Section}>
              <Strip data-testid="discover-teams-strip">
                <For each={featured()}>{card}</For>
              </Strip>
            </Featured>
          </Show>
          <Show when={others().length}>
            <props.Grid style={WALL}>
              <For each={others()}>{card}</For>
            </props.Grid>
          </Show>
          <Show when={next()}>
            <MoreRow>
              <Button
                size="sm"
                variant="tonal"
                isDisabled={loadingMore()}
                onPress={() => void load(next())}
              >
                <Trans>Load more</Trans>
              </Button>
            </MoreRow>
          </Show>
        </Match>
      </Switch>
    </>
  );
}

/** Level 3 teams, under Discover's own section heading */
function Featured(props: {
  Section?: (props: {
    icon: "seal-check";
    title: JSX.Element;
    children: JSX.Element;
  }) => JSX.Element;
  children: JSX.Element;
}) {
  return (
    <Show
      when={props.Section}
      fallback={
        <div data-testid="discover-teams-featured">{props.children}</div>
      }
    >
      <div data-testid="discover-teams-featured">
        {props.Section!({
          icon: "seal-check",
          title: <Trans>Featured teams</Trans>,
          children: props.children,
        })}
      </div>
    </Show>
  );
}

/** Nothing recruits (or matches): Discover's empty box, and a way on */
function EmptyResults(props: {
  Box?: (props: { children: JSX.Element }) => JSX.Element;
  filtered: boolean;
  onCreate: () => void;
}) {
  const words = () => (
    <Show
      when={props.filtered}
      fallback={<Trans>No team is recruiting right now.</Trans>}
    >
      <Trans>No team matches these filters.</Trans>
    </Show>
  );
  return (
    <Show
      when={props.Box}
      fallback={<Empty testId="discover-teams-empty">{words()}</Empty>}
    >
      <div data-testid="discover-teams-empty">
        {props.Box!({
          children: (
            <>
              <Icon name="users-three" size={32} />
              <strong>{words()}</strong>
              <span>
                <Trans>
                  Start your own team: it is free, and you can recruit players
                  here.
                </Trans>
              </span>
              <Button size="sm" variant="tonal" onPress={props.onCreate}>
                <Trans>Create a team</Trans>
              </Button>
            </>
          ),
        })}
      </div>
    </Show>
  );
}

/**
 * A team on Discover, as the server and bot cards: its banner (or one drawn
 * from its colour), its logo (or monogram) over the edge, the name and tag,
 * region and languages, its games, its members, and Recruiting
 */
export function TeamCard(props: {
  team: Team;
  standing: TeamStanding;
  onOpen: () => void;
}) {
  const client = useClient();
  const labels = useTeamLabels();
  const limits = () => teamLimits(props.team);
  const media = () => client().configuration?.features.autumn.url;
  return (
    <ListingCard
      listing={teamListing(props.team)}
      testId={props.team.featured ? "discover-team-featured" : undefined}
      highlight={!!props.team.featured}
      onOpen={props.onOpen}
      art={
        <TeamArt
          team={props.team}
          colourAllowed={limits().tag_colour}
          banner={
            limits().banner
              ? teamFileUrl(media(), props.team.banner, "banners")
              : undefined
          }
        />
      }
      icon={
        <TeamAvatar
          team={props.team}
          size={52}
          colourAllowed={limits().tag_colour}
          url={teamFileUrl(media(), props.team.logo, "icons")}
        />
      }
      afterName={
        <Show when={limits().tag && props.team.tag}>
          <TeamTag
            team={{
              ...props.team,
              tag_colour: limits().tag_colour ? props.team.tag_colour : null,
              tag_badge: limits().badge ? props.team.tag_badge : null,
            }}
            inert
          />
        </Show>
      }
      meta={
        <Show
          when={
            (props.team.region && props.team.region !== "All") ||
            props.team.languages.length
          }
        >
          <Meta data-meta>
            <Show when={props.team.region && props.team.region !== "All"}>
              <span>
                <Icon name="globe" size={14} />
                {labels.region(props.team.region)}
              </span>
            </Show>
            <Show when={props.team.languages.length}>
              <span>
                <Icon name="translate" size={14} />
                {props.team.languages
                  .slice(0, 3)
                  .map(labels.language)
                  .join(" · ")}
              </span>
            </Show>
          </Meta>
        </Show>
      }
      marks={
        <>
          <Show when={props.team.featured}>
            <Pill data-tone="paid" data-testid="team-card-featured">
              <Icon name="seal-check" size={12} />
              <Trans>Featured</Trans>
            </Pill>
          </Show>
          <Show when={props.team.recruiting.open}>
            <Pill data-testid="team-card-recruiting">
              <Icon name="megaphone" size={12} />
              <Trans>Recruiting</Trans>
            </Pill>
          </Show>
        </>
      }
      action={
        <PrimaryButton
          type="button"
          data-variant="secondary"
          data-standing={props.standing}
          onClick={(event) => {
            event.stopPropagation();
            props.onOpen();
          }}
        >
          <Switch fallback={<Trans>Apply to join</Trans>}>
            <Match when={props.standing === "member"}>
              {/* as on the tag card: you go to it */}
              <Trans>View team</Trans>
            </Match>
            <Match when={props.standing === "invited"}>
              <Trans>Join</Trans>
            </Match>
            <Match when={props.standing === "applied"}>
              <Trans>Application sent</Trans>
            </Match>
          </Switch>
        </PrimaryButton>
      }
    />
  );
}

/**
 * Region and language behind one button: the button says what is chosen,
 * the menu has the two lists side by side, each with its "any" first
 */
function TeamFilter(props: {
  region: string;
  language: string;
  onRegion: (value: string) => void;
  onLanguage: (value: string) => void;
}) {
  const { t } = useLingui();
  const labels = useTeamLabels();
  const [open, setOpen] = createSignal(false);
  let root!: HTMLDivElement;

  const away = (event: PointerEvent) => {
    if (!root.contains(event.target as Node)) setOpen(false);
  };
  const escape = (event: KeyboardEvent) => {
    if (event.key === "Escape" && open()) {
      setOpen(false);
      root.querySelector<HTMLButtonElement>("button")?.focus();
    }
  };
  document.addEventListener("pointerdown", away);
  document.addEventListener("keydown", escape);
  onCleanup(() => {
    document.removeEventListener("pointerdown", away);
    document.removeEventListener("keydown", escape);
  });

  const summary = () => {
    const parts = [
      props.region ? labels.region(props.region) : t`Any region`,
      props.language ? labels.language(props.language) : t`Any language`,
    ];
    return parts.join(" · ");
  };
  const chosen = () => !!(props.region || props.language);

  return (
    <FilterRoot ref={root}>
      <Button
        size="xl"
        variant="tonal"
        data-testid="discover-team-filters"
        data-chosen={chosen() ? "" : undefined}
        aria-haspopup="dialog"
        aria-expanded={open()}
        aria-label={`${t`Filters`}: ${summary()}`}
        onPress={() => setOpen(!open())}
      >
        <Icon name="funnel" size={16} />
        <span data-summary dir="auto">
          {summary()}
        </span>
        <Icon name="caret-down" size={16} />
      </Button>
      <Show when={open()}>
        <FilterSheet role="dialog" aria-label={t`Filters`}>
          <div>
            <h4>{t`Region`}</h4>
            <For each={["", ...TEAM_REGIONS.filter((v) => v !== "All")]}>
              {(value) => (
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={props.region === value}
                  data-testid={`team-filter-region-${value || "any"}`}
                  onClick={() => props.onRegion(value)}
                >
                  <span>{value ? labels.region(value) : t`Any region`}</span>
                  <Show when={props.region === value}>
                    <Icon name="check" size={16} />
                  </Show>
                </button>
              )}
            </For>
          </div>
          <div>
            <h4>{t`Language`}</h4>
            <For each={["", ...TEAM_LANGUAGES]}>
              {(code) => (
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={props.language === code}
                  data-testid={`team-filter-language-${code || "any"}`}
                  onClick={() => props.onLanguage(code)}
                >
                  <span>{code ? labels.language(code) : t`Any language`}</span>
                  <Show when={props.language === code}>
                    <Icon name="check" size={16} />
                  </Show>
                </button>
              )}
            </For>
          </div>
          <Show when={chosen()}>
            <footer>
              <button
                type="button"
                data-testid="team-filter-clear"
                onClick={() => {
                  props.onRegion("");
                  props.onLanguage("");
                }}
              >
                {t`Clear filters`}
              </button>
            </footer>
          </Show>
        </FilterSheet>
      </Show>
    </FilterRoot>
  );
}

const FilterRoot = styled("div", {
  base: {
    position: "relative",
    minWidth: 0,
    "& > button": {
      width: "100%",
      justifyContent: "flex-start",
      gap: "8px",
      paddingInline: "14px 12px",
    },
    "& [data-summary]": {
      flex: 1,
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      textAlign: "start",
      fontWeight: 500,
      color: "var(--z-fg-secondary)",
    },
    "& > button[data-chosen] [data-summary]": { color: "var(--z-fg-primary)" },
  },
});

/** The menu: two lists side by side on the popover sheet */
const FilterSheet = styled("div", {
  base: {
    position: "absolute",
    zIndex: 20,
    insetBlockStart: "calc(100% + 6px)",
    insetInlineStart: 0,
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(180px, 1fr))",
    gap: "4px 12px",
    padding: "8px",
    borderRadius: "var(--z-shape-menu, 12px)",
    border: "1px solid var(--z-popover-border)",
    background: "var(--z-float-sheen, none), var(--z-popover-bg)",
    boxShadow: "var(--z-popover-lift)",
    "& > div": {
      display: "flex",
      flexDirection: "column",
      gap: "2px",
      maxHeight: "320px",
      overflowY: "auto",
    },
    "& h4": {
      margin: 0,
      padding: "6px 10px 4px",
      fontSize: "12px",
      fontWeight: 600,
      color: "var(--z-float-label, var(--z-fg-muted))",
    },
    "& div > button": {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "8px",
      minHeight: "34px",
      paddingInline: "10px",
      border: "none",
      borderRadius: "var(--z-shape-row, 8px)",
      background: "transparent",
      color: "var(--z-fg-primary)",
      font: "inherit",
      fontSize: "14px",
      textAlign: "start",
      cursor: "pointer",
      "--z-icon-color": "var(--z-icon-active)",
      _hover: { background: "var(--z-float-hover)" },
      "&[aria-checked=true]": { fontWeight: 600 },
      _focusVisible: {
        outline: "2px solid var(--z-focus)",
        outlineOffset: "-2px",
      },
    },
    "& footer": {
      gridColumn: "1 / -1",
      display: "flex",
      justifyContent: "flex-end",
      paddingTop: "6px",
      borderTop: "1px solid var(--z-float-divider)",
    },
    "& footer button": {
      border: "none",
      background: "none",
      padding: "6px 10px",
      borderRadius: "var(--z-shape-row, 8px)",
      color: "var(--z-accent-text)",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 600,
      cursor: "pointer",
      _hover: { background: "var(--z-float-hover)" },
    },
    _phone: {
      insetInlineEnd: 0,
      gridTemplateColumns: "minmax(0, 1fr)",
    },
  },
});

/** Cards as tall as their content (the tallest in a row sets the row) */
const WALL = { "--card-h": "0px" } as JSX.CSSProperties;

/** Every control 44 px, bottoms in line (tournaments-layout.md §1) */
const Filters = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 2fr) minmax(0, 1fr) auto",
    // the game is searched at the top of Discover: two selects and the
    // button at the end
    "&[data-no-game]": {
      gridTemplateColumns: "minmax(0, 320px) 1fr auto",
      "& > :last-child": { gridColumn: "3" },
    },
    gap: "8px",
    alignItems: "end",
    marginBlockEnd: "8px",
    // the game search, as on Discover › Tournaments: the border is inside
    // the 44 px, so it lines up with the selects and the button
    "& > label": {
      boxSizing: "border-box",
      display: "flex",
      alignItems: "center",
      gap: "8px",
      minWidth: 0,
      height: "var(--z-control-xl, 44px)",
      paddingInline: "12px",
      borderRadius: "var(--z-shape-field, var(--z-radius))",
      border: "1px solid var(--z-border-strong)",
      background: "var(--z-bg-input)",
      "--z-icon-color": "var(--z-fg-muted)",
      _focusWithin: { outline: "2px solid var(--z-focus)" },
    },
    "& > label input": {
      flex: 1,
      minWidth: 0,
      height: "100%",
      padding: 0,
      border: "none",
      outline: "none",
      background: "transparent",
      color: "var(--z-fg-primary)",
      font: "inherit",
      fontSize: "14px",
    },
    _phone: { gridTemplateColumns: "minmax(0, 1fr)" },
  },
});

/** Two or more featured teams: one row that scrolls sideways */
const Strip = styled("div", {
  base: {
    display: "grid",
    gridAutoFlow: "column",
    gridAutoColumns: "minmax(260px, calc((100% - 24px) / 4))",
    gap: "8px",
    overflowX: "auto",
    overscrollBehaviorX: "contain",
    scrollSnapType: "x mandatory",
    paddingBlockEnd: "4px",
    "--card-h": "0px",
    "& > article": { scrollSnapAlign: "start" },
    _phone: { gridAutoColumns: "minmax(0, 85%)" },
  },
});

const MoreRow = styled("div", {
  base: {
    display: "flex",
    justifyContent: "center",
    paddingBlock: "16px",
  },
});
