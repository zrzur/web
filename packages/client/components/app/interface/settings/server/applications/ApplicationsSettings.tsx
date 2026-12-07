import { For, Show, createEffect, createSignal, on, onMount } from "solid-js";

import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { TranslatedError, useError } from "@revolt/i18n/errors";
import {
  Button,
  Column,
  FloatingSelect,
  MenuItem,
  SettingsNote,
  SettingsRow,
  SettingsSection,
  Toggle,
} from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import {
  type ServerApplications,
  applicationApi,
} from "../../../../../../src/interface/applications/applicationApi";
import { questionsOf } from "../../../../../../src/interface/applications/rules";
import {
  OFF,
  applicationsAvailable,
  keepSettings,
  serverApplications,
  serverForms,
} from "../../../../../../src/interface/applications/store";
import { LimitHint } from "../../../../../../src/interface/perks/LevelLock";
import {
  limitOf,
  loadPerks,
  serverPerks,
} from "../../../../../../src/interface/perks/serverPerks";
import { useSettingsNavigation } from "../../Settings";
import { usePageSaveRegistration } from "../pageSave";
import { useSaved } from "../savedNotice";
import { RoleChips } from "./RoleChips";

/**
 * Server settings → Applications (proposal 0011): the switch for the whole
 * server, who reviews (roles; managers always do) and where decisions are
 * written, then the server's forms. Each form opens in its own page
 * (`applications/<form>`), with its questions and a preview. The switch
 * saves at once; the reviewers and log channel join the page's save bar.
 */
export function ApplicationsSettings(props: { server: Server }) {
  const { t } = useLingui();
  const client = useClient();
  const saved = useSaved();
  const errorText = useError();
  const { navigate } = useSettingsNavigation();

  const canManage = () => props.server.havePermission("ManageServer");
  const available = () => applicationsAvailable(client());
  const stored = () => serverApplications(client(), props.server.id) ?? OFF;
  const forms = () => serverForms(client(), props.server.id);
  const perks = () => serverPerks(client(), props.server.id);
  const formLimit = () => limitOf(perks(), "application_forms");
  const atLimit = () =>
    formLimit().max !== undefined && forms().length >= formLimit().max!;

  onMount(() => {
    // fresh numbers and forms each time the page opens
    loadPerks(client(), props.server.id, true);
    serverForms(client(), props.server.id, true);
  });

  const [draft, setDraft] = createSignal<ServerApplications>(OFF);
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal<unknown>();
  const dirty = () =>
    JSON.stringify({ ...draft(), enabled: false }) !==
    JSON.stringify({ ...stored(), enabled: false });
  createEffect(
    on(stored, (now) => {
      if (!dirty()) setDraft(now);
    }),
  );

  async function save(next: ServerApplications) {
    if (!canManage()) return;
    setPending(true);
    setError(undefined);
    try {
      const kept = await applicationApi(client()).saveSettings(
        props.server.id,
        next,
      );
      keepSettings(props.server.id, kept);
      setDraft(kept);
      saved();
    } catch (err) {
      setError(err);
      throw err;
    } finally {
      setPending(false);
    }
  }

  usePageSaveRegistration({
    dirty: () => canManage() && dirty(),
    saving: pending,
    error: () => (error() ? errorText(error()) : undefined),
    reset: () => setDraft(stored()),
    save: () => save({ ...draft(), enabled: stored().enabled }),
  });

  const flip = () =>
    void save({ ...stored(), enabled: !stored().enabled }).catch(
      () => undefined,
    );

  const textChannels = () =>
    props.server.channels.filter(
      (channel) => channel.type === "TextChannel" && !channel.voice,
    );

  return (
    <Show
      when={available()}
      fallback={
        <SettingsNote>
          <Trans>Applications are not available on this Zrzur server.</Trans>
        </SettingsNote>
      }
    >
      <Column gap="lg">
        <SettingsSection>
          <SettingsRow
            icon={<Icon name="clipboard-check" size={20} />}
            title={<Trans>Applications in this server</Trans>}
            description={
              <Trans>
                Members fill in your forms to apply, for example to join the
                staff. Reviewers accept or refuse, and accepting gives roles.
              </Trans>
            }
            disabled={!canManage() || pending()}
            onClick={flip}
            control={(ids) => (
              <Toggle
                checked={stored().enabled}
                disabled={!canManage() || pending()}
                onChange={flip}
                aria-labelledby={ids.labelId}
                aria-describedby={ids.descriptionId}
                data-testid="applications-switch"
              />
            )}
          />
        </SettingsSection>

        <SettingsSection
          title={<Trans>Reviewers</Trans>}
          description={
            <Trans>
              Members with these roles read and decide applications. People who
              can manage the server always can. A form can add its own
              reviewers.
            </Trans>
          }
        >
          <Inside>
            <RoleChips
              server={props.server}
              chosen={draft().reviewer_roles}
              disabled={!canManage()}
              onChange={(reviewer_roles) =>
                setDraft((now) => ({ ...now, reviewer_roles }))
              }
            />
          </Inside>
          <SettingsRow
            icon={<Icon name="clock-counter-clockwise" size={20} />}
            title={<Trans>Log channel</Trans>}
            description={
              <Trans>
                New applications and every decision are written here.
              </Trans>
            }
            control={(ids) => (
              <SelectWidth>
                <FloatingSelect
                  aria-labelledby={ids.labelId}
                  value={draft().log_channel || "none"}
                  disabled={!canManage()}
                  onChange={(e) => {
                    const value = e.currentTarget.value;
                    setDraft((now) => ({
                      ...now,
                      log_channel: value === "none" ? null : value,
                    }));
                  }}
                >
                  <MenuItem value="none">
                    <Trans>No log channel</Trans>
                  </MenuItem>
                  <For each={textChannels()}>
                    {(channel) => (
                      <MenuItem
                        value={channel.id}
                      >{`#${channel.name}`}</MenuItem>
                    )}
                  </For>
                </FloatingSelect>
              </SelectWidth>
            )}
          />
        </SettingsSection>

        <SettingsSection
          title={<Trans>Forms</Trans>}
          description={
            <Trans>
              Each form has its questions, the roles it gives and who may apply.
              Post its panel in a channel so members find the Apply button.
            </Trans>
          }
          aside={
            <Button
              size="sm"
              shape="square"
              isDisabled={!canManage() || atLimit()}
              data-testid="applications-new-form"
              onPress={() => navigate("applications/new")}
            >
              <Icon name="plus" size={16} />
              <Trans>New form</Trans>
            </Button>
          }
        >
          <Show
            when={forms().length}
            fallback={
              <SettingsRow
                icon={<Icon name="file-text" size={20} />}
                title={<Trans>No forms yet</Trans>}
                description={
                  <Trans>
                    Make a form for what people can apply for: staff, a team, a
                    partnership.
                  </Trans>
                }
              />
            }
          >
            <For each={forms()}>
              {(form) => (
                <SettingsRow
                  icon={<Icon name="file-text" size={20} />}
                  title={form.title}
                  description={[
                    t`${plural(questionsOf(form.form).length, {
                      one: "# question",
                      other: "# questions",
                    })}`,
                    form.open ? t`Open` : t`Closed`,
                    form.panel?.channel
                      ? t`Panel in #${props.server.channels.find((c) => c.id === form.panel!.channel)?.name ?? "…"}`
                      : undefined,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  navigational
                  onClick={() => navigate(`applications/${form._id}`)}
                />
              )}
            </For>
          </Show>
          <Inside data-compact="">
            <LimitHint
              max={formLimit().max}
              raised={formLimit().raised}
              server={props.server}
              onOpen={() => navigate("wings")}
              testId="applications-forms-limit"
            />
          </Inside>
        </SettingsSection>

        <Show when={error()}>
          <SettingsNote>
            <TranslatedError error={error()} />
          </SettingsNote>
        </Show>
      </Column>
    </Show>
  );
}

/** The padded inside of a settings card, for what is not a row */
const Inside = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "16px",
    padding: "16px",
    _phone: { padding: "12px" },
    "&[data-compact]": { paddingBlock: "8px 12px", gap: "8px" },
    "&[data-compact]:empty": { display: "none" },
  },
});

const SelectWidth = styled("div", {
  base: { width: "min(260px, 100%)" },
});
