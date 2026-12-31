import { Show } from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { A, useLocation } from "@revolt/routing";
import { useState } from "@revolt/state";
import { Icon } from "@revolt/ui/icons/Icon";

import { useLiveMatches, useServerTournaments } from "./live";
import { LiveBadge } from "./parts";
import { tournamentsOn } from "./serverSettings";

/**
 * "Tournaments" row at the top of a server's channel list, beside Events
 * and the Lobby, only while the server has tournaments turned on. The
 * small red LIVE badge shows only while a match is being played (owner,
 * 2026-12-08: not for a tournament that is merely running, only when
 * people are playing against each other right now).
 */
export function TournamentsLink(props: { server: Server }) {
  const { t } = useLingui();
  const client = useClient();
  const location = useLocation();
  const state = useState();
  const showContent = () => state.appDrawer()?.setShown(true);
  const href = () => `/server/${props.server.id}/tournaments`;
  const shown = () => tournamentsOn(client(), props.server.id);

  // the open ones only, updated in place by the gateway; a load for the
  // server left behind is dropped (useServerTournaments keeps a token)
  const list = useServerTournaments(client, () => props.server.id, {
    enabled: shown,
  });
  const play = useLiveMatches(
    client,
    () => props.server.id,
    () => list.open(),
  );
  const live = () => [...play().values()].some((state) => state.live > 0);

  return (
    <Show when={shown()}>
      <Row
        href={href()}
        aria-current={
          location.pathname.includes("/tournaments") ? "page" : undefined
        }
        data-testid="tournaments-link"
        onClick={showContent}
      >
        <Icon name="trophy" size={20} />
        <Label>{t`Tournaments`}</Label>
        <Show when={live()}>
          <LiveBadge data-size="sm" data-testid="tournaments-live">
            {t({ message: "Live", context: "tournament status" })}
          </LiveBadge>
        </Show>
      </Row>
    </Show>
  );
}

const Row = styled(A, {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    minHeight: "var(--z-list-row-height, 36px)",
    marginInline: "8px",
    marginBlock: 0,
    "&:first-child": { marginBlockStart: "8px" },
    paddingInline: "8px",
    position: "relative",
    // the desktop app's row: 2 px between rows, the name 16 px
    "@media (min-width: 601px)": {
      gap: "10px",
      marginBlockStart: "2px",
      "&:first-child": { marginBlockStart: "12px" },
      paddingInline: "10px",
      fontSize: "16px",
      lineHeight: "20px",
      fontWeight: 500,
    },
    borderRadius: "8px",
    color: "var(--z-fg-secondary)",
    fontSize: "15px",
    fontWeight: 600,
    textDecoration: "none",
    "--z-icon-color": "currentColor",
    _hover: { background: "var(--z-nav-hover)", color: "var(--z-fg-primary)" },
    _focusVisible: { outline: "2px solid var(--z-focus)" },
    "&[aria-current=page]": {
      background: "var(--z-nav-selected)",
      color: "var(--z-fg-primary)",
      // the small mark that says "here", as on a chosen channel
      "&::before": {
        content: "''",
        position: "absolute",
        insetInlineStart: 0,
        top: "50%",
        width: "3px",
        height: "16px",
        translate: "0 -50%",
        borderRadius: "999px",
        background: "var(--z-accent)",
      },
    },
    _phone: { minHeight: "44px" },
  },
});

const Label = styled("span", {
  base: {
    flex: 1,
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
});
