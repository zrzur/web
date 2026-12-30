import { Accessor, For, JSX, Match, Show, Switch, createMemo } from "solid-js";
import { Portal } from "solid-js/web";

import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/solid/macro";
import { Channel, Server, User } from "@zrzur/sdk/solid";
import { css, cva } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { conversationName } from "@revolt/app/interface/channels/conversationName";
import { ServerFolderContextMenu } from "@revolt/app/menus";
import { useClient } from "@revolt/client";
import { groupIconURL, teamOfChat } from "@revolt/client/teamTags";
import { CONFIGURATION } from "@revolt/common";
import { brandMarkSrc } from "@revolt/common/lib/brandMark";
import { KeybindAction, createKeybind } from "@revolt/keybinds";
import { useLocation, useNavigate } from "@revolt/routing";
import { ResolvedEntry, useState } from "@revolt/state";
import { Avatar, Column, Symbol, Text, Time, Unreads } from "@revolt/ui";
import { ReleaseBadge } from "@revolt/ui/components/design/ReleaseBadge";
import { VoiceStatus } from "@revolt/ui/components/design/VoiceStatus";
import { TeamAvatar } from "@revolt/ui/components/features/profiles/TeamAvatar";
import { Tooltip } from "@revolt/ui/components/floating";
import { Icon } from "@revolt/ui/icons/Icon";

import { liftScope } from "@revolt/ui/components/utils/touchLift";

import { isIgnored } from "@revolt/client/ignored";
import { isSpamFriendRequest } from "@revolt/client/spamRequests";
import { serverForumsUnread } from "../../channels/forum/unread";
import { keepEntries } from "./keepEntries";
import { RailEntry, createRailDrag } from "./railDrag";

interface Props {
  /**
   * Ordered server list
   */
  orderedServers: Server[];

  /**
   * Server list grouped into folders, for rendering
   */
  orderedEntries: ResolvedEntry[];

  /**
   * Set ordering of top-level entries
   * @param ids List of IDs
   */
  setServerOrder: (ids: string[]) => void;

  /**
   * Unread conversations list
   */
  unreadConversations: Channel[];

  /**
   * Current logged in user
   */
  user: User;

  /**
   * Selected server id
   */
  selectedServer: Accessor<string | undefined>;

  /**
   * Create or join server
   */
  onCreateOrJoinServer(): void;

  /**
   * Menu generator
   */
  menuGenerator: (target: Server | Channel) => JSX.Directives["floating"];
}

/**
 * Server list sidebar component
 */
export const ServerList = (props: Props) => {
  const state = useState();
  const client = useClient();
  const navigate = useNavigate();
  const { t } = useLingui();
  const location = useLocation();
  const onDiscover = () => location.pathname.startsWith("/discover");

  const navigateServer = (byOffset: number) => {
    const serverId = props.selectedServer();
    if (serverId == null && props.orderedServers.length) {
      if (byOffset === 1) {
        navigate(`/server/${props.orderedServers[0].id}`);
      } else {
        navigate(
          `/server/${props.orderedServers[props.orderedServers.length - 1].id}`,
        );
      }
      return;
    }

    const currentServerIndex = props.orderedServers.findIndex(
      (server) => server.id === serverId,
    );

    const nextIndex = currentServerIndex + byOffset;

    if (nextIndex === -1) {
      return navigate("/app");
    }

    // this will wrap the index around
    const nextServer = props.orderedServers.at(
      nextIndex % props.orderedServers.length,
    );

    if (nextServer) {
      navigate(`/server/${nextServer.id}`);
    }
  };

  createKeybind(KeybindAction.NAVIGATION_SERVER_UP, () => navigateServer(-1));
  createKeybind(KeybindAction.NAVIGATION_SERVER_DOWN, () => navigateServer(1));

  const homeNotifications = createMemo(() => {
    return client().users.filter(
      (user) =>
        user.relationship === "Incoming" &&
        !isIgnored(user.id) &&
        // requests in the Spam folder notify nobody (proposal 0026)
        !isSpamFriendRequest(user.id),
    ).length;
  });

  let rail!: HTMLDivElement;

  // the same server keeps the same row (keepEntries): no redraw on every
  // server change, so menus, tooltips and a resting finger stay put
  const entries = createMemo<ResolvedEntry[] | undefined>((previous) =>
    keepEntries(previous, props.orderedEntries),
  );

  /**
   * Fold an entry into another
   */
  function fold(target: string, incoming: string) {
    const entries = props.orderedEntries;

    const entry = entries.find((item) => item.id === target);
    if (!entry) return;

    const ids = entries.map((item) => item.id).filter((id) => id !== incoming);

    if (entry.type === "folder") {
      state.ordering.addToFolder(entry.folder.id, incoming);
    } else {
      const folderId = state.ordering.createFolder(t`New folder`, [
        target,
        incoming,
      ]);

      const at = ids.indexOf(target);
      if (at !== -1) {
        ids[at] = folderId;
      }
    }

    props.setServerOrder(ids);
  }

  /**
   * Move an entry to a new position
   */
  function place(moved: string, before?: string, parent?: string) {
    const currentOrder = props.orderedEntries.map((entry) => entry.id);
    const ids = currentOrder.filter((id) => id !== moved);

    if (parent) {
      state.ordering.placeInFolder(parent, moved, before);
      props.setServerOrder(ids);
      return;
    }

    if (state.ordering.folderOf(moved)) {
      state.ordering.removeFromFolder(moved);
    }

    const at = before ? ids.indexOf(before) : -1;
    const index = at === -1 ? ids.length : at;

    const newOrder = [...ids.slice(0, index), moved, ...ids.slice(index)];

    if (
      newOrder.length === currentOrder.length &&
      newOrder.every((id, i) => id === currentOrder[i])
    ) {
      return;
    }

    props.setServerOrder(newOrder);
  }

  const drag = createRailDrag({
    entries: (): RailEntry[] =>
      props.orderedEntries.flatMap<RailEntry>((entry) =>
        entry.type === "folder"
          ? [
              { id: entry.id, kind: "folder" as const },
              // members are only draggable while you can see them
              ...(entry.folder.collapsed
                ? []
                : entry.servers.map((server) => ({
                    id: server.id,
                    kind: "server" as const,
                    parent: entry.id,
                  }))),
            ]
          : [{ id: entry.id, kind: "server" as const }],
      ),
    container: () => rail,
    reducedMotion: () => state.motion.reduced,
    label: (id) => {
      for (const entry of props.orderedEntries) {
        if (entry.id === id)
          return entry.type === "folder"
            ? entry.folder.name || t`Folder`
            : entry.server.name;

        if (entry.type !== "folder") continue;

        const member = entry.servers.find((server) => server.id === id);
        if (member) return member.name;
      }
    },
    // phones and tablets too: a finger rests on an entry to lift it
    // (railDrag), so moving at once still scrolls the rail
    onFold: fold,
    onMove: (moved, before, parent) => place(moved, before, parent),
  });

  /**
   * Entry currently being dragged, if any
   */
  const heldEntry = () => {
    if (!drag.ghost()) return undefined;

    const id = drag.dragging();
    const top = props.orderedEntries.find((entry) => entry.id === id);
    if (top) return top;

    // a server being dragged out of an expanded folder
    for (const entry of props.orderedEntries) {
      if (entry.type !== "folder") continue;

      const server = entry.servers.find((member) => member.id === id);
      if (server) return { type: "server", id, server } as ResolvedEntry;
    }
  };

  return (
    <ServerListBase>
      <div use:invisibleScrollable={{ direction: "y", class: listBase() }}>
        <a
          class={entryContainer()}
          data-home
          href="/app"
          use:floating={{
            tooltip: {
              content:
                homeNotifications() > 0
                  ? t`${plural(homeNotifications(), {
                      one: "You have # pending friend request.",
                      other: "You have # pending friend requests.",
                    })}`
                  : CONFIGURATION.RELEASE_CHANNEL === "beta"
                    ? `${t`Home`} · ${t`Beta version: some things may still change.`}`
                    : t`Home`,
              placement: "right",
            },
          }}
        >
          {/* the logo stands on its own, never inside a tile or ring */}
          <HomeMark data-selected={!props.selectedServer() && !onDiscover()}>
            <img
              src={brandMarkSrc(state.theme.activeTheme.darkMode)}
              alt={t`Zrzur home`}
              width={44}
              height={44}
            />
            <Show when={homeNotifications()}>
              <HomeBadge>{homeNotifications()}</HomeBadge>
            </Show>
            {/* a beta deployment says so, quietly, under the logo */}
            <ReleaseBadge channel={CONFIGURATION.RELEASE_CHANNEL} overlay />
          </HomeMark>
        </a>
        <For each={props.unreadConversations.slice(0, 9)}>
          {(conversation) => (
            <Tooltip placement="right" content={conversation.displayName}>
              <a
                class={entryContainer()}
                use:floating={props.menuGenerator(conversation)}
                href={`/channel/${conversation.id}`}
                aria-label={conversation.displayName}
              >
                <Avatar
                  size={48}
                  shape="rounded-square"
                  // Rail DM tile: animated → static → recipient (was broken src TODO).
                  src={
                    conversation.animatedIconURL ??
                    groupIconURL(client(), conversation) ??
                    conversation.recipient?.animatedAvatarURL
                  }
                  holepunch={conversation.unread ? "top-right" : "none"}
                  overlay={
                    <>
                      <Show when={conversation.unread}>
                        <Unreads.Graphic
                          count={conversation.mentions?.size ?? 0}
                          unread
                        />
                      </Show>
                    </>
                  }
                  // a team chat without a logo shows the team's crest
                  // (or monogram), as in the conversation list, not the
                  // group's initials
                  fallbackBackground={!teamOfChat(client(), conversation.id)}
                  fallback={
                    <Show
                      when={teamOfChat(client(), conversation.id)}
                      fallback={conversationName(conversation)}
                    >
                      {(team) => <TeamAvatar team={team()} size={32} />}
                    </Show>
                  }
                  interactive
                />
              </a>
            </Tooltip>
          )}
        </For>
        <Show when={props.unreadConversations.length > 9}>
          <a class={entryContainer()} href={`/`}>
            <Avatar
              size={48}
              shape="rounded-square"
              fallback={<>+{props.unreadConversations.length - 9}</>}
            />
          </a>
        </Show>
        <LineDivider />
        <div ref={rail} class={`${railList} ${liftScope}`}>
          <For each={entries()}>
            {(entry) => (
              <Switch>
                <Match when={entry?.type === "server" && entry}>
                  {(item) => (
                    <ServerEntry
                      server={item().server}
                      selectedServer={props.selectedServer}
                      menuGenerator={props.menuGenerator}
                      drag={drag}
                    />
                  )}
                </Match>
                <Match when={entry?.type === "folder" && entry}>
                  {(item) => (
                    <FolderEntry
                      entry={item()}
                      selectedServer={props.selectedServer}
                      menuGenerator={props.menuGenerator}
                      drag={drag}
                    />
                  )}
                </Match>
              </Switch>
            )}
          </For>
        </div>
        <div aria-live="polite" class={srOnly}>
          {drag.status()}
        </div>
        <Show when={heldEntry()}>
          {(held) => (
            <Portal mount={document.getElementById("floating")!}>
              {/* picked up where it was pressed, so it never jumps */}
              <div
                class={railGhost}
                data-folding={drag.marker()?.type === "ring" ? "" : undefined}
                style={{
                  width: `${drag.ghost()?.width ?? 48}px`,
                  height: `${drag.ghost()?.height ?? 48}px`,
                  transform: `translate3d(${drag.ghost()?.x ?? 0}px, ${drag.ghost()?.y ?? 0}px, 0)`,
                }}
              >
                <Switch>
                  <Match when={held().type === "server" && held()}>
                    {(item) => (
                      <Avatar
                        size={48}
                        shape="rounded-square"
                        src={(item() as { server: Server }).server.iconURL}
                        fallback={(item() as { server: Server }).server.name}
                      />
                    )}
                  </Match>
                  <Match when={held().type === "folder" && held()}>
                    {(item) => (
                      <Avatar
                        size={48}
                        shape="rounded-square"
                        fallback={
                          <FolderPreview
                            servers={(item() as { servers: Server[] }).servers}
                            colour={
                              (item() as { folder: { colour?: string } }).folder
                                .colour || FOLDER_COLOUR
                            }
                          />
                        }
                      />
                    )}
                  </Match>
                </Switch>
              </div>
              {/* drawn over the dragged icon, so it is never hidden by it */}
              <Show when={drag.marker()}>
                {(marker) => (
                  <div
                    class={
                      marker().type === "ring" ? railFoldRing : railDropLine
                    }
                    style={{
                      transform: `translate3d(${marker().x}px, ${marker().y}px, 0)`,
                      width: `${marker().width}px`,
                      height:
                        marker().type === "ring"
                          ? `${(marker() as { height: number }).height}px`
                          : undefined,
                    }}
                  />
                )}
              </Show>
            </Portal>
          )}
        </Show>
        <Tooltip placement="right" content={t`Create or join a server`}>
          <a
            role="button"
            tabIndex={0}
            aria-label={t`Create or join a server`}
            class={entryContainer()}
            onClick={() => props.onCreateOrJoinServer()}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                props.onCreateOrJoinServer();
              }
            }}
          >
            <Avatar
              shape="rounded-square"
              size={48}
              fallback={<Symbol>add</Symbol>}
            />
          </a>
        </Tooltip>
        {/* Zrzur's own Discover: servers and bots */}
        <Tooltip placement="right" content={t`Find new servers to join`}>
          <a
            href={state.layout.getLastActiveDiscoverPath()}
            aria-label={t`Find new servers to join`}
            aria-current={onDiscover() ? "page" : undefined}
            // phones: Discover is in the bottom bar; a second way in on the
            // rail is one too many (owner, 2026-11-17)
            class={`${entryContainer({
              indicator: onDiscover() ? "selected" : undefined,
            })} ${css({ _phone: { display: "none" } })}`}
          >
            <span class={discoverTile} data-active={onDiscover()}>
              <Icon name="compass" size={24} />
            </span>
          </a>
        </Tooltip>
      </div>
      <Shadow>
        <div />
      </Shadow>
      {/* Settings live in the channel-sidebar AccountBar (premium compact bar). */}
    </ServerListBase>
  );
};

/**
 * A single server in the list
 */
function ServerEntry(props: {
  server: Server;
  selectedServer: Accessor<string | undefined>;
  menuGenerator: (target: Server | Channel) => JSX.Directives["floating"];
  drag: RailDrag;
}) {
  const state = useState();
  const client = useClient();

  // forums carry their messages in their posts (threads)
  const forums = createMemo(() =>
    serverForumsUnread(
      client(),
      props.server,
      (post) => state.notifications.isMuted(post),
      (forum) => state.notifications.isChannelMuted(forum),
    ),
  );

  // Mention count for the server badge, excluding channel-muted channels
  const mentions = () =>
    props.server.channels.reduce(
      (count, channel) =>
        count +
        (state.notifications.isChannelMuted(channel)
          ? 0
          : (channel.mentions?.size ?? 0)),
      0,
    ) + forums().mentions;

  return (
    <Tooltip
      placement="right"
      content={() => (
        <Column>
          <Text class="label" size="large">
            {props.server.name}
          </Text>{" "}
          <Show when={state.notifications.isMuted(props.server)}>
            <Text class="label" size="small">
              <Show
                when={state.notifications.getServerMute(props.server)!.until}
                fallback={<Trans>Muted</Trans>}
              >
                <Trans>
                  Muted until{" "}
                  <Time
                    format="datetime"
                    value={
                      state.notifications.getServerMute(props.server)!.until
                    }
                  />
                </Trans>
              </Show>
            </Text>
          </Show>
        </Column>
      )}
      aria={props.server.name}
    >
      <div
        ref={(el) => props.drag.register(props.server.id, el)}
        onPointerDown={(e) => props.drag.press(props.server.id, e)}
        onKeyDown={(e) => props.drag.keys(props.server.id, e)}
        class={entryContainer({
          indicator:
            props.selectedServer() === props.server.id
              ? "selected"
              : (props.server.unread || forums().unread) &&
                  !state.notifications.isMuted(props.server)
                ? "alert"
                : undefined,
        })}
        classList={{
          [railParting]: true,
          [railHeld]: props.drag.dragging() === props.server.id,
          [railCarried]: props.drag.carrying() === props.server.id,
        }}
        data-parted={props.drag.parted(props.server.id)}
        data-instant={props.drag.instant() ? "" : undefined}
        style={{
          "--rail-shift": `${props.drag.offset(props.server.id) ?? 0}px`,
        }}
        use:floating={props.menuGenerator(props.server)}
        data-server-unread={
          (props.server.unread || forums().unread) &&
          !state.notifications.isMuted(props.server)
            ? ""
            : undefined
        }
        data-mentions={mentions() || undefined}
      >
        <a
          draggable="false"
          tabindex="0"
          // the icon itself lifts, so the shadow has its size and corners
          data-lifted={
            props.drag.lifted() === props.server.id && !props.drag.dragging()
              ? ""
              : undefined
          }
          href={state.layout.getLastActiveServerPath(props.server.id)}
          aria-label={props.server.name}
        >
          <Avatar
            size={48}
            shape="rounded-square"
            src={props.server.iconURL}
            holepunch={
              mentions()
                ? props.server.voiceStatus !== "none"
                  ? "right"
                  : "top-right"
                : props.server.voiceStatus !== "none"
                  ? "bottom-right"
                  : "none"
            }
            overlay={
              <>
                <Show when={mentions() /* as opposed to item.unread */}>
                  <Unreads.Graphic count={mentions()} unread />
                </Show>
                <Show when={props.server.voiceStatus !== "none"}>
                  <VoiceStatus.Graphic status={props.server.voiceStatus} />
                </Show>
              </>
            }
            fallback={props.server.name}
            interactive
          />
        </a>
      </div>
    </Tooltip>
  );
}

/**
 * A folder of servers, collapsible in place
 */
function FolderEntry(props: {
  entry: Extract<ResolvedEntry, { type: "folder" }>;
  selectedServer: Accessor<string | undefined>;
  menuGenerator: (target: Server | Channel) => JSX.Directives["floating"];
  drag: RailDrag;
}) {
  const state = useState();
  const client = useClient();
  const { t } = useLingui();

  // one pass over the folder's servers, not one per read of the badge
  const forums = createMemo(
    () =>
      new Map(
        props.entry.servers.map((server) => [
          server.id,
          serverForumsUnread(
            client(),
            server,
            (post) => state.notifications.isMuted(post),
            (forum) => state.notifications.isChannelMuted(forum),
          ),
        ]),
      ),
  );
  const forumsOf = (server: Server) =>
    forums().get(server.id) ?? { unread: false, mentions: 0 };

  const collapsed = () => props.entry.folder.collapsed ?? false;

  const folderName = () => props.entry.folder.name || t`Folder`;

  // Mention count for the badge, excluding channel-muted channels
  const mentions = () =>
    props.entry.servers.reduce(
      (count, server) =>
        count +
        server.channels.reduce(
          (n, channel) =>
            n +
            (state.notifications.isChannelMuted(channel)
              ? 0
              : (channel.mentions?.size ?? 0)),
          0,
        ) +
        forumsOf(server).mentions,
      0,
    );

  const unread = () =>
    props.entry.servers.some(
      (server) =>
        (server.unread || forumsOf(server).unread) &&
        !state.notifications.isMuted(server),
    );

  const holdsSelected = () =>
    props.entry.servers.some((server) => server.id === props.selectedServer());

  /** A folder with no colour of its own takes Zrzur's */
  const colour = () => props.entry.folder.colour || FOLDER_COLOUR;

  return (
    <FolderGroup
      expanded={!collapsed()}
      style={{
        background: !collapsed() ? folderTint(colour(), 14) : undefined,
      }}
    >
      <Tooltip placement="right" content={folderName()} aria={folderName()}>
        <div
          ref={(el) => props.drag.register(props.entry.id, el)}
          onPointerDown={(e) => props.drag.press(props.entry.id, e)}
          onKeyDown={(e) => props.drag.keys(props.entry.id, e)}
          class={entryContainer({
            indicator:
              collapsed() && holdsSelected()
                ? "selected"
                : collapsed() && unread()
                  ? "alert"
                  : undefined,
          })}
          classList={{
            [railParting]: true,
            [railHeld]: props.drag.dragging() === props.entry.id,
            [railCarried]: props.drag.carrying() === props.entry.id,
          }}
          data-parted={props.drag.parted(props.entry.id)}
          data-instant={props.drag.instant() ? "" : undefined}
          style={{
            color: props.entry.folder.colour ?? undefined,
            "--rail-shift": `${props.drag.offset(props.entry.id) ?? 0}px`,
          }}
          use:floating={{
            contextMenu: () => (
              <ServerFolderContextMenu folder={props.entry.folder} />
            ),
          }}
        >
          <a
            role="button"
            tabindex="0"
            data-lifted={
              props.drag.lifted() === props.entry.id && !props.drag.dragging()
                ? ""
                : undefined
            }
            aria-label={folderName()}
            aria-expanded={!collapsed()}
            onClick={() => state.ordering.toggleFolder(props.entry.folder.id)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                state.ordering.toggleFolder(props.entry.folder.id);
              }
            }}
          >
            <Avatar
              size={48}
              shape="rounded-square"
              holepunch={collapsed() && mentions() ? "top-right" : "none"}
              overlay={
                <Show when={collapsed() && mentions()}>
                  <Unreads.Graphic count={mentions()} unread />
                </Show>
              }
              fallbackBackground={false}
              fallback={
                <Show
                  when={collapsed() && props.entry.servers.length}
                  fallback={<FolderGlyph colour={colour()} />}
                >
                  <FolderPreview
                    servers={props.entry.servers}
                    colour={colour()}
                  />
                </Show>
              }
            />
          </a>
        </div>
      </Tooltip>
      <Show when={!collapsed()}>
        <For each={props.entry.servers}>
          {(server) => (
            <ServerEntry
              server={server}
              selectedServer={props.selectedServer}
              menuGenerator={props.menuGenerator}
              drag={props.drag}
            />
          )}
        </For>
      </Show>
    </FolderGroup>
  );
}

type RailDrag = ReturnType<typeof createRailDrag>;

/**
 * Announcements are for screen readers, not for looking at
 */
const srOnly = css({
  position: "absolute",
  width: "1px",
  height: "1px",
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
});

/**
 * The two neighbours of a reorder step apart, so the line between them has
 * room and never sits on an icon
 */
const railParting = css({
  // the slot where a drop lands: entries glide aside by the dragged
  // entry's height, as channels do (railDrag: offset). "translate", not
  // "transform", so the glide after a drop (transform) adds to it
  translate: "0 var(--rail-shift, 0px)",
  transition:
    "transform 150ms cubic-bezier(0.2, 0, 0, 1), translate 180ms cubic-bezier(0.2, 0, 0, 1)",
  _motionReduce: { transition: "none" },
  // the frame a drop lands: every entry is already where the new order
  // puts it, so none glides back first
  "&[data-instant]": { transition: "none" },
  // with the 8px gap: a clear 24px lane for the line, never on an icon
  "&[data-parted='up']": { transform: "translateY(-8px)" },
  "&[data-parted='down']": { transform: "translateY(8px)" },
});

/**
 * The entry being dragged leaves an empty slot behind; the slot moves to
 * where the drop lands and there is only ever one copy of it on screen
 */
const railHeld = css({
  // its place stays open as an empty slot while the copy follows the hand
  opacity: 0,
});

/**
 * An entry picked up with the keyboard: ringed, so you can see what the
 * arrow keys move
 */
const railCarried = css({
  "& > a": {
    outline: "2px solid var(--z-accent)",
    outlineOffset: "2px",
  },
});

/**
 * The servers and folders, spaced so the selected ring never touches a neighbour
 */
const railList = css({
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  gap: "8px",
});

/**
 * Line showing where a reorder would drop the entry, in the gap between two
 * entries; the frame-coloured edge keeps it readable over the dragged icon
 */
const railDropLine = css({
  position: "fixed",
  top: "-2px",
  left: 0,
  height: "4px",
  borderRadius: "2px",
  background: "var(--z-accent)",
  boxShadow: "0 0 0 2px var(--z-bg-frame)",
  pointerEvents: "none",
  zIndex: 1001,
});

/**
 * Ring around the entry a drop would fold into (a new folder, or into the
 * folder itself)
 */
const railFoldRing = css({
  position: "fixed",
  top: 0,
  left: 0,
  borderRadius: "16px",
  boxShadow: "0 0 0 2px var(--z-accent), 0 0 0 4px var(--z-bg-frame)",
  background: "color-mix(in srgb, var(--z-accent) 22%, transparent)",
  pointerEvents: "none",
  zIndex: 1001,
});

/**
 * The dragged entry, following the pointer; over a folding target it shrinks
 * as if going inside it
 */
const railGhost = css({
  position: "fixed",
  top: 0,
  left: 0,
  display: "grid",
  placeItems: "center",
  pointerEvents: "none",
  zIndex: 1000,
  willChange: "transform",
  // lifted, as a dragged channel is: the list opens a slot for it, so it
  // never sits on another icon; over a folding target it shrinks and lets
  // the ring read through
  "& > *": {
    scale: "1.04",
    opacity: 0.95,
    filter: "drop-shadow(0 8px 16px rgb(0 0 0 / 0.4))",
    transition: "scale 120ms ease, opacity 120ms ease",
    _motionReduce: { transition: "none" },
  },
  "&[data-folding] > *": {
    scale: "0.6",
    opacity: 0.5,
  },
});

/**
 * Collapsed folder preview icons
 */
function FolderPreview(props: { servers: Server[]; colour?: string }) {
  // The Avatar draws its content in a 32-unit box (an SVG viewBox) and
  // scales it to 48px, so these sizes are in that box: 2 x 11 + a 2 gap +
  // 2 x 4 padding = 32. They were sized for 48 (17 each), so two servers did
  // not fit side by side, wrapped and stood on each other, cut off (owner,
  // 2026-11-29). Up to four sit in a 2 x 2 grid, as Discord shows a folder.
  const size = () => 11;

  return (
    <FolderPreviewBase
      style={{
        background: folderTint(props.colour ?? FOLDER_COLOUR, 28),
      }}
    >
      <For each={props.servers.slice(0, 4)}>
        {(server) => (
          <Avatar
            shape="rounded-square"
            size={size()}
            src={server.iconURL}
            fallback={server.name}
          />
        )}
      </For>
    </FolderPreviewBase>
  );
}

/** Zrzur's colour, for a folder that has none of its own */
const FOLDER_COLOUR = "var(--z-accent)";

/**
 * An open folder: a folder in the folder's colour with its front flap tilted
 * forward (owner, 2026-11-29: the filled closed folder did not read as
 * open; design B). Drawn in the Avatar's 32-unit box, so 16 is 24px on the
 * rail.
 */
function FolderGlyph(props: { colour: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill={props.colour}
        d="M3 6.5A2.5 2.5 0 0 1 5.5 4h3.6c.66 0 1.3.26 1.77.73L12.4 6.3h6.1A2.5 2.5 0 0 1 21 8.8V9.5H8.2a3 3 0 0 0-2.8 1.94L3 17.9z"
      />
      <path
        fill={props.colour}
        d="M7.3 11.9A1.8 1.8 0 0 1 9 10.75h12.2a1.2 1.2 0 0 1 1.12 1.63l-2.6 6.75A2.2 2.2 0 0 1 17.67 20.5H4.3a.8.8 0 0 1-.75-1.08z"
      />
    </svg>
  );
}

function folderTint(colour: string, amount: number) {
  return `color-mix(in srgb, ${colour} ${amount}%, transparent)`;
}

const FolderPreviewBase = styled("div", {
  base: {
    width: "100%",
    height: "100%",
    boxSizing: "border-box",
    padding: "4px",

    display: "grid",
    gridTemplateColumns: "repeat(2, 11px)",
    gridAutoRows: "11px",
    gap: "2px",
    alignContent: "center",
    justifyContent: "center",
  },
});

const ServerListBase = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    flexShrink: 0,
    minHeight: 0,
    width: "var(--z-rail-width, 72px)",
    background: "var(--z-bg-frame)",
    fill: "var(--z-fg-primary, var(--md-sys-color-on-surface))",
    color: "var(--z-fg-primary, var(--md-sys-color-on-surface))",
  },
});

/**
 * Container around list of servers
 */
const listBase = cva({
  base: {
    flexGrow: 1,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "8px",
    paddingBlock: "12px",
    minHeight: 0,
  },
});

/**
 * Server entries
 */
/**
 * Actions on the rail (add, Discover) are quiet: no tile at rest, so the
 * servers stand out; hover and the open page raise them.
 */
const discoverTile = css({
  width: "48px",
  height: "48px",
  display: "grid",
  placeItems: "center",
  borderRadius: "14px",
  background: "transparent",
  "--z-icon-color": "var(--z-icon-neutral)",
  transition: "background-color 120ms ease",
  _motionReduce: { transition: "none" },
  "a:hover > &": {
    background: "var(--z-bg-raised)",
    "--z-icon-color": "var(--z-fg-primary)",
  },
  "a:active > &": { background: "var(--z-nav-selected)" },
  "&[data-active=true]": {
    background: "var(--z-nav-selected)",
    "--z-icon-color": "var(--z-fg-primary)",
  },
});

const entryContainer = cva({
  base: {
    width: "54px",
    height: "48px",
    position: "relative",
    // rows out of view are not laid out or painted; the margin keeps the
    // state bar, which sits outside the row, from being clipped
    contentVisibility: "auto",
    containIntrinsicSize: "54px 48px",
    overflowClipMargin: "12px",
    display: "grid",
    flexShrink: 0,
    placeItems: "center",

    /*
     * A long press belongs to the rail (drag or the entry's menu), never to
     * the browser: no link preview, "open in new tab", text selection or
     * dragging the link or icon out (iPadOS). Links stay real links for a
     * middle-click or Ctrl+click.
     */
    WebkitTouchCallout: "none",
    WebkitUserSelect: "none",
    userSelect: "none",
    "& a, & img": {
      WebkitTouchCallout: "none",
      WebkitUserSelect: "none",
      userSelect: "none",
      // @ts-expect-error WebKit-only property Panda has no type for
      WebkitUserDrag: "none",
    },

    /*
     * State bar on the rail edge (the side the rail starts on, so it mirrors
     * in Arabic): a dot for unread, taller on hover, full for the open one.
     * The entry starts 9px in from the 72px rail.
     */
    "&:before": {
      content: "' '",
      position: "absolute",
      top: "50%",
      insetInlineStart: "-9px",
      width: "3px",
      height: "0px",
      borderStartEndRadius: "4px",
      borderEndEndRadius: "4px",
      // unread stays neutral and bright; the open one wears the action colour
      background: "var(--z-unread, var(--z-fg-primary))",
      transform: "translateY(-50%)",
      pointerEvents: "none",
      // the bar grows with a small overshoot, so a change of state reads
      transition:
        "height 220ms cubic-bezier(0.3, 1.45, 0.55, 1), background-color 160ms ease",
      _motionReduce: { transition: "none" },
    },

    "&:hover:before": {
      height: "20px",
    },
    // Home: the bar follows the logo's own selected state
    "&[data-home]:has([data-selected='true']):before": {
      height: "32px",
      background: "var(--z-accent)",
    },
    "&[data-home]:hover img": { opacity: 1 },
    "&[data-home]:active img": { transform: "scale(0.94)" },
    // a server gives under the press, and springs back
    "& > a": {
      display: "grid",
      placeItems: "center",
      borderRadius: "14px",
      transition: "transform 100ms ease",
      _motionReduce: { transition: "none" },
    },
    "& > a:active": { transform: "scale(0.94)" },
    "&:focus-visible, & > a:focus-visible": {
      outline: "2px solid var(--z-accent)",
      outlineOffset: "2px",
    },
    "&[role='button']": {
      width: "48px",
      height: "48px",
      borderRadius: "14px",
      background: "transparent",
      cursor: "pointer",
      transition: "background-color 120ms ease",
      "& *": { background: "transparent !important" },
      "--z-icon-color": "var(--z-icon-neutral)",
      color: "var(--z-icon-neutral)",
      "&:before": { display: "none" },
      "&:hover": {
        background: "var(--z-bg-raised)",
        "--z-icon-color": "var(--z-fg-primary)",
        color: "var(--z-fg-primary)",
      },
      "&:active": { background: "var(--z-nav-selected)" },
    },
  },
  variants: {
    indicator: {
      selected: {
        "&:before, &:hover:before": {
          height: "32px",
          background: "var(--z-accent)",
        },
      },
      // unread: a short bar on the edge
      alert: {
        "&:before": {
          height: "8px",
        },
        "&:hover:before": {
          height: "20px",
        },
      },
    },
  },
});

/**
 * Group a folder together with its servers while expanded
 */
const FolderGroup = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    // the servers of an open folder are spaced like the rest of the rail
    // (railList); they touched (owner, 2026-11-29)
    gap: "8px",
    flexShrink: 0,
  },
  variants: {
    expanded: {
      true: {
        paddingBlock: "6px",
        borderRadius: "var(--borderRadius-lg)",
        background:
          "color-mix(in srgb, var(--md-sys-color-on-surface) 10%, transparent)",
      },
      false: {},
    },
  },
  defaultVariants: { expanded: false },
});

/**
 * Divider line between two lists
 */
const LineDivider = styled("div", {
  base: {
    height: "1px",
    flexShrink: 0,
    margin: "4px auto",
    width: "24px",
    background: "var(--z-border-strong)",
  },
});

/**
 * Shadow at the bottom of the list
 */
const Shadow = styled("div", {
  base: {
    height: 0,
    zIndex: 1,
    position: "relative",

    "& div": {
      height: "12px",
      marginTop: "-12px",
      position: "absolute",
      background:
        "linear-gradient(to bottom, transparent, var(--md-sys-color-surface-container-highest))",
    },
  },
});

/**
 * Home: the bare Zrzur B mark. Resting it is a little quiet; hover and the
 * open Home page bring it to full strength
 */
const HomeMark = styled("span", {
  base: {
    position: "relative",
    display: "grid",
    placeItems: "center",
    width: "48px",
    height: "48px",
    // the same tile as the server icons below it (owner request 2026-11-01)
    borderRadius: "14px",
    background: "var(--z-bg-sidebar)",
    transition: "background-color 0.15s ease",
    "&:hover, &[data-selected='true']": { background: "var(--z-bg-raised)" },
    // the B mark is wide and low, so it fills the tile's width
    "& > img": {
      width: "44px",
      height: "44px",
      objectFit: "contain",
      opacity: 0.9,
      transition: "opacity 0.15s ease, transform 100ms ease",
    },
    "&:hover > img, &[data-selected='true'] > img": { opacity: 1 },
    _motionReduce: { transition: "none", "& > img": { transition: "none" } },
  },
});

/** pending friend requests on the home mark */
const HomeBadge = styled("span", {
  base: {
    // phones: counts live in one place, the notifications button of the
    // bottom bar (owner, 2026-11-18: a count on the logo at the top read as
    // misplaced); see PhoneTabs
    _phone: { display: "none" },
    position: "absolute",
    // the server icons' badge: top right in every language, one clean 3 px
    // ring in the rail's colour around 15 px
    top: "-6px",
    right: "-6px",
    minWidth: "15px",
    height: "15px",
    padding: 0,
    display: "grid",
    placeItems: "center",
    borderRadius: "999px",
    fontSize: "10px",
    fontWeight: 600,
    color: "#fff",
    background: "var(--z-mention-badge, var(--z-danger-strong, #D92D2D))",
    border: "3px solid var(--z-bg-frame)",
    boxSizing: "content-box",
  },
});
