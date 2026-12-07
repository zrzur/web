import { type JSX, For, Show, createSignal } from "solid-js";

import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useNavigate } from "@revolt/routing";
import { Icon } from "@revolt/ui/icons/Icon";

import { CommentaryBadge } from "./Commentary";
import { GameArt, gameBanner, gameName } from "./GameArt";
import { useTournamentLabels } from "./labels";
import { StatusChip } from "./parts";
import type { Tournament } from "./tournamentApi";

/**
 * A tournament on Discover's wall, made as Discover's listing card
 * (`discover/Cards.tsx`, layout spec §9): the game's cover as the banner,
 * the game's art in the ring over its edge, the name, the server, the facts
 * as meta, tags, and a last row with the places and live commentary.
 */
export function DiscoverCard(props: {
  tournament: Tournament;
  href: string;
  serverName?: string;
}) {
  const { t } = useLingui();
  const navigate = useNavigate();
  const labels = useTournamentLabels();
  const [coverFailed, setCoverFailed] = createSignal(false);
  const cover = () =>
    coverFailed() ? undefined : (props.tournament.game_ref?.cover ?? undefined);
  const places = () => {
    const taken = props.tournament.participant_count;
    const max = props.tournament.max_participants;
    return taken === undefined
      ? t`${plural(max, { one: "# place", other: "# places" })}`
      : t`${labels.number(taken)} of ${plural(max, { one: "# place", other: "# places" })}`;
  };

  /** The tags in one row: two, then "+N" for the rest */
  const tags = () => {
    const list: { key: string; node: JSX.Element; prize?: boolean }[] = [];
    if (props.tournament.team_size > 1)
      list.push({
        key: "team",
        node: <>{t`Teams of ${props.tournament.team_size}`}</>,
      });
    if (props.tournament.region !== "All")
      list.push({
        key: "region",
        node: (
          <>
            <Icon name="globe" size={14} />
            {labels.region(props.tournament.region)}
          </>
        ),
      });
    if (props.tournament.prize)
      list.push({
        key: "prize",
        prize: true,
        node: (
          <>
            <Icon name="medal" size={14} />
            <bdi>{props.tournament.prize}</bdi>
          </>
        ),
      });
    return list;
  };
  const SHOWN = 2;

  return (
    <Card
      href={props.href}
      data-testid="tournament-card"
      data-status={props.tournament.status}
      onClick={(event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey) return;
        event.preventDefault();
        navigate(props.href);
      }}
    >
      <Banner
        aria-hidden="true"
        style={
          cover()
            ? undefined
            : { background: gameBanner(gameName(props.tournament)) }
        }
      >
        <Show when={cover()}>
          {(src) => (
            <img
              src={src()}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setCoverFailed(true)}
            />
          )}
        </Show>
        <Mark>
          <StatusChip
            status={props.tournament.status}
            label={labels.status(props.tournament.status)}
          />
        </Mark>
      </Banner>
      <Ring>
        <GameArt tournament={props.tournament} size={52} radius="12px" />
      </Ring>

      <Body>
        <Name>
          <bdi>{props.tournament.name}</bdi>
        </Name>
        <Meta>
          <span dir="auto">{gameName(props.tournament)}</span>
          <Show when={props.serverName}>
            <span dir="auto">
              <Icon name="users-three" size={14} />
              {props.serverName}
            </span>
          </Show>
        </Meta>
        {/* the listing card's description slot: when, then the format,
            each on its own line so both sit in the same place in any language */}
        <Facts>
          <span>
            <Icon name="calendar" size={14} />
            {labels.when(props.tournament.starts_at)}
          </span>
          <span>
            <Icon name="bracket" size={14} />
            {labels.format(props.tournament.format)}
          </span>
        </Facts>
        <Show when={tags().length}>
          <Tags>
            <For each={tags().slice(0, SHOWN)}>
              {(tag) => (
                <Tag data-prize={tag.prize ? "" : undefined}>{tag.node}</Tag>
              )}
            </For>
            <Show when={tags().length > SHOWN}>
              <Tag data-more="">
                <bdi dir="ltr">+{labels.number(tags().length - SHOWN)}</bdi>
              </Tag>
            </Show>
          </Tags>
        </Show>
        <Footer>
          <span>
            <Icon name="users" size={16} />
            {places()}
          </span>
          <CommentaryBadge tournament={props.tournament} compact />
        </Footer>
      </Body>
    </Card>
  );
}

// the same measures as Discover's listing card (Cards.tsx)
const Card = styled("a", {
  base: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
    minHeight: "var(--card-h, 0)",
    overflow: "hidden",
    borderRadius: "var(--z-shape-card)",
    border: "1px solid var(--z-card-border, var(--dz-edge))",
    background: "var(--z-card-bg)",
    boxShadow: "var(--z-card-lift)",
    color: "var(--z-fg-primary)",
    textDecoration: "none",
    "--banner-h": "100px",
    "--avatar-ring": "60px",
    "--ring": "var(--z-card-solid, var(--z-bg-sidebar))",
    "@media (hover: hover)": {
      _hover: {
        background: "var(--dz-glass-hover, var(--z-box-selected, var(--z-bg-raised)))",
        "--ring": "var(--dz-glass-hover, var(--z-bg-raised))",
        borderColor: "var(--z-border-strong, var(--dz-edge))",
      },
    },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "-2px",
    },
    "&[data-status=Cancelled]": { opacity: 0.7 },
  },
});

const Banner = styled("div", {
  base: {
    position: "relative",
    height: "var(--banner-h)",
    flexShrink: 0,
    overflow: "hidden",
    background: "var(--dz-glass-hover, var(--z-bg-raised))",
    // a scrim at the top, so the outlined status reads over any art
    _after: {
      content: '""',
      position: "absolute",
      inset: 0,
      background:
        "linear-gradient(to bottom, rgb(0 0 0 / 45%), transparent 55%)",
      pointerEvents: "none",
    },
    "& img": {
      width: "100%",
      height: "100%",
      objectFit: "cover",
      objectPosition: "center 30%",
      display: "block",
    },
  },
});

/** The status, outlined like every chip, on the banner's scrim */
const Mark = styled("div", {
  base: {
    position: "absolute",
    zIndex: 1,
    top: "8px",
    insetInlineEnd: "8px",
    display: "flex",
    "& > span": {
      background: "rgb(0 0 0 / 25%)",
      borderColor: "rgb(255 255 255 / 28%)",
      color: "#fff",
      minHeight: "24px",
    },
  },
});

const Ring = styled("div", {
  base: {
    position: "absolute",
    zIndex: 1,
    top: "calc(var(--banner-h) - var(--avatar-ring) / 2)",
    insetInlineStart: "8px",
    padding: "4px",
    borderRadius: "18px",
    background: "var(--ring)",
    lineHeight: 0,
  },
});

const Body = styled("div", {
  base: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    padding: "calc(var(--avatar-ring) / 2 + 8px) 12px 12px",
    minWidth: 0,
  },
});

const Name = styled("h3", {
  base: {
    margin: 0,
    minWidth: 0,
    fontSize: "15px",
    fontWeight: 600,
    lineHeight: "24px",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
});

const metaLine = {
  display: "flex",
  flexWrap: "wrap",
  gap: "4px 12px",
  fontSize: "12px",
  lineHeight: "16px",
  fontWeight: 600,
  color: "var(--z-fg-muted)",
  "--z-icon-color": "var(--z-icon-muted, var(--z-fg-muted))",
  "& > span": {
    display: "inline-flex",
    alignItems: "center",
    gap: "4px",
    minWidth: 0,
  },
} as const;

const Meta = styled("div", { base: metaLine });

const Facts = styled("div", {
  base: {
    ...metaLine,
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "0",
    fontSize: "13px",
    lineHeight: "20px",
    fontWeight: 400,
    color: "var(--z-fg-secondary)",
  },
});

const Tags = styled("div", {
  base: {
    display: "flex",
    gap: "4px",
    flexWrap: "nowrap",
    marginTop: "4px",
    minWidth: 0,
    overflow: "hidden",
  },
});

const Tag = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "4px",
    height: "24px",
    paddingInline: "8px",
    borderRadius: "var(--z-shape-chip)",
    background: "var(--dz-glass-hover, var(--z-bg-raised))",
    color: "var(--z-fg-secondary)",
    fontSize: "12px",
    fontWeight: 600,
    whiteSpace: "nowrap",
    "--z-icon-color": "var(--z-fg-muted)",
    minWidth: 0,
    "& bdi": { overflow: "hidden", textOverflow: "ellipsis" },
    "&[data-more]": { flex: "none" },
    "&[data-prize]": {
      color: "var(--z-fg-primary)",
      "--z-icon-color": "var(--z-premium, var(--z-fg-secondary))",
    },
  },
});

const Footer = styled("div", {
  base: {
    marginTop: "auto",
    paddingTop: "8px",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: "8px",
    fontSize: "13px",
    color: "var(--z-fg-secondary)",
    fontVariantNumeric: "tabular-nums",
    "--z-icon-color": "var(--z-fg-muted)",
    "& > span": { display: "inline-flex", alignItems: "center", gap: "6px" },
  },
});
