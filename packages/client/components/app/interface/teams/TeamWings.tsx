import { For, Show } from "solid-js";

import { Plural, Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import {
  type Team,
  type TeamPerks,
  levelFromHome,
  nextTeamLevel,
  teamLevelWings,
} from "@revolt/client/teams";
import { useModals } from "@revolt/modal";
import { Button } from "@revolt/ui";
import { useTeamPerkLines } from "@revolt/ui/components/features/profiles/teamPerkList";
import { Icon } from "@revolt/ui/icons/Icon";

import { Box, BoxHead, Note } from "./parts";

/**
 * A team's Wings (proposal 0008), as a server's Wings page: its level, its
 * Wings and how far the next level is, what every level unlocks, and giving
 * (or taking back) Wings in the Wings window
 */
export function TeamWings(props: {
  team: Team;
  perks?: TeamPerks;
  onChanged: () => void;
}) {
  const { t } = useLingui();
  const { openModal } = useModals();
  const lines = useTeamPerkLines();
  // the level comes from the home server (a team follows its home server)
  const home = () =>
    levelFromHome(props.perks) ? props.team.home?.name : undefined;
  const level = () => props.perks?.level ?? props.team.level ?? 0;
  const wings = () => props.perks?.wings ?? props.team.wings ?? 0;
  const next = () => (props.perks ? nextTeamLevel(props.perks) : undefined);
  // one step (the default: 2 Wings for everything): features on or off,
  // no level numbers
  const single = () => (props.perks?.levels.length ?? 1) < 2;
  const give = () =>
    openModal({
      type: "supercharge_team",
      team: props.team,
      onChanged: props.onChanged,
    });

  return (
    <>
      <Box data-testid="team-wings">
        <BoxHead>
          <h2>
            <Trans>Wings</Trans>
          </h2>
          <Button size="sm" data-testid="team-give-wings" onPress={give}>
            <Icon name="feather" size={16} />
            <Trans>Give Wings</Trans>
          </Button>
        </BoxHead>
        <Note>
          <Plural
            value={props.perks?.levels[0]?.wings ?? teamLevelWings(1)}
            one="Members give the team Wings. # Wing turns on every team feature at once: the banner, an animated logo, more members and co-captains, application questions and a place under Recruiting now. A home server with Wings does the same."
            other="Members give the team Wings. # Wings turn on every team feature at once: the banner, an animated logo, more members and co-captains, application questions and a place under Recruiting now. A home server with Wings does the same."
          />
        </Note>
        <Progress>
          <Icon name="feather" size={20} />
          <div>
            <strong data-testid="team-level">
              <Show
                when={single()}
                fallback={
                  <Show when={level()} fallback={<Trans>No level yet</Trans>}>
                    <Trans>Level {level()}</Trans>
                  </Show>
                }
              >
                <Show
                  when={level()}
                  fallback={<Trans>Team features off</Trans>}
                >
                  <Trans>Team features on</Trans>
                </Show>
              </Show>
            </strong>
            <Show when={home()}>
              <span data-testid="team-level-home" title={t`Home server`}>
                <Icon name="house" size={14} />
                <bdi>{home()}</bdi>
              </span>
            </Show>
            <span>
              <Plural value={wings()} one="# Wing" other="# Wings" />
              <Show
                when={next()}
                fallback={
                  <>
                    {" · "}
                    <Show
                      when={single()}
                      fallback={<Trans>highest level reached</Trans>}
                    >
                      <Trans>everything is on</Trans>
                    </Show>
                  </>
                }
              >
                {" · "}
                <Show
                  when={single()}
                  fallback={
                    <Trans>
                      {Math.max(0, next()!.wings - wings())} more to level{" "}
                      {next()!.level}
                    </Trans>
                  }
                >
                  <Plural
                    value={Math.max(0, next()!.wings - wings())}
                    one="# more turns them on"
                    other="# more turn them on"
                  />
                </Show>
              </Show>
            </span>
          </div>
        </Progress>
        <Show when={next()}>
          <Bar aria-hidden="true">
            <i
              style={{
                width: `${Math.min(100, (wings() / next()!.wings) * 100)}%`,
              }}
            />
          </Bar>
        </Show>
      </Box>

      <Show when={props.perks}>
        <Grid data-single={props.perks!.levels.length < 2}>
          <For each={props.perks!.levels}>
            {(entry) => (
              <Box
                data-unlocked={level() >= entry.level}
                data-testid={`team-level-${entry.level}`}
              >
                <BoxHead>
                  <h3>
                    <Show
                      when={single()}
                      fallback={<Trans>Level {entry.level}</Trans>}
                    >
                      <Trans>Team features</Trans>
                    </Show>
                  </h3>
                  <small>
                    <Show
                      when={level() >= entry.level}
                      fallback={
                        <Plural
                          value={entry.wings}
                          one="From # Wing"
                          other="From # Wings"
                        />
                      }
                    >
                      <Trans>Unlocked</Trans>
                    </Show>
                  </small>
                </BoxHead>
                <Perks data-unlocked={level() >= entry.level}>
                  <For each={lines(entry.limits)}>
                    {(line) => (
                      <li data-off={!!line.off}>
                        <Icon name={line.icon} size={16} />
                        <bdi>{line.value}</bdi>
                        <small>{line.label}</small>
                      </li>
                    )}
                  </For>
                </Perks>
              </Box>
            )}
          </For>
        </Grid>
      </Show>
    </>
  );
}

const Progress = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    "& > div": { display: "flex", flexDirection: "column", gap: "2px" },
    "& strong": { fontSize: "16px", fontWeight: 700 },
    "& span": {
      fontSize: "13px",
      color: "var(--z-fg-secondary)",
      fontVariantNumeric: "tabular-nums",
    },
  },
});

const Bar = styled("div", {
  base: {
    height: "6px",
    borderRadius: "999px",
    overflow: "hidden",
    background: "color-mix(in srgb, var(--z-fg-primary) 8%, transparent)",
    "& i": {
      display: "block",
      height: "100%",
      borderRadius: "inherit",
      // team levels are not premium gold (that is Plus and champions only)
      background: "var(--z-accent)",
    },
  },
});

const Grid = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
    gap: "12px",
    "@media (max-width: 900px)": { gridTemplateColumns: "minmax(0, 1fr)" },
    // one team level: one card across the page
    "&[data-single=true]": { gridTemplateColumns: "minmax(0, 1fr)" },
    // an unlocked level in the success colour, never gold
    "& > section[data-unlocked=true]": {
      borderColor:
        "color-mix(in srgb, var(--z-status-success) 45%, transparent)",
    },
    "& h3": { margin: 0, flex: 1, fontSize: "15px", fontWeight: 700 },
    "& small": { fontSize: "12px", color: "var(--z-fg-muted)" },
  },
});

const Perks = styled("ul", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    margin: 0,
    padding: 0,
    listStyle: "none",
    fontSize: "14px",
    "& li": {
      display: "grid",
      gridTemplateColumns: "16px minmax(0, 1fr)",
      columnGap: "8px",
      alignItems: "center",
    },
    "& li bdi": { fontWeight: 600 },
    "& li small": {
      gridColumn: "2",
      fontSize: "12px",
      color: "var(--z-fg-muted)",
      hyphens: "auto",
      overflowWrap: "anywhere",
    },
    "& li .z-icon": { "--z-icon-color": "var(--z-fg-muted)" },
    "&[data-unlocked=true] li .z-icon": {
      "--z-icon-color": "var(--z-status-success)",
    },
    "& li[data-off=true]": { opacity: 0.45 },
  },
});
