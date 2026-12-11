import { For, Show, createResource } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { useNavigate } from "@solidjs/router";
import type { User } from "@zrzur/sdk/solid";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { teamApi, teamFileUrl, teamsAvailable } from "@revolt/client/teams";

import { Icon } from "@revolt/ui/icons/Icon";

import { ProfileSection } from "./ProfileCard";
import { TeamAvatar } from "./TeamAvatar";
import { TeamShortTag } from "./TeamShortTag";

/**
 * The teams a person is in, with their role (proposal 0008). The server
 * answers only what their profile's privacy lets the viewer see; with no
 * team (or nothing visible) the section draws nothing.
 */
export default function ProfileTeams(props: {
  user: User;
  /** Every chip, on as many rows as they take (the full profile) */
  full?: boolean;
  /** Closes the card or dialog when a team opens */
  onClose?: () => void;
}) {
  const { t } = useLingui();
  const client = useClient();
  const navigate = useNavigate();

  const [teams] = createResource(
    // nothing is asked for while this Zrzur turns Teams off
    () => (teamsAvailable(client()) ? props.user.id : undefined),
    (id) =>
      teamApi(client())
        .userTeams(id)
        .catch(() => []),
  );

  const role = (value: string) =>
    ({
      Captain: t({ message: "Captain", context: "team role" }),
      CoCaptain: t({ message: "Co-captain", context: "team role" }),
      Member: t({ message: "Member", context: "team role" }),
    })[value] ?? value;

  return (
    <Show when={teamsAvailable(client()) && teams()?.length}>
      <ProfileSection title={<Trans>Teams</Trans>}>
        <Rows>
          <For each={props.full ? teams()! : teams()!.slice(0, 3)}>
            {(entry) => (
              <a
                href={`/team/${entry.team._id}`}
                class={row}
                data-profile-team={entry.team._id}
                aria-label={`${entry.team.name}, ${role(entry.role)}`}
                onClick={(event) => {
                  event.preventDefault();
                  props.onClose?.();
                  navigate(`/team/${entry.team._id}`);
                }}
              >
                <TeamAvatar
                  team={entry.team}
                  url={teamFileUrl(
                    client().configuration?.features.autumn.url,
                    entry.team.logo,
                    "icons",
                  )}
                  size={36}
                />
                <span class={text}>
                  <strong dir="auto">{entry.team.name}</strong>
                  <small>{role(entry.role)}</small>
                </span>
                <TeamShortTag tag={entry.team.tag} />
                <Icon name="caret-left" size={16} class={caret} />
              </a>
            )}
          </For>
        </Rows>
      </ProfileSection>
    </Show>
  );
}

const Rows = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "6px" },
});

/** A team as a small row: logo, name and role, the tag, an arrow */
const row = css({
  display: "flex",
  alignItems: "center",
  gap: "12px",
  minHeight: "56px",
  paddingBlock: "10px",
  paddingInline: "12px",
  borderRadius: "var(--z-shape-row, 8px)",
  border: "1px solid var(--z-card-border)",
  background: "color-mix(in srgb, var(--z-fg-primary) 3%, transparent)",
  color: "var(--z-fg-primary)",
  textDecoration: "none",
  transition: "background var(--z-motion-fast, 120ms) ease",
  "--team-tag-space": "0",
  _hover: {
    background: "color-mix(in srgb, var(--z-fg-primary) 7%, transparent)",
  },
  _focusVisible: { outline: "2px solid var(--z-focus)", outlineOffset: "2px" },
});

const text = css({
  flex: 1,
  minWidth: 0,
  display: "flex",
  flexDirection: "column",
  gap: "2px",
  "& strong": {
    fontSize: "14px",
    fontWeight: 600,
    lineHeight: "18px",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  "& small": {
    fontSize: "12px",
    lineHeight: "16px",
    color: "var(--z-fg-secondary)",
  },
});

// points the way the page reads: left in RTL, right in LTR
const caret = css({
  flexShrink: 0,
  color: "var(--z-fg-muted)",
  "&:dir(ltr)": { transform: "scaleX(-1)" },
});
