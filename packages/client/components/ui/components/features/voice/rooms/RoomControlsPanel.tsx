import {
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createSignal,
  on,
  onCleanup,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { Channel } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { Icon } from "@revolt/ui/icons/Icon";

import {
  type FoundState,
  foundState,
  isRoomMuted,
  roomActions,
  roomGuests,
  roomRemoved,
  roomRole,
} from "./roomAccess";

/** People shown for one search */
const RESULTS = 6;
/** Typing pause before the search runs */
const SEARCH_DELAY = 250;

/**
 * Everything the owner of a temporary room (or a moderator) does with it, in
 * one small panel right at the call. Nobody else gets it: the server refuses
 * every control to anyone else, also to the people inside.
 *
 * [ name of the room                ] [Save]
 * People at most   [-]  no limit  [+]
 * [lock] Locked   only the people you let in can join        ( o)
 * [eye]  Hidden   only the people you let in can see it      ( o)
 * In the room:    name     [mute] [remove] [hand over]
 * Let someone in: [ find a member       ]
 *                 name  · in another room      [Let in]
 * Let in:         name                         [Take back]
 * Removed:        name                         [Let in again]
 */
export default function RoomControlsPanel(props: {
  channel: Channel;
  /** shown inside a dialog that has its own title */
  bare?: boolean;
  onClose?: () => void;
}) {
  const { t } = useLingui();
  const client = useClient();
  const { showError } = useModals();
  /** the action running now, by key: one at a time */
  const [pending, setPending] = createSignal<string>();
  const [query, setQuery] = createSignal("");
  const [found, setFound] = createSignal<string[]>([]);
  const [searching, setSearching] = createSignal(false);
  const [searched, setSearched] = createSignal(false);
  const [notice, setNotice] = createSignal("");
  // eslint-disable-next-line solid/reactivity
  const [name, setName] = createSignal(props.channel.name ?? "");

  // someone else renamed it meanwhile: show what it is called now
  createEffect(
    on(
      () => props.channel.name,
      (now) => setName(now ?? ""),
      { defer: true },
    ),
  );

  const me = () => client().user?.id;
  const role = () => roomRole(props.channel, me());
  // handed over, or the room is gone: the controls are no longer yours
  createEffect(on(role, (now) => !now && props.onClose?.(), { defer: true }));

  const ownerId = () => props.channel.temporaryForId;
  const serverId = () => props.channel.serverId!;
  const nameOf = (id: string) =>
    client().serverMembers.getByKey({ server: serverId(), user: id })
      ?.displayName ??
    client().users.get(id)?.displayName ??
    client().users.get(id)?.username ??
    t`Someone`;

  const limit = () => props.channel.voice?.maxUsers ?? 0;
  const locked = () => !!props.channel.voice?.locked;
  const hidden = () => !!props.channel.voice?.hidden;
  const inside = () =>
    [...props.channel.voiceParticipants.keys()].filter(
      (id) => id !== me() && !client().users.get(id)?.bot,
    );
  const guests = () =>
    roomGuests(props.channel).filter(
      (id) => !props.channel.voiceParticipants.has(id),
    );
  const removed = () => roomRemoved(props.channel);
  const actions = () => roomActions(client(), props.channel);

  async function run(
    key: string,
    action: () => Promise<unknown>,
    done?: string,
  ) {
    if (pending()) return;
    setPending(key);
    setNotice("");
    try {
      await action();
      if (done) setNotice(done);
    } catch (error) {
      showError(error);
    } finally {
      setPending();
    }
  }
  const busy = (key?: string) =>
    key ? pending() === key : pending() !== undefined;

  const rename = () => {
    const next = name().trim();
    if (!next || next === props.channel.name) return;
    void run("rename", () => props.channel.edit({ name: next }), t`Saved.`);
  };

  /** 0 takes the limit away; the server caps the rest */
  const setLimit = (next: number) =>
    void run("limit", () =>
      props.channel.edit({
        voice: { max_users: Math.max(0, Math.min(99, next)) },
      }),
    );

  // live search: runs after a short pause, and only the latest answer counts
  let timer: ReturnType<typeof setTimeout> | undefined;
  let asked = 0;
  onCleanup(() => clearTimeout(timer));
  async function search(text: string) {
    const ask = ++asked;
    if (!text) {
      setFound([]);
      setSearched(false);
      setSearching(false);
      return;
    }
    setSearching(true);
    try {
      const result = await props.channel.server!.queryMembersExperimental(text);
      if (ask !== asked) return;
      setFound(
        result.members
          .map((member) => member.id.user)
          .filter((id) => id !== me() && !client().users.get(id)?.bot)
          .slice(0, RESULTS),
      );
      setSearched(true);
    } catch (error) {
      if (ask === asked) showError(error);
    } finally {
      if (ask === asked) setSearching(false);
    }
  }
  const typed = (text: string) => {
    setQuery(text);
    clearTimeout(timer);
    timer = setTimeout(() => void search(text.trim()), SEARCH_DELAY);
  };

  const stateOf = (id: string): FoundState =>
    foundState(props.channel, id, props.channel.server?.channels ?? []);

  const letIn = (id: string) =>
    void run(
      `in-${id}`,
      () => props.channel.addRoomGuest(id),
      t`${nameOf(id)} can join now.`,
    );

  const switchRow = (
    icon: "lock-simple" | "eye-slash",
    title: string,
    line: () => string,
    isOn: () => boolean,
    change: () => Promise<unknown>,
    testId: string,
  ) => (
    <SwitchRow
      type="button"
      role="switch"
      aria-checked={isOn()}
      aria-disabled={busy()}
      aria-busy={busy(testId)}
      data-testid={testId}
      onClick={() => void run(testId, change)}
    >
      {/* one icon per row, so the rows line up; the switch tells the state */}
      <Icon name={icon} size={20} />
      <SwitchText>
        <strong>{title}</strong>
        <span>{line()}</span>
      </SwitchText>
      <Knob data-on={isOn() ? "" : undefined} aria-hidden="true" />
    </SwitchRow>
  );

  return (
    <Box
      data-room-controls
      data-bare={props.bare ? "" : undefined}
      role={props.bare ? undefined : "dialog"}
      aria-label={role() === "moderator" ? t`Moderate room` : t`Your room`}
      onKeyDown={(event: KeyboardEvent) => {
        if (event.key === "Escape" && !props.bare) {
          event.stopPropagation();
          props.onClose?.();
        }
      }}
    >
      <Show when={!props.bare}>
        <Head>
          <HeadTitle>
            <Show
              when={role() === "moderator"}
              fallback={<Trans>Your room</Trans>}
            >
              <Trans>Moderate room</Trans>
            </Show>
          </HeadTitle>
          <Close
            type="button"
            aria-label={t`Close`}
            onClick={() => props.onClose?.()}
          >
            <Icon name="x" size={16} />
          </Close>
        </Head>
      </Show>
      <Show when={role() === "moderator" && !props.bare}>
        <Empty data-testid="room-moderating">
          <Trans>You are moderating {nameOf(ownerId() ?? "")}'s room.</Trans>
        </Empty>
      </Show>

      <NameRow
        onSubmit={(event) => {
          event.preventDefault();
          rename();
        }}
      >
        <NameInput
          aria-label={t`Room name`}
          maxlength={32}
          value={name()}
          data-testid="room-name"
          onInput={(event) => setName(event.currentTarget.value)}
        />
        <Small
          type="submit"
          aria-disabled={
            busy() || !name().trim() || name().trim() === props.channel.name
          }
          data-testid="room-rename"
        >
          <Trans>Save</Trans>
        </Small>
      </NameRow>

      {/* the room's settings in one box, as on a settings page */}
      <Settings>
        <LimitRow>
          <Icon name="users-three" size={20} />
          <SwitchText>
            <strong id="room-limit-label">
              <Trans>People at most</Trans>
            </strong>
            <span data-testid="room-limit" aria-live="polite">
              {limit() || t`No limit`}
            </span>
          </SwitchText>
          <Stepper role="group" aria-labelledby="room-limit-label">
            <Step
              type="button"
              aria-label={t`Fewer people`}
              aria-disabled={busy() || limit() === 0}
              data-testid="room-limit-less"
              onClick={() => !busy() && limit() > 0 && setLimit(limit() - 1)}
            >
              <Icon name="minus" size={16} />
            </Step>
            <Step
              type="button"
              aria-label={t`More people`}
              aria-disabled={busy() || limit() >= 99}
              data-testid="room-limit-more"
              onClick={() =>
                !busy() &&
                limit() < 99 &&
                setLimit(limit() === 0 ? 2 : limit() + 1)
              }
            >
              <Icon name="plus" size={16} />
            </Step>
          </Stepper>
        </LimitRow>

        {switchRow(
          "lock-simple",
          t`Locked`,
          () =>
            locked()
              ? t`Only you and the people you let in can join. People already inside stay.`
              : t`Anyone in the server who can see the room can join.`,
          locked,
          () => props.channel.editRoom({ locked: !locked() }),
          "room-lock",
        )}
        {switchRow(
          "eye-slash",
          t`Hidden`,
          () =>
            hidden()
              ? t`Only you and the people you let in can see the room.`
              : t`The room shows in the channel list.`,
          hidden,
          () => props.channel.editRoom({ hidden: !hidden() }),
          "room-hide",
        )}
      </Settings>

      <Show when={inside().length}>
        <Group>
          <GroupTitle id="room-inside">
            <Trans>In the room</Trans>
          </GroupTitle>
          <List aria-labelledby="room-inside">
            <For each={inside()}>
              {(id) => (
                <Person data-testid={`room-person-${id}`}>
                  <PersonName>
                    {nameOf(id)}
                    <Show when={id === ownerId()}>
                      <Tag>
                        <Trans>Owner</Trans>
                      </Tag>
                    </Show>
                    <Show when={isRoomMuted(props.channel, id)}>
                      <Tag data-testid={`room-muted-${id}`}>
                        <Trans>Muted here</Trans>
                      </Tag>
                    </Show>
                  </PersonName>
                  <Show when={id !== ownerId()}>
                    <IconButton
                      type="button"
                      aria-disabled={busy()}
                      aria-busy={busy(`mute-${id}`)}
                      aria-pressed={isRoomMuted(props.channel, id)}
                      aria-label={
                        isRoomMuted(props.channel, id)
                          ? t`Unmute ${nameOf(id)} in this room`
                          : t`Mute ${nameOf(id)} in this room`
                      }
                      title={
                        isRoomMuted(props.channel, id)
                          ? t`Unmute in this room`
                          : t`Mute in this room`
                      }
                      data-testid={`room-mute-${id}`}
                      onClick={() =>
                        void run(`mute-${id}`, () =>
                          isRoomMuted(props.channel, id)
                            ? actions().unmute(id)
                            : actions().mute(id),
                        )
                      }
                    >
                      <Icon
                        name={
                          isRoomMuted(props.channel, id)
                            ? "microphone-slash"
                            : "microphone"
                        }
                        size={16}
                      />
                    </IconButton>
                    <IconButton
                      type="button"
                      data-tone="danger"
                      aria-disabled={busy()}
                      aria-busy={busy(`remove-${id}`)}
                      aria-label={t`Remove ${nameOf(id)} from the room`}
                      title={t`Remove from the room`}
                      data-testid={`room-remove-${id}`}
                      onClick={() =>
                        void run(
                          `remove-${id}`,
                          () => actions().remove(id),
                          t`${nameOf(id)} was removed and can't come back until you let them in.`,
                        )
                      }
                    >
                      <Icon name="user-minus" size={16} />
                    </IconButton>
                    <Small
                      type="button"
                      aria-disabled={busy()}
                      aria-busy={busy(`give-${id}`)}
                      aria-label={t`Hand the room over to ${nameOf(id)}`}
                      data-testid={`room-give-${id}`}
                      onClick={() =>
                        void run(`give-${id}`, async () => {
                          await props.channel.editRoom({ owner: id });
                        })
                      }
                    >
                      <Icon name="crown" size={14} />
                      <Trans>Hand over</Trans>
                    </Small>
                  </Show>
                </Person>
              )}
            </For>
          </List>
        </Group>
      </Show>

      <Group>
        <GroupTitle id="room-find-label">
          <Trans>Let someone in</Trans>
        </GroupTitle>
        <SearchRow>
          <Icon name="magnifying-glass" size={16} />
          <SearchInput
            type="search"
            aria-labelledby="room-find-label"
            aria-describedby="room-find-help"
            placeholder={t`Find a member of this server`}
            maxlength={64}
            autocomplete="off"
            value={query()}
            data-testid="room-find"
            onInput={(event) => typed(event.currentTarget.value)}
            onKeyDown={(event: KeyboardEvent) => {
              if (event.key === "Enter") {
                event.preventDefault();
                clearTimeout(timer);
                void search(query().trim());
              }
            }}
          />
        </SearchRow>
        <Empty id="room-find-help">
          <Trans>
            The people you let in can join and see the room while it is locked
            or hidden.
          </Trans>
        </Empty>
        <List aria-live="polite" aria-busy={searching()}>
          <For each={found()}>
            {(id) => (
              <Person data-testid={`room-found-${id}`}>
                <PersonName>
                  {nameOf(id)}
                  <FoundNote state={stateOf(id)} />
                </PersonName>
                <Switch>
                  <Match
                    when={
                      stateOf(id).kind === "free" ||
                      stateOf(id).kind === "elsewhere" ||
                      stateOf(id).kind === "removed"
                    }
                  >
                    <Small
                      type="button"
                      aria-disabled={busy()}
                      aria-busy={busy(`in-${id}`)}
                      aria-label={t`Let ${nameOf(id)} in`}
                      data-testid={`room-let-in-${id}`}
                      onClick={() => letIn(id)}
                    >
                      <Show
                        when={stateOf(id).kind === "removed"}
                        fallback={<Trans>Let in</Trans>}
                      >
                        <Trans>Let in again</Trans>
                      </Show>
                    </Small>
                  </Match>
                </Switch>
              </Person>
            )}
          </For>
        </List>
        <Show when={searching() && !found().length}>
          <Empty>
            <Trans>Searching…</Trans>
          </Empty>
        </Show>
        <Show when={searched() && !searching() && !found().length}>
          <Empty>
            <Trans>Nobody in this server by that name.</Trans>
          </Empty>
        </Show>
      </Group>

      <Show when={guests().length}>
        <Group>
          <GroupTitle id="room-guests">
            <Trans>People you let in</Trans>
          </GroupTitle>
          <List aria-labelledby="room-guests">
            <For each={guests()}>
              {(id) => (
                <Person>
                  <PersonName>{nameOf(id)}</PersonName>
                  <Small
                    type="button"
                    aria-disabled={busy()}
                    aria-busy={busy(`out-${id}`)}
                    aria-label={t`Take back ${nameOf(id)}'s invitation`}
                    onClick={() =>
                      void run(`out-${id}`, () =>
                        props.channel.removeRoomGuest(id),
                      )
                    }
                  >
                    <Trans>Take back</Trans>
                  </Small>
                </Person>
              )}
            </For>
          </List>
        </Group>
      </Show>

      <Show when={removed().length}>
        <Group>
          <GroupTitle id="room-removed">
            <Trans>Removed from the room</Trans>
          </GroupTitle>
          <List aria-labelledby="room-removed">
            <For each={removed()}>
              {(id) => (
                <Person>
                  <PersonName>{nameOf(id)}</PersonName>
                  <Small
                    type="button"
                    aria-disabled={busy()}
                    aria-busy={busy(`in-${id}`)}
                    aria-label={t`Let ${nameOf(id)} in again`}
                    onClick={() => letIn(id)}
                  >
                    <Trans>Let in again</Trans>
                  </Small>
                </Person>
              )}
            </For>
          </List>
        </Group>
      </Show>

      <Status role="status" aria-live="polite">
        {notice()}
      </Status>
    </Box>
  );
}

/** Where a person found by the search is, seen from this room */
function FoundNote(props: { state: FoundState }) {
  return (
    <Switch>
      <Match when={props.state.kind === "owner"}>
        <Tag>
          <Trans>Owner</Trans>
        </Tag>
      </Match>
      <Match when={props.state.kind === "here"}>
        <Tag>
          <Trans>In the room</Trans>
        </Tag>
      </Match>
      <Match when={props.state.kind === "letIn"}>
        <Tag data-on="">
          <Trans>Can join</Trans>
        </Tag>
      </Match>
      <Match when={props.state.kind === "removed"}>
        <Tag>
          <Trans>Removed</Trans>
        </Tag>
      </Match>
      <Match
        when={
          props.state.kind === "elsewhere" &&
          (props.state as { room: string }).room
        }
      >
        {(room) => (
          <Tag>
            <Trans>In {room()}</Trans>
          </Tag>
        )}
      </Match>
    </Switch>
  );
}

const Box = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    padding: "12px",
    maxHeight: "min(70vh, 560px)",
    overflowY: "auto",
    // the same chrome as the call card it opens above, so the two read as
    // one piece
    borderRadius: "var(--z-box-radius)",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
    boxShadow: "var(--z-box-shadow)",
    color: "var(--z-fg-primary)",
    fontSize: "14px",
    "&[data-bare]": {
      padding: 0,
      border: "none",
      background: "none",
      boxShadow: "none",
      maxHeight: "none",
    },
  },
});

const Head = styled("div", {
  base: { display: "flex", alignItems: "center", gap: "8px" },
});

const HeadTitle = styled("strong", {
  base: { flex: 1, fontSize: "14px", fontWeight: 700 },
});

const Close = styled("button", {
  base: {
    display: "grid",
    placeItems: "center",
    width: "28px",
    height: "28px",
    border: "none",
    borderRadius: "6px",
    background: "none",
    color: "var(--z-fg-secondary)",
    cursor: "pointer",
    "--z-icon-color": "currentColor",
    _hover: { background: "var(--z-nav-hover)", color: "var(--z-fg-primary)" },
    _focusVisible: { outline: "2px solid var(--z-focus)" },
  },
});

const NameRow = styled("form", {
  base: { display: "flex", alignItems: "center", gap: "8px" },
});

const NameInput = styled("input", {
  base: {
    flex: 1,
    minWidth: 0,
    height: "36px",
    paddingInline: "12px",
    borderRadius: "8px",
    border: "1px solid transparent",
    background: "color-mix(in srgb, var(--z-fg-primary) 7%, transparent)",
    color: "var(--z-fg-primary)",
    fontFamily: "inherit",
    fontSize: "14px",
    _focusVisible: { outline: "2px solid var(--z-focus)" },
    _phone: { height: "44px" },
  },
});

const Small = styled("button", {
  base: {
    flexShrink: 0,
    height: "32px",
    paddingInline: "12px",
    border: "none",
    borderRadius: "8px",
    background: "color-mix(in srgb, var(--z-fg-primary) 7%, transparent)",
    color: "var(--z-fg-primary)",
    fontFamily: "inherit",
    fontSize: "13px",
    fontWeight: 600,
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    cursor: "pointer",
    "--z-icon-color": "currentColor",
    _hover: {
      background: "color-mix(in srgb, var(--z-fg-primary) 12%, transparent)",
    },
    _focusVisible: { outline: "2px solid var(--z-focus)" },
    "&[aria-disabled='true']": { opacity: 0.4, cursor: "not-allowed" },
    "&[aria-busy='true']": { opacity: 0.6, cursor: "progress" },
    _phone: { height: "44px" },
  },
});

/** the limit, lock and hidden rows: one box, a hairline between rows */
const Settings = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    borderRadius: "10px",
    border: "1px solid var(--z-card-border, var(--z-border-soft))",
    background: "var(--z-card-bg)",
    overflow: "hidden",
    "& > * + *": {
      borderTop: "1px solid var(--z-card-border, var(--z-border-soft))",
    },
  },
});

const LimitRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    minHeight: "52px",
    padding: "8px 12px",
    "--z-icon-color": "var(--z-fg-secondary)",
  },
});

const Stepper = styled("div", {
  base: { display: "flex", alignItems: "center", gap: "4px" },
});

const Step = styled("button", {
  base: {
    display: "grid",
    placeItems: "center",
    width: "32px",
    height: "32px",
    border: "none",
    borderRadius: "8px",
    background: "color-mix(in srgb, var(--z-fg-primary) 7%, transparent)",
    color: "var(--z-fg-primary)",
    cursor: "pointer",
    "--z-icon-color": "currentColor",
    _hover: {
      background: "color-mix(in srgb, var(--z-fg-primary) 12%, transparent)",
    },
    _focusVisible: { outline: "2px solid var(--z-focus)" },
    "&[aria-disabled='true']": { opacity: 0.4, cursor: "not-allowed" },
    _phone: { width: "44px", height: "44px" },
  },
});

const SwitchRow = styled("button", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    minHeight: "52px",
    padding: "8px 12px",
    border: "none",
    borderRadius: 0,
    background: "none",
    color: "inherit",
    fontFamily: "inherit",
    textAlign: "start",
    cursor: "pointer",
    "--z-icon-color": "var(--z-fg-secondary)",
    _hover: {
      background: "color-mix(in srgb, var(--z-fg-primary) 4%, transparent)",
    },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "-2px",
    },
    "&[aria-disabled='true']": { opacity: 0.6, cursor: "progress" },
  },
});

const SwitchText = styled("span", {
  base: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    "& strong": { fontSize: "14px", fontWeight: 600 },
    "& span": { fontSize: "12px", color: "var(--z-fg-secondary)" },
  },
});

const Knob = styled("span", {
  base: {
    flexShrink: 0,
    position: "relative",
    width: "36px",
    height: "20px",
    borderRadius: "999px",
    background: "color-mix(in srgb, var(--z-fg-primary) 18%, transparent)",
    transition: "background-color .15s ease",
    _after: {
      content: '""',
      position: "absolute",
      top: "2px",
      insetInlineStart: "2px",
      width: "16px",
      height: "16px",
      borderRadius: "50%",
      background: "var(--z-fg-secondary)",
      transition: "inset-inline-start .15s ease, background-color .15s ease",
    },
    "&[data-on]": { background: "var(--z-accent-fill, var(--z-accent))" },
    "&[data-on]::after": {
      insetInlineStart: "18px",
      background: "var(--z-on-accent, #fff)",
    },
  },
});

const Group = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "8px" },
});

const GroupTitle = styled("span", {
  base: { fontSize: "12px", fontWeight: 700, color: "var(--z-fg-secondary)" },
});

const Person = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    minHeight: "40px",
    paddingInlineStart: "12px",
    paddingInlineEnd: "4px",
    borderRadius: "8px",
    background: "color-mix(in srgb, var(--z-fg-primary) 5%, transparent)",
  },
});

const PersonName = styled("span", {
  base: {
    flex: 1,
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
});

const Empty = styled("span", {
  base: { fontSize: "12px", color: "var(--z-fg-secondary)" },
});

const List = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "6px" },
});

const Tag = styled("span", {
  base: {
    marginInlineStart: "8px",
    paddingInline: "6px",
    borderRadius: "999px",
    fontSize: "11px",
    fontWeight: 600,
    color: "var(--z-fg-secondary)",
    background: "color-mix(in srgb, var(--z-fg-primary) 8%, transparent)",
    "&[data-on]": {
      color: "var(--z-on-accent, #fff)",
      background: "var(--z-accent-fill, var(--z-accent))",
    },
  },
});

const IconButton = styled("button", {
  base: {
    flexShrink: 0,
    display: "grid",
    placeItems: "center",
    width: "32px",
    height: "32px",
    border: "none",
    borderRadius: "8px",
    background: "color-mix(in srgb, var(--z-fg-primary) 7%, transparent)",
    color: "var(--z-fg-primary)",
    cursor: "pointer",
    "--z-icon-color": "currentColor",
    _hover: {
      background: "color-mix(in srgb, var(--z-fg-primary) 12%, transparent)",
    },
    _focusVisible: { outline: "2px solid var(--z-focus)" },
    "&[aria-pressed='true']": { color: "var(--z-danger, #e5484d)" },
    "&[data-tone='danger']:hover": { color: "var(--z-danger, #e5484d)" },
    "&[aria-disabled='true']": { opacity: 0.4, cursor: "not-allowed" },
    "&[aria-busy='true']": { opacity: 0.6, cursor: "progress" },
    _phone: { width: "44px", height: "44px" },
  },
});

const SearchRow = styled("label", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    height: "36px",
    paddingInline: "12px",
    borderRadius: "8px",
    background: "color-mix(in srgb, var(--z-fg-primary) 7%, transparent)",
    "--z-icon-color": "var(--z-fg-secondary)",
    "&:focus-within": { outline: "2px solid var(--z-focus)" },
    _phone: { height: "44px" },
  },
});

const SearchInput = styled("input", {
  base: {
    flex: 1,
    minWidth: 0,
    height: "100%",
    border: "none",
    outline: "none",
    background: "none",
    color: "var(--z-fg-primary)",
    fontFamily: "inherit",
    fontSize: "14px",
  },
});

const Status = styled("span", {
  base: {
    fontSize: "12px",
    color: "var(--z-fg-secondary)",
    "&:empty": { display: "none" },
  },
});
