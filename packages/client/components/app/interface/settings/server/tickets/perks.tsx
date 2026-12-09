import { Show } from "solid-js";

import { Trans } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { Icon } from "@revolt/ui/icons/Icon";

import { LevelLock } from "../../../../../../src/interface/tournaments/parts";
import {
  type ServerPerks,
  limitOf,
  perkLocked,
  serverPerks,
} from "../../../../../../src/interface/tournaments/serverSettings";
import { useSettingsNavigation } from "../../Settings";

/** The server's perks (empty until read: nothing is locked then) */
export function useServerPerks(server: () => Server) {
  const client = useClient();
  return () => serverPerks(client(), server().id);
}

/** How many panels or kinds this server may have, with the Level 3 hint */
export function ticketLimit(
  perks: ServerPerks,
  key: "ticket_panels" | "ticket_types",
  fallback: number,
) {
  const limit = limitOf(perks, key);
  return {
    ...limit,
    max: limit.max ?? fallback,
    sent: limit.max !== undefined,
  };
}

/** The Level 3 lock, going to the Wings page of these settings */
function WingsLock(props: { server: Server }) {
  const { navigate } = useSettingsNavigation();
  return <LevelLock server={props.server} onOpen={() => navigate("wings")} />;
}

/** "3 of 5", and the Level 3 lock when the server's level raises it */
export function TicketCounter(props: {
  server: Server;
  used: number;
  max: number;
  raised: boolean;
  testId?: string;
}) {
  return (
    <Counter
      data-testid={props.testId}
      data-full={props.used >= props.max ? "" : undefined}
    >
      <span>
        <Trans>
          {props.used} of {props.max}
        </Trans>
      </span>
      <Show when={props.raised && props.used >= props.max}>
        <WingsLock server={props.server} />
      </Show>
    </Counter>
  );
}

/**
 * A ticket feature the server's level does not include: "Needs Level 3",
 * or, when something was saved here before, that it is kept and paused
 * until the level is back
 */
export function PerkNote(props: {
  server: Server;
  perks: ServerPerks;
  perk:
    | "ticket_forms"
    | "ticket_custom_messages"
    | "ticket_bot"
    | "ticket_archive";
  /** Something is saved here */
  inUse?: boolean;
}) {
  return (
    <Show when={perkLocked(props.perks, props.perk)}>
      <Note
        data-testid={`perk-${props.perk}`}
        data-paused={props.inUse ? "" : undefined}
      >
        <Icon name={props.inUse ? "pause" : "lock-simple"} size={14} />
        <span>
          <Show
            when={props.inUse}
            fallback={<Trans>This needs a server at Level 3.</Trans>}
          >
            <Trans>
              Paused until Level 3: what you saved here is kept and works again
              once the server is at Level 3.
            </Trans>
          </Show>
        </span>
        <WingsLock server={props.server} />
      </Note>
    </Show>
  );
}

const Note = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "8px",
    margin: "4px 16px 12px",
    padding: "8px 12px",
    borderRadius: "var(--z-radius-sm, 8px)",
    background: "var(--z-bg-raised)",
    fontSize: "13px",
    color: "var(--z-fg-secondary)",
    "--z-icon-color": "var(--z-fg-muted)",
    "& > span": { flex: "1 1 200px", minWidth: 0 },
    "&[data-paused]": { "--z-icon-color": "var(--z-warning)" },
  },
});

const Counter = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "8px",
    fontSize: "12px",
    color: "var(--z-fg-secondary)",
    fontVariantNumeric: "tabular-nums",
    "&[data-full] > span:first-child": {
      color: "var(--z-fg-primary)",
      fontWeight: 600,
    },
  },
});
