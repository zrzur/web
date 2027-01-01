/**
 * What can be added to the arrangement: widgets and parts of Zrzur; and the
 * places a shortcuts widget holds. The app's normal dialogs.
 */
import { For, Show, createMemo, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { Channel } from "@zrzur/sdk/solid";
import { css, cx } from "styled-system/css";

import { conversationName } from "@revolt/app/interface/channels/conversationName";
import { useFeature } from "@revolt/app/interface/features";
import { useClient } from "@revolt/client";
import { channelListed } from "@revolt/keybinds/quickSwitch";
import { useState } from "@revolt/state";
import {
  type Part,
  type PartKind,
  MAX_PARTS,
  MAX_SHORTCUTS,
  toggleShortcut,
  updatePart,
} from "@revolt/state/stores/screenLayoutLogic";
import { Dialog } from "@revolt/ui";
import { type IconName, Icon } from "@revolt/ui/icons/Icon";

import { PlacePicture, usePlaceFace } from "./PlaceFace";
import type { Board } from "./board";
import { Cut, rowClass } from "./looks";
import { channelIcon, searchField } from "./panes";
import { GridList } from "./widgets/shared";

type Offer = { kind: PartKind; icon: IconName; name: string; path?: string };

/** The same thing twice is only useful where each shows something else */
const MANY = new Set<PartKind>(["place", "picture", "shortcuts"]);

/** Whether the arrangement has it already */
export const isThere = (parts: Part[], kind: PartKind, path?: string) =>
  path
    ? parts.some((part) => part.path === path)
    : !MANY.has(kind) && parts.some((part) => part.kind === kind);

export function Gallery(props: {
  show: boolean;
  onClose: () => void;
  board: Board;
}) {
  const { t } = useLingui();
  const client = useClient();
  const videoTab = useFeature("advanced:video_tab");
  const parts = () => props.board.parts();
  const full = () => parts().length >= MAX_PARTS;

  const widgets = (): Offer[] => [
    { kind: "clock", icon: "clock", name: t`Clock and date` },
    { kind: "picture", icon: "image", name: t`Picture` },
    { kind: "shortcuts", icon: "squares-four", name: t`Shortcuts` },
    { kind: "voice", icon: "speaker-high", name: t`In voice now` },
    { kind: "friends", icon: "users", name: t`Friends online` },
    { kind: "chats", icon: "chat-circle", name: t`Conversations` },
    { kind: "events", icon: "calendar", name: t`Coming events` },
    { kind: "mentions", icon: "at", name: t`Mentions` },
  ];
  const own = (): Offer[] => {
    const notes = (client().channels.toList() as Channel[]).find(
      (channel) => channel.type === "SavedMessages",
    );
    return [
      { kind: "chips", icon: "dots-three", name: t`Channels in one line` },
      { kind: "channels", icon: "list", name: t`Channel list` },
      { kind: "members", icon: "users-three", name: t`Members` },
      { kind: "place", icon: "compass", name: t`A place of its own` },
      { kind: "call", icon: "waveform", name: t`The call` },
      { kind: "stage", icon: "monitor", name: t`Screen share` },
      { kind: "callchat", icon: "chat-centered-text", name: t`Call chat` },
      ...(videoTab()
        ? [
            {
              kind: "place",
              icon: "play",
              name: t`Video`,
              path: "/video",
            } as const,
          ]
        : []),
      ...(notes
        ? [
            {
              kind: "place",
              icon: "notebook",
              name: t`Saved notes`,
              path: `/channel/${notes.id}`,
            } as const,
          ]
        : []),
    ];
  };

  const group = (title: string, offers: Offer[]) => (
    <section>
      <h3 class={groupName}>{title}</h3>
      <div class={grid}>
        <For each={offers}>
          {(offer) => (
            <button
              type="button"
              class={cx(rowClass, offerRow)}
              disabled={full() || isThere(parts(), offer.kind, offer.path)}
              data-offer={offer.path ?? offer.kind}
              onClick={() => {
                props.onClose();
                props.board.add(offer.kind, offer.path);
              }}
            >
              <Icon name={offer.icon} size={20} />
              <Cut>{offer.name}</Cut>
            </button>
          )}
        </For>
      </div>
    </section>
  );

  return (
    <Dialog
      show={props.show}
      onClose={props.onClose}
      title={<Trans>Add to your arrangement</Trans>}
      description={
        full() ? (
          <Trans>It is full. Remove a part to add another.</Trans>
        ) : undefined
      }
    >
      <div class={groups}>
        {group(t`Widgets`, widgets())}
        {group(t`Parts of Zrzur`, own())}
      </div>
    </Dialog>
  );
}

type Line = { head: string } | { path: string; name: string; icon?: IconName };

/** Choose the places of a shortcuts widget; each is saved as it is chosen */
export function ShortcutsDialog(props: {
  /** the part, while the box is open */
  part?: string;
  onClose: () => void;
  board: Board;
}) {
  const { t } = useLingui();
  const client = useClient();
  const state = useState();
  const faceOf = usePlaceFace();
  const videoTab = useFeature("advanced:video_tab");
  const [query, setQuery] = createSignal("");
  const close = () => {
    setQuery("");
    props.onClose();
  };
  const fold = (text: string) => text.toLocaleLowerCase().normalize("NFKD");

  const lines = createMemo((): Line[] => {
    if (!props.part) return [];
    const find = fold(query().trim());
    const hit = (text: string) => !find || fold(text).includes(find);
    const out: Line[] = [];
    const add = (head: string, places: Line[]) => {
      if (places.length) out.push({ head }, ...places);
    };
    const pages: { path: string; name: string; icon: IconName }[] = [
      { path: "/app", name: t`Home`, icon: "house" },
      { path: "/friends", name: t`Friends`, icon: "users" },
      { path: "/events", name: t`My events`, icon: "calendar" },
      { path: "/discover", name: t`Discover`, icon: "compass" },
    ];
    if (videoTab())
      pages.push({ path: "/video", name: t`Video`, icon: "play" });
    add(
      t`Pages`,
      pages.filter((page) => hit(page.name)),
    );
    add(
      t`Conversations`,
      state.ordering
        .orderedConversations(client())
        .map((channel) => ({
          path: `/channel/${channel.id}`,
          name:
            channel.type === "SavedMessages"
              ? t`Saved notes`
              : (conversationName(channel) ?? ""),
        }))
        .filter((entry) => hit(entry.name)),
    );
    for (const server of state.ordering.orderedServers(client())) {
      const whole = hit(server.name);
      add(server.name, [
        ...(whole
          ? [
              {
                path: `/server/${server.id}`,
                name: server.name,
                icon: "house",
              } as const,
            ]
          : []),
        ...server.orderedChannels
          .flatMap((category) => category.channels)
          .filter(
            (channel) =>
              channelListed(channel) && (whole || hit(channel.name ?? "")),
          )
          .map((channel) => ({
            path: `/server/${server.id}/channel/${channel.id}`,
            name: channel.name ?? "",
            icon: channelIcon(channel),
          })),
      ]);
    }
    return out;
  });
  const chosen = () =>
    props.board.parts().find((part) => part.id === props.part)?.items ?? [];
  const count = () => chosen().length;
  const most = () => MAX_SHORTCUTS;

  return (
    <Dialog
      show={!!props.part}
      onClose={close}
      title={<Trans>Shortcuts</Trans>}
      description={t`${count()} of ${most()} chosen`}
      showClose={false}
      actions={[{ text: <Trans>Done</Trans> }]}
    >
      <div class={picker}>
        <input
          class={searchField}
          placeholder={t`Find a channel, a server or a conversation`}
          aria-label={t`Find a channel, a server or a conversation`}
          value={query()}
          onInput={(event) => setQuery(event.currentTarget.value)}
        />
        <div class={places}>
          <GridList items={lines()} width={1} least={1} row={34}>
            {(line) =>
              "head" in line ? (
                <div class={placesHead}>
                  <Cut>
                    <bdi>{line.head}</bdi>
                  </Cut>
                </div>
              ) : (
                <button
                  type="button"
                  class={cx(rowClass, placeRow)}
                  aria-pressed={chosen().includes(line.path)}
                  onClick={() =>
                    state.screenLayout.setParts(
                      updatePart(props.board.parts(), props.part!, {
                        items: toggleShortcut(chosen(), line.path),
                      }),
                    )
                  }
                >
                  <Show
                    when={line.icon}
                    fallback={
                      <PlacePicture face={faceOf(line.path)} size={20} />
                    }
                  >
                    <Icon name={line.icon!} size={18} />
                  </Show>
                  <Cut grow>
                    <bdi>{line.name}</bdi>
                  </Cut>
                </button>
              )
            }
          </GridList>
        </div>
      </div>
    </Dialog>
  );
}

const groups = css({ display: "flex", flexDirection: "column", gap: "14px" });
const groupName = css({
  margin: 0,
  padding: "0 10px 4px",
  fontSize: "12px",
  lineHeight: "18px",
  fontWeight: 700,
  color: "var(--z-fg-muted)",
});
const grid = css({
  display: "grid",
  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
  gap: "4px 8px",
});
const offerRow = css({
  height: "40px",
  paddingInline: "10px",
  fontSize: "15px",
  color: "var(--z-fg-primary)",
});
const picker = css({
  display: "flex",
  flexDirection: "column",
  gap: "8px",
  "& > input": { flex: "none", height: "38px" },
});
const places = css({
  display: "flex",
  height: "clamp(160px, calc(100vh - 330px), 440px)",
  marginInline: "-6px",
});
const placesHead = css({
  display: "flex",
  alignItems: "flex-end",
  height: "34px",
  boxSizing: "border-box",
  padding: "0 8px 4px",
  fontSize: "12px",
  fontWeight: 700,
  color: "var(--z-fg-muted)",
});
const placeRow = css({ height: "32px" });
