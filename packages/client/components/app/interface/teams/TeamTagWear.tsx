import { Show, createSignal } from "solid-js";

import { Plural, Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { setShownTeamOf, shownTeamOf } from "@revolt/client/teamTags";
import {
  type Team,
  teamApi,
  teamFileUrl,
  teamLevelWings,
  teamLimits,
  unlockLevel,
} from "@revolt/client/teams";
import { SettingsRow, Toggle } from "@revolt/ui";
import { TeamAvatar } from "@revolt/ui/components/features/profiles/TeamAvatar";
import { TeamTag } from "@revolt/ui/components/features/profiles/TeamTag";
import { Icon } from "@revolt/ui/icons/Icon";

/**
 * Wearing a team's tag (proposal 0008): one team at a time, chosen by each
 * member. A team below the tag's level keeps the choice, but shows no tag.
 */
export function useTagWear() {
  const client = useClient();
  const me = () => client().user?.id ?? "";
  const [saving, setSaving] = createSignal(false);
  const [error, setError] = createSignal<unknown>();

  /** The team whose tag you wear, or null */
  const worn = () => shownTeamOf(me()) ?? null;

  /** Wear this team's tag (or, null, none); at once on screen, back if refused */
  async function wear(team: Team | null) {
    const before = worn();
    if ((team?._id ?? null) === before) return;
    setSaving(true);
    setError(undefined);
    const limits = team ? teamLimits(team) : undefined;
    setShownTeamOf(
      me(),
      team?._id ?? null,
      team
        ? limits!.tag
          ? {
              team: team._id,
              tag: team.tag,
              badge: limits!.badge ? team.tag_badge : null,
              colour: limits!.tag_colour ? team.tag_colour : null,
            }
          : null
        : null,
    );
    try {
      await teamApi(client()).setShownTeam(team?._id ?? null);
    } catch (err) {
      setShownTeamOf(me(), before);
      setError(err);
    } finally {
      setSaving(false);
    }
  }

  return { worn, wear, saving, error };
}

/** The tag as it will look: your name, then the pill */
export function TagPreview(props: { team?: Team; testId?: string }) {
  const client = useClient();
  const limits = () => (props.team ? teamLimits(props.team) : undefined);
  return (
    <Preview data-testid={props.testId ?? "team-tag-preview-live"}>
      <bdi dir="auto">{client().user?.displayName}</bdi>
      <Show when={props.team && limits()!.tag}>
        <TeamTag
          team={{
            ...props.team!,
            tag_colour: limits()!.tag_colour ? props.team!.tag_colour : null,
            tag_badge: limits()!.badge ? props.team!.tag_badge : null,
          }}
          inert
        />
      </Show>
    </Preview>
  );
}

/**
 * One team's "Show this tag" switch, with its look; below the tag's level a
 * lock, the level it needs, and the way to give the team Wings
 */
export function WearRow(props: {
  team: Team;
  worn: boolean;
  disabled?: boolean;
  onChange: (wear: boolean) => void;
  /** Open the team's Wings (give Wings) */
  onGiveWings: () => void;
  /** Show the team's logo and name (Settings lists several teams) */
  named?: boolean;
}) {
  const { t } = useLingui();
  const client = useClient();
  const limits = () => teamLimits(props.team);
  const locked = () => !limits().tag;
  const level = () => unlockLevel("tag");

  return (
    <SettingsRow
      data-testid={`team-wear-${props.team._id}`}
      icon={
        <Show when={props.named} fallback={<Icon name="hash" size={20} />}>
          <TeamAvatar
            team={props.team}
            size={28}
            colourAllowed={limits().tag_colour}
            url={teamFileUrl(
              client().configuration?.features.autumn.url,
              props.team.logo,
              "icons",
            )}
          />
        </Show>
      }
      title={
        <Show when={props.named} fallback={<Trans>Show this tag</Trans>}>
          <Named>
            <bdi dir="auto">{props.team.name}</bdi>
            <Show when={!locked()}>
              <TeamTag
                team={{
                  ...props.team,
                  tag_colour: limits().tag_colour
                    ? props.team.tag_colour
                    : null,
                  tag_badge: limits().badge ? props.team.tag_badge : null,
                }}
                inert
              />
            </Show>
          </Named>
        </Show>
      }
      description={
        <Show
          when={locked()}
          fallback={
            <Show
              when={props.worn}
              fallback={<Trans>Not beside your name.</Trans>}
            >
              <Trans>Beside your name everywhere.</Trans>
            </Show>
          }
        >
          <Locked data-testid="team-wear-locked">
            <Icon name="lock-simple" size={14} />
            <span>
              <Plural
                value={teamLevelWings(level())}
                one="Needs # Wing"
                other="Needs # Wings"
              />
            </span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              data-testid="team-wear-give-wings"
              onClick={(event) => {
                event.stopPropagation();
                props.onGiveWings();
              }}
            >
              <Trans>Give Wings</Trans>
            </button>
          </Locked>
        </Show>
      }
      control={(ids) => (
        <Toggle
          checked={props.worn && !locked()}
          disabled={props.disabled || locked()}
          aria-labelledby={ids.labelId}
          aria-describedby={ids.descriptionId}
          aria-label={
            props.named ? t`Show the tag of ${props.team.name}` : undefined
          }
          onChange={props.onChange}
        />
      )}
    />
  );
}

/**
 * A row of its own, so it starts on the reading side: inline, it followed
 * the direction of the name in it and slipped to the left in Arabic
 */
const Preview = styled("span", {
  base: {
    display: "flex",
    justifyContent: "flex-start",
    alignItems: "center",
    gap: "6px",
    "--team-tag-space": "0px",
    minHeight: "22px",
    fontWeight: 600,
    color: "var(--z-fg-primary)",
  },
});

const Named = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    "--team-tag-space": "0px",
    minWidth: 0,
    "& bdi": {
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
  },
});

const Locked = styled("span", {
  base: {
    display: "inline-flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "4px",
    color: "var(--z-fg-secondary)",
    "--z-icon-color": "var(--z-fg-secondary)",
    "& button": {
      padding: 0,
      border: "none",
      background: "none",
      font: "inherit",
      fontWeight: 600,
      color: "var(--z-link, var(--z-accent))",
      cursor: "pointer",
      _hover: { textDecoration: "underline" },
      _focusVisible: {
        outline: "2px solid var(--z-focus)",
        outlineOffset: "1px",
        borderRadius: "2px",
      },
    },
  },
});
