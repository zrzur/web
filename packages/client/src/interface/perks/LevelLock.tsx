import { Show } from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useModals } from "@revolt/modal";
import { Icon } from "@revolt/ui/icons/Icon";

import { TOP_LEVEL } from "./serverPerks";

/**
 * A small "Level 3" lock beside an option the server's level does not
 * include yet (proposal 0007); it opens the server's Wings page. The same
 * lock as the tournaments' (`interface/tournaments/parts.tsx`).
 */
export function LevelLock(props: {
  server?: Server;
  level?: number;
  /** Inside Settings: go to the Wings page there */
  onOpen?: () => void;
}) {
  const { t } = useLingui();
  const { openModal } = useModals();
  const level = () => props.level ?? TOP_LEVEL;
  return (
    <Lock
      type="button"
      data-testid="level-lock"
      title={t`Needs a server at level ${level()}. Open Wings`}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (props.onOpen) return props.onOpen();
        if (props.server)
          openModal({
            type: "settings",
            config: "server",
            context: props.server,
            initialPage: "wings",
          });
      }}
    >
      <Icon name="lock-simple" size={12} />
      <span>{t`Level ${level()}`}</span>
    </Lock>
  );
}

/**
 * The limit of a field at the server's level, from the server's perks:
 * "Up to 5" and, below level 3, the lock; nothing when the server sent no
 * limit
 */
export function LimitHint(props: {
  max?: number;
  raised: boolean;
  server?: Server;
  onOpen?: () => void;
  testId?: string;
}) {
  const { t, i18n } = useLingui();
  const number = (value: number) =>
    new Intl.NumberFormat(i18n().locale).format(value);
  return (
    <Show when={props.max !== undefined}>
      <Hint data-testid={props.testId}>
        <span>{t`Up to ${number(props.max!)}`}</span>
        <Show when={props.raised}>
          <LevelLock server={props.server} onOpen={props.onOpen} />
        </Show>
      </Hint>
    </Show>
  );
}

const Lock = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "4px",
    flex: "none",
    minHeight: "20px",
    paddingInline: "6px",
    border: "1px solid var(--z-border-subtle)",
    borderRadius: "999px",
    background: "var(--z-bg-input)",
    color: "var(--z-fg-secondary)",
    font: "inherit",
    fontSize: "11px",
    fontWeight: 650,
    lineHeight: "16px",
    cursor: "pointer",
    "--z-icon-color": "currentColor",
    _hover: { color: "var(--z-fg-primary)" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "1px",
    },
  },
});

const Hint = styled("small", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "6px",
    fontSize: "12px",
    color: "var(--z-fg-secondary)",
  },
});
