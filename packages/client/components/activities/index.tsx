/**
 * What the rest of the app puts into its screens. Each of these draws and
 * loads nothing until the server says that activities are on, and off is
 * what a server says that does not know them.
 */
import { type Component, Show } from "solid-js";

import { Navigate } from "@revolt/routing";

import type { Channel, Message } from "@zrzur/sdk/solid";

import { useClient } from "@revolt/client";
import { lazyRetry } from "@revolt/ui/components/utils/lazyRetry";

import { readActivityLink } from "./links";
import { activitiesOn, mayRunIn } from "./mayRun";
// here, so that it sees the address before anything changes it
import "./opened";

const nothing = () => null;
const Root = lazyRetry(() => import("./Root"), nothing);
const OpenLink = lazyRetry(() => import("./OpenLink"), nothing);
const Card = lazyRetry(() => import("./MessageCard"), nothing);
/** One file for all of them, asked for once (again after a failure) */
let places: Promise<typeof import("./Places")> | undefined;
const loadPlaces = () =>
  (places ??= import("./Places").catch((e: unknown) => {
    places = undefined;
    throw e;
  }));
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const place = <T extends Component<any>>(
  pick: (all: typeof import("./Places")) => T,
) =>
  lazyRetry<T>(
    () => loadPlaces().then((all) => ({ default: pick(all) })),
    nothing as unknown as T,
  );
const Call = place((p) => p.CallActivity);
const CallButton = place((p) => p.ActivityCallButton);
const PanelButton = place((p) => p.ActivityPanelButton);
const Chat = place((p) => p.ChatActivity);
const ChatButton = place((p) => p.ChatActivityButton);
const InList = place((p) => p.ChannelActivityLine);

function useOn() {
  const client = useClient();
  return (channel: Channel | undefined) => mayRunIn(client(), channel);
}

export function Activities() {
  const client = useClient();
  const me = () => {
    // the person is a plain field: this is what tells that they came
    client()?.ready?.();
    return client()?.user?.id;
  };
  return (
    <Show when={activitiesOn(client()) && me()} keyed>
      <Root />
    </Show>
  );
}

/** `/activities/<bot>`; the home screen where they are off */
export function ActivityLinkPage() {
  const client = useClient();
  const address = location.href;
  return (
    <Show
      when={activitiesOn(client())}
      fallback={
        // not before the server has said what it has
        <Show when={client()?.configured?.() ?? true}>
          <Navigate href="/app" />
        </Show>
      }
    >
      <OpenLink address={address} />
    </Show>
  );
}

export function ActivityInCall(props: { channel?: Channel }) {
  const on = useOn();
  return (
    <Show when={on(props.channel) && props.channel}>
      {(channel) => <Call channel={channel()} />}
    </Show>
  );
}

export function ActivityButton(props: {
  channel?: Channel;
  size: "xs" | "sm";
  iconSize: number;
}) {
  const on = useOn();
  return (
    <Show when={on(props.channel) && props.channel}>
      {(channel) => (
        <CallButton
          channel={channel()}
          size={props.size}
          iconSize={props.iconSize}
        />
      )}
    </Show>
  );
}

export function ActivityInPanel(props: { channel?: Channel; class: string }) {
  const on = useOn();
  return (
    <Show when={on(props.channel) && props.channel}>
      {(channel) => <PanelButton channel={channel()} class={props.class} />}
    </Show>
  );
}

export function ActivityInChat(props: { channel: Channel }) {
  const on = useOn();
  return (
    <Show when={on(props.channel) && !props.channel.isVoiceRoom}>
      <Chat channel={props.channel} />
    </Show>
  );
}

export function ActivityChatButton(props: { channel: Channel }) {
  const on = useOn();
  return (
    <Show when={on(props.channel) && !props.channel.isVoiceRoom}>
      <ChatButton channel={props.channel} />
    </Show>
  );
}

export function ActivityInList(props: { channel: Channel }) {
  const on = useOn();
  return (
    <Show when={on(props.channel)}>
      <InList channel={props.channel.id} />
    </Show>
  );
}

/**
 * Whether a message is nothing but a link to an activity in a room this
 * person sees: its card stands in place of the link.
 */
export function useActivityAlone() {
  const client = useClient();
  return (message: Message) => {
    if (!activitiesOn(client())) return false;
    const link = readActivityLink(message.content);
    if (!link || !("room" in link)) return false;
    const channel = client().channels.get(link.room.channel);
    return (
      channel?.serverId === link.room.server && mayRunIn(client(), channel)
    );
  };
}

export function ActivityCard(props: { message: Message }) {
  const client = useClient();
  const link = () =>
    activitiesOn(client())
      ? readActivityLink(props.message.content)
      : undefined;
  return (
    <Show when={link()}>
      {(link) => <Card link={link()} channel={props.message.channelId} />}
    </Show>
  );
}
