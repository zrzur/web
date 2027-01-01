import { AvatarDecoration } from "@revolt/ui/components/features/profiles/AvatarDecoration";
import { useDesignMotion } from "@revolt/ui/components/features/profiles/NameplateMotion";
import { nameRoom } from "@revolt/ui/components/features/profiles/nameRoom";
import {
  nameStyle,
  nameplateBackground,
} from "@revolt/ui/components/features/profiles/userStyle";
import {
  For,
  Match,
  Show,
  Switch,
  createMemo,
  createSignal,
  splitProps,
} from "solid-js";

import { Plural, Trans, useLingui } from "@lingui/solid/macro";
import { VirtualContainer } from "@minht11/solid-virtual-container";
import { Channel } from "@zrzur/sdk/solid";
import { css, cx } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { ChannelContextMenu, UserContextMenu } from "@revolt/app";
import { adminEntryShown } from "@revolt/app/interface/settings/user/adminEntry";
import { useCreatorAccess } from "@revolt/app/interface/settings/user/profile/creatorAccess";
import { useClient } from "@revolt/client";
import { teamsAvailable } from "@revolt/client/teams";
import { useDevice } from "@revolt/common";
import { statusLine } from "@revolt/common/lib/statusWrite";
import { useInstance } from "@revolt/instance";
import Instance from "@revolt/instance/Instance";
import { TextWithEmoji } from "@revolt/markdown";
import { OfficialLabel } from "@revolt/ui/components/features/profiles/OfficialLabel";

import { isOfficialChannel } from "@revolt/app/interface/support/official";
import { useModals } from "@revolt/modal";
import { useLocation, useNavigate } from "@revolt/routing";
import { useState } from "@revolt/state";
import {
  Avatar,
  Deferred,
  MenuButton,
  OverflowingText,
  Tooltip,
  UserStatus,
  typography,
} from "@revolt/ui";
import { ActivityLine } from "@revolt/ui/components/features/activity/ActivityLine";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import {
  touchHitArea,
  touchHitAreaSolo,
} from "@revolt/ui/components/utils/touchHitArea";
import { Icon } from "@revolt/ui/icons/Icon";

import { eventsEnabled } from "../../events/EventsLink";

import { isIgnored } from "@revolt/client/ignored";
import { isPendingRequest } from "@revolt/client/shield";
import { isSpamFriendRequest } from "@revolt/client/spamRequests";
import { teamOfChat } from "@revolt/client/teamTags";
import { GroupPicture } from "@revolt/ui/components/features/profiles/GroupPicture";
import { ConversationSlot } from "./ConversationSlot";
import { HomeSidebarPhone } from "./HomeSidebarPhone";
import { MessageRequestsGroup } from "./MessageRequests";
import { SpamFolder } from "./SpamFolder";
import { SidebarBase } from "./common";

interface Props {
  /**
   * Ordered list of conversations
   */
  conversations: () => Channel[];

  /**
   * Current channel ID
   */
  channelId?: string;

  /**
   * Open the saved notes channel
   */
  openSavedNotes: (
    navigate?: ReturnType<typeof useNavigate>,
  ) => string | undefined;
}

/**
 * Display home navigation and conversations; phones have their own screen
 */
export const HomeSidebar = (props: Props) => {
  const device = useDevice();
  return (
    <Show
      when={device.layout() === "phone"}
      fallback={<HomeSidebarWide {...props} />}
    >
      <HomeSidebarPhone
        conversations={props.conversations}
        channelId={props.channelId}
      />
    </Show>
  );
};

/**
 * Tablets and wider: the navigation rows, then the conversations
 */
const HomeSidebarWide = (props: Props) => {
  const { t } = useLingui();
  const client = useClient();
  const navigate = useNavigate();
  const showStudio = useCreatorAccess();
  const inDesigns = () =>
    Instance.relPath(location.pathname).startsWith("/designs");
  const inStudio = () =>
    Instance.relPath(location.pathname).startsWith("/designs/studio");
  const location = useLocation();
  const { openModal } = useModals();
  const device = useDevice();
  const { isMobile } = device;

  const savedNotesChannelId = createMemo(() => props.openSavedNotes());

  // first messages from people who aren't friends wait in their own group
  const requests = createMemo(() =>
    props.conversations().filter(isPendingRequest),
  );
  const conversations = createMemo(() =>
    requests().length
      ? props.conversations().filter((channel) => !isPendingRequest(channel))
      : props.conversations(),
  );

  let scrollTargetElement!: HTMLDivElement;

  const pendingRequests = createMemo(() => {
    return client().users.filter(
      (user) =>
        user.relationship === "Incoming" &&
        !isIgnored(user.id) &&
        !isSpamFriendRequest(user.id),
    ).length;
  });

  return (
    <SidebarBase class="channel_bar home">
      <div
        ref={scrollTargetElement}
        use:invisibleScrollable
        style={{ flex: "1 1 auto", "min-height": "0" }}
      >
        <List>
          <Header>
            <Trans>Conversations</Trans>
          </Header>

          <MenuButton
            class={touchHitArea}
            href="/app"
            size="list"
            icon={<Symbol>home</Symbol>}
            attention={
              Instance.relPath(location.pathname) === "/app"
                ? "selected"
                : "normal"
            }
          >
            <ButtonTitle>
              <Trans>Home</Trans>
            </ButtonTitle>
          </MenuButton>

          <MenuButton
            class={touchHitArea}
            href="/friends"
            size="list"
            icon={<Symbol>group</Symbol>}
            attention={
              Instance.relPath(location.pathname) === "/friends"
                ? "selected"
                : "normal"
            }
          >
            <ButtonTitle>
              <Trans>Friends</Trans>
              <div style={{ flex: "1 1 auto" }} />
              <Show when={pendingRequests()}>
                <PendingBadge aria-label={t`Friend requests`}>
                  {pendingRequests()}
                </PendingBadge>
              </Show>
            </ButtonTitle>
          </MenuButton>

          <Show when={eventsEnabled(client())}>
            <MenuButton
              class={touchHitArea}
              href="/events"
              size="list"
              icon={<Symbol>calendar_month</Symbol>}
              attention={
                Instance.relPath(location.pathname) === "/events"
                  ? "selected"
                  : "normal"
              }
              data-testid="home-my-events"
            >
              <ButtonTitle>
                <Trans>My events</Trans>
              </ButtonTitle>
            </MenuButton>
          </Show>

          {/* your teams, invites and applications, one tap away */}
          <Show when={teamsAvailable(client())}>
            <MenuButton
              class={touchHitArea}
              href="/teams"
              size="list"
              icon={<Symbol>groups</Symbol>}
              attention={
                Instance.relPath(location.pathname).startsWith("/team")
                  ? "selected"
                  : "normal"
              }
              data-testid="home-my-teams"
            >
              <ButtonTitle>
                <Trans>Teams</Trans>
              </ButtonTitle>
            </MenuButton>
          </Show>

          <MenuButton
            class={touchHitArea}
            href="/designs"
            size="list"
            icon={<Symbol>palette</Symbol>}
            attention={
              inStudio() ? "normal" : inDesigns() ? "selected" : "normal"
            }
          >
            <ButtonTitle>
              <Trans>Designs</Trans>
            </ButtonTitle>
          </MenuButton>

          {/* the Zrzur Team's admin panel: only for those the panel gate
              lets in now (the server checks every request again) */}
          <Show when={device.layout() !== "phone" && adminEntryShown(client())}>
            <MenuButton
              class={touchHitArea}
              href="/admin"
              size="list"
              icon={<Symbol>shield-check</Symbol>}
              attention={
                Instance.relPath(location.pathname).startsWith("/admin")
                  ? "selected"
                  : "normal"
              }
              data-testid="home-admin-panel"
            >
              <ButtonTitle>
                <Trans>Admin panel</Trans>
              </ButtonTitle>
            </MenuButton>
          </Show>

          <Switch
            fallback={
              <MenuButton
                class={touchHitArea}
                size="list"
                attention={"normal"}
                icon={<Symbol>notebook</Symbol>}
                onClick={() => props.openSavedNotes(navigate)}
              >
                <ButtonTitle>
                  <Trans>Saved notes</Trans>
                </ButtonTitle>
              </MenuButton>
            }
          >
            <Match when={savedNotesChannelId()}>
              <MenuButton
                class={touchHitArea}
                href={`/channel/${savedNotesChannelId()}`}
                size="list"
                icon={<Symbol>notebook</Symbol>}
                attention={
                  props.channelId && savedNotesChannelId() === props.channelId
                    ? "selected"
                    : "normal"
                }
              >
                <ButtonTitle>
                  <Trans>Saved notes</Trans>
                </ButtonTitle>
              </MenuButton>
            </Match>
          </Switch>

          <Show when={showStudio()}>
            <MenuButton
              class={touchHitArea}
              href="/designs/studio"
              size="list"
              icon={<Icon name="upload-simple" size={20} />}
              attention={inStudio() ? "selected" : "normal"}
              aria-current={inStudio() ? "page" : undefined}
            >
              <ButtonTitle>
                <Trans>Creator Studio</Trans>
              </ButtonTitle>
            </MenuButton>
          </Show>

          <Category>
            <Trans>Direct messages</Trans>
            <button
              type="button"
              aria-label={t`Create a new group`}
              class={cx(
                touchHitAreaSolo,
                css({
                  cursor: "pointer",
                  border: "none",
                  background: "transparent",
                  padding: "2px",
                  color: "inherit",
                  display: "flex",
                  // phones: a 44 px tap target (phone rules)
                  _phone: {
                    minWidth: "44px",
                    minHeight: "44px",
                    alignItems: "center",
                    justifyContent: "center",
                    marginBlock: "-12px",
                  },
                }),
              )}
              onClick={() =>
                openModal({
                  type: "create_group",
                  client: client(),
                })
              }
              use:floating={{
                tooltip: {
                  placement: "right",
                  content: t`Create a new group`,
                },
              }}
            >
              <Symbol size={20} marginTop="2px">
                add
              </Symbol>
            </button>
          </Category>
          <MessageRequestsGroup count={requests().length}>
            <For each={requests()}>
              {(channel) => (
                <Entry
                  // @ts-expect-error missing type on Entry
                  role="listitem"
                  channel={channel}
                  active={channel.id === props.channelId}
                  isMobile={isMobile}
                />
              )}
            </For>
          </MessageRequestsGroup>
          <Show when={!conversations().length}>
            <EmptyConversations>
              <Trans>
                Your conversations will appear here. Start a group or find a
                friend to begin.
              </Trans>
            </EmptyConversations>
          </Show>

          <Deferred>
            <VirtualContainer
              items={conversations()}
              scrollTarget={scrollTargetElement}
              itemSize={{ height: 48 }}
            >
              {(item) => (
                <ConversationSlot item={item}>
                  {(channel) => (
                    <Entry
                      // @ts-expect-error missing type on Entry
                      role="listitem"
                      tabIndex={item.tabIndex}
                      channel={channel()}
                      active={channel().id === props.channelId}
                      isMobile={isMobile}
                    />
                  )}
                </ConversationSlot>
              )}
            </VirtualContainer>
          </Deferred>
          <SpamFolder>
            {(channel) => (
              <Entry
                // @ts-expect-error missing type on Entry
                role="listitem"
                channel={channel}
                active={channel.id === props.channelId}
                isMobile={isMobile}
              />
            )}
          </SpamFolder>
        </List>
      </div>
    </SidebarBase>
  );
};

export const Header = styled("div", {
  base: {
    alignItems: "center",
    fontWeight: 600,
    userSelect: "none",
    overflow: "hidden",
    textOverflow: "ellipsis",
    // phones: room above the row, as on every screen header (styles.css)
    boxSizing: "border-box",
    paddingTop: "var(--z-phone-top-gap, 0px)",
    height: "calc(var(--z-header-height, 56px) + var(--z-phone-top-gap, 0px))",
    lineHeight: "var(--z-header-height, 56px)",
    verticalAlign: "middle",
    margin: 0,
    paddingInline: "16px",
    borderBottom: "1px solid var(--z-border-subtle)",
    position: "sticky",
    top: 0,
    zIndex: 2,
    flexShrink: 0,
    color: "var(--z-fg-primary, var(--md-sys-color-on-surface))",
    backgroundColor: "var(--z-bg-nav, var(--z-bg-sidebar))",
  },
});

/**
 * Button title
 */
const ButtonTitle = styled("div", {
  base: {
    gap: "var(--gap-md)",
    height: "100%",
    display: "flex",
    alignItems: "center",
  },
});

// the same red count as on the server rail and the Pending tab: one
// meaning, one look (it was pink here, red there)
const PendingBadge = styled("div", {
  base: {
    minWidth: "18px",
    height: "16px",
    paddingInline: "5px",
    borderRadius: "8px",
    display: "grid",
    placeItems: "center",
    fontSize: "11px",
    fontWeight: 700,
    fontVariantNumeric: "tabular-nums",
    color: "var(--z-on-danger, #FFFFFF)",
    background: "var(--z-danger-strong, var(--z-badge))",
  },
});

const Category = styled("div", {
  base: {
    display: "flex",
    paddingInline: "16px",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: "12px",
    paddingBottom: "4px",

    ...typography.raw({ class: "label", size: "small" }),
    fontSize: "12px",
    fontWeight: 600,
    color: "var(--z-fg-muted)",
  },
});

/** A conversation on its person's nameplate: the plate's ink, as in a member list */
const platedRow = css({
  "&[data-plated]": {
    isolation: "isolate",
    "--color": "var(--z-plate-ink, #fff) !important",
    textShadow:
      "var(--z-plate-ink-halo, 0 0 2px rgb(0 0 0 / 60%), 0 1px 4px rgb(0 0 0 / 70%))",
  },
});

/** The nameplate: under the row's words, over its own fill */
const plateUnder = css({
  position: "absolute",
  inset: 0,
  zIndex: -1,
  borderRadius: "inherit",
  pointerEvents: "none",
});

/**
 * Styles required to correctly display name and status
 */
const NameStatusStack = styled("div", {
  base: {
    height: "100%",
    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
  },
});

/**
 * Single conversation entry
 */
function Entry(
  props: { channel: Channel; active: boolean; isMobile: boolean } /*& Omit<
    ComponentProps<typeof Link>,
    "href"
  >*/,
) {
  const [local, remote] = splitProps(props, ["channel", "active", "isMobile"]);

  const { t } = useLingui();
  const client = useClient();
  const state = useState();
  /** a small pin after the name of a pinned conversation (stores/Pins.ts) */
  const pin = () => (
    <Show when={state.pins.isPinned(local.channel.id)}>
      <PinMark aria-label={t`Pinned`} role="img" data-pinned="">
        <Symbol size={14}>push_pin</Symbol>
      </PinMark>
    </Show>
  );

  /**
   * Determine user status if present
   */
  const status = createMemo(() =>
    statusLine(
      local.channel.recipient?.statusEmoji,
      local.channel.recipient?.statusMessage((s) =>
        s === "Online"
          ? t`Online`
          : s === "Busy"
            ? t`Busy`
            : s === "Focus"
              ? t`Focus`
              : s === "Idle"
                ? t`Idle`
                : t`Offline`,
      ),
    ),
  );

  // the person's nameplate behind the row, as in a member list
  const instance = useInstance();
  const motion = useDesignMotion();
  const [hovered, setHovered] = createSignal(false);
  const nameplate = () =>
    local.channel.type === "DirectMessage"
      ? nameplateBackground(local.channel.recipient?.style, instance.mediaUrl, {
          moving: hovered() && motion(),
          rowHeight: 44,
        })
      : undefined;

  return (
    <MenuButton
      // one class for good: a new one would take the row's own away, and the
      // plate comes a moment later (its drawing is measured first)
      class={cx(touchHitArea, platedRow)}
      data-plated={nameplate() ? "" : undefined}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      {...remote}
      href={`/channel/${local.channel.id}`}
      size="list"
      // a name over a second line needs more than a plain row's 34 px; the
      // list gives each conversation 48 px
      style={{ "--z-list-row-height": "44px" }}
      alert={
        !local.active &&
        local.channel.unread &&
        (local.channel.mentions?.size || true)
      }
      attention={
        local.active
          ? "selected"
          : local.channel.muted
            ? "muted"
            : local.channel.unread
              ? "active"
              : "normal"
      }
      icon={
        <Switch>
          <Match when={local.channel.type === "Group"}>
            <GroupPicture channel={local.channel} size={32} />
          </Match>
          <Match when={local.channel.type === "DirectMessage"}>
            <AvatarDecoration
              decoration={local.channel.recipient?.style?.decoration}
              file={local.channel.recipient?.style?.decoration_file}
              size={32}
            >
              {/* official accounts are the system, not people: no online dot */}
              <Show
                when={!isOfficialChannel(local.channel)}
                fallback={<Avatar size={32} src={local.channel.iconURL} />}
              >
                <Avatar
                  size={32}
                  src={local.channel.iconURL}
                  holepunch="bottom-right"
                  overlay={
                    <UserStatus.Graphic
                      status={local.channel?.recipient?.presence}
                    />
                  }
                />
              </Show>
            </AvatarDecoration>
          </Match>
        </Switch>
      }
      use:floating={{
        contextMenu: () =>
          local.channel.type === "DirectMessage" ? (
            <UserContextMenu
              user={local.channel.recipient!}
              channel={local.channel}
            />
          ) : (
            <ChannelContextMenu channel={local.channel} />
          ),
      }}
    >
      <Show when={nameplate()}>
        {(background) => (
          <div
            data-nameplate
            aria-hidden="true"
            class={`${plateUnder} z-plate`}
            style={{ "--plate": background() }}
          />
        )}
      </Show>
      <NameStatusStack>
        <Switch>
          <Match when={local.channel.type === "Group"}>
            <OverflowingText>
              <TextWithEmoji content={local.channel.name!} />
              {pin()}
            </OverflowingText>
            <span class={typography({ class: "_status" })}>
              <Show when={teamOfChat(client(), local.channel.id)}>
                {t`Team chat`}
                {" · "}
              </Show>
              <Plural
                value={local.channel.recipientIds.size}
                one="# member"
                other="# members"
              />
            </span>
          </Match>
          <Match when={local.channel.type === "DirectMessage"}>
            <OverflowingText class={nameRoom} data-name-room="">
              <span
                dir="auto"
                style={nameStyle(local.channel?.recipient?.style)}
              >
                {local.channel?.recipient?.displayName}
              </span>
              <Show when={isOfficialChannel(local.channel)}>
                {" "}
                <OfficialLabel />
              </Show>
              {pin()}
            </OverflowingText>
            <Show when={status()}>
              <Tooltip
                content={() => <TextWithEmoji content={status()!} />}
                placement="top-start"
                aria={status()!}
              >
                <OverflowingText class={typography({ class: "_status" })}>
                  <TextWithEmoji content={status()!} />
                </OverflowingText>
              </Tooltip>
            </Show>
            {/* rich presence: what they are doing, when no status says it */}
            <Show when={!status()}>
              <ActivityLine user={local.channel.recipient} />
            </Show>
          </Match>
        </Switch>
      </NameStatusStack>
    </MenuButton>
  );
}

/**
 * Inner scrollable list
 * We fix the width in order to prevent scrollbar from moving stuff around
 */
const List = styled("div", {
  base: {
    width: "100%",
    display: "flex",
    flexDirection: "column",
    gap: "4px",
  },
});

/** The pin after a pinned conversation's name: small and quiet */
const PinMark = styled("span", {
  base: {
    display: "inline-flex",
    verticalAlign: "middle",
    marginInlineStart: "4px",
    color: "var(--z-fg-muted)",
  },
});

const EmptyConversations = styled("p", {
  base: {
    fontSize: "12px",
    lineHeight: 1.7,
    color: "var(--z-fg-muted)",
    padding: "4px 18px",
    margin: 0,
  },
});
