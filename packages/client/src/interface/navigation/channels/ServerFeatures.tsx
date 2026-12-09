import { Show, createMemo } from "solid-js";

import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { useLocation, useNavigate } from "@revolt/routing";
import { useState } from "@revolt/state";
import { Icon } from "@revolt/ui/icons/Icon";

import {
  applicationsOn,
  isReviewer,
  openForms,
  pendingCount,
  serverFormList,
} from "../../applications/store";
import { useApply } from "../../applications/useApply";
import { EventsLink, serverEventsOn } from "../../events/EventsLink";
import { LobbyLink, lobbyRowShown } from "../../lobby/LobbyLink";
import { useOpenTicket } from "../../tickets/useOpenTicket";
import { TournamentsLink } from "../../tournaments/TournamentsLink";
import { tournamentsOn } from "../../tournaments/serverSettings";

/** Whether a server's tickets are switched on */
const ticketsOn = (server: Server) => server.tickets?.enabled === true;

/**
 * The server's switched-on features in a section of their own at the top of
 * the channel list, under a "Server features" heading and apart from the
 * channels (owner, 2026-12-09): Events, Tournaments, the Lobby,
 * Applications and Tickets, each only once a manager turns it on in
 * Server settings → Features. Nothing shows while all are off.
 */
export function ServerFeatures(props: { server: Server }) {
  const client = useClient();
  const any = () =>
    serverEventsOn(client(), props.server) ||
    tournamentsOn(client(), props.server.id) ||
    lobbyRowShown(props.server) ||
    applicationsOn(client(), props.server.id) ||
    ticketsOn(props.server);

  return (
    <Show when={any()}>
      <Section data-testid="server-features">
        <Heading>
          <Trans>Server features</Trans>
        </Heading>
        <EventsLink server={props.server} />
        <TournamentsLink server={props.server} />
        <LobbyLink server={props.server} />
        <ApplicationsLink server={props.server} />
        <TicketsLink server={props.server} />
      </Section>
    </Show>
  );
}

/**
 * "Applications": reviewers go to the server's applications (with the
 * number waiting); everyone else applies, or sees their own applications
 * when no form is open
 */
function ApplicationsLink(props: { server: Server }) {
  const { t } = useLingui();
  const client = useClient();
  const location = useLocation();
  const navigate = useNavigate();
  const { openModal, showError } = useModals();
  const state = useState();
  const apply = useApply();

  const on = () => applicationsOn(client(), props.server.id);
  const list = createMemo(() =>
    on() ? serverFormList(client(), props.server.id) : undefined,
  );
  const reviewer = () => !!list() && isReviewer(list()!);
  const waiting = () =>
    reviewer() ? (pendingCount(client(), props.server.id) ?? 0) : 0;
  const href = () => `/server/${props.server.id}/applications`;

  const press = () => {
    if (reviewer()) {
      navigate(href());
      state.appDrawer()?.setShown(true);
    } else if (openForms(list()?.forms ?? []).length) {
      apply(props.server.id).catch(showError);
    } else {
      openModal({ type: "my_applications" });
    }
  };

  return (
    <Show when={on()}>
      <Row
        type="button"
        onClick={press}
        aria-current={location.pathname.startsWith(href()) ? "page" : undefined}
        data-testid="applications-link"
      >
        <Icon name="file-user" size={20} />
        <Label>
          {t({ message: "Applications", context: "server applications" })}
        </Label>
        <Show when={waiting()}>
          <Count
            aria-label={t`${plural(waiting(), {
              one: "# application waiting",
              other: "# applications waiting",
            })}`}
          >
            {waiting()}
          </Count>
        </Show>
      </Row>
    </Show>
  );
}

/** "Open a ticket" (or the server's own name for it), or "Your ticket" */
function TicketsLink(props: { server: Server }) {
  const { t } = useLingui();
  const ticket = useOpenTicket(() => props.server);

  return (
    <Show when={ticketsOn(props.server)}>
      <Row
        type="button"
        onClick={() => void ticket.open()}
        data-testid="tickets-link"
      >
        <Icon name="ticket" size={20} />
        <Label>
          <Show
            when={ticket.mine()}
            fallback={props.server.tickets?.label || t`Open a ticket`}
          >
            <Trans>Your ticket</Trans>
          </Show>
        </Label>
      </Row>
    </Show>
  );
}

const Section = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    paddingBlock: "8px",
    // a line under the section keeps it apart from the channels
    marginBlockEnd: "8px",
    borderBlockEnd: "1px solid var(--z-border-subtle)",
  },
});

/** The same small muted title as a category's, without its chevron */
const Heading = styled("h2", {
  base: {
    margin: 0,
    paddingInline: "16px 8px",
    height: "24px",
    display: "flex",
    alignItems: "center",
    fontSize: "12px",
    fontWeight: 600,
    color: "var(--z-fg-muted)",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    _phone: { minHeight: "32px" },
  },
});

/** The same row as Events, Tournaments and the Lobby, as a button */
const Row = styled("button", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    minHeight: "var(--z-row-height, 34px)",
    marginInline: "8px",
    marginBlock: 0,
    paddingInline: "8px",
    border: 0,
    borderRadius: "8px",
    background: "transparent",
    color: "var(--z-fg-secondary)",
    fontFamily: "inherit",
    fontSize: "15px",
    fontWeight: 600,
    textAlign: "start",
    cursor: "pointer",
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
    display: "inline-grid",
    placeItems: "center",
    fontSize: "12px",
    fontWeight: 700,
    fontVariantNumeric: "tabular-nums",
    background: "var(--z-bg-input)",
    color: "var(--z-fg-primary)",
  },
});
