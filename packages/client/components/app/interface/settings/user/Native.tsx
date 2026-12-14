import { For, Show, createResource, createSignal, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";

import {
  Button,
  Column,
  FloatingSelect,
  MenuItem,
  SettingsRow,
  SettingsSection,
  Toggle,
} from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { useSettingsNavigation } from "../Settings";

declare type DesktopConfig = {
  firstLaunch: boolean;
  customFrame: boolean;
  minimiseToTray: boolean;
  startMinimisedToTray: boolean;
  spellchecker: boolean;
  hardwareAcceleration: boolean;
  discordRpc: boolean;
  windowState: {
    isMaximised: boolean;
  };
  /** the app's language, for the shell's own words (newer desktop apps) */
  language?: string;
  /** the game overlay (Zrzur Desktop on Windows): shown over games */
  overlay?: boolean;
  /** ... and over every other app too */
  overlayAlways?: boolean;
  /** ... listing only who is speaking */
  overlaySpeakingOnly?: boolean;
  /** 0 top left, 1 top right, 2 bottom left, 3 bottom right */
  overlayCorner?: number;
  /** the key that opens the overlay ("Shift+Backquote") */
  overlayKey?: string;
  /** new messages over the game */
  overlayNotifications?: boolean;
  /** ...but none while Zrzur is open on another screen */
  overlayQuietBeside?: boolean;
  /** large pictures in the voice box */
  overlayBigAvatars?: boolean;
  /** names: 0 always, 1 while speaking, 2 never */
  overlayNames?: number;
  /** the overlay's widgets: place, pin, size, opacity (the app checks them) */
  overlayWidgets?: Record<string, Record<string, unknown>>;
};

/** These widgets back in their own place, the rest as they are */
function movedBack(
  widgets: DesktopConfig["overlayWidgets"],
  ...names: string[]
): NonNullable<DesktopConfig["overlayWidgets"]> {
  const next = { ...(widgets ?? {}) };
  for (const name of names) next[name] = { ...next[name], x: -1, y: -1 };
  return next;
}

/** What the desktop app says about its overlay (`overlay.state()`) */
type OverlayState = {
  available?: boolean;
  on?: boolean;
  always?: boolean;
  speakingOnly?: boolean;
  corner?: number;
  key?: string;
  keyLabel?: string;
  notifications?: boolean;
  quietBeside?: boolean;
  bigAvatars?: boolean;
  names?: number;
  widgets?: Record<string, Record<string, unknown>>;
};

/** Keys the overlay can open with (Discord's first) */
const OVERLAY_KEYS = [
  ["Shift+Backquote", "Shift+`"],
  ["Ctrl+Backquote", "Ctrl+`"],
  ["Alt+Backquote", "Alt+`"],
  ["Shift+F1", "Shift+F1"],
  ["Ctrl+Shift+KeyO", "Ctrl+Shift+O"],
  ["Alt+KeyZ", "Alt+Z"],
] as const;

declare global {
  interface Window {
    native: {
      versions: {
        node(): string;
        chrome(): string;
        electron(): string;
        desktop(): string;
      };
      minimise(): void;
      maximise(): void;
      close(): void;
      /** Restart the app (missing from older desktop apps) */
      relaunch?(): void;
      onceScreenPicker(
        onScreenPick: (
          sources: {
            idx: number;
            kind?: "screen" | "window";
            name: string;
            isFullScreen: boolean;
            screenNumber?: number;
            screenCount?: number;
            thumbnail?: string;
            image?: string;
          }[],
        ) => void,
      ): void;
      screenPickerCallback(idx: number, audio: boolean): void;
      isWayland?(): boolean;
      /** A call rings: flash the taskbar (missing from older desktop apps) */
      callAttention?(on: boolean): void;
      /** The unread count on the dock / taskbar / launcher (0: none) */
      setBadgeCount?(count: number): void;
      /** Bring the window back (hidden to the tray, minimised) and in front */
      focusWindow?(): void;
      /** A place of the app in a window of its own (newer apps) */
      openWindow?(path: string): void;
      /** The browser inside the app (proposal 0041, newer apps) */
      browser?: {
        show(
          id: number,
          url: string,
          rect: { x: number; y: number; width: number; height: number },
        ): Promise<unknown>;
        hide(id: number): void;
        close(id: number): void;
        go(id: number, action: string, url?: string): Promise<unknown>;
        onState(
          callback: (state: {
            id: number;
            url?: string;
            title?: string;
            loading?: boolean;
            /** a link of another site the page wanted: the person decides */
            outside?: string;
            /** the site plays sound; muted by the person */
            audio?: boolean;
            muted?: boolean;
          }) => void,
        ): () => void;
      };
      /** The game overlay (Zrzur Desktop with an overlay, newer apps) */
      overlay?: {
        state(): Promise<unknown>;
        /** sample people in the chosen corner for ten seconds */
        preview?(): Promise<unknown>;
      };
    };

    desktopConfig: {
      get(): DesktopConfig;
      set(config: Partial<DesktopConfig>): void;
      getAutostart(): Promise<boolean>;
      setAutostart(value: boolean): Promise<boolean>;
    };
  }
}

type Switchable = keyof Omit<
  DesktopConfig,
  | "windowState"
  | "firstLaunch"
  | "language"
  | "overlayCorner"
  | "overlayKey"
  | "overlayNames"
  | "overlayWidgets"
>;

/**
 * Desktop Configuration Page: the same sections, rows and switches as every
 * other settings page (it used the older button cards, in a lighter colour)
 */
export default function Native() {
  const { t } = useLingui();
  const { navigate } = useSettingsNavigation();
  // the overlay's rows only where the app has one (Windows, Zrzur Desktop
  // with the overlay); an older app or another system shows none
  const [overlay] = createResource(async () => {
    try {
      const state = (await window.native.overlay?.state()) as
        | OverlayState
        | undefined;
      if (state?.available !== true) return false;
      // the overlay's settings are the app's: shown as it has them
      setConfig((conf) => ({
        ...conf,
        overlay: state.on === true,
        overlayAlways: state.always === true,
        overlaySpeakingOnly: state.speakingOnly !== false,
        overlayCorner: state.corner ?? 0,
        overlayKey: state.key ?? "Shift+Backquote",
        overlayNotifications: state.notifications !== false,
        overlayQuietBeside: state.quietBeside !== false,
        overlayBigAvatars: state.bigAvatars === true,
        overlayNames: state.names ?? 0,
        overlayWidgets: state.widgets ?? {},
      }));
      return true;
    } catch {
      return false;
    }
  });
  const [autostart, setAutostart] = createSignal(false);
  const [config, setConfig] = createSignal(window.desktopConfig.get());

  function set(config: Partial<DesktopConfig>) {
    window.desktopConfig.set(config);
    setConfig((conf) => ({ ...conf, ...config }));
  }

  onMount(async () => {
    const value = await window.desktopConfig.getAutostart();
    setAutostart(value);
  });

  async function toggleAutostart() {
    const newValue = !autostart();
    const savedValue = await window.desktopConfig.setAutostart(newValue);
    setAutostart(savedValue);
  }

  /** What the app started with: these two only change after a restart */
  const started = window.desktopConfig.get();
  const needsRestart = () =>
    config().customFrame !== started.customFrame ||
    config().hardwareAcceleration !== started.hardwareAcceleration;

  // the app's defaults: the overlay off until the person turns it on, and
  // then only who is speaking unless they choose otherwise
  const isOn = (key: Switchable) =>
    key === "overlaySpeakingOnly" ||
    key === "overlayNotifications" ||
    key === "overlayQuietBeside"
      ? config()[key] !== false
      : !!config()[key];
  const toggle = (key: Switchable) => () => set({ [key]: !isOn(key) });

  /** One setting with a switch, as on the other settings pages */
  const SwitchRow = (props: {
    key: Switchable;
    icon: Parameters<typeof Icon>[0]["name"];
    title: string;
    description: string;
  }) => (
    <SettingsRow
      icon={<Icon name={props.icon} size={20} />}
      title={props.title}
      description={props.description}
      onClick={toggle(props.key)}
      control={(ids) => (
        <Toggle
          checked={isOn(props.key)}
          onChange={toggle(props.key)}
          aria-labelledby={ids.labelId}
          aria-describedby={ids.descriptionId}
        />
      )}
    />
  );

  return (
    <Column gap="xl">
      <Show when={needsRestart()}>
        <SettingsSection>
          <SettingsRow
            icon={<Icon name="arrow-clockwise" size={20} />}
            title={<Trans>Restart Zrzur to apply your changes</Trans>}
            description={
              <Trans>
                The title bar and hardware acceleration change when Zrzur
                starts. A call you are in ends.
              </Trans>
            }
            control={() => (
              <Show when={window.native.relaunch}>
                <Button
                  size="sm"
                  variant="filled"
                  onPress={() => window.native.relaunch?.()}
                  data-testid="desktop-restart"
                >
                  <Trans>Restart now</Trans>
                </Button>
              </Show>
            )}
          />
        </SettingsSection>
      </Show>

      <SettingsSection title={<Trans>Startup</Trans>}>
        <SettingsRow
          icon={<Icon name="rocket-launch" size={20} />}
          title={<Trans>Open Zrzur when the computer starts</Trans>}
          description={
            <Trans>
              Zrzur opens by itself after you sign in to your computer.
            </Trans>
          }
          onClick={toggleAutostart}
          control={(ids) => (
            <Toggle
              checked={autostart()}
              onChange={toggleAutostart}
              aria-labelledby={ids.labelId}
              aria-describedby={ids.descriptionId}
            />
          )}
        />
        <Show when={autostart()}>
          <SwitchRow
            key="startMinimisedToTray"
            icon="minus"
            title={t`Start in the tray`}
            description={t`Zrzur starts hidden. Open it from its icon next to the clock.`}
          />
        </Show>
      </SettingsSection>

      <SettingsSection title={<Trans>Window</Trans>}>
        <SwitchRow
          key="minimiseToTray"
          icon="tray"
          title={t`Keep running when the window is closed`}
          description={t`Zrzur stays in the tray, so calls and notifications continue.`}
        />
        <SwitchRow
          key="customFrame"
          icon="app-window"
          title={t`Zrzur title bar`}
          description={t`Zrzur draws its own title bar instead of the system's. Changes after a restart.`}
        />
      </SettingsSection>

      <Show when={overlay()}>
        <SettingsSection
          title={<Trans>Game overlay</Trans>}
          description={
            <Trans>
              Who is in your call and new messages over your game. Press its key
              in a game for the call's controls and a chat.
            </Trans>
          }
        >
          <SwitchRow
            key="overlay"
            icon="game-controller"
            title={t`Show the overlay over games`}
            description={t`Names and pictures of the people in your call, with a ring around whoever speaks.`}
          />
          <Show when={isOn("overlay")}>
            <SettingsRow
              icon={<Icon name="keyboard" size={20} />}
              title={t`Key to open it`}
              description={t`Press it in a game for the call's controls and a chat. Esc or the key again goes back to the game.`}
              control={(ids) => (
                <FloatingSelect
                  aria-labelledby={ids.labelId}
                  value={config().overlayKey ?? "Shift+Backquote"}
                  onChange={(e) => set({ overlayKey: e.currentTarget.value })}
                >
                  <For each={OVERLAY_KEYS}>
                    {([value, label]) => (
                      <MenuItem value={value}>{label}</MenuItem>
                    )}
                  </For>
                </FloatingSelect>
              )}
            />
            <SwitchRow
              key="overlayNotifications"
              icon="bell"
              title={t`New messages over the game`}
              description={t`Direct messages and mentions show for a few seconds. Open the overlay and click one to answer.`}
            />
            <Show when={isOn("overlayNotifications")}>
              <SwitchRow
                key="overlayQuietBeside"
                icon="monitor"
                title={t`Not while Zrzur is on another screen`}
                description={t`With Zrzur open on a second screen beside the game, messages show there only, not over the game as well.`}
              />
            </Show>
            <SwitchRow
              key="overlayAlways"
              icon="app-window"
              title={t`Also over other apps`}
              description={t`Shows over every app in front, not only games.`}
            />
            <SwitchRow
              key="overlaySpeakingOnly"
              icon="waveform"
              title={t`Only who is speaking`}
              description={t`Lists a person only while they talk.`}
            />
            <SettingsRow
              icon={<Icon name="user-circle" size={20} />}
              title={t`Names`}
              control={(ids) => (
                <FloatingSelect
                  aria-labelledby={ids.labelId}
                  value={String(config().overlayNames ?? 0)}
                  onChange={(e) =>
                    set({ overlayNames: Number(e.currentTarget.value) })
                  }
                >
                  <MenuItem value="0">{t`Always`}</MenuItem>
                  <MenuItem value="1">{t`While speaking`}</MenuItem>
                  <MenuItem value="2">{t`Never`}</MenuItem>
                </FloatingSelect>
              )}
            />
            <SwitchRow
              key="overlayBigAvatars"
              icon="image"
              title={t`Large pictures`}
              description={t`Bigger pictures in the voice box.`}
            />
            <SettingsRow
              icon={<Icon name="squares-four" size={20} />}
              title={t`Corner`}
              description={t`Where the voice box starts. Open the overlay to drag it anywhere.`}
              control={(ids) => (
                <FloatingSelect
                  aria-labelledby={ids.labelId}
                  value={String(config().overlayCorner ?? 0)}
                  onChange={(e) =>
                    set({
                      overlayCorner: Number(e.currentTarget.value),
                      // the voice and notifications widgets go back there
                      overlayWidgets: movedBack(
                        config().overlayWidgets,
                        "voice",
                        "notifications",
                      ),
                    })
                  }
                >
                  <MenuItem value="0">{t`Top left`}</MenuItem>
                  <MenuItem value="1">{t`Top right`}</MenuItem>
                  <MenuItem value="2">{t`Bottom left`}</MenuItem>
                  <MenuItem value="3">{t`Bottom right`}</MenuItem>
                </FloatingSelect>
              )}
            />
            <Show when={window.native.overlay?.preview}>
              <SettingsRow
                icon={<Icon name="eye" size={20} />}
                title={t`Try it`}
                description={t`Shows sample people in that corner for ten seconds.`}
                control={() => (
                  <Button
                    size="sm"
                    variant="tonal"
                    onPress={() => void window.native.overlay?.preview?.()}
                    data-testid="desktop-overlay-preview"
                  >
                    <Trans>Show</Trans>
                  </Button>
                )}
              />
            </Show>
          </Show>
        </SettingsSection>
      </Show>

      <SettingsSection title={<Trans>Typing and performance</Trans>}>
        <SwitchRow
          key="spellchecker"
          icon="text-aa"
          title={t`Spell check`}
          description={t`Marks misspelled words and suggests corrections as you type.`}
        />
        <SwitchRow
          key="hardwareAcceleration"
          icon="cpu"
          title={t`Hardware acceleration`}
          description={t`Uses the graphics card for a smoother app. Turn it off if a game stutters or the window flickers. Changes after a restart.`}
        />
      </SettingsSection>

      <SettingsSection
        title={<Trans>More for the desktop app</Trans>}
        description={
          <Trans>These live with the settings they belong to.</Trans>
        }
      >
        <SettingsRow
          icon={<Icon name="keyboard" size={20} />}
          title={t`Keys in games`}
          description={t`Mute, deafen and push to talk while a game is in front.`}
          onClick={() => navigate("voice")}
          navigational
        />
        <SettingsRow
          icon={<Icon name="pulse" size={20} />}
          title={t`Games and apps on this computer`}
          description={t`Which games and apps Zrzur recognises and shares as your activity.`}
          onClick={() => navigate("activity")}
          navigational
        />
        <SettingsRow
          icon={<Icon name="bell" size={20} />}
          title={t`Desktop notifications`}
          description={t`Notifications while Zrzur is open or in the tray.`}
          onClick={() => navigate("notifications")}
          navigational
        />
      </SettingsSection>

      <SettingsSection title={<Trans>About</Trans>}>
        <SettingsRow
          icon={<Icon name="desktop" size={20} />}
          title={<Trans>Zrzur for Desktop</Trans>}
          description={
            <>
              <Trans>Version:</Trans>{" "}
              <bdi dir="ltr">{window.native.versions.desktop()}</bdi>
            </>
          }
        />
      </SettingsSection>
    </Column>
  );
}
