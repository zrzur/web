import { For, Show, createResource } from "solid-js";

import { Trans } from "@lingui/solid/macro";

import { useClient } from "@revolt/client";
import { teamApi, teamsAvailable } from "@revolt/client/teams";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { SettingsRow, SettingsSection } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { TeamProblem } from "./parts";
import { TagPreview, WearRow, useTagWear } from "./TeamTagWear";

/**
 * Team tag (proposal 0008, like Discord's server tags): which of your
 * teams' tags stands after your name in chats, member lists, mentions and
 * your profile, one team at a time, with a live preview. A team below the
 * tag's level shows a lock and the way to give it Wings.
 */
export function TeamTagSetting() {
  const client = useClient();
  // hidden, and nothing asked for, while this Zrzur turns Teams off
  return (
    <Show when={teamsAvailable(client())}>
      <TagSetting />
    </Show>
  );
}

function TagSetting() {
  const client = useClient();
  const navigate = useNavigate();
  const { closeAll } = useModals();
  const me = () => client().user!.id;
  const wear = useTagWear();

  const [teams] = createResource(me, (id) =>
    teamApi(client())
      .userTeams(id)
      .catch(() => []),
  );
  const wornTeam = () =>
    teams()?.find((entry) => entry.team._id === wear.worn())?.team;

  const go = (to: string) => {
    closeAll();
    navigate(to);
  };

  return (
    <SettingsSection
      title={<Trans>Team tag</Trans>}
      description={
        <Trans>
          The tag of one of your teams after your name, in chats, member lists
          and your profile.
        </Trans>
      }
    >
      <Show when={teams()?.length}>
        <SettingsRow
          icon={<Icon name="eye" size={20} />}
          title={<Trans>Preview</Trans>}
          description={<TagPreview team={wornTeam()} />}
        />
      </Show>
      <Show
        when={teams()?.length}
        fallback={
          <SettingsRow
            icon={<Icon name="users-three" size={20} />}
            title={<Trans>No team yet</Trans>}
            description={<Trans>Join or create a team to show its tag.</Trans>}
          />
        }
      >
        <For each={teams()}>
          {(entry) => (
            <WearRow
              team={entry.team}
              named
              worn={wear.worn() === entry.team._id}
              disabled={wear.saving()}
              onChange={(on) => void wear.wear(on ? entry.team : null)}
              onGiveWings={() => go(`/team/${entry.team._id}/wings`)}
            />
          )}
        </For>
      </Show>
      <SettingsRow
        icon={<Icon name="users" size={20} />}
        title={<Trans>Your teams</Trans>}
        description={<Trans>Invites, applications, and creating a team.</Trans>}
        onClick={() => go("/teams")}
        navigational
      />
      <Show when={wear.error()}>
        <TeamProblem error={wear.error()} />
      </Show>
    </SettingsSection>
  );
}
