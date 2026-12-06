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
  SettingsNote,
  SettingsRow,
  SettingsSection,
  TextField,
} from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { createRoom } from "./api";

const MAX_ROOMS = 10;

/**
 * Ticket rooms: channels where members open tickets, shown with a ticket
 * icon in the channel list. Everyone reads a room, only managers write
 * there: a panel in it is the way in. A new room is made here; an existing
 * channel can be made one too. Letting go keeps the channel.
 */
export function TicketRooms(props: {
  server: Server;
  rooms: string[];
  reload: () => Promise<void>;
  /** Save the rooms as they are to be */
  setRooms: (rooms: string[]) => Promise<void>;
}) {
  const { t } = useLingui();
  const client = useClient();
  const [name, setName] = createSignal("");
  const [category, setCategory] = createSignal("");
  const [existing, setExisting] = createSignal("");
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal<unknown>();

  const rooms = () =>
    props.rooms
      .map((id) => props.server.channels.find((c) => c.id === id))
      .filter((c) => !!c);
  // a plain text channel that is no room yet
  const others = () =>
    props.server.channels.filter(
      (c) =>
        c.type === "TextChannel" && !c.ticket && !props.rooms.includes(c.id),
    );

  async function run(work: () => Promise<void>) {
    setPending(true);
    setError(undefined);
    try {
      await work();
    } catch (err) {
      setError(err);
    } finally {
      setPending(false);
    }
  }

  const make = () =>
    run(async () => {
      await createRoom(client(), props.server.id, {
        name: name().trim(),
        ...(category() ? { category: category() } : {}),
      });
      setName("");
      await props.reload();
    });

  return (
    <SettingsSection
      title={<Trans>Ticket rooms</Trans>}
      description={
        <Trans>
          A ticket room is a channel only for opening tickets: it has a ticket
          icon, everyone reads it and nobody but the managers writes there. Put
          a panel in it. Panels can also go in any other channel.
        </Trans>
      }
    >
      <For each={rooms()}>
        {(room) => (
          <SettingsRow
            icon={<Icon name="ticket" size={20} />}
            title={`#${room!.name}`}
            control={() => (
              <Button
                size="sm"
                variant="text"
                isDisabled={pending()}
                onPress={() =>
                  void run(() =>
                    props.setRooms(props.rooms.filter((id) => id !== room!.id)),
                  )
                }
              >
                <Trans>Not a room any more</Trans>
              </Button>
            )}
          />
        )}
      </For>
      <Inside>
        <Show when={!rooms().length}>
          <SettingsNote>
            <Trans>No ticket rooms yet.</Trans>
          </SettingsNote>
        </Show>
        <Show when={rooms().length < MAX_ROOMS}>
          <Make>
            <div>
              <FieldLabel>
                <Trans>New ticket room</Trans>
              </FieldLabel>
              <TextField
                aria-label={t`New ticket room`}
                maxlength={32}
                value={name()}
                placeholder={t`open-a-ticket`}
                data-testid="room-name"
                onInput={(e) => setName(e.currentTarget.value)}
              />
            </div>
            <div>
              <FieldLabel>
                <Trans>In category</Trans>
              </FieldLabel>
              <FloatingSelect
                aria-label={t`In category`}
                value={category() || "none"}
                onChange={(e) => {
                  const value = e.currentTarget.value;
                  setCategory(value === "none" ? "" : value);
                }}
              >
                <MenuItem value="none">
                  <Trans>No category</Trans>
                </MenuItem>
                <For each={props.server.categories ?? []}>
                  {(c) => <MenuItem value={c.id}>{c.title}</MenuItem>}
                </For>
              </FloatingSelect>
            </div>
            <Button
              isDisabled={pending() || !name().trim()}
              data-testid="room-create"
              onPress={() => void make()}
            >
              <Trans>Make the room</Trans>
            </Button>
          </Make>
          <Show when={others().length}>
            <Make>
              <div>
                <FieldLabel>
                  <Trans>Or make a channel you have a ticket room</Trans>
                </FieldLabel>
                <FloatingSelect
                  aria-label={t`Or make a channel you have a ticket room`}
                  value={existing() || "none"}
                  onChange={(e) => {
                    const value = e.currentTarget.value;
                    setExisting(value === "none" ? "" : value);
                  }}
                >
                  <MenuItem value="none">
                    <Trans>Choose a channel</Trans>
                  </MenuItem>
                  <For each={others()}>
                    {(c) => <MenuItem value={c.id}>#{c.name}</MenuItem>}
                  </For>
                </FloatingSelect>
              </div>
              <Button
                variant="tonal"
                isDisabled={pending() || !existing()}
                onPress={() =>
                  void run(async () => {
                    await props.setRooms([...props.rooms, existing()]);
                    setExisting("");
                  })
                }
              >
                <Trans>Make it a room</Trans>
              </Button>
            </Make>
          </Show>
        </Show>
        <Show when={error()}>
          <div role="alert">
            <TranslatedError error={error()} />
          </div>
        </Show>
      </Inside>
    </SettingsSection>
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

const Make = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
    gap: "12px",
    // the fields line up by their boxes, whatever their labels
    alignItems: "end",
    "&:has(> :nth-child(2):last-child)": {
      gridTemplateColumns: "minmax(0, 1fr) auto",
    },
    "& > button": { minHeight: "44px" },
    // three parts: the button under the two fields, at the end
    "& > :nth-child(3)": { gridColumn: "1 / -1", justifySelf: "end" },
    _phone: { gridTemplateColumns: "minmax(0, 1fr) !important" },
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
