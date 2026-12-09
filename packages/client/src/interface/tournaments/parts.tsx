import { type JSX, Show, createSignal, onCleanup } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import type { Server } from "@zrzur/sdk/solid";

import { TranslatedError } from "@revolt/i18n/errors";
import { useModals } from "@revolt/modal";
import { Button, FloatingSelect } from "@revolt/ui";
import { type IconName, Icon } from "@revolt/ui/icons/Icon";

import { TOP_LEVEL, levelRequired } from "./serverSettings";
import type { TournamentStatus } from "./tournamentApi";

/**
 * The small parts every tournament page shares. Same surfaces, borders,
 * corners and sizes as the Events pages (`--z-box-*`, `--z-fg-*`); no colour
 * of their own except the live dot and the states the app already colours.
 */

/** The server's answer when tournaments are off there */
export const isTournamentsDisabled = (error: unknown) =>
  (error as { type?: string } | undefined)?.type === "TournamentsDisabled";

/**
 * A small "Level 3" lock beside an option the server's level does not
 * include yet (proposal 0007); it opens the server's Wings page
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

/** An error in plain words; "turned off" and "needs a level" get their own line */
export function TournamentError(props: { error: unknown; server?: Server }) {
  return (
    <Show
      when={isTournamentsDisabled(props.error)}
      fallback={
        <span>
          <TranslatedError error={props.error} />
          <Show when={levelRequired(props.error)}>
            {(need) => (
              <>
                {" "}
                <LevelLock server={props.server} level={need().level} />
              </>
            )}
          </Show>
        </span>
      }
    >
      <span data-testid="tournaments-disabled">
        <Trans>
          Tournaments are turned off in this server. Someone who can manage the
          server can turn them on in Server settings → Tournaments.
        </Trans>
      </span>
    </Show>
  );
}

/**
 * A button that asks once more before it acts: the first press turns it
 * into "Press again to confirm" for a few seconds
 */
export function ConfirmButton(props: {
  children: JSX.Element;
  confirm?: string;
  onConfirm: () => void | Promise<void>;
  disabled?: boolean;
  danger?: boolean;
  testId?: string;
  /** "xl" beside form fields (layout spec section 1) */
  size?: "sm" | "xl";
  /** Outlined in red until it asks (the danger zone, spec section 7) */
  outline?: boolean;
}) {
  const { t } = useLingui();
  const [armed, setArmed] = createSignal(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(timer));
  return (
    <Button
      size={props.size ?? "sm"}
      variant={
        armed() || (props.danger && !props.outline)
          ? "_error"
          : props.outline
            ? "outlined"
            : "tonal"
      }
      data-danger-outline={props.outline && !armed() ? "" : undefined}
      isDisabled={props.disabled}
      data-testid={props.testId}
      data-armed={armed() ? "" : undefined}
      onPress={() => {
        if (!armed()) {
          setArmed(true);
          clearTimeout(timer);
          timer = setTimeout(() => setArmed(false), 5000);
          return;
        }
        clearTimeout(timer);
        setArmed(false);
        void props.onConfirm();
      }}
    >
      <Show when={armed()} fallback={props.children}>
        {props.confirm ?? t`Press again to confirm`}
      </Show>
    </Button>
  );
}

/** The status as a small chip; live gets the live dot */
/**
 * Each tournament status has its own small icon; live is a red badge. No
 * tick shapes in states (owner, 2026-12-08): check-in is a raised hand
 * ("I'm here"), finished the finish flag.
 */
const STATUS_ICON: Partial<Record<TournamentStatus, IconName>> = {
  Draft: "pencil-simple",
  Registration: "user-plus",
  CheckIn: "hand-waving",
  Finished: "flag",
  Cancelled: "x",
};

/**
 * A tournament's status. Running shows the red LIVE badge only while a match
 * is in play; `live={false}` (known: none in play) says "In progress".
 */
export function StatusChip(props: {
  status: TournamentStatus;
  label: string;
  /** A match of it is being played now; undefined while unknown */
  live?: boolean;
}) {
  const { t } = useLingui();
  return (
    <Show
      when={props.status !== "Running" || props.live === false}
      fallback={
        <LiveBadge data-status="Running" data-testid="tournament-status">
          {props.label}
        </LiveBadge>
      }
    >
      <Chip data-status={props.status} data-testid="tournament-status">
        <Show
          when={props.status === "Running" ? "play" : STATUS_ICON[props.status]}
        >
          {(name) => <Icon name={name() as IconName} size={14} />}
        </Show>
        {props.status === "Running"
          ? t({ message: "In progress", context: "tournament status" })
          : props.label}
      </Chip>
    </Show>
  );
}

/** The icon for a chip's tone (an entry's or a match's state) */
export function ToneIcon(props: { tone?: string }) {
  const name = (): IconName | undefined =>
    (
      ({
        // a good state reads in its words and colour alone: no tick
        // (owner, 2026-12-08: "any tick shape, I don't like it")
        warning: "hourglass",
        danger: "prohibit",
        champion: "trophy",
      }) as Record<string, IconName>
    )[props.tone ?? ""];
  return (
    <Show when={name()}>{(icon) => <Icon name={icon()} size={14} />}</Show>
  );
}

/**
 * Live: a small solid red badge with white letters, the one filled status,
 * so a live tournament is seen at a glance (owner, 2026-12-07)
 */
export const LiveBadge = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    flex: "none",
    minHeight: "20px",
    paddingInline: "7px",
    borderRadius: "4px",
    background: "var(--z-live-badge)",
    color: "#FFFFFF",
    fontSize: "11px",
    fontWeight: 800,
    lineHeight: "14px",
    letterSpacing: "0.04em",
    textTransform: "uppercase",
    whiteSpace: "nowrap",
    userSelect: "none",
    // centred on the letters, not on the font's line: Arabic fonts carry
    // tall line metrics and sat low in the badge (owner, 2026-12-07)
    textBoxTrim: "trim-both",
    textBoxEdge: "cap alphabetic",
    "&[data-size=sm]": {
      minHeight: "16px",
      paddingInline: "5px",
      fontSize: "10px",
      lineHeight: "12px",
      borderRadius: "3px",
    },
    // Arabic letters do not take letter spacing
    "&:lang(ar)": { letterSpacing: 0 },
  },
});

/**
 * A status label: a soft tag, the state's colour as a faint fill behind
 * its icon and words, no border and no hover, so it never reads as a
 * button (owner, 2026-12-07: the outlined pills looked foreign)
 */
export const Chip = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    flex: "none",
    // a small square tag (owner, 2026-12-07: the round outlined pill with
    // a ringed icon looked messy): a faint neutral fill, no border, the
    // state's plain mark in its colour, the words in the text colour
    minHeight: "24px",
    paddingInline: "8px 9px",
    borderRadius: "var(--z-radius-sm, 8px)",
    border: "none",
    fontSize: "12px",
    fontWeight: 600,
    lineHeight: "16px",
    whiteSpace: "nowrap",
    // centred on the letters (see LiveBadge)
    textBoxTrim: "trim-both",
    textBoxEdge: "cap alphabetic",
    background: "color-mix(in srgb, var(--z-fg-primary) 7%, transparent)",
    color: "var(--z-fg-secondary)",
    cursor: "default",
    userSelect: "none",
    "--chip-dot": "var(--z-fg-muted)",
    // the state's icon takes the state's colour
    "--z-icon-color": "var(--chip-dot)",
    "& svg": { flex: "none" },
    "&[data-status=Registration], &[data-status=CheckIn]": {
      color: "var(--z-fg-primary)",
      "--chip-dot": "var(--z-accent)",
    },
    "&[data-status=Running]": { color: "var(--z-fg-primary)" },
    "&[data-status=Finished]": { "--chip-dot": "var(--z-fg-secondary)" },
    // cancelled reads as the danger tone it is (layout spec §6)
    "&[data-status=Cancelled]": {
      color: "var(--z-danger, var(--md-sys-color-error))",
      "--chip-dot": "var(--z-danger)",
    },
    "&[data-tone=success]": {
      color: "var(--z-fg-primary)",
      "--chip-dot": "var(--z-status-success, var(--z-accent))",
    },
    "&[data-tone=warning]": {
      color: "var(--z-fg-primary)",
      "--chip-dot": "var(--z-warning)",
    },
    "&[data-tone=danger]": {
      color: "var(--z-danger, var(--md-sys-color-error))",
      "--chip-dot": "var(--z-danger)",
    },
    "&[data-tone=quiet]": { color: "var(--z-fg-muted)" },
    // the champion in the reward gold (the Wings colour), never the pink
    "&[data-tone=champion]": {
      color: "var(--z-fg-primary)",
      background: "color-mix(in srgb, var(--z-gold, #FFD66B) 13%, transparent)",
      "--chip-dot": "var(--z-gold, #FFD66B)",
    },
  },
});

export const LiveDot = styled("span", {
  base: {
    flexShrink: 0,
    width: "8px",
    height: "8px",
    borderRadius: "999px",
    background: "var(--z-live)",
  },
});

export const Page = styled("div", {
  base: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    width: "100%",
    minWidth: 0,
    height: "100%",
    background: "var(--z-bg-chat)",
    color: "var(--z-fg-primary)",
    // red text and edge, nothing filled, until it asks (spec section 7)
    "& button[data-danger-outline]": {
      color: "var(--z-danger)",
      borderColor: "color-mix(in srgb, var(--z-danger) 55%, transparent)",
      "--z-icon-color": "var(--z-danger)",
    },
  },
});

export const Title = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    flex: "1 1 auto",
    minWidth: 0,
    // beside tabs the title takes only its own width, so the divider and
    // the tabs follow it as on Applications and Friends
    "&[data-fit]": { flex: "0 0 auto" },
    "--z-icon-color": "var(--z-fg-secondary)",
    "& h1": {
      margin: 0,
      minWidth: 0,
      fontSize: "18px",
      fontWeight: 650,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
  },
});

export const Body = styled("div", {
  base: {
    flex: 1,
    minHeight: 0,
    overflowY: "auto",
    overflowX: "hidden",
    display: "flex",
    flexDirection: "column",
    gap: "20px",
    width: "100%",
    maxWidth: "1008px",
    marginInline: "auto",
    padding: "24px",
    _phone: { padding: "12px 16px" },
    "&[data-wide]": { maxWidth: "none" },
    // the page scrolls, its parts never shrink: a part that clips its own
    // overflow (the tab strip scrolls sideways) has no minimum height of
    // its own, and the column squeezed it to 0 px (browser test 2026-12-08)
    "& > *": { flexShrink: 0 },
  },
});

export const BackLink = styled("a", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    // a long tournament name gives way (with an ellipsis) to the heading,
    // but keeps enough of itself to be read
    flex: "0 1 auto",
    minWidth: "min(96px, 40%)",
    maxWidth: "55%",
    // the name, then the caret icon
    "& > :first-child": {
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& > :last-child": { flex: "none" },
    color: "var(--z-fg-secondary)",
    fontSize: "15px",
    textDecoration: "none",
    borderRadius: "var(--z-radius-sm, 6px)",
    "&:hover": { color: "var(--z-fg-primary)" },
    "&:focus-visible": {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
    _phone: { minHeight: "44px" },
  },
});

/** A group of things, as the groups in Settings */
export const Box = styled("section", {
  base: {
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
    padding: "20px",
    gap: "16px",
    borderRadius: "var(--z-shape-card, var(--z-box-radius))",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
    boxShadow: "var(--z-card-lift, none)",
    _phone: { padding: "16px" },
    "& > h2, & > header h2": {
      margin: 0,
      display: "flex",
      alignItems: "center",
      gap: "10px",
      fontSize: "15px",
      lineHeight: "20px",
      fontWeight: 650,
      color: "var(--z-fg-primary)",
    },
    // a title's icon sits in a small tile of its own (owner, 2026-12-07:
    // boxes with character)
    "& > h2 > .z-icon, & > header h2 > .z-icon": {
      flex: "none",
      width: "30px !important",
      height: "30px !important",
      display: "grid !important",
      placeItems: "center",
      borderRadius: "var(--z-radius-sm, 8px)",
      background: "color-mix(in srgb, var(--z-fg-primary) 6%, transparent)",
      boxShadow:
        "inset 0 1px 0 color-mix(in srgb, var(--z-fg-primary) 6%, transparent)",
      "--z-icon-color": "var(--z-fg-secondary)",
      "& svg": { width: "17px !important", height: "17px !important" },
    },
    "& p": { margin: 0 },
  },
});

export const BoxHead = styled("header", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    flexWrap: "wrap",
    "& > h2": {
      margin: 0,
      flex: 1,
      minWidth: 0,
      fontSize: "15px",
      fontWeight: 650,
    },
  },
});

export const Note = styled("p", {
  base: {
    margin: 0,
    fontSize: "13px",
    lineHeight: "20px",
    color: "var(--z-fg-secondary)",
  },
});

export const Problem = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "8px",
    padding: "12px 16px",
    borderRadius: "var(--z-box-radius)",
    background: "var(--z-box-bg)",
    border: "var(--z-box-border)",
    fontSize: "14px",
    lineHeight: "20px",
  },
});

export const Actions = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    flexWrap: "wrap",
  },
});

/** Facts in two columns: what, then its value */
export const Facts = styled("dl", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))",
    gap: "12px 16px",
    margin: 0,
    "& > div": {
      display: "flex",
      flexDirection: "column",
      gap: "2px",
      minWidth: 0,
    },
    "& dt": {
      fontSize: "12px",
      fontWeight: 600,
      color: "var(--z-fg-muted)",
    },
    "& dd": {
      margin: 0,
      fontSize: "14px",
      color: "var(--z-fg-primary)",
      overflowWrap: "anywhere",
    },
    // the reader's time zone, under the date it belongs to
    "& dd > small": {
      display: "block",
      fontSize: "12px",
      color: "var(--z-fg-muted)",
    },
    // a second part of the value (the final's format): a line of its own
    "& dd > small[data-line]": {
      fontSize: "14px",
      color: "var(--z-fg-primary)",
    },
  },
});

/**
 * Sub-filters inside a tab (who is registered, waitlisted…): segmented
 * chips, so they never read as the page's tabs (layout spec §7). Shown only
 * when there is more than one choice. Buttons are radios (`aria-checked`).
 */
export const SubFilters = styled("div", {
  base: {
    // one segmented control: a quiet track, the chosen part raised (owner,
    // 2026-12-08: the round outlined pills with a pink fill did not match)
    display: "inline-flex",
    flexWrap: "wrap",
    alignSelf: "flex-start",
    gap: "2px",
    padding: "3px",
    borderRadius: "var(--z-shape-control, 10px)",
    background: "color-mix(in srgb, var(--z-fg-primary) 4%, transparent)",
    "& > button": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      minHeight: "30px",
      paddingInline: "12px",
      borderRadius: "var(--z-radius-sm, 8px)",
      border: "none",
      background: "transparent",
      color: "var(--z-fg-secondary)",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 600,
      cursor: "pointer",
      "& small": {
        fontSize: "12px",
        color: "var(--z-fg-muted)",
        fontVariantNumeric: "tabular-nums",
      },
      "@media (hover: hover)": {
        _hover: { color: "var(--z-fg-primary)" },
      },
      _focusVisible: {
        outline: "2px solid var(--z-focus, var(--z-accent))",
        outlineOffset: "2px",
      },
      "&[aria-checked=true]": {
        background: "var(--z-nav-selected, var(--z-bg-raised))",
        boxShadow:
          "0 1px 2px rgb(0 0 0 / 0.25), inset 0 1px 0 color-mix(in srgb, var(--z-fg-primary) 6%, transparent)",
        color: "var(--z-fg-primary)",
      },
    },
  },
});

/** Filter tabs inside a page (the same look as the list tabs) */
/**
 * Arrow keys (mirrored in right-to-left), Home and End move between the
 * tabs of a tab list or the radios of a radio group, and select the one
 * they land on. Put it on the list's `onKeyDown`.
 */
export function moveWithArrows(event: KeyboardEvent) {
  const keys = [
    "ArrowLeft",
    "ArrowRight",
    "ArrowUp",
    "ArrowDown",
    "Home",
    "End",
  ];
  if (!keys.includes(event.key)) return;
  const list = event.currentTarget as HTMLElement;
  const items = Array.from(
    list.querySelectorAll<HTMLElement>('[role="tab"], [role="radio"]'),
  ).filter(
    (item) =>
      !item.hasAttribute("disabled") &&
      item.getAttribute("aria-disabled") !== "true",
  );
  if (!items.length) return;
  const at = items.indexOf(document.activeElement as HTMLElement);
  const rtl = getComputedStyle(list).direction === "rtl";
  const step = {
    ArrowUp: -1,
    ArrowDown: 1,
    ArrowLeft: rtl ? 1 : -1,
    ArrowRight: rtl ? -1 : 1,
  }[event.key];
  const next =
    event.key === "Home"
      ? 0
      : event.key === "End"
        ? items.length - 1
        : (Math.max(at, 0) + (at < 0 ? 0 : step!) + items.length) %
          items.length;
  event.preventDefault();
  items[next].focus();
  items[next].click();
}

export const Tabs = styled("div", {
  base: {
    display: "flex",
    flexShrink: 0,
    alignItems: "center",
    gap: "4px",
    minWidth: 0,
    overflowX: "auto",
    scrollbarWidth: "none",
    "&::-webkit-scrollbar": { display: "none" },
    _phone: { flexWrap: "wrap", overflowX: "visible" },
    "& button": {
      flex: "none",
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      minHeight: "32px",
      paddingInline: "12px",
      border: 0,
      borderRadius: "8px",
      background: "transparent",
      color: "var(--z-fg-secondary)",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 600,
      cursor: "pointer",
      _hover: {
        background: "var(--z-nav-hover)",
        color: "var(--z-fg-primary)",
      },
      _focusVisible: { outline: "2px solid var(--z-focus)" },
      // the chosen tab: full colour and an accent line under it, as on
      // Discover's tabs; one look for every tab strip in tournaments
      "&[aria-selected=true]": {
        background: "transparent",
        color: "var(--z-fg-primary)",
        borderRadius: "8px 8px 0 0",
        boxShadow: "inset 0 -2px 0 var(--z-accent)",
      },
      _phone: { minHeight: "40px" },
    },
  },
});

/** The app's select (a FloatingSelect) for numbers and ids alike */
export function Select(props: {
  value: string | number;
  disabled?: boolean;
  onChange: (event: { currentTarget: { value: string } }) => void;
  children: JSX.Element;
  "data-testid"?: string;
  "aria-label"?: string;
}) {
  return (
    <SelectHeight>
      <FloatingSelect
        value={String(props.value)}
        disabled={props.disabled}
        aria-label={props["aria-label"]}
        data-testid={props["data-testid"]}
        onChange={(event) => props.onChange(event)}
      >
        {props.children}
      </FloatingSelect>
    </SelectHeight>
  );
}

/**
 * The one empty state (layout spec §8): a muted icon, one bold line saying
 * what is missing, one line on what happens next, at most one action
 */
export function EmptyState(props: {
  icon: IconName;
  title: string;
  hint?: string;
  children?: JSX.Element;
  dashed?: boolean;
  role?: "alert" | "status";
  "data-testid"?: string;
}) {
  return (
    <EmptyBox
      role={props.role}
      data-dashed={props.dashed ? "" : undefined}
      data-testid={props["data-testid"]}
    >
      <Icon name={props.icon} size={24} />
      <strong>{props.title}</strong>
      <Show when={props.hint}>
        <span>{props.hint}</span>
      </Show>
      {props.children}
    </EmptyBox>
  );
}

const EmptyBox = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    textAlign: "center",
    gap: "8px",
    padding: "32px 16px",
    borderRadius: "var(--z-shape-card, var(--z-box-radius))",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
    color: "var(--z-fg-secondary)",
    fontSize: "13px",
    lineHeight: "20px",
    "--z-icon-color": "var(--z-fg-muted)",
    "& strong": {
      fontSize: "15px",
      fontWeight: 650,
      color: "var(--z-fg-primary)",
    },
    "&[data-dashed]": {
      background: "transparent",
      border: "1px dashed var(--z-border-strong)",
    },
  },
});

/** A select as tall as a text field, with the field's corners (§1) */
export const SelectHeight = styled("div", {
  base: {
    display: "contents",
    "& button[aria-haspopup]": {
      minHeight: "var(--z-control-xl, 44px)",
      borderRadius: "var(--z-shape-field, var(--z-radius))",
      paddingInline: "14px 12px",
      // the value reads as a value, not as the field's label over it
      fontWeight: 400,
    },
  },
});

/**
 * Controls side by side (tournaments-layout.md §1): one height, bottoms in
 * line, the first one takes the room. A button here is `size="xl"`, the
 * fields' height. Helper and error text go after the row, never inside it.
 */
export const ControlRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-end",
    flexWrap: "wrap",
    gap: "8px 12px",
    minWidth: 0,
    "& > :first-child": { flex: "1 1 240px", minWidth: 0 },
    "& > :not(:first-child)": { flex: "none" },
    _phone: { "& > :not(:first-child)": { flex: "1 1 auto" } },
  },
});

/** A label over a field */
export const Field = styled("label", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    minWidth: 0,
    fontSize: "13px",
    fontWeight: 600,
    lineHeight: "20px",
    color: "var(--z-fg-secondary)",
    "& small": {
      fontSize: "12px",
      fontWeight: 400,
      lineHeight: "16px",
      color: "var(--z-fg-muted)",
    },
    "& [data-problem]": {
      fontSize: "12px",
      fontWeight: 500,
      color: "var(--z-danger, var(--md-sys-color-error))",
    },
    // a choice that stands for a field: the field's width and 44 px (§1)
    "&[data-wide] > [role=radiogroup]": { display: "flex" },
    "&[data-wide] > [role=radiogroup] > button": {
      flex: "1 1 0",
      minWidth: 0,
      height: "38px",
    },
  },
});

/**
 * Two-column form rows that fall to one column on phones. Fields start at
 * the same top, so their controls line up when their labels do (§1).
 */
export const FormGrid = styled("div", {
  base: {
    display: "grid",
    alignItems: "start",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: "16px",
    _phone: { gridTemplateColumns: "minmax(0, 1fr)" },
    "& > [data-span]": { gridColumn: "1 / -1" },
  },
});

/**
 * The limit of a field at the server's level, from the server's perks:
 * "Up to 64; 1024 with Level 3" and the lock, or nothing when the server
 * sent no limit
 */
export function LimitHint(props: {
  max?: number;
  top?: number;
  raised: boolean;
  server?: Server;
  testId?: string;
}) {
  const { t, i18n } = useLingui();
  const number = (value: number) =>
    new Intl.NumberFormat(i18n().locale).format(value);
  return (
    <Show when={props.max !== undefined}>
      <Hint data-testid={props.testId}>
        <span>
          <Show
            when={props.raised && props.top !== undefined}
            fallback={<>{t`Up to ${number(props.max!)}`}</>}
          >
            {t`Up to ${number(props.max!)}; ${number(props.top!)} with Level 3`}
          </Show>
        </span>
        <Show when={props.raised}>
          <LevelLock server={props.server} />
        </Show>
      </Hint>
    </Show>
  );
}

const Hint = styled("small", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "6px",
  },
});
