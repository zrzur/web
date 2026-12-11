import { For, JSX, Show, createMemo, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { Channel } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useState } from "@revolt/state";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

/**
 * The Spam folder under the conversations (proposal 0026): message requests
 * from accounts that look like mass senders. Closed until opened; it shows
 * only when there is something in it, with no unread mark.
 */
export function SpamFolder(props: {
  children: (channel: Channel) => JSX.Element;
}) {
  const { t } = useLingui();
  const client = useClient();
  const state = useState();
  const [open, setOpen] = createSignal(false);
  const spam = createMemo(() => state.ordering.spamConversations(client()));

  return (
    <Show when={spam().length}>
      <Toggle
        type="button"
        aria-expanded={open()}
        aria-label={t`Spam requests`}
        onClick={() => setOpen((value) => !value)}
      >
        <Symbol size={18}>report</Symbol>
        <Label>
          <Trans>Spam requests</Trans>
        </Label>
        <Count>{spam().length > 99 ? "99+" : spam().length}</Count>
        <Symbol size={18}>{open() ? "expand_less" : "expand_more"}</Symbol>
      </Toggle>
      <Show when={open()}>
        <Note>
          <Trans>
            Requests from accounts that look like mass senders. They don't
            notify you. Accept one to move it to your conversations.
          </Trans>
        </Note>
        <div role="list" aria-label={t`Spam requests`}>
          <For each={spam()}>{(channel) => props.children(channel)}</For>
        </div>
      </Show>
    </Show>
  );
}

const Toggle = styled("button", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "var(--gap-sm)",
    // the same inset as the conversations around it
    width: "calc(100% - 16px)",
    marginInline: "8px",
    minHeight: "40px",
    marginBlockStart: "var(--gap-md)",
    paddingInline: "var(--gap-md)",
    border: "none",
    borderRadius: "var(--borderRadius-md)",
    background: "transparent",
    color: "var(--md-sys-color-on-surface-variant)",
    cursor: "pointer",
    font: "inherit",
    textAlign: "start",
    _hover: {
      background:
        "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    },
    _focusVisible: {
      outline: "2px solid var(--md-sys-color-primary)",
      outlineOffset: "-2px",
    },
  },
});

const Label = styled("span", {
  base: { flex: 1, fontSize: "14px", fontWeight: 500 },
});

const Count = styled("span", {
  base: {
    fontSize: "12px",
    fontVariantNumeric: "tabular-nums",
    color: "var(--md-sys-color-on-surface-variant)",
  },
});

const Note = styled("p", {
  base: {
    marginBlock: 0,
    marginInline: "8px",
    paddingInline: "var(--gap-md)",
    paddingBlockEnd: "var(--gap-sm)",
    fontSize: "12px",
    lineHeight: 1.4,
    color: "var(--md-sys-color-on-surface-variant)",
  },
});
