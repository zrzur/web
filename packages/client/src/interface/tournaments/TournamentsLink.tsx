import { Show } from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { A, useLocation } from "@revolt/routing";
import { useState } from "@revolt/state";
import { Icon } from "@revolt/ui/icons/Icon";

import { useServerTournaments } from "./live";
import { tournamentsOn } from "./serverSettings";

/**
 * "Tournaments" row at the top of a server's channel list, beside Events
 * and the Lobby, only while the server has tournaments turned on. The
 * green dot shows while a tournament is live (owner, 2026-12-07: the
 * number pill beside it read as noise).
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
  const open = () => list.open();
  const live = () => open().some((item) => item.status === "Running");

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
          <Dot
            role="img"
            data-testid="tournaments-live"
            aria-label={t({ message: "Live", context: "tournament status" })}
          />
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
    minHeight: "var(--z-row-height, 34px)",
    marginInline: "8px",
    marginBlock: 0,
    "&:first-child": { marginBlockStart: "8px" },
    paddingInline: "8px",
    borderRadius: "8px",
    color: "var(--z-fg-secondary)",
    fontSize: "15px",
    fontWeight: 600,
    textDecoration: "none",
    "--z-icon-color": "currentColor",
    _hover: { background: "var(--z-nav-hover)", color: "var(--z-fg-primary)" },
    _focusVisible: { outline: "2px solid var(--z-focus)" },
    "&[aria-current=page]": {
      background: "var(--z-nav-active)",
      color: "var(--z-fg-primary)",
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

const Dot = styled("span", {
  base: {
    width: "8px",
    height: "8px",
    flexShrink: 0,
    borderRadius: "999px",
    background: "var(--z-live)",
  },
});
