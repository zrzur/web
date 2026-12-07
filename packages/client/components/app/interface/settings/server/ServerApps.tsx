import { For, Match, Show, Switch, createResource } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { Server, ServerMember } from "@zrzur/sdk/solid";

import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { Avatar, Button, SettingsRow, SettingsSection } from "@revolt/ui";
import { BotLabel } from "@revolt/ui/components/features/profiles/BotLabel";
import { Icon } from "@revolt/ui/icons/Icon";

import { useSettingsNavigation } from "../Settings";

import { serverAppsApi } from "./apps/api";
import { fetchServerBots } from "./members/fetchMemberPage";

/**
 * Bots in this server. With Manage Server each one opens its own page (who
 * added it, its permissions, its commands and who may use them, Remove).
 * With Kick Members only, a bot can be kicked like any member.
 */
export function ServerBots(props: { server: Server }) {
  const { openModal } = useModals();
  const { navigate } = useSettingsNavigation();
  const client = useClient();
  const { i18n } = useLingui();
  const manage = () => props.server.havePermission("ManageServer");
  // the same date as on the webhook rows below ("Dec 5, 2026"), not the
  // system's short form ("30.11.2026")
  const date = (value: string) =>
    new Intl.DateTimeFormat(i18n().locale, { dateStyle: "medium" }).format(
      new Date(value),
    );

  const [bots] = createResource(
    () => props.server.id,
    async () => {
      // never every member into the store: a big server froze the tab
      const [scan, installs] = await Promise.all([
        fetchServerBots(client(), props.server),
        // who added each one, when the server kept a record
        manage()
          ? serverAppsApi.installed(client(), props.server.id).catch(() => [])
          : Promise.resolve([]),
      ]);
      const found = new Set(scan.bots.map((member) => member.id.user));
      // a bot past the members that were read is still listed if installed
      const missing = scan.complete
        ? []
        : await Promise.all(
            installs
              .filter((entry) => !found.has(entry.application._id))
              .map((entry) =>
                props.server
                  .fetchMember(entry.application._id)
                  .catch(() => undefined),
              ),
          );
      const members = [
        ...scan.bots,
        ...missing.filter((member): member is ServerMember => !!member),
      ];
      return members.map((member) => ({
        member,
        install: installs.find(
          (entry) => entry.application._id === member.id.user,
        ),
      }));
    },
  );

  // the same check as the member menu: only bots ranked below you
  const canKick = (member: ServerMember) =>
    props.server.havePermission("KickMembers") &&
    !!props.server.member &&
    member.inferiorTo(props.server.member);

  return (
    <SettingsSection>
      <Switch>
        <Match when={bots.loading}>
          <SettingsRow title={<Trans>Loading…</Trans>} />
        </Match>
        <Match when={bots.error}>
          <SettingsRow
            icon={<Icon name="warning-circle" size={20} />}
            title={<Trans>Couldn't load the bots.</Trans>}
          />
        </Match>
        <Match when={bots()?.length === 0}>
          <SettingsRow
            icon={<Icon name="robot" size={20} />}
            title={<Trans>No bots in this server.</Trans>}
            description={<Trans>Bots you add show up here.</Trans>}
          />
        </Match>
        <Match when={bots()}>
          <For each={bots()}>
            {({ member, install }) => (
              <SettingsRow
                icon={<Avatar src={member.user?.animatedAvatarURL} size={24} />}
                title={
                  <span data-bot-row={member.id.user}>
                    <bdi>{member.displayName}</bdi>{" "}
                    <BotLabel
                      official={member.user?.officialBot}
                      verified={member.user?.verifiedBot}
                    />
                  </span>
                }
                description={
                  <Show
                    when={install?.installed_at}
                    fallback={`@${member.user?.username ?? ""}`}
                  >
                    {`@${member.user?.username ?? ""} · `}
                    <Trans>Added {date(install!.installed_at)}</Trans>
                  </Show>
                }
                navigational={manage()}
                onClick={
                  manage()
                    ? () => navigate(`apps/bot/${member.id.user}`)
                    : undefined
                }
                control={
                  manage()
                    ? undefined
                    : () => (
                        <Show when={canKick(member)}>
                          <Button
                            size="sm"
                            variant="tonal"
                            onPress={() =>
                              openModal({ type: "kick_member", member })
                            }
                          >
                            <Trans>Remove</Trans>
                          </Button>
                        </Show>
                      )
                }
              />
            )}
          </For>
        </Match>
      </Switch>
    </SettingsSection>
  );
}
