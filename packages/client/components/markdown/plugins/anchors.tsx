import { JSX, Show, splitProps } from "solid-js";

import { Trans } from "@lingui/solid/macro";
import { cva } from "styled-system/css";

import { MessageContextMenu, useMessage } from "@revolt/app";
import { useInAppBrowser } from "@revolt/app/interface/features";
import { useOpenBeside } from "@revolt/app/interface/openBeside";
import { useClient } from "@revolt/client";
import { interfaceDirection } from "@revolt/i18n/bidi";
import { DefaultHost, useInstance } from "@revolt/instance";
import { useModals } from "@revolt/modal";
import {
  inAppPath,
  isOwnDomain,
  parseOwnLink,
} from "@revolt/modal/modals/ownLink";
import { paramsFromPathname } from "@revolt/routing";
import { useState } from "@revolt/state";
import {
  browsePath,
  watchPage,
  webPage,
} from "@revolt/state/stores/browsePlace";
import { Avatar, iconSize } from "@revolt/ui";
import { BotInvite } from "@revolt/ui/components/features/messaging/elements/BotInvite";
import { GiftLink } from "@revolt/ui/components/features/messaging/elements/GiftLink";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { EventLinkCard } from "../../../src/interface/events/EventLinkCard";

import {
  chat as MdChat,
  chevron_right as MdChevronRight,
  people as MdPeople,
} from "@revolt/ui/icons/legacy";

const link = cva({
  base: {
    cursor: "pointer",
    color: "var(--z-link, var(--md-sys-color-primary)) !important",
    // a link reads in its own direction, apart from the sentence around it:
    // an address stays left to right in one piece inside Arabic text (its
    // Arabic end used to jump in front of "https"), an Arabic label stays
    // right to left inside English
    unicodeBidi: "plaintext",
    // a value in another script stays on the page's side
    textAlign: "left",
    "&:dir(rtl)": { textAlign: "right" },
  },
});

const internalLink = cva({
  base: {
    // centred on the words around it (bottom sat it some 5px low)
    verticalAlign: "text-bottom",

    gap: "4px",
    paddingInline: "3px",
    alignItems: "center",
    display: "inline-flex",
    textDecoration: "none !important",

    cursor: "pointer",
    fontWeight: 600,
    // the text backgrounds' one corner, as on the desktop
    borderRadius: "4px",
    // a quiet tint like a person's mention, filled only under the pointer:
    // a sentence with three channels in it was three loud pink blocks
    fill: "var(--z-mention-text, var(--z-accent-text))",
    color: "var(--z-mention-text, var(--z-accent-text))",
    background: "var(--z-mention-pill, var(--z-accent-muted))",
    transition: "background-color 120ms ease, color 120ms ease",
    _motionReduce: { transition: "none" },
    _hover: {
      fill: "var(--z-on-accent, var(--md-sys-color-on-primary))",
      color: "var(--z-on-accent, var(--md-sys-color-on-primary))",
      background: "var(--z-accent-fill, var(--md-sys-color-primary))",
    },
  },
});

/**
 * The text of a link names a site (`example.com`, `https://example.com/…`)
 * other than the one it goes to
 */
export function namesOtherSite(text: string, url: URL): boolean {
  const shown = text.trim();
  if (!shown || /\s/.test(shown) || !shown.includes(".")) return false;
  let host: string;
  try {
    host = new URL(
      /^[a-z][a-z0-9+.-]*:\/\//i.test(shown) ? shown : `https://${shown}`,
    ).hostname;
  } catch {
    return false;
  }
  const bare = (h: string) =>
    h
      .toLowerCase()
      .replace(/^www\./, "")
      .replace(/\.$/, "");
  return bare(host) !== bare(url.hostname);
}

function inAppScope(link: URL, root: string): boolean {
  return (
    // the page's own origin too: links the app makes (Developer Portal
    // invite links) use it, also on http while self-hosting or developing
    [
      root,
      window.location.origin,
      "https://zrzur.cc",
      "https://app.zrzur.com",
    ].includes(link.origin) &&
    /\/(i|app|home|pwa|dev|invite|bot|friends|server|channel|gift)\/?/.test(
      link.pathname,
    )
  );
}

/**
 * A card stands on the interface's side. The paragraph around it takes its
 * direction from its words, and a link is always written left to right.
 */
function CardSide(props: { children: JSX.Element }) {
  return <div dir={interfaceDirection()}>{props.children}</div>;
}

export function RenderAnchor(
  props: { disabled?: boolean } & JSX.AnchorHTMLAttributes<HTMLAnchorElement>,
) {
  /* eslint-disable solid/reactivity */
  /* eslint-disable solid/components-return-once */

  const [localProps, remoteProps] = splitProps(props, [
    "href",
    "target",
    "disabled",
  ]);

  const instance = useInstance();

  // Handle empty link
  if (!localProps.href) return <span>{remoteProps.children}</span>;

  // Test internal link
  try {
    const url = new URL(localProps.href);

    // Only allow http, https, mailto, and tel protocols
    if (
      url.protocol !== "http:" &&
      url.protocol !== "https:" &&
      url.protocol !== "mailto:" &&
      url.protocol !== "tel:"
    ) {
      return <span>{remoteProps.children}</span>;
    }

    // Our own invite, bot and event links, in every form (zrzur.cc/{code},
    // zrzur.cc/b/{id}, …/invite/{code}, …/bot/{id}): the server or bot card
    // only for a chat message that is nothing but the link; anywhere else
    // (a sentence, a list, a description or bio) a link that opens it in
    // the app
    const own = parseOwnLink(url, {
      appOrigins: [instance.origin, window.location.origin],
    });
    if (own) {
      const { message } = useMessage();
      const plain =
        !!message &&
        message.content?.trim() === localProps.href &&
        Array.isArray(remoteProps.children) &&
        remoteProps.children[0] === localProps.href &&
        !localProps.disabled;
      // an invite link stays a link: its card stands under the message
      // (`InviteCards`), so that several links get a card each
      if (plain && own.kind === "gift") {
        return (
          <CardSide>
            <GiftLink code={own.code} />
          </CardSide>
        );
      }
      if (plain && own.kind === "bot") {
        return (
          <CardSide>
            <BotInvite id={own.id} permissions={own.permissions} />
          </CardSide>
        );
      }
      if (plain && own.kind === "event") {
        return (
          <CardSide>
            <EventLinkCard
              server={own.server}
              id={own.id}
              share={own.share}
              path={own.path}
            />
          </CardSide>
        );
      }
      return (
        <LinkComponent
          {...remoteProps}
          class={link()}
          disabled={localProps.disabled}
          dest={localProps.href}
          href={new URL(own.path, location.origin).toString()}
        />
      );
    }

    // Determine whether it's in our scope
    if (inAppScope(url, instance.origin)) {
      const client = useClient(),
        params = paramsFromPathname(url.pathname);

      // HOTFIX: This code should have been in multi-instance, not the instance pr.
      // This hotfix ensures that the host matches the url hostname and remote urls
      // are rendered as external links
      // host with port: DefaultHost and instance.host include the port
      params.host = url.host;
      // END HOTFIX

      params.host ||= DefaultHost;
      const elsewhere = params.host !== (instance.host || DefaultHost);
      // the short domain and the page's own address name the same places: a
      // channel or server this person has is never "remote"
      const remote = () =>
        elsewhere &&
        !client().channels.get(params.channelId ?? "") &&
        !client().servers.get(params.serverId ?? "");
      const home = elsewhere ? "" : `/i/${params.host}`;

      if (params.exactChannel) {
        const channel = () => client().channels.get(params.channelId!);
        const internalUrl = () => {
          // HOTFIX: See above
          // Override remote links until multi-tenant implemented.
          if (remote()) {
            return new URL(
              `https://${params.host}` +
                (channel()?.serverId ? `/server/${channel()!.serverId}` : "") +
                `/channel/${params.channelId}` +
                (params.exactMessage && params.messageId
                  ? `/${params.messageId}`
                  : ""),
              location.origin,
            ).href;
          }
          // END HOTFIX
          return new URL(
            home +
              (channel()?.serverId ? `/server/${channel()!.serverId}` : "") +
              `/channel/${params.channelId}` +
              (params.exactMessage && params.messageId
                ? `/${params.messageId}`
                : ""),
            location.origin,
          ).href;
        };
        return (
          <Show
            when={remote() || channel()}
            fallback={
              <span class={internalLink()}>
                <Symbol>tag</Symbol>
                <Trans>Private channel</Trans>
              </span>
            }
          >
            <LinkComponent
              class={internalLink()}
              disabled={props.disabled}
              href={internalUrl()}
              // HOTFIX: See above
              target={remote() ? "_blank" : void 0}
              // END HOTFIX
            >
              <Symbol>{channel()?.isVoice ? "volume_up" : "tag"}</Symbol>
              {remote() ? <Trans>Remote channel</Trans> : channel()!.name}
              {params.exactMessage && (
                <>
                  <MdChevronRight {...iconSize("1em")} />
                  <MdChat {...iconSize("1em")} />
                </>
              )}
            </LinkComponent>
          </Show>
        );
      } else if (params.exactServer) {
        const server = () => client().servers.get(params.serverId!);
        const internalUrl = () =>
          new URL(
            `${remote() ? `/i/${params.host}` : home}/server/${params.serverId}`,
            location.origin,
          ).href;

        return (
          <Show
            when={remote() || server()}
            fallback={
              <span class={internalLink()}>
                <MdPeople {...iconSize("1em")} />
                <Trans>Unknown server</Trans>
              </span>
            }
          >
            <LinkComponent
              class={internalLink()}
              disabled={props.disabled}
              href={internalUrl()}
            >
              {remote() ? (
                <>
                  <MdPeople {...iconSize("1em")} />
                  <Trans>Remote server</Trans>
                </>
              ) : (
                <>
                  <Avatar size={16} src={server()!.iconURL} />
                  {server()!.name}
                </>
              )}
            </LinkComponent>
          </Show>
        );
      } else {
        // invite and bot links were handled above (parseOwnLink)
        const internalUrl = () =>
          new URL(url.pathname + url.search, location.origin).toString();

        return (
          <LinkComponent
            {...remoteProps}
            class={link()}
            disabled={localProps.disabled}
            href={internalUrl()}
          />
        );
      }
    }

    // All other links
    const state = useState();
    const { openModal } = useModals();
    // a web link: inside Zrzur, beside the chat in a tab, when the person
    // turned the browser on (desktop app, proposal 0041); else as any link
    const inApp = useInAppBrowser();
    const openBeside = useOpenBeside();
    const page = webPage(url.href, location.origin);
    // no warning first: a video or live site, the app's own domain, or a
    // site the person said to trust
    const trusted = () =>
      !!watchPage(url.href) ||
      isOwnDomain(url) ||
      state.linkSafety.isTrusted(url);
    function onWatch(event: MouseEvent & { currentTarget: HTMLAnchorElement }) {
      if (
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      // text that names another site than the link goes to: the warning,
      // as for any link
      const text = event.currentTarget.textContent ?? "";
      const beside = () => openBeside(browsePath(page!));
      if (namesOtherSite(text, url) || !trusted())
        return openModal({ type: "link_warning", url, display: text, beside });
      beside();
    }

    function onHandleWarning(
      event: MouseEvent & { currentTarget: HTMLAnchorElement },
    ) {
      if (event.button === 0 || event.button === 1) {
        event.preventDefault();
        event.stopPropagation();

        openModal({
          type: "link_warning",
          url,
          display: event.currentTarget!.innerText,
        });
      }
    }

    // any other page of the app opens here
    const appPath = inAppPath(url, {
      appOrigins: [instance.origin, window.location.origin],
    });
    if (appPath)
      return (
        <LinkComponent
          {...remoteProps}
          class={link()}
          disabled={localProps.disabled}
          dest={localProps.href}
          href={new URL(appPath, location.origin).toString()}
        />
      );

    if (page && inApp())
      return (
        <LinkComponent
          {...remoteProps}
          class={link()}
          disabled={localProps.disabled}
          dest={localProps.href}
          href={localProps.href}
          target={"_blank"}
          rel="noreferrer"
          onClick={onWatch}
        />
      );

    return (
      <Show
        when={isOwnDomain(url) || state.linkSafety.isTrusted(url)}
        fallback={
          <LinkComponent
            {...remoteProps}
            class={link()}
            dest={localProps.href}
            disabled={localProps.disabled}
            onClick={onHandleWarning}
            onAuxClick={onHandleWarning}
          />
        }
      >
        <LinkComponent
          {...remoteProps}
          class={link()}
          disabled={localProps.disabled}
          dest={localProps.href}
          href={localProps.href}
          target={"_blank"}
          rel="noreferrer"
        />
      </Show>
    );

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
  } catch (_) {
    // invalid URL
    return <span>{props.children}</span>;
  }
}

function LinkComponent(
  props: {
    disabled?: boolean;
    dest?: string;
  } & JSX.AnchorHTMLAttributes<HTMLAnchorElement>,
) {
  const { message, reactPicker } = useMessage();
  const [localProps, remoteProps] = splitProps(props, ["disabled", "dest"]);
  if (localProps.disabled) {
    return <span class={remoteProps.class}>{remoteProps.children}</span>;
  }
  return (
    <a
      use:floating={
        message
          ? {
              contextMenu: () => (
                <MessageContextMenu
                  message={message}
                  reactPicker={reactPicker}
                  link={localProps.dest}
                />
              ),
            }
          : undefined
      }
      {...remoteProps}
    />
  );
}
