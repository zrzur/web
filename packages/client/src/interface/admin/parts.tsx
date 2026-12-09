import { For, JSX, Show, createSignal } from "solid-js";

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
 * A six-digit code from the authenticator app, one box per digit. Digits
 * fill from the left in every language (codes are read left to right);
 * typing moves on, Backspace goes back, a pasted code fills every box.
 */
export function CodeBoxes(props: {
  value: string;
  onChange: (code: string) => void;
  /** Called when the sixth digit is in */
  onFull?: (code: string) => void;
  /** Put on the first box (tests fill the whole code there) */
  testid?: string;
  autofocus?: boolean;
  disabled?: boolean;
  invalid?: boolean;
}) {
  const { t } = useLingui();
  const boxes: HTMLInputElement[] = [];
  const focus = (i: number) => boxes[Math.max(0, Math.min(5, i))]?.focus();
  const write = (code: string) => {
    props.onChange(code);
    if (code.length === 6) props.onFull?.(code);
  };
  return (
    <CodeRow
      role="group"
      aria-label={t`Code from your authenticator app`}
      dir="ltr"
      data-invalid={props.invalid ? "" : undefined}
    >
      <For each={[0, 1, 2, 3, 4, 5]}>
        {(i) => (
          <input
            ref={(el) => {
              boxes[i] = el;
              if (i === 0 && props.autofocus) queueMicrotask(() => el.focus());
            }}
            data-testid={i === 0 ? props.testid : undefined}
            aria-label={t`Digit ${i + 1}`}
            inputMode="numeric"
            autocomplete={i === 0 ? "one-time-code" : "off"}
            disabled={props.disabled}
            value={props.value[i] ?? ""}
            onFocus={(e) => {
              // the boxes fill in order: a click further on lands on the next free one
              if (i > props.value.length) focus(props.value.length);
              else e.currentTarget.select();
            }}
            onInput={(e) => {
              const digits = e.currentTarget.value.replace(/\D/g, "");
              const next = digits
                ? (props.value.slice(0, i) + digits).slice(0, 6)
                : props.value.slice(0, i);
              e.currentTarget.value = next[i] ?? "";
              write(next);
              focus(digits ? next.length : i);
            }}
            onKeyDown={(e) => {
              if (e.key === "Backspace" && !e.currentTarget.value && i > 0) {
                e.preventDefault();
                write(props.value.slice(0, i - 1));
                focus(i - 1);
              } else if (e.key === "ArrowLeft") {
                e.preventDefault();
                focus(i - 1);
              } else if (e.key === "ArrowRight") {
                e.preventDefault();
                focus(i + 1);
              }
            }}
          />
        )}
      </For>
    </CodeRow>
  );
}

const CodeRow = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(6, 1fr)",
    gap: "8px",
    "& input": {
      width: "100%",
      height: "52px",
      padding: 0,
      textAlign: "center",
      fontSize: "22px",
      fontWeight: 700,
      fontVariantNumeric: "tabular-nums",
      borderRadius: "12px",
      border: "1px solid var(--z-border-subtle)",
      background: "var(--z-bg-raised)",
      color: "var(--z-fg-primary)",
      caretColor: "var(--z-accent)",
      outline: "none",
      transition: "border-color 120ms, box-shadow 120ms",
      _focus: {
        borderColor: "var(--z-accent)",
        boxShadow:
          "0 0 0 3px color-mix(in srgb, var(--z-accent) 25%, transparent)",
      },
      _disabled: { opacity: 0.6 },
    },
    "& input:nth-child(3)": { marginInlineEnd: "8px" },
    "&[data-invalid] input": { borderColor: "var(--z-danger)" },
  },
});

/**
 * Sign in to the panel: a code from the authenticator app opens a staff
 * session of ten minutes. The sixth digit signs in at once.
 */
export function SignIn(props: {
  busy: boolean;
  error?: string;
  onSubmit: (code: string) => void;
}) {
  const [code, setCode] = createSignal("");
  const send = (value = code()) => {
    if (isCode(value) && !props.busy) props.onSubmit(value);
  };
  return (
    <SignInCard data-testid="admin-sign-in">
      <h2>
        <Trans>Sign in to the admin panel</Trans>
      </h2>
      <p>
        <Trans>
          Enter the 6-digit code from your authenticator app. The session lasts
          ten minutes, and every change asks for a new code.
        </Trans>
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        <CodeBoxes
          testid="admin-code"
          value={code()}
          onChange={setCode}
          onFull={(value) => send(value)}
          autofocus
          disabled={props.busy}
          invalid={!!props.error}
        />
        <Show when={props.error}>
          <ErrorLine role="alert">{props.error}</ErrorLine>
        </Show>
        <button
          type="submit"
          class="go"
          disabled={props.busy || !isCode(code())}
        >
          <Show when={props.busy} fallback={<Trans>Sign in</Trans>}>
            <Trans>Signing in…</Trans>
          </Show>
        </button>
      </form>
    </SignInCard>
  );
}

const SignInCard = styled("section", {
  base: {
    width: "100%",
    maxWidth: "400px",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    textAlign: "center",
    gap: "10px",
    padding: "32px 28px 28px",
    borderRadius: "20px",
    background: "var(--z-card-bg)",
    border: "1px solid var(--z-border-subtle)",
    boxShadow: "0 12px 40px rgba(0, 0, 0, 0.25)",
    "& h2": { margin: 0, fontSize: "20px", fontWeight: 700 },
    "& p": {
      margin: 0,
      color: "var(--z-fg-secondary)",
      fontSize: "14px",
      lineHeight: 1.55,
    },
    "& form": {
      width: "100%",
      display: "flex",
      flexDirection: "column",
      gap: "14px",
      marginTop: "14px",
    },
    "& .go": {
      width: "100%",
      height: "44px",
      borderRadius: "12px",
      border: "none",
      fontSize: "15px",
      fontWeight: 700,
      cursor: "pointer",
      background: "var(--z-btn-primary-bg)",
      color: "var(--z-on-accent)",
      _hover: { background: "var(--z-btn-primary-hover)" },
      _disabled: { opacity: 0.5, cursor: "not-allowed" },
    },
  },
});

/**
 * The one way every change is made in the panel (owner, 2026-12-03): a
 * summary of the change, then a fresh code and one button. Only then is
 * `onConfirm` called with the code; the server uses the code up on that
 * one change.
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
  const [code, setCode] = createSignal("");
  const ready = () =>
    isCode(code()) && !props.busy && props.fieldsReady !== false;
  const go = () => ready() && props.onConfirm(code());
  return (
    <Overlay
      onKeyDown={(e) => {
        if (e.key === "Escape") props.onCancel();
      }}
    >
      <Card role="dialog" aria-modal="true" data-testid="admin-confirm">
        <h2>{props.title}</h2>
        <Summary>{props.summary}</Summary>
        {props.children}
        <Field as="div">
          <span>
            <Trans>New code from your authenticator app</Trans>
          </span>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              go();
            }}
          >
            <CodeBoxes
              testid="admin-confirm-code"
              value={code()}
              onChange={setCode}
              autofocus={!props.children}
              disabled={props.busy}
              invalid={!!props.error}
            />
          </form>
          <small>
            <Trans>
              A code works for one change only. For the next change, wait for
              the next code.
            </Trans>
          </small>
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
            onClick={go}
          >
            <Show
              when={props.busy}
              fallback={<Trans>Confirm the change</Trans>}
            >
              <Trans>Saving…</Trans>
            </Show>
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
    "& h2": { fontSize: "18px", fontWeight: 700, margin: 0 },
    "& h3": { fontSize: "15px", fontWeight: 700, margin: 0 },
    "& p": { margin: 0, color: "var(--z-fg-secondary)", lineHeight: 1.5 },
    // a yes/no field of a change
    "& label.check": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      fontSize: "14px",
      cursor: "pointer",
    },
    // a colour: the picker and its #RRGGBB
    "& .colour": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      "& input[type=color]": {
        width: "42px",
        height: "40px",
        padding: "2px",
        cursor: "pointer",
      },
      "& input:not([type=color])": { flex: 1 },
    },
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
    // a value in another script stays on the page's side
    textAlign: "left",
    "&:dir(rtl)": { textAlign: "right" },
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
