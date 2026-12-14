import { createEffect, onCleanup, onMount } from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import {
  ChannelEditSystemMessage,
  ChannelOwnershipChangeSystemMessage,
  ChannelRenamedSystemMessage,
  Message,
  MessagePinnedSystemMessage,
  TextSystemMessage,
  UserModeratedSystemMessage,
  UserSystemMessage,
} from "@zrzur/sdk/solid";

import { FSI, PDI } from "@revolt/i18n/bidi";
import { notificationPolicy } from "@revolt/plugins/registry";
import { useNavigate, useSmartParams } from "@revolt/routing";
import { useState } from "@revolt/state";

import { isSideWindow } from "@revolt/common/lib/sideWindow";
import { useClient, useNotifications, useSound } from ".";
import { isIgnored } from "./ignored";
import {
  openFromNotification,
  skipDesktopNotification,
} from "./notificationRules";
import { desktopOverlay } from "./OverlayWorker";
import { pageFocused } from "./pageFocus";
import {
  browserHost,
  closeNotificationsFor,
  notificationPicture,
  showPageNotification,
} from "./pageNotification";
import { isPendingRequest } from "./shield";

/**
 * Process and display desktop notifications
 */
export function NotificationsWorker() {
  const state = useState();
  const { t } = useLingui();
  const client = useClient();
  const navigate = useNavigate();
  const params = useSmartParams();
  const sound = useSound();

  const { initNotifications, refreshPushSubscription } = useNotifications();

  /**
   * Handle incoming messages
   * @param message Message
   */
  function onMessage(message: Message) {
    const us = client().user!;

    // Ignore our own messages (from any device) and the channel being read
    if (
      skipDesktopNotification({
        selfId: us?.id,
        authorId: message.authorId,
        channelId: message.channelId,
        viewingChannelId: params().channelId,
        focused: pageFocused(),
        visible: document.visibilityState === "visible",
      })
    )
      return;

    // Ignore blocked users, and those the reader ignores (ignored.ts)
    if (message.author?.relationship === "Blocked") return;
    if (isIgnored(message.authorId)) return;

    // the channel is not known yet (the rules below need it)
    const channel = message.channel;
    if (!channel) return;

    // Ignore muted channels
    if (state.notifications.isMuted(channel)) return;

    // a message request not accepted yet waits quietly in Message
    // requests: no notification, no sound (it rang like a friend's
    // message; the server sends no push for it either)
    if (isPendingRequest(channel)) return;

    // a mention after the reader's suppress options (@everyone, roles)
    const mentioned = state.notifications.mentionsForNotification(
      message,
      us?.id,
    );

    // Check channel notification settings
    switch (state.notifications.computeForChannel(channel)) {
      case "none":
        return; // ignore if muted/none
      case "mention":
        if (!mentioned) return; // ignore if not mentioned
    }

    // Ignore if we're busy or focused
    if (
      us.status?.presence === "Busy" ||
      (us.status?.presence === "Focus" && !mentioned)
    )
      return;

    // Generate the title; each name reads in its own direction, so an
    // Arabic channel name cannot swap places with the English one round it
    const name = (text?: string) => `${FSI}${text ?? ""}${PDI}`;
    let title;
    switch (channel.type) {
      case "SavedMessages":
        return;
      case "DirectMessage":
        title = `@${name(message.username)}`;
        break;
      case "Group":
        if (message.author?.id === "00000000000000000000000000") {
          title = message.channel?.name;
        } else {
          title = `@${name(message.username)} - ${name(message.channel?.name)}`;
        }
        break;
      case "TextChannel":
        title = `@${name(message.username)} (#${name(message.channel?.name)}, ${name(message.channel?.server?.name)})`;
        break;
    }

    // Find image if applicable
    const image = message.attachments?.find(
      (x) => x.metadata.type === "Image",
    )?.previewUrl;

    // Find body/icon
    let body: string | undefined, icon: string | undefined;
    if (message.e2ee) {
      // end-to-end encrypted (0023): the decrypted text never goes to the
      // system's notifications, which keep their own history
      body = t`Encrypted message`;
      icon = message.avatarURL;
    } else if (message.content) {
      body = message.contentPlain;
      icon = message.avatarURL;
    } else if (message.systemMessage) {
      switch (message.systemMessage.type) {
        case "text":
          body = (message.systemMessage as TextSystemMessage).content;
          break;
        case "user_added":
          body = t`${
            (message.systemMessage as UserModeratedSystemMessage).user?.username
          } was added by ${
            (message.systemMessage as UserModeratedSystemMessage).by?.username
          }`;
          icon = (message.systemMessage as UserModeratedSystemMessage).user
            ?.avatarURL;
          break;
        case "user_remove":
          body = t`${
            (message.systemMessage as UserModeratedSystemMessage).user?.username
          } was removed by ${
            (message.systemMessage as UserModeratedSystemMessage).by?.username
          }`;
          icon = (message.systemMessage as UserModeratedSystemMessage).user
            ?.avatarURL;
          break;
        case "user_joined":
          body = t`${
            (message.systemMessage as UserSystemMessage).user?.username
          } joined`;
          icon = (message.systemMessage as UserSystemMessage).user?.avatarURL;
          break;
        case "user_left":
          body = t`${
            (message.systemMessage as UserSystemMessage).user?.username
          } left`;
          icon = (message.systemMessage as UserSystemMessage).user?.avatarURL;
          break;
        case "user_kicked":
          body = t`${
            (message.systemMessage as UserSystemMessage).user?.username
          } was kicked`;
          icon = (message.systemMessage as UserSystemMessage).user?.avatarURL;
          break;
        case "user_banned":
          body = t`${
            (message.systemMessage as UserSystemMessage).user?.username
          } was banned`;
          icon = (message.systemMessage as UserSystemMessage).user?.avatarURL;
          break;
        case "channel_renamed":
          body = t`${
            (message.systemMessage as ChannelRenamedSystemMessage).by?.username
          } renamed the channel`;
          icon = (message.systemMessage as ChannelRenamedSystemMessage).by
            ?.avatarURL;
          break;
        case "channel_description_changed":
          body = t`${
            (message.systemMessage as ChannelEditSystemMessage).by?.username
          } changed the channel description`;
          icon = (message.systemMessage as ChannelEditSystemMessage).by
            ?.avatarURL;
          break;
        case "channel_icon_changed":
          body = t`${
            (message.systemMessage as ChannelEditSystemMessage).by?.username
          } changed the channel icon`;
          icon = (message.systemMessage as ChannelEditSystemMessage).by
            ?.avatarURL;
          break;
        case "channel_ownership_changed":
          body = t`${
            (message.systemMessage as ChannelOwnershipChangeSystemMessage).from
              ?.username
          } made ${
            (message.systemMessage as ChannelOwnershipChangeSystemMessage).to
              ?.username
          } the new group owner`;
          icon = (message.systemMessage as ChannelOwnershipChangeSystemMessage)
            .from?.avatarURL;
          break;
        case "message_pinned":
          body = t`${
            (message.systemMessage as MessagePinnedSystemMessage).by?.username
          } pinned a message`;
          icon = (message.systemMessage as MessagePinnedSystemMessage).by
            ?.avatarURL;
          break;
        case "message_unpinned":
          body = t`${
            (message.systemMessage as MessagePinnedSystemMessage).by?.username
          } unpinned a message`;
          icon = (message.systemMessage as MessagePinnedSystemMessage).by
            ?.avatarURL;
          break;
      }
    } else if (message.attachments?.length) {
      body = t`Sent ${message.attachments!.length} attachments`;
    }

    // Don't continue if we don't have notification permissions; a side
    // window leaves pop-ups and their sound to the main window
    if (
      isSideWindow ||
      typeof Notification === "undefined" ||
      Notification.permission !== "granted" ||
      state.settings.desktopNotificationsState !== "allowed"
    )
      return;

    // plugins with notifications.display only set rules (quiet hours,
    // hidden previews, muted sound); they never see the notification
    const policy = notificationPolicy();
    if (policy.suppress) return;
    if (!policy.muteSound) sound.playSound("message");

    // streamer mode keeps DM and group messages off the screen
    const hidePreview =
      policy.hidePreview ||
      (state.settings.streamerMode &&
        (message.channel?.type === "DirectMessage" ||
          message.channel?.type === "Group"));

    // phones refuse a notification built in the page and get it through
    // the service worker instead (pageNotification.ts)
    // our picture for someone with none of their own, as a PNG
    const picture = notificationPicture(icon);
    // over a game, the desktop overlay shows it too (it decides whether: a
    // game in front, the person wants them); its own picture, https only
    desktopOverlay()?.notify?.({
      title: title!,
      body: hidePreview ? t`New message` : (body ?? ""),
      avatar: icon?.startsWith("https://") ? icon : "",
      channel: message.channelId,
    });
    void picture.then((icon) =>
      showPageNotification(browserHost(), {
        title: title!,
        // image and renotify are not in every TypeScript DOM library: the
        // object says what it is instead of hiding errors per field
        options: {
          // the message's own direction, not the interface's
          dir: "auto",
          icon,
          image: hidePreview ? undefined : image,
          body: hidePreview ? t`New message` : body,
          timestamp: message.createdAt,
          tag: message.channelId,
          // a second message in the same conversation shows again (with the
          // same tag it only replaced the first one, without a word)
          renotify: true,
          // the app may live under a path (BASE_PATH), not only at "/"
          badge: `${(import.meta.env.BASE_URL ?? "/").replace(/\/?$/, "/")}assets/web/zrzur-pwa-512.png`,
          silent: true,
        } as NotificationOptions,
        path: message.path,
        onClick: () => {
          // the desktop app's window may be hidden in the tray or minimised:
          // the page alone could not bring it back
          window.native?.focusWindow?.();
          window.focus();
          navigate(message.path);
        },
      }),
    );
  }

  // a tap on a notification the service worker showed, while this page is
  // open: the worker brings the page forward and asks it to go there
  function onWorkerMessage(event: MessageEvent) {
    const path = openFromNotification(event.data);
    if (!path) return;
    navigate(path);
    // tell the worker it was handled, so it opens no second window
    event.ports[0]?.postMessage("opened");
  }

  onMount(() =>
    navigator.serviceWorker?.addEventListener("message", onWorkerMessage),
  );
  onCleanup(() =>
    navigator.serviceWorker?.removeEventListener("message", onWorkerMessage),
  );

  /**
   * A conversation was read, here or on another device of this account
   * (the server sends every session the read mark): its notifications go
   */
  function onRead(channel: { id: string }) {
    void closeNotificationsFor(browserHost(), channel.id);
  }

  createEffect(() => {
    client().addListener("messageCreate", onMessage);
    client().addListener("channelAcknowledged", onRead);
    onCleanup(() => {
      client().removeListener("messageCreate", onMessage);
      client().removeListener("channelAcknowledged", onRead);
    });
  });

  /**
   * Handle page click to request notifications
   */
  function tryRequest() {
    document.removeEventListener("click", tryRequest);

    initNotifications();
  }

  onMount(() => {
    document.addEventListener("click", tryRequest);
    void refreshPushSubscription();
  });

  onCleanup(() => document.removeEventListener("click", tryRequest));

  return null;
}
