import { For, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { TranslatedError } from "@revolt/i18n/errors";
import {
  Button,
  FloatingSelect,
  MenuItem,
  Segmented,
  SettingsNote,
  SettingsRow,
  SettingsSection,
  Text,
  TextField,
} from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import {
  type Panel,
  type PanelBody,
  createPanel,
  deletePanel,
  editPanel,
  loadPanelMessage,
} from "./api";
import { type Design, type Kind, clean, problems } from "./design";
import { MessageStudio } from "./MessageStudio";
import { TicketCounter, ticketLimit, useServerPerks } from "./perks";
import { templates } from "./templates";

const MAX_PANELS = 10;

/**
 * Panels: messages the server posts in its channels, designed by its
 * managers, with buttons or a menu that open a ticket. A list of them, and
 * the studio to make or change one; publishing posts (or updates) the
 * message at once.
 */
export function TicketPanels(props: {
  server: Server;
  /** The ticket rooms: where a panel goes first */
  rooms: string[];
  panels: Panel[];
  /** The kinds as saved: a panel can only open kinds the server has */
  kinds: Kind[];
  /** Kinds changed and not saved yet */
  kindsUnsaved: boolean;
  /** The server has a ticket bot */
  bot?: boolean;
  reload: () => Promise<void>;
}) {
  const { t } = useLingui();
  const client = useClient();
  // panels the server's level allows (proposal 0007)
  const perks = useServerPerks(() => props.server);
  const panelLimit = () => ticketLimit(perks(), "ticket_panels", MAX_PANELS);
  const [editing, setEditing] = createSignal<Panel | "new">();
  const [name, setName] = createSignal("");
  const [channel, setChannel] = createSignal("");
  const [design, setDesign] = createSignal<Design>({
    content: "",
    components: [],
  });
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal<unknown>();
  const [confirm, setConfirm] = createSignal<string>();
  // in a ticket room, or in any channel
  const [where, setWhere] = createSignal<"room" | "any">("room");

  const allChannels = () =>
    props.server.channels.filter((c) => c.type === "TextChannel" && !c.ticket);
  const roomChannels = () =>
    allChannels().filter((c) => props.rooms.includes(c.id));
  const channels = () => (where() === "room" ? roomChannels() : allChannels());
  /** Where a panel starts: its room, else the first room, else any channel */
  function placeIn(id: string) {
    const inRoom = props.rooms.includes(id) || (!id && roomChannels().length);
    setWhere(inRoom ? "room" : "any");
    setChannel(
      id || (inRoom ? roomChannels()[0].id : allChannels()[0]?.id) || "",
    );
  }
  const channelName = (id: string) =>
    props.server.channels.find((c) => c.id === id)?.name ??
    t`(deleted channel)`;

  const words = () => ({
    panelTitle: t`Need help?`,
    panelBody: t`Choose what it is about and a private channel opens between you and our team.`,
    panelPick: t`What is it about?`,
    openButton: t`Open a ticket`,
    deskTitle: t`${"{server.name}"} support`,
    deskFooter: t`Only you and the team see your ticket.`,
    welcomeTitle: "",
    welcomeBody: "",
    actionsPick: "",
    close: "",
    claim: "",
    transcript: "",
  });

  async function start(panel: Panel | "new") {
    setError(undefined);
    setConfirm(undefined);
    if (panel === "new") {
      setName(t`Support`);
      placeIn("");
      // the menu when there are kinds, a button when not
      const first = templates("panel", props.kinds, words(), {
        card: "",
        buttons: "",
        menu: "",
        plain: "",
        desk: "desk",
      })[0];
      setDesign({ content: "", components: first.build() });
      setEditing("new");
      return;
    }
    setPending(true);
    try {
      const posted = await loadPanelMessage(client(), panel);
      setName(panel.name);
      placeIn(panel.channel);
      setDesign(posted ?? { content: "", components: [] });
      setEditing(panel);
    } finally {
      setPending(false);
    }
  }

  const issues = () =>
    problems(
      design(),
      "panel",
      props.kinds,
      {
        empty: "empty",
        tooMany: "x",
        tooLong: "x",
        noLabel: "x",
        badLink: "x",
        emptyText: "x",
        noOptions: "x",
        noImage: "x",
        oneMenu: "x",
        noOpen: "x",
        needsBot: "x",
      },
      props.bot,
    );
  const ready = () =>
    !!name().trim() && !!channel() && !issues().length && !props.kindsUnsaved;

  async function publish() {
    const target = editing();
    if (!target || !ready()) return;
    setPending(true);
    setError(undefined);
    const body: PanelBody = {
      name: name().trim(),
      channel: channel(),
      ...(design().content.trim() ? { content: design().content } : {}),
      components: clean(design().components),
    };
    try {
      if (target === "new") await createPanel(client(), props.server.id, body);
      else await editPanel(client(), props.server.id, target.id, body);
      await props.reload();
      setEditing(undefined);
    } catch (err) {
      setError(err);
    } finally {
      setPending(false);
    }
  }

  async function remove(panel: Panel) {
    setPending(true);
    setError(undefined);
    try {
      await deletePanel(client(), props.server.id, panel.id);
      await props.reload();
      setConfirm(undefined);
    } catch (err) {
      setError(err);
    } finally {
      setPending(false);
    }
  }

  return (
    <Show
      when={editing()}
      fallback={
        <SettingsSection
          title={<Trans>Panels</Trans>}
          description={
            <Trans>
              A panel is a message the server posts in a channel, designed by
              you, with buttons or a menu that open a ticket.
            </Trans>
          }
        >
          <For each={props.panels}>
            {(panel) => (
              <Show
                when={confirm() === panel.id}
                fallback={
                  <SettingsRow
                    icon={<Icon name="megaphone" size={20} />}
                    title={panel.name}
                    description={`#${channelName(panel.channel)}`}
                    control={() => (
                      <RowActions>
                        <Button
                          size="sm"
                          variant="tonal"
                          isDisabled={pending()}
                          data-testid={`panel-edit-${panel.id}`}
                          onPress={() => void start(panel)}
                        >
                          <Trans>Edit</Trans>
                        </Button>
                        <Button
                          size="sm"
                          variant="text"
                          isDisabled={pending()}
                          onPress={() => setConfirm(panel.id)}
                        >
                          <Trans>Delete</Trans>
                        </Button>
                      </RowActions>
                    )}
                  />
                }
              >
                <Inside>
                  <Text size="small">
                    <Trans>
                      Delete “{panel.name}” and its message in #
                      {channelName(panel.channel)}? Open tickets stay.
                    </Trans>
                  </Text>
                  <RowActions>
                    <Button
                      size="sm"
                      variant="text"
                      onPress={() => setConfirm(undefined)}
                    >
                      <Trans>Cancel</Trans>
                    </Button>
                    <Button
                      size="sm"
                      variant="_error"
                      isDisabled={pending()}
                      onPress={() => void remove(panel)}
                    >
                      <Trans>Delete panel</Trans>
                    </Button>
                  </RowActions>
                </Inside>
              </Show>
            )}
          </For>
          <Inside>
            <Show when={!props.panels.length}>
              <SettingsNote>
                <Trans>No panels yet.</Trans>
              </SettingsNote>
            </Show>
            <TicketCounter
              server={props.server}
              used={props.panels.length}
              max={panelLimit().max}
              raised={panelLimit().raised}
              testId="tickets-panels-count"
            />
            <Show when={props.panels.length < panelLimit().max}>
              <div>
                <Button
                  size="sm"
                  isDisabled={pending() || !allChannels().length}
                  data-testid="panel-new"
                  onPress={() => void start("new")}
                >
                  <Trans>New panel</Trans>
                </Button>
              </div>
            </Show>
            <Show when={error()}>
              <div role="alert">
                <TranslatedError error={error()} />
              </div>
            </Show>
          </Inside>
        </SettingsSection>
      }
    >
      <SettingsSection
        title={
          editing() === "new" ? (
            <Trans>New panel</Trans>
          ) : (
            <Trans>Edit panel</Trans>
          )
        }
      >
        <Inside>
          <Pair>
            <TextField
              label={t`Name (only managers see it)`}
              maxlength={32}
              value={name()}
              data-testid="panel-name"
              onInput={(e) => setName(e.currentTarget.value)}
            />
            <div>
              <FieldLabel>
                <Trans>Channel to post it in</Trans>
              </FieldLabel>
              <Where>
                <Segmented
                  aria-label={t`Where it goes`}
                  value={where()}
                  onChange={(value) => {
                    setWhere(value);
                    if (!channels().some((c) => c.id === channel()))
                      setChannel(channels()[0]?.id ?? "");
                  }}
                  options={[
                    { value: "room", label: t`A ticket room` },
                    { value: "any", label: t`Any channel` },
                  ]}
                />
              </Where>
              <Show
                when={channels().length}
                fallback={
                  <Hint>
                    <Trans>
                      No ticket room yet: make one above, or choose Any channel.
                    </Trans>
                  </Hint>
                }
              >
                <FloatingSelect
                  aria-label={t`Channel to post it in`}
                  value={channel()}
                  onChange={(e) => setChannel(e.currentTarget.value)}
                >
                  <For each={channels()}>
                    {(c) => <MenuItem value={c.id}>#{c.name}</MenuItem>}
                  </For>
                </FloatingSelect>
              </Show>
            </div>
          </Pair>

          <Show when={props.kindsUnsaved}>
            <Notice>
              <Icon name="info" size={16} />
              <Trans>
                Save your kinds of ticket first: a panel opens the kinds the
                server has saved.
              </Trans>
            </Notice>
          </Show>

          <MessageStudio
            place="panel"
            value={design()}
            onChange={setDesign}
            kinds={props.kinds}
            server={props.server}
            disabled={pending()}
            bot={props.bot}
          />

          <Show when={error()}>
            <div role="alert">
              <TranslatedError error={error()} />
            </div>
          </Show>
          <RowActions>
            <Button
              variant="text"
              isDisabled={pending()}
              onPress={() => setEditing(undefined)}
            >
              <Trans>Cancel</Trans>
            </Button>
            <Button
              isDisabled={pending() || !ready()}
              data-testid="panel-publish"
              onPress={() => void publish()}
            >
              <Show
                when={editing() === "new"}
                fallback={<Trans>Save and update the message</Trans>}
              >
                <Trans>Post the panel</Trans>
              </Show>
            </Button>
          </RowActions>
        </Inside>
      </SettingsSection>
    </Show>
  );
}

const Inside = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "16px",
    padding: "16px",
    _phone: { padding: "12px" },
  },
});

const Pair = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
    gap: "12px",
    alignItems: "start",
    _phone: { gridTemplateColumns: "minmax(0, 1fr)" },
  },
});

const FieldLabel = styled("span", {
  base: {
    display: "block",
    marginBottom: "6px",
    fontSize: "12px",
    fontWeight: 700,
    color: "var(--z-fg-secondary)",
  },
});

const RowActions = styled("div", {
  base: {
    display: "flex",
    justifyContent: "flex-end",
    flexWrap: "wrap",
    gap: "8px",
  },
});

const Notice = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "10px 12px",
    borderRadius: "8px",
    background: "color-mix(in srgb, var(--z-accent) 12%, transparent)",
    fontSize: "13px",
    color: "var(--z-fg-primary)",
  },
});

const Where = styled("div", {
  base: { marginBottom: "8px" },
});

const Hint = styled("span", {
  base: { fontSize: "13px", color: "var(--z-fg-secondary)" },
});
