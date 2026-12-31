import { VoiceOccupancy } from "@revolt/ui/components/features/voice/VoiceOccupancy";
import {
  Accessor,
  ComponentProps,
  For,
  JSX,
  Match,
  Show,
  Switch,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import {
  type API,
  type Channel,
  type Server,
  viewingAs,
} from "@zrzur/sdk/solid";
import { css, cx } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { ActivityInList } from "@revolt/activities";
import { ServerContextMenu } from "@revolt/app/menus";
import { useClient } from "@revolt/client";
import { useDevice } from "@revolt/common";
import Breakpoint from "@revolt/common/Breakpoint";
import { KeybindAction, createKeybind } from "@revolt/keybinds";
import { nextIndex } from "@revolt/keybinds/navigate";
import { TextWithEmoji } from "@revolt/markdown";
import { useModals } from "@revolt/modal";
import {
  interestsKey,
  shouldAskInterests,
} from "@revolt/modal/modals/interestsAsk";
import { useNavigate } from "@revolt/routing";
import { useVoice } from "@revolt/rtc";
import {
  canDropVoiceParticipant,
  voiceOccupancy,
} from "@revolt/rtc/moderation";
import {
  draggedVoiceParticipant,
  setDraggedVoiceParticipant,
} from "@revolt/rtc/voiceDrag";
import { useState } from "@revolt/state";
import {
  Column,
  Header,
  MenuButton,
  OverflowingText,
  iconSize,
  typography,
} from "@revolt/ui";
import { UnreadCallout } from "@revolt/ui/components/features/navigation/UnreadCallout";
import { ServerStatusBadges } from "@revolt/ui/components/features/profiles/ServerStatusBadges";
import { canJoinVoice } from "@revolt/ui/components/features/voice/rooms/roomAccess";
import { VoiceChannelPreview } from "@revolt/ui/components/features/voice/VoiceChannelPreview";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import {
  touchHitArea,
  touchHitAreaSolo,
} from "@revolt/ui/components/utils/touchHitArea";

import {
  isPrivateCategory,
  isPrivateChannel,
} from "@revolt/app/interface/settings/category/category";
import { chevron_right as MdChevronRight } from "@revolt/ui/icons/legacy";

import { isTicketRoom } from "@revolt/app/interface/settings/server/tickets/store";
import { SidebarIcon } from "./SidebarIcon";

import { RulesIcon } from "@revolt/ui/icons/RulesIcon";
import { useListToggle } from "@revolt/ui/motion";
import {
  channelUnread,
  forumUnread,
  markServerRead,
  serverHasNews,
} from "../../channels/forum/unread";
import { EventsLink } from "../../events/EventsLink";
import { LobbyLink } from "../../lobby/LobbyLink";
import { TournamentsLink } from "../../tournaments/TournamentsLink";
import { sidebarBase } from "./common";

import { textMatches } from "@revolt/common/lib/arabicFold";
import {
  OrderedCategory,
  categoriesToSave,
  keepUnchanged,
  moveCategories,
  moveChannel,
  orderedCategories,
} from "./ordering";
import { ServerPhoneTools } from "./ServerPhoneTools";
import { ServerStats } from "./ServerStats";
import {
  type SidebarDrop,
  DRAG_ATTRS,
  createSidebarDrag,
  sidebarDragStyles,
} from "./sidebarDrag";
import { ViewAsBanner } from "./ViewAsBanner";

interface Props {
  /**
   * Server to display sidebar for
   */
  server: Server;

  /**
   * Currently selected channel ID
   */
  channelId: string | undefined;

  /**
   * Open server information modal
   */
  openServerInfo: () => void;

  /**
   * Open server settings modal
   */
  openServerSettings: () => void;

  /**
   * Menu generator
   */
  menuGenerator: (
    target: Server | Channel | CategoryData,
  ) => JSX.Directives["floating"];
}

/**
 * Ordered category data returned from server
 */
export type CategoryData = OrderedCategory & { channels: Channel[] };

/**
 * Display server information and channels
 */
/** Servers whose interests window was already offered this session */
const askedInterests = new Set<string>();

export const ServerSidebar = (props: Props) => {
  const navigate = useNavigate();
  const state = useState();
  const { layout } = useDevice();
  const client = useClient();
  const hasNews = (channel: Channel) =>
    channelUnread(client(), channel, (post) =>
      state.notifications.isMuted(post),
    );
  const { openModal, showError } = useModals();

  /** phones: type under the server name to narrow the channel list */
  const [query, setQuery] = createSignal("");
  const phone = () => layout() === "phone";

  // first visit: ask the role questions once, before anything else
  createEffect(
    on(
      () => [props.server.id, props.server.member?.roles] as const,
      ([serverId, roles]) => {
        const user = client().user;
        if (!roles || !user || askedInterests.has(serverId)) return;
        let dismissed = false;
        try {
          dismissed = !!localStorage.getItem(interestsKey(serverId, user.id));
        } catch {
          /* storage blocked: ask, the window can be skipped */
        }
        if (
          shouldAskInterests(props.server.lobby?.onboarding, roles, dismissed)
        ) {
          askedInterests.add(serverId);
          openModal({ type: "interests", server: props.server });
        }
      },
    ),
  );

  // Users can manage certain parts of the server individually, regardless of their ManageServer Permission
  const canManageServer = () =>
    props.server.orPermission(
      "ManageServer",
      "ManageCustomisation",
      "ManageRole",
      "ManagePermissions",
    );

  /**
   * A new order the server has not confirmed yet: the list shows it at once,
   * and the server's own update replaces it
   */
  const [pendingOrder, setPendingOrder] = createSignal<API.Category[]>();
  createEffect(
    on(
      () => props.server.categories,
      () => setPendingOrder(undefined),
      { defer: true },
    ),
  );

  const categories = createMemo<CategoryData[]>((previous) =>
    keepUnchanged(previous, buildCategories()),
  );

  function buildCategories(): CategoryData[] {
    const channels = new Map(
      props.server.channels.map((channel) => [channel.id, channel]),
    );

    return (
      orderedCategories(
        pendingOrder() ?? props.server.categories,
        props.server.channels.map((channel) => channel.id),
      )
        .map((category) => ({
          ...category,
          channels: category.channelIds
            .map((id) => channels.get(id)!)
            .filter((channel) => channel)
            // viewing as a role: only the channels that role can see
            .filter(
              (channel) =>
                !viewingAs(props.server.id) ||
                channel.havePermission("ViewChannel"),
            ),
        }))
        .filter(
          (category) =>
            !viewingAs(props.server.id) ||
            category.id === "default" ||
            category.channels.length,
        )
        .map((category) => {
          const q = phone() ? query().trim() : "";
          if (!q) return category;
          return {
            ...category,
            channels: category.channels.filter((channel) =>
              textMatches(channel.name ?? "", q),
            ),
          };
        })
        // while searching, a category with no match is left out
        .filter(
          (category) =>
            !phone() ||
            !query().trim() ||
            category.id === "default" ||
            category.channels.length,
        )
    );
  }

  /** Gets a list of channels that are currently not hidden inside a closed category */
  const visibleChannels = () =>
    categories().flatMap((category) => {
      // the channels in no category are one list in the owner's order, text
      // and voice mixed (owner, 2026-12-08), and that list never closes
      if (category.id === "default") return category.channels;
      return category.channels.filter((channel) => {
        return (
          state.layout.getSectionState(category.id, true) ||
          hasNews(channel) ||
          channel.id === props.channelId
        );
      });
    });

  // TODO: when navigating channels, we want to add aria-keyshortcuts={localized-shortcut} to the next/previous channels
  // https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Attributes/aria-keyshortcuts
  // TODO: issue warning if nothing is found somehow? warnings can be nicer than flat out not working
  // TODO: we want it to feel smooth when navigating through channels, so we'll want to select channels immediately but not actually navigate until we're done moving through them
  /** Navigates to the channel offset from the current one, wrapping around if needed */
  const navigateChannel = (byOffset: number) => {
    if (props.channelId == null) return;

    const channels = visibleChannels();

    const currentChannelIndex = channels.findIndex(
      (channel) => channel.id === props.channelId,
    );

    // this will wrap the index around
    const nextChannel = channels.at(
      (currentChannelIndex + byOffset) % channels.length,
    );

    if (nextChannel) {
      navigate(`/server/${props.server.id}/channel/${nextChannel.id}`);
    }
  };

  createKeybind(KeybindAction.NAVIGATION_CHANNEL_UP, () => navigateChannel(-1));

  createKeybind(KeybindAction.NAVIGATION_CHANNEL_DOWN, () =>
    navigateChannel(1),
  );

  /** Opens the nearest unread channel in one direction, wrapping around */
  const navigateUnread = (step: 1 | -1) => {
    const channels = visibleChannels();
    const index = nextIndex(
      channels.length,
      channels.findIndex((channel) => channel.id === props.channelId),
      step,
      (i) => !!channels[i].unread,
    );
    if (index >= 0)
      navigate(`/server/${props.server.id}/channel/${channels[index].id}`);
  };

  createKeybind(KeybindAction.NAVIGATION_UNREAD_UP, () => navigateUnread(-1));

  createKeybind(KeybindAction.NAVIGATION_UNREAD_DOWN, () => navigateUnread(1));

  createKeybind(KeybindAction.CHAT_MARK_SERVER_AS_READ, () => {
    const isMuted = (channel: Channel) => state.notifications.isMuted(channel);
    // forums too: their posts are not in the server's channel list
    if (serverHasNews(client(), props.server, isMuted))
      void markServerRead(client(), props.server, isMuted);
  });

  const noOrdering = () => !props.server.havePermission("ManageChannel");

  const [list, setList] = createSignal<HTMLDivElement>();
  /** A channel is being dragged: the empty Text and Voice groups show */
  const [dragging, setDragging] = createSignal(false);

  const storedCategoryIds = () =>
    (props.server.categories ?? []).map((category) => category.id);

  /** Save a new order; on failure say so and show the server's order again */
  async function saveCategories(next: API.Category[]) {
    setPendingOrder(next);
    try {
      await props.server.edit({ categories: next });
    } catch (error) {
      setPendingOrder(undefined);
      showError(error);
    }
  }

  /** Where every channel sits now, hidden ones and search aside */
  const currentOrder = () =>
    orderedCategories(
      pendingOrder() ?? props.server.categories,
      props.server.channels.map((channel) => channel.id),
    );

  /** A channel or category was put somewhere new */
  function drop(move: SidebarDrop) {
    const ordered = currentOrder();
    if (move.type === "categories") {
      void saveCategories(
        categoriesToSave(
          moveCategories(ordered, move.ids),
          storedCategoryIds(),
        ),
      );
      return;
    }

    const from = ordered.find((category) =>
      category.channelIds.includes(move.id),
    )?.id;
    void saveCategories(
      categoriesToSave(
        moveChannel(ordered, move),
        storedCategoryIds(),
        from === "default" || move.to === "default" ? "default" : move.to,
      ),
    );

    // dropped into a closed category: open it, so the channel is seen there
    if (move.to !== "default" && !state.layout.getSectionState(move.to, true))
      state.layout.setSectionState(move.to, true, true);
  }

  const canReorder = () => !noOrdering() && !(phone() && query().trim());

  const sidebarDrag = createSidebarDrag({
    root: list,
    enabled: canReorder,
    onActive: (kind) => setDragging(kind === "channel"),
    onDrop: drop,
  });
  onCleanup(() => sidebarDrag.dispose());
  createEffect(() => {
    const el = list();
    if (el) onCleanup(sidebarDrag.listen(el));
  });

  /**
   * Alt+Shift+Up or Down on a channel moves it one place, into the next
   * category at either end of its own; the keyboard's way to drag
   */
  function moveByKey(event: KeyboardEvent) {
    if (
      !event.altKey ||
      !event.shiftKey ||
      event.ctrlKey ||
      event.metaKey ||
      (event.key !== "ArrowUp" && event.key !== "ArrowDown") ||
      !canReorder()
    )
      return;
    const row = (event.target as Element).closest<HTMLElement>(
      `[${DRAG_ATTRS.channel}]`,
    );
    const root = list();
    if (!row || !root) return;
    event.preventDefault();

    const id = row.getAttribute(DRAG_ATTRS.channel)!;
    const kind = row.getAttribute(DRAG_ATTRS.kind);
    const up = event.key === "ArrowUp";
    const rowsOf = (listEl: Element) =>
      [...listEl.children].filter((el) => el.hasAttribute(DRAG_ATTRS.channel));
    const idOf = (el: Element | undefined) =>
      el?.getAttribute(DRAG_ATTRS.channel) ?? undefined;

    const own = row.parentElement!;
    const rows = rowsOf(own);
    const index = rows.indexOf(row);
    let move: SidebarDrop | undefined;

    if (up ? index > 0 : index < rows.length - 1) {
      // past its neighbour, in the same category
      move = {
        type: "channel",
        id,
        to: own.getAttribute(DRAG_ATTRS.list)!,
        ...(up
          ? { before: idOf(rows[index - 1]) }
          : { after: idOf(rows[index + 1]) }),
      };
    } else {
      // over the edge: the end of the category above, the start of the one
      // below (one that takes this kind of channel)
      const lists = [
        ...root.querySelectorAll<HTMLElement>(`[${DRAG_ATTRS.list}]`),
      ].filter((el) => {
        const accepts = el.getAttribute(DRAG_ATTRS.accepts);
        return (
          el.offsetParent !== null && (accepts === "any" || accepts === kind)
        );
      });
      const next = lists[lists.indexOf(own as HTMLElement) + (up ? -1 : 1)];
      if (!next) return;
      const there = rowsOf(next).filter((el) => el !== row);
      move = {
        type: "channel",
        id,
        to: next.getAttribute(DRAG_ATTRS.list)!,
        ...(up
          ? { after: idOf(there[there.length - 1]) }
          : { before: idOf(there[0]) }),
      };
    }

    drop(move);
    // the row may be drawn anew in another category: keep the focus on it
    requestAnimationFrame(() =>
      root
        .querySelector<HTMLElement>(`[${DRAG_ATTRS.channel}="${id}"] a`)
        ?.focus(),
    );
  }

  return (
    // native <div>: use:floating is ignored on components
    <div
      class={`channel_bar server ${sidebarBase()}`}
      use:floating={props.menuGenerator(props.server)}
    >
      <Switch
        fallback={
          <Header placement="secondary">
            <ServerInfo
              server={props.server}
              canManageServer={canManageServer()}
              openServerInfo={props.openServerInfo}
              openServerSettings={props.openServerSettings}
            />
          </Header>
        }
      >
        <Match when={props.server.banner}>
          <Header
            image
            placement="secondary"
            style={{
              "background-image": `url('${props.server.bannerURL}')`,
            }}
          >
            <ServerInfo
              server={props.server}
              canManageServer={canManageServer()}
              openServerInfo={props.openServerInfo}
              openServerSettings={props.openServerSettings}
            />
          </Header>
        </Match>
      </Switch>
      <ViewAsBanner server={props.server} />
      <Show when={phone()}>
        <ServerPhoneTools
          server={props.server}
          query={query()}
          setQuery={setQuery}
        />
      </Show>
      <ChannelList>
        <UnreadCallout list={list} />
        <div
          ref={setList}
          // the drag's own look rides on the directive: a class here would
          // replace the classes that make the list scroll
          use:invisibleScrollable={{ class: sidebarDragStyles }}
          style={{ height: "100%" }}
          use:floating={props.menuGenerator(props.server)}
          onKeyDown={moveByKey}
        >
          <EventsLink server={props.server} />
          <TournamentsLink server={props.server} />
          <LobbyLink server={props.server} />
          {/* no Rules row here: the rules channel is already in the list below
              (owner, 2026-11-17: nothing shown twice) */}
          <ServerStats server={props.server} />
          <PinnedChannels
            server={props.server}
            channelId={props.channelId}
            menuGenerator={props.menuGenerator}
          />
          <Show
            when={categories().find((category) => category.id === "default")}
          >
            {(category) => (
              <>
                {/* the channels in no category: one list, text and voice
                    in any order (owner, 2026-12-08: a voice channel could
                    not go between text ones, nor text below voice) */}
                <Category
                  builtIn
                  server={props.server}
                  category={category()}
                  channelId={props.channelId}
                  menuGenerator={props.menuGenerator}
                  noOrdering={noOrdering}
                  dragging={dragging}
                />
              </>
            )}
          </Show>
          {/* the categories that can be moved */}
          <div {...{ [DRAG_ATTRS.sections]: "" }}>
            <For
              each={categories().filter(
                (category) => category.id !== "default",
              )}
            >
              {(category) => (
                <Category
                  server={props.server}
                  category={category}
                  channelId={props.channelId}
                  menuGenerator={props.menuGenerator}
                  noOrdering={noOrdering}
                  dragging={dragging}
                />
              )}
            </For>
          </div>
        </div>
      </ChannelList>
    </div>
  );
};

const ChannelList = styled("div", {
  base: {
    position: "relative",
    flexGrow: 1,
    minHeight: 0,
    marginBottom: "var(--gap-md)",
  },
});

/**
 * Server Information
 */
function ServerInfo(
  props: Pick<Props, "server" | "openServerInfo" | "openServerSettings"> & {
    canManageServer: boolean;
  },
) {
  const { t } = useLingui();
  const [open, setOpen] = createSignal(false);

  return (
    <div
      class={serverHeaderButton}
      // the menu hands focus back here when it closes: pass it to the button
      tabIndex={-1}
      onFocus={(e) =>
        e.currentTarget.querySelector("button")?.focus({ preventScroll: true })
      }
      use:floating={{
        contextMenu: () => {
          // reflect the menu's real lifetime in aria-expanded / pressed styling
          setOpen(true);
          onCleanup(() => setOpen(false));
          return (
            <ServerContextMenu
              server={props.server}
              openServerInfo={props.openServerInfo}
            />
          );
        },
        contextMenuHandler: "click",
        contextMenuPlacement: "bottom",
      }}
    >
      <div
        style={{
          display: "flex",
          flex: "1",
          "min-width": "0",
          gap: "6px",
          "align-items": "center",
        }}
      >
        <ServerStatusBadges flags={props.server.flags} size="xs" mode="hover" />
        <ServerName>
          <TextWithEmoji content={props.server.name} />
        </ServerName>
      </div>
      {/* the name stays outside the button: a control's visible words must be
          part of its accessible name. Its click reaches the row */}
      <button
        type="button"
        class={cx(serverMenuButton, touchHitAreaSolo)}
        aria-haspopup="menu"
        aria-expanded={open()}
        aria-label={t`Server menu`}
      >
        <Symbol size={18}>expand_more</Symbol>
      </button>
    </div>
  );
}

/**
 * Whole server header row acts as the server dropdown trigger
 * (plain element + class: `use:floating` only binds to DOM elements)
 */
const serverHeaderButton = css({
  // phones: a 44 px tap target (phone rules)
  _phone: { minHeight: "44px" },
  flexGrow: 1,
  minWidth: 0,
  minHeight: "36px",
  paddingBlock: "3px",
  marginInline: "-8px",
  paddingInline: "8px",
  display: "flex",
  alignItems: "center",
  gap: "6px",
  borderRadius: "6px",
  cursor: "pointer",
  "--z-icon-color": "var(--z-icon-neutral)",

  // no fill behind the name (it sits on the banner): only the arrow lights up
  "&:hover, &:has([aria-expanded='true'])": {
    "--z-icon-color": "var(--z-icon-hover)",
  },
  "&:has(button:focus-visible)": {
    outline: "2px solid var(--z-focus)",
    outlineOffset: "-2px",
  },
  outline: "none",
});

/**
 * The arrow at the end of the row: the keyboard way into the server menu
 */
const serverMenuButton = css({
  flexShrink: 0,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  minWidth: "24px",
  minHeight: "24px",
  padding: 0,
  border: 0,
  outline: "none",
  background: "none",
  color: "inherit",
  cursor: "pointer",
  // phones: a 44 px tap target (phone rules)
  _phone: { minWidth: "44px", minHeight: "44px", marginInlineEnd: "-8px" },
});

/**
 * Server name
 */
const ServerName = styled("span", {
  base: {
    flexGrow: 1,
    minWidth: 0,
    fontSize: "15px",
    fontWeight: 600,

    overflow: "hidden",
    whiteSpace: "nowrap",
    textOverflow: "ellipsis",
  },
});

/**
 * Single category entry
 */
function Category(
  props: {
    /** the server's own list of channels in no category: no heading */
    builtIn?: boolean;
    server: Server;
    category: CategoryData;
    channelId: string | undefined;
    noOrdering: Accessor<boolean>;
    dragging: Accessor<boolean>;
  } & Pick<Props, "menuGenerator">,
) {
  const state = useState();
  const client = useClient();
  const hasNews = (channel: Channel) =>
    channelUnread(client(), channel, (post) =>
      state.notifications.isMuted(post),
    );
  const { t } = useLingui();
  const { openModal } = useModals();
  const sectionId = () =>
    props.builtIn ? `${props.server.id}:default` : props.category.id;
  // channels without a category sit at the top with no title over them
  // (owner, 2026-12-06: a "Text channels" title there was wrong), so the
  // group can't be closed either
  const isOpen = () =>
    !!props.builtIn || state.layout.getSectionState(sectionId(), true);

  // expand and collapse animate the channel rows
  let section: HTMLDivElement | undefined;
  const toggleList = useListToggle("channelList");
  const rowChannelId = (item: Element) =>
    /\/channel\/([^/?#]+)/.exec(
      item.querySelector("a[href]")?.getAttribute("href") ?? "",
    )?.[1];
  const toggleCategory = () =>
    toggleList({
      open: isOpen(),
      items: () => [
        ...new Set(
          Array.from(section?.querySelectorAll("[data-active]") ?? []).map(
            (row) => row.parentElement ?? row,
          ),
        ),
      ],
      keep: (item) => {
        const id = rowChannelId(item);
        const channel = props.category.channels.find((c) => c.id === id);
        return (
          !!channel && (hasNews(channel) || channel.id === props.channelId)
        );
      },
      toggle: () => state.layout.toggleSectionState(sectionId(), true),
    });

  // The server's own Text or Voice group with nothing in it stays out of
  // sight, while something is dragged too: its heading showed at the top
  // whenever anything moved (owner, 2026-12-06: "two things appear that I
  // did not add"). Create channel is still on every category, in the menu of
  // this list and in Server settings.
  const hidden = () => !!props.builtIn && !props.category.channels.length;

  /** The stored category behind this group (the built-in groups have none) */
  const stored = createMemo(() =>
    props.builtIn || props.category.id === "default"
      ? undefined
      : (props.server.categories?.find((c) => c.id === props.category.id) as
          | {
              description?: string | null;
              default_permissions?: { a: number; d: number } | null;
            }
          | undefined),
  );
  const isPrivate = () => {
    const category = stored();
    return (
      !!category && isPrivateCategory(props.server.defaultPermissions, category)
    );
  };
  const canOpenSettings = () =>
    !!stored() &&
    props.server.orPermission("ManageChannel", "ManagePermissions");
  const openSettings = () =>
    openModal({
      type: "settings",
      config: "category",
      context: { server: props.server, categoryId: props.category.id },
    });

  const channels = createMemo(() =>
    props.category.channels.filter(
      (channel) =>
        isOpen() || hasNews(channel) || channel.id === props.channelId,
    ),
  );

  return (
    <CategorySection
      ref={section}
      {...{ [DRAG_ATTRS.section]: props.category.id }}
      style={hidden() ? { "padding-top": 0 } : undefined}
      data-headless={props.builtIn ? "" : undefined}
    >
      <Show
        when={
          props.builtIn
            ? // the server's own list has no heading of its own
              false
            : props.category.id !== "default"
        }
      >
        <SectionHeader {...{ [DRAG_ATTRS.face]: "" }}>
          <div
            use:floating={props.menuGenerator(props.category)}
            // on the wrapper: the drag handle owns the button's own key handler
            onKeyDown={(event) => {
              // Ctrl+Shift+E on a category: its settings (listed in Ctrl+/)
              if (
                canOpenSettings() &&
                (event.ctrlKey || event.metaKey) &&
                event.shiftKey &&
                !event.altKey &&
                event.code === "KeyE"
              ) {
                event.preventDefault();
                openSettings();
              }
            }}
          >
            <CategoryBase
              class={touchHitArea}
              type="button"
              aria-expanded={isOpen()}
              open={isOpen()}
              onClick={toggleCategory}
              title={stored()?.description ?? undefined}
              aria-keyshortcuts={
                canOpenSettings() ? "Control+Shift+E" : undefined
              }
              // a category of its own moves by its name (the server's own
              // Text and Voice groups stay where they are)
              {...(!props.builtIn && props.category.id !== "default"
                ? {
                    [DRAG_ATTRS.grip]: "",
                    "aria-description": t`Drag to reorder`,
                  }
                : {})}
            >
              <MdChevronRight {...iconSize(12)} />
              <Show when={isPrivate()}>
                <span
                  role="img"
                  aria-label={t`Private category`}
                  style={{
                    display: "inline-flex",
                    "flex-shrink": 0,
                    "margin-inline": "2px 2px",
                  }}
                >
                  <SidebarIcon name="lock" size={13} />
                </span>
              </Show>
              <span>{props.category.title}</span>
            </CategoryBase>
          </div>
          <Show when={canOpenSettings()}>
            <ToolButton
              type="button"
              data-testid={`category-gear-${props.category.id}`}
              aria-label={t`Category settings`}
              title={t`Category settings`}
              onClick={openSettings}
            >
              <SidebarIcon name="settings" size={16} />
            </ToolButton>
          </Show>
          <Show when={!props.noOrdering()}>
            <ToolButton
              type="button"
              aria-label={t`Create channel`}
              title={t`Create channel`}
              onClick={() =>
                openModal({
                  type: "create_channel",
                  server: props.server,
                  categoryId: props.category.id,
                })
              }
            >
              <SidebarIcon name="plus" size={16} />
            </ToolButton>
          </Show>
        </SectionHeader>
      </Show>
      {/* the rows keep the section's 2 px apart: a hover under the
          selected room never touches it (owner, 2026-12-11) */}
      <div
        {...{
          [DRAG_ATTRS.list]: props.category.id,
          [DRAG_ATTRS.accepts]: "any",
        }}
        style={{ display: "flex", "flex-direction": "column", gap: "2px" }}
      >
        <For each={channels()}>
          {(channel) => (
            <Entry
              channel={channel}
              active={
                // the forum of an open post stays marked
                channel.id === props.channelId ||
                (!!props.channelId &&
                  client().channels.get(props.channelId)?.parentId ===
                    channel.id)
              }
              menuGenerator={props.menuGenerator}
            />
          )}
        </For>
      </div>
    </CategorySection>
  );
}

/**
 * The channels of this server the person pinned (stores/Pins.ts), in pin
 * order, above the categories. They stay in their own category too; this is
 * a shortcut, not a move, so nothing about the server's order changes.
 */
function PinnedChannels(
  props: {
    server: Server;
    channelId: string | undefined;
  } & Pick<Props, "menuGenerator">,
) {
  const client = useClient();
  const state = useState();
  const channels = createMemo(() => {
    const own = new Map(
      props.server.channels.map((channel) => [channel.id, channel]),
    );
    return state.pins
      .list()
      .map((id) => own.get(id))
      .filter(
        (channel): channel is Channel =>
          !!channel && channel.havePermission("ViewChannel"),
      );
  });

  return (
    <Show when={channels().length}>
      <CategorySection data-pinned-channels="">
        <SectionHeader>
          <PinnedTitle>
            <Trans>Pinned</Trans>
          </PinnedTitle>
        </SectionHeader>
        <For each={channels()}>
          {(channel) => (
            <Entry
              channel={channel}
              active={
                // the forum of an open post stays marked
                channel.id === props.channelId ||
                (!!props.channelId &&
                  client().channels.get(props.channelId)?.parentId ===
                    channel.id)
              }
              menuGenerator={props.menuGenerator}
            />
          )}
        </For>
      </CategorySection>
    </Show>
  );
}

/** The title over pinned channels: a category's look, without its tools */
const PinnedTitle = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    height: "24px",
    paddingBlock: "0 4px",
    paddingInlineStart: "16px",
    paddingInlineEnd: "8px",
    userSelect: "none",
    color: "var(--z-fg-muted, var(--md-sys-color-outline))",
    ...typography.raw({ class: "label", size: "small" }),
    fontSize: "12px",
    fontWeight: 600,
    "@media (min-width: 601px)": {
      paddingInlineStart: "18px",
      fontSize: "14px",
      lineHeight: "18px",
      fontWeight: 500,
    },
  },
});

const CategorySection = styled("div", {
  base: {
    display: "flex",
    gap: "2px",
    flexDirection: "column",
    paddingTop: "16px",
    // phones: the 44 px title already gives the air
    _phone: { paddingTop: "4px" },

    // the server's own rooms without a heading (the rules room, say) run
    // on from the links above them, one row gap, like rows inside a
    // category (owner, 2026-12-07: a hole between Tournaments and the rules);
    // every titled category keeps its 16 px of air
    "&[data-headless]": {
      paddingTop: "2px",
      // the rows on top (events, lobby) stand together, over the rooms
      "@media (min-width: 601px)": { paddingTop: "12px" },
    },

    // pinned channels end with a hairline, so rooms without a heading
    // below them do not read as pinned too
    "&[data-pinned-channels]::after": {
      content: '""',
      height: "1px",
      marginTop: "8px",
      marginInline: "16px 8px",
      background: "var(--z-border-subtle)",
    },
  },
});

/**
 * Category title styling
 */
const CategoryBase = styled("button", {
  base: {
    // phones: a 44 px tap target (phone rules)
    _phone: { minHeight: "44px" },
    border: 0,
    background: "transparent",
    minWidth: 0,
    textAlign: "start",
    width: "100%",
    "& span": {
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    _focusVisible: { outline: "2px solid var(--z-focus)", borderRadius: "4px" },
    display: "flex",
    alignItems: "center",
    gap: "2px",

    // the chevron on the list's one start line (16 px), on both sides of
    // the screen (the old physical padding put it 9 px in RTL, 11 in LTR)
    paddingBlock: "0 4px",
    paddingInlineStart: "16px",
    paddingInlineEnd: "8px",
    height: "24px",

    cursor: "pointer",
    userSelect: "none",
    transition: "var(--transitions-fast) all",

    "--color": "var(--z-fg-muted, var(--md-sys-color-outline))",
    color: "var(--color)",
    fill: "var(--color)",

    ...typography.raw({ class: "label", size: "small" }),
    fontSize: "12px",
    fontWeight: 600,
    // as in the desktop app: the name first, the chevron after it
    "@media (min-width: 601px)": {
      gap: "4px",
      paddingInlineStart: "18px",
      fontSize: "14px",
      lineHeight: "18px",
      fontWeight: 500,
      "& > :first-child": { order: 1 },
    },

    "&:hover": {
      "--color": "var(--z-fg-primary, var(--md-sys-color-on-surface))",
    },

    // only the chevron turns: "& svg" also turned the private lock on its
    // side (owner, 2026-12-06: "the lock looks awful")
    "& > :first-child": {
      flexShrink: 0,
      transition: "var(--transitions-fast) transform",
    },
  },
  variants: {
    open: {
      true: {
        "& > :first-child": {
          transform: "rotateZ(90deg)",
        },
      },
    },
  },
});

/**
 * Server channel entry
 */
function Entry(
  props: { channel: Channel; active: boolean } & Pick<Props, "menuGenerator">,
) {
  const state = useState();
  const voice = useVoice();
  const client = useClient();
  const { openModal } = useModals();
  const { t } = useLingui();

  const canEditChannel = createMemo(() =>
    (["ManageChannel", "ManagePermissions", "ManageWebhooks"] as const).some(
      (perm) => props.channel.havePermission(perm),
    ),
  );

  const canInvite = () => props.channel.havePermission("InviteOthers");

  const muted = () => state.notifications.isChannelMuted(props.channel);

  /*
   * One badge at most, by rank: a mention count, else an unread dot.
   * Muted channels only surface mentions.
   */
  // a forum has no messages of its own: its posts (threads) carry them
  const forum = createMemo(() =>
    props.channel.isForum
      ? forumUnread(client(), props.channel, (post) =>
          state.notifications.isMuted(post),
        )
      : undefined,
  );
  const unread = () => forum()?.unread ?? props.channel.unread;
  const mentionCount = () =>
    forum()?.mentions ?? props.channel.mentions?.size ?? 0;

  const alertState = createMemo(() => {
    if (props.active || !unread()) return false;
    const mentions = mentionCount();
    if (mentions) return mentions;
    return !muted();
  });

  // visible but closed to you: read-only text, or a voice room you can't join
  const locked = createMemo(() =>
    props.channel.isVoice
      ? // a locked room: closed to every role but the people let in
        !canJoinVoice(props.channel, client().user?.id)
      : !props.channel.havePermission("SendMessage"),
  );

  // hidden from people with no role: the same small lock as a private
  // category's, so private rooms read as private everywhere (owner,
  // 2026-12-06)
  const hidden = createMemo(
    () =>
      !!props.channel.server &&
      isPrivateChannel(props.channel.server.defaultPermissions, props.channel),
  );

  const inCall = () => props.channel.id === voice.channel()?.id;

  // a voice room you can't join: the row shows it, a tap does nothing
  const closedVoice = () => props.channel.isVoice && locked();
  const lockedLabel = () =>
    props.channel.isVoice
      ? t`You can't join this voice channel`
      : t`You can read this channel but not send messages`;

  // Drop target for voice participants dragged by a moderator
  const [dropHover, setDropHover] = createSignal(false);
  const draggedMember = () => {
    const dragged = draggedVoiceParticipant();
    const serverId = props.channel.serverId;
    if (!dragged || !serverId) return;
    return {
      source: client().channels.get(dragged.channelId),
      member: client().serverMembers.getByKey({
        server: serverId,
        user: dragged.userId,
      }),
    };
  };
  // worked out once per drag, not on every dragover (many per second)
  const canDrop = createMemo(() => {
    const dragged = draggedMember();
    return (
      !!dragged?.source &&
      props.channel.isVoice &&
      canDropVoiceParticipant(dragged.source, props.channel, dragged.member)
    );
  });
  const dropHandlers = {
    onDragOver(event: DragEvent) {
      if (!canDrop()) return;
      // the page-wide file drop collector must not see this drag
      event.preventDefault();
      event.stopPropagation();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
      if (!dropHover()) setDropHover(true);
    },
    onDragLeave(event: DragEvent) {
      const current = event.currentTarget as HTMLElement;
      if (!current.contains(event.relatedTarget as Node | null))
        setDropHover(false);
    },
    onDrop(event: DragEvent) {
      setDropHover(false);
      const member = draggedMember()?.member;
      const allowed = canDrop();
      setDraggedVoiceParticipant();
      if (!allowed || !member) return;
      event.preventDefault();
      event.stopPropagation();
      // the server re-checks permissions and limits; the moved client
      // switches rooms on its UserMoveVoiceChannel event
      void member
        .edit({ voice_channel: props.channel.id })
        .catch((error) => openModal({ type: "error2", error }));
    },
  };

  const attentionState = createMemo(() =>
    props.active
      ? "selected"
      : inCall()
        ? "active"
        : muted()
          ? "muted"
          : unread()
            ? "active"
            : locked()
              ? "muted"
              : "normal",
  );

  /** a voice room you are not in, on a phone */
  const roomSheet = () =>
    props.channel.isVoice &&
    !closedVoice() &&
    !inCall() &&
    !!window.matchMedia?.(Breakpoint.phone).matches;

  return (
    <Column
      gap="sm"
      class={voiceDropTarget}
      {...{
        [DRAG_ATTRS.channel]: props.channel.id,
        [DRAG_ATTRS.kind]: props.channel.isVoice ? "voice" : "text",
      }}
      data-voice-drop={dropHover() ? "" : undefined}
      {...(props.channel.isVoice ? dropHandlers : {})}
    >
      <ChannelRow
        {...{ [DRAG_ATTRS.face]: "", [DRAG_ATTRS.grip]: "" }}
        data-active={props.active}
        data-tools={canEditChannel() || canInvite()}
      >
        <MenuButton
          href={
            closedVoice()
              ? undefined
              : `/server/${props.channel.serverId}/channel/${props.channel.id}`
          }
          noDrawer={closedVoice() || roomSheet()}
          aria-disabled={closedVoice() || undefined}
          title={closedVoice() ? lockedLabel() : undefined}
          onClick={(event: MouseEvent) => {
            // phones: a room opens as a sheet over this list (who is in,
            // microphone, Join); the list stays where it is
            if (roomSheet() && !event.defaultPrevented) {
              event.preventDefault();
              openModal({ type: "voice_room", channel: props.channel });
              return;
            }
            // Restoring a server's last page must not join its voice channel.
            // Only an explicit, unmodified channel activation changes the call.
            if (
              !event.defaultPrevented &&
              event.button === 0 &&
              !event.ctrlKey &&
              !event.metaKey &&
              !event.shiftKey &&
              !event.altKey &&
              props.channel.isVoice &&
              !inCall() &&
              canJoinVoice(props.channel, client().user?.id) &&
              !voiceOccupancy(props.channel).full
            ) {
              // a room maker hands out a room of your own: voice.connect
              // makes it, joins it and opens it, so the maker's own page
              // is not opened
              if (props.channel.isRoomMaker) event.preventDefault();
              void voice.connect(props.channel);
            }
          }}
          use:floating={props.menuGenerator(props.channel)}
          size="list"
          data-unread={unread() ? "" : undefined}
          data-mentions={mentionCount() || undefined}
          alert={alertState()}
          attention={attentionState()}
          icon={
            // closed to you: a small lock sits on the corner of the icon
            <span class={iconWithLock}>
              {/* a custom channel icon replaces the type glyph rather than sitting beside it */}
              <Switch fallback={<SidebarIcon name="hash" size={20} />}>
                <Match when={props.channel.icon}>
                  <ChannelIcon src={props.channel.iconURL} />
                </Match>
                <Match
                  when={
                    props.channel.server?.rulesChannelId === props.channel.id
                  }
                >
                  <RulesIcon
                    size={20}
                    style={{ "--z-icon-color": "currentColor" }}
                  />
                </Match>
                <Match when={props.channel.announcement}>
                  <SidebarIcon name="announcement" size={20} />
                </Match>
                <Match when={props.channel.isForum}>
                  <SidebarIcon name="forum" size={20} />
                </Match>
                <Match
                  when={
                    props.channel.ticket ||
                    isTicketRoom(
                      client(),
                      props.channel.server,
                      props.channel.id,
                    )
                  }
                >
                  <SidebarIcon name="ticket" size={20} />
                </Match>
                <Match when={props.channel.isRoomMaker}>
                  <SidebarIcon name="roomMaker" size={20} />
                </Match>
                <Match when={props.channel.voice?.locked}>
                  <SidebarIcon
                    name="lock"
                    size={20}
                    style={{
                      color: inCall() ? "var(--z-presence-online)" : undefined,
                    }}
                  />
                </Match>
                <Match when={props.channel.isVoice}>
                  <SidebarIcon
                    name={props.channel.isStage ? "stage" : "voice"}
                    size={20}
                    style={{
                      color: inCall() ? "var(--z-presence-online)" : undefined,
                    }}
                  />
                </Match>
              </Switch>
              <Show when={locked() || hidden()}>
                <span
                  class={lockBadge}
                  role="img"
                  aria-label={locked() ? lockedLabel() : t`Private channel`}
                >
                  <SidebarIcon name="lock" size={10} />
                </span>
              </Show>
            </span>
          }
        >
          <div
            style={{
              display: "flex",
              "align-items": "center",
              gap: "8px",
              "min-width": "0",
              // the voice count pill sits at the right edge
              width: "100%",
            }}
          >
            <OverflowingText>
              <TextWithEmoji content={props.channel.name!} />
            </OverflowingText>
            <Show when={props.channel.isVoice}>
              <VoiceOccupancy channel={props.channel} />
            </Show>
          </div>
        </MenuButton>
        {/* on hover (and on the open channel) these take the place of the
            participant pill; deleting lives in the right-click menu */}
        <ChannelTools data-channel-tools>
          <Show when={canInvite()}>
            <ToolButton
              type="button"
              aria-label={t`Create invite`}
              title={t`Create invite`}
              onClick={() =>
                openModal({ type: "create_invite", channel: props.channel })
              }
            >
              <SidebarIcon name="invite" size={16} />
            </ToolButton>
          </Show>
          <Show when={canEditChannel()}>
            <ToolButton
              type="button"
              aria-label={t`Open channel settings`}
              title={t`Open channel settings`}
              onClick={() =>
                openModal({
                  type: "settings",
                  config: "channel",
                  context: props.channel,
                })
              }
            >
              <SidebarIcon name="settings" size={16} />
            </ToolButton>
          </Show>
        </ChannelTools>
      </ChannelRow>
      <ActivityInList channel={props.channel} />
      <VoiceChannelPreview channel={props.channel} />
    </Column>
  );
}

/** The channel icon, with room for a lock on its corner */
const iconWithLock = css({
  position: "relative",
  display: "inline-flex",
  flexShrink: 0,
});

/** Lock on the bottom corner of the icon of a channel you can see but not use */
const lockBadge = css({
  position: "absolute",
  bottom: "-3px",
  insetInlineEnd: "-4px",
  width: "13px",
  height: "13px",
  display: "grid",
  placeItems: "center",
  borderRadius: "4px",
  // cut out of the list background so it reads as part of the icon
  background: "var(--z-bg-sidebar, var(--z-bg-nav))",
  color: "var(--z-fg-muted)",
  "--z-icon-color": "var(--z-fg-muted)",
  pointerEvents: "none",
});

const voiceDropTarget = css({
  borderRadius: "6px",
  "&[data-voice-drop]": {
    outline: "2px solid var(--z-focus, var(--md-sys-color-primary))",
    outlineOffset: "-2px",
    background: "var(--z-nav-hover)",
  },
});

/**
 * Channel icon styling
 */
const ChannelIcon = styled("img", {
  base: {
    width: "20px",
    height: "20px",
    borderRadius: "4px",
    objectFit: "cover",
  },
});

const SectionHeader = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "4px",
    // the plus stands over the channels' gears
    paddingInlineEnd: "12px",
    _phone: { paddingInlineEnd: "8px" },
    "& > div": { flex: 1, minWidth: 0 },
    // the category's tools sit side by side and show when the pointer is on
    // the row or the keyboard is in it, like a channel's own (owner,
    // 2026-11-17); touch screens have no hover and keep their own rule
    "& > button + button": { marginInlineStart: "-4px" },
    "@media (hover: hover) and (pointer: fine)": {
      "& > button": { opacity: 0, transition: "opacity 120ms ease" },
      "&:hover > button, &:focus-within > button": { opacity: 1 },
    },
  },
});
const ToolButtonBase = styled("button", {
  base: {
    // phones: not shown. These are the actions a pointer finds on a row; a
    // finger has them in the row's long-press menu (owner, 2026-11-17: they
    // showed all the time and crowded the list)
    _phone: { display: "none" },
    display: "inline-grid",
    placeItems: "center",
    flexShrink: 0,
    width: "26px",
    height: "26px",
    padding: 0,
    border: 0,
    borderRadius: "6px",
    background: "transparent",
    color: "var(--z-fg-muted)",
    "--z-icon-color": "currentColor",
    cursor: "pointer",
    _hover: { background: "var(--z-nav-hover)", color: "var(--z-fg-primary)" },
    "&[data-danger]:hover": { color: "var(--z-danger)" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "-2px",
    },
    "@media (pointer: coarse)": { width: "32px", height: "32px" },
  },
});

/** Row tools; a finger's tap area is 44 px tall (touchHitArea) */
function ToolButton(props: ComponentProps<typeof ToolButtonBase>) {
  return <ToolButtonBase {...props} class={cx(touchHitArea, props.class)} />;
}
const ChannelRow = styled("div", {
  base: {
    position: "relative",
    minWidth: 0,
    // one start line for the whole list (owner, 2026-11-20, as in his
    // reference): search, categories, pinned rows and channel icons 16 px
    // from the list's edge; a row's box reaches 8 px past it
    marginInline: "8px",
    "& > :is(a, [aria-disabled])": {
      margin: 0,
      borderRadius: "var(--z-shape-chip, var(--z-radius-sm, 6px))",
      minHeight: "var(--z-list-row-height, 36px)",
      paddingInline: "10px",
    },
    "& [data-channel-tools]": { opacity: 0, pointerEvents: "none" },
    "&:hover [data-channel-tools], &:focus-within [data-channel-tools], &[data-active='true'] [data-channel-tools]":
      { opacity: 1, pointerEvents: "auto" },
    // while the tools show, the name makes room and the pill steps aside
    "&[data-tools='true']:is(:hover, :focus-within, [data-active='true']) > :is(a, [aria-disabled])":
      { paddingInlineEnd: "64px" },
    "&[data-tools='true']:is(:hover, :focus-within, [data-active='true']) .z-voice-occupancy":
      { visibility: "hidden" },
    "@media (hover: none)": {
      // touch: the buttons show on the open channel only (the rest is in
      // the long-press menu), so the participant pill stays readable
      "& > :is(a, [aria-disabled])": { minHeight: "40px" },
    },
    // phones: edit and delete live in the long-press sheet, rows stay clean
    _phone: {
      "& [data-channel-tools]": { display: "none !important" },
      "&[data-tools='true'] > :is(a, [aria-disabled])": {
        paddingInlineEnd: "8px !important",
      },
      "& > :is(a, [aria-disabled])": {
        minHeight: "44px !important",
      },
      // 8 px from the edge, like the computer: the chosen row's box still
      // keeps clear of the edge (owner, 2026-11-18)
      marginInline: "8px",
    },
  },
});
const ChannelTools = styled("div", {
  base: {
    position: "absolute",
    insetInlineEnd: "4px",
    top: 0,
    height: "100%",
    display: "flex",
    alignItems: "center",
    gap: "2px",
  },
});
