import { For, Show, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { setShownTeamOf, shownTeamOf } from "@revolt/client/teamTags";
import { teamApi, teamsAvailable } from "@revolt/client/teams";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import {
  FloatingSelect,
  MenuItem,
  SettingsRow,
  SettingsSection,
} from "@revolt/ui";
import { TeamTag } from "@revolt/ui/components/features/profiles/TeamTag";
import { Icon } from "@revolt/ui/icons/Icon";

import { TeamProblem } from "./parts";

/** Value of the "no tag" choice */
const NONE = "none";

/**
 * Show tag (proposal 0008): which of your teams' tags stands beside your
 * name in chats, member lists and your profile, or none. A person in
 * several teams picks one.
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
  const { t } = useLingui();
  const client = useClient();
  const navigate = useNavigate();
  const { closeAll } = useModals();
  const me = () => client().user!.id;

  const [teams] = createResource(me, (id) =>
    teamApi(client())
      .userTeams(id)
      .catch(() => []),
  );
  const [error, setError] = createSignal<unknown>();
  const [saving, setSaving] = createSignal(false);

  const current = () => shownTeamOf(me()) ?? NONE;
  const chosen = () => teams()?.find((entry) => entry.team._id === current());

  async function choose(value: string) {
    if (value === current()) return;
    const before = shownTeamOf(me()) ?? null;
    const team = value === NONE ? null : value;
    setSaving(true);
    setError(undefined);
    // at once on the screen; back if the server says no
    setShownTeamOf(me(), team);
    try {
      await teamApi(client()).setShownTeam(team);
    } catch (err) {
      setShownTeamOf(me(), before);
      setError(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <SettingsSection
      title={<Trans>Team tag</Trans>}
      description={
        <Trans>
          The tag of one of your teams beside your name, in chats, member lists
          and your profile.
        </Trans>
      }
    >
      <SettingsRow
        icon={<Icon name="users-three" size={20} />}
        title={<Trans>Show tag</Trans>}
        description={
          <Show
            when={teams()?.length}
            fallback={<Trans>Join or create a team to show its tag.</Trans>}
          >
            <Show
              when={chosen()}
              fallback={<Trans>No tag beside your name.</Trans>}
            >
              <Preview>
                <TeamTag team={chosen()!.team} inert />
                <bdi>{client().user?.displayName}</bdi>
              </Preview>
            </Show>
          </Show>
        }
        control={(ids) => (
          <Show when={teams()?.length}>
            <SelectWidth>
              <FloatingSelect
                aria-labelledby={ids.labelId}
                aria-describedby={ids.descriptionId}
                value={current()}
                disabled={saving()}
                data-testid="team-tag-choice"
                onChange={(event) => void choose(event.currentTarget.value)}
              >
                <MenuItem value={NONE}>{t`Don't show a tag`}</MenuItem>
                <For each={teams()}>
                  {(entry) => (
                    <MenuItem value={entry.team._id}>
                      {`${entry.team.tag} · ${entry.team.name}`}
                    </MenuItem>
                  )}
                </For>
              </FloatingSelect>
            </SelectWidth>
          </Show>
        )}
      />
      <SettingsRow
        icon={<Icon name="users" size={20} />}
        title={<Trans>Your teams</Trans>}
        description={<Trans>Invites, applications, and creating a team.</Trans>}
        onClick={() => {
          closeAll();
          navigate("/teams");
        }}
        navigational
      />
      <Show when={error()}>
        <TeamProblem error={error()} />
      </Show>
    </SettingsSection>
  );
}

const SelectWidth = styled("div", {
  base: {
    width: "min(220px, 36vw)",
  },
});

const Preview = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
  },
});
