import { Show, createResource } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { useNavigate } from "@solidjs/router";
import type { User } from "@zrzur/sdk/solid";
import { cx } from "styled-system/css";

import { useClient } from "@revolt/client";
import { teamApi, teamFileUrl, teamsAvailable } from "@revolt/client/teams";

import { Avatar } from "../../design";

import { ProfileSection, chip } from "./ProfileCard";
import { ProfileChipRow } from "./ProfileChipRow";
import { TeamTag } from "./TeamTag";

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
        <ProfileChipRow items={teams()!} all={props.full}>
          {(entry) => (
            <a
              href={`/team/${entry.team._id}`}
              class={cx(chip({ press: true }))}
              data-profile-team={entry.team._id}
              aria-label={`${entry.team.name}, ${role(entry.role)}`}
              onClick={(event) => {
                event.preventDefault();
                props.onClose?.();
                navigate(`/team/${entry.team._id}`);
              }}
            >
              <Avatar
                size={16}
                src={teamFileUrl(
                  client().configuration?.features.autumn.url,
                  entry.team.logo,
                  "icons",
                )}
                fallback={entry.team.name}
                shape="rounded-square"
              />
              <TeamTag team={entry.team} inert />
              <span dir="auto">
                {entry.team.name} · {role(entry.role)}
              </span>
            </a>
          )}
        </ProfileChipRow>
      </ProfileSection>
    </Show>
  );
}
