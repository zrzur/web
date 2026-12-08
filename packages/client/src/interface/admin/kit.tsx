import {
  type Resource,
  For,
  JSX,
  Show,
  createResource,
  createSignal,
} from "solid-js";

import { i18n } from "@lingui/core";
import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import {
  type AdminApi,
  answered,
  errorText,
  errorType,
  needsCode,
  sessionEnded,
  withCode,
} from "./adminApi";
import { ConfirmChange, ErrorLine, Field } from "./parts";
import { staffApi } from "./staffApi";

/**
 * The building blocks every section is made of: loading a list the staff
 * session may read, and making one change through the confirm step (a
 * fresh code and one button). Every rule stays on the server;
 * these only show what it answers.
 */

export type SectionProps = {
  api: AdminApi;
  onEnded: () => void;
  /** What the staff session holds (`GET /staff/me`); for showing buttons only */
  permissions?: string[];
  /** Owner or founder: owner-only buttons show */
  owner?: boolean;
  /** The address below the section: `/admin/tickets/<id>` gives `["<id>"]` */
  path?: string[];
  /** Go to a page of the panel, e.g. `tickets/<id>` (no leading slash) */
  go?: (to: string) => void;
  /** The file server's address, for pictures (avatars, banners, icons) */
  files?: string;
  /**
   * Upload a picture as this staff member; gives its file id for an edit
   * route. Called only inside a confirmed change, never before.
   */
  upload?: (tag: UploadTag, file: File) => Promise<string>;
};

export type UploadTag =
  | "avatars"
  | "backgrounds"
  | "icons"
  | "banners"
  | "attachments";

/** A picture on the file server, e.g. `fileUrl(props, "avatars", id)` */
export function fileUrl(
  props: SectionProps,
  tag: "avatars" | "banners" | "icons" | "backgrounds" | "attachments",
  fileId: string | null | undefined,
): string | undefined {
  if (!fileId || !props.files) return undefined;
  return `${props.files}/${tag}/${encodeURIComponent(fileId)}`;
}

/** Whether to show a button; the server decides for real */
export function can(props: SectionProps, ...permissions: string[]): boolean {
  return permissions.some((p) => props.permissions?.includes(p));
}

/** The staff routes of the sections, for this session */
export function useStaff(props: SectionProps) {
  return staffApi(props.api);
}

/** Load something with the staff session; the session ending ends the panel */
export function useLoad<T, S = true>(
  props: SectionProps,
  source: () => S | false | undefined | null,
  load: (source: S) => Promise<T>,
): [Resource<T>, () => void] {
  // which pick the data on screen belongs to: another item picked hides the
  // old one's data (and its buttons) at once, never showing them under the
  // new one while it loads; a refetch of the same item keeps it on screen
  const [wanted, setWanted] = createSignal(0);
  const [have, setHave] = createSignal(0);
  let asked = 0;
  const [data, { refetch }] = createResource(source, (value, info) => {
    if (!info.refetching) setWanted(++asked);
    const mine = asked;
    const settle = () => {
      if (mine === asked) setHave(mine);
    };
    return load(value as S).then(
      (result) => {
        settle();
        return result;
      },
      (error) => {
        settle();
        if (sessionEnded(error)) props.onEnded();
        throw error;
      },
    );
  });
  const shown = Object.defineProperties(
    () => (have() === wanted() ? data() : undefined),
    {
      loading: { get: () => data.loading },
      error: { get: () => data.error },
      state: { get: () => data.state },
      latest: { get: () => (have() === wanted() ? data.latest : undefined) },
    },
  ) as Resource<T>;
  return [shown, () => void refetch()];
}

/** Words for a refused change; the session ending is handled by the caller */
export function useRefusal() {
  const { t } = useLingui();
  return (error: unknown): string => {
    const type = errorType(error);
    if (needsCode(error) || type === "InvalidCredentials")
      return t`That code did not work or was already used. Wait for the next code and try again.`;
    if (type === "MissingPlatformPermission")
      return t`Your rank may not make this change.`;
    if (type === "NotPrivileged")
      return t`This change is above what you may do.`;
    if (type === "NotFound") return t`It is not there any more.`;
    if (type === "NoEffect")
      return t`Nothing to change: it is like that already.`;
    if (type === "InvalidOperation")
      return t`The server refused this change as it is.`;
    const text = errorText(error);
    if (text) return text;
    return t`The change was not made. Try again.`;
  };
}

/**
 * Run one confirmed change: the fresh code first, then the change. Ends the
 * panel session when the server says it is over.
 */
export function useChange(props: SectionProps) {
  const { t } = useLingui();
  const refusal = useRefusal();
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string>();
  async function run(code: string, change: () => Promise<unknown>) {
    setBusy(true);
    setError(undefined);
    let stepped = false;
    try {
      await withCode(props.api, code, () => {
        stepped = true;
        return change();
      });
      return true;
    } catch (failure) {
      if (sessionEnded(failure)) props.onEnded();
      // the code was taken but no answer came back for the change: it may
      // have been made, so it must be checked before it is made again
      else if (stepped && !answered(failure))
        setError(
          t`No answer came back: the change may have been made. Close this and check before doing it again.`,
        );
      else setError(refusal(failure));
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, setError, run };
}

/** One change waiting for its confirmation */
export type PendingAction = {
  title: string;
  summary: string;
  /** Ask for a reason (kept in the audit log); `true`: required */
  reason?: boolean | "optional";
  /** Shortest reason the server takes (default 3) */
  reasonMin?: number;
  /** Extra fields of the change */
  fields?: () => JSX.Element;
  fieldsReady?: () => boolean;
  /** Make the change, with the reason typed (trimmed, maybe empty) */
  run: (reason: string) => Promise<unknown>;
  /** After it worked */
  done?: () => void;
};

/**
 * The one place a section makes a change: `ask(action)` opens the confirm
 * step; it runs only after a fresh code and the word typed out.
 */
/** Goes up by one after every change that went through; the menu counts follow it */
const [changeCount, setChangeCount] = createSignal(0);
export const changesMade = changeCount;

export function useActions(props: SectionProps) {
  const change = useChange(props);
  const [pending, setPending] = createSignal<PendingAction>();
  const [reason, setReason] = createSignal("");
  const [last, setLast] = createSignal<string>();

  const reasonOk = () => {
    const action = pending();
    if (!action?.reason) return true;
    const r = reason().trim();
    if (r.length > 500) return false;
    return action.reason === "optional" || r.length >= (action.reasonMin ?? 3);
  };

  function ask(action: PendingAction) {
    change.setError(undefined);
    setReason("");
    setPending(action);
  }

  async function confirm(code: string) {
    const action = pending();
    if (!action) return;
    const ok = await change.run(code, () => action.run(reason().trim()));
    if (ok) {
      setLast(action.summary);
      setPending(undefined);
      setChangeCount((n) => n + 1);
      action.done?.();
    }
  }

  const { t } = useLingui();

  function Dialog() {
    return (
      <Show when={pending()}>
        {(action) => (
          <ConfirmChange
            title={action().title}
            summary={action().summary}
            busy={change.busy()}
            error={change.error()}
            fieldsReady={reasonOk() && (action().fieldsReady?.() ?? true)}
            onConfirm={(code) => void confirm(code)}
            onCancel={() => setPending(undefined)}
          >
            {action().fields?.()}
            <Show when={action().reason}>
              <Field>
                <span>
                  {action().reason === "optional"
                    ? t`Reason (optional, kept in the audit log)`
                    : t`Reason (kept in the audit log)`}
                </span>
                <textarea
                  data-testid="admin-action-reason"
                  maxLength={500}
                  rows={2}
                  value={reason()}
                  onInput={(e) => setReason(e.currentTarget.value)}
                />
              </Field>
            </Show>
          </ConfirmChange>
        )}
      </Show>
    );
  }

  function Done() {
    return (
      <Show when={last()}>
        <DoneLine role="status" data-testid="admin-done">
          <Trans>Done: {last()}</Trans>
        </DoneLine>
      </Show>
    );
  }

  return { ask, Dialog, Done, busy: change.busy };
}

/** A loaded thing, or its loading line, or its error line */
export function Loaded<T>(props: {
  data: Resource<T>;
  children: (value: T) => JSX.Element;
}) {
  return (
    <Show
      keyed
      when={!props.data.error && props.data()}
      fallback={
        <Show
          when={props.data.error}
          fallback={
            <Muted>
              <Trans>Loading…</Trans>
            </Muted>
          }
        >
          <ErrorLine role="alert">
            {errorType(props.data.error) === "MissingPlatformPermission" ? (
              <Trans>Your rank may not see this.</Trans>
            ) : (
              <Trans>This could not be loaded. Try again.</Trans>
            )}
          </ErrorLine>
        </Show>
      }
    >
      {(value) => props.children(value as T)}
    </Show>
  );
}

/** Tabs of a section */
export function Tabs<K extends string>(props: {
  value: K;
  onChange: (value: K) => void;
  tabs: { id: K; label: string; count?: number }[];
}) {
  return (
    <TabRow role="tablist">
      <For each={props.tabs}>
        {(tab) => (
          <button
            type="button"
            role="tab"
            aria-selected={props.value === tab.id}
            data-testid={`admin-tab-${tab.id}`}
            onClick={() => props.onChange(tab.id)}
          >
            {tab.label}
            <Show when={tab.count !== undefined}>
              <small>{tab.count}</small>
            </Show>
          </button>
        )}
      </For>
    </TabRow>
  );
}

/** A search line: calls `onSearch` with the trimmed text on Enter */
export function Search(props: {
  placeholder: string;
  onSearch: (text: string) => void;
  initial?: string;
}) {
  const [text, setText] = createSignal(props.initial ?? "");
  return (
    <SearchForm
      onSubmit={(event) => {
        event.preventDefault();
        props.onSearch(text().trim());
      }}
    >
      <input
        data-testid="admin-search"
        type="search"
        placeholder={props.placeholder}
        maxLength={100}
        value={text()}
        onInput={(e) => setText(e.currentTarget.value)}
      />
      <button type="submit">
        <Trans>Search</Trans>
      </button>
    </SearchForm>
  );
}

/** The app's language (not the browser's), for numbers and dates */
const lang = () => i18n.locale || "en";

/** A date and time in the app's language, with Latin digits like the app */
export function when(ms: number | string | null | undefined): string {
  if (ms === null || ms === undefined || ms === "") return "—";
  const date = typeof ms === "string" ? new Date(ms) : new Date(ms);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(lang(), {
    dateStyle: "medium",
    timeStyle: "short",
    numberingSystem: "latn",
  });
}

/** A count in the app's language, with Latin digits like the app */
export function num(value: number): string {
  return value.toLocaleString(lang(), { numberingSystem: "latn" });
}

/** Money (in cents) in the app's language, with Latin digits like the app */
export function money(cents: number, currency: string): string {
  return (cents / 100).toLocaleString(lang(), {
    style: "currency",
    currency,
    numberingSystem: "latn",
  });
}

/** The time an id was made (ULIDs carry it) */
export function ulidTime(id: string): number | undefined {
  const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  if (!/^[0-9A-HJKMNP-TV-Z]{26}$/.test(id)) return undefined;
  let ms = 0;
  for (const ch of id.slice(0, 10)) ms = ms * 32 + ALPHABET.indexOf(ch);
  return ms;
}

export type Tone = "neutral" | "good" | "warn" | "bad" | "info";

/** A small status label */
export function Status(props: { tone?: Tone; children: JSX.Element }) {
  return (
    <StatusPill data-tone={props.tone ?? "neutral"}>
      {props.children}
    </StatusPill>
  );
}

/** One action button of a detail view */
export function ActionButton(props: {
  onClick: () => void;
  danger?: boolean;
  /** The main button of its place, filled with the accent colour */
  primary?: boolean;
  disabled?: boolean;
  testid?: string;
  children: JSX.Element;
}) {
  return (
    <Btn
      type="button"
      data-danger={props.danger ? "" : undefined}
      data-primary={props.primary ? "" : undefined}
      data-testid={props.testid}
      disabled={props.disabled}
      onClick={() => props.onClick()}
    >
      {props.children}
    </Btn>
  );
}

const Btn = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "6px",
    padding: "8px 14px",
    borderRadius: "10px",
    border: "1px solid var(--z-border-subtle)",
    background: "transparent",
    color: "var(--z-fg-primary)",
    fontWeight: 600,
    fontSize: "14px",
    whiteSpace: "nowrap",
    cursor: "pointer",
    _hover: { background: "var(--z-hover)" },
    _disabled: { opacity: 0.5, cursor: "not-allowed" },
    "&[data-danger]": {
      color: "var(--z-danger)",
      borderColor: "color-mix(in srgb, var(--z-danger) 45%, transparent)",
    },
    "&[data-primary]": {
      background: "var(--z-btn-primary-bg)",
      borderColor: "transparent",
      color: "var(--z-on-accent)",
      _hover: { background: "var(--z-btn-primary-hover)" },
    },
  },
});

export const Muted = styled("p", {
  base: { color: "var(--z-fg-muted)", margin: 0 },
});

const DoneLine = styled("p", {
  base: {
    color: "var(--z-status-success) !important",
    fontWeight: 600,
    margin: 0,
  },
});

/** A list of rows: each a button that opens the thing */
export const Rows = styled("ul", {
  base: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
    borderRadius: "14px",
    border: "1px solid var(--z-border-subtle)",
    overflow: "hidden",
    "& > li + li": { borderTop: "1px solid var(--z-border-subtle)" },
    "& > li > button, & > li > div": {
      width: "100%",
      display: "flex",
      alignItems: "center",
      gap: "10px",
      flexWrap: "wrap",
      padding: "10px 14px",
      background: "var(--z-card-bg)",
      border: "none",
      color: "var(--z-fg-primary)",
      textAlign: "start",
      font: "inherit",
    },
    "& > li > button": {
      cursor: "pointer",
      _hover: { background: "var(--z-hover)" },
    },
    "& > li[data-active] > button": {
      background: "var(--z-btn-surface-hover)",
    },
    "& strong": { fontWeight: 600 },
    "& small": { color: "var(--z-fg-muted)", fontSize: "12px" },
    "& .grow": { flex: 1, minWidth: 0, overflowWrap: "anywhere" },
  },
});

/** A list on the left, the open thing on the right (stacked on phones) */
export const Split = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "minmax(260px, 2fr) 3fr",
    gap: "16px",
    alignItems: "start",
    mdDown: { gridTemplateColumns: "1fr" },
  },
});

/** Facts about one thing: label and value */
export const Facts = styled("dl", {
  base: {
    display: "grid",
    gridTemplateColumns: "max-content 1fr",
    gap: "6px 14px",
    margin: 0,
    "& dt": { color: "var(--z-fg-muted)", fontSize: "13px" },
    "& dd": { margin: 0, overflowWrap: "anywhere" },
  },
});

/** The buttons of a detail view */
export const Buttons = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "8px",
    "& button": {
      padding: "8px 14px",
      borderRadius: "10px",
      border: "1px solid var(--z-border-subtle)",
      background: "transparent",
      color: "var(--z-fg-primary)",
      fontWeight: 600,
      cursor: "pointer",
      _hover: { background: "var(--z-hover)" },
      _disabled: { opacity: 0.5, cursor: "not-allowed" },
    },
    "& button[data-danger]": {
      color: "var(--z-danger)",
      borderColor: "color-mix(in srgb, var(--z-danger) 45%, transparent)",
    },
  },
});

const StatusPill = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    padding: "2px 8px",
    borderRadius: "999px",
    fontSize: "12px",
    fontWeight: 600,
    whiteSpace: "nowrap",
    background: "var(--z-bg-raised)",
    color: "var(--z-fg-secondary)",
    "&[data-tone=good]": {
      background:
        "color-mix(in srgb, var(--z-status-success) 16%, transparent)",
      color: "var(--z-status-success)",
    },
    "&[data-tone=warn]": {
      background:
        "color-mix(in srgb, var(--z-status-warning) 18%, transparent)",
      color: "var(--z-status-warning)",
    },
    "&[data-tone=bad]": {
      background: "color-mix(in srgb, var(--z-danger) 16%, transparent)",
      color: "var(--z-danger)",
    },
    "&[data-tone=info]": {
      background: "color-mix(in srgb, #3B82F6 16%, transparent)",
      color: "#2563EB",
    },
  },
});

const TabRow = styled("div", {
  base: {
    display: "flex",
    gap: "6px",
    flexWrap: "wrap",
    "& button": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      padding: "7px 14px",
      borderRadius: "999px",
      border: "1px solid var(--z-border-subtle)",
      background: "transparent",
      color: "var(--z-fg-secondary)",
      fontWeight: 600,
      cursor: "pointer",
      _hover: { background: "var(--z-hover)" },
    },
    "& button[aria-selected=true]": {
      background: "var(--z-btn-surface-hover)",
      color: "var(--z-fg-primary)",
    },
    "& small": {
      padding: "0 6px",
      borderRadius: "999px",
      background: "var(--z-bg-raised)",
      fontSize: "11px",
    },
  },
});

const SearchForm = styled("form", {
  base: {
    display: "flex",
    gap: "8px",
    "& input": {
      flex: 1,
      minWidth: 0,
      padding: "9px 12px",
      borderRadius: "10px",
      border: "1px solid var(--z-border-subtle)",
      background: "var(--z-bg-raised)",
      color: "var(--z-fg-primary)",
      fontSize: "15px",
    },
    "& button": {
      padding: "9px 16px",
      borderRadius: "10px",
      border: "none",
      background: "var(--z-btn-primary-bg)",
      color: "var(--z-on-accent)",
      fontWeight: 600,
      cursor: "pointer",
    },
  },
});

/** The right side of a list view before anything is opened */
export function PickOne(props: { children: JSX.Element }) {
  return <Empty>{props.children}</Empty>;
}

const Empty = styled("div", {
  base: {
    padding: "40px 16px",
    textAlign: "center",
    color: "var(--z-fg-muted)",
    borderRadius: "14px",
    border: "1px dashed var(--z-border-subtle)",
  },
});

/** A column of blocks */
export const Stack = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "12px", minWidth: 0 },
});

/** A row of filters above a list */
export const Filters = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "8px",
    alignItems: "center",
    // a FloatingSelect fills its row by default: here it sits beside the rest
    "& > div:has(> button[aria-haspopup=menu])": {
      width: "auto",
      flex: "0 1 220px",
      minWidth: "160px",
    },
  },
});

/** A message thread (tickets, case log) */
export const Thread = styled("ol", {
  base: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    "& li": {
      padding: "10px 12px",
      borderRadius: "12px",
      background: "var(--z-bg-raised)",
      whiteSpace: "pre-wrap",
      unicodeBidi: "plaintext",
      // a value in another script stays on the page's side
      textAlign: "left",
      "&:dir(rtl)": { textAlign: "right" },
      overflowWrap: "anywhere",
    },
    "& li[data-staff]": {
      background: "color-mix(in srgb, var(--z-accent) 12%, transparent)",
    },
    "& li[data-internal]": {
      border: "1px dashed var(--z-status-warning)",
    },
    "& header": {
      display: "flex",
      gap: "8px",
      fontSize: "12px",
      color: "var(--z-fg-muted)",
      marginBottom: "4px",
    },
  },
});
