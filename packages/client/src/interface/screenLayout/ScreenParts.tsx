/**
 * Screen layout (proposal 0038): the window in parts on top of each other.
 *
 * Each part shows what its owner chose: the place you are (the page the
 * sidebar and links lead to), a place of its own (any channel of any server,
 * a conversation, a voice room…), the channel list of your server, who is
 * in your channel, or the call you are in (CallPane.tsx). The lines between parts drag; a part folds to its bar.
 * Everything is kept on this device (state/stores/ScreenLayout.ts).
 */
import {
  type JSX,
  For,
  Match,
  Show,
  Switch,
  children,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  onMount,
  untrack,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import {
  MemoryRouter,
  createMemoryHistory,
  useLocation,
  useNavigate,
} from "@solidjs/router";
import type { Channel, Server } from "@zrzur/sdk/solid";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { conversationName } from "@revolt/app/interface/channels/conversationName";
import {
  SideViewContext,
  useTabs,
} from "@revolt/app/interface/desktop/tabs/TabsContext";
import { useFeature } from "@revolt/app/interface/features";
import {
  ContextMenu,
  ContextMenuButton,
  ContextMenuDivider,
} from "@revolt/app/menus/ContextMenu";
import { useClient } from "@revolt/client";
import { NarrowLayout } from "@revolt/common";
import { openInWindow } from "@revolt/common/lib/sideWindow";
import { channelListed } from "@revolt/keybinds/quickSwitch";
import { useModals } from "@revolt/modal";
import { useSmartParams } from "@revolt/routing";
import { useState } from "@revolt/state";
import {
  browseFromPath,
  isBrowsePath,
  pageHost,
} from "@revolt/state/stores/browsePlace";
import {
  type Part,
  type PartKind,
  MAX_PARTS,
  MIN_PARTS,
  TEXT_ZOOM,
  movePart,
  removePart,
  resizeAt,
  setKind,
  sidePartId,
  splitPart,
  updatePart,
  withSidePart,
} from "@revolt/state/stores/screenLayoutLogic";
import { tabbablePath } from "@revolt/state/stores/tabPlace";
import { splitTab, tabPath } from "@revolt/state/stores/tabsLogic";
import { videoFromPath, videoSiteName } from "@revolt/state/stores/videoPlace";
import { Avatar } from "@revolt/ui";
import { PageBoundary } from "@revolt/ui/components/utils/PageBoundary";
import { type IconName, Icon } from "@revolt/ui/icons/Icon";

import { MemberSidebar } from "../channels/text/MemberSidebar";

import { ChannelList } from "../Sidebar";
import { sideRoutes } from "../SplitSide";
import { CallPane } from "./CallPane";

/** Height of a part's bar (px) */
const BAR = 30;

/** The window in parts (drawn by Interface while Screen layout is on) */
export default function ScreenParts(props: { children?: JSX.Element }) {
  const state = useState();
  const { t } = useLingui();
  const parts = () => state.screenLayout.parts;
  const save = (next: Part[]) => state.screenLayout.setParts(next);
  // the page you are on, made once: it moves between parts without starting again
  const page = children(() => props.children);
  // the parts by id, so dragging a line never draws a part again
  const ids = createMemo(() => parts().map((part) => part.id), undefined, {
    equals: (a, b) => a.length === b.length && a.every((id, i) => id === b[i]),
  });
  const partOf = (id: string) => parts().find((part) => part.id === id);
  // a part choosing its place shows the picker instead of its page
  const [picking, setPicking] = createSignal<string>();
  // something else gave the part its place meanwhile (a video link opened
  // beside the chat): the picker gives way to it
  createEffect(
    on(
      () => {
        const id = picking();
        return id ? partOf(id)?.path : undefined;
      },
      (path, before) => {
        if (picking() && before !== undefined && path !== before)
          setPicking(undefined);
      },
    ),
  );

  // tabs, split view (proposal 0040): on a tall window the side tab shows
  // in the first part of its own place, kept in step with the tab
  const tabs = useTabs();
  const sidePath = createMemo(() => {
    const value = tabs?.tabs();
    const side = value ? splitTab(value) : undefined;
    return side ? tabPath(side) : undefined;
  });
  const sideId = () => (sidePath() ? sidePartId(parts()) : undefined);
  createEffect(
    on(sidePath, (path) => {
      if (!path) return;
      // the part takes the tab's place, so its bar names it and it stays
      // there when split view closes
      const next = withSidePart(untrack(parts), path);
      const id = sidePartId(next);
      const part = next.find((entry) => entry.id === id);
      save(id && part?.path !== path ? updatePart(next, id, { path }) : next);
    }),
  );
  const sideFocused = () => !!tabs?.tabs()?.sideFocus;

  let column!: HTMLDivElement;
  const rows = () =>
    parts()
      .map((part) =>
        part.folded ? `${BAR}px` : `minmax(${BAR}px, ${part.size}fr)`,
      )
      .join(" 8px ");

  // dragging the line under part `index`
  const startResize = (index: number, event: PointerEvent) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const handle = event.currentTarget as HTMLElement;
    handle.setPointerCapture(event.pointerId);
    const height = column.getBoundingClientRect().height || 1;
    let last = event.clientY;
    const move = (moved: PointerEvent) => {
      const delta = ((moved.clientY - last) / height) * 100;
      last = moved.clientY;
      save(resizeAt(untrack(parts), index, delta));
    };
    const stop = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", stop);
      handle.removeEventListener("pointercancel", stop);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", stop);
    handle.addEventListener("pointercancel", stop);
  };
  // arrow keys on a line move it too
  const keyResize = (index: number, event: KeyboardEvent) => {
    const by = event.key === "ArrowUp" ? -3 : event.key === "ArrowDown" ? 3 : 0;
    if (!by) return;
    event.preventDefault();
    save(resizeAt(parts(), index, by));
  };
  const toggleFold = (id: string) =>
    save(updatePart(parts(), id, { folded: !partOf(id)?.folded }));

  return (
    <Column
      ref={column}
      role="region"
      aria-label={t`Screen layout`}
      data-screen-parts
      style={{ "grid-template-rows": rows() }}
    >
      <For each={ids()}>
        {(id, index) => {
          const part = () => partOf(id)!;
          return (
            <Show when={partOf(id)}>
              <PartBox
                data-kind={part().kind}
                data-folded={!!part().folded}
                data-composer-scope
                // the side tab of split view: clicks give it the focus, and
                // the sidebar's places open in it then (TabsContext.tsx)
                data-split-side={sideId() === id ? "" : undefined}
                data-focused={sideId() === id ? sideFocused() : undefined}
              >
                <PartBar
                  part={part()}
                  index={index()}
                  count={ids().length}
                  onPick={() => setPicking(picking() === id ? undefined : id)}
                  onFold={() => toggleFold(id)}
                  save={save}
                  parts={parts}
                />
                <Show when={!part().folded}>
                  <Body style={{ zoom: TEXT_ZOOM[state.screenLayout.text] }}>
                    <Switch>
                      <Match when={picking() === id}>
                        <PlacePicker
                          onPick={(path) => {
                            setPicking(undefined);
                            save(setKind(parts(), id, "place", path));
                          }}
                          onCancel={() => setPicking(undefined)}
                        />
                      </Match>
                      <Match when={part().kind === "here"}>{page()}</Match>
                      <Match when={part().kind === "place"}>
                        <Show
                          when={sideId() === id ? sidePath() : part().path}
                          fallback={
                            <Empty>
                              <Trans>This part shows a place of its own.</Trans>
                              <button
                                type="button"
                                class={linkButton}
                                onClick={() => setPicking(id)}
                              >
                                <Trans>Choose a place</Trans>
                              </button>
                            </Empty>
                          }
                        >
                          {(path) => (
                            // the same pane follows the address (drawn
                            // again only for another part)
                            <PlacePane
                              path={path()}
                              onMoved={(next) => {
                                if (sideId() === id) tabs?.sideNavigated(next);
                                save(updatePart(parts(), id, { path: next }));
                              }}
                            />
                          )}
                        </Show>
                      </Match>
                      <Match when={part().kind === "channels"}>
                        <ChannelsPane />
                      </Match>
                      <Match when={part().kind === "call"}>
                        <CallPane />
                      </Match>
                      <Match when={part().kind === "members"}>
                        <MembersPane />
                      </Match>
                    </Switch>
                  </Body>
                </Show>
              </PartBox>
              <Show when={index() < ids().length - 1}>
                <div
                  class={lineClass}
                  role="separator"
                  aria-orientation="horizontal"
                  aria-label={t`Resize the parts`}
                  tabIndex={0}
                  onPointerDown={(event) => startResize(index(), event)}
                  onKeyDown={(event) => keyResize(index(), event)}
                  onDblClick={() => toggleFold(id)}
                />
              </Show>
            </Show>
          );
        }}
      </For>
    </Column>
  );
}

/** What a part shows, in words, with its icon */
function usePartName() {
  const { t } = useLingui();
  const client = useClient();
  const placeName = (path?: string): { name: string; icon: IconName } => {
    if (!path) return { name: t`A place`, icon: "compass" };
    const channelId = /\/channel\/([^/]+)/.exec(path)?.[1];
    if (channelId) {
      const channel = client().channels.get(channelId) as Channel | undefined;
      if (channel?.type === "TextChannel")
        return {
          name: `${channel.name ?? ""} · ${channel.server?.name ?? ""}`,
          icon: channel.isVoice
            ? "speaker-high"
            : channel.isForum
              ? "chats-circle"
              : "hash",
        };
      if (channel)
        return {
          name:
            channel.type === "SavedMessages"
              ? t`Saved notes`
              : (conversationName(channel) ?? t`Conversation`),
          icon: "chat-circle",
        };
      return { name: t`A channel`, icon: "hash" };
    }
    if (path.startsWith("/friends"))
      return { name: t`Friends`, icon: "users-three" };
    if (/^\/video(\/|$)/.test(path)) {
      const video = videoFromPath(path);
      return { name: video ? videoSiteName(video) : t`Video`, icon: "play" };
    }
    if (isBrowsePath(path)) {
      const page = browseFromPath(path);
      return { name: page ? pageHost(page) : t`Web page`, icon: "globe" };
    }
    const serverId = /^\/server\/([^/]+)/.exec(path)?.[1];
    if (serverId)
      return {
        name:
          (client().servers.get(serverId) as Server | undefined)?.name ??
          t`Server`,
        icon: "house",
      };
    return { name: t`Home`, icon: "house" };
  };
  return (part: Part): { name: string; icon: IconName } => {
    switch (part.kind) {
      case "here":
        return { name: t`Where I am`, icon: "compass" };
      case "channels":
        return { name: t`Channel list`, icon: "list" };
      case "members":
        return { name: t`Members`, icon: "users-three" };
      case "call":
        return { name: t`The call`, icon: "waveform" };
      case "place":
        return placeName(part.path);
    }
  };
}

/** A part's bar: what it shows (a menu to change it), fold */
function PartBar(props: {
  part: Part;
  index: number;
  count: number;
  parts: () => Part[];
  save: (parts: Part[]) => void;
  onPick: () => void;
  onFold: () => void;
}) {
  const { t } = useLingui();
  const { openModal } = useModals();
  const nameOf = usePartName();
  const name = () => nameOf(props.part);
  const tabs = useTabs();
  const state = useState();
  const videoTab = useFeature("advanced:video_tab");
  const ownWindow = useFeature("advanced:own_window");
  const show = (kind: PartKind) =>
    props.save(setKind(props.parts(), props.part.id, kind));

  const menu = () => (
    <ContextMenu>
      <ContextMenuButton
        icon={<Icon name="compass" size={18} />}
        onClick={() => show("here")}
      >
        <Trans>Where I am</Trans>
      </ContextMenuButton>
      <ContextMenuButton
        icon={<Icon name="hash" size={18} />}
        onClick={() => props.onPick()}
      >
        <Trans>A place of its own…</Trans>
      </ContextMenuButton>
      <ContextMenuButton
        icon={<Icon name="list" size={18} />}
        onClick={() => show("channels")}
      >
        <Trans>Channel list</Trans>
      </ContextMenuButton>
      <ContextMenuButton
        icon={<Icon name="users-three" size={18} />}
        onClick={() => show("members")}
      >
        <Trans>Members</Trans>
      </ContextMenuButton>
      <ContextMenuButton
        icon={<Icon name="waveform" size={18} />}
        onClick={() => show("call")}
      >
        <Trans>The call</Trans>
      </ContextMenuButton>
      <Show when={videoTab()}>
        <ContextMenuButton
          icon={<Icon name="play" size={18} />}
          onClick={() =>
            props.save(setKind(props.parts(), props.part.id, "place", "/video"))
          }
        >
          <Trans>A video…</Trans>
        </ContextMenuButton>
      </Show>
      {/* a place of its own as a tab, while tabs are on */}
      <Show
        when={tabs?.enabled() && props.part.kind === "place" && props.part.path}
      >
        <ContextMenuButton
          icon={<Icon name="plus" size={18} />}
          onClick={() => tabs?.openPath(props.part.path!)}
        >
          <Trans>Open in a new tab</Trans>
        </ContextMenuButton>
      </Show>
      <Show
        when={ownWindow() && props.part.kind === "place" && props.part.path}
      >
        <ContextMenuButton
          icon={<Icon name="app-window" size={18} />}
          onClick={() => openInWindow(props.part.path!)}
        >
          <Trans>Open in a new window</Trans>
        </ContextMenuButton>
      </Show>
      <ContextMenuDivider />
      <Show when={props.count < MAX_PARTS}>
        <ContextMenuButton
          icon={<Icon name="split-view" size={18} />}
          onClick={() =>
            props.save(splitPart(props.parts(), props.part.id, "members"))
          }
        >
          <Trans>Split this part</Trans>
        </ContextMenuButton>
      </Show>
      <Show when={props.index > 0}>
        <ContextMenuButton
          icon={<Icon name="caret-up" size={18} />}
          onClick={() => props.save(movePart(props.parts(), props.part.id, -1))}
        >
          <Trans>Move up</Trans>
        </ContextMenuButton>
      </Show>
      <Show when={props.index < props.count - 1}>
        <ContextMenuButton
          icon={<Icon name="caret-down" size={18} />}
          onClick={() => props.save(movePart(props.parts(), props.part.id, 1))}
        >
          <Trans>Move down</Trans>
        </ContextMenuButton>
      </Show>
      <Show when={props.count > MIN_PARTS && props.part.kind !== "here"}>
        <ContextMenuButton
          destructive
          icon={<Icon name="trash" size={18} />}
          onClick={() => props.save(removePart(props.parts(), props.part.id))}
        >
          <Trans>Remove this part</Trans>
        </ContextMenuButton>
      </Show>
      {/* the saved setups: switch with one click (proposal 0040) */}
      <Show when={state.screenLayout.setups.length}>
        <ContextMenuDivider />
        <For each={state.screenLayout.setups}>
          {(setup) => (
            <ContextMenuButton
              icon={<Icon name="squares-four" size={18} />}
              onClick={() => state.screenLayout.useSetup(setup.id)}
            >
              {setup.name}
            </ContextMenuButton>
          )}
        </For>
      </Show>
      <ContextMenuDivider />
      {/* one click back to the app as it always was (the parts stay saved) */}
      <ContextMenuButton
        icon={<Icon name="square" size={18} />}
        onClick={() => state.screenLayout.setMode("off")}
      >
        <Trans>Back to one screen</Trans>
      </ContextMenuButton>
      <ContextMenuButton
        icon={<Icon name="sliders-horizontal" size={18} />}
        onClick={() =>
          openModal({
            type: "settings",
            config: "user",
            context: { page: "screen-layout" },
          })
        }
      >
        <Trans>Screen layout settings</Trans>
      </ContextMenuButton>
    </ContextMenu>
  );

  return (
    <Bar>
      <button
        type="button"
        class={barButton}
        aria-label={t`Change what this part shows: ${name().name}`}
        // under its button (a menu button, not a right-click): from the
        // keyboard it opened where the mouse last was, in a corner
        use:floating={{
          contextMenu: menu,
          contextMenuHandler: "click",
          contextMenuPlacement: "bottom-start",
        }}
      >
        <Icon name={name().icon} size={15} />
        <span class={barName} dir="auto">
          {name().name}
        </span>
        <Icon name="caret-down" size={13} />
      </button>
      <span style={{ flex: 1 }} />
      <button
        type="button"
        class={barIcon}
        aria-label={props.part.folded ? t`Unfold this part` : t`Fold this part`}
        aria-expanded={!props.part.folded}
        onClick={() => props.onFold()}
        use:floating={{
          tooltip: {
            placement: "bottom",
            content: props.part.folded
              ? t`Unfold this part`
              : t`Fold this part`,
          },
        }}
      >
        <Icon name={props.part.folded ? "caret-down" : "caret-up"} size={15} />
      </button>
    </Bar>
  );
}

/** A place of its own: its own router, its links stay inside it */
function PlacePane(props: { path: string; onMoved: (path: string) => void }) {
  const history = createMemoryHistory();
  history.set({
    value: untrack(() => props.path),
    replace: true,
    scroll: false,
  });
  const [listOpen, setListOpen] = createSignal(false);
  let box!: HTMLDivElement;
  return (
    <PaneBox ref={box} data-place-part>
      <SideViewContext.Provider
        value={{ listOpen, toggleList: () => setListOpen((open) => !open) }}
      >
        <NarrowLayout when={() => true}>
          <MemoryRouter
            history={history}
            explicitLinks
            root={(root) => (
              <PlaceShell
                path={() => props.path}
                onMoved={props.onMoved}
                box={() => box}
                listOpen={listOpen}
              >
                {root.children}
              </PlaceShell>
            )}
          >
            {sideRoutes()}
          </MemoryRouter>
        </NarrowLayout>
      </SideViewContext.Provider>
    </PaneBox>
  );
}

function PlaceShell(props: {
  path: () => string;
  onMoved: (path: string) => void;
  box: () => HTMLDivElement;
  listOpen: () => boolean;
  children?: JSX.Element;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const params = useSmartParams();

  // a new place chosen for this part: go there
  createEffect(
    on(props.path, (path) => {
      if (path !== untrack(() => location.pathname)) navigate(path);
    }),
  );
  // moved inside the part: it remembers where it is
  createEffect(
    on(
      () => location.pathname,
      (path) => {
        if (path !== untrack(props.path)) props.onMoved(path);
      },
      { defer: true },
    ),
  );
  // a link in this part opens in this part
  onMount(() => {
    const box = props.box();
    const onClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!link || link.getAttribute("target")) return;
      const path = tabbablePath(
        link.getAttribute("href")!,
        window.location.origin,
      );
      if (!path) return;
      event.preventDefault();
      navigate(path);
    };
    box.addEventListener("click", onClick, true);
    onCleanup(() => box.removeEventListener("click", onClick, true));
  });

  return (
    <Row>
      <Show when={props.listOpen()}>
        <SideList>
          <ChannelList server={params().serverId} />
        </SideList>
      </Show>
      <Page>
        <PageBoundary resetKey={() => location.pathname}>
          {props.children}
        </PageBoundary>
      </Page>
    </Row>
  );
}

/** The channel list of the server you are in, in columns */
function ChannelsPane() {
  const params = useSmartParams();
  return (
    <ListColumns data-channels-part>
      <ChannelList server={params().serverId} />
    </ListColumns>
  );
}

/** Who is in the channel you are in */
function MembersPane() {
  const client = useClient();
  const params = useSmartParams();
  const channel = () => {
    const id = params().channelId;
    const found = id
      ? (client().channels.get(id) as Channel | undefined)
      : undefined;
    return found && (found.type === "TextChannel" || found.type === "Group")
      ? found
      : undefined;
  };
  let scroller!: HTMLDivElement;
  return (
    <Show
      when={channel()}
      keyed
      fallback={
        <Empty>
          <Trans>Open a channel to see who is in it.</Trans>
        </Empty>
      }
    >
      {(channel) => (
        <div
          ref={scroller}
          class={membersClass}
          use:scrollable={{ direction: "y", showOnHover: true }}
        >
          <MemberSidebar channel={channel} scrollTargetElement={scroller} />
        </div>
      )}
    </Show>
  );
}

/** Choose the place a part shows: any channel of any server, a conversation, Friends */
function PlacePicker(props: {
  onPick: (path: string) => void;
  onCancel: () => void;
}) {
  const { t } = useLingui();
  const client = useClient();
  const state = useState();
  const [query, setQuery] = createSignal("");
  const fold = (text: string) => text.toLocaleLowerCase().normalize("NFKD");
  const matches = (text: string) =>
    !query() || fold(text).includes(fold(query()));

  const servers = createMemo(() =>
    state.ordering
      .orderedServers(client())
      .map((server) => ({
        server,
        channels: server.orderedChannels
          .flatMap((category) => category.channels)
          .filter((channel) => channelListed(channel))
          .filter(
            (channel) => matches(channel.name ?? "") || matches(server.name),
          ),
      }))
      .filter((entry) => entry.channels.length > 0),
  );
  const conversations = createMemo(() =>
    (client().channels.toList() as Channel[])
      .filter(
        (channel) =>
          (channel.type === "DirectMessage" || channel.type === "Group") &&
          channelListed(channel),
      )
      .map((channel) => ({ channel, name: conversationName(channel) ?? "" }))
      .filter((entry) => matches(entry.name))
      .slice(0, 20),
  );

  let field!: HTMLInputElement;
  onMount(() => field.focus());

  return (
    <Picker onKeyDown={(event) => event.key === "Escape" && props.onCancel()}>
      <PickerTop>
        <Icon name="magnifying-glass" size={16} />
        <input
          ref={field}
          class={searchField}
          placeholder={t`Find a channel, a server or a conversation`}
          aria-label={t`Find a channel, a server or a conversation`}
          value={query()}
          onInput={(event) => setQuery(event.currentTarget.value)}
        />
        <button
          type="button"
          class={linkButton}
          onClick={() => props.onCancel()}
        >
          <Trans>Cancel</Trans>
        </button>
      </PickerTop>
      <div
        class={pickerList}
        use:scrollable={{ direction: "y", showOnHover: true }}
      >
        <Show when={matches(t`Friends`)}>
          <Group>
            <button
              type="button"
              class={pickRow}
              onClick={() => props.onPick("/friends")}
            >
              <Icon name="users-three" size={18} />
              <span dir="auto">
                <Trans>Friends</Trans>
              </span>
            </button>
          </Group>
        </Show>
        <For each={servers()}>
          {(entry) => (
            <Group>
              <GroupHead>
                <Avatar
                  src={entry.server.iconURL}
                  fallback={entry.server.name}
                  size={20}
                />
                <span dir="auto">{entry.server.name}</span>
              </GroupHead>
              <For each={entry.channels}>
                {(channel) => (
                  <button
                    type="button"
                    class={pickRow}
                    onClick={() =>
                      props.onPick(
                        `/server/${entry.server.id}/channel/${channel.id}`,
                      )
                    }
                  >
                    <Icon
                      name={
                        channel.isVoice
                          ? "speaker-high"
                          : channel.isForum
                            ? "chats-circle"
                            : "hash"
                      }
                      size={18}
                    />
                    <span dir="auto">{channel.name}</span>
                  </button>
                )}
              </For>
            </Group>
          )}
        </For>
        <Show when={conversations().length > 0}>
          <Group>
            <GroupHead>
              <Icon name="chat-circle" size={18} />
              <span>
                <Trans>Conversations</Trans>
              </span>
            </GroupHead>
            <For each={conversations()}>
              {(entry) => (
                <button
                  type="button"
                  class={pickRow}
                  onClick={() => props.onPick(`/channel/${entry.channel.id}`)}
                >
                  <Icon name="chat-circle" size={18} />
                  <span dir="auto">{entry.name}</span>
                </button>
              )}
            </For>
          </Group>
        </Show>
      </div>
    </Picker>
  );
}

/* ---------------- looks ---------------- */

const Column = styled("div", {
  base: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    background: "var(--z-bg-frame, var(--md-sys-color-surface))",
  },
});

const PartBox = styled("section", {
  base: {
    minHeight: 0,
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    background: "var(--z-bg-shell, var(--z-bg-chat))",
    borderRadius: "var(--z-radius-md, 10px)",
    border: "1px solid var(--z-border-subtle)",
  },
});

const Bar = styled("div", {
  base: {
    height: `${BAR}px`,
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    gap: "4px",
    paddingInline: "6px",
    borderBottom: "1px solid var(--z-border-subtle)",
    "[data-folded='true'] > &": { borderBottomWidth: 0 },
  },
});

const barButton = css({
  all: "unset",
  position: "relative",
  cursor: "pointer",
  display: "flex",
  alignItems: "center",
  gap: "6px",
  height: "24px",
  paddingInline: "8px",
  borderRadius: "var(--z-radius-sm, 6px)",
  color: "var(--z-fg-muted)",
  fontSize: "12px",
  fontWeight: 600,
  minWidth: 0,
  maxWidth: "100%",
  _hover: {
    background: "var(--z-nav-hover, var(--z-hover))",
    color: "var(--z-fg-primary)",
  },
  _focusVisible: { outline: "2px solid var(--z-focus, var(--z-accent))" },
});

const barName = css({
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
});

const barIcon = css({
  all: "unset",
  position: "relative",
  cursor: "pointer",
  display: "grid",
  placeItems: "center",
  width: "24px",
  height: "24px",
  borderRadius: "var(--z-radius-sm, 6px)",
  color: "var(--z-fg-muted)",
  _hover: {
    background: "var(--z-nav-hover, var(--z-hover))",
    color: "var(--z-fg-primary)",
  },
  _focusVisible: { outline: "2px solid var(--z-focus, var(--z-accent))" },
});

const Body = styled("div", {
  base: {
    flex: 1,
    minHeight: 0,
    display: "flex",
    "& > *": { flex: 1, minWidth: 0 },
  },
});

/** The line between two parts: drag, arrow keys, double click folds the one above */
const lineClass = css({
  position: "relative",
  cursor: "row-resize",
  touchAction: "none",
  outline: "none",
  "&::after": {
    content: '""',
    position: "absolute",
    left: "50%",
    top: "2.5px",
    width: "44px",
    height: "3px",
    borderRadius: "2px",
    background: "var(--z-border-strong, var(--z-border-subtle))",
    transform: "translateX(-50%)",
  },
  "&:hover::after, &:focus-visible::after": { background: "var(--z-accent)" },
});

const PaneBox = styled("div", {
  base: { flex: 1, minHeight: 0, display: "flex", flexDirection: "column" },
});

const Row = styled("div", {
  base: { flex: 1, minHeight: 0, display: "flex" },
});

const SideList = styled("div", {
  base: {
    flexShrink: 0,
    width: "240px",
    minHeight: 0,
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    borderInlineEnd: "1px solid var(--z-border-subtle)",
    "--z-voice-panel-space": "0px",
    "--z-update-row-space": "0px",
    "& > *": { flex: 1, minHeight: 0, width: "100% !important" },
  },
});

const Page = styled("div", {
  base: {
    flex: 1,
    minHeight: 0,
    display: "flex",
    "& > *": { flex: 1, minWidth: 0 },
  },
});

/** The channel list in columns: a wide part fills its width, not one long strip */
const ListColumns = styled("div", {
  base: {
    minHeight: 0,
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    "--z-voice-panel-space": "0px",
    "--z-update-row-space": "0px",
    "& > *": { flex: 1, minHeight: 0, width: "100% !important" },
    "& [data-channel-list-body], & [data-scroll-list]": {
      columnWidth: "230px",
      columnGap: "12px",
    },
  },
});

const membersClass = css({
  minHeight: 0,
  overflowY: "auto",
  "& > *": { columnWidth: "220px", columnGap: "12px" },
});

const Empty = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    padding: "16px",
    color: "var(--z-fg-muted)",
    fontSize: "13px",
    textAlign: "center",
  },
});

const linkButton = css({
  all: "unset",
  position: "relative",
  cursor: "pointer",
  color: "var(--z-accent-text, var(--z-accent))",
  fontWeight: 600,
  fontSize: "13px",
  _hover: { textDecoration: "underline" },
  _focusVisible: { outline: "2px solid var(--z-focus, var(--z-accent))" },
});

const Picker = styled("div", {
  base: { minHeight: 0, display: "flex", flexDirection: "column" },
});

const PickerTop = styled("div", {
  base: {
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "10px 12px",
    color: "var(--z-fg-muted)",
    borderBottom: "1px solid var(--z-border-subtle)",
  },
});

const searchField = css({
  flex: 1,
  minWidth: 0,
  height: "34px",
  paddingInline: "10px",
  borderRadius: "var(--z-radius-sm, 6px)",
  border: "1px solid var(--z-border-subtle)",
  background: "var(--z-bg-input, var(--z-bg-chat))",
  color: "var(--z-fg-primary)",
  fontSize: "14px",
  outline: "none",
  _focusVisible: { borderColor: "var(--z-focus, var(--z-accent))" },
});

const pickerList = css({
  flex: 1,
  minHeight: 0,
  padding: "8px 10px 12px",
  columnWidth: "260px",
  columnGap: "14px",
});

const Group = styled("div", {
  base: { breakInside: "avoid", marginBottom: "10px" },
});

const GroupHead = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "4px 6px",
    fontSize: "12px",
    fontWeight: 700,
    color: "var(--z-fg-muted)",
  },
});

const pickRow = css({
  all: "unset",
  position: "relative",
  cursor: "pointer",
  boxSizing: "border-box",
  display: "flex",
  alignItems: "center",
  gap: "8px",
  width: "100%",
  height: "32px",
  paddingInline: "8px",
  borderRadius: "var(--z-radius-sm, 6px)",
  color: "var(--z-fg-secondary)",
  fontSize: "14px",
  "& > span": {
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  _hover: {
    background: "var(--z-nav-hover, var(--z-hover))",
    color: "var(--z-fg-primary)",
  },
  _focusVisible: { outline: "2px solid var(--z-focus, var(--z-accent))" },
});
