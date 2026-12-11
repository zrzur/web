import { Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { AuthButton, FlowActions, FlowTitle } from "./Flow";

/** What the server says about a closed account at sign-in */
export type AccountRestriction = {
  kind: "Banned" | "Suspended" | "Disabled" | "DeletionScheduled" | string;
  until?: string;
  reason?: string;
  reference?: string;
  appealable?: boolean;
};

/** The refusal the sign-in step throws for a closed account */
export type RestrictedSignIn = {
  type: "AccountRestricted";
  restriction?: AccountRestriction;
};

export const isRestrictedSignIn = (error: unknown): error is RestrictedSignIn =>
  typeof error === "object" &&
  error !== null &&
  (error as { type?: unknown }).type === "AccountRestricted";

const SUPPORT = "support@zrzur.com";
const GUIDELINES = "https://zrzur.com/legal/community-guidelines";

/**
 * Zrzur's own page for a banned or suspended person who signs in: what
 * happened, the reason they were given, until when, and how to appeal with
 * the reference — in the sign-in card, never a browser alert (owner,
 * 2026-11-29)
 */
export function FlowRestricted(props: {
  restriction?: AccountRestriction;
  onBack: () => void;
  /** "Keep my account", for an account its owner asked to delete */
  onKeep?: () => Promise<unknown>;
}) {
  const { i18n } = useLingui();
  const kind = () => props.restriction?.kind ?? "Disabled";
  const until = () => {
    const at = props.restriction?.until && new Date(props.restriction.until);
    return at && !Number.isNaN(at.getTime())
      ? at
          .toLocaleString(i18n().locale, {
            dateStyle: "full",
            timeStyle: "short",
          })
          // one unit: the time never breaks away from its "AM"/"ص"
          .replace(/ /g, "\u00a0")
      : undefined;
  };

  const [keeping, setKeeping] = createSignal(false);
  async function keep() {
    if (keeping() || !props.onKeep) return;
    setKeeping(true);
    try {
      await props.onKeep();
    } finally {
      setKeeping(false);
    }
  }

  return (
    <Show
      when={kind() !== "DeletionScheduled"}
      fallback={
        <>
          <FlowTitle
            subtitle={
              <Show
                when={until()}
                fallback={
                  <Trans>
                    You asked us to delete this account. Keep it, and everything
                    stays as it was.
                  </Trans>
                }
              >
                <Trans>
                  This account will be deleted on {until()}. Keep it, and
                  everything stays as it was.
                </Trans>
              </Show>
            }
          >
            <Trans>Your account is waiting to be deleted</Trans>
          </FlowTitle>
          <FlowActions
            back={props.onBack}
            backLabel={<Trans>Back to sign in</Trans>}
          >
            <AuthButton
              status={keeping() ? "submitting" : "ready"}
              onPress={keep}
            >
              <Trans>Keep my account</Trans>
            </AuthButton>
          </FlowActions>
        </>
      }
    >
      <FlowTitle
        subtitle={
          kind() === "Banned" ? (
            <Trans>
              Zrzur closed this account for breaking the Community Guidelines.
            </Trans>
          ) : kind() === "Suspended" ? (
            <Show
              when={until()}
              fallback={<Trans>You can't use Zrzur for a while.</Trans>}
            >
              <Trans>You can sign in again on {until()}.</Trans>
            </Show>
          ) : (
            <Trans>This account can't be used right now.</Trans>
          )
        }
      >
        {kind() === "Banned" ? (
          <Trans>Your account is banned</Trans>
        ) : kind() === "Suspended" ? (
          <Trans>Your account is suspended</Trans>
        ) : (
          <Trans>Your account is closed</Trans>
        )}
      </FlowTitle>

      <Card data-restriction={kind()}>
        <Show when={props.restriction?.reason}>
          {(reason) => (
            <div>
              <dt>
                <Trans>Reason</Trans>
              </dt>
              <dd dir="auto">{reason()}</dd>
            </div>
          )}
        </Show>
        <Show when={props.restriction?.reference}>
          {(reference) => (
            <div>
              <dt>
                <Trans>Reference</Trans>
              </dt>
              <dd>
                <code>{reference()}</code>
              </dd>
            </div>
          )}
        </Show>
      </Card>

      <Help>
        <span>
          <Show
            when={props.restriction?.appealable !== false}
            fallback={
              <Trans>
                Questions? Write to <a href={`mailto:${SUPPORT}`}>{SUPPORT}</a>.
              </Trans>
            }
          >
            <Show
              when={props.restriction?.reference}
              fallback={
                <Trans>
                  Think this is a mistake? Write to{" "}
                  <a href={`mailto:${SUPPORT}`}>{SUPPORT}</a>. A person reviews
                  every appeal.
                </Trans>
              }
            >
              <Trans>
                Think this is a mistake? Write to{" "}
                <a
                  href={`mailto:${SUPPORT}?subject=${encodeURIComponent(`Appeal ${props.restriction?.reference ?? ""}`)}`}
                >
                  {SUPPORT}
                </a>{" "}
                with the reference above. A person reviews every appeal.
              </Trans>
            </Show>
          </Show>
        </span>
        <a href={GUIDELINES} target="_blank" rel="noreferrer" data-guidelines>
          <Trans>Read the Community Guidelines</Trans>
        </a>
      </Help>

      <FlowActions>
        <AuthButton onPress={props.onBack}>
          <Trans>Back to sign in</Trans>
        </AuthButton>
      </FlowActions>
    </Show>
  );
}

const Card = styled("dl", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    margin: 0,
    padding: "16px",
    borderRadius: "12px",
    background: "var(--z-bg-input, rgba(255,255,255,0.04))",
    border: "1px solid var(--z-border, rgba(255,255,255,0.08))",
    "&:empty": { display: "none" },
    "& dt": {
      fontSize: "12px",
      fontWeight: 600,
      textTransform: "uppercase",
      letterSpacing: "0.04em",
      color: "var(--z-fg-muted)",
      marginBottom: "4px",
    },
    "& dd": {
      margin: 0,
      color: "var(--z-fg-primary)",
      whiteSpace: "pre-line",
      overflowWrap: "anywhere",
    },
    "& code": {
      fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
      fontSize: "14px",
      padding: "2px 6px",
      borderRadius: "6px",
      background: "rgba(255,255,255,0.06)",
    },
  },
});

/** how to appeal: the address and the rules as real links */
const Help = styled("p", {
  base: {
    margin: 0,
    color: "var(--z-fg-muted)",
    lineHeight: "1.55",
    "& a": {
      color: "var(--z-link, var(--z-accent, #ff6b9a))",
      fontWeight: 600,
      textDecoration: "underline",
      textUnderlineOffset: "3px",
      _hover: { textDecorationThickness: "2px" },
      _focusVisible: {
        outline: "2px solid var(--z-focus)",
        outlineOffset: "2px",
        borderRadius: "4px",
      },
    },
    "& a[data-guidelines]": {
      display: "block",
      width: "fit-content",
      marginTop: "12px",
    },
  },
});
