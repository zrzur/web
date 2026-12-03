import { JSX, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { Icon } from "@revolt/ui/icons/Icon";

import { type AccessRank, isCode } from "./adminApi";
import { lookOfPerson, lookOfRank } from "./rankLook";

/** Names of the ranks in the person's language (the server's English name
 * when a rank is new to this version of the app) */
export function useRankName() {
  const { t } = useLingui();
  const names: Record<string, () => string> = {
    leadership: () => t`Leadership`,
    team_lead: () => t`Team Lead`,
    head_trust_safety: () => t`Head of Trust & Safety`,
    head_support: () => t`Head of Support`,
    designs_lead: () => t`Designs Lead`,
    developers_lead: () => t`Developers Lead`,
    discover_lead: () => t`Discover Lead`,
    community_lead: () => t`Community Lead`,
    translation_lead: () => t`Translation Lead`,
    billing_lead: () => t`Billing Lead`,
    senior_moderator: () => t`Senior Moderator`,
    senior_support: () => t`Senior Support`,
    senior_design_reviewer: () => t`Senior Design Reviewer`,
    senior_bot_reviewer: () => t`Senior Bot Reviewer`,
    senior_discover_reviewer: () => t`Senior Discover Reviewer`,
    senior_community: () => t`Senior Community Manager`,
    senior_translator: () => t`Senior Translator`,
    senior_billing: () => t`Senior Billing`,
    senior_reviewer: () => t`Senior Reviewer`,
    moderator: () => t`Moderator`,
    support: () => t`Support Agent`,
    design_reviewer: () => t`Design Reviewer`,
    bot_reviewer: () => t`Bot Reviewer`,
    discover_reviewer: () => t`Discover Reviewer`,
    community_writer: () => t`Community Writer`,
    translator: () => t`Translator`,
    billing: () => t`Billing Agent`,
    trust_safety: () => t`Trust & Safety`,
    reviewer: () => t`Reviewer`,
    trial_moderator: () => t`Trial Moderator`,
    trial_helper: () => t`Trial Helper`,
    trial_design_reviewer: () => t`Trial Design Reviewer`,
    trial_bot_reviewer: () => t`Trial Bot Reviewer`,
    trial_discover_reviewer: () => t`Trial Discover Reviewer`,
    trial_writer: () => t`Trial Writer`,
    trial_translator: () => t`Trial Translator`,
    trial: () => t`Trial`,
  };
  return (rank: { key: string; name: string }) =>
    names[rank.key]?.() ?? rank.name;
}

/** A rank as a coloured pill with its icon */
export function RankPill(props: { rank: AccessRank }) {
  const name = useRankName();
  const look = () => lookOfRank(props.rank);
  return (
    <Pill style={{ "--rank": look().color }} data-rank={props.rank.key}>
      <Icon name={look().icon} size={14} />
      {name(props.rank)}
    </Pill>
  );
}

/** The person's own badge in the panel header */
export function PersonBadge(props: {
  owner: boolean;
  founder: boolean;
  ranks: AccessRank[];
}) {
  const name = useRankName();
  const look = () => lookOfPerson(props);
  const highest = () =>
    [...props.ranks].sort((a, b) => a.level - b.level)[0] as
      | AccessRank
      | undefined;
  return (
    <Pill style={{ "--rank": look().color }} data-testid="admin-person-badge">
      <Icon name={look().icon} size={14} />
      <Show
        when={!props.founder && !props.owner}
        fallback={props.founder ? <Trans>Founder</Trans> : <Trans>Owner</Trans>}
      >
        <Show when={highest()} fallback={<Trans>Staff</Trans>}>
          {(rank) => name(rank())}
        </Show>
      </Show>
    </Pill>
  );
}

/**
 * Sign in to the panel: a code from the authenticator app opens a staff
 * session of ten minutes
 */
export function SignIn(props: {
  busy: boolean;
  error?: string;
  onSubmit: (code: string) => void;
}) {
  const [code, setCode] = createSignal("");
  return (
    <Card data-testid="admin-sign-in">
      <h2>
        <Trans>Sign in to the admin panel</Trans>
      </h2>
      <p>
        <Trans>
          Enter a code from your authenticator app. The session lasts ten
          minutes; after that you sign in again. Every change asks for a new
          code.
        </Trans>
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (isCode(code())) props.onSubmit(code());
        }}
      >
        <Field>
          <span>
            <Trans>Authenticator code</Trans>
          </span>
          <input
            data-testid="admin-code"
            inputMode="numeric"
            autocomplete="one-time-code"
            maxLength={6}
            dir="ltr"
            value={code()}
            onInput={(e) => setCode(e.currentTarget.value.replace(/\D/g, ""))}
          />
        </Field>
        <Show when={props.error}>
          <ErrorLine role="alert">{props.error}</ErrorLine>
        </Show>
        <Actions>
          <button
            type="submit"
            data-primary
            disabled={props.busy || !isCode(code())}
          >
            <Trans>Sign in</Trans>
          </button>
        </Actions>
      </form>
    </Card>
  );
}

/**
 * The one way every change is made in the panel (owner, 2026-12-03): a
 * summary of the change, a fresh code, then the word "agree" typed out.
 * Only then is `onConfirm` called with the code; the server uses the code
 * up on that one change.
 */
export function ConfirmChange(props: {
  title: string;
  summary: string;
  busy: boolean;
  error?: string;
  onConfirm: (code: string) => void;
  onCancel: () => void;
  /** Fields of the change itself (reason, duration...), above the code */
  children?: JSX.Element;
  /** Whether those fields are filled in well enough (default: yes) */
  fieldsReady?: boolean;
}) {
  const { t } = useLingui();
  const [code, setCode] = createSignal("");
  const [word, setWord] = createSignal("");
  const agreeWord = () => t`agree`;
  const agreed = () =>
    word().trim().toLocaleLowerCase() === agreeWord().toLocaleLowerCase();
  const ready = () =>
    isCode(code()) && agreed() && !props.busy && props.fieldsReady !== false;
  return (
    <Overlay>
      <Card role="dialog" aria-modal="true" data-testid="admin-confirm">
        <h2>{props.title}</h2>
        <Summary>{props.summary}</Summary>
        {props.children}
        <Field>
          <span>
            <Trans>New code from your authenticator app</Trans>
          </span>
          <input
            data-testid="admin-confirm-code"
            inputMode="numeric"
            autocomplete="one-time-code"
            maxLength={6}
            dir="ltr"
            value={code()}
            onInput={(e) => setCode(e.currentTarget.value.replace(/\D/g, ""))}
          />
          <small>
            <Trans>
              A code works for one change only. For the next change, wait for
              the next code.
            </Trans>
          </small>
        </Field>
        <Field>
          <span>
            <Trans>Are you sure? Type "{agreeWord()}" to confirm</Trans>
          </span>
          <input
            data-testid="admin-confirm-word"
            value={word()}
            onInput={(e) => setWord(e.currentTarget.value)}
          />
        </Field>
        <Show when={props.error}>
          <ErrorLine role="alert">{props.error}</ErrorLine>
        </Show>
        <Actions>
          <button type="button" onClick={() => props.onCancel()}>
            <Trans>Cancel</Trans>
          </button>
          <button
            type="button"
            data-primary
            data-testid="admin-confirm-go"
            disabled={!ready()}
            onClick={() => ready() && props.onConfirm(code())}
          >
            <Trans>Confirm the change</Trans>
          </button>
        </Actions>
      </Card>
    </Overlay>
  );
}

export const Pill = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    paddingBlock: "3px",
    paddingInline: "10px",
    borderRadius: "999px",
    fontSize: "13px",
    fontWeight: 600,
    color: "var(--rank)",
    background: "color-mix(in srgb, var(--rank) 14%, transparent)",
    border: "1px solid color-mix(in srgb, var(--rank) 40%, transparent)",
    "--z-icon-color": "var(--rank)",
  },
});

export const Card = styled("section", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    padding: "20px",
    borderRadius: "16px",
    background: "var(--z-card-bg)",
    border: "1px solid var(--z-border-subtle)",
    color: "var(--z-fg-primary)",
    "& h2": { fontSize: "17px", fontWeight: 700, margin: 0 },
    "& h3": { fontSize: "15px", fontWeight: 700, margin: 0 },
    "& p": { margin: 0, color: "var(--z-fg-secondary)", lineHeight: 1.5 },
  },
});

export const Field = styled("label", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    "& > span": { fontSize: "13px", fontWeight: 600 },
    "& small": { color: "var(--z-fg-muted)", fontSize: "12px" },
    "& input, & select, & textarea": {
      padding: "10px 12px",
      borderRadius: "10px",
      border: "1px solid var(--z-border-subtle)",
      background: "var(--z-bg-raised)",
      color: "var(--z-fg-primary)",
      fontSize: "15px",
      outline: "none",
      _focusVisible: { borderColor: "var(--z-focus)" },
    },
  },
});

export const Actions = styled("div", {
  base: {
    display: "flex",
    gap: "8px",
    justifyContent: "flex-end",
    flexWrap: "wrap",
    "& button": {
      padding: "9px 16px",
      borderRadius: "10px",
      border: "1px solid var(--z-border-subtle)",
      background: "transparent",
      color: "var(--z-fg-primary)",
      fontWeight: 600,
      cursor: "pointer",
      _hover: { background: "var(--z-hover)" },
      _disabled: { opacity: 0.5, cursor: "not-allowed" },
    },
    "& button[data-primary]": {
      background: "var(--z-btn-primary-bg)",
      borderColor: "transparent",
      color: "var(--z-on-accent)",
      _hover: { background: "var(--z-btn-primary-hover)" },
    },
  },
});

export const ErrorLine = styled("p", {
  base: { color: "var(--z-danger) !important", fontSize: "13px" },
});

const Summary = styled("p", {
  base: {
    padding: "10px 12px",
    borderRadius: "10px",
    background: "var(--z-bg-raised)",
    whiteSpace: "pre-wrap",
    unicodeBidi: "plaintext",
    overflowWrap: "anywhere",
  },
});

const Overlay = styled("div", {
  base: {
    position: "fixed",
    inset: 0,
    zIndex: 1000,
    display: "grid",
    placeItems: "center",
    padding: "16px",
    background: "rgba(0, 0, 0, 0.55)",
    "& > section": {
      width: "100%",
      maxWidth: "460px",
      maxHeight: "90vh",
      overflowY: "auto",
    },
  },
});
