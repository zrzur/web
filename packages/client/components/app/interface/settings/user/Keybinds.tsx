import {
  type JSX,
  For,
  Match,
  Show,
  Switch,
  createSignal,
  onCleanup,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { savedRemindersEnabled } from "@revolt/app/interface/saved/savedModel";
import { useClient } from "@revolt/client";
import {
  deviceMac,
  devicePlatform,
  pauseShortcuts,
} from "@revolt/keybinds/active";
import { comboLabel, keyLabel } from "@revolt/keybinds/keyLabels";
import {
  type Combo,
  type Platform,
  type ShortcutId,
} from "@revolt/keybinds/keymap";
import {
  type ComboCheck,
  checkCombo,
  comboKeys,
  readCombo,
  resetAllShortcuts,
  resetShortcut,
  setCombo,
  shortcutsChanged,
  swapShortcuts,
} from "@revolt/keybinds/keymapRules";
import { desktopPushToTalk } from "@revolt/rtc/desktopPushToTalk";
import {
  type GameKeyAction,
  bindCaps,
  cleanStoredBinds,
  desktopGameKeys,
  parseBind,
} from "@revolt/rtc/gameKeys";
import { shortcutTakenByTalk } from "@revolt/rtc/globalTalk";
import { useState } from "@revolt/state";
import {
  Button,
  Column,
  IconButton,
  Segmented,
  SettingsRow,
  SettingsSection,
} from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { useSettingsNavigation } from "../Settings";

/** A row: fixed keys, or a shortcut the person can change */
type Row = {
  title: JSX.Element;
  description?: JSX.Element;
  keys?: string[][];
  id?: ShortcutId;
};

/**
 * Keyboard shortcuts (Ctrl+/ opens this page). Lists only what works today;
 * the app's own shortcuts can be changed here, and follow the account to
 * every device.
 */
export function KeybindsSettings() {
  const { t } = useLingui();
  const state = useState();
  const client = useClient();
  const { voice } = state;
  const { navigate } = useSettingsNavigation();
  /** The set shown: this device's system, or another one to look at */
  const here = devicePlatform();
  const [platform, setPlatform] = createSignal<Platform>(here);
  const mac = () => platform() === "mac";

  /** Names for the clash message */
  const names: Record<ShortcutId, () => string> = {
    toggle_mute: () => t`Mute or unmute`,
    toggle_deafen: () => t`Deafen or undeafen`,
    create_poll: () => t`Create a poll`,
    navigation_channel_up: () => t`Previous channel`,
    navigation_channel_down: () => t`Next channel`,
    navigation_server_up: () => t`Previous server`,
    navigation_server_down: () => t`Next server`,
    chat_mark_server_as_read: () => t`Mark the server as read`,
    open_events: () => t`Open the server's events`,
    toggle_streamer: () => t`Streamer mode on or off`,
    toggle_soundboard: () => t`Open or close the soundboard`,
    view_saved: () => t`Open saved messages`,
    view_reminders: () => t`Open reminders`,
    save_clip: () => t`Save a voice clip`,
    open_shortcuts: () => t`Show keyboard shortcuts`,
    navigation_unread_up: () => t`Previous unread channel`,
    navigation_unread_down: () => t`Next unread channel`,
    upload_file: () => t`Upload a file`,
    open_emoji_picker: () => t`Open the emoji picker`,
    search_channel: () => t`Search this channel`,
    view_mentions: () => t`Open your mentions`,
    leave_call: () => t`Leave the call`,
    open_quick_switcher: () => t`Go to a channel, conversation or server`,
    tab_new: () => t`New tab`,
    tab_close: () => t`Close tab`,
    tab_next: () => t`Next tab`,
    tab_previous: () => t`Previous tab`,
    tab_pin: () => t`Pin or unpin the tab`,
    tab_split: () => t`Open or close split view`,
    tab_split_focus: () => t`Move to the other side of split view`,
    tab_swap: () => t`Swap the sides of split view`,
    tab_reopen: () => t`Reopen the last closed tab`,
    tab_duplicate: () => t`Duplicate the tab`,
  };
  const desktopApp = typeof window !== "undefined" && !!window.native;

  // desktop app: binds heard in games (set in voice settings)
  const gameKeys = !!desktopGameKeys() && voice.gameKeys;

  /**
   * The shortcut whose keys talking from other apps holds now (desktop app,
   * push to talk on): it waits while that is on
   */
  const takenByTalk = () =>
    desktopPushToTalk() && voice.globalTalk && voice.inputMode === "ptt"
      ? shortcutTakenByTalk(voice.pttKey)
      : undefined;
  /** A short line under a shortcut whose keys the talk key holds */
  const talkNote = (id: ShortcutId) => (
    <Show when={takenByTalk() === id}>
      <span data-testid="keybind-talk-note">
        {" "}
        <Trans>
          Your talk key holds these keys while talking from other apps is on.
        </Trans>
      </span>
    </Show>
  );
  const gameBinds = () => cleanStoredBinds(voice.gameBinds);
  const gameRows: { action: GameKeyAction; title: JSX.Element }[] = [
    { action: "talk", title: <Trans>Push to talk (hold)</Trans> },
    { action: "mute", title: <Trans>Push to mute (hold)</Trans> },
    { action: "toggleMute", title: <Trans>Mute or unmute, in any app</Trans> },
    {
      action: "toggleDeafen",
      title: <Trans>Deafen or undeafen, in any app</Trans>,
    },
  ];

  const groups: { title: JSX.Element; rows: Row[] }[] = [
    {
      title: <Trans>Calls</Trans>,
      rows: [
        {
          id: "toggle_mute",
          title: <Trans>Mute or unmute</Trans>,
        },
        {
          id: "toggle_deafen",
          title: <Trans>Deafen or undeafen</Trans>,
        },
        {
          id: "leave_call",
          title: <Trans>Leave the call</Trans>,
          description: <>{talkNote("leave_call")}</>,
        },
        {
          id: "toggle_soundboard",
          title: <Trans>Open or close the soundboard</Trans>,
          description: <Trans>During a server call.</Trans>,
        },
        {
          id: "save_clip",
          title: <Trans>Save a voice clip</Trans>,
          description: <Trans>In a voice room where clips are on.</Trans>,
        },
        {
          title: <Trans>Accept a call</Trans>,
          keys: [["Mod", "Shift", "Enter"]],
        },
        {
          title: <Trans>Decline a call</Trans>,
          keys: [["Mod", "Shift", "Backspace"]],
        },
        {
          title: <Trans>Move the small call card to another corner</Trans>,
          description: <Trans>While the card is focused.</Trans>,
          keys: [["←"], ["→"], ["↑"], ["↓"]],
        },
        // desktop app: the binds that work in games
        ...(gameKeys
          ? gameRows.flatMap((row) => {
              const bind =
                parseBind(gameBinds()[row.action]) ??
                (row.action === "talk" && voice.inputMode === "ptt"
                  ? parseBind(voice.pttKey)
                  : undefined);
              return bind
                ? [
                    {
                      title: row.title,
                      description: (
                        <Trans>
                          Desktop app, during a call: works in games and other
                          apps. Change it in voice settings.
                        </Trans>
                      ),
                      keys: [bindCaps(bind, keyLabel)],
                    },
                  ]
                : [];
            })
          : []),
        // desktop app: the global talk toggle, with the person's own key
        ...(desktopPushToTalk() && !gameKeys
          ? [
              {
                title: <Trans>Talk from other apps (on or off)</Trans>,
                description: (
                  <Trans>
                    Desktop app, during a push-to-talk call, once turned on in
                    voice settings.
                  </Trans>
                ),
                keys: [["Mod", "Shift", keyLabel(voice.pttKey)]],
              },
            ]
          : []),
      ],
    },
    {
      title: <Trans>Messages</Trans>,
      rows: [
        { title: <Trans>Send</Trans>, keys: [["Enter"]] },
        { title: <Trans>New line</Trans>, keys: [["Shift", "Enter"]] },
        {
          title: <Trans>Mention someone</Trans>,
          keys: [["Shift", t`Click`]],
        },
        {
          title: <Trans>Mention a role or a channel</Trans>,
          keys: [["Shift", t`Click`]],
        },
        {
          title: <Trans>Accept a suggestion</Trans>,
          description: <Trans>While names or emoji are suggested.</Trans>,
          keys: [["Tab"], ["Enter"]],
        },
        { title: <Trans>Bold text</Trans>, keys: [["Mod", "B"]] },
        { title: <Trans>Italic text</Trans>, keys: [["Mod", "I"]] },
        { title: <Trans>Underlined text</Trans>, keys: [["Mod", "U"]] },
        {
          id: "open_emoji_picker",
          title: <Trans>Open the emoji picker</Trans>,
        },
        {
          id: "upload_file",
          title: <Trans>Upload a file</Trans>,
          description: <>{talkNote("upload_file")}</>,
        },
        {
          title: <Trans>Edit your last message</Trans>,
          description: <Trans>When the message box is empty.</Trans>,
          keys: [["↑"]],
        },
        { title: <Trans>Cancel editing</Trans>, keys: [["Esc"]] },
        {
          title: <Trans>Cancel a reply</Trans>,
          description: <Trans>Also closes the emoji picker.</Trans>,
          keys: [["Esc"]],
        },
        {
          title: <Trans>Start typing</Trans>,
          description: <Trans>Any letter jumps into the message box.</Trans>,
          keys: [[t`Any letter`]],
        },
        {
          title: <Trans>Jump to the newest message</Trans>,
          description: <Trans>Also marks the channel as read.</Trans>,
          keys: [["Esc"]],
        },
        {
          id: "chat_mark_server_as_read",
          title: <Trans>Mark the server as read</Trans>,
        },
        {
          id: "search_channel",
          title: <Trans>Search this channel</Trans>,
        },
        {
          title: <Trans>Scroll the messages</Trans>,
          keys: [["Page Up"], ["Page Down"]],
        },
        {
          title: <Trans>Move between messages</Trans>,
          description: (
            <Trans>
              In the message list. The keys below then work on that message.
            </Trans>
          ),
          keys: [["↑"], ["↓"]],
        },
        {
          title: <Trans>Reply</Trans>,
          keys: [["R"]],
        },
        {
          title: <Trans>Edit</Trans>,
          description: <Trans>Your own message.</Trans>,
          keys: [["E"]],
        },
        {
          title: <Trans>Delete</Trans>,
          description: (
            <Trans>Your own message. Asks first; with Shift it doesn't.</Trans>
          ),
          keys: [["Delete"], ["Shift", "Delete"]],
        },
        {
          title: <Trans>Pin or unpin</Trans>,
          keys: [["P"]],
        },
        {
          title: <Trans>Copy the text</Trans>,
          description: <Trans>When no text is selected.</Trans>,
          keys: [["Mod", "C"]],
        },
        {
          title: <Trans>Select a range of messages</Trans>,
          description: <Trans>While selecting messages to delete.</Trans>,
          keys: [["Shift", t`Click`]],
        },
        {
          title: <Trans>Stop selecting messages</Trans>,
          keys: [["Esc"]],
        },
        {
          title: <Trans>Choose where to forward</Trans>,
          description: (
            <Trans>
              In the forward window: move through the list, then send.
            </Trans>
          ),
          keys: [["↑"], ["↓"], ["Enter"]],
        },
        {
          id: "create_poll",
          title: <Trans>Create a poll</Trans>,
        },
      ],
    },
    {
      title: <Trans>Bot commands</Trans>,
      rows: [
        {
          title: <Trans>Open the command list</Trans>,
          description: <Trans>In a server channel or a DM with a bot.</Trans>,
          keys: [["/"]],
        },
        {
          title: <Trans>Move in the list</Trans>,
          keys: [["↑"], ["↓"]],
        },
        {
          title: <Trans>Choose a command or a suggestion</Trans>,
          keys: [["Enter"], ["Tab"]],
        },
        {
          title: <Trans>Run the chosen command</Trans>,
          keys: [["Enter"]],
        },
        { title: <Trans>Close the command list</Trans>, keys: [["Esc"]] },
      ],
    },
    {
      title: <Trans>Navigation</Trans>,
      rows: [
        {
          id: "open_quick_switcher",
          title: <Trans>Go to a channel, conversation or server</Trans>,
          description: (
            <Trans>
              Type a name. Start with # for channels, @ for people or * for
              servers.
            </Trans>
          ),
        },
        { id: "navigation_channel_up", title: <Trans>Previous channel</Trans> },
        { id: "navigation_channel_down", title: <Trans>Next channel</Trans> },
        {
          id: "navigation_unread_up",
          title: <Trans>Previous unread channel</Trans>,
        },
        {
          id: "navigation_unread_down",
          title: <Trans>Next unread channel</Trans>,
        },
        { id: "navigation_server_up", title: <Trans>Previous server</Trans> },
        { id: "navigation_server_down", title: <Trans>Next server</Trans> },
        {
          id: "view_mentions",
          title: <Trans>Open your mentions</Trans>,
        },
        {
          id: "open_events",
          title: <Trans>Open the server's events</Trans>,
        },
        ...(savedRemindersEnabled(client())
          ? [
              {
                id: "view_saved" as const,
                title: <Trans>Open saved messages</Trans>,
              },
              {
                id: "view_reminders" as const,
                title: <Trans>Open reminders</Trans>,
              },
            ]
          : []),
        {
          title: <Trans>Plan a new event</Trans>,
          description: (
            <Trans>On a server's events, if you manage events.</Trans>
          ),
          keys: [["N"]],
        },
        {
          title: <Trans>Answer an event: going, maybe, can't go</Trans>,
          description: <Trans>On the event's page.</Trans>,
          keys: [["G"], ["M"], ["X"]],
        },
        {
          title: <Trans>Open a category's settings</Trans>,
          description: (
            <Trans>
              With the category selected in the channel list, if you manage the
              server.
            </Trans>
          ),
          keys: [["Mod", "Shift", "E"]],
        },
        {
          title: <Trans>Search Discover</Trans>,
          keys: [["/"]],
        },
      ],
    },
    {
      title: <Trans>Tabs</Trans>,
      rows: [
        {
          id: "tab_new",
          title: <Trans>New tab</Trans>,
          description: <Trans>When tabs are on (Settings, Advanced).</Trans>,
        },
        { id: "tab_close", title: <Trans>Close tab</Trans> },
        { id: "tab_next", title: <Trans>Next tab</Trans> },
        { id: "tab_previous", title: <Trans>Previous tab</Trans> },
        { id: "tab_pin", title: <Trans>Pin or unpin the tab</Trans> },
        { id: "tab_split", title: <Trans>Open or close split view</Trans> },
        {
          id: "tab_split_focus",
          title: <Trans>Move to the other side of split view</Trans>,
        },
        {
          id: "tab_swap",
          title: <Trans>Swap the sides of split view</Trans>,
        },
        { id: "tab_reopen", title: <Trans>Reopen the last closed tab</Trans> },
        { id: "tab_duplicate", title: <Trans>Duplicate the tab</Trans> },
        {
          title: <Trans>Open a link in a new tab</Trans>,
          keys: [["Mod", t`Click`]],
        },
        {
          title: <Trans>Close a tab</Trans>,
          keys: [[t`Middle click`]],
        },
        // the desktop app also has the browser's own tab keys
        ...(desktopApp
          ? [
              {
                title: (
                  <Trans>Desktop app: new tab, close tab, reopen it</Trans>
                ),
                keys: [
                  ["Mod", "T"],
                  ["Mod", "W"],
                  ["Mod", "Shift", "T"],
                ],
              },
              {
                title: <Trans>Desktop app: next and previous tab</Trans>,
                keys: [
                  ["Ctrl", "Tab"],
                  ["Ctrl", "Shift", "Tab"],
                ],
              },
              {
                title: <Trans>Desktop app: a tab by its place</Trans>,
                keys: [["Mod", "1 … 9"]],
              },
            ]
          : []),
      ],
    },
    {
      title: <Trans>Developer Portal</Trans>,
      rows: [
        {
          title: <Trans>Save a command</Trans>,
          keys: [["Mod", "Enter"]],
        },
        {
          title: <Trans>Leave the command editor</Trans>,
          description: <Trans>Asks first if you changed something.</Trans>,
          keys: [["Esc"]],
        },
      ],
    },
    {
      title: <Trans>Creator Studio</Trans>,
      rows: [
        {
          title: <Trans>New design</Trans>,
          keys: [["N"]],
        },
        {
          title: <Trans>Search your designs</Trans>,
          keys: [["F"]],
        },
        {
          title: <Trans>Guide marks on or off</Trans>,
          description: <Trans>In the preview step of a design.</Trans>,
          keys: [["G"]],
        },
        {
          title: <Trans>Dark or light background</Trans>,
          description: <Trans>In the preview step of a design.</Trans>,
          keys: [["D"]],
        },
        {
          title: <Trans>Next step, or send the design</Trans>,
          keys: [["Mod", "Enter"]],
        },
      ],
    },
    {
      title: <Trans>General</Trans>,
      rows: [
        { id: "open_shortcuts", title: <Trans>Show keyboard shortcuts</Trans> },
        {
          id: "toggle_streamer",
          title: <Trans>Streamer mode on or off</Trans>,
        },
        {
          title: <Trans>Close a window or menu</Trans>,
          keys: [["Esc"]],
        },
      ],
    },
  ];

  return (
    <Column gap="xl">
      <SettingsSection>
        <SettingsRow
          icon={<Icon name="keyboard" size={20} />}
          title={<Trans>Keys shown</Trans>}
          description={
            // only another system's set needs a word: it can't be changed
            <Show when={platform() !== here}>
              <Trans>
                Another system's keys, to read. You change your own on this
                device's set.
              </Trans>
            </Show>
          }
          control={() => (
            <span data-testid="keybinds-platform">
              <Segmented<Platform>
                aria-label={t`Show the keys for`}
                value={platform()}
                onChange={setPlatform}
                options={[
                  { value: "mac", label: "macOS" },
                  { value: "windows", label: "Windows" },
                  { value: "linux", label: "Linux" },
                ]}
              />
            </span>
          )}
        />
        <SettingsRow
          icon={<Icon name="arrow-u-up-left" size={20} />}
          title={<Trans>Reset all shortcuts</Trans>}
          description={<Trans>Click a shortcut's keys to change them.</Trans>}
          control={() => (
            <Button
              size="sm"
              variant="tonal"
              isDisabled={!shortcutsChanged(state.keybinds, voice.pttKey)}
              onPress={() => resetAllShortcuts(state.keybinds)}
              data-testid="keybinds-reset-all"
            >
              <Trans>Reset</Trans>
            </Button>
          )}
        />
        <SettingsRow
          icon={<Icon name="microphone" size={20} />}
          title={<Trans>Push to talk</Trans>}
          description={
            voice.inputMode === "ptt" ? (
              <Trans>On. Change the key in voice settings.</Trans>
            ) : (
              <Trans>Off. Turn it on in voice settings.</Trans>
            )
          }
          navigational
          onClick={() => navigate("voice")}
          control={() => (
            <Show when={voice.inputMode === "ptt"}>
              <Keys keys={[keyLabel(voice.pttKey)]} />
            </Show>
          )}
        />
      </SettingsSection>
      <For each={groups}>
        {(group) => (
          <SettingsSection title={group.title}>
            <For each={group.rows}>
              {(row) => (
                <Show
                  when={row.id}
                  fallback={
                    <SettingsRow
                      title={row.title}
                      description={row.description}
                      control={() => (
                        <Combos>
                          <For each={row.keys}>
                            {(combo) => (
                              <Keys keys={comboLabel(combo, mac())} />
                            )}
                          </For>
                        </Combos>
                      )}
                    />
                  }
                >
                  {(id) => (
                    <ShortcutRow
                      id={id()}
                      title={row.title}
                      description={row.description}
                      name={names[id()]}
                      names={names}
                      platform={platform()}
                    />
                  )}
                </Show>
              )}
            </For>
          </SettingsSection>
        )}
      </For>
    </Column>
  );
}

type Phase =
  | { kind: "idle" }
  | { kind: "recording" }
  | {
      kind: "refused";
      combo: Combo;
      reason: NonNullable<ComboCheck["blocked"]>;
    }
  | { kind: "confirm"; combo: Combo; check: ComboCheck };

/**
 * A shortcut the person can change: press the key caps, then the new keys.
 * A clash offers to swap; keys the browser or the system keep are refused.
 */
export function ShortcutRow(props: {
  id: ShortcutId;
  title: JSX.Element;
  description?: JSX.Element;
  name: () => string;
  names: Record<ShortcutId, () => string>;
  /** The system whose keys are shown; another one's are read only */
  platform?: Platform;
}) {
  const { t } = useLingui();
  const state = useState();
  const mac = deviceMac();
  const own = () => !props.platform || props.platform === devicePlatform();
  const [phase, setPhase] = createSignal<Phase>({ kind: "idle" });

  const label = (combo: Combo) =>
    comboLabel(comboKeys(combo), mac).join(mac ? "" : "+");

  let resume: (() => void) | undefined;
  let keysButton: HTMLButtonElement | undefined;

  function stop(next: Phase = { kind: "idle" }, refocus = false) {
    window.removeEventListener("keydown", onKey, true);
    resume?.();
    resume = undefined;
    setPhase(next);
    // after Swap, Use anyway or Cancel the focus goes back to this row
    if (refocus) keysButton?.focus();
  }

  function onKey(event: KeyboardEvent) {
    // the press is the new combination: nothing else may act on it
    event.preventDefault();
    event.stopPropagation();
    if (event.isComposing) return;
    const read = readCombo(event, mac);
    if (read === "wait") return;
    if (read === "cancel") return stop();
    const check = checkCombo(props.id, read, state.keybinds.table(), mac, {
      pttKey: state.voice.pttKey,
      typesSlash: event.key === "/",
    });
    if (check.blocked)
      return stop({ kind: "refused", combo: read, reason: check.blocked });
    if (check.clash || check.warn)
      return stop({ kind: "confirm", combo: read, check });
    setCombo(state.keybinds, props.id, read);
    stop();
  }

  function record() {
    if (phase().kind === "recording") return stop();
    resume = pauseShortcuts();
    window.addEventListener("keydown", onKey, true);
    setPhase({ kind: "recording" });
  }

  onCleanup(() => stop());

  function confirm(current: Extract<Phase, { kind: "confirm" }>) {
    if (current.check.clash)
      swapShortcuts(
        state.keybinds,
        props.id,
        current.check.clash,
        current.combo,
      );
    else setCombo(state.keybinds, props.id, current.combo);
    stop(undefined, true);
  }

  const message = () => {
    const current = phase();
    switch (current.kind) {
      case "recording":
        return (
          <span style={NOTE} data-testid="keybind-note">
            <Trans>Press the new keys. Esc cancels.</Trans>
          </span>
        );
      case "refused": {
        const keys = label(current.combo);
        return (
          <span role="alert" style={NOTE_ERROR} data-testid="keybind-note">
            <Switch>
              <Match when={current.reason === "browser"}>
                <Trans>
                  Your browser keeps <bdi dir="ltr">{keys}</bdi> for itself.
                  Choose other keys.
                </Trans>
              </Match>
              <Match when={current.reason === "system"}>
                <Trans>
                  Your system keeps <bdi dir="ltr">{keys}</bdi> for itself.
                  Choose other keys.
                </Trans>
              </Match>
              <Match when={current.reason === "ptt"}>
                <Trans>
                  <bdi dir="ltr">{keys}</bdi> is your push-to-talk key. Add{" "}
                  {mac ? "⌘" : "Ctrl"} or choose another key.
                </Trans>
              </Match>
              <Match when={current.reason === "typing"}>
                <Trans>
                  <bdi dir="ltr">{keys}</bdi> is needed for typing. Add{" "}
                  {mac ? "⌘" : "Ctrl"} or use an F key.
                </Trans>
              </Match>
            </Switch>
          </span>
        );
      }
      case "confirm": {
        const keys = label(current.combo);
        const other = current.check.clash;
        return (
          <span role="alert" style={NOTE} data-testid="keybind-note">
            <Show when={other}>
              {(other) => (
                <span>
                  <Trans>
                    <bdi dir="ltr">{keys}</bdi> is already used for “
                    {props.names[other()]()}”. Swap them?
                  </Trans>
                </span>
              )}
            </Show>
            <Show when={current.check.warn}>
              <span>
                <Trans>
                  <bdi dir="ltr">{keys}</bdi> replaces a browser shortcut while
                  Zrzur is open.
                </Trans>
              </span>
            </Show>
            <span style={ROW_WRAP}>
              <Button
                size="sm"
                variant="filled"
                onPress={() => confirm(current)}
              >
                {other ? <Trans>Swap</Trans> : <Trans>Use anyway</Trans>}
              </Button>
              <Button
                size="sm"
                variant="text"
                onPress={() => stop(undefined, true)}
              >
                <Trans>Cancel</Trans>
              </Button>
            </span>
          </span>
        );
      }
      default:
        return null;
    }
  };

  // synced from a device where they differed: on this one two shortcuts
  // have the same keys, and only one of them works
  const conflict = () => state.keybinds.table().conflicts.get(props.id);

  return (
    <SettingsRow
      title={props.title}
      description={
        <Show when={props.description || phase().kind !== "idle" || conflict()}>
          <span style={COLUMN}>
            <Show when={props.description}>
              <span>{props.description}</span>
            </Show>
            <Show when={phase().kind === "idle" && conflict()}>
              {(other) => (
                <span
                  role="alert"
                  style={NOTE_ERROR}
                  data-testid="keybind-conflict"
                >
                  <Trans>
                    Same keys as “{props.names[other()]()}” on this device, so
                    only one of them works. Choose other keys.
                  </Trans>
                </span>
              )}
            </Show>
            {message()}
          </span>
        </Show>
      }
      control={() => (
        <Show
          when={own()}
          fallback={
            <span data-shortcut={props.id} data-platform={props.platform}>
              <Keys
                keys={comboLabel(
                  comboKeys(
                    state.keybinds.tableFor(props.platform!).byId[props.id],
                  ),
                  props.platform === "mac",
                )}
              />
            </span>
          }
        >
          <span style={CONTROLS}>
            <Show when={state.keybinds.table().custom.has(props.id)}>
              <IconButton
                variant="toolbar"
                size="xs"
                aria-label={t`Reset ${props.name()} to the default`}
                onPress={() => {
                  resetShortcut(state.keybinds, props.id);
                  stop(undefined, true);
                }}
              >
                <Icon name="arrow-u-up-left" size={16} />
              </IconButton>
            </Show>
            <button
              ref={keysButton}
              type="button"
              class={PHONE_TARGET}
              style={{
                ...KEYS_BUTTON,
                ...(phase().kind === "recording" ? RECORDING : {}),
              }}
              data-recording={phase().kind === "recording"}
              data-shortcut={props.id}
              aria-label={
                phase().kind === "recording"
                  ? t`Press the new keys for ${props.name()}. Esc cancels.`
                  : t`Change the keys for ${props.name()}: ${label(state.keybinds.table().byId[props.id])}`
              }
              onClick={record}
              onBlur={() => phase().kind === "recording" && stop()}
            >
              <Show
                when={phase().kind !== "recording"}
                fallback={<Trans>Press keys…</Trans>}
              >
                <Keys
                  keys={comboLabel(
                    comboKeys(state.keybinds.table().byId[props.id]),
                    mac,
                  )}
                />
              </Show>
            </button>
          </span>
        </Show>
      )}
    />
  );
}

// inline styles: this screen loads on demand, so its look stays out of the
// stylesheet every page downloads
const COLUMN = {
  display: "flex",
  "flex-direction": "column",
  gap: "4px",
} satisfies JSX.CSSProperties;
const NOTE = {
  display: "flex",
  "flex-direction": "column",
  gap: "8px",
  color: "var(--z-fg-primary)",
} satisfies JSX.CSSProperties;
const NOTE_ERROR: JSX.CSSProperties = { ...NOTE, color: "var(--z-danger)" };
const ROW_WRAP = {
  display: "flex",
  gap: "8px",
  "flex-wrap": "wrap",
} satisfies JSX.CSSProperties;
const CONTROLS = {
  display: "flex",
  "align-items": "center",
  gap: "4px",
} satisfies JSX.CSSProperties;
const KEYS_BUTTON = {
  "min-width": "64px",
  "padding-inline": "8px",
  display: "inline-flex",
  "align-items": "center",
  "justify-content": "center",
  gap: "4px",
  "border-radius": "8px",
  // no frame around the key caps: a box in a box (owner, 2026-12-06); the
  // caps alone, like the fixed shortcuts; the pointer and focus show it
  border: "1px solid transparent",
  background: "transparent",
  color: "var(--z-fg-primary)",
  font: "inherit",
  "font-size": "12px",
  "font-weight": 600,
  cursor: "pointer",
} satisfies JSX.CSSProperties;
const RECORDING = {
  "border-color": "var(--z-accent)",
  color: "var(--z-accent)",
} satisfies JSX.CSSProperties;
// phones: a 44 px target (the same rule other screens use)
const PHONE_TARGET = css({
  minHeight: "32px",
  _phone: { minHeight: "44px" },
  "&:hover": {
    background: "color-mix(in srgb, var(--z-fg-primary) 7%, transparent)",
  },
  "&:focus-visible": {
    outline: "2px solid var(--z-accent)",
    outlineOffset: "1px",
  },
});

/** One combo as key caps, always left to right (keys are not text) */
function Keys(props: { keys: string[] }) {
  return (
    <Caps dir="ltr">
      <For each={props.keys}>{(key) => <Cap>{key}</Cap>}</For>
    </Caps>
  );
}

const Combos = styled("div", {
  base: {
    display: "flex",
    gap: "8px",
    flexWrap: "wrap",
    justifyContent: "flex-end",
  },
});

const Caps = styled("span", {
  base: {
    display: "inline-flex",
    gap: "4px",
  },
});

const Cap = styled("kbd", {
  base: {
    minWidth: "24px",
    height: "24px",
    paddingInline: "8px",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: "var(--z-radius)",
    background: "var(--z-card-bg, var(--md-sys-color-surface-container-high))",
    border:
      "1px solid var(--z-border-subtle, var(--md-sys-color-outline-variant))",
    boxShadow: "inset 0 -1px 0 var(--z-border-subtle)",
    color: "var(--z-fg-primary, var(--md-sys-color-on-surface))",
    fontFamily: "inherit",
    fontSize: "12px",
    fontWeight: 600,
    whiteSpace: "nowrap",
  },
});
