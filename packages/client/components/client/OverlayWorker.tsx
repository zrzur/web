import {
  Show,
  Suspense,
  createEffect,
  createSignal,
  onCleanup,
  onMount,
} from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import type { Message } from "@zrzur/sdk/solid";

import { lazy } from "@revolt/common/lib/lazyPart";
import { useNavigate } from "@revolt/routing";
import { useVoice } from "@revolt/rtc";
import { useState } from "@revolt/state";

import { useClient } from ".";
import {
  overlayWatched,
  setOverlayWants,
  setOverlayWatched,
} from "./overlayShared";

type OverlayPerson = {
  id: string;
  name: string;
  avatar?: string;
  speaking?: boolean;
  muted?: boolean;
  deafened?: boolean;
  me?: boolean;
  sharing?: boolean;
  /** How loud you hear them (1 as they are, up to 3) */
  volume?: number;
};

type OverlayCall = {
  channel?: string;
  server?: string;
  connected?: boolean;
  camera?: boolean;
  sharing?: boolean;
  people: OverlayPerson[];
  tiles?: {
    id: string;
    person: string;
    name: string;
    kind: "camera" | "screen";
    watching?: boolean;
    me?: boolean;
  }[];
  playing?: { name: string; since?: number; picture?: string } | null;
};

export type OverlayChatView = {
  channel: string;
  title: string;
  canSend: boolean;
  messages: {
    id: string;
    author: string;
    avatar?: string;
    text: string;
    time?: string;
    me?: boolean;
  }[];
};

export type OverlayAction =
  | { type: "open"; open: boolean }
  | {
      type:
        | "toggleMute"
        | "toggleDeafen"
        | "leave"
        | "toggleCamera"
        | "toggleShare";
    }
  | { type: "frames"; camera: boolean; screen: boolean }
  | { type: "watch"; id: string }
  | { type: "volume"; id: string; value: number }
  | { type: "openChat" | "openInApp"; channel?: string }
  | { type: "send"; channel: string; text: string };

/**
 * The desktop app's game overlay (`window.native.overlay`, Zrzur Desktop on
 * Tauri, Windows): who is in your call and who speaks, new messages, and,
 * opened with its key, the call's controls and a chat over the game. The
 * page reports and carries out what the person does there; the app draws.
 */
export type DesktopOverlay = {
  update(call: OverlayCall | null): void;
  /** Older desktop builds have only `update` */
  notify?(toast: {
    title: string;
    body?: string;
    avatar?: string;
    channel?: string;
  }): void;
  chat?(view: OverlayChatView | null): void;
  onAction?(cb: (action: OverlayAction) => void): () => void;
  /** Stills of cameras and screens (newer desktop builds) */
  frames?(frames: Record<string, string>): void;
};

/** The overlay bridge, when this desktop app has one */
export function desktopOverlay(): DesktopOverlay | undefined {
  const native = (window as { native?: { overlay?: DesktopOverlay } }).native;
  return typeof native?.overlay?.update === "function"
    ? native.overlay
    : undefined;
}

/** How many messages the overlay's chat shows */
const CHAT_MESSAGES = 30;

// LiveKit comes with the first call: so does the part that reads it
const OverlayFeed = lazy(() => import("./OverlayFeed"));

/**
 * Feeds the overlay: the call while you are in one, the chat while the
 * overlay is open, and carries out what is pressed there. Nothing at all
 * outside the desktop app.
 */
export function OverlayWorker() {
  const overlay = desktopOverlay();
  const voice = useVoice();
  // a room that lost its connection (and is not rejoining) is no call any
  // more: its people would stay on the overlay
  const inCall = () => !!voice.room() && voice.state() !== "DISCONNECTED";
  // no call: say so, also when this page starts (the app may still show a
  // call from before a reload)
  createEffect(() => {
    if (overlay && !inCall()) {
      overlay.update(null);
      // a new call starts with nobody's screen chosen
      setOverlayWatched(new Set<string>());
    }
  });
  return (
    <Show when={overlay}>
      <Show when={inCall()}>
        <Suspense>
          <OverlayFeed overlay={overlay!} />
        </Suspense>
      </Show>
      <Show when={overlay!.onAction}>
        <OverlayActions overlay={overlay!} />
      </Show>
    </Show>
  );
}

/** What the person presses in the overlay, and its chat */
function OverlayActions(props: { overlay: DesktopOverlay }) {
  const client = useClient();
  const voice = useVoice();
  const state = useState();
  const navigate = useNavigate();
  const { t } = useLingui();

  const [open, setOpen] = createSignal(false);
  // the conversation of the notification clicked last; else the call's
  const [picked, setPicked] = createSignal<string>();
  const chatChannel = () => {
    const id = picked() ?? voice.channel()?.id;
    return id ? client().channels.get(id) : undefined;
  };

  onMount(() => {
    const stop = props.overlay.onAction!((action) => {
      switch (action.type) {
        case "open":
          setOpen(action.open === true);
          break;
        case "toggleMute":
          void voice.toggleMute();
          break;
        case "toggleDeafen":
          void voice.toggleDeafen();
          break;
        case "leave":
          voice.disconnect();
          break;
        case "toggleCamera":
          void voice.toggleCamera();
          break;
        case "toggleShare":
          // starting one picks a screen in the app's window (the app
          // brought it forward); stopping is right away
          void voice.toggleScreenshare();
          break;
        case "frames":
          setOverlayWants({
            camera: action.camera === true,
            screen: action.screen === true,
          });
          break;
        case "watch":
          if (typeof action.id === "string" && action.id.length <= 128)
            setOverlayWatched(new Set([...overlayWatched(), action.id]));
          break;
        case "volume":
          if (typeof action.id === "string" && Number.isFinite(action.value))
            state.voice.setUserVolume(action.id, action.value);
          break;
        case "openChat":
          if (action.channel && client().channels.get(action.channel))
            setPicked(action.channel);
          break;
        case "send": {
          // only into the conversation the chat shows, and only if the
          // person may write there (the app checks what it sends too)
          const channel = chatChannel();
          if (
            channel &&
            channel.id === action.channel &&
            canSend(channel) &&
            typeof action.text === "string" &&
            action.text.trim()
          ) {
            // encrypted chats are encrypted by sendMessage itself (0023)
            void channel.sendMessage(action.text.slice(0, 2000));
          }
          break;
        }
        case "openInApp": {
          const channel = action.channel
            ? client().channels.get(action.channel)
            : chatChannel();
          (
            window as { native?: { focusWindow?: () => void } }
          ).native?.focusWindow?.();
          window.focus();
          if (channel) navigate(channel.path);
          break;
        }
      }
    });
    onCleanup(stop);
  });

  // the chat: sent while the overlay is open, nothing otherwise
  const [messages, setMessages] = createSignal<Message[]>([]);
  createEffect(() => {
    const channel = open() ? chatChannel() : undefined;
    setMessages([]);
    if (!channel) return;
    let alive = true;
    channel
      .fetchMessages({ limit: CHAT_MESSAGES })
      .then((list) => {
        if (alive) setMessages([...list].reverse());
      })
      .catch(() => undefined);
    const onCreate = (message: Message) => {
      if (message.channelId !== channel.id) return;
      setMessages((list) =>
        [...list.filter((m) => m.id !== message.id), message].slice(
          -CHAT_MESSAGES,
        ),
      );
    };
    const onChange = () => setMessages((list) => [...list]);
    const onDelete = (message: { id?: string; _id?: string }) => {
      const id = message.id ?? message._id;
      setMessages((list) => list.filter((m) => m.id !== id));
    };
    const c = client();
    c.on("messageCreate", onCreate);
    c.on("messageUpdate", onChange);
    c.on("messageDecrypted", onChange);
    c.on("messageDelete", onDelete);
    onCleanup(() => {
      alive = false;
      c.removeListener("messageCreate", onCreate);
      c.removeListener("messageUpdate", onChange);
      c.removeListener("messageDecrypted", onChange);
      c.removeListener("messageDelete", onDelete);
    });
  });

  createEffect(() => {
    const channel = open() ? chatChannel() : undefined;
    if (!channel) {
      props.overlay.chat?.(null);
      return;
    }
    const me = client().user?.id;
    const clock = new Intl.DateTimeFormat(undefined, {
      hour: "2-digit",
      minute: "2-digit",
    });
    props.overlay.chat?.({
      channel: channel.id,
      title: channel.serverId
        ? `# ${channel.name}`
        : (channel.displayName ?? channel.name ?? ""),
      canSend: canSend(channel),
      messages: messages().map((m) => ({
        id: m.id,
        author: m.username ?? "",
        // a still picture, https only (the app drops anything else)
        avatar: m.avatarURL ?? "",
        text:
          m.e2ee && m.e2eeState !== "ok"
            ? t`Encrypted message`
            : m.content
              ? m.contentPlain
              : m.attachments?.length
                ? t`Sent an attachment`
                : "",
        time: clock.format(m.createdAt),
        me: m.authorId === me,
      })),
    });
  });
  onCleanup(() => props.overlay.chat?.(null));

  return null;
}

/** The person may write in this conversation */
function canSend(channel: {
  type: string;
  havePermission(...p: "SendMessage"[]): boolean;
}) {
  return (
    channel.type === "SavedMessages" ||
    channel.type === "DirectMessage" ||
    channel.type === "Group" ||
    channel.havePermission("SendMessage")
  );
}
