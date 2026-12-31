/**
 * Once in the app, while signed in to a server that has activities on:
 * follows the server, draws the running activity and tells its page what it
 * may know.
 */
import { createEffect, createSignal, on, onCleanup, onMount } from "solid-js";

import { useLingui } from "@lingui/solid/macro";

import { setActivityLauncher } from "@revolt/app/interface/channels/text/interactions/store";
import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { useVoice } from "@revolt/rtc";
import { useSnackbar } from "@revolt/ui/components/design/Snackbar";

import { ActivityHost } from "./ActivityLayer";
import { friendsAgain } from "./doings";
import { launch } from "./flow";
import { type Facts, type VoiceFacts, noFacts, rightsOf } from "./known";
import { mayRunIn } from "./mayRun";
import { takeOpened } from "./opened";
import {
  type Lent,
  attach,
  end,
  mine,
  session,
  tellPage,
  using,
} from "./store";

export default function ActivitiesRoot() {
  const client = useClient();
  const voice = useVoice();
  const modals = useModals();
  const navigate = useNavigate();
  const snackbar = useSnackbar();
  const { i18n } = useLingui();

  const callRoom = () =>
    voice.state() === "CONNECTED" ? voice.channel()?.id : undefined;

  onMount(() => {
    const own = client();
    const lent: Lent = {
      client: own,
      callRoom,
      language: () => i18n().locale,
      ask: (view) =>
        new Promise((done) =>
          modals.openModal({
            type: "activity",
            view,
            reply: (answer) => done(answer as never),
          }),
        ),
      show: (view) => modals.openModal({ type: "activity", view }),
      say: (message) => snackbar.show({ message, replaceActive: true }),
      goTo: (id) => {
        const ch = own.channels.get(id);
        if (ch && !location.pathname.includes(`/channel/${id}`))
          navigate(ch.path);
      },
      call: (id) => {
        const ch = own.channels.get(id);
        if (ch?.isVoiceRoom) void voice.connect(ch);
      },
      profile: (id) => {
        const user = own.users.get(id);
        if (user) modals.openModal({ type: "user_profile", user });
      },
    };
    onCleanup(attach(lent));
    onCleanup(setActivityLauncher((app, room) => void launch(app, room)));
  });

  // the address the app was opened with, once the room it names is here; a
  // room this person does not see never comes, and nothing is said of it
  const link = takeOpened();
  const [named, setNamed] = createSignal(
    link && "room" in link ? link.room : undefined,
  );
  const late = setTimeout(() => setNamed(undefined), 30_000);
  onCleanup(() => clearTimeout(late));
  createEffect(() => {
    const room = named();
    if (!room || !using()) return;
    const ch = client().channels.get(room.channel);
    if (ch?.serverId !== room.server || !mayRunIn(client(), ch)) return;
    setNamed(undefined);
    // opened once; a reload does not ask again
    if (location.pathname.includes(`/channel/${room.channel}`))
      navigate(location.pathname, { replace: true });
    using()!.show({ view: "room", link: room });
  });

  // the call ending ends its activity too; one of a chat goes on
  createEffect(
    on(callRoom, (room) => {
      const s = session();
      if (s && !s.chat && voice.channel()?.id !== s.channel && !room) end();
      else if (s && !s.chat && room && room !== s.channel) end();
    }),
  );
  createEffect(
    on(
      () => i18n().locale,
      (locale) => {
        const b = session()?.bridge;
        if (b) tellPage(...b.setLanguage(locale));
      },
      { defer: true },
    ),
  );

  /** What the page may be told of the people and the place, at this moment */
  function facts(): Facts | undefined {
    const s = session();
    const known = mine()?.app?.known_as;
    const own = client();
    const me = own.user;
    const ch = own.channels.get(s?.channel ?? "");
    if (!s || s.kind !== "app" || !known || !me || !ch) return undefined;
    // of a private chat the page learns nothing: neither name nor topic
    const server = ch.serverId ? ch.server : undefined;
    const member = server
      ? own.serverMembers.getByKey({ server: server.id, user: me.id })
      : undefined;
    const colour = member?.roleColour;
    const heard = new Map<string, VoiceFacts>();
    // nothing of a call for the page of a chat
    if (!s.chat)
      for (const [id, p] of Object.entries(known)) {
        if (id === me.id)
          heard.set(p.id, { muted: !voice.microphone(), deaf: voice.deafen() });
        else if (p.voice) {
          const v = ch.voiceParticipants.get(id);
          if (v)
            heard.set(p.id, {
              muted: !v.isPublishing(),
              deaf: !v.isReceiving(),
            });
        }
      }
    return {
      ...noFacts(),
      nick: member?.nickname ?? null,
      colour: colour && /^#[0-9a-f]{6}$/i.test(colour) ? colour : null,
      account: {
        username: me.username,
        name: me.displayName ?? null,
        avatar: me.avatar?.id ?? null,
      },
      rights: rightsOf(ch.permission),
      serverName: server?.name ?? "",
      topic: server ? (ch.description ?? null) : null,
      voice: heard,
      faces: new Set(
        Object.entries(known)
          .filter(([id]) => !!own.users.get(id)?.avatar)
          .map(([, p]) => p.id),
      ),
    };
  }

  /** Who speaks, by number: only those the server said may be told of */
  function speaking(): Set<string> {
    const s = session();
    const known = mine()?.app?.known_as;
    const room = voice.room();
    const out = new Set<string>();
    if (!s || s.chat || !known || !room) return out;
    const me = client().user?.id;
    for (const p of [
      room.localParticipant,
      ...room.remoteParticipants.values(),
    ]) {
      const who = known[p.identity];
      if (p.isSpeaking && who && (who.voice || p.identity === me))
        out.add(who.id);
    }
    return out;
  }

  let ticks = 0;
  function tick() {
    const b = session()?.bridge;
    if (!b || session()!.kind !== "app") return;
    tellPage(...b.setSpeaking(speaking()));
    if (++ticks % 4) return;
    const now = facts();
    if (now) tellPage(...b.setFacts(now));
    friendsAgain();
  }

  return <ActivityHost tick={tick} />;
}
