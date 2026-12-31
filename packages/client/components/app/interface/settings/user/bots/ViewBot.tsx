import { userHandle } from "@revolt/common/lib/userTag";
import {
  For,
  Show,
  createEffect,
  createResource,
  createSignal,
  on,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { IFormControl, IFormGroup } from "solid-forms";

import { Bot } from "@zrzur/sdk/solid";

import { useClient } from "@revolt/client";
import { createProfileResource } from "@revolt/client/resources";
import { copyText } from "@revolt/common/lib/copyText";
import { useModals } from "@revolt/modal";
import {
  Button,
  Column,
  SettingsFormPanel,
  SettingsRow,
  SettingsSection,
  TextField,
  Toggle,
  useSnackbar,
} from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { UserProfileEditor } from "../profile/UserProfileEditor";
import {
  BOT_LINKS,
  BotLinkKey,
  BotLinks,
  LINK_MAX,
  linkChanges,
  linkProblem,
  linksOf,
} from "./botLinks";
import { BotVerification } from "./BotVerification";
import { takeCreatedToken } from "./createdToken";
import { OfficialServer } from "./OfficialServer";
import { PrivilegedIntents } from "./PrivilegedIntents";

/**
 * A bot in the Developer Portal is split in tabs, each thing in one place
 * (owner, 2026-11-27: the overview repeated the commands, the ID and the
 * invite link). This file holds the tabs that belong to the bot account:
 * General, Bot (credentials and intents) and Verification.
 *
 * The token is never rendered; it can only be copied or reset.
 */

/** Read and save the privileged intents (the SDK's bot doesn't carry them) */
function useIntentsApi(bot: Bot) {
  const client = useClient();
  return {
    load: async () => {
      const response = await client().api.get(`/bots/${bot.id}`);
      return response.bot.privileged_intents ?? 0;
    },
    save: async (next: number) => {
      const response = await client().api.patch(`/bots/${bot.id}`, {
        privileged_intents: next,
      });
      // the bot comes flattened next to its user
      return response.privileged_intents ?? next;
    },
  };
}

/** What the SDK's bot doesn't carry, read from `GET /bots/{id}` */
export interface BotRecord {
  privileged_intents: number;
  approved_intents: number;
  links: BotLinks;
  /** the bot's official server (a server id), only on a verified bot */
  official_server?: string;
  /** the bot user's username (the bot's user may not be in the cache) */
  username?: string;
}

/** The bot as the server keeps it; undefined until read */
export function useBotRecord(bot: Bot) {
  const client = useClient();
  return createResource(async (): Promise<BotRecord> => {
    const response = await client().api.get(`/bots/${bot.id as ""}`);
    const record = response.bot as typeof response.bot &
      Partial<Record<BotLinkKey, string>> & {
        approved_intents?: number;
        official_server?: string | null;
      };
    return {
      privileged_intents: record.privileged_intents ?? 0,
      approved_intents: record.approved_intents ?? 0,
      links: linksOf(record),
      official_server: record.official_server ?? undefined,
      username: (response as { user?: { username?: string } }).user?.username,
    };
  });
}

/**
 * Copy a value and say so at the bottom of the screen; when the browser
 * refuses, say that instead (never "copied" for nothing)
 */
function useCopy() {
  const snackbar = useSnackbar();
  return async (value: string, message: string, failed: string) => {
    const copied = await copyText(value);
    snackbar.show({
      message: copied ? message : failed,
      placement: "bottom",
      closeable: true,
    });
    return copied;
  };
}

/** General: the bot's profile, its name, its links and who may add it */
export function BotGeneral(props: { bot: Bot; onDelete?: () => void }) {
  const { t } = useLingui();
  // `bot` will never change, so we don't care about reactivity here
  // eslint-disable-next-line solid/reactivity
  const profile = createProfileResource(props.bot.user!);
  const { openModal } = useModals();
  const copy = useCopy();
  // eslint-disable-next-line solid/reactivity
  const [record] = useBotRecord(props.bot);

  // the links as saved: the SDK knows two of them, the server all four
  /* eslint-disable solid/reactivity -- the first values only; the server's
     copy replaces them below */
  const [saved, setSaved] = createSignal<BotLinks>(
    linksOf({
      privacy_policy_url: props.bot.privacyPolicyUrl,
      terms_of_service_url: props.bot.termsOfServiceUrl,
    }),
  );
  /* eslint-enable solid/reactivity */
  createEffect(
    on(
      () => record()?.links,
      (links) => links && setSaved(links),
    ),
  );

  const linkLabels = (): Record<BotLinkKey, string> => ({
    privacy_policy_url: t`Privacy policy`,
    terms_of_service_url: t`Terms of service`,
    website_url: t`Website`,
    support_url: t`Support`,
  });
  const linkHelp = (): Record<BotLinkKey, string> => ({
    privacy_policy_url: t`What data the bot keeps, why and for how long.`,
    terms_of_service_url: t`The rules for using the bot.`,
    website_url: t`A page or documentation about the bot.`,
    support_url: t`Where people get help, e.g. a support server.`,
  });
  const problemText = (value: string) => {
    const problem = linkProblem(value);
    if (problem === "https") return t`A link starting with https://`;
    if (problem === "long") return t`At most ${LINK_MAX} characters.`;
    return undefined;
  };

  const linksIn = (g: IFormGroup) => {
    const links = {} as BotLinks;
    for (const { key } of BOT_LINKS)
      links[key] = (g.controls[key] as IFormControl<string>).value ?? "";
    return links;
  };

  return (
    <Column gap="xl">
      {/* the live preview beside the form, as on your own profile: the
          banner plays there when it is a GIF or animated WebP */}
      <UserProfileEditor
        user={props.bot.user!}
        profile={profile.data}
        preview
        attach={[
          { name: "public", value: props.bot.public },
          { name: "showCreator", value: props.bot.showCreator },
          ...BOT_LINKS.map(({ key }) => ({ name: key, value: saved()[key] })),
        ]}
        validate={(g) =>
          Object.values(linksIn(g)).some((value) => linkProblem(value))
            ? t`Check the links: each one starts with https://`
            : undefined
        }
        onSubmit={async (g) => {
          const next = linksIn(g);
          const changes = linkChanges(saved(), next);
          await props.bot.edit({
            public: (g.controls["public"] as IFormControl<boolean>).value,
            show_creator: (g.controls["showCreator"] as IFormControl<boolean>)
              .value,
            ...(changes ?? {}),
          } as Parameters<Bot["edit"]>[0]);
          setSaved(
            linksOf(
              Object.fromEntries(
                BOT_LINKS.map(({ key }) => [key, next[key].trim()]),
              ),
            ),
          );
        }}
        onReset={(g) => {
          (g.controls["public"] as IFormControl<boolean>).setValue(
            props.bot.public || false,
          );
          (g.controls["showCreator"] as IFormControl<boolean>).setValue(
            props.bot.showCreator,
          );
          for (const { key } of BOT_LINKS)
            (g.controls[key] as IFormControl<string>).setValue(saved()[key]);
        }}
      >
        {(g) => {
          const control = g.controls["public"] as IFormControl<boolean>;
          const toggle = () => {
            control.setValue(!control.value);
            control.markDirty(true);
          };
          const creator = g.controls["showCreator"] as IFormControl<boolean>;
          const toggleCreator = () => {
            creator.setValue(!creator.value);
            creator.markDirty(true);
          };
          // the server's links arrive after the form was made: fill the
          // fields not touched yet
          createEffect(
            on(saved, (links) => {
              for (const { key } of BOT_LINKS) {
                const field = g.controls[key] as IFormControl<string>;
                if (!field.isDirty) field.setValue(links[key]);
              }
            }),
          );

          return (
            <>
              <SettingsSection title={<Trans>Account</Trans>}>
                {/* what a game or bot names itself by, as "Application ID"
                    elsewhere: `/activities/<id>`, `/applications/<id>/…` */}
                <SettingsRow
                  icon={<Icon name="hash" size={20} />}
                  title={<Trans>Application ID</Trans>}
                  description={<bdi dir="ltr">{props.bot.id}</bdi>}
                  control={() => (
                    <Button
                      size="sm"
                      variant="tonal"
                      onPress={() =>
                        void copy(
                          props.bot.id,
                          t`Application ID copied`,
                          t`The ID couldn't be copied. Try again.`,
                        )
                      }
                    >
                      <Trans>Copy</Trans>
                    </Button>
                  )}
                />
                <SettingsRow
                  icon={<Icon name="at" size={20} />}
                  title={<Trans>Username</Trans>}
                  description={<>{userHandle(props.bot.user)}</>}
                  onClick={() =>
                    openModal({ type: "edit_bot_username", bot: props.bot })
                  }
                  navigational
                />
                <SettingsRow
                  icon={<Icon name="globe" size={20} />}
                  title={<Trans>Public bot</Trans>}
                  description={
                    <Trans>
                      Anyone can add it to their servers. When off, only you
                      can.
                    </Trans>
                  }
                  onClick={toggle}
                  control={(ids) => (
                    <Toggle
                      checked={!!control.value}
                      onChange={toggle}
                      aria-labelledby={ids.labelId}
                      aria-describedby={ids.descriptionId}
                    />
                  )}
                />
                <SettingsRow
                  icon={<Icon name="user" size={20} />}
                  title={<Trans>Show your name on the bot's page</Trans>}
                  onClick={toggleCreator}
                  control={(ids) => (
                    <Toggle
                      checked={!!creator.value}
                      onChange={toggleCreator}
                      aria-labelledby={ids.labelId}
                    />
                  )}
                />
              </SettingsSection>

              {/* the Verification tab's "Add" buttons land here */}
              <span id="bot-links" class={anchor} aria-hidden="true" />
              <SettingsSection
                title={<Trans>Links</Trans>}
                description={
                  <Trans>
                    Shown on the bot's page. You can change them at any time,
                    also during and after verification. On a verified bot the
                    team is told about changed links and may look again.
                  </Trans>
                }
              >
                <SettingsFormPanel>
                  <LinkGrid>
                    <For each={BOT_LINKS}>
                      {({ key }) => {
                        const field = g.controls[key] as IFormControl<string>;
                        return (
                          <TextField
                            label={linkLabels()[key]}
                            helper={linkHelp()[key]}
                            placeholder="https://"
                            type="url"
                            inputmode="url"
                            autocomplete="url"
                            dir="ltr"
                            maxlength={LINK_MAX}
                            value={field.value ?? ""}
                            onInput={(e) => {
                              field.setValue(e.currentTarget.value);
                              field.markDirty(
                                e.currentTarget.value.trim() !==
                                  saved()[key].trim(),
                              );
                            }}
                            error={problemText(field.value ?? "")}
                          />
                        );
                      }}
                    </For>
                  </LinkGrid>
                </SettingsFormPanel>
              </SettingsSection>
            </>
          );
        }}
      </UserProfileEditor>

      <SettingsSection title={<Trans>Danger zone</Trans>}>
        <SettingsRow
          icon={<Icon name="trash" size={20} />}
          danger
          title={<Trans>Delete bot</Trans>}
          description={<Trans>This can't be undone.</Trans>}
          control={() => (
            <Button
              size="sm"
              variant="_error"
              onPress={() =>
                openModal({
                  type: "delete_bot",
                  bot: props.bot,
                  onDelete: props.onDelete,
                })
              }
            >
              <Trans>Delete</Trans>
            </Button>
          )}
        />
      </SettingsSection>
    </Column>
  );
}

/** a scroll target that leaves room above the section's title */
const anchor = css({ display: "block", scrollMarginTop: "16px" });

/** two links side by side, one under the other on a phone */
const LinkGrid = styled("div", {
  base: {
    display: "grid",
    // two columns when they fit, one when the form is narrow
    gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))",
    gap: "16px",
    "& > *": { minWidth: 0 },
  },
});

/** Bot: how the code signs in and what it may receive */
export function BotAccess(props: { bot: Bot }) {
  const client = useClient();
  const { openModal } = useModals();
  const copy = useCopy();
  const { t } = useLingui();
  // eslint-disable-next-line solid/reactivity
  const intents = useIntentsApi(props.bot);
  // the token exists only right after creation: it is moved out of the
  // shared bot object into this tab, so leaving the tab drops it and "It
  // won't be shown again" holds
  // eslint-disable-next-line solid/reactivity
  const [token] = createSignal(takeCreatedToken(client(), props.bot));

  return (
    <Column gap="xl">
      <SettingsSection
        title={<Trans>Connection</Trans>}
        description={
          <Trans>
            The token signs in as your bot. Never share it or show it on screen.
          </Trans>
        }
      >
        {/* only a hash is stored: the token exists here only right after creation */}
        <Show
          when={token()}
          fallback={
            <SettingsRow
              icon={<Icon name="key" size={20} />}
              title={<Trans>Reset token</Trans>}
              description={
                <Trans>
                  Zrzur can't show it again. A new token stops the old one.
                </Trans>
              }
              control={() => (
                <Button
                  size="sm"
                  variant="tonal"
                  onPress={() =>
                    openModal({ type: "reset_bot_token", bot: props.bot })
                  }
                >
                  <Trans>Reset</Trans>
                </Button>
              )}
            />
          }
        >
          <SettingsRow
            icon={<Icon name="key" size={20} />}
            title={<Trans>Bot token</Trans>}
            description={<Trans>Copy it now. It won't be shown again.</Trans>}
            control={() => (
              <Button
                size="sm"
                variant="filled"
                onPress={() =>
                  void copy(
                    token()!,
                    t`Token copied to clipboard`,
                    t`The token couldn't be copied. Try again.`,
                  )
                }
              >
                <Trans>Copy token</Trans>
              </Button>
            )}
          />
        </Show>
        <SettingsRow
          icon={<Icon name="webhooks-logo" size={20} />}
          title={<Trans>HTTP interactions</Trans>}
          description={
            <Trans>
              Receive commands at your own address instead of the gateway.
            </Trans>
          }
          onClick={() =>
            openModal({ type: "interactions_endpoint", bot: props.bot })
          }
          navigational
        />
      </SettingsSection>

      <PrivilegedIntents load={intents.load} save={intents.save} />
    </Column>
  );
}

/**
 * Verification: the request asks for the privileged intents saved in the
 * Bot tab; its links and description are the bot's own (General tab)
 */
export function BotVerificationTab(props: {
  bot: Bot;
  onOpenTab?: (tab: "overview" | "bot") => void;
}) {
  // eslint-disable-next-line solid/reactivity
  const [record] = useBotRecord(props.bot);
  // eslint-disable-next-line solid/reactivity
  const profile = createProfileResource(props.bot.user!);
  return (
    <Column gap="xl">
      <BotVerification
        bot={props.bot}
        record={record()}
        recordFailed={!!record.error}
        description={profile.data?.content ?? ""}
        onOpenTab={props.onOpenTab}
      />
      {/* a verified bot's support server and its zrzur.cc link */}
      <OfficialServer
        bot={props.bot}
        verified={!!props.bot.user?.verifiedBot}
        linked={record()?.official_server}
        username={record()?.username}
        loading={record.loading && !record.error}
      />
    </Column>
  );
}
