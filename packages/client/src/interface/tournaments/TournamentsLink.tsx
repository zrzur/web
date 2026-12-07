import { Show } from "solid-js";

import { plural } from "@lingui/core/macro";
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
 * number counts what is coming up or live; a live tournament lights the
 * dot.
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
        <Show when={open().length}>
          <Count
            data-testid="tournaments-count"
            data-live={live() ? "" : undefined}
            aria-label={t`${plural(open().length, {
              one: "# tournament coming up or live",
              other: "# tournaments coming up or live",
            })}`}
          >
            <Show when={live()}>
              <Dot aria-hidden="true" />
            </Show>
            {open().length}
          </Count>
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

const Count = styled("span", {
  base: {
    minWidth: "20px",
    height: "20px",
    paddingInline: "8px",
    borderRadius: "999px",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "4px",
    fontSize: "12px",
    fontWeight: 700,
    fontVariantNumeric: "tabular-nums",
    background: "var(--z-bg-input)",
    color: "var(--z-fg-primary)",
  },
});

const Dot = styled("span", {
  base: {
    width: "6px",
    height: "6px",
    borderRadius: "999px",
    background: "var(--z-live)",
  },
});
