import { For, Show } from "solid-js";

import { Trans } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

/**
 * Roles picked by pressing them: the same chips as the tickets' staff roles
 * (TicketsSettings). With `max`, no more can be picked once it is reached;
 * with `rankLimit`, roles at or above that rank can't be picked (the
 * server refuses to give a role someone could not give by hand).
 */
export function RoleChips(props: {
  server: Server;
  chosen: string[];
  onChange: (roles: string[]) => void;
  disabled?: boolean;
  max?: number;
  rankLimit?: number;
  testId?: string;
}) {
  const full = () =>
    props.max !== undefined && props.chosen.length >= props.max;
  const toggle = (id: string) =>
    props.onChange(
      props.chosen.includes(id)
        ? props.chosen.filter((role) => role !== id)
        : full()
          ? props.chosen
          : [...props.chosen, id],
    );
  const above = (rank: number) =>
    props.rankLimit !== undefined && rank <= props.rankLimit;

  return (
    <Show
      when={props.server.orderedRoles.length}
      fallback={
        <Empty>
          <Trans>This server has no roles yet.</Trans>
        </Empty>
      }
    >
      <Chips data-testid={props.testId}>
        <For each={props.server.orderedRoles}>
          {(role) => (
            <Chip
              type="button"
              disabled={
                props.disabled ||
                (!props.chosen.includes(role.id) &&
                  (full() || above(role.rank)))
              }
              aria-pressed={props.chosen.includes(role.id)}
              onClick={() => toggle(role.id)}
            >
              <RoleDot style={{ background: role.colour ?? undefined }} />
              {role.name}
            </Chip>
          )}
        </For>
      </Chips>
    </Show>
  );
}

const Empty = styled("span", {
  base: { fontSize: "13px", color: "var(--z-fg-secondary)" },
});

const Chips = styled("div", {
  base: { display: "flex", flexWrap: "wrap", gap: "8px" },
});

const Chip = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    minHeight: "34px",
    paddingInline: "12px",
    borderRadius: "999px",
    border: "1px solid var(--z-border-subtle)",
    background: "none",
    color: "var(--z-fg-secondary)",
    fontFamily: "inherit",
    fontSize: "14px",
    cursor: "pointer",
    _hover: { background: "var(--z-nav-hover)" },
    _disabled: { cursor: "default", opacity: 0.6 },
    "&[aria-pressed=true]": {
      borderColor: "var(--z-accent)",
      background: "color-mix(in srgb, var(--z-accent) 16%, transparent)",
      color: "var(--z-fg-primary)",
    },
    _phone: { minHeight: "44px" },
  },
});

const RoleDot = styled("span", {
  base: {
    width: "10px",
    height: "10px",
    borderRadius: "50%",
    background: "var(--z-fg-muted)",
  },
});
