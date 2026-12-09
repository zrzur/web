import {
  For,
  JSX,
  Show,
  createEffect,
  createSignal,
  on,
  onCleanup,
} from "solid-js";

import { i18n } from "@lingui/core";
import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { Icon } from "@revolt/ui/icons/Icon";

import { when } from "./kit";

/**
 * The look every full page of the panel shares: a header with the way
 * back, the title and its buttons; boxes with a title; facts in a grid;
 * pictures with a stand-in; times as "3 hours ago" with the full date on
 * hover. Pages only arrange these.
 */

/** The app's language, for numbers and dates */
const lang = () => i18n.locale || "en";

/** "3 hours ago", in the app's language; the full date stays in the title */
export function ago(ms: number | string | null | undefined): string {
  if (ms === null || ms === undefined || ms === "") return "—";
  const time = typeof ms === "string" ? new Date(ms).getTime() : ms;
  if (Number.isNaN(time)) return "—";
  const diff = time - Date.now();
  const abs = Math.abs(diff);
  const format = new Intl.RelativeTimeFormat(lang(), {
    numeric: "auto",
    style: "long",
  });
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [
    ["year", 365 * 864e5],
    ["month", 30 * 864e5],
    ["week", 7 * 864e5],
    ["day", 864e5],
    ["hour", 36e5],
    ["minute", 6e4],
  ];
  for (const [unit, size] of steps) {
    if (abs >= size) return format.format(Math.round(diff / size), unit);
  }
  return format.format(0, "minute");
}

/** A time shown as "3 hours ago", the full date on hover */
export function Ago(props: { ms: number | string | null | undefined }) {
  return (
    <time
      title={when(props.ms)}
      dateTime={
        props.ms === null || props.ms === undefined || props.ms === ""
          ? undefined
          : new Date(props.ms).toISOString()
      }
    >
      {ago(props.ms)}
    </time>
  );
}

/** A whole day, in the app's language: "Thursday, 3 December 2026" */
export function dayName(ms: number): string {
  return new Date(ms).toLocaleDateString(lang(), {
    dateStyle: "full",
    numberingSystem: "latn",
  } as Intl.DateTimeFormatOptions);
}

/** A language code as its name in the app's language: "ar" → "Arabic" */
export function languageName(code?: string | null): string {
  if (!code) return "—";
  try {
    const name = new Intl.DisplayNames([lang()], { type: "language" }).of(code);
    return name && name !== code ? `${name} (${code})` : code;
  } catch {
    return code;
  }
}

/** The time of day, in the app's language: "05:48" */
export function clockTime(ms: number): string {
  return new Date(ms).toLocaleTimeString(lang(), {
    hour: "2-digit",
    minute: "2-digit",
    numberingSystem: "latn",
  } as Intl.DateTimeFormatOptions);
}

/** How long something has waited, short: "3h", "2d" (Latin digits) */
export function waited(since: number, now = Date.now()): string {
  const minutes = Math.max(0, Math.floor((now - since) / 6e4));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

/** A full page of the panel: the way back, the title, its buttons */
export function Page(props: {
  title: JSX.Element;
  /** Under the title: an id, a status, who and when */
  subtitle?: JSX.Element;
  /** A picture before the title */
  picture?: JSX.Element;
  back?: { label: string; onClick: () => void };
  actions?: JSX.Element;
  children: JSX.Element;
  testid?: string;
}) {
  return (
    <PageBox data-testid={props.testid}>
      <Show when={props.back}>
        {(back) => (
          <BackLink type="button" onClick={back().onClick}>
            <Icon name="arrow-left" size={16} />
            <span>{back().label}</span>
          </BackLink>
        )}
      </Show>
      <PageHead>
        <Show when={props.picture}>{props.picture}</Show>
        <div>
          <h1>{props.title}</h1>
          <Show when={props.subtitle}>
            <div class="sub">{props.subtitle}</div>
          </Show>
        </div>
        <Show when={props.actions}>
          <div class="actions">{props.actions}</div>
        </Show>
      </PageHead>
      {props.children}
    </PageBox>
  );
}

/** Pictures larger than this are refused before anything is sent */
export const PICTURE_MAX_BYTES = 8 * 1024 * 1024;

/**
 * Choose a new picture (profile picture, banner, icon): the current one,
 * or the chosen file as a preview, with "Choose" and "Undo". Nothing is
 * uploaded here; the change uploads it after the code is confirmed.
 */
export function PicturePick(props: {
  label: string;
  /** The picture now, if any */
  current?: string;
  file: File | undefined;
  onPick: (file: File | undefined) => void;
  shape?: "round" | "wide" | "square";
  testid?: string;
}) {
  const { t } = useLingui();
  const [preview, setPreview] = createSignal<string>();
  const [tooBig, setTooBig] = createSignal(false);
  let input!: HTMLInputElement;
  const show = (file: File | undefined) => {
    const old = preview();
    if (old) URL.revokeObjectURL(old);
    setPreview(file ? URL.createObjectURL(file) : undefined);
  };
  onCleanup(() => show(undefined));
  // the parent clears the file after a save or for another account: drop
  // the old preview with it
  createEffect(
    on(
      () => props.file,
      (file) => !file && preview() && show(undefined),
      { defer: true },
    ),
  );
  return (
    <PickBox data-shape={props.shape ?? "round"} data-testid={props.testid}>
      <div class="pic">
        <Show
          when={preview() ?? props.current}
          fallback={<Icon name="image" size={22} />}
        >
          {(src) => <img src={src()} alt="" />}
        </Show>
      </div>
      <div class="side">
        <strong>{props.label}</strong>
        <Show when={props.file}>
          <small>
            <Trans>New picture chosen. It is saved with the change.</Trans>
          </small>
        </Show>
        <Show when={tooBig()}>
          <small class="bad">
            <Trans>That picture is too large (8 MB at most).</Trans>
          </small>
        </Show>
        <div class="row">
          <button type="button" onClick={() => input.click()}>
            <Icon name="upload-simple" size={16} />
            <Trans>Choose a picture</Trans>
          </button>
          <Show when={props.file}>
            <button
              type="button"
              onClick={() => {
                show(undefined);
                props.onPick(undefined);
              }}
            >
              <Trans>Undo</Trans>
            </button>
          </Show>
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/gif,image/webp"
        hidden
        aria-label={t`Choose a picture`}
        onChange={(e) => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = "";
          if (!file) return;
          const big = file.size > PICTURE_MAX_BYTES;
          setTooBig(big);
          if (big) return;
          show(file);
          props.onPick(file);
        }}
      />
    </PickBox>
  );
}

const PickBox = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "14px",
    padding: "12px",
    borderRadius: "12px",
    background: "var(--z-bg-raised)",
    "& .pic": {
      flexShrink: 0,
      width: "64px",
      height: "64px",
      borderRadius: "50%",
      overflow: "hidden",
      display: "grid",
      placeItems: "center",
      background: "var(--z-card-bg)",
      border: "1px solid var(--z-border-subtle)",
      "--z-icon-color": "var(--z-fg-muted)",
    },
    "&[data-shape=square] .pic": { borderRadius: "14px" },
    "&[data-shape=wide] .pic": {
      width: "128px",
      height: "64px",
      borderRadius: "10px",
    },
    "& img": { width: "100%", height: "100%", objectFit: "cover" },
    "& .side": {
      display: "flex",
      flexDirection: "column",
      gap: "6px",
      minWidth: 0,
    },
    "& strong": { fontSize: "14px" },
    "& small": { fontSize: "12px", color: "var(--z-fg-muted)" },
    "& small.bad": { color: "var(--z-danger)" },
    "& .row": { display: "flex", gap: "8px", flexWrap: "wrap" },
    "& button": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      height: "32px",
      padding: "0 12px",
      borderRadius: "8px",
      border: "1px solid var(--z-border-subtle)",
      background: "var(--z-card-bg)",
      color: "var(--z-fg-primary)",
      font: "inherit",
      fontSize: "13px",
      cursor: "pointer",
      _hover: { background: "var(--z-hover)" },
    },
  },
});

/** A titled box on a page */
export function Box(props: {
  title?: JSX.Element;
  /** Small text or buttons at the end of the title row */
  aside?: JSX.Element;
  children: JSX.Element;
  testid?: string;
  tone?: "warn" | "bad" | "good";
}) {
  return (
    <BoxBase data-testid={props.testid} data-tone={props.tone}>
      <Show when={props.title || props.aside}>
        <header>
          <h2>{props.title}</h2>
          <Show when={props.aside}>
            <div>{props.aside}</div>
          </Show>
        </header>
      </Show>
      {props.children}
    </BoxBase>
  );
}

/** Facts as a grid of label and value; an empty value shows "—" */
export function Facts(props: {
  rows: [
    label: string,
    value: JSX.Element | string | number | null | undefined,
  ][];
}) {
  return (
    <FactGrid>
      <For each={props.rows}>
        {([label, value]) => (
          <>
            <dt>{label}</dt>
            <dd>
              {value === null || value === undefined || value === ""
                ? "—"
                : value}
            </dd>
          </>
        )}
      </For>
    </FactGrid>
  );
}

/** A round picture, or the first letter when there is none */
export function Avatar(props: {
  src?: string;
  name?: string | null;
  size?: number;
  square?: boolean;
}) {
  const [broken, setBroken] = createSignal(false);
  const size = () => `${props.size ?? 40}px`;
  return (
    <AvatarBase
      style={{
        width: size(),
        height: size(),
        "font-size": `calc(${size()} * 0.42)`,
      }}
      data-square={props.square ? "" : undefined}
    >
      <Show
        when={props.src && !broken()}
        fallback={
          <span>{(props.name ?? "?").trim().charAt(0).toUpperCase()}</span>
        }
      >
        <img
          src={props.src}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setBroken(true)}
        />
      </Show>
    </AvatarBase>
  );
}

/** An id with a button that copies it */
export function CopyId(props: { id: string }) {
  const { t } = useLingui();
  const [done, setDone] = createSignal(false);
  return (
    <CopyBase
      type="button"
      title={t`Copy`}
      onClick={() => {
        void navigator.clipboard?.writeText(props.id).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        });
      }}
    >
      <code>{props.id}</code>
      <Icon name={done() ? "check" : "copy"} size={13} />
    </CopyBase>
  );
}

/** A link that leaves the panel: a new tab, no referrer, its address shown */
export function OutLink(props: { href: string | null | undefined }) {
  return (
    <Show when={props.href} fallback={<span class="none">—</span>}>
      {(href) => {
        const safe = () => /^https:\/\//i.test(href());
        const usable = () => /^https?:\/\//i.test(href());
        return (
          <Show when={usable()} fallback={<code>{href()}</code>}>
            <OutBase
              href={href()}
              target="_blank"
              rel="noopener noreferrer nofollow"
              data-unsafe={safe() ? undefined : ""}
            >
              <bdi>{href()}</bdi>
              <Icon name="arrow-square-out" size={13} />
              <Show when={!safe()}>
                <small>
                  <Trans>not HTTPS</Trans>
                </small>
              </Show>
            </OutBase>
          </Show>
        );
      }}
    </Show>
  );
}

/** Two columns: the main part, and a narrower side column */
export const Columns = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) 340px",
    gap: "16px",
    alignItems: "start",
    "@media (max-width: 1180px)": { gridTemplateColumns: "minmax(0, 1fr)" },
    "& > div": {
      display: "flex",
      flexDirection: "column",
      gap: "16px",
      minWidth: 0,
    },
  },
  variants: {
    /** The side column stays in view while the main one scrolls (previews) */
    stickySide: {
      true: {
        "@media (min-width: 1181px)": {
          "& > div:nth-child(2)": { position: "sticky", top: "16px" },
        },
      },
    },
  },
});

/** A table of rows that open a page */
export const Table = styled("table", {
  base: {
    width: "100%",
    borderCollapse: "separate",
    borderSpacing: 0,
    fontSize: "14px",
    "& th": {
      textAlign: "start",
      fontSize: "12px",
      fontWeight: 600,
      textTransform: "uppercase",
      letterSpacing: "0.03em",
      color: "var(--z-fg-muted)",
      padding: "10px 12px",
      borderBottom: "1px solid var(--z-border-subtle)",
      whiteSpace: "nowrap",
    },
    "& td": {
      padding: "11px 12px",
      borderBottom: "1px solid var(--z-border-subtle)",
      verticalAlign: "middle",
    },
    "& tbody tr": { cursor: "pointer" },
    "& tbody tr:hover td": { background: "var(--z-hover)" },
    // a table of facts only: no row opens anything
    "& tbody[data-static] tr": { cursor: "default" },
    "& tbody[data-static] tr:hover td": { background: "transparent" },
    "& tbody tr[data-unread] td:first-child": {
      borderInlineStart: "3px solid var(--z-status-warning)",
    },
    "& td .main": { fontWeight: 600, color: "var(--z-fg-primary)" },
    "& td .sub": { fontSize: "12px", color: "var(--z-fg-muted)" },
  },
});

/** A table inside its box, scrolling sideways on a narrow window */
export const TableBox = styled("div", {
  base: {
    borderRadius: "14px",
    border: "1px solid var(--z-border-subtle)",
    background: "var(--z-card-bg)",
    overflowX: "auto",
    "& table tbody tr:last-child td": { borderBottom: "none" },
  },
});

const PageBox = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "16px",
    minWidth: 0,
  },
});

const BackLink = styled("button", {
  base: {
    alignSelf: "flex-start",
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    padding: "4px 8px",
    marginInlineStart: "-8px",
    borderRadius: "8px",
    border: "none",
    background: "transparent",
    color: "var(--z-fg-muted)",
    fontSize: "13px",
    fontWeight: 600,
    cursor: "pointer",
    _hover: { color: "var(--z-fg-primary)", background: "var(--z-hover)" },
  },
});

const PageHead = styled("header", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "14px",
    flexWrap: "wrap",
    "& > div:not(.actions)": { flex: 1, minWidth: "200px" },
    "& h1": {
      fontSize: "22px",
      fontWeight: 700,
      margin: 0,
      overflowWrap: "anywhere",
    },
    "& .sub": {
      marginTop: "4px",
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      gap: "8px",
      fontSize: "13px",
      color: "var(--z-fg-muted)",
    },
    "& .actions": {
      display: "flex",
      flexWrap: "wrap",
      gap: "8px",
    },
  },
});

const BoxBase = styled("section", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    padding: "18px",
    borderRadius: "14px",
    background: "var(--z-card-bg)",
    border: "1px solid var(--z-border-subtle)",
    minWidth: 0,
    "& > header": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      "& h2": {
        flex: 1,
        fontSize: "14px",
        fontWeight: 700,
        margin: 0,
        color: "var(--z-fg-primary)",
      },
      "& > div": { fontSize: "12px", color: "var(--z-fg-muted)" },
    },
    "& p": { margin: 0, lineHeight: 1.55 },
    "&[data-tone=warn]": {
      borderColor:
        "color-mix(in srgb, var(--z-status-warning) 50%, transparent)",
    },
    "&[data-tone=bad]": {
      borderColor: "color-mix(in srgb, var(--z-danger) 50%, transparent)",
    },
    "&[data-tone=good]": {
      borderColor:
        "color-mix(in srgb, var(--z-status-success) 50%, transparent)",
    },
  },
});

const FactGrid = styled("dl", {
  base: {
    display: "grid",
    gridTemplateColumns: "minmax(120px, max-content) minmax(0, 1fr)",
    gap: "8px 16px",
    margin: 0,
    fontSize: "14px",
    "& dt": { color: "var(--z-fg-muted)" },
    "& dd": {
      margin: 0,
      color: "var(--z-fg-primary)",
      overflowWrap: "anywhere",
      minWidth: 0,
    },
  },
});

const AvatarBase = styled("span", {
  base: {
    flexShrink: 0,
    display: "inline-grid",
    placeItems: "center",
    borderRadius: "50%",
    overflow: "hidden",
    background: "var(--z-bg-raised)",
    color: "var(--z-fg-secondary)",
    fontWeight: 700,
    "&[data-square]": { borderRadius: "22%" },
    "& img": { width: "100%", height: "100%", objectFit: "cover" },
  },
});

const CopyBase = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    padding: "2px 6px",
    borderRadius: "6px",
    border: "1px solid var(--z-border-subtle)",
    background: "transparent",
    color: "var(--z-fg-muted)",
    cursor: "pointer",
    fontSize: "12px",
    _hover: { color: "var(--z-fg-primary)" },
    "& code": { fontFamily: "var(--z-font-mono, monospace)" },
  },
});

const OutBase = styled("a", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    color: "var(--z-link)",
    textDecoration: "none",
    overflowWrap: "anywhere",
    _hover: { textDecoration: "underline" },
    "& small": {
      color: "var(--z-danger)",
      fontWeight: 700,
      fontSize: "11px",
    },
  },
});
