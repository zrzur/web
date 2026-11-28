import { Show } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { Channel } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { isUnder18 } from "@revolt/client/shield";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { Icon } from "@revolt/ui/icons/Icon";

/** Where Zrzur Shield's safety tips are (the Community Guidelines) */
export const SAFETY_TIPS_URL = "https://zrzur.com/legal/community-guidelines";

/**
 * Zrzur Shield, above the message box of a message request: someone who
 * isn't your friend started this conversation. Accept moves it to the
 * direct messages; Block, Report and Ignore are always at hand. Under 18 it
 * also says to be careful, with a link to the safety tips. It only shields
 * the reader: nothing is said to the other person.
 */
export function MessageRequestBanner(props: {
  /** Name of the person who started the conversation */
  name: string;
  /** The reader is under 18 */
  minor: boolean;
  onAccept: () => void;
  onBlock: () => void;
  onReport: () => void;
  onIgnore: () => void;
}) {
  const { t } = useLingui();

  return (
    <Banner role="region" aria-label={t`Message request`} data-message-request>
      <Head>
        <Mark aria-hidden="true">
          <Icon name="shield-check" size={24} />
        </Mark>
        <Words>
          <Show
            when={props.minor}
            fallback={
              <>
                <strong>
                  <Trans>Zrzur Shield: message request</Trans>
                </strong>
                <span>
                  <Trans>
                    You and {props.name} aren't friends. Accept to move this
                    conversation to your direct messages.
                  </Trans>
                </span>
              </>
            }
          >
            <strong>
              <Trans>
                Zrzur Shield: you haven't talked with this person before
              </Trans>
            </strong>
            <span>
              <Trans>
                Be careful with links and never share personal information or
                photos.
              </Trans>
            </span>
          </Show>
        </Words>
      </Head>
      <Actions>
        <Action type="button" data-primary onClick={() => props.onAccept()}>
          <Trans>Accept</Trans>
        </Action>
        <Action type="button" onClick={() => props.onBlock()}>
          <Trans>Block</Trans>
        </Action>
        <Action type="button" onClick={() => props.onReport()}>
          <Trans>Report</Trans>
        </Action>
        <Action type="button" onClick={() => props.onIgnore()}>
          <Trans>Ignore</Trans>
        </Action>
        <Show when={props.minor}>
          <Tips href={SAFETY_TIPS_URL} target="_blank" rel="noreferrer">
            <Trans>Safety tips</Trans>
          </Tips>
        </Show>
      </Actions>
    </Banner>
  );
}

/**
 * The banner for a conversation: what each button does
 */
export function MessageRequestBar(props: { channel: Channel }) {
  const client = useClient();
  const { openModal, showError } = useModals();
  const navigate = useNavigate();
  const person = () => props.channel.recipient;

  return (
    <MessageRequestBanner
      name={person()?.displayName ?? ""}
      minor={isUnder18()}
      onAccept={() => props.channel.acceptRequest().catch(showError)}
      onBlock={() => person()?.blockUser().catch(showError)}
      onReport={() => {
        const user = person();
        if (user)
          openModal({ type: "report_content", target: user, client: client() });
      }}
      onIgnore={() =>
        props.channel
          .delete()
          .then(() => navigate("/app"))
          .catch(showError)
      }
    />
  );
}

const Banner = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    margin: "0 16px 12px",
    padding: "12px 16px",
    borderRadius: "var(--z-box-radius)",
    background: "var(--z-box-bg)",
    border: "var(--z-box-border)",
  },
});

const Head = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
  },
});

const Mark = styled("div", {
  base: {
    display: "grid",
    placeItems: "center",
    flexShrink: 0,
    color: "var(--z-accent, var(--md-sys-color-primary))",
  },
});

const Words = styled("div", {
  base: {
    display: "grid",
    gap: "2px",
    minWidth: 0,
    "& strong": {
      fontSize: "15px",
      color: "var(--z-fg, var(--md-sys-color-on-surface))",
    },
    "& span": {
      fontSize: "13px",
      color: "var(--z-fg-secondary, var(--md-sys-color-on-surface-variant))",
    },
  },
});

const Actions = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "8px",
  },
});

const Action = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    font: "inherit",
    fontSize: "14px",
    fontWeight: 600,
    cursor: "pointer",
    padding: "6px 16px",
    minHeight: "32px",
    borderRadius: "999px",
    textDecoration: "none",
    color: "var(--z-fg-primary)",
    background: "var(--z-bg-raised)",
    border: "1px solid var(--z-border-soft)",
    "&:hover": { background: "var(--z-hover)" },
    "&:focus-visible": {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
    // phones: a 44 px tap target
    _phone: { minHeight: "44px" },
    "&[data-primary]": {
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
      borderColor: "transparent",
    },
  },
});

const Tips = styled("a", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    font: "inherit",
    fontSize: "14px",
    fontWeight: 600,
    cursor: "pointer",
    padding: "6px 16px",
    minHeight: "32px",
    borderRadius: "999px",
    textDecoration: "none",
    color: "var(--z-fg-primary)",
    background: "var(--z-bg-raised)",
    border: "1px solid var(--z-border-soft)",
    "&:hover": { background: "var(--z-hover)" },
    "&:focus-visible": {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
    // phones: a 44 px tap target
    _phone: { minHeight: "44px" },
  },
});
